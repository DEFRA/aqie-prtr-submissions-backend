import { notValidCredential } from '#/common/helpers/bearer-credential.js'
import { checkAccess } from '#/services/access-service.js'

vi.mock('#/services/access-service.js', () => ({ checkAccess: vi.fn() }))

const AUTH = { authorization: 'Bearer abc' }
const UNKNOWN_REPORT_ID = '0'.repeat(24)

const FACILITY = {
  internalFacilityId: `f-${'1'.repeat(32)}`,
  nationalId: 'E119_160',
  facilityName: 'John Doe Bricks Ltd',
  inspireMapping: null,
  competentAuthority: {
    regulatoryAuthority: { code: 'E119', name: 'Doe Council' }
  }
}

describe('#facilityReportRoutes', () => {
  let server

  beforeAll(async () => {
    // Dynamic import needed due to config being updated by vitest-mongodb
    const { createServer } = await import('#/server.js')
    server = await createServer()
    await server.initialize()
  })

  beforeEach(async () => {
    for (const name of [
      'facilities',
      'draft_facility_reports',
      'reporting_years'
    ]) {
      await server.db.collection(name).deleteMany({})
    }
    await server.db
      .collection('facilities')
      .insertOne(structuredClone(FACILITY))
    await server.db
      .collection('reporting_years')
      .insertOne({ _id: 2025, status: 'open' })
    checkAccess.mockResolvedValue({ nationalIds: ['E119_160'] })
  })

  afterAll(async () => {
    await server.stop({ timeout: 1000 })
  })

  function openReport({
    payload = { nationalId: 'E119_160' },
    headers = AUTH
  } = {}) {
    return server.inject({
      method: 'POST',
      url: '/facility-reports',
      payload,
      headers
    })
  }

  function getReport(reportId, { headers = AUTH } = {}) {
    return server.inject({
      method: 'GET',
      url: `/facility-reports/${reportId}`,
      headers
    })
  }

  describe('POST /facility-reports', () => {
    test("Should create the report the first time, copying the facility's details", async () => {
      const response = await openReport()

      expect(response.statusCode).toBe(200)
      const saved = await server.db
        .collection('draft_facility_reports')
        .findOne({ nationalId: 'E119_160' })
      expect(response.result).toEqual({ reportId: saved._id.toHexString() })
      expect(saved).toMatchObject({
        reportingYear: 2025,
        facilityName: 'John Doe Bricks Ltd',
        internalFacilityId: FACILITY.internalFacilityId,
        inspireId: null,
        regulatoryAuthority: { code: 'E119', name: 'Doe Council' },
        status: 'not-started',
        pollutantReleases: [],
        pollutantTransfers: [],
        wasteTransfers: []
      })
      expect(checkAccess).toHaveBeenCalledWith({
        credential: 'abc',
        reportingYear: 2025
      })
    })

    test('Should return the same report, unchanged, when it is opened again', async () => {
      const first = await openReport()
      await server.db
        .collection('draft_facility_reports')
        .updateOne({}, { $set: { status: 'in-progress' } })

      const second = await openReport()

      expect(second.result).toEqual(first.result)
      expect(
        await server.db.collection('draft_facility_reports').countDocuments()
      ).toBe(1)
      expect(
        await server.db.collection('draft_facility_reports').findOne()
      ).toMatchObject({ status: 'in-progress' })
    })

    test('Should make one report when two people open it at the same time', async () => {
      const responses = await Promise.all([openReport(), openReport()])

      expect(responses.map(({ statusCode }) => statusCode)).toEqual([200, 200])
      expect(responses[0].result).toEqual(responses[1].result)
      expect(
        await server.db.collection('draft_facility_reports').countDocuments()
      ).toBe(1)
    })

    test("Should answer 403 for a facility the credential can't open, and create no report", async () => {
      checkAccess.mockResolvedValue({ nationalIds: ['E11_175'] })

      const response = await openReport()

      expect(response.statusCode).toBe(403)
      expect(
        await server.db.collection('draft_facility_reports').countDocuments()
      ).toBe(0)
    })

    test('Should answer 404 when facilities has no such National ID', async () => {
      checkAccess.mockResolvedValue({ nationalIds: ['E119_160', 'MISSING'] })

      const response = await openReport({ payload: { nationalId: 'MISSING' } })

      expect(response.statusCode).toBe(404)
    })

    test('Should answer 409 when the facility already has a report for the year under another National ID', async () => {
      await server.db.collection('draft_facility_reports').insertOne({
        nationalId: 'E119_160_OLD',
        reportingYear: 2025,
        internalFacilityId: FACILITY.internalFacilityId,
        status: 'in-progress'
      })

      const response = await openReport()

      expect(response.statusCode).toBe(409)
    })

    test('Should accept the longest real National ID (72 characters)', async () => {
      const nationalId =
        'DECCOffsh-North-Sea-Producer-FPSO-(previously DECCOffsh-MacCulloch-FPSO)'
      await server.db.collection('facilities').insertOne({
        ...structuredClone(FACILITY),
        internalFacilityId: `f-${'9'.repeat(32)}`,
        nationalId
      })
      checkAccess.mockResolvedValue({ nationalIds: [nationalId] })

      const response = await openReport({ payload: { nationalId } })

      expect(response.statusCode).toBe(200)
    })

    test('Should answer 409 when no year is open', async () => {
      await server.db.collection('reporting_years').deleteMany({})

      const response = await openReport()

      expect(response.statusCode).toBe(409)
      expect(checkAccess).not.toHaveBeenCalled()
    })

    test.each([
      ['no National ID', {}],
      ['an empty National ID', { nationalId: '' }],
      ['an oversized National ID', { nationalId: 'x'.repeat(101) }],
      ['another field', { nationalId: 'E119_160', reportingYear: 2024 }]
    ])('Should answer 400 for %s', async (_name, payload) => {
      const response = await openReport({ payload })

      expect(response.statusCode).toBe(400)
      expect(checkAccess).not.toHaveBeenCalled()
    })

    test.each([
      ['no Authorization header', {}],
      ['another scheme', { authorization: 'Token abc' }]
    ])('Should answer 401 for %s', async (_name, headers) => {
      const response = await openReport({ headers })

      expect(response.statusCode).toBe(401)
      expect(checkAccess).not.toHaveBeenCalled()
    })

    test("Should pass on the access check's refusal", async () => {
      checkAccess.mockRejectedValue(notValidCredential())

      const response = await openReport()

      expect(response.statusCode).toBe(401)
    })
  })

  describe('GET /facility-reports/{reportId}', () => {
    test('Should return the report for the report page', async () => {
      const { result } = await openReport()

      const response = await getReport(result.reportId)

      expect(response.statusCode).toBe(200)
      expect(response.result).toEqual({
        reportingYear: 2025,
        facilityName: 'John Doe Bricks Ltd',
        isEditable: true,
        pollutantReleases: [],
        pollutantTransfers: [],
        wasteTransfers: []
      })
    })

    test.each([
      ['not-started', true],
      ['in-progress', true],
      ['rejected', true],
      ['submitted', false],
      ['approved', false]
    ])('Should say a %s report is editable: %s', async (status, expected) => {
      const { result } = await openReport()
      await server.db
        .collection('draft_facility_reports')
        .updateOne({}, { $set: { status } })

      const response = await getReport(result.reportId)

      expect(response.result.isEditable).toBe(expected)
    })

    test("Should answer 403 for another facility's report", async () => {
      const { result } = await openReport()
      checkAccess.mockResolvedValue({ nationalIds: ['E11_175'] })

      const response = await getReport(result.reportId)

      expect(response.statusCode).toBe(403)
    })

    test('Should answer 404 for an unknown report ID', async () => {
      const response = await getReport(UNKNOWN_REPORT_ID)

      expect(response.statusCode).toBe(404)
    })

    test('Should answer 404 for a report from a year that is not open', async () => {
      const { insertedId } = await server.db
        .collection('draft_facility_reports')
        .insertOne({
          nationalId: 'E119_160',
          reportingYear: 2024,
          facilityName: 'John Doe Bricks Ltd',
          status: 'approved'
        })

      const response = await getReport(insertedId.toHexString())

      expect(response.statusCode).toBe(404)
    })

    test('Should answer 400 for an ID that is not a report ID', async () => {
      const response = await getReport('abc')

      expect(response.statusCode).toBe(400)
      expect(checkAccess).not.toHaveBeenCalled()
    })

    test('Should answer 401 before saying whether a report exists', async () => {
      const response = await getReport(UNKNOWN_REPORT_ID, { headers: {} })

      expect(response.statusCode).toBe(401)
    })
  })
})
