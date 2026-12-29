/**
Adding a pollutant release to a report (POST
facility-reports/{reportId}/pollutant-releases).
*/
import { randomUUID } from 'node:crypto'
import Boom from '@hapi/boom'
import { ObjectId } from 'mongodb'
import {
  ESTIMATED,
  ESTIMATED_METHOD_TYPE_CODE
} from '#/schemas/method-schema.js'
import { POLLUTANT_RELEASES } from '#/schemas/pollutant-schema.js'
import { logItemAdded } from '#/services/facility-report-log-service.js'
import {
  EDITABLE_STATUSES,
  isEditable
} from '#/services/facility-report-service.js'
import { isOfferedMethod } from '#/services/methods-service.js'
import { findOfferedPollutantById } from '#/services/pollutants-service.js'
/**
Adds the release to the report and returns its new `itemId`. `report` is
the report as read for the access check. Throws 409 when the report can't
change or already has this pollutant for this type of release, and 400
when the pollutant or the method isn't one the operator can pick.
*/
export async function addPollutantRelease(db, { reportId, report, release }) {
  checkCanChange(report.status)
  checkNotAdded(report.pollutantReleases, release)
  const methodTypeCode = storedMethodTypeCode(release)
  const pollutant = await checkPollutantAndMethod(db, {
    nationalId: report.nationalId,
    release,
    methodTypeCode
  })
  const item = newReleaseItem({ release, pollutant, methodTypeCode })
  const now = new Date()
  await pushRelease(db, { reportId, item, now })
  await logItemAdded(db, {
    reportId,
    section: POLLUTANT_RELEASES,
    item,
    changedAt: now
  })
  return item.itemId
}
function checkCanChange(status) {
  if (!isEditable(status)) {
    throw Boom.conflict('This report has been sent, so it cannot change')
  }
}
// S19: a pollutant is reported once for each type of release.
function checkNotAdded(releases, { pollutantId, mediumCode }) {
  const isAdded = releases.some(
    (release) =>
      release.pollutantId === pollutantId && release.mediumCode === mediumCode
  )
  if (isAdded) {
    throw Boom.conflict(
      'This pollutant has already been added for this type of release'
    )
  }
}
function storedMethodTypeCode({ methodBasisCode, methodTypeCode }) {
  return methodBasisCode === ESTIMATED
    ? ESTIMATED_METHOD_TYPE_CODE
    : methodTypeCode
}
// Throws 400 unless the pages offer the pollutant and the method. Returns the
// pollutant, whose code, name and category the item copies.
async function checkPollutantAndMethod(
  db,
  { nationalId, release, methodTypeCode }
) {
  // The two reads don't depend on each other, so they run together.
  const [pollutant, isMethodOffered] = await Promise.all([
    findOfferedPollutantById(db, {
      nationalId,
      section: POLLUTANT_RELEASES,
      mediumCode: release.mediumCode,
      pollutantId: release.pollutantId
    }),
    isOfferedMethod(db, {
      methodTypeCode,
      methodBasisCode: release.methodBasisCode
    })
  ])
  if (!pollutant) {
    throw Boom.badRequest(
      'This pollutant cannot be reported for this type of release'
    )
  }
  if (!isMethodOffered) {
    throw Boom.badRequest('This method cannot be picked for this basis')
  }
  return pollutant
}
function newReleaseItem({ release, pollutant, methodTypeCode }) {
  return {
    itemId: randomUUID(),
    mediumCode: release.mediumCode,
    pollutantId: release.pollutantId,
    // Copied from the pollutant, so the report shows them as they were.
    pollutantCode: pollutant.code,
    pollutantName: pollutant.name,
    pollutantCategoryCode: pollutant.categoryCode,
    totalQuantity: release.totalQuantity,
    accidentalQuantity: release.accidentalQuantity,
    methodBasisCode: release.methodBasisCode,
    methodTypeCode,
    methodDesignation: release.methodDesignation ?? null,
    // Asked only when the amount is far from last year's, which stays switched
    // off until last year's figures are in (D-148). Null until then.
    significantChangeReason: null
  }
}
// One update with the rules in its filter, so two saves at once can't break
// them. The checks above only give the clearer answers. The status stays as
// it is: a report is in progress from "Start report".
async function pushRelease(db, { reportId, item, now }) {
  const { matchedCount } = await db
    .collection('draft_facility_reports')
    .updateOne(
      {
        _id: ObjectId.createFromHexString(reportId),
        status: { $in: [...EDITABLE_STATUSES] },
        pollutantReleases: {
          $not: {
            $elemMatch: {
              pollutantId: item.pollutantId,
              mediumCode: item.mediumCode
            }
          }
        }
      },
      {
        $push: { pollutantReleases: item },
        $set: { updatedAt: now }
      }
    )
  if (matchedCount === 0) {
    throw Boom.conflict(
      'The report changed while this release was being saved. Open the report again and check it'
    )
  }
}
