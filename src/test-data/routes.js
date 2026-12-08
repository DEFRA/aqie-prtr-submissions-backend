import {
  testFacilitiesSchema,
  testReportingYearSchema,
  exampleFacilities
} from '#/test-data/schemas.js'
import {
  emptyCollections,
  removeTestData,
  saveTestFacilities,
  saveTestReportingYear
} from '#/test-data/service.js'

// TEMPORARY: remove the whole src/test-data folder once the real facilities
// load from S3 in test. These routes exist only
// when TEST_DATA_ENABLED is true, and never in prod (src/config.js).

export const testDataRoutes = [
  {
    method: 'GET',
    path: '/test-data/facilities/example',
    options: {
      tags: ['api'],
      description: 'the 8 facilities, for the admin frontend to start from',
      response: { status: { 200: testFacilitiesSchema } }
    },
    handler: (_request, h) => h.response(exampleFacilities)
  },
  {
    method: 'POST',
    path: '/test-data/facilities',
    options: {
      tags: ['api'],
      description: 'Add or replace test facilities',
      notes:
        'The body starts as the 8 test facilities: edit it before you send it. A facility with the same internalFacilityId is replaced',
      validate: { payload: testFacilitiesSchema }
    },
    handler: async (request, h) =>
      h.response(await saveTestFacilities(request.db, request.payload))
  },
  {
    method: 'POST',
    path: '/test-data/reporting-years',
    options: {
      tags: ['api'],
      description: 'Add or replace a test reporting year',
      notes:
        'Open 2025 before opening a report. The same year sent again is replaced',
      validate: { payload: testReportingYearSchema }
    },
    handler: async (request, h) =>
      h.response(await saveTestReportingYear(request.db, request.payload))
  },
  {
    method: 'DELETE',
    path: '/test-data',
    options: {
      tags: ['api'],
      description: 'Remove the test facilities and reporting years',
      notes:
        'Removes only what the two POST /test-data calls saved. Reports opened for the test facilities stay: use DELETE /collections for a clean start'
    },
    handler: async (request, h) => h.response(await removeTestData(request.db))
  },
  {
    method: 'DELETE',
    path: '/collections',
    options: {
      tags: ['api'],
      description: 'Empty every collection',
      notes:
        'For a clean start, for example before testing a migration. Keeps the indexes'
    },
    handler: async (request, h) =>
      h.response(await emptyCollections(request.db))
  }
]
