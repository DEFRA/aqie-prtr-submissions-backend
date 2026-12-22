/**
List my facilities (GET /assigned-facilities): the National IDs come from
the access check, the names and addresses from facilities, and each
report's ID and status from draft_facility_reports.
*/
import { createLogger } from '#/common/helpers/logging/logger.js'
const logger = createLogger()
// A facility with no report yet for the year.
const NOT_STARTED = 'not-started'
/**
Returns `[{ reportId, nationalId, facilityName, address, status }]`, sorted
by name. `reportId` is null until the facility's report for the year is
opened.
*/
export async function findAssignedFacilities(
  db,
  { nationalIds, reportingYear }
) {
  if (nationalIds.length === 0) {
    return []
  }
  const [facilities, reports] = await Promise.all([
    db
      .collection('facilities')
      .find(
        { nationalId: { $in: nationalIds } },
        {
          projection: {
            _id: 0,
            nationalId: 1,
            facilityName: 1,
            'address.streetName': 1,
            'address.cityName': 1,
            'address.postcode': 1
          }
        }
      )
      .toArray(),
    db
      .collection('draft_facility_reports')
      .find(
        { nationalId: { $in: nationalIds }, reportingYear },
        { projection: { nationalId: 1, status: 1 } }
      )
      .toArray()
  ])
  logMissingFacilities(nationalIds, facilities)
  const reportsByNationalId = new Map(
    reports.map((report) => [report.nationalId, report])
  )
  return facilities
    .map(({ nationalId, facilityName, address }) => {
      const report = reportsByNationalId.get(nationalId)
      return {
        reportId: report ? report._id.toHexString() : null,
        nationalId,
        facilityName,
        // The lines the start page shows under the name. A line the register
        // doesn't have is null.
        address: {
          streetName: address?.streetName ?? null,
          cityName: address?.cityName ?? null,
          postcode: address?.postcode ?? null
        },
        status: report ? report.status : NOT_STARTED
      }
    })
    .sort(byFacilityName)
}
function byFacilityName(a, b) {
  return (
    a.facilityName.localeCompare(b.facilityName, 'en', {
      sensitivity: 'base'
    }) || a.nationalId.localeCompare(b.nationalId)
  )
}
// A National ID the access check gives but facilities doesn't have can't be
// listed, so it's logged for the team to fix rather than dropped unseen.
function logMissingFacilities(nationalIds, facilities) {
  const foundNationalIds = new Set(
    facilities.map((facility) => facility.nationalId)
  )
  const missingNationalIds = nationalIds.filter(
    (nationalId) => !foundNationalIds.has(nationalId)
  )
  if (missingNationalIds.length > 0) {
    logger.warn(
      `National IDs from the access check that aren't in facilities: ${missingNationalIds.join(', ')}`
    )
  }
}
