/**
A report (draft_facility_reports, the submissions ERD, section 1): its ID
and its statuses. What sets each status is in the ERD. The zero return
comes in MVP 2 (D-130).
*/
import Joi from 'joi'
export const REPORT_STATUSES = [
  'not-started',
  'in-progress',
  'zero-return-submitted',
  'submitted',
  'approved',
  'rejected',
  'published'
]
// The report's MongoDB ObjectId: 24 hex characters.
export const reportIdSchema = Joi.string().hex().length(24)
export const reportStatusSchema = Joi.string().valid(...REPORT_STATUSES)
