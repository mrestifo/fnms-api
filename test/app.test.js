const { test } = require('node:test')
const assert = require('node:assert/strict')
const { buildApp } = require('../src/app')

async function withApp(fn) {
  const app = await buildApp({ logger: false, jwtSecret: 'test-secret' })
  try {
    await app.ready()
    await fn(app)
  } finally {
    await app.close()
  }
}

test('GET /health returns ok', async () => {
  await withApp(async (app) => {
    const res = await app.inject({ method: 'GET', url: '/health' })
    assert.equal(res.statusCode, 200)
    assert.equal(res.json().status, 'ok')
  })
})

test('GET / returns service index', async () => {
  await withApp(async (app) => {
    const res = await app.inject({ method: 'GET', url: '/' })
    assert.equal(res.statusCode, 200)
    assert.equal(res.json().docs, '/documentation')
  })
})

test('OpenAPI docs include item and auth routes', async () => {
  await withApp(async (app) => {
    const spec = app.swagger()
    assert.equal(spec.openapi, '3.0.0')
    assert.ok(spec.paths['/api/v1/items'])
    assert.ok(spec.paths['/api/v1/auth/login'])
    const res = await app.inject({ method: 'GET', url: '/documentation/json' })
    assert.equal(res.statusCode, 200)
  })
})

test('POST /api/v1/items without a token is 401', async () => {
  await withApp(async (app) => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/items',
      payload: { title: 'Item 01' }
    })
    assert.equal(res.statusCode, 401)
  })
})

test('auth validation rejects short passwords and missing email', async () => {
  await withApp(async (app) => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      payload: { password: 'short' }
    })
    assert.equal(res.statusCode, 400)
  })
})

test('unknown route is 404', async () => {
  await withApp(async (app) => {
    const res = await app.inject({ method: 'GET', url: '/nope' })
    assert.equal(res.statusCode, 404)
  })
})

test('GET /health/ready is 503 without a MongoDB connection', async () => {
  await withApp(async (app) => {
    const res = await app.inject({ method: 'GET', url: '/health/ready' })
    assert.equal(res.statusCode, 503)
    assert.equal(res.json().status, 'not ready')
  })
})

test('responses carry an x-request-id, honoring the inbound one', async () => {
  await withApp(async (app) => {
    const res = await app.inject({ method: 'GET', url: '/health' })
    assert.ok(res.headers['x-request-id'])
    const res2 = await app.inject({
      method: 'GET',
      url: '/health',
      headers: { 'x-request-id': 'test-req-123' }
    })
    assert.equal(res2.headers['x-request-id'], 'test-req-123')
  })
})

test('auth endpoints rate-limit after the configured budget', async () => {
  const app = await buildApp({
    logger: false,
    jwtSecret: 'test-secret',
    authRateLimitMax: 2
  })
  try {
    await app.ready()
    const attempt = () =>
      app.inject({
        method: 'POST',
        url: '/api/v1/auth/login',
        payload: {} // validation 400s fast; the limiter counts attempts either way
      })
    assert.notEqual((await attempt()).statusCode, 429)
    assert.notEqual((await attempt()).statusCode, 429)
    assert.equal((await attempt()).statusCode, 429)
    // Health stays unthrottled even with the auth budget exhausted.
    const health = await app.inject({ method: 'GET', url: '/health' })
    assert.equal(health.statusCode, 200)
  } finally {
    await app.close()
  }
})
