describe('#config', () => {
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.resetModules()
  })

  test('Should use production log defaults when NODE_ENV is production', async () => {
    vi.stubEnv('NODE_ENV', 'production')
    vi.resetModules()
    const { config } = await import('#/config.js')

    expect(config.get('log.format')).toBe('ecs')
    expect(config.get('log.redact')).toEqual([
      'req.headers.authorization',
      'req.headers.cookie',
      'res.headers'
    ])
  })

  test('Should throw when test data is enabled in prod', async () => {
    vi.stubEnv('TEST_DATA_ENABLED', 'true')
    vi.stubEnv('ENVIRONMENT', 'prod')
    vi.resetModules()

    await expect(import('#/config.js')).rejects.toThrow(
      'Test_Data_enabled must not be true in production environment'
    )
  })

  test('Should allow test data outside prod', async () => {
    vi.stubEnv('TEST_DATA_ENABLED', 'true')
    vi.stubEnv('ENVIRONMENT', 'dev')
    vi.resetModules()

    const { config } = await import('#/config.js')
    expect(config.get('testData.isEnabled')).toBe(true)
  })
})
