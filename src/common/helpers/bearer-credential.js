import Boom from '@hapi/boom'
// "Bearer <credential>": the scheme in any case, one space, the credential.
const SCHEME = 'bearer '
/**
 * The one 401 for a missing, malformed or unknown credential, so the answer
 * never says which it was.
 */
export function notValidCredential() {
  return Boom.unauthorized(null, ['Bearer'])
}
/**
 * The credential from the Authorization header. Throws the 401 when it's
 * missing or isn't a Bearer credential.
 */
export function readBearerCredential(request) {
  const header = request.headers.authorization ?? ''
  const isBearer = header.slice(0, SCHEME.length).toLowerCase() === SCHEME
  const credential = header.slice(SCHEME.length)

  if (!isBearer || credential === '' || /\s/.test(credential)) {
    throw notValidCredential()
  }
  return credential
}
