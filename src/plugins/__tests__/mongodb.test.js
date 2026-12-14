import { Db, MongoClient } from 'mongodb'
import { LockManager } from 'mongo-locks'

describe('#mongoDb', () => {
  let server

  describe('Set up', () => {
    beforeAll(async () => {
      // Dynamic import needed due to config being updated by vitest-mongodb
      const { createServer } = await import('#/server.js')

      server = await createServer()
      await server.initialize()
    })

    test('Server should have expected MongoDb decorators', () => {
      expect(server.db).toBeInstanceOf(Db)
      expect(server.mongoClient).toBeInstanceOf(MongoClient)
      expect(server.locker).toBeInstanceOf(LockManager)
    })

    test('MongoDb should have expected database name', () => {
      expect(server.db.databaseName).toBe('aqie-prtr-submissions-backend')
    })

    test('MongoDb should have expected namespace', () => {
      expect(server.db.namespace).toBe('aqie-prtr-submissions-backend')
    })

    test('Should index the pollutants by medium', async () => {
      const indexes = await server.db.collection('pollutants').indexes()

      expect(indexes).toContainEqual(
        expect.objectContaining({ key: { mediumCodes: 1 } })
      )
    })
  })

  describe('Shut down', () => {
    beforeAll(async () => {
      // Dynamic import needed due to config being updated by vitest-mongodb
      const { createServer } = await import('#/server.js')

      server = await createServer()
      await server.initialize()
    })

    test('Should close Mongo client on server stop', async () => {
      const closeSpy = vi.spyOn(server.mongoClient, 'close')
      await server.stop({ timeout: 1000 })

      expect(closeSpy).toHaveBeenCalledWith(true)
    })
    test('Should log error if closing Mongo client fails', async () => {
      const { createServer } = await import('#/server.js')
      const failingServer = await createServer()
      await failingServer.initialize()

      const error = new Error('close failed')
      const closeSpy = vi
        .spyOn(failingServer.mongoClient, 'close')
        .mockRejectedValueOnce(error)
      const errorSpy = vi.spyOn(failingServer.logger, 'error')

      await failingServer.stop({ timeout: 1000 })

      expect(errorSpy).toHaveBeenCalledWith(
        error,
        'failed to close mongo client'
      )

      closeSpy.mockRestore()
      await failingServer.mongoClient.close(true)
    })
  })
})
