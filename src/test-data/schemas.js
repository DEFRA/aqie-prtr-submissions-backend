/**
TEMPORARY: remove the whole src/test-data folder once the real facilities
load from S3 in test.

The bodies the test-data endpoints accept, built from the real schemas in
src/schemas. Swagger shows the examples, ready to edit before they're sent.
*/
import { readFileSync } from 'node:fs'
import Joi from 'joi'
import { facilitySchema } from '#/schemas/facility-schema.js'
import {
  REPORTING_YEAR_STATUSES,
  reportingYearSchema
} from '#/schemas/reporting-year-schema.js'

export const exampleFacilities = JSON.parse(
  readFileSync(new URL('./facilities.json', import.meta.url), 'utf8')
)
export const testFacilitiesSchema = Joi.array()
  .items(facilitySchema)
  .min(1)
  .example(exampleFacilities)
export const testReportingYearSchema = Joi.object({
  reportingYear: reportingYearSchema.required(),
  status: Joi.string()
    .valid(...REPORTING_YEAR_STATUSES)
    .required()
}).example({ reportingYear: 2025, status: 'open' })
