import { getTraceId } from '@defra/hapi-tracing'
import { loggerOptions } from '#/plugins/logger-options.js'

vi.mock('@defra/hapi-tracing', () => ({ getTraceId: vi.fn() }))

describe('#loggerOptions mixin', () => {
  test('Should add trace id when present', () => {
    getTraceId.mockReturnValue('trace-123')
    expect(loggerOptions.mixin()).toEqual({ trace: { id: 'trace-123' } })
  })

  test('Should return empty object when no trace id', () => {
    getTraceId.mockReturnValue(null)
    expect(loggerOptions.mixin()).toEqual({})
  })
})
