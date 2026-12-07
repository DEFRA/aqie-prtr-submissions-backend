import { MongoClient } from 'mongodb'

import { getNewestOpenReportingYear } from '#/services/reporting-year-service.js'

describe('#getNewestOpenReportingYear', () => {
  let client
  let db

  beforeAll(async () => {
    client = await MongoClient.connect(process.env.MONGO_URI)
    db = client.db('reporting-year-service-test')
  })

  beforeEach(async () => {
    await db.collection('reporting_years').deleteMany({})
  })

  afterAll(async () => {
    await client.close()
  })

  test('Should give the open year', async () => {
    await db.collection('reporting_years').insertMany([
      { _id: 2024, status: 'published' },
      { _id: 2025, status: 'open' },
      { _id: 2026, status: 'closed' }
    ])

    expect(await getNewestOpenReportingYear(db)).toBe(2025)
  })

  test('Should give the newest open year when an older one is reopened for corrections', async () => {
    // The older year goes in first, so the test fails unless the newest is picked.
    await db.collection('reporting_years').insertMany([
      { _id: 2023, status: 'open' },
      { _id: 2024, status: 'closed' },
      { _id: 2025, status: 'open' }
    ])

    expect(await getNewestOpenReportingYear(db)).toBe(2025)
  })

  test('Should answer 409 when no year is open', async () => {
    await db
      .collection('reporting_years')
      .insertOne({ _id: 2025, status: 'closed' })

    await expect(getNewestOpenReportingYear(db)).rejects.toMatchObject({
      message: 'No reporting year is open',
      output: { statusCode: 409 }
    })
  })
})
