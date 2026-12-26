/**
A report (draft_facility_reports): its ID
and its statuses. Zero returncomes in MVP 2.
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
