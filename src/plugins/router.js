import { config } from '#/config.js'
import { health } from '#/routes/health.js'
import { testDataRoutes } from '#/test-data/routes.js'
import { assignedFacilitiesRoute } from '#/routes/assigned-facilities.js'
import {
  openFacilityReportRoute,
  getFacilityReportRoute
} from '#/routes/facility-reports.js'
import { getMethodsRoute } from '#/routes/methods.js'
import { getPollutantsRoute } from '#/routes/pollutants.js'
import { addPollutantReleaseRoute } from '../routes/pollutant-releases.js'

export const router = {
  plugin: {
    name: 'router',
    register: (server, _options) => {
      server.route([health])
      server.route(assignedFacilitiesRoute)
      server.route([openFacilityReportRoute, getFacilityReportRoute])
      server.route(getPollutantsRoute)
      server.route(getMethodsRoute)
      server.route(addPollutantReleaseRoute)

      if (config.get('testData.isEnabled') === true) {
        server.route(testDataRoutes)
      }
    }
  }
}
