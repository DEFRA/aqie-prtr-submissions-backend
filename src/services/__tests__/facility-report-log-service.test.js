import { ObjectId } from 'mongodb'

describe('#logItemAdded', () => {
  test('Should log an error with the entry, and not throw, when the entry cannot be written', async () => {
    // Imported here, not at the top: the logger reads the config, which must
    // wait for vitest-mongodb.
    const { logItemAdded } =
      await import('#/services/facility-report-log-service.js')
    const { createLogger } = await import('#/common/helpers/logging/logger.js')
    const errorSpy = vi.spyOn(createLogger(), 'error')
    const failure = new Error('The database is not answering')
    const db = {
      collection: () => ({ insertOne: vi.fn().mockRejectedValue(failure) })
    }
    const reportId = new ObjectId().toHexString()

    await logItemAdded(db, {
      reportId,
      section: 'pollutant-releases',
      item: { itemId: 'an-item' },
      changedAt: new Date('2026-12-15T10:00:00Z')
    })

    expect(errorSpy).toHaveBeenCalledWith(
      failure,
      expect.stringContaining(
        `Item an-item was added to report ${reportId}, but its log entry wasn't written: {"reportId":"${reportId}","event":"item-added"`
      )
    )
  })
})
