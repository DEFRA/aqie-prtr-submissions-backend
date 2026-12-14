/**
Imports the lookup lists in src/lookups into MongoDB when the service
starts, before it takes any request (src/services/lookup-import-service.js).

One instance imports at a time, so two instances starting together never
write the same records at once. The one that waits finds nothing changed.
*/
import { setTimeout } from 'node:timers/promises'
import { importLookupLists } from '#/services/lookup-import-service.js'
const LOCK = 'lookup-import'
// Up to two minutes: a lock left by a stopped instance can last that long
// before mongo-locks removes it.
const LOCK_ATTEMPTS = 120
const LOCK_WAIT_MS = 1000
export const lookupImport = {
  plugin: {
    name: 'lookup-import',
    register: async function (server) {
      const lock = await waitForLock(server.locker, server.logger)
      try {
        await importLookupLists(server.db)
      } catch (error) {
        // The service doesn't start. This line says why, in its logs.
        server.logger.error(error, 'Lookup lists not imported')
        throw error
      } finally {
        await lock.free()
      }
    }
  }
}
async function waitForLock(locker, logger) {
  for (let attempt = 1; attempt <= LOCK_ATTEMPTS; attempt++) {
    const lock = await locker.lock(LOCK)
    if (lock) {
      return lock
    }
    // Said once, so a slow start is explained in the logs.
    if (attempt === 1) {
      logger.info(
        'Another instance is importing the lookup lists: waiting for it'
      )
    }
    await setTimeout(LOCK_WAIT_MS)
  }
  throw new Error('Timed out waiting for the lookup import lock')
}
