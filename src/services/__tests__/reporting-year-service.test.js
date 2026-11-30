import { MongoClient } from 'mongodb'

import { getOpenReportingYear } from '#/services/reporting-year-service.js'

describe('#getOpenReportingYear', () => {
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

  test('Should give the one open year', async () => {
    await db.collection('reporting_years').insertMany([
      { _id: 2024, status: 'published' },
      { _id: 2025, status: 'open' },
      { _id: 2026, status: 'closed' }
    ])

    expect(await getOpenReportingYear(db)).toBe(2025)
  })

  test.each([
    ['no year is open', [], 'No reporting year is open'],
    ['two years are open', [2025, 2026], 'More than one reporting year is open']
  ])('Should answer 409 when %s', async (_name, openYears, message) => {
    for (const year of openYears) {
      await db
        .collection('reporting_years')
        .insertOne({ _id: year, status: 'open' })
    }

    await expect(getOpenReportingYear(db)).rejects.toMatchObject({
      message,
      output: { statusCode: 409 }
    })
  })
})
