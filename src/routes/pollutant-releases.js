import { statusCodes } from '#/common/constants/status-codes.js'
import { readBearerCredential } from '#/common/helpers/bearer-credential.js'
import { reportIdParamsSchema } from '#/schemas/facility-report-schema.js'
import {
  addedItemSchema,
  newPollutantReleaseSchema
} from '#/schemas/pollutant-release-schema.js'
import { findFacilityReport } from '#/services/facility-report-service.js'
import {
  checkCanOpenFacility,
  getOperatorAccess
} from '#/services/operator-access-service.js'
import { addPollutantRelease } from '#/services/pollutant-release-service.js'

export const addPollutantReleaseRoute = {
  method: 'POST',
  path: '/facility-reports/{reportId}/pollutant-releases',
  options: {
    tags: ['api'],
    description: 'Add a pollutant release to a report',
    notes:
      "Adds one release to air, water or land, from check your answers. The backend gives it its itemId and copies the pollutant's code, name and category. Send the credential as Authorization: Bearer <credential>",
    validate: {
      params: reportIdParamsSchema,
      payload: newPollutantReleaseSchema
    },
    response: { status: { [statusCodes.created]: addedItemSchema } }
  },
  async handler(request, h) {
    const { reportId } = request.params
    const { reportingYear, nationalIds } = await getOperatorAccess(
      request.db,
      readBearerCredential(request)
    )
    const report = await findFacilityReport(request.db, {
      reportId,
      reportingYear
    })
    checkCanOpenFacility(nationalIds, report.nationalId)

    const itemId = await addPollutantRelease(request.db, {
      reportId,
      report,
      release: request.payload
    })
    return h.response({ itemId }).code(statusCodes.created)
  }
}
