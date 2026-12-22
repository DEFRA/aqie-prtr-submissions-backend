import { readBearerCredential } from '#/common/helpers/bearer-credential.js'
import {
  facilityReportSchema,
  openedFacilityReportSchema,
  openFacilityReportPayloadSchema,
  reportIdParamsSchema
} from '#/schemas/facility-report-schema.js'
import {
  findFacilityReport,
  isEditable,
  openFacilityReport
} from '#/services/facility-report-service.js'
import {
  checkCanOpenFacility,
  getOperatorAccess
} from '#/services/operator-access-service.js'

export const openFacilityReportRoute = {
  method: 'POST',
  path: '/facility-reports',
  options: {
    tags: ['api'],
    description: "Open a facility's report",
    notes:
      "Opens the facility's report for the newest open reporting year: creates it the first time, in progress, copying the facility's details, and returns the same report, unchanged, after that. Send the credential as Authorization: Bearer <credential>",
    validate: { payload: openFacilityReportPayloadSchema },
    response: { status: { 200: openedFacilityReportSchema } }
  },
  async handler(request, h) {
    const { nationalId } = request.payload
    const { reportingYear, nationalIds } = await getOperatorAccess(
      request.db,
      readBearerCredential(request)
    )
    checkCanOpenFacility(nationalIds, nationalId)

    const reportId = await openFacilityReport(request.db, {
      nationalId,
      reportingYear
    })
    return h.response({ reportId })
  }
}

export const getFacilityReportRoute = {
  method: 'GET',
  path: '/facility-reports/{reportId}',
  options: {
    tags: ['api'],
    description: "Get a facility's report",
    notes:
      'A report in the newest open reporting year, for the report page. Send the credential as Authorization: Bearer <credential>',
    validate: { params: reportIdParamsSchema },
    response: { status: { 200: facilityReportSchema } }
  },
  async handler(request, h) {
    const { reportingYear, nationalIds } = await getOperatorAccess(
      request.db,
      readBearerCredential(request)
    )
    const report = await findFacilityReport(request.db, {
      reportId: request.params.reportId,
      reportingYear
    })
    checkCanOpenFacility(nationalIds, report.nationalId)

    return h.response({
      reportingYear: report.reportingYear,
      facilityName: report.facilityName,
      isEditable: isEditable(report.status),
      pollutantReleases: report.pollutantReleases,
      pollutantTransfers: report.pollutantTransfers,
      wasteTransfers: report.wasteTransfers
    })
  }
}
