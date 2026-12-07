/**
The reporting years (reporting_years). An admin opens and closes each one,
and reports can change only while their year is open. More than one year
can be open: an older year is reopened for corrections while the newest is
open.
*/
import Boom from '@hapi/boom'
/**
The year the operator journey uses: the newest open year, such as 2025.
Older open years are only for corrections. Throws 409 when no year is open.
*/
export async function getNewestOpenReportingYear(db) {
  const newest = await db
    .collection('reporting_years')
    .findOne({ status: 'open' }, { sort: { _id: -1 }, projection: { _id: 1 } })
  if (!newest) {
    throw Boom.conflict('No reporting year is open')
  }
  return newest._id
}
