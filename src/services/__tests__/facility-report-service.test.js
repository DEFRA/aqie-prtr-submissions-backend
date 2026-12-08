import { MongoClient } from 'mongodb'

import {
  isEditable,
  openFacilityReport
} from '#/services/facility-report-service.js'

const { info } = vi.hoisted(() => ({ info: vi.fn() }))

vi.mock('#/common/helpers/logging/logger.js', () => ({
  createLogger: () => ({ info })
}))

describe('#openFacilityReport', () => {
  let client
  let db

  beforeAll(async () => {
    client = await MongoClient.connect(process.env.MONGO_URI)
    db = client.db('facility-report-service-test')
  })

  beforeEach(async () => {
    info.mockClear()
    await db.collection('facilities').deleteMany({})
    await db.collection('draft_facility_reports').deleteMany({})
  })

  afterAll(async () => {
    await client.close()
  })

  test('Should copy the INSPIRE ID, and null for a regulator the facility does not have', async () => {
    await db.collection('facilities').insertOne({
      nationalId: 'E11_175',
      facilityName: 'Jane Doe Pipes Ltd',
      internalFacilityId: `f-${'2'.repeat(32)}`,
      inspireMapping: { inspireId: 'UK.EA/AB123' }
    })

    await openFacilityReport(db, { nationalId: 'E11_175', reportingYear: 2025 })

    expect(
      await db.collection('draft_facility_reports').findOne()
    ).toMatchObject({ inspireId: 'UK.EA/AB123', regulatoryAuthority: null })
  })

  test('Should log the report ID and National ID once, when the report is created', async () => {
    await db.collection('facilities').insertOne({
      nationalId: 'E11_175',
      facilityName: 'Jane Doe Pipes Ltd',
      internalFacilityId: `f-${'2'.repeat(32)}`
    })

    const reportId = await openFacilityReport(db, {
      nationalId: 'E11_175',
      reportingYear: 2025
    })
    await openFacilityReport(db, { nationalId: 'E11_175', reportingYear: 2025 })

    expect(info).toHaveBeenCalledTimes(1)
    expect(info).toHaveBeenCalledWith(
      `Created report ${reportId} for facility E11_175, reporting year 2025`
    )
  })

  test('Should pass on a database error that is not a duplicate report', async () => {
    const failingDb = {
      collection: (name) =>
        name === 'facilities'
          ? { findOne: async () => ({ facilityName: 'Jane Doe Pipes Ltd' }) }
          : {
              findOneAndUpdate: async () => {
                throw new Error('connection lost')
              }
            }
    }

    await expect(
      openFacilityReport(failingDb, {
        nationalId: 'E11_175',
        reportingYear: 2025
      })
    ).rejects.toThrow('connection lost')
  })
})

describe('#isEditable', () => {
  test.each([
    ['not-started', true],
    ['in-progress', true],
    ['rejected', true],
    ['zero-return-submitted', false],
    ['submitted', false],
    ['approved', false],
    ['published', false]
  ])('Should say %s is editable: %s', (status, expected) => {
    expect(isEditable(status)).toBe(expected)
  })
})
