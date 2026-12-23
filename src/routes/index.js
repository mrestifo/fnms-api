// Route definitions with JSON Schema validation (also drives OpenAPI docs
// and response serialization). Reads are public; writes require a JWT
// from /api/v1/auth/login; DELETE additionally requires the admin role.
const mongoose = require('mongoose')
const { config } = require('../config/env')
const itemController = require('../controllers/itemcontroller')
const authController = require('../controllers/authcontroller')
const { version } = require('../../package.json')

const itemBody = {
  type: 'object',
  properties: {
    title: { type: 'string', minLength: 1 },
    age: { type: 'number' },
    services: { type: 'object', additionalProperties: { type: 'string' } },
    detail: {
      type: 'object',
      properties: { price: { type: 'number' } },
      additionalProperties: false
    }
  },
  required: ['title'],
  additionalProperties: false
}

const itemResponse = {
  type: 'object',
  properties: {
    _id: { type: 'string' },
    title: { type: 'string' },
    age: { type: 'number' },
    services: { type: 'object', additionalProperties: { type: 'string' } },
    detail: {
      type: 'object',
      properties: { price: { type: 'number' } }
    },
    createdAt: { type: 'string', format: 'date-time' },
    updatedAt: { type: 'string', format: 'date-time' }
  }
}

const errorResponse = {
  type: 'object',
  properties: {
    statusCode: { type: 'number' },
    error: { type: 'string' },
    message: { type: 'string' }
  }
}

const userResponse = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    name: { type: 'string' },
    email: { type: 'string' },
    role: { type: 'string', enum: ['user', 'admin'] }
  }
}

const authResponse = {
  type: 'object',
  properties: {
    token: { type: 'string', description: 'Short-lived access JWT' },
    refreshToken: {
      type: 'string',
      description: 'Single-use rotating refresh token'
    },
    user: userResponse
  }
}

const idParams = {
  type: 'object',
  properties: { id: { type: 'string', description: 'item id' } },
  required: ['id']
}

const authBody = (withName) => ({
  type: 'object',
  properties: {
    ...(withName ? { name: { type: 'string', minLength: 1 } } : {}),
    email: { type: 'string', minLength: 3 },
    password: { type: 'string', minLength: 8 }
  },
  required: ['email', 'password'],
  additionalProperties: false
})

const refreshBody = {
  type: 'object',
  properties: { refreshToken: { type: 'string', minLength: 1 } },
  required: ['refreshToken'],
  additionalProperties: false
}

function routes(fastify, options = {}) {
  const auth = { preHandler: [fastify.authenticate] }
  const admin = {
    preHandler: [fastify.authenticate, fastify.requireRole('admin')]
  }
  const bearer = [{ bearerAuth: [] }]

  fastify.get(
    '/',
    {
      schema: {
        tags: ['Health'],
        summary: 'Service index',
        response: {
          200: {
            type: 'object',
            properties: {
              name: { type: 'string' },
              version: { type: 'string' },
              docs: { type: 'string' },
              health: { type: 'string' },
              readiness: { type: 'string' }
            }
          }
        }
      }
    },
    async () => ({
      name: 'fnms-api',
      version,
      docs: '/documentation',
      health: '/health',
      readiness: '/health/ready'
    })
  )

  fastify.get(
    '/health',
    {
      schema: {
        tags: ['Health'],
        summary: 'Health check',
        response: {
          200: {
            type: 'object',
            properties: {
              status: { type: 'string' },
              uptime: { type: 'number' },
              timestamp: { type: 'string', format: 'date-time' }
            }
          }
        }
      }
    },
    async () => ({
      status: 'ok',
      uptime: process.uptime(),
      timestamp: new Date().toISOString()
    })
  )

  // Readiness: 200 only when MongoDB answers a ping. Point load
  // balancer / orchestrator readiness probes here; /health is liveness.
  const readinessResponse = {
    type: 'object',
    properties: {
      status: { type: 'string' },
      mongodb: { type: 'string' }
    }
  }
  fastify.get(
    '/health/ready',
    {
      schema: {
        tags: ['Health'],
        summary: 'Readiness check (MongoDB ping)',
        response: { 200: readinessResponse, 503: readinessResponse }
      }
    },
    async (req, reply) => {
      const state = mongoose.connection.readyState // 1 = connected
      if (state !== 1) {
        return reply
          .code(503)
          .send({ status: 'not ready', mongodb: 'disconnected' })
      }
      try {
        await mongoose.connection.db.admin().ping()
        return { status: 'ready', mongodb: 'connected' }
      } catch (err) {
        req.log.error(err)
        return reply
          .code(503)
          .send({ status: 'not ready', mongodb: 'ping failed' })
      }
    }
  )

  const authRateLimit = {
    rateLimit: {
      max: options.authRateLimitMax ?? config.authRateLimitMax,
      timeWindow: '1 minute'
    }
  }

  fastify.post(
    '/api/v1/auth/register',
    {
      config: authRateLimit,
      schema: {
        tags: ['Auth'],
        summary: 'Register a user',
        body: authBody(true),
        response: { 201: authResponse, 409: errorResponse }
      }
    },
    authController.register
  )

  fastify.post(
    '/api/v1/auth/login',
    {
      config: authRateLimit,
      schema: {
        tags: ['Auth'],
        summary: 'Log in',
        body: authBody(false),
        response: { 200: authResponse, 401: errorResponse }
      }
    },
    authController.login
  )

  fastify.post(
    '/api/v1/auth/refresh',
    {
      config: authRateLimit,
      schema: {
        tags: ['Auth'],
        summary: 'Rotate a refresh token for a new token pair',
        body: refreshBody,
        response: { 200: authResponse, 401: errorResponse }
      }
    },
    authController.refresh
  )

  fastify.post(
    '/api/v1/auth/logout',
    {
      schema: {
        tags: ['Auth'],
        summary: 'Revoke a refresh token',
        body: refreshBody,
        response: { 204: { type: 'null' } }
      }
    },
    authController.logout
  )

  fastify.get(
    '/api/v1/auth/me',
    {
      ...auth,
      schema: {
        tags: ['Auth'],
        summary: 'Current user',
        security: bearer,
        response: {
          200: {
            type: 'object',
            properties: { user: userResponse }
          },
          401: errorResponse
        }
      }
    },
    authController.me
  )

  fastify.get(
    '/api/v1/items',
    {
      schema: {
        tags: ['Item'],
        summary: 'List items (paginated, searchable, sortable)',
        querystring: {
          type: 'object',
          properties: {
            page: { type: 'integer', minimum: 1, default: 1 },
            limit: { type: 'integer', minimum: 1, maximum: 100, default: 20 },
            q: { type: 'string', description: 'Case-insensitive title search' },
            sort: {
              type: 'string',
              enum: [
                'createdAt',
                '-createdAt',
                'title',
                '-title',
                'age',
                '-age'
              ],
              default: '-createdAt'
            }
          },
          additionalProperties: false
        },
        response: {
          200: {
            type: 'object',
            properties: {
              data: { type: 'array', items: itemResponse },
              page: { type: 'number' },
              limit: { type: 'number' },
              total: { type: 'number' },
              totalPages: { type: 'number' }
            }
          }
        }
      }
    },
    itemController.getItems
  )

  fastify.get(
    '/api/v1/items/:id',
    {
      schema: {
        tags: ['Item'],
        summary: 'Get one item',
        params: idParams,
        response: { 200: itemResponse, 404: errorResponse }
      }
    },
    itemController.getSingleItem
  )

  fastify.post(
    '/api/v1/items',
    {
      ...auth,
      schema: {
        tags: ['Item'],
        summary: 'Create an item',
        security: bearer,
        body: itemBody,
        response: { 201: itemResponse, 401: errorResponse }
      }
    },
    itemController.addItem
  )

  fastify.put(
    '/api/v1/items/:id',
    {
      ...auth,
      schema: {
        tags: ['Item'],
        summary: 'Update an item',
        security: bearer,
        params: idParams,
        body: itemBody,
        response: {
          200: itemResponse,
          401: errorResponse,
          404: errorResponse
        }
      }
    },
    itemController.updateItem
  )

  fastify.delete(
    '/api/v1/items/:id',
    {
      ...admin,
      schema: {
        tags: ['Item'],
        summary: 'Delete an item (admin role required)',
        security: bearer,
        params: idParams,
        response: {
          200: itemResponse,
          401: errorResponse,
          403: errorResponse,
          404: errorResponse
        }
      }
    },
    itemController.deleteItem
  )
}

module.exports = routes
