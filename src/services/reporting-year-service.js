/**
The reporting year operators report on: the one open year in
reporting_years. An admin opens and closes it, and reports can change only
while it's open.
 */
import Boom from '@hapi/boom'
/**
Returns the open year, such as 2025. Throws 409 when no year is open, or
more than one is.
 */
export async function getOpenReportingYear(db) {
  const openYears = await db
    .collection('reporting_years')
    .find({ status: 'open' }, { projection: { _id: 1 } })
    .toArray()

  if (openYears.length === 0) {
    throw Boom.conflict('No reporting year is open')
  }
  if (openYears.length > 1) {
    throw Boom.conflict('More than one reporting year is open')
  }
  return openYears[0]._id
}
