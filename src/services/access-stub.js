/**
TEMPORARY: remove once the contacts backend answers the access check.

Test credentials, so the facility list works before prtr-contacts-backend
is built. Only while ACCESS_STUB_ENABLED is true, which the service refuses
in prod (src/config.js). The National IDs are the 8 test facilities. The
emails are made up. Every reporting year gets the same answer.
 */
import { notValidCredential } from '#/common/helpers/bearer-credential.js'
const TEST_PEOPLE = new Map([
  ['stub-one-facility', ['E119_160']],
  [
    'stub-several-facilities',
    [
      'E119_158',
      'E119_159',
      'E119_160',
      'E119_161',
      'E11_175',
      'E11_177',
      'E11_178',
      'E11_179'
    ]
  ],
  ['stub-no-facilities', []]
])
/**
Returns `{ nationalIds: [] }` for a test credential. Any other gets the
same 401 as a missing one.
 */
export function checkAccessWithStub({ credential }) {
  const nationaIds = TEST_PEOPLE.get(credential)
  if (!nationaIds) {
    throw notValidCredential()
  }
  // A copy, so a caller can't change the list.
  return { nationalIds: [...nationaIds] }
}
