import { ObjectId } from 'mongodb'
import { statusCodes } from '#/common/constants/status-codes.js'
import { MAX_DESIGNATION_LENGTH } from '#/schemas/pollutant-release-schema.js'
import { checkAccess } from '#/services/access-service.js'

vi.mock('#/services/access-service.js', () => ({ checkAccess: vi.fn() }))

const AUTH = { authorization: 'Bearer abc' }
const UNKNOWN_REPORT_ID = new ObjectId().toHexString()
const UUID_V4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
const REPORTING_YEAR = 2025

// Pollutants in src/lookups/pollutants.json, which the server loads.
const CARBON_DIOXIDE = 3 // Released to air.
const ARSENIC = 17 // Released to air, water and land.
const TOTAL_ORGANIC_CARBON = 76 // Released to water only.
const PESTICIDES = 93 // Released to water, and no longer offered.
const BERYLLIUM = 213 // One of NRW's extras, for air.
const UNKNOWN_POLLUTANT = 9999

// A facility NRW doesn't regulate, and one it does.
const ENGLISH_FACILITY = {
  internalFacilityId: 'f-11111111111111111111111111111111',
  nationalId: 'E119_160',
  facilityName: 'John Doe Bricks Ltd',
  competentAuthority: { agency: { acronym: 'EA', name: 'Environment Agency' } }
}
const WELSH_FACILITY = {
  internalFacilityId: 'f-22222222222222222222222222222222',
  nationalId: 'W119_160',
  facilityName: 'Jane Doe Steel Ltd',
  competentAuthority: {
    agency: { acronym: 'NRW', name: 'Natural Resources Wales' }
  }
}

// Carbon dioxide released to air, measured by a CEN or ISO standard.
const RELEASE = {
  mediumCode: 'AIR',
  pollutantId: CARBON_DIOXIDE,
  totalQuantity: { value: 200000.7, unit: 'KGM' },
  accidentalQuantity: { value: 0, unit: 'KGM' },
  methodBasisCode: 'Measured',
  methodTypeCode: 'M_INT',
  methodDesignation: 'EN 14385'
}

function newReport(nationalId) {
  return {
    nationalId,
    reportingYear: REPORTING_YEAR,
    facilityName: 'A facility',
    status: 'in-progress',
    pollutantReleases: [],
    pollutantTransfers: [],
    wasteTransfers: []
  }
}

describe('#addPollutantReleaseRoute', () => {
  let server
  let englishReportId
  let welshReportId

  beforeAll(async () => {
    // Dynamic import needed due to config being updated by vitest-mongodb.
    // Starting the server loads the pollutants and the methods.
    const { createServer } = await import('#/server.js')
    server = await createServer()
    await server.initialize()
  })

  beforeEach(async () => {
    for (const name of [
      'facilities',
      'draft_facility_reports',
      'reporting_years',
      'facility_report_logs'
    ]) {
      await server.db.collection(name).deleteMany({})
    }
    await server.db
      .collection('facilities')
      .insertMany(structuredClone([ENGLISH_FACILITY, WELSH_FACILITY]))
    await server.db
      .collection('reporting_years')
      .insertOne({ _id: REPORTING_YEAR, status: 'open' })
    const { insertedIds } = await server.db
      .collection('draft_facility_reports')
      .insertMany([
        newReport(ENGLISH_FACILITY.nationalId),
        newReport(WELSH_FACILITY.nationalId)
      ])
    englishReportId = insertedIds[0].toHexString()
    welshReportId = insertedIds[1].toHexString()
    checkAccess.mockResolvedValue({
      nationalIds: [ENGLISH_FACILITY.nationalId, WELSH_FACILITY.nationalId]
    })
  })

  afterAll(async () => {
    await server.stop({ timeout: 1000 })
  })

  function addRelease(reportId, release, { headers = AUTH } = {}) {
    return server.inject({
      method: 'POST',
      url: `/facility-reports/${reportId}/pollutant-releases`,
      headers,
      payload: release
    })
  }

  function findReport(reportId) {
    return server.db
      .collection('draft_facility_reports')
      .findOne({ _id: ObjectId.createFromHexString(reportId) })
  }

  function setStatus(reportId, status) {
    return server.db
      .collection('draft_facility_reports')
      .updateOne(
        { _id: ObjectId.createFromHexString(reportId) },
        { $set: { status } }
      )
  }

  function logEntries() {
    return server.db.collection('facility_report_logs').find({}).toArray()
  }

  async function savedRelease(release) {
    const response = await addRelease(englishReportId, release)
    expect(response.statusCode).toBe(statusCodes.created)
    const [item] = (await findReport(englishReportId)).pollutantReleases
    return item
  }

  describe('Adding a release', () => {
    test("Should add the release with the pollutant's details, and answer with its new itemId", async () => {
      const response = await addRelease(englishReportId, RELEASE)

      expect(response.statusCode).toBe(statusCodes.created)
      const { itemId } = response.result
      expect(itemId).toMatch(UUID_V4)
      expect((await findReport(englishReportId)).pollutantReleases).toEqual([
        {
          itemId,
          mediumCode: 'AIR',
          pollutantId: CARBON_DIOXIDE,
          pollutantCode: 'CO2',
          pollutantName: 'Carbon dioxide (CO2)',
          pollutantCategoryCode: 'GRHGAS',
          totalQuantity: RELEASE.totalQuantity,
          accidentalQuantity: RELEASE.accidentalQuantity,
          methodBasisCode: 'Measured',
          methodTypeCode: 'M_INT',
          methodDesignation: 'EN 14385',
          significantChangeReason: null
        }
      ])
      expect(checkAccess).toHaveBeenCalledWith({
        credential: 'abc',
        reportingYear: REPORTING_YEAR
      })
    })

    test("Should record when the report changed, and log the change against the facility's link", async () => {
      const { result } = await addRelease(englishReportId, RELEASE)

      const report = await findReport(englishReportId)
      expect(report.updatedAt).toBeInstanceOf(Date)
      expect(await logEntries()).toEqual([
        {
          _id: expect.any(ObjectId),
          reportId: ObjectId.createFromHexString(englishReportId),
          event: 'item-added',
          section: 'pollutant-releases',
          itemId: result.itemId,
          before: null,
          after: report.pollutantReleases[0],
          changedBy: 'facility-link',
          changedAt: report.updatedAt
        }
      ])
    })

    test.each(['in-progress', 'rejected'])(
      'Should keep the status of a report that is %s',
      async (status) => {
        await setStatus(englishReportId, status)

        const response = await addRelease(englishReportId, RELEASE)

        expect(response.statusCode).toBe(statusCodes.created)
        expect((await findReport(englishReportId)).status).toBe(status)
      }
    )

    test('Should add the same pollutant for another type of release', async () => {
      const arsenic = { ...RELEASE, pollutantId: ARSENIC }

      const toAir = await addRelease(englishReportId, arsenic)
      const toWater = await addRelease(englishReportId, {
        ...arsenic,
        mediumCode: 'WATER'
      })

      expect([toAir.statusCode, toWater.statusCode]).toEqual([
        statusCodes.created,
        statusCodes.created
      ])
      const { pollutantReleases } = await findReport(englishReportId)
      expect(pollutantReleases.map(({ mediumCode }) => mediumCode)).toEqual([
        'AIR',
        'WATER'
      ])
    })

    test('Should store an estimate with the method E and no designation', async () => {
      const item = await savedRelease({
        ...RELEASE,
        methodBasisCode: 'Estimated',
        methodTypeCode: undefined,
        methodDesignation: undefined
      })

      expect(item).toMatchObject({
        methodBasisCode: 'Estimated',
        methodTypeCode: 'E',
        methodDesignation: null
      })
    })

    test('Should drop a designation left over from another method', async () => {
      const item = await savedRelease({ ...RELEASE, methodTypeCode: 'M_PER' })

      expect(item).toMatchObject({
        methodTypeCode: 'M_PER',
        methodDesignation: null
      })
    })

    test('Should trim the designation', async () => {
      const item = await savedRelease({
        ...RELEASE,
        methodDesignation: '  EN 14385  '
      })

      expect(item.methodDesignation).toBe('EN 14385')
    })

    test('Should accept an accidental amount equal to the total', async () => {
      const item = await savedRelease({
        ...RELEASE,
        accidentalQuantity: RELEASE.totalQuantity
      })

      expect(item.accidentalQuantity).toEqual(RELEASE.totalQuantity)
    })

    test("Should add one of NRW's extra pollutants for a facility NRW regulates", async () => {
      const response = await addRelease(welshReportId, {
        ...RELEASE,
        pollutantId: BERYLLIUM
      })

      expect(response.statusCode).toBe(statusCodes.created)
    })
  })

  describe('Refusals', () => {
    test('Should answer 401 before reading anything', async () => {
      const response = await addRelease(englishReportId, RELEASE, {
        headers: {}
      })

      expect(response.statusCode).toBe(statusCodes.unauthorized)
      expect(checkAccess).not.toHaveBeenCalled()
    })

    test('Should answer 404 for an unknown report ID', async () => {
      const response = await addRelease(UNKNOWN_REPORT_ID, RELEASE)

      expect(response.statusCode).toBe(statusCodes.notFound)
    })

    test("Should answer 403 for another facility's report", async () => {
      checkAccess.mockResolvedValue({
        nationalIds: [ENGLISH_FACILITY.nationalId]
      })

      const response = await addRelease(welshReportId, RELEASE)

      expect(response.statusCode).toBe(statusCodes.forbidden)
      expect((await findReport(welshReportId)).pollutantReleases).toEqual([])
    })

    test.each(['zero-return-submitted', 'submitted', 'approved', 'published'])(
      'Should answer 409, and change nothing, when the report is %s',
      async (status) => {
        await setStatus(englishReportId, status)

        const response = await addRelease(englishReportId, RELEASE)

        expect(response.statusCode).toBe(statusCodes.conflict)
        expect((await findReport(englishReportId)).pollutantReleases).toEqual(
          []
        )
        expect(await logEntries()).toEqual([])
      }
    )

    test('Should answer 409 for a pollutant already added for this type of release', async () => {
      await addRelease(englishReportId, RELEASE)

      const response = await addRelease(englishReportId, {
        ...RELEASE,
        totalQuantity: { value: 5, unit: 'KGM' }
      })

      expect(response.statusCode).toBe(statusCodes.conflict)
      expect(response.result.message).toBe(
        'This pollutant has already been added for this type of release'
      )
      expect(
        (await findReport(englishReportId)).pollutantReleases
      ).toHaveLength(1)
    })

    test.each([
      [
        'a pollutant that is not released to air',
        { pollutantId: TOTAL_ORGANIC_CARBON }
      ],
      [
        "one of NRW's extras for a facility NRW does not regulate",
        { pollutantId: BERYLLIUM }
      ],
      [
        'a pollutant that is no longer offered',
        { pollutantId: PESTICIDES, mediumCode: 'WATER' }
      ],
      ['a pollutant that does not exist', { pollutantId: UNKNOWN_POLLUTANT }],
      [
        'a method of another basis',
        { methodBasisCode: 'Calculated', methodTypeCode: 'M_INT' }
      ],
      ['a method that does not exist', { methodTypeCode: 'M_GUESS' }],
      ['the unspecified method of old reports', { methodTypeCode: 'U' }],
      ['a method the pages no longer offer', { methodTypeCode: 'M_SSC' }],
      [
        "Ricardo's code for INT, which only old reports use",
        { methodTypeCode: 'M_ISO' }
      ]
    ])('Should answer 400, and save nothing, for %s', async (_case, change) => {
      const response = await addRelease(englishReportId, {
        ...RELEASE,
        ...change
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      const report = await findReport(englishReportId)
      expect(report.pollutantReleases).toEqual([])
      expect(report).not.toHaveProperty('updatedAt')
    })

    test.each([
      ['no total', { totalQuantity: undefined }],
      ['a total of 0', { totalQuantity: { value: 0, unit: 'KGM' } }],
      ['a negative total', { totalQuantity: { value: -1, unit: 'KGM' } }],
      ['a total in tonnes', { totalQuantity: { value: 5, unit: 'TNE' } }],
      ['no accidental amount', { accidentalQuantity: undefined }],
      [
        'an accidental amount over the total',
        {
          accidentalQuantity: {
            value: RELEASE.totalQuantity.value + 1,
            unit: 'KGM'
          }
        }
      ],
      [
        'a negative accidental amount',
        { accidentalQuantity: { value: -1, unit: 'KGM' } }
      ],
      ['a type of release that does not exist', { mediumCode: 'SKY' }],
      ['a pollutant ID that is not a number', { pollutantId: 'CO2' }],
      ['a basis that does not exist', { methodBasisCode: 'Guessed' }],
      [
        'no method for a measured amount',
        { methodTypeCode: undefined, methodDesignation: undefined }
      ],
      [
        'a method for an estimate',
        { methodBasisCode: 'Estimated', methodTypeCode: 'E' }
      ],
      ['no designation for M_INT', { methodDesignation: undefined }],
      ['a blank designation for M_INT', { methodDesignation: '   ' }],
      [
        'a designation longer than the limit',
        { methodDesignation: 'x'.repeat(MAX_DESIGNATION_LENGTH + 1) }
      ],
      [
        "the pollutant's name, which the backend copies",
        { pollutantName: 'A made-up name' }
      ],
      ['an itemId, which the backend makes', { itemId: 'an-item' }]
    ])('Should answer 400 for %s', async (_case, change) => {
      const response = await addRelease(englishReportId, {
        ...RELEASE,
        ...change
      })

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(checkAccess).not.toHaveBeenCalled()
    })

    test('Should answer 400 for an ID that is not a report ID', async () => {
      const response = await addRelease('abc', RELEASE)

      expect(response.statusCode).toBe(statusCodes.badRequest)
      expect(checkAccess).not.toHaveBeenCalled()
    })
  })

  describe('Two saves at once', () => {
    // The service is called with the report as it was read, after the report
    // has changed, as when two saves overlap.
    async function addWithReportAsRead(change) {
      const { addPollutantRelease } =
        await import('#/services/pollutant-release-service.js')
      const reportAsRead = await findReport(englishReportId)
      await change()
      return addPollutantRelease(server.db, {
        reportId: englishReportId,
        report: reportAsRead,
        release: RELEASE
      })
    }

    test('Should answer 409, and save nothing, when the report was sent after it was read', async () => {
      await expect(
        addWithReportAsRead(() => setStatus(englishReportId, 'submitted'))
      ).rejects.toMatchObject({ output: { statusCode: statusCodes.conflict } })

      expect((await findReport(englishReportId)).pollutantReleases).toEqual([])
      expect(await logEntries()).toEqual([])
    })

    test('Should answer 409 when the same release was saved after the report was read', async () => {
      await expect(
        addWithReportAsRead(() => addRelease(englishReportId, RELEASE))
      ).rejects.toMatchObject({ output: { statusCode: statusCodes.conflict } })

      expect(
        (await findReport(englishReportId)).pollutantReleases
      ).toHaveLength(1)
    })
  })
})
