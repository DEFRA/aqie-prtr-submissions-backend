import { checkAccess } from '#/services/access-service.js'

vi.mock('#/services/access-service.js', () => ({ checkAccess: vi.fn() }))

describe('#getMethodsRoute', () => {
  let server

  beforeAll(async () => {
    // Dynamic import needed due to config being updated by vitest-mongodb.
    // Starting the server loads src/lookups/methods.json.
    const { createServer } = await import('#/server.js')
    server = await createServer()
    await server.initialize()
  })

  afterAll(async () => {
    await server.stop({ timeout: 1000 })
  })

  function getMethods(query) {
    return server.inject({
      method: 'GET',
      url: `/methods?${new URLSearchParams(query)}`
    })
  }

  function acronyms(response) {
    return response.result.methods.map(({ acronym }) => acronym)
  }

  test('Should list the methods of measurement as the page shows them, with no credential', async () => {
    const response = await getMethods({ methodBasisCode: 'Measured' })

    expect(response.statusCode).toBe(200)
    expect(acronyms(response)).toEqual([
      'ALT',
      'CRM',
      'INT',
      'NRB',
      'OTH',
      'PER',
      'WEIGH'
    ])
    expect(response.result.methods).toContainEqual({
      methodTypeCode: 'M_INT',
      displayName: 'International ISO or CEN standard',
      acronym: 'INT',
      isDesignationRequired: true
    })
    expect(checkAccess).not.toHaveBeenCalled()
  })

  test('Should leave out M_SSC and M_ISO, which the pages no longer offer', async () => {
    const response = await getMethods({ methodBasisCode: 'Measured' })

    const codes = response.result.methods.map(
      ({ methodTypeCode }) => methodTypeCode
    )
    expect(codes).not.toContain('M_SSC')
    expect(codes).not.toContain('M_ISO')
  })

  test('Should list the methods of calculation in the order of the page, with only C_INT needing a designation', async () => {
    const response = await getMethods({ methodBasisCode: 'Calculated' })

    expect(acronyms(response)).toEqual([
      'ALT',
      'EMEP',
      'ETS',
      'INT',
      'IPCC',
      'MAB',
      'NRB',
      'OTH',
      'PER',
      'SSC'
    ])
    const needingDesignation = response.result.methods
      .filter(({ isDesignationRequired }) => isDesignationRequired)
      .map(({ methodTypeCode }) => methodTypeCode)
    expect(needingDesignation).toEqual(['C_INT'])
  })

  test.each([
    ['no basis', {}],
    ['Estimated, which has no method page', { methodBasisCode: 'Estimated' }],
    ['a basis that does not exist', { methodBasisCode: 'Guessed' }]
  ])('Should answer 400 for %s', async (_case, query) => {
    const response = await getMethods(query)

    expect(response.statusCode).toBe(400)
  })
})
