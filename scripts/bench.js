// Repeatable local benchmark: npm run bench
//
// Boots the app against an in-memory MongoDB (seeded with 100 items),
// then runs autocannon against four representative routes. Numbers are
// for relative comparison / regression checks on your machine — not
// capacity planning, and deliberately not a CI gate (shared runners are
// too noisy). Tune with BENCH_CONNECTIONS / BENCH_DURATION (seconds).
const mongoose = require('mongoose')
const autocannon = require('autocannon')
const { MongoMemoryServer } = require('mongodb-memory-server')
const { buildApp } = require('../src/app')
const Item = require('../src/models/item')

const connections = Number(process.env.BENCH_CONNECTIONS) || 50
const duration = Number(process.env.BENCH_DURATION) || 10

async function run(name, options) {
  const result = await autocannon({ connections, duration, ...options })
  console.log(
    `${name.padEnd(28)} ${Math.round(result.requests.average)
      .toLocaleString()
      .padStart(7)} req/s   avg ${result.latency.average}ms   ` +
      `p99 ${result.latency.p99}ms   errors ${result.errors + result.non2xx}`
  )
}

async function main() {
  const mongo = await MongoMemoryServer.create()
  await mongoose.connect(mongo.getUri())
  await Item.insertMany(
    Array.from({ length: 100 }, (_, i) => ({ title: `Item ${i}`, age: 20 + i }))
  )
  // Rate limits raised so the limiter doesn't throttle the benchmark.
  const app = await buildApp({
    logger: false,
    jwtSecret: 'bench-secret',
    rateLimitMax: 10000000,
    authRateLimitMax: 10000000
  })
  const reg = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/register',
    payload: { email: 'bench@example.com', password: 'correct horse battery' }
  })
  const { token } = reg.json()
  await app.listen({ port: 0, host: '127.0.0.1' })
  const base = `http://127.0.0.1:${app.server.address().port}`
  const auth = { authorization: `Bearer ${token}` }

  console.log(
    `fnms-api bench — ${connections} connections, ${duration}s each, ` +
      `Node ${process.version}\n`
  )
  await run('GET /health', { url: `${base}/health` })
  await run('GET /auth/me (JWT)', {
    url: `${base}/api/v1/auth/me`,
    headers: auth
  })
  await run('GET /items?limit=20', { url: `${base}/api/v1/items?limit=20` })
  await run('POST /items (auth+write)', {
    url: `${base}/api/v1/items`,
    method: 'POST',
    headers: { ...auth, 'content-type': 'application/json' },
    body: JSON.stringify({ title: 'Bench' })
  })

  await app.close()
  await mongoose.disconnect()
  await mongo.stop()
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
