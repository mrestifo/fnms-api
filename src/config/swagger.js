const { version } = require('../../package.json')

exports.options = {
  openapi: {
    openapi: '3.0.0',
    info: {
      title: 'fnms-api — Fastify, Node.js, MongoDB, Swagger',
      description:
        'A showcase API starter template. Clone it to build an API quickly when you need one.',
      version
    },
    externalDocs: {
      url: 'https://swagger.io',
      description: 'Find more info here'
    },
    servers: [
      {
        url: '/',
        description: 'Current server'
      },
      {
        url: 'http://localhost:3000',
        description: 'Development server'
      }
    ],
    tags: [
      { name: 'Health', description: 'Service health' },
      { name: 'Auth', description: 'Register, login, and current user' },
      { name: 'Item', description: 'Example resource — replace with your own' }
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT'
        }
      }
    }
  }
}
