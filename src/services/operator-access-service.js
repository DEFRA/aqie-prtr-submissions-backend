/**
What an operator can open: checked at the start of every operator call,
before any facility or report is read, so someone without access can't
learn which ones exist.
*/
import Boom from '@hapi/boom'
import { checkAccess } from '#/services/access-service.js'
import { getNewestOpenReportingYear } from '#/services/reporting-year-service.js'
/**
Returns `{ reportingYear, nationalIds }`: the newest open year, and the
facilities the credential can open in it. Throws 409 when no year is open,
and passes on the access check's 401 or 503.
*/
export async function getOperatorAccess(db, credential) {
  const reportingYear = await getNewestOpenReportingYear(db)
  const { nationalIds } = await checkAccess({ credential, reportingYear })
  return { reportingYear, nationalIds }
}
// Throws 403 when the facility isn't one the operator can open.
export function checkCanOpenFacility(nationalIds, nationalId) {
  if (!nationalIds.includes(nationalId)) {
    throw Boom.forbidden('The credential cannot open this facility')
  }
}
