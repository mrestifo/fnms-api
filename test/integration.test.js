// Integration tests against an in-memory MongoDB (mongodb-memory-server):
// the full auth lifecycle and item CRUD, no external database needed.
// First run downloads a mongod binary; CI caches node_modules only, so
// expect that download on a cold cache.
const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const mongoose = require('mongoose')
const { MongoMemoryServer } = require('mongodb-memory-server')
const { buildApp } = require('../src/app')
const User = require('../src/models/user')

let mongo
let app

before(async () => {
  mongo = await MongoMemoryServer.create()
  await mongoose.connect(mongo.getUri())
  app = await buildApp({
    logger: false,
    jwtSecret: 'test-secret',
    authRateLimitMax: 100
  })
  await app.ready()
})

after(async () => {
  await app.close()
  await mongoose.disconnect()
  await mongo.stop()
})

const post = (url, payload, token) =>
  app.inject({
    method: 'POST',
    url,
    payload,
    headers: token ? { authorization: `Bearer ${token}` } : {}
  })

test('register -> me -> refresh rotates -> reuse revokes family', async () => {
  const reg = await post('/api/v1/auth/register', {
    name: 'Test',
    email: 'test@example.com',
    password: 'correct horse battery'
  })
  assert.equal(reg.statusCode, 201)
  const { token, refreshToken, user } = reg.json()
  assert.ok(token && refreshToken)
  assert.equal(user.role, 'user')

  const me = await app.inject({
    method: 'GET',
    url: '/api/v1/auth/me',
    headers: { authorization: `Bearer ${token}` }
  })
  assert.equal(me.json().user.email, 'test@example.com')

  const refreshed = await post('/api/v1/auth/refresh', { refreshToken })
  assert.equal(refreshed.statusCode, 200)
  const nextRefresh = refreshed.json().refreshToken
  assert.notEqual(nextRefresh, refreshToken)

  // Replaying the rotated token is treated as theft: family revoked,
  // so even the newest token stops working.
  const replay = await post('/api/v1/auth/refresh', { refreshToken })
  assert.equal(replay.statusCode, 401)
  const afterRevoke = await post('/api/v1/auth/refresh', {
    refreshToken: nextRefresh
  })
  assert.equal(afterRevoke.statusCode, 401)
})

test('login, logout revokes refresh token, wrong password is 401', async () => {
  const bad = await post('/api/v1/auth/login', {
    email: 'test@example.com',
    password: 'wrong password here'
  })
  assert.equal(bad.statusCode, 401)

  const login = await post('/api/v1/auth/login', {
    email: 'test@example.com',
    password: 'correct horse battery'
  })
  assert.equal(login.statusCode, 200)
  const { refreshToken } = login.json()

  const logout = await post('/api/v1/auth/logout', { refreshToken })
  assert.equal(logout.statusCode, 204)
  const reuse = await post('/api/v1/auth/refresh', { refreshToken })
  assert.equal(reuse.statusCode, 401)
})

test('items: CRUD, pagination, search, admin-only delete', async () => {
  const login = await post('/api/v1/auth/login', {
    email: 'test@example.com',
    password: 'correct horse battery'
  })
  const { token } = login.json()

  for (const title of ['Alpha', 'Beta', 'Alphabet']) {
    const res = await post('/api/v1/items', { title }, token)
    assert.equal(res.statusCode, 201)
    assert.ok(res.json()._id)
  }

  const page1 = await app.inject({
    method: 'GET',
    url: '/api/v1/items?limit=2&page=1&sort=title'
  })
  assert.equal(page1.json().total, 3)
  assert.equal(page1.json().totalPages, 2)
  assert.deepEqual(
    page1.json().data.map((i) => i.title),
    ['Alpha', 'Alphabet']
  )

  const search = await app.inject({
    method: 'GET',
    url: '/api/v1/items?q=alpha'
  })
  assert.equal(search.json().total, 2)

  const id = page1.json().data[0]._id
  const del = await app.inject({
    method: 'DELETE',
    url: `/api/v1/items/${id}`,
    headers: { authorization: `Bearer ${token}` }
  })
  assert.equal(del.statusCode, 403) // role 'user' cannot delete

  await User.updateOne({ email: 'test@example.com' }, { role: 'admin' })
  const adminLogin = await post('/api/v1/auth/login', {
    email: 'test@example.com',
    password: 'correct horse battery'
  })
  const adminDel = await app.inject({
    method: 'DELETE',
    url: `/api/v1/items/${id}`,
    headers: { authorization: `Bearer ${adminLogin.json().token}` }
  })
  assert.equal(adminDel.statusCode, 200)
})
