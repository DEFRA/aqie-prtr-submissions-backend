import { readBearerCredential } from '#/common/helpers/bearer-credential.js'
import {
  offeredPollutantsSchema,
  pollutantsQuerySchema
} from '#/schemas/pollutant-schema.js'
import { findFacilityReport } from '#/services/facility-report-service.js'
import {
  checkCanOpenFacility,
  getOperatorAccess
} from '#/services/operator-access-service.js'
import { findOfferedPollutants } from '#/services/pollutants-service.js'

export const getPollutantsRoute = {
  method: 'GET',
  path: '/pollutants',
  options: {
    tags: ['api'],
    description: 'List the pollutants to pick from',
    notes:
      "The pollutants an operator can pick for a section of their report and, for a release, its type, sorted by name. A facility NRW regulates also gets NRW's extra pollutants for air. Send the credential as Authorization: Bearer <credential>",
    validate: { query: pollutantsQuerySchema },
    response: { status: { 200: offeredPollutantsSchema } }
  },
  async handler(request, h) {
    const { reportId, section, mediumCode } = request.query
    const { reportingYear, nationalIds } = await getOperatorAccess(
      request.db,
      readBearerCredential(request)
    )
    const report = await findFacilityReport(request.db, {
      reportId,
      reportingYear
    })
    checkCanOpenFacility(nationalIds, report.nationalId)

    const pollutants = await findOfferedPollutants(request.db, {
      nationalId: report.nationalId,
      section,
      mediumCode
    })
    return h.response({ pollutants })
  }
}
