import { readBearerCredential } from '#/common/helpers/bearer-credential.js'

function requestWith(authorization) {
  return { headers: authorization === undefined ? {} : { authorization } }
}

describe('#readBearerCredential', () => {
  test.each(['Bearer abc-123', 'bearer abc-123'])(
    'Should read the credential from "%s"',
    (authorization) => {
      expect(readBearerCredential(requestWith(authorization))).toBe('abc-123')
    }
  )

  test.each([
    ['no header', undefined],
    ['another scheme', 'Basic YTpi'],
    ['an empty credential', 'Bearer '],
    ['a credential with a space in it', 'Bearer abc 123']
  ])('Should answer 401 for %s', (_name, authorization) => {
    expect(() => readBearerCredential(requestWith(authorization))).toThrow(
      expect.objectContaining({
        output: expect.objectContaining({
          statusCode: 401,
          headers: { 'WWW-Authenticate': 'Bearer' }
        })
      })
    )
  })
})
