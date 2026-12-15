/**
Pollutants: the lookup list in src/lookups/pollutants.json, checked when it
is imported (src/services/lookup-import-service.js), and the list an
operator picks from (GET /pollutants).

Reports point at a pollutant by its `_id`, never by
its code: 16 pollutants have no code, and codes can change.
*/
import Joi from 'joi'
import { reportIdSchema } from '#/schemas/report-schema.js'
// Where a pollutant can be released, as in `pollutantReleases[].mediumCode`.
export const MEDIUM_CODES = ['AIR', 'WATER', 'LAND']
// The report sections that pick a pollutant.
export const POLLUTANT_RELEASES = 'pollutant-releases'
export const POLLUTANT_TRANSFERS = 'pollutant-transfers'
const nullableText = Joi.string().allow(null).required()
/**
One record in src/lookups/pollutants.json. Every field is required, so a
misspelt or missing field stops the import. `alsoKnownAs`, `casNumber`,
`categoryVersionDate` and the six "What is it" texts aren't used by the
submissions backend: they keep both databases' copies the same (D-144).
*/
export const pollutantSchema = Joi.object({
  _id: Joi.number().integer().positive().required(),
  code: nullableText,
  name: Joi.string().required(),
  alsoKnownAs: Joi.array().items(Joi.string()).required(),
  casNumber: nullableText,
  categoryCode: nullableText,
  categoryDescription: nullableText,
  categoryVersionDate: Joi.date().allow(null).required(),
  // false: not offered for new reports. Old reports still point at it.
  isActive: Joi.boolean().required(),
  // Where it can be reported. An active pollutant needs at least one.
  mediumCodes: Joi.array()
    .items(Joi.string().valid(...MEDIUM_CODES))
    .unique()
    .required()
    .when('isActive', { is: true, then: Joi.array().min(1) }),
  isNrwOnly: Joi.boolean().required(),
  whatIsIt: nullableText,
  whatIsItUsedFor: nullableText,
  whereDoesItComeFrom: nullableText,
  affectsTheEnvironment: nullableText,
  affectsHumanHealth: nullableText,
  stepsToLimitImpacts: nullableText
})

export const pollutantsQuerySchema = Joi.object({
  // The report being filled in. Its facility decides whether the NRW extras
  // are offered.
  reportId: reportIdSchema.required(),
  // Releases ("What type of release was it?") or transfers to wastewater.
  section: Joi.string()
    .valid(POLLUTANT_RELEASES, POLLUTANT_TRANSFERS)
    .required(),
  mediumCode: Joi.string()
    .valid(...MEDIUM_CODES)
    .description(
      'The type of release: needed for pollutant-releases, not allowed for pollutant-transfers'
    )
})
  // A release needs its type; a transfer has none. The rule is on the object,
  // not on mediumCode, so Swagger shows mediumCode as optional and transfers
  // can be tried there.
  .when(Joi.object({ section: Joi.valid(POLLUTANT_RELEASES) }).unknown(), {
    then: Joi.object({ mediumCode: Joi.required() }),
    otherwise: Joi.object({ mediumCode: Joi.forbidden() })
  })
export const offeredPollutantsSchema = Joi.object({
  pollutants: Joi.array()
    .items(
      Joi.object({
        pollutantId: Joi.number().integer().required(),
        name: Joi.string().required(),
        categoryDescription: Joi.string()
          .allow(null)
          .required()
          .description('null for the NRW extras, which have no category')
      }).label('OfferedPollutant')
    )
    .required()
}).label('OfferedPollutants')
