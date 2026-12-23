# fnms-api

[![CI](https://github.com/mrestifo/fnms-api/actions/workflows/ci.yml/badge.svg?branch=develop)](https://github.com/mrestifo/fnms-api/actions/workflows/ci.yml)
[![CodeQL](https://github.com/mrestifo/fnms-api/actions/workflows/codeql.yml/badge.svg?branch=develop)](https://github.com/mrestifo/fnms-api/actions/workflows/codeql.yml)
[![License: ISC](https://img.shields.io/badge/License-ISC-blue.svg)](package.json)

![fnms-api — Fastify + Node.js + MongoDB + Swagger, hardened like production](docs/assets/social-preview.png)

**The Fastify + MongoDB starter template hardened like a production
service** — not just CRUD and a login form:

- **Auth that survives production**: 15-minute access JWTs, rotating
  refresh tokens with reuse detection (replay revokes the session family),
  role-based guards, scrypt password hashing
- **Hardening built in**: rate limiting (global + auth), readiness probe,
  request IDs, graceful shutdown, body cap, helmet/CORS
- **Measured, not claimed**: `npm run bench` — ~17,400 req/s on
  `GET /health`, ~13,700 req/s authenticated (shared 4-vCPU VM; see
  [Benchmark](#benchmark))
- **Guarded repo**: 13 tests incl. in-memory-Mongo integration tests,
  ESLint/Prettier in CI, CodeQL, Dependabot, secret scanning, branch
  protection
- **Proven downstream**: the hardening in
  [retro-hints](https://retro-hints.onrender.com) came from this template

Clone it, rename the example `Item` resource to your own domain, and you
have auth, validation, docs, tests, Docker, and CI already wired up.

**Live demo:** https://fnms-api.onrender.com/documentation — try the
Swagger UI against the running API (free tier, so the first request
after idle may take ~30s to wake). Or deploy your own copy in one
click (`DEMO_MODE`: ephemeral in-memory MongoDB, seeded sample items,
resets on restart):

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/mrestifo/fnms-api)

## Stack

| Piece              | Version                                                                                   |
| ------------------ | ----------------------------------------------------------------------------------------- |
| Node.js            | >= 20.19                                                                                  |
| Fastify            | 5.x                                                                                       |
| Mongoose / MongoDB | 9.x                                                                                       |
| OpenAPI docs       | `@fastify/swagger` 9.x + `@fastify/swagger-ui` 6.x at `/documentation`                    |
| Auth               | `@fastify/jwt` bearer tokens, passwords hashed with Node `scrypt`                         |
| Hardening          | `@fastify/helmet`, `@fastify/cors`, `@fastify/rate-limit`, request IDs, graceful shutdown |
| Tests              | Node's built-in `node:test` + `fastify.inject()` — no test database needed                |
| CI                 | GitHub Actions, Node 20 + 22                                                              |

## Quick start

```bash
git clone https://github.com/mrestifo/fnms-api.git
cd fnms-api
cp .env.example .env        # set JWT_SECRET, MONGODB_URI
npm install
npm run dev                 # nodemon, http://localhost:3000
```

Then open the interactive docs:

- API docs: http://localhost:3000/documentation
- Health: http://localhost:3000/health

You need a MongoDB running at `MONGODB_URI` for the data routes
(`mongodb://localhost:27017/fnms-api` by default). Health, docs, and the
test suite do not need a database.

## Docker

Fastest path — API + MongoDB together:

```bash
docker compose up --build   # http://localhost:3000/documentation
```

Or the image alone, against your own MongoDB:

```bash
docker build -t fnms-api .
docker run --rm -p 3000:3000 \
  -e MONGODB_URI=mongodb://host.docker.internal:27017/fnms-api \
  -e JWT_SECRET=change-me-to-a-long-random-secret \
  fnms-api
```

## Environment

| Variable                 | Default                              | Notes                                                            |
| ------------------------ | ------------------------------------ | ---------------------------------------------------------------- |
| `PORT`                   | `3000`                               |                                                                  |
| `HOST`                   | `0.0.0.0`                            |                                                                  |
| `MONGODB_URI`            | `mongodb://localhost:27017/fnms-api` |                                                                  |
| `JWT_SECRET`             | dev-only fallback                    | **Required in production** — the app refuses to start without it |
| `NODE_ENV`               | `development`                        | Set to `production` when deployed                                |
| `LOG_LEVEL`              | `info`                               | Fastify / pino level                                             |
| `RATE_LIMIT_MAX`         | `300`                                | Requests/min/IP, global (`/health*` exempt)                      |
| `AUTH_RATE_LIMIT_MAX`    | `10`                                 | Requests/min/IP on login/register                                |
| `TRUST_PROXY`            | `false`                              | `true` only behind a proxy you control                           |
| `ACCESS_TOKEN_TTL`       | `15m`                                | Access JWT lifetime                                              |
| `REFRESH_TOKEN_TTL_DAYS` | `30`                                 | Refresh token lifetime                                           |

See `.env.example`.

## Production notes

- **Rate limiting** — global budget plus a tight one on auth endpoints
  (credential-stuffing brake); health probes are exempt. Tune via
  `RATE_LIMIT_MAX` / `AUTH_RATE_LIMIT_MAX`.
- **Health vs readiness** — `GET /health` is liveness (process up);
  `GET /health/ready` pings MongoDB and returns 503 until it answers.
  Point orchestrator readiness probes at the latter.
- **Request IDs** — every response carries `x-request-id` (inbound
  value honored, otherwise minted) and every log line is tagged with it.
- **Graceful shutdown** — SIGTERM/SIGINT drains in-flight requests,
  closes MongoDB, and force-exits after 10s if draining stalls.
- **Payload cap** — request bodies over 1 MiB are rejected.
- Repo side: Dependabot + CodeQL run weekly/on PR, secret scanning with
  push protection is on, and `develop`/`master` require green CI +
  CodeQL before merging.

## API

Reads are public. Writes require a bearer token.

| Method | Route                   | Auth   | Description                                                                          |
| ------ | ----------------------- | ------ | ------------------------------------------------------------------------------------ |
| GET    | `/`                     | —      | Service index                                                                        |
| GET    | `/health`               | —      | Health check                                                                         |
| POST   | `/api/v1/auth/register` | —      | Register, returns `{ token, refreshToken, user }`                                    |
| POST   | `/api/v1/auth/login`    | —      | Log in, returns `{ token, refreshToken, user }`                                      |
| POST   | `/api/v1/auth/refresh`  | —      | Rotate refresh token, returns a new token pair                                       |
| POST   | `/api/v1/auth/logout`   | —      | Revoke a refresh token (204)                                                         |
| GET    | `/api/v1/auth/me`       | Bearer | Current user from the token                                                          |
| GET    | `/api/v1/items`         | —      | List items: `?page&limit&q&sort`, returns `{ data, page, limit, total, totalPages }` |
| GET    | `/api/v1/items/:id`     | —      | Get one item                                                                         |
| POST   | `/api/v1/items`         | Bearer | Create an item                                                                       |
| PUT    | `/api/v1/items/:id`     | Bearer | Update an item                                                                       |
| DELETE | `/api/v1/items/:id`     | Admin  | Delete an item (role example)                                                        |

Example:

```bash
TOKEN=$(curl -s -X POST localhost:3000/api/v1/auth/register \
  -H 'content-type: application/json' \
  -d '{"name":"Mike","email":"mike@example.com","password":"correct horse battery staple"}' \
  | python3 -c 'import sys, json; print(json.load(sys.stdin)["token"])')

curl -X POST localhost:3000/api/v1/items \
  -H 'content-type: application/json' \
  -H "authorization: Bearer $TOKEN" \
  -d '{"title":"Item 01","age":21}'
```

Request bodies and params are validated with JSON Schema (Fastify 5
requires full schemas), and those same schemas generate the OpenAPI docs.

## Project structure

```
server.js                  entry point: connect MongoDB, then listen
src/
  app.js                   buildApp() factory — testable, no DB / port
  config/
    env.js                 environment config, fail-fast in production
    swagger.js             OpenAPI 3.0 configuration
  controllers/
    authcontroller.js      register / login / me
    itemcontroller.js      example resource — replace with your domain
  models/
    user/                  User model (email + passwordHash)
    item/                  example Item model
    itemschema/            example Item schema fields
  routes/
    index.js               route definitions + validation schemas
  utils/
    password.js            scrypt hash / verify, no native dependency
test/
  app.test.js              health, docs, auth guard, validation, 404
  password.test.js         hash round-trip
.github/workflows/ci.yml   npm ci + check + test on Node 20 and 22
Dockerfile                 node:22-alpine, healthcheck on /health
```

The key design choice is `src/app.js` vs `server.js`: `buildApp()` returns
a Fastify instance without connecting to MongoDB or listening, so tests
use `fastify.inject()` in-process and CI needs no database.

## Scripts

| Script           | What it does                       |
| ---------------- | ---------------------------------- |
| `npm start`      | Run the server                     |
| `npm run dev`    | Run with nodemon                   |
| `npm test`       | Run the `node:test` suite          |
| `npm run check`  | Syntax-check the main source files |
| `npm run lint`   | ESLint                             |
| `npm run format` | Prettier (write)                   |

## Benchmark

`npm run bench` boots the app against an in-memory MongoDB and runs
autocannon (50 connections, 10s per route; tune with `BENCH_CONNECTIONS`
/ `BENCH_DURATION`). Reference run on a shared 4-vCPU VM, Node 24,
loopback — relative numbers for regression checks, not capacity planning:

| Route                      | req/s   | avg latency |
| -------------------------- | ------- | ----------- |
| `GET /health`              | ~17,400 | 2.3ms       |
| `GET /auth/me` (JWT)       | ~13,700 | 3.1ms       |
| `POST /items` (auth+write) | ~2,960  | 16ms        |
| `GET /items?limit=20`      | ~1,280  | 39ms        |

The framework is not the bottleneck; the list route is Mongo-bound
(page query + total count). Not run in CI — shared runners are too noisy
to gate on.

## Make it yours

1. Rename `Item` to your resource in `src/models/`, `src/controllers/`,
   and `src/routes/index.js` — or copy that pattern for each new resource.
2. Adjust the validation schemas in `src/routes/index.js`; the docs update
   themselves.
3. Set a real `JWT_SECRET` and `MONGODB_URI` wherever you deploy.
4. Promote a user to admin in the database (`role: 'admin'`) to try the
   role-guarded DELETE, then add what your API needs next — a second
   model, ownership checks, or email verification.

## License

ISC — Michael Restifo
