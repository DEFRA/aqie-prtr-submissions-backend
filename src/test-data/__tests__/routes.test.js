import { readFileSync } from 'node:fs'

const TEST_FACILITIES = JSON.parse(
  readFileSync(new URL('../facilities.json', import.meta.url), 'utf8')
)

describe('#testDataRoutes', () => {
  let server

  async function createServerWith(testDataEnabled) {
    vi.stubEnv('TEST_DATA_ENABLED', testDataEnabled)
    vi.resetModules() // Dynamic import needed due to config being updated by vitest-mongodb
    const { createServer } = await import('#/server.js')
    server = await createServer()
    await server.initialize()
    await server.db.collection('facilities').deleteMany({})
    await server.db.collection('reporting_years').deleteMany({})
    await server.db.collection('draft_facility_reports').deleteMany({})
  }

  function call(method, url, payload) {
    return server.inject({ method, url, payload })
  }

  function count(collection, filter = {}) {
    return server.db.collection(collection).countDocuments(filter)
  }

  afterEach(async () => {
    await server.stop({ timeout: 1000 })
    vi.unstubAllEnvs()
  })

  describe('When switched on', () => {
    beforeEach(async () => {
      await createServerWith('true')
    })

    test('Should return the example facilities', async () => {
      const response = await call('GET', '/test-data/facilities/example')
      expect(response.statusCode).toBe(200)
      expect(response.result).toEqual(TEST_FACILITIES)
    })

    test('Should save the 8 test facilities', async () => {
      const response = await call(
        'POST',
        '/test-data/facilities',
        TEST_FACILITIES
      )

      expect(response.statusCode).toBe(200)
      expect(response.result).toEqual({ inserted: 8, replaced: 0 })
      expect(await count('facilities', { createdBy: 'import:test-data' })).toBe(
        8
      )
    })

    test('Should replace a facility that is sent again, edited', async () => {
      await call('POST', '/test-data/facilities', TEST_FACILITIES)
      const edited = { ...TEST_FACILITIES[0], facilityName: 'Edited name' }

      const response = await call('POST', '/test-data/facilities', [edited])

      expect(response.result).toEqual({ inserted: 0, replaced: 1 })
      expect(
        await server.db
          .collection('facilities')
          .findOne({ internalFacilityId: edited.internalFacilityId })
      ).toMatchObject({ facilityName: 'Edited name' })
      expect(await count('facilities')).toBe(8)
    })

    test.each([
      ['an empty list', []],
      [
        'a bad internalFacilityId',
        [{ ...TEST_FACILITIES[0], internalFacilityId: 'not-an-id' }]
      ],
      [
        'a field the facilities shape does not have',
        [{ ...TEST_FACILITIES[0], unexpected: true }]
      ]
    ])('Should refuse %s with 400', async (_name, payload) => {
      const response = await call('POST', '/test-data/facilities', payload)

      expect(response.statusCode).toBe(400)
      expect(await count('facilities')).toBe(0)
    })

    test('Should save a reporting year, and replace it when sent again', async () => {
      const first = await call('POST', '/test-data/reporting-years', {
        reportingYear: 2025,
        status: 'open'
      })
      const second = await call('POST', '/test-data/reporting-years', {
        reportingYear: 2025,
        status: 'closed'
      })

      expect(first.result).toEqual({ inserted: 1, replaced: 0 })
      expect(second.result).toEqual({ inserted: 0, replaced: 1 })
      expect(
        await server.db.collection('reporting_years').findOne({ _id: 2025 })
      ).toMatchObject({ status: 'closed', createdBy: 'import:test-data' })
    })

    test('Should refuse a reporting year status that does not exist', async () => {
      const response = await call('POST', '/test-data/reporting-years', {
        reportingYear: 2025,
        status: 'opened'
      })

      expect(response.statusCode).toBe(400)
    })

    test('Should remove only what the test data saved', async () => {
      await server.db.collection('facilities').insertOne({
        nationalId: 'OTHER-1',
        internalFacilityId: 'f-other',
        createdBy: 'import:public-2026-11'
      })
      await call('POST', '/test-data/facilities', TEST_FACILITIES)
      await call('POST', '/test-data/reporting-years', {
        reportingYear: 2025,
        status: 'open'
      })

      const response = await call('DELETE', '/test-data')

      expect(response.result).toEqual({
        facilitiesRemoved: 8,
        reportingYearsRemoved: 1
      })
      expect(await count('facilities')).toBe(1)
    })

    test('Should empty every collection but keep the indexes and the locks', async () => {
      await call('POST', '/test-data/facilities', TEST_FACILITIES)
      await server.db
        .collection('draft_facility_reports')
        .insertOne({ nationalId: 'E11_175', reportingYear: 2025 })
      await server.db.collection('mongo-locks').insertOne({ action: 'kept' })

      const response = await call('DELETE', '/collections')

      expect(response.result.emptied).toEqual(
        expect.arrayContaining(['draft_facility_reports', 'facilities'])
      )
      expect(response.result.emptied).not.toContain('mongo-locks')
      expect(await count('facilities')).toBe(0)
      expect(await count('draft_facility_reports')).toBe(0)
      expect(await count('mongo-locks', { action: 'kept' })).toBe(1)
      expect(await server.db.collection('facilities').indexes()).toContainEqual(
        expect.objectContaining({ key: { nationalId: 1 }, unique: true })
      )
    })
  })

  describe('When switched off', () => {
    beforeEach(async () => {
      await createServerWith('false')
    })

    test.each([
      ['GET', '/test-data/facilities/example'],
      ['POST', '/test-data/facilities'],
      ['POST', '/test-data/reporting-years'],
      ['DELETE', '/test-data'],
      ['DELETE', '/collections']
    ])('Should not have %s %s', async (method, url) => {
      const response = await call(method, url)

      expect(response.statusCode).toBe(404)
    })
  })
})
