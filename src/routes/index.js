// Route definitions with JSON Schema validation (also drives OpenAPI docs).
// Reads are public; writes require a JWT from /api/v1/auth/login.
const mongoose = require('mongoose')
const { config } = require('../config/env')
const itemController = require('../controllers/itemcontroller')
const authController = require('../controllers/authcontroller')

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

function routes(fastify, options = {}) {
  const auth = { preHandler: [fastify.authenticate] }
  const bearer = [{ bearerAuth: [] }]

  fastify.get(
    '/',
    {
      schema: { tags: ['Health'], summary: 'Service index' }
    },
    async () => ({
      name: 'fnms-api',
      version: '1.0.0',
      docs: '/documentation',
      health: '/health',
      readiness: '/health/ready'
    })
  )

  fastify.get(
    '/health',
    {
      schema: { tags: ['Health'], summary: 'Health check' }
    },
    async () => ({
      status: 'ok',
      uptime: process.uptime(),
      timestamp: new Date().toISOString()
    })
  )

  // Readiness: 200 only when MongoDB answers a ping. Point load
  // balancer / orchestrator readiness probes here; /health is liveness.
  fastify.get(
    '/health/ready',
    {
      schema: { tags: ['Health'], summary: 'Readiness check (MongoDB ping)' }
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
        body: authBody(true)
      }
    },
    authController.register
  )

  fastify.post(
    '/api/v1/auth/login',
    {
      config: authRateLimit,
      schema: { tags: ['Auth'], summary: 'Log in', body: authBody(false) }
    },
    authController.login
  )

  fastify.get(
    '/api/v1/auth/me',
    {
      ...auth,
      schema: { tags: ['Auth'], summary: 'Current user', security: bearer }
    },
    authController.me
  )

  fastify.get(
    '/api/v1/items',
    {
      schema: { tags: ['Item'], summary: 'List items' }
    },
    itemController.getItems
  )

  fastify.get(
    '/api/v1/items/:id',
    {
      schema: itemController.getSingleItemSchema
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
        body: itemBody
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
        body: itemBody
      }
    },
    itemController.updateItem
  )

  fastify.delete(
    '/api/v1/items/:id',
    {
      ...auth,
      schema: {
        tags: ['Item'],
        summary: 'Delete an item',
        security: bearer,
        params: idParams
      }
    },
    itemController.deleteItem
  )
}

module.exports = routes
