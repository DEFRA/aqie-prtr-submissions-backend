describe('#checkAccess', () => {
  beforeEach(() => {
    vi.resetModules()
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  async function importWithStub(isEnabled) {
    vi.stubEnv('ACCESS_STUB_ENABLED', isEnabled)
    return import('#/services/access-service.js')
  }

  test('Should answer from the stub while it is on', async () => {
    const { checkAccess } = await importWithStub('true')

    await expect(
      checkAccess({ credential: 'stub-one-facility', reportingYear: 2025 })
    ).resolves.toEqual({ nationalIds: ['E119_160'] })
  })

  test('Should answer 503 while the stub is off, as nothing else can answer yet', async () => {
    const { checkAccess } = await importWithStub('false')

    await expect(
      checkAccess({ credential: 'stub-one-facility', reportingYear: 2025 })
    ).rejects.toMatchObject({ output: { statusCode: 503 } })
  })
})
