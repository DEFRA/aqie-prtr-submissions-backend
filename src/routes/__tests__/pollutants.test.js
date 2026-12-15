import { checkAccess } from '#/services/access-service.js'

vi.mock('#/services/access-service.js', () => ({ checkAccess: vi.fn() }))

const AUTH = { authorization: 'Bearer abc' }
const UNKNOWN_REPORT_ID = '0'.repeat(24)

// A facility NRW regulates, and one it doesn't.
const ENGLISH_FACILITY = {
  internalFacilityId: `f-${'1'.repeat(32)}`,
  nationalId: 'E119_160',
  facilityName: 'John Doe Bricks Ltd',
  competentAuthority: { agency: { acronym: 'EA', name: 'Environment Agency' } }
}
const WELSH_FACILITY = {
  internalFacilityId: `f-${'2'.repeat(32)}`,
  nationalId: 'W119_160',
  facilityName: 'Jane Doe Steel Ltd',
  competentAuthority: {
    agency: { acronym: 'NRW', name: 'Natural Resources Wales' }
  }
}

const nameOrder = new Intl.Collator('en', { sensitivity: 'base' })

describe('#getPollutantsRoute', () => {
  let server
  let englishReportId
  let welshReportId

  beforeAll(async () => {
    // Dynamic import needed due to config being updated by vitest-mongodb.
    // Starting the server loads src/lookups/pollutants.json.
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
      .insertMany(structuredClone([ENGLISH_FACILITY, WELSH_FACILITY]))
    await server.db
      .collection('reporting_years')
      .insertOne({ _id: 2025, status: 'open' })
    const { insertedIds } = await server.db
      .collection('draft_facility_reports')
      .insertMany([
        { nationalId: 'E119_160', reportingYear: 2025 },
        { nationalId: 'W119_160', reportingYear: 2025 }
      ])
    englishReportId = insertedIds[0].toHexString()
    welshReportId = insertedIds[1].toHexString()
    checkAccess.mockResolvedValue({ nationalIds: ['E119_160', 'W119_160'] })
  })

  afterAll(async () => {
    await server.stop({ timeout: 1000 })
  })

  function getPollutants(query, { headers = AUTH } = {}) {
    return server.inject({
      method: 'GET',
      url: `/pollutants?${new URLSearchParams(query)}`,
      headers
    })
  }

  async function offeredIds(query) {
    const response = await getPollutants(query)
    return response.result.pollutants.map(({ pollutantId }) => pollutantId)
  }

  function releases(reportId, mediumCode) {
    return { reportId, section: 'pollutant-releases', mediumCode }
  }

  describe('The lists', () => {
    test('Should list the active air pollutants by name, with no NRW extras, for a facility NRW does not regulate', async () => {
      const response = await getPollutants(releases(englishReportId, 'AIR'))

      expect(response.statusCode).toBe(200)
      const { pollutants } = response.result
      expect(pollutants).toHaveLength(62)
      expect(pollutants).toContainEqual({
        pollutantId: 3,
        name: 'Carbon dioxide (CO2)',
        categoryDescription: 'Greenhouse gases'
      })
      const names = pollutants.map(({ name }) => name)
      expect(names).toEqual(names.toSorted(nameOrder.compare))
      expect(checkAccess).toHaveBeenCalledWith({
        credential: 'abc',
        reportingYear: 2025
      })
    })

    test('Should add the NRW extras for air when NRW regulates the facility', async () => {
      const english = await offeredIds(releases(englishReportId, 'AIR'))
      const welsh = await offeredIds(releases(welshReportId, 'AIR'))

      expect(welsh).toHaveLength(75)
      expect(welsh).toEqual(expect.arrayContaining(english))
      expect(english).not.toContain(213)
      expect(welsh).toContain(213)
    })

    test.each([
      ['WATER', 71],
      ['LAND', 61]
    ])(
      'Should give both facilities the same %s list',
      async (mediumCode, length) => {
        const english = await offeredIds(releases(englishReportId, mediumCode))
        const welsh = await offeredIds(releases(welshReportId, mediumCode))

        expect(english).toHaveLength(length)
        expect(welsh).toEqual(english)
      }
    )

    test('Should give transfers to wastewater the water list', async () => {
      const transfers = await offeredIds({
        reportId: englishReportId,
        section: 'pollutant-transfers'
      })

      expect(transfers).toEqual(
        await offeredIds(releases(englishReportId, 'WATER'))
      )
    })

    test('Should not offer a pollutant that is no longer active', async () => {
      const welsh = await offeredIds(releases(welshReportId, 'AIR'))

      expect(
        await server.db.collection('pollutants').findOne({ _id: 223 })
      ).toMatchObject({ isActive: false, mediumCodes: ['AIR'] })
      expect(welsh).not.toContain(223)
    })

    test('Should leave out the NRW extras, and log it, when the facility is missing', async () => {
      // Imported here, not at the top: the logger reads the config, which
      // must wait for vitest-mongodb (see beforeAll).
      const { createLogger } =
        await import('#/common/helpers/logging/logger.js')
      const warnSpy = vi.spyOn(createLogger(), 'warn')
      await server.db
        .collection('facilities')
        .deleteOne({ nationalId: 'W119_160' })

      const welsh = await offeredIds(releases(welshReportId, 'AIR'))

      expect(welsh).toHaveLength(62)
      expect(warnSpy).toHaveBeenCalledWith(
        "National ID W119_160 has a report but isn't in facilities, so the NRW extras aren't offered"
      )
    })
  })

  describe('Refusals', () => {
    test('Should answer 401 before reading anything', async () => {
      const response = await getPollutants(releases(englishReportId, 'AIR'), {
        headers: {}
      })

      expect(response.statusCode).toBe(401)
      expect(checkAccess).not.toHaveBeenCalled()
    })

    test('Should answer 404 for an unknown report ID', async () => {
      const response = await getPollutants(releases(UNKNOWN_REPORT_ID, 'AIR'))

      expect(response.statusCode).toBe(404)
    })

    test("Should answer 403 for another facility's report", async () => {
      checkAccess.mockResolvedValue({ nationalIds: ['E119_160'] })

      const response = await getPollutants(releases(welshReportId, 'AIR'))

      expect(response.statusCode).toBe(403)
    })

    test.each([
      ['no report ID', { section: 'pollutant-releases', mediumCode: 'AIR' }],
      [
        'an ID that is not a report ID',
        { reportId: 'abc', section: 'pollutant-releases', mediumCode: 'AIR' }
      ],
      ['no section', { reportId: UNKNOWN_REPORT_ID, mediumCode: 'AIR' }],
      [
        'a section that picks no pollutant',
        {
          reportId: UNKNOWN_REPORT_ID,
          section: 'waste-transfers',
          mediumCode: 'AIR'
        }
      ],
      [
        'a release with no type',
        { reportId: UNKNOWN_REPORT_ID, section: 'pollutant-releases' }
      ],
      [
        'a type of release that does not exist',
        {
          reportId: UNKNOWN_REPORT_ID,
          section: 'pollutant-releases',
          mediumCode: 'SKY'
        }
      ],
      [
        'a type for a transfer to wastewater',
        {
          reportId: UNKNOWN_REPORT_ID,
          section: 'pollutant-transfers',
          mediumCode: 'WATER'
        }
      ]
    ])('Should answer 400 for %s', async (_case, query) => {
      const response = await getPollutants(query)

      expect(response.statusCode).toBe(400)
      expect(checkAccess).not.toHaveBeenCalled()
    })
  })
})
