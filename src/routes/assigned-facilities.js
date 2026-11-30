import Joi from 'joi'
import { readBearerCredential } from '#/common/helpers/bearer-credential.js'
import { assignedFacilitiesSchema } from '#/schemas/assigned-facility-schema.js'
import { checkAccess } from '#/services/access-service.js'
import { findAssignedFacilities } from '#/services/assigned-facilities-service.js'
import { getOpenReportingYear } from '#/services/reporting-year-service.js'
/**
 * List assigned facilities".
 */
export const assignedFacilitiesRoute = {
  method: 'GET',
  path: '/assigned-facilities',
  options: {
    tags: ['api'],
    description: 'List my facilities',
    notes:
      'The facilities the signed-in person reports on in the open reporting year, sorted by name, each with its report ID and status. Send the credential as Authorization: Bearer <credential>',
    validate: {
      // No query: the backend decides the year.
      query: Joi.object({})
    },
    response: {
      status: { 200: assignedFacilitiesSchema }
    },
    plugins: {
      'hapi-swagger': {
        responses: {
          401: { description: 'The credential is missing or not valid' },
          409: { description: 'No reporting year is open, or more than one' },
          503: { description: 'Nothing can check the credential yet' }
        }
      }
    }
  },
  async handler(request, h) {
    const credential = readBearerCredential(request)
    const reportingYear = await getOpenReportingYear(request.db)
    const { nationalIds } = await checkAccess({ credential, reportingYear })
    const facilities = await findAssignedFacilities(request.db, {
      nationalIds,
      reportingYear
    })
    return h.response({ reportingYear, facilities })
  }
}
