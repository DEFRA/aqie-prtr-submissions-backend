import HapiSwagger from 'hapi-swagger'
import inert from '@hapi/inert'
import vision from '@hapi/vision'

//The Swagger plugin for Hapi, providing API documentation and UI

export const swagger = [
  inert,
  vision,
  {
    plugin: HapiSwagger,
    options: {
      info: {
        title: 'PRTR Submissions API',
        version: '1.0.0'
      },
      securityDefinitions: {
        bearer: {
          type: 'apiKey',
          name: 'Authorization',
          in: 'header',
          description:
            'Type the word "Bearer" followed by space and the credential "stub-several-facilities"'
        }
      },
      security: [
        {
          bearer: []
        }
      ]
    }
  }
]
