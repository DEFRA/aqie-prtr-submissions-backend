/**
A facility's report for a reporting year (draft_facility_reports) opening it the first time, and reading it.
*/
import Boom from '@hapi/boom'
import { ObjectId } from 'mongodb'
import { createLogger } from '#/common/helpers/logging/logger.js'

const logger = createLogger()

const DUPLICATE_KEY = 11000

// The report is made when the operator clicks Start report, so it starts
// in progress (D-151).
const STATUS_WHEN_OPENED = 'in-progress'

export const EDITABLE_STATUSES = new Set([
  'not-started',
  'in-progress',
  'rejected'
])
/**
Opens the facility's report for the year: creates it the first time,
copying the facility's details, and finds the same one after that.
Returns the report ID. Throws 404 when facilities has no such National ID,
and 409 when the facility already has a report for the year under another
National ID.
*/
export async function openFacilityReport(db, { nationalId, reportingYear }) {
  const facility = await findFacilityToCopy(db, nationalId)
  try {
    // Finds or creates in one step, so two clicks at once can't make two reports.
    const { value: report, lastErrorObject } = await db
      .collection('draft_facility_reports')
      .findOneAndUpdate(
        { nationalId, reportingYear },
        { $setOnInsert: newReport({ nationalId, reportingYear, facility }) },
        {
          upsert: true,
          returnDocument: 'after',
          projection: { _id: 1 },
          includeResultMetadata: true
        }
      )
    const reportId = report._id.toHexString() // `upserted` is set only when this call created the report.
    if (lastErrorObject?.upserted) {
      logger.info(
        `Created report ${reportId} for facility ${nationalId}, reporting year ${reportingYear}`
      )
    }
    return reportId
  } catch (error) {
    if (error.code === DUPLICATE_KEY && error.keyPattern?.internalFacilityId) {
      throw Boom.conflict(
        'This facility already has a report for the year under another National ID'
      )
    }
    throw error
  }
}
/**
The report with this ID in this reporting year. Throws 404 when there's
none.
*/
export async function findFacilityReport(db, { reportId, reportingYear }) {
  const report = await db.collection('draft_facility_reports').findOne(
    { _id: ObjectId.createFromHexString(reportId), reportingYear },
    {
      projection: {
        _id: 0,
        nationalId: 1,
        reportingYear: 1,
        facilityName: 1,
        status: 1,
        pollutantReleases: 1,
        pollutantTransfers: 1,
        wasteTransfers: 1
      }
    }
  )
  if (!report) {
    throw Boom.notFound('No report has this ID in the open reporting year')
  }
  return report
}
export function isEditable(status) {
  return EDITABLE_STATUSES.has(status)
}
// The facility details a new report copies. Throws 404 when facilities has
// no such National ID.
async function findFacilityToCopy(db, nationalId) {
  const facility = await db.collection('facilities').findOne(
    { nationalId },
    {
      projection: {
        _id: 0,
        facilityName: 1,
        internalFacilityId: 1,
        'inspireMapping.inspireId': 1,
        'competentAuthority.regulatoryAuthority': 1
      }
    }
  )
  if (!facility) {
    throw Boom.notFound('No facility has this National ID')
  }
  return facility
}
// A new report: the facility's details as they are today, and no items yet.
function newReport({ nationalId, reportingYear, facility }) {
  const now = new Date()
  return {
    nationalId,
    reportingYear,
    facilityName: facility.facilityName,
    internalFacilityId: facility.internalFacilityId,
    inspireId: facility.inspireMapping?.inspireId ?? null,
    regulatoryAuthority:
      facility.competentAuthority?.regulatoryAuthority ?? null,
    status: STATUS_WHEN_OPENED,
    pollutantReleases: [],
    pollutantTransfers: [],
    wasteTransfers: [],
    createdAt: now,
    updatedAt: now
  }
}
