import { config } from '#/config.js'
import { health } from '#/routes/health.js'
import { testDataRoutes } from '#/test-data/routes.js'

export const router = {
  plugin: {
    name: 'router',
    register: (server, _options) => {
      server.route([health])
      if (config.get('testData.isEnabled') === true) {
        server.route(testDataRoutes)
      }
    }
  }
}
