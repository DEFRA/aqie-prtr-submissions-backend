/**
Which facilities a credential can open in a reporting year.

The contacts backend will answer this (POST /internal/access/check with
{ credential, reportingYear }), because only it knows what
a credential is: a magic link, or a token after a code (P-01, P-02). Until
then the stub answers. When that call is built, the routes and services
don't change: this file does, with config for the contacts backend.

The National IDs must come back exactly as facilities holds them: the
contacts backend matches the regulators' form ignoring capitals when
it loads it.
 */
import Boom from '@hapi/boom'
import { config } from '#/config.js'
import { checkAccessWithStub } from '#/services/access-stub.js'
/**
 * Returns `{ email, nationalIds }`. Throws 401 when the credential isn't
 * valid, and 503 while the stub is off, as nothing else can answer yet.
 */
export async function checkAccess({ credential, reportingYear }) {
  if (config.get('accessStub.isEnabled')) {
    return checkAccessWithStub({ credential, reportingYear })
  }
  throw Boom.serverUnavailable('The access check is not available yet')
}
