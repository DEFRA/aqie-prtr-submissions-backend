const { mockLogger, mockStartServer } = vi.hoisted(() => ({
  mockLogger: { info: vi.fn(), error: vi.fn() },
  mockStartServer: vi.fn()
}))

vi.mock('#/common/helpers/start-server.js', () => ({
  startServer: mockStartServer
}))
vi.mock('#/common/helpers/logging/logger.js', () => ({
  createLogger: () => mockLogger
}))

describe('#index', () => {
  let startServerCalled
  let unhandledRejectionHandler

  beforeAll(async () => {
    const onSpy = vi.spyOn(process, 'on').mockImplementation(() => process)

    await import('#/index.js')

    // Capture now — clearMocks wipes call history before each test
    startServerCalled = mockStartServer.mock.calls.length > 0
    unhandledRejectionHandler = onSpy.mock.calls.find(
      ([event]) => event === 'unhandledRejection'
    )?.[1]

    onSpy.mockRestore()
  })

  afterEach(() => {
    process.exitCode = undefined
  })

  test('Should start the server', () => {
    expect(startServerCalled).toBe(true)
  })

  test('Should log and set exit code on unhandled rejection', () => {
    const error = new Error('boom')

    unhandledRejectionHandler(error)

    expect(mockLogger.info).toHaveBeenCalledWith('Unhandled rejection')
    expect(mockLogger.error).toHaveBeenCalledWith(error)
    expect(process.exitCode).toBe(1)
  })
})
