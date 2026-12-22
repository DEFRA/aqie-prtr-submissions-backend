import Joi from 'joi'
import { readBearerCredential } from '#/common/helpers/bearer-credential.js'
import { assignedFacilitiesSchema } from '#/schemas/assigned-facility-schema.js'
import { findAssignedFacilities } from '#/services/assigned-facilities-service.js'
import { getOperatorAccess } from '#/services/operator-access-service.js'
/**
List assigned facilities.
*/
export const assignedFacilitiesRoute = {
  method: 'GET',
  path: '/assigned-facilities',
  options: {
    tags: ['api'],
    description: 'List my facilities',
    notes:
      'The facilities the signed-in person reports on in the newest open reporting year, sorted by name, each with its address, report ID and status. Send the credential as Authorization: Bearer <credential>',
    validate: {
      // No query: the backend decides the year.
      query: Joi.object({})
    },
    response: {
      status: { 200: assignedFacilitiesSchema }
    }
  },
  async handler(request, h) {
    const { reportingYear, nationalIds } = await getOperatorAccess(
      request.db,
      readBearerCredential(request)
    )
    const facilities = await findAssignedFacilities(request.db, {
      nationalIds,
      reportingYear
    })
    return h.response({ reportingYear, facilities })
  }
}
