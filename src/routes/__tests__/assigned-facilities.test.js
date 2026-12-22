import { notValidCredential } from '#/common/helpers/bearer-credential.js'
import { checkAccess } from '#/services/access-service.js'

vi.mock('#/services/access-service.js', () => ({ checkAccess: vi.fn() }))

// Only the fields the list reads, plus the uniquely indexed internalFacilityId.
const FACILITIES = [
  {
    internalFacilityId: `f-${'1'.repeat(32)}`,
    nationalId: 'E11_175',
    facilityName: 'Wavin Limited',
    address: {
      streetName: 'Crow Edge',
      cityName: 'Sheffield',
      postcode: 'S36 4HG'
    }
  },
  {
    internalFacilityId: `f-${'2'.repeat(32)}`,
    nationalId: 'E119_160',
    facilityName: 'Ibstock Brick Limited',
    address: {
      streetName: 'Station Lane, Birtley',
      cityName: 'Chester-le-Street',
      postcode: 'DH2 1AJ'
    }
  },
  {
    internalFacilityId: `f-${'3'.repeat(32)}`,
    nationalId: 'E11_178',
    facilityName: 'Michelmersh Brick',
    address: {
      streetName: 'Grimethorpe',
      cityName: 'Barnsley',
      postcode: 'S72 7BE'
    }
  }
]

describe('#assignedFacilitiesRoute', () => {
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
      .insertMany(structuredClone(FACILITIES))
    await server.db
      .collection('reporting_years')
      .insertOne({ _id: 2025, status: 'open' })
    checkAccess.mockResolvedValue({
      nationalIds: FACILITIES.map(({ nationalId }) => nationalId)
    })
  })

  afterAll(async () => {
    await server.stop({ timeout: 1000 })
  })

  function getList({
    url = '/assigned-facilities',
    headers = { authorization: 'Bearer a-credential' }
  } = {}) {
    return server.inject({ method: 'GET', url, headers })
  }

  test('Should list the facilities by name, each with its report, for the open year', async () => {
    const { insertedId } = await server.db
      .collection('draft_facility_reports')
      .insertOne({
        nationalId: 'E11_178',
        reportingYear: 2025,
        status: 'in-progress'
      })

    const response = await getList()

    expect(response.statusCode).toBe(200)
    expect(response.result).toEqual({
      reportingYear: 2025,
      facilities: [
        {
          reportId: null,
          nationalId: 'E119_160',
          facilityName: 'Ibstock Brick Limited',
          address: {
            streetName: 'Station Lane, Birtley',
            cityName: 'Chester-le-Street',
            postcode: 'DH2 1AJ'
          },
          status: 'not-started'
        },
        {
          reportId: insertedId.toHexString(),
          nationalId: 'E11_178',
          facilityName: 'Michelmersh Brick',
          address: {
            streetName: 'Grimethorpe',
            cityName: 'Barnsley',
            postcode: 'S72 7BE'
          },
          status: 'in-progress'
        },
        {
          reportId: null,
          nationalId: 'E11_175',
          facilityName: 'Wavin Limited',
          address: {
            streetName: 'Crow Edge',
            cityName: 'Sheffield',
            postcode: 'S36 4HG'
          },
          status: 'not-started'
        }
      ]
    })
  }) // Not 2025, so a list that guessed the year would fail this test.

  test('Should use the open year for the access check and the reports', async () => {
    await server.db.collection('reporting_years').deleteMany({})
    await server.db.collection('reporting_years').insertMany([
      { _id: 2023, status: 'open' },
      { _id: 2025, status: 'closed' }
    ])
    await server.db.collection('draft_facility_reports').insertMany([
      { nationalId: 'E11_175', reportingYear: 2023, status: 'approved' },
      { nationalId: 'E11_175', reportingYear: 2025, status: 'in-progress' }
    ])

    const response = await getList()

    expect(checkAccess).toHaveBeenCalledWith({
      credential: 'a-credential',
      reportingYear: 2023
    })
    expect(response.result.reportingYear).toBe(2023)
    expect(
      response.result.facilities.find(
        ({ nationalId }) => nationalId === 'E11_175'
      )
    ).toMatchObject({ status: 'approved' })
  })

  test('Should answer 409 when no year is open', async () => {
    await server.db.collection('reporting_years').deleteMany({})

    const response = await getList()

    expect(response.statusCode).toBe(409)
    expect(checkAccess).not.toHaveBeenCalled()
  })

  test.each([
    ['no Authorization header', {}],
    ['another scheme', { authorization: 'Basic YTpi' }]
  ])('Should answer 401 for %s', async (_name, headers) => {
    const response = await getList({ headers })

    expect(response.statusCode).toBe(401)
    expect(response.headers['www-authenticate']).toBe('Bearer')
    expect(checkAccess).not.toHaveBeenCalled()
  })

  test("Should pass on the access check's refusal", async () => {
    checkAccess.mockRejectedValue(notValidCredential())

    const response = await getList()

    expect(response.statusCode).toBe(401)
  }) // The backend decides the year, so a caller can't ask for another one.

  test('Should answer 400 to a query, such as a year', async () => {
    const response = await getList({
      url: '/assigned-facilities?reportingYear=2024'
    })

    expect(response.statusCode).toBe(400)
    expect(checkAccess).not.toHaveBeenCalled()
  })
})
