import { createHash } from 'node:crypto'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { BSON, MongoClient } from 'mongodb'

const POLLUTANTS_FILE = new URL(
  '../../lookups/pollutants.json',
  import.meta.url
)

// A valid pollutant record; each test changes what it needs.
function pollutant(_id, fields = {}) {
  return {
    _id,
    code: `CODE${_id}`,
    name: `Pollutant ${_id}`,
    alsoKnownAs: [],
    casNumber: null,
    categoryCode: null,
    categoryDescription: null,
    categoryVersionDate: null,
    isActive: true,
    mediumCodes: ['AIR'],
    isNrwOnly: false,
    whatIsIt: null,
    whatIsItUsedFor: null,
    whereDoesItComeFrom: null,
    affectsTheEnvironment: null,
    affectsHumanHealth: null,
    stepsToLimitImpacts: null,
    ...fields
  }
}

// The same record with `isNrwOnly` misspelt.
function withMisspeltField(record) {
  const { isNrwOnly, ...otherFields } = record
  return { ...otherFields, isNrwonly: isNrwOnly }
}

describe('#lookupImportService', () => {
  let client
  let db
  let folder // The service reads ENVIRONMENT through src/config.js when it's imported.

  async function serviceIn(environment) {
    vi.stubEnv('ENVIRONMENT', environment)
    vi.resetModules()
    const service = await import('#/services/lookup-import-service.js')
    const { pollutantSchema } = await import('#/schemas/pollutant-schema.js')
    const { createLogger } = await import('#/common/helpers/logging/logger.js')
    return { ...service, pollutantSchema, logger: createLogger() }
  }

  async function fileWith(records, fileName = 'pollutants.json') {
    const file = join(folder, fileName)
    await writeFile(file, BSON.EJSON.stringify(records))
    return file
  }

  function storedIds() {
    return db
      .collection('pollutants')
      .find({}, { projection: { _id: 1 } })
      .sort({ _id: 1 })
      .map(({ _id }) => _id)
      .toArray()
  }

  beforeAll(async () => {
    client = await MongoClient.connect(process.env.MONGO_URI)
    db = client.db('lookup-import-test')
    folder = await mkdtemp(join(tmpdir(), 'lookup-import-test-'))
  })

  beforeEach(async () => {
    await db.dropDatabase()
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  afterAll(async () => {
    await db.dropDatabase()
    await client.close()
    await rm(folder, { recursive: true, force: true })
  })

  describe('The pollutants file in src/lookups', () => {
    test('Should import all 113 pollutants, with their IDs as whole numbers and their dates as dates', async () => {
      const { importLookupLists } = await serviceIn('local')

      const results = await importLookupLists(db)

      expect(results).toContainEqual({
        name: 'pollutants',
        isChanged: true,
        added: 113,
        updated: 0,
        deleted: 0,
        keptIds: []
      })
      const pollutants = db.collection('pollutants')
      expect(await pollutants.countDocuments({ _id: { $type: 'int' } })).toBe(
        113
      )
      expect(
        await pollutants.countDocuments({
          categoryVersionDate: { $type: 'date' }
        })
      ).toBe(97)
      const co2 = await pollutants.findOne({ _id: 3 })
      expect(co2).toMatchObject({
        code: 'CO2',
        name: 'Carbon dioxide (CO2)',
        isActive: true,
        mediumCodes: ['AIR'],
        isNrwOnly: false,
        createdAt: expect.any(Date),
        updatedAt: expect.any(Date)
      })
      expect(co2).not.toHaveProperty('createdBy')
      expect(co2).not.toHaveProperty('updatedBy')
    })

    test('Should record the file fingerprint, and not import the same file again', async () => {
      const { importLookupLists } = await serviceIn('local')
      const fileSha256 = createHash('sha256')
        .update(await readFile(POLLUTANTS_FILE, 'utf8'))
        .digest('hex')

      await importLookupLists(db)
      const before = await db.collection('pollutants').findOne({ _id: 3 })
      const results = await importLookupLists(db)

      expect(results).toEqual([
        { name: 'pollutants', isChanged: false },
        { name: 'methods', isChanged: false }
      ])
      expect(
        await db.collection('lookup_imports').findOne({ _id: 'pollutants' })
      ).toMatchObject({
        fileSha256,
        recordCount: 113,
        importedAt: expect.any(Date)
      })
      expect(await db.collection('pollutants').findOne({ _id: 3 })).toEqual(
        before
      )
    })

    test('Should import again when the records were deleted by hand', async () => {
      const { importLookupLists } = await serviceIn('local')
      await importLookupLists(db)
      await db.collection('pollutants').deleteMany({})

      const results = await importLookupLists(db)

      expect(results).toEqual([
        expect.objectContaining({ isChanged: true, added: 113 }),
        { name: 'methods', isChanged: false }
      ])
      expect(await db.collection('pollutants').countDocuments()).toBe(113)
    })
  })

  describe('The methods file in src/lookups', () => {
    test('Should import all 22 methods, keyed by their code', async () => {
      const { importLookupLists } = await serviceIn('local')

      const results = await importLookupLists(db)

      expect(results).toContainEqual({
        name: 'methods',
        isChanged: true,
        added: 22,
        updated: 0,
        deleted: 0,
        keptIds: []
      })
      expect(
        await db.collection('methods').findOne({ _id: 'M_INT' })
      ).toMatchObject({
        methodTypeCode: 'M_INT',
        methodBasisCode: 'Measured',
        methodDescription:
          'Internationally approved CEN or ISO measurement standard.',
        isReleaseMethod: true,
        isTransferMethod: true,
        ricardoMethodId: null,
        isActive: true,
        displayName: 'International ISO or CEN standard',
        acronym: 'INT'
      }) // Ricardo's code for INT: kept, because old reports use it, but no
      // longer offered.
      expect(
        await db.collection('methods').findOne({ _id: 'M_ISO' })
      ).toMatchObject({ ricardoMethodId: 1, isActive: false }) // Kept, because old reports use it, but no longer offered.
      expect(
        await db.collection('methods').findOne({ _id: 'M_SSC' })
      ).toMatchObject({ isActive: false, displayName: null, acronym: null })
    }) // The public site shows a method's description, looked up by its code,
    // so old and new INT items must read the same there.

    test.each([
      ['M_INT', 'M_ISO'],
      ['C_INT', 'C_ISO']
    ])(
      'Should give %s the same public text as %s',
      async (newCode, oldCode) => {
        const { importLookupLists } = await serviceIn('local')
        await importLookupLists(db)
        const methods = db.collection('methods')
        const projection = {
          _id: 0,
          methodBasisCode: 1,
          methodTypeName: 1,
          methodDescription: 1,
          isReleaseMethod: 1,
          isTransferMethod: 1
        }

        expect(await methods.findOne({ _id: newCode }, { projection })).toEqual(
          await methods.findOne({ _id: oldCode }, { projection })
        )
      }
    )

    test('Should refuse a method on a page with no display name, and write nothing', async () => {
      const { importLookupList } = await serviceIn('local')
      const { methodSchema } = await import('#/schemas/method-schema.js')
      const unnamed = {
        _id: 'M_INT',
        methodTypeCode: 'M_INT',
        methodBasisCode: 'Measured',
        methodTypeName: null,
        methodDescription: null,
        isReleaseMethod: true,
        isTransferMethod: true,
        ricardoMethodId: null,
        isActive: true,
        displayName: null,
        acronym: 'INT'
      }

      await expect(
        importLookupList(db, {
          name: 'methods',
          recordSchema: methodSchema,
          file: await fileWith([unnamed], 'methods.json')
        })
      ).rejects.toThrow('"[0].displayName" contains an invalid value')
      expect(await db.collection('methods').countDocuments()).toBe(0)
    })
  })

  describe('A corrected file', () => {
    test.each(['local', 'dev', 'test'])(
      'Should make the collection the same as the file in %s',
      async (environment) => {
        const { importLookupList, pollutantSchema } =
          await serviceIn(environment)
        const list = { name: 'pollutants', recordSchema: pollutantSchema }
        await importLookupList(db, {
          ...list,
          file: await fileWith([pollutant(1), pollutant(2), pollutant(3)])
        })
        const correctedBefore = await db
          .collection('pollutants')
          .findOne({ _id: 1 })
        const unchangedBefore = await db
          .collection('pollutants')
          .findOne({ _id: 2 })

        const result = await importLookupList(db, {
          ...list,
          file: await fileWith(
            [
              pollutant(1, { name: 'Corrected name' }),
              pollutant(2),
              pollutant(4)
            ],
            'corrected.json'
          )
        })

        expect(result).toEqual({
          name: 'pollutants',
          isChanged: true,
          added: 1,
          updated: 1,
          deleted: 1,
          keptIds: []
        })
        expect(await storedIds()).toEqual([1, 2, 4])
        expect(
          await db.collection('pollutants').findOne({ _id: 1 })
        ).toMatchObject({
          name: 'Corrected name',
          createdAt: correctedBefore.createdAt
        })
        expect(await db.collection('pollutants').findOne({ _id: 2 })).toEqual(
          unchangedBefore
        )
      }
    )

    test('Should write no record when only the layout of the file changed', async () => {
      const { importLookupList, pollutantSchema } = await serviceIn('local')
      const list = { name: 'pollutants', recordSchema: pollutantSchema }
      const records = [pollutant(1), pollutant(2)]
      await importLookupList(db, { ...list, file: await fileWith(records) })
      const before = await db.collection('pollutants').find().toArray()
      const reformatted = join(folder, 'reformatted.json')
      await writeFile(reformatted, BSON.EJSON.stringify(records, null, 2))

      const result = await importLookupList(db, { ...list, file: reformatted })

      expect(result).toEqual({
        name: 'pollutants',
        isChanged: true,
        added: 0,
        updated: 0,
        deleted: 0,
        keptIds: []
      })
      expect(await db.collection('pollutants').find().toArray()).toEqual(before)
    })

    test.each(['prod', 'perf-test', 'ext-test'])(
      'Should only add or update in %s, and log the records it kept',
      async (environment) => {
        const { importLookupList, pollutantSchema, logger } =
          await serviceIn(environment)
        const warnSpy = vi.spyOn(logger, 'warn')
        const list = { name: 'pollutants', recordSchema: pollutantSchema }
        await importLookupList(db, {
          ...list,
          file: await fileWith([pollutant(1), pollutant(2), pollutant(3)])
        })

        const result = await importLookupList(db, {
          ...list,
          file: await fileWith(
            [pollutant(1, { isActive: false })],
            'corrected.json'
          )
        })

        expect(result).toMatchObject({
          updated: 1,
          deleted: 0,
          keptIds: [2, 3]
        })
        expect(await storedIds()).toEqual([1, 2, 3])
        expect(warnSpy).toHaveBeenCalledWith(
          'Lookup list pollutants: 2, 3 not in the file, kept because this environment never deletes'
        )
      }
    )
  })

  describe('A file with a mistake', () => {
    test.each([
      [
        'a medium that does not exist',
        [pollutant(1), pollutant(2, { mediumCodes: ['SKY'] })],
        '"[1].mediumCodes[0]" must be one of [AIR, WATER, LAND]'
      ],
      [
        'an active pollutant with no medium',
        [pollutant(1, { mediumCodes: [] })],
        '"[0].mediumCodes" must contain at least 1 items'
      ],
      [
        'two records with the same ID',
        [pollutant(1), pollutant(1)],
        '"[1]" contains a duplicate value'
      ],
      [
        'a misspelt field',
        [withMisspeltField(pollutant(1))],
        '"[0].isNrwOnly" is required. "[0].isNrwonly" is not allowed'
      ],
      ['an ID written as text', [pollutant('1')], '"[0]._id" must be a number'],
      ['no records', [], '"value" must contain at least 1 items']
    ])(
      'Should refuse %s and write nothing',
      async (_mistake, records, message) => {
        const { importLookupList, pollutantSchema } = await serviceIn('local')

        await expect(
          importLookupList(db, {
            name: 'pollutants',
            recordSchema: pollutantSchema,
            file: await fileWith(records)
          })
        ).rejects.toThrow(message)
        expect(await db.collection('pollutants').countDocuments()).toBe(0)
        expect(await db.collection('lookup_imports').countDocuments()).toBe(0)
      }
    )

    test('Should refuse a file that is not JSON', async () => {
      const { importLookupList, pollutantSchema } = await serviceIn('local')
      const file = join(folder, 'broken.json')
      await writeFile(file, '[{ "_id": 1, ')

      await expect(
        importLookupList(db, {
          name: 'pollutants',
          recordSchema: pollutantSchema,
          file
        })
      ).rejects.toThrow(
        "Lookup list pollutants not imported: the file isn't valid JSON"
      )
      expect(await db.collection('lookup_imports').countDocuments()).toBe(0)
    })
  })
})
