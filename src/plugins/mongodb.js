import { MongoClient } from 'mongodb'
import { LockManager } from 'mongo-locks'

export const mongoDb = {
  plugin: {
    name: 'mongodb',
    version: '1.0.0',
    register: async function (server, options) {
      server.logger.info('Setting up MongoDb')

      const client = await MongoClient.connect(options.mongoUrl, {
        ...options.mongoOptions
      })

      const databaseName = options.databaseName
      const db = client.db(databaseName)
      const locker = new LockManager(db.collection('mongo-locks'))

      await createIndexes(db)

      server.logger.info(`MongoDb connected to ${databaseName}`)

      server.decorate('server', 'mongoClient', client)
      server.decorate('server', 'db', db)
      server.decorate('server', 'locker', locker)
      server.decorate('request', 'db', () => db, { apply: true })
      server.decorate('request', 'locker', () => locker, { apply: true })

      server.events.on('stop', async () => {
        server.logger.info('Closing Mongo client')
        try {
          await client.close(true)
        } catch (e) {
          server.logger.error(e, 'failed to close mongo client')
        }
      })
    }
  }
}

async function createIndexes(db) {
  await db.collection('mongo-locks').createIndex({ id: 1 })

  // Example of how to create a mongodb index. Remove as required
  await db.collection('facilities').createIndexes([
    { key: { nationalId: 1 }, unique: true },
    { key: { internalFacilityId: 1 }, unique: true },
    {
      key: { 'inspireMapping.inspireId': 1 },
      unique: true,
      partialFilterExpression: {
        'inspireMapping.inspireId': { $type: 'string' }
      }
    }
  ])

  await db.collection('draft_facility_reports').createIndexes([
    { key: { nationalId: 1, reportingYear: 1 }, unique: true }, // One report per facility per year, even under two National IDs.
    {
      key: { internalFacilityId: 1, reportingYear: 1 },
      unique: true,
      partialFilterExpression: { internalFacilityId: { $type: 'string' } }
    }
  ])

  //The pollutants call finds the pollutants for one medium.
  await db.collection('pollutants').createIndexes([{ key: { mediumCodes: 1 } }])

  // A report's history, in order, for the review page.
  await db
    .collection('facility_report_logs')
    .createIndexes([{ key: { reportId: 1, changedAt: 1 } }])
}
