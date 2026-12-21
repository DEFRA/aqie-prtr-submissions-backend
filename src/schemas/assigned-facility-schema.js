/**
List my facilities (GET /assigned-facilities): the open reporting year, and
each facility the signed-in person reports on, with its address and its
report for that year.
 */
import Joi from 'joi'
import { nationalIdSchema } from '#/schemas/facility-schema.js'
import { reportIdSchema, reportStatusSchema } from '#/schemas/report-schema.js'
import { reportingYearSchema } from '#/schemas/reporting-year-schema.js'
// Each key says .required() itself, because Swagger ignores prefs().
export const assignedFacilitySchema = Joi.object({
  reportId: reportIdSchema
    .allow(null)
    .required()
    .description("null until the facility's report for the year is opened"),
  nationalId: nationalIdSchema.required(),
  facilityName: Joi.string().required(),
  address: Joi.object({
    streetName: Joi.string().allow(null).required(),
    cityName: Joi.string().allow(null).required(),
    postcode: Joi.string().allow(null).required()
  })
    .required()
    .label('FacilityAddress')
    .description(
      'The lines the start page shows under the name. A line the register does not have is null'
    ),
  status: reportStatusSchema
    .required()
    .description("The report's status, or not-started when there's no report")
}).label('AssignedFacility')
export const assignedFacilitiesSchema = Joi.object({
  reportingYear: reportingYearSchema
    .required()
    .description('The open reporting year: the year the amounts are for'),
  facilities: Joi.array().items(assignedFacilitySchema).required()
}).label('AssignedFacilities')
