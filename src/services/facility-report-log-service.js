/**
The change log, facility_report_logs: one entry for
every change to a report, never updated. It is the audit trail and the
history the review page shows.
*/
import { ObjectId } from 'mongodb'
import { createLogger } from '#/common/helpers/logging/logger.js'
const logger = createLogger()
// An operator signs in with their facility's link, so a change is traced to
// the link, never to a person. The link itself is never stored: it works
// like a password.
export const CHANGED_BY_FACILITY_LINK = 'facility-link'
/**
Records that an operator added an item. Called after the item is saved.
The two writes aren't in one transaction, because the local and test
MongoDB aren't replica sets. So a failed log write doesn't undo the change:
it is logged as an error with the whole entry, to be put back by hand.
*/
export async function logItemAdded(db, { reportId, section, item, changedAt }) {
  const entry = {
    reportId: ObjectId.createFromHexString(reportId),
    event: 'item-added',
    section,
    itemId: item.itemId,
    before: null,
    after: item,
    changedBy: CHANGED_BY_FACILITY_LINK,
    changedAt
  }
  try {
    await db.collection('facility_report_logs').insertOne(entry)
  } catch (error) {
    logger.error(
      error,
      `Item ${item.itemId} was added to report ${reportId}, but its log entry wasn't written: ${JSON.stringify(entry)}`
    )
  }
}
