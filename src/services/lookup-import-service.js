/**
Imports the lookup lists from their files in src/lookups/ into MongoDB when
the service starts, one instance at a time (src/plugins/lookup-import.js).
Example: that's pollutants.json into `pollutants`.

A list is imported when its file has changed, or when records were deleted
or added by hand, since the last import. `lookup_imports` keeps the file's
SHA-256 and the record count from that import.

- On a laptop, in dev and in test, the collection is made the same as the
file: records that aren't in the file are deleted. That's the delete and
reload for corrections during development.
- Anywhere else, prod included, records are only added or updated, never
deleted, because reports point at their IDs. To stop offering a
pollutant there, set `isActive: false` in the file.

Every record is checked before anything is written. One bad record stops
the start, and nothing changes.
*/

import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { isDeepStrictEqual } from 'node:util'
import Joi from 'joi'
import { BSON } from 'mongodb'
import { config } from '#/config.js'
import { createLogger } from '#/common/helpers/logging/logger.js'
import { methodSchema } from '#/schemas/method-schema.js'
import { pollutantSchema } from '#/schemas/pollutant-schema.js'
const logger = createLogger()
// Each list is imported into the collection of the same name. The other
// lists are added here as their files are made.
const LOOKUP_LISTS = [
  {
    name: 'pollutants',
    file: new URL('../lookups/pollutants.json', import.meta.url),
    recordSchema: pollutantSchema
  },
  {
    name: 'methods',
    file: new URL('../lookups/methods.json', import.meta.url),
    recordSchema: methodSchema
  }
]
const ENVIRONMENTS_THAT_DELETE = new Set(['local', 'dev', 'test'])
// Set by the import, not in the file. There's no createdBy or updatedBy,
// because they would always name the import.
const STAMP_FIELDS = new Set(['createdAt', 'updatedAt'])
/**
Imports each list whose file has changed, and returns what happened to
each.
*/
export async function importLookupLists(db) {
  const results = []
  for (const list of LOOKUP_LISTS) {
    results.push(await importLookupList(db, list))
  }
  return results
}
/**
Imports one list, `{ name, file, recordSchema }`. Returns
`{ name, isChanged }` and, when it imported, `added`, `updated`, `deleted`
and `keptIds`.
*/
export async function importLookupList(db, { name, file, recordSchema }) {
  const text = await readFile(file, 'utf8')
  const fileSha256 = createHash('sha256').update(text).digest('hex')
  const collection = db.collection(name)
  const imports = db.collection('lookup_imports')
  const [lastImport, recordCount] = await Promise.all([
    imports.findOne({ _id: name }),
    collection.countDocuments()
  ])
  if (
    lastImport?.fileSha256 === fileSha256 &&
    lastImport.recordCount === recordCount
  ) {
    logger.info(`Lookup list ${name}: file unchanged, not imported`)
    return { name, isChanged: false }
  }
  const records = readRecords(name, recordSchema, text)
  const isDeleting = ENVIRONMENTS_THAT_DELETE.has(config.get('cdpEnvironment'))
  const result = await writeRecords(collection, records, isDeleting)
  await imports.updateOne(
    { _id: name },
    {
      $set: {
        fileSha256,
        recordCount: await collection.countDocuments(),
        importedAt: new Date()
      }
    },
    { upsert: true }
  )
  logger.info(
    `Lookup list ${name} imported: ${result.added} added, ${result.updated} updated, ${result.deleted} deleted`
  )
  if (result.keptIds.length > 0) {
    logger.warn(
      `Lookup list ${name}: ${result.keptIds.join(', ')} not in the file, kept because this environment never deletes`
    )
  }
  return { name, isChanged: true, ...result }
}
// Parses the file and checks every record. Throws, naming the list, if
// anything is wrong.
function readRecords(name, recordSchema, text) {
  const { error, value } = Joi.array()
    .items(recordSchema)
    .unique('_id')
    .min(1)
    .validate(parseJson(name, text), { abortEarly: false, convert: false })
  if (error) {
    throw new Error(`Lookup list ${name} not imported: ${error.message}`)
  }
  return value
}
function parseJson(name, text) {
  try {
    return BSON.EJSON.parse(text)
  } catch (err) {
    throw new Error(
      `Lookup list ${name} not imported: the file isn't valid JSON. ${err.message}`,
      { cause: err }
    )
  }
}
// Writes only the records that differ from the collection, so an unchanged
// record keeps its `updatedAt`.
async function writeRecords(collection, records, isDeleting) {
  const storedById = new Map(
    (await collection.find({}).toArray()).map((doc) => [doc._id, doc])
  )
  const fileIds = new Set(records.map((record) => record._id))
  const toAdd = records.filter((record) => !storedById.has(record._id))
  const toUpdate = records.filter(
    (record) =>
      storedById.has(record._id) &&
      !isSameRecord(storedById.get(record._id), record)
  )
  const notInFileIds = [...storedById.keys()].filter((id) => !fileIds.has(id))
  const now = new Date()
  const writes = [
    ...toAdd.map((record) => ({
      insertOne: {
        document: {
          ...record,
          createdAt: now,
          updatedAt: now
        }
      }
    })),
    // The whole record is replaced, so it matches the file exactly. Only when
    // it was first created is kept.
    ...toUpdate.map((record) => {
      const { createdAt } = storedById.get(record._id)
      return {
        replaceOne: {
          filter: { _id: record._id },
          replacement: {
            ...record,
            createdAt,
            updatedAt: now
          }
        }
      }
    })
  ]
  if (isDeleting && notInFileIds.length > 0) {
    writes.push({ deleteMany: { filter: { _id: { $in: notInFileIds } } } })
  }
  if (writes.length > 0) {
    await collection.bulkWrite(writes)
  }
  return {
    added: toAdd.length,
    updated: toUpdate.length,
    deleted: isDeleting ? notInFileIds.length : 0,
    keptIds: isDeleting ? [] : notInFileIds
  }
}
function isSameRecord(stored, record) {
  const storedFields = Object.fromEntries(
    Object.entries(stored).filter(([field]) => !STAMP_FIELDS.has(field))
  )
  return isDeepStrictEqual(storedFields, record)
}
