/**
A reporting year: the calendar year the amounts are for, and the statuses the reporting_years collection holds.
*/
import Joi from 'joi'
export const REPORTING_YEAR_STATUSES = [
  'open',
  'closed',
  'approved',
  'published'
]
export const reportingYearSchema = Joi.number().integer()
