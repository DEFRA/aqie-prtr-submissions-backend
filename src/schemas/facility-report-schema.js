/**
Open a facility's report (POST /facility-reports) and read it
(GET /facility-reports/{reportId}). Only the fields the frontend uses now:
more come with the steps that need them.
*/
import Joi from 'joi'
import { nationalIdSchema } from '#/schemas/facility-schema.js'
import { reportIdSchema } from '#/schemas/report-schema.js'
import { reportingYearSchema } from '#/schemas/reporting-year-schema.js'

const MAX_NATIONAL_ID_LENGTH = 100

export const openFacilityReportPayloadSchema = Joi.object({
  nationalId: nationalIdSchema.max(MAX_NATIONAL_ID_LENGTH).required()
}).label('OpenFacilityReport')
export const openedFacilityReportSchema = Joi.object({
  reportId: reportIdSchema.required()
}).label('OpenedFacilityReport')
export const reportIdParamsSchema = Joi.object({
  reportId: reportIdSchema.required()
})
// The item shapes come with the steps that add items.
const itemsSchema = Joi.array().items(Joi.object()).required()
export const facilityReportSchema = Joi.object({
  reportingYear: reportingYearSchema.required(),
  facilityName: Joi.string().required(),
  isEditable: Joi.boolean()
    .required()
    .description('false once the report is submitted'),
  pollutantReleases: itemsSchema,
  pollutantTransfers: itemsSchema,
  wasteTransfers: itemsSchema
}).label('FacilityReport')
