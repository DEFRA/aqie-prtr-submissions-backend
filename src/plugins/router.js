import { config } from '#/config.js'
import { health } from '#/routes/health.js'
import { testDataRoutes } from '#/test-data/routes.js'
import { assignedFacilitiesRoute } from '#/routes/assigned-facilities.js'
import {
  openFacilityReportRoute,
  getFacilityReportRoute
} from '#/routes/facility-reports.js'

export const router = {
  plugin: {
    name: 'router',
    register: (server, _options) => {
      server.route([health])
      server.route(assignedFacilitiesRoute)
      server.route([openFacilityReportRoute, getFacilityReportRoute])

      if (config.get('testData.isEnabled') === true) {
        server.route(testDataRoutes)
      }
    }
  }
}
