import { MongoClient } from 'mongodb'

import { findAssignedFacilities } from '#/services/assigned-facilities-service.js'

const { warn } = vi.hoisted(() => ({ warn: vi.fn() }))

vi.mock('#/common/helpers/logging/logger.js', () => ({
  createLogger: () => ({ warn })
}))

// What a facility with no address in facilities gets.
const NO_ADDRESS = { streetName: null, cityName: null, postcode: null }

describe('#findAssignedFacilities', () => {
  let client
  let db

  beforeAll(async () => {
    client = await MongoClient.connect(process.env.MONGO_URI)
    db = client.db('assigned-facilities-service-test')
  })

  beforeEach(async () => {
    await db.collection('facilities').deleteMany({})
    await db.collection('draft_facility_reports').deleteMany({})
  })

  afterAll(async () => {
    await client.close()
  })

  function givenFacilities(facilities) {
    return db.collection('facilities').insertMany(facilities)
  }

  test('Should list each facility with its report for the year, and not-started without one', async () => {
    await givenFacilities([
      { nationalId: 'E11_175', facilityName: 'Wavin Limited' },
      { nationalId: 'E11_178', facilityName: 'Michelmersh Brick' }
    ])
    const { insertedIds } = await db
      .collection('draft_facility_reports')
      .insertMany([
        { nationalId: 'E11_178', reportingYear: 2025, status: 'rejected' },
        { nationalId: 'E11_175', reportingYear: 2024, status: 'approved' }
      ])

    const facilities = await findAssignedFacilities(db, {
      nationalIds: ['E11_175', 'E11_178'],
      reportingYear: 2025
    })

    expect(facilities).toEqual([
      {
        reportId: insertedIds[0].toHexString(),
        nationalId: 'E11_178',
        facilityName: 'Michelmersh Brick',
        address: NO_ADDRESS,
        status: 'rejected'
      },
      {
        reportId: null,
        nationalId: 'E11_175',
        facilityName: 'Wavin Limited',
        address: NO_ADDRESS,
        status: 'not-started'
      }
    ])
  })

  test('Should give the address lines the start page shows, with null for a missing one', async () => {
    await givenFacilities([
      {
        nationalId: 'E11_175',
        facilityName: 'Wavin Limited',
        address: {
          streetName: 'Crow Edge',
          cityName: 'Sheffield',
          postcode: 'S36 4HG',
          countyName: 'South Yorkshire',
          countryName: 'United Kingdom'
        }
      },
      {
        nationalId: 'E11_178',
        facilityName: 'Michelmersh Brick',
        address: { streetName: 'Grimethorpe', cityName: null }
      },
      { nationalId: 'E11_179', facilityName: 'Ardagh Glass Barnsley' }
    ])

    const facilities = await findAssignedFacilities(db, {
      nationalIds: ['E11_175', 'E11_178', 'E11_179'],
      reportingYear: 2025
    })

    expect(facilities.map(({ address }) => address)).toEqual([
      NO_ADDRESS,
      { streetName: 'Grimethorpe', cityName: null, postcode: null },
      { streetName: 'Crow Edge', cityName: 'Sheffield', postcode: 'S36 4HG' }
    ])
  }) // Only both the capitals rule and the National ID tie-break give this order.

  test('Should sort by name ignoring capitals, then by National ID', async () => {
    await givenFacilities([
      { nationalId: 'E3', facilityName: 'wavin' },
      { nationalId: 'E2', facilityName: 'WAVIN' },
      { nationalId: 'E1', facilityName: 'Ibstock' }
    ])

    const facilities = await findAssignedFacilities(db, {
      nationalIds: ['E3', 'E2', 'E1'],
      reportingYear: 2025
    })

    expect(facilities.map(({ nationalId }) => nationalId)).toEqual([
      'E1',
      'E2',
      'E3'
    ])
  })

  test('Should leave out and log a National ID that facilities does not have', async () => {
    await givenFacilities([
      { nationalId: 'E11_175', facilityName: 'Wavin Limited' }
    ])

    const facilities = await findAssignedFacilities(db, {
      nationalIds: ['E11_175', 'E99_999'],
      reportingYear: 2025
    })

    expect(facilities.map(({ nationalId }) => nationalId)).toEqual(['E11_175'])
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('E99_999'))
  })

  test('Should give an empty list when the person has no facilities', async () => {
    const facilities = await findAssignedFacilities(db, {
      nationalIds: [],
      reportingYear: 2025
    })

    expect(facilities).toEqual([])
  })
})
