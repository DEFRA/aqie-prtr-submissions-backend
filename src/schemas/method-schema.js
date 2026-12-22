/**
Methods: the lookup list in src/lookups/methods.json, checked when it is
imported (src/services/lookup-import-service.js), and the list on the method
pages (GET /methods).

The codes are Ricardo's, so new items match the migrated ones, with one
exception: the method the pages call INT is stored as M_INT or C_INT.
Ricardo's codes for it, M_ISO and C_ISO, stay in the list, inactive, because
old reports use them. The public site looks a method up by its code, so its
copy of this list needs M_INT and C_INT too.

The pages show each method's full name with its acronym, e.g.
"International ISO or CEN standard (INT)": that is `displayName` and
`acronym`. A method the pages no longer
offer stays in the list, inactive, because old reports use it.

The public flags `isReleaseMethod` and `isTransferMethod` are kept but not
used: the journey offers the same methods on every method page, and the
flags would refuse methods that old reports use.
*/
import Joi from 'joi'

export const MEASURED = 'Measured'
export const CALCULATED = 'Calculated'
export const ESTIMATED = 'Estimated'
// "How did you get the data?" Unspecified is only in old reports.
export const METHOD_BASIS_CODES = [MEASURED, CALCULATED, ESTIMATED]

//Estimated had no method page: the item gets this method, as in the public site's list.
export const ESTIMATED_METHOD_TYPE_CODE = 'E'

// The methods that also need the "ISO or CEN designation": "International
// ISO or CEN standard (INT)" on both pages.
export const METHODS_NEEDING_DESIGNATION = ['M_INT', 'C_INT']

const nullableText = Joi.string().allow(null).required()

// A method on the "Measured data" or "Calculated data" page.
const ON_A_METHOD_PAGE = Joi.object({
  isActive: Joi.valid(true),
  methodBasisCode: Joi.valid(MEASURED, CALCULATED)
}).unknown()

/**
One record in src/lookups/methods.json. Every field is required, so a
misspelt or missing field stops the import. `methodTypeName` and
`ricardoMethodId` aren't used by the submissions backend: they keep both
databases' copies the same.
*/
export const methodSchema = Joi.object({
  // The method's code, e.g. M_INT.
  _id: Joi.string().required(),
  methodTypeCode: Joi.string().valid(Joi.ref('_id')).required(),
  methodBasisCode: Joi.string()
    .valid(...METHOD_BASIS_CODES, 'Unspecified')
    .required(),
  methodTypeName: nullableText,
  methodDescription: nullableText,
  isReleaseMethod: Joi.boolean().required(),
  isTransferMethod: Joi.boolean().required(), // Ricardo's method_id. Null for M_INT and C_INT, which Ricardo never had.
  ricardoMethodId: Joi.number().integer().positive().allow(null).required(), // false when the pages no longer offer it, as with pollutant 223.
  isActive: Joi.boolean().required(), // The full name without the acronym, e.g. "International ISO or CEN
  // standard". Null when no page shows it.
  displayName: nullableText, // E.g. INT. The pages show "displayName (acronym)" and sort by the acronym.
  acronym: nullableText
}).when(ON_A_METHOD_PAGE, {
  then: Joi.object({
    displayName: Joi.string().invalid(null),
    acronym: Joi.string().invalid(null)
  })
})

export const methodsQuerySchema = Joi.object({
  methodBasisCode: Joi.string()
    .valid(MEASURED, CALCULATED)
    .required()
    .description(
      'The methods of measurement or of calculation. Estimated has no method page'
    )
})

export const methodsSchema = Joi.object({
  methods: Joi.array()
    .items(
      Joi.object({
        methodTypeCode: Joi.string()
          .required()
          .description('What the item stores, e.g. M_INT'),
        displayName: Joi.string()
          .required()
          .description(
            'The full name. The page shows "displayName (acronym)", e.g. "International ISO or CEN standard (INT)"'
          ),
        acronym: Joi.string().required().description('e.g. INT'),
        isDesignationRequired: Joi.boolean()
          .required()
          .description(
            'true when the page also asks for the ISO or CEN designation'
          )
      }).label('Method')
    )
    .required()
}).label('Methods')
