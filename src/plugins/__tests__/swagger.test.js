describe('#swagger', () => {
  let server

  async function createServerIn(environment) {
    vi.stubEnv('ENVIRONMENT', environment)
    vi.resetModules() // Dynamic import needed due to config being updated by vitest-mongodb
    const { createServer } = await import('#/server.js')
    server = await createServer()
    await server.initialize()
  }

  afterEach(async () => {
    await server.stop({ timeout: 1000 })
    vi.unstubAllEnvs()
  })

  test('Should serve the API docs outside prod', async () => {
    await createServerIn('dev')

    const response = await server.inject('/documentation')

    expect(response.statusCode).toBe(200)
  })

  test('Should not serve the API docs in prod', async () => {
    await createServerIn('prod')

    const response = await server.inject('/documentation')

    expect(response.statusCode).toBe(404)
  })
})
