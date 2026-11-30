import Boom from '@hapi/boom'
// "Bearer <credential>": the scheme in any case, one space, the credential.
const BEARER_HEADER = /^Bearer (\S+)$/i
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
  const credential = BEARER_HEADER.exec(request.headers.authorization ?? '')
  if (!credential) {
    throw notValidCredential()
  }
  return credential[1]
}
