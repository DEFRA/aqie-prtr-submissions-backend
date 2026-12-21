import { methodsQuerySchema, methodsSchema } from '#/schemas/method-schema.js'
import { findMethods } from '#/services/methods-service.js'

export const getMethodsRoute = {
  method: 'GET',
  path: '/methods',
  options: {
    tags: ['api'],
    description: 'List the methods of measurement or of calculation',
    notes:
      'The methods for one method page, sorted by acronym as on the page. The list is the same for every facility and is public, so no credential is needed',
    validate: { query: methodsQuerySchema },
    response: { status: { 200: methodsSchema } }
  },
  async handler(request, h) {
    const methods = await findMethods(request.db, request.query)
    return h.response({ methods })
  }
}
