/**
TEMPORARY: remove the whole src/test-data folder once the real facilities
load from S3 in test.

Saves the test data to MongoDB, and removes it.
*/
// Marks what's saved here, so removeTestData removes only that.
const CREATED_BY = 'import:test-data'
// The template's lock collection (mongo-locks), which is never emptied.
const LOCK_COLLECTION = 'mongo-locks'
// Adds each facility, or replaces the one with the same internalFacilityId.
export async function saveTestFacilities(db, facilities) {
  const auditFields = createAuditFields()
  const result = await db.collection('facilities').bulkWrite(
    facilities.map((facility) => ({
      replaceOne: {
        filter: { internalFacilityId: facility.internalFacilityId },
        replacement: { ...facility, ...auditFields },
        upsert: true
      }
    }))
  )
  return { inserted: result.upsertedCount, replaced: result.matchedCount }
}
// Adds the reporting year, or replaces it.
export async function saveTestReportingYear(db, { reportingYear, status }) {
  const result = await db.collection('reporting_years').replaceOne(
    { _id: reportingYear },
    {
      status,
      approvedByEmail: null,
      approvedAt: null,
      publishedByEmail: null,
      publishedAt: null,
      ...createAuditFields()
    },
    { upsert: true }
  )
  return { inserted: result.upsertedCount, replaced: result.matchedCount }
}
export async function removeTestData(db) {
  const facilities = await db
    .collection('facilities')
    .deleteMany({ createdBy: CREATED_BY })
  const reportingYears = await db
    .collection('reporting_years')
    .deleteMany({ createdBy: CREATED_BY })
  return {
    facilitiesRemoved: facilities.deletedCount,
    reportingYearsRemoved: reportingYears.deletedCount
  }
}
// Deletes every document but keeps the collections and their indexes.
export async function emptyCollections(db) {
  const collections = await db
    .listCollections({ type: 'collection' }, { nameOnly: true })
    .toArray()
  const names = collections
    .map(({ name }) => name)
    .filter((name) => name !== LOCK_COLLECTION && !name.startsWith('system.'))
    .sort()
  for (const name of names) {
    await db.collection(name).deleteMany({})
  }
  return { emptied: names }
}
function createAuditFields() {
  const now = new Date()
  return {
    createdAt: now,
    createdBy: CREATED_BY,
    updatedAt: now,
    updatedBy: CREATED_BY
  }
}
