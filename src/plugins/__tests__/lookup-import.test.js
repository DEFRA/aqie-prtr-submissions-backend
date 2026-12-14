import { setTimeout } from 'node:timers/promises'

import { lookupImport } from '#/plugins/lookup-import.js'
import { importLookupLists } from '#/services/lookup-import-service.js'

vi.mock('node:timers/promises', () => ({ setTimeout: vi.fn() }))
vi.mock('#/services/lookup-import-service.js', () => ({
  importLookupLists: vi.fn()
}))

function serverWith(lock) {
  return {
    db: {},
    locker: { lock: vi.fn().mockResolvedValue(lock) },
    logger: { info: vi.fn(), error: vi.fn() }
  }
}

describe('#lookupImport', () => {
  test('Should import the lookup lists under the lock, then free it', async () => {
    const lock = { free: vi.fn() }
    const server = serverWith(lock)

    await lookupImport.plugin.register(server)

    expect(server.locker.lock).toHaveBeenCalledWith('lookup-import')
    expect(importLookupLists).toHaveBeenCalledWith(server.db)
    expect(importLookupLists.mock.invocationCallOrder[0]).toBeLessThan(
      lock.free.mock.invocationCallOrder[0]
    )
  })

  test('Should wait while another instance holds the lock', async () => {
    const lock = { free: vi.fn() }
    const server = serverWith(lock)
    server.locker.lock.mockResolvedValueOnce(null)

    await lookupImport.plugin.register(server)

    expect(server.locker.lock).toHaveBeenCalledTimes(2)
    expect(server.logger.info).toHaveBeenCalledWith(
      'Another instance is importing the lookup lists: waiting for it'
    )
    expect(setTimeout).toHaveBeenCalledWith(1000)
    expect(importLookupLists).toHaveBeenCalled()
    expect(lock.free).toHaveBeenCalled()
  })

  test('Should stop the start when the lock never comes free', async () => {
    const server = serverWith(null)

    await expect(lookupImport.plugin.register(server)).rejects.toThrow(
      'Timed out waiting for the lookup import lock'
    )
    expect(server.locker.lock).toHaveBeenCalledTimes(120)
    expect(server.logger.info).toHaveBeenCalledTimes(1)
    expect(importLookupLists).not.toHaveBeenCalled()
  })

  test('Should log a failed import, free the lock and stop the start', async () => {
    const lock = { free: vi.fn() }
    const server = serverWith(lock)
    const error = new Error('Lookup list pollutants not imported')
    importLookupLists.mockRejectedValueOnce(error)

    await expect(lookupImport.plugin.register(server)).rejects.toThrow(error)
    expect(server.logger.error).toHaveBeenCalledWith(
      error,
      'Lookup lists not imported'
    )
    expect(lock.free).toHaveBeenCalled()
  })
})
