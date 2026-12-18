// Route definitions with JSON Schema validation (also drives OpenAPI docs).
// Reads are public; writes require a JWT from /api/v1/auth/login.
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

function routes(fastify) {
  const auth = { preHandler: [fastify.authenticate] }
  const bearer = [{ bearerAuth: [] }]

  fastify.get('/', {
    schema: { tags: ['Health'], summary: 'Service index' }
  }, async () => ({
    name: 'fnms-api',
    version: '1.0.0',
    docs: '/documentation',
    health: '/health'
  }))

  fastify.get('/health', {
    schema: { tags: ['Health'], summary: 'Health check' }
  }, async () => ({
    status: 'ok',
    uptime: process.uptime(),
    timestamp: new Date().toISOString()
  }))

  fastify.post('/api/v1/auth/register', {
    schema: { tags: ['Auth'], summary: 'Register a user', body: authBody(true) }
  }, authController.register)

  fastify.post('/api/v1/auth/login', {
    schema: { tags: ['Auth'], summary: 'Log in', body: authBody(false) }
  }, authController.login)

  fastify.get('/api/v1/auth/me', {
    ...auth,
    schema: { tags: ['Auth'], summary: 'Current user', security: bearer }
  }, authController.me)

  fastify.get('/api/v1/items', {
    schema: { tags: ['Item'], summary: 'List items' }
  }, itemController.getItems)

  fastify.get('/api/v1/items/:id', {
    schema: itemController.getSingleItemSchema
  }, itemController.getSingleItem)

  fastify.post('/api/v1/items', {
    ...auth,
    schema: { tags: ['Item'], summary: 'Create an item', security: bearer, body: itemBody }
  }, itemController.addItem)

  fastify.put('/api/v1/items/:id', {
    ...auth,
    schema: { tags: ['Item'], summary: 'Update an item', security: bearer, params: idParams, body: itemBody }
  }, itemController.updateItem)

  fastify.delete('/api/v1/items/:id', {
    ...auth,
    schema: { tags: ['Item'], summary: 'Delete an item', security: bearer, params: idParams }
  }, itemController.deleteItem)
}

module.exports = routes
