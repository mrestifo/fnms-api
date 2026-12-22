// App factory: builds the Fastify instance without connecting to MongoDB
// or listening on a port. That separation is what makes the template
// testable with fastify.inject() — see test/app.test.js.
const { randomUUID } = require('node:crypto')
const Fastify = require('fastify')
const { config } = require('./config/env')
const swagger = require('./config/swagger')
const routes = require('./routes')

async function buildApp(options = {}) {
  const fastify = Fastify({
    logger: options.logger ?? { level: config.logLevel },
    trustProxy: config.trustProxy,
    bodyLimit: 1024 * 1024, // 1 MiB — reject oversized payloads early
    // Correlate every log line and response with a request id. Honor an
    // inbound x-request-id (e.g. from a gateway) or mint one.
    genReqId: (req) => req.headers['x-request-id'] || randomUUID(),
    requestIdHeader: 'x-request-id'
  })

  fastify.addHook('onSend', async (req, reply) => {
    reply.header('x-request-id', req.id)
  })

  await fastify.register(require('@fastify/rate-limit'), {
    max: options.rateLimitMax ?? config.rateLimitMax,
    timeWindow: '1 minute',
    // Health probes must never be throttled by an orchestrator.
    allowList: (req) => req.url.startsWith('/health')
  })
  await fastify.register(require('@fastify/helmet'))
  await fastify.register(require('@fastify/cors'))
  await fastify.register(require('@fastify/jwt'), {
    secret: options.jwtSecret || config.jwtSecret
  })

  fastify.decorate('authenticate', async function authenticate(req, reply) {
    try {
      await req.jwtVerify()
    } catch {
      return reply.code(401).send({
        statusCode: 401,
        error: 'Unauthorized',
        message: 'Missing or invalid bearer token'
      })
    }
  })

  // Role guard factory: preHandler: [fastify.authenticate,
  // fastify.requireRole('admin')]. Role comes from the signed JWT.
  fastify.decorate('requireRole', function requireRole(...roles) {
    return async function roleGuard(req, reply) {
      if (!roles.includes(req.user?.role)) {
        return reply.code(403).send({
          statusCode: 403,
          error: 'Forbidden',
          message: `Requires role: ${roles.join(' or ')}`
        })
      }
    }
  })

  // Swagger must be registered — and awaited — before routes, otherwise
  // Fastify 5 loads the plugin after routes are added and they are
  // missing from the generated spec.
  await fastify.register(require('@fastify/swagger'), swagger.options)
  await fastify.register(require('@fastify/swagger-ui'), {
    routePrefix: '/documentation'
  })

  fastify.setErrorHandler((err, req, reply) => {
    if (err.isBoom) {
      return reply.code(err.output.statusCode).send(err.output.payload)
    }
    if (err.validation) {
      return reply.code(400).send({
        statusCode: 400,
        error: 'Bad Request',
        message: err.message
      })
    }
    req.log.error(err)
    return reply.code(err.statusCode || 500).send({
      statusCode: err.statusCode || 500,
      error: err.name || 'Internal Server Error',
      message: err.statusCode ? err.message : 'Something went wrong'
    })
  })

  routes(fastify, options)

  return fastify
}

module.exports = { buildApp }
