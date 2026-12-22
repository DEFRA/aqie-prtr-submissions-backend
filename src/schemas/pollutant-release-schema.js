/**
Pollutant releases (draft_facility_reports.pollutantReleases[])

The frontend never sends `itemId` or the pollutant's code, name and
category: the backend fills them, so any other field is refused.
*/
import Joi from 'joi'
import {
  ESTIMATED,
  METHOD_BASIS_CODES,
  METHODS_NEEDING_DESIGNATION
} from '#/schemas/method-schema.js'
import { MEDIUM_CODES } from '#/schemas/pollutant-schema.js'

// Releases are in kilograms, as in the public data.
const KILOGRAMS = 'KGM'
// A technical limit, so a very long text can't be stored. Not a business
// rule: change it if UX gives one.
export const MAX_DESIGNATION_LENGTH = 255

function kilogramsSchema(valueSchema) {
  return Joi.object({
    value: valueSchema.required(),
    unit: Joi.string().valid(KILOGRAMS).required()
  })
}

export const newPollutantReleaseSchema = Joi.object({
  mediumCode: Joi.string()
    .valid(...MEDIUM_CODES)
    .required(),
  pollutantId: Joi.number().integer().positive().required(),
  totalQuantity: kilogramsSchema(Joi.number().greater(0))
    .required()
    .description('More than 0. Decimal places: open question 12'),
  accidentalQuantity: kilogramsSchema(
    Joi.number().min(0).max(Joi.ref('/totalQuantity.value'))
  )
    .required()
    .description(
      '0 for "No". For "Yes", more than 0 and no more than the total'
    ),
  methodBasisCode: Joi.string()
    .valid(...METHOD_BASIS_CODES)
    .required(),
  methodTypeCode: Joi.string()
    .when('methodBasisCode', {
      is: ESTIMATED,
      then: Joi.forbidden(),
      otherwise: Joi.required()
    })
    .description('M_… or C_…. Left out for Estimated, which is stored as E'), // Required for M_INT and C_INT. For any other method it is dropped, not
  // refused, so a value left over from INT does no harm.
  methodDesignation: Joi.when('methodTypeCode', {
    is: Joi.valid(...METHODS_NEEDING_DESIGNATION).required(),
    then: Joi.string().trim().max(MAX_DESIGNATION_LENGTH).required(),
    otherwise: Joi.any().strip()
  }).description(
    'The ISO or CEN designation: required for M_INT and C_INT, dropped for any other method'
  )
}).label('NewPollutantRelease')

export const addedItemSchema = Joi.object({
  itemId: Joi.string().guid({ version: 'uuidv4' }).required()
}).label('AddedItem')
