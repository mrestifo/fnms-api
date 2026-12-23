# Changelog

All notable changes to this template are documented here.
Format follows [Keep a Changelog](https://keepachangelog.com/); versions
follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- `DEMO_MODE=true` ephemeral in-memory MongoDB demo (seeded sample
  items); Render blueprint is now a true one-click live demo.
- README hero + social preview image, Render one-click demo blueprint
  (`render.yaml`).

## [1.1.0] - 2026-12-22

### Added

- Auth + API completeness: rotating refresh tokens with reuse detection
  (`/auth/refresh`, `/auth/logout`), `role` claim + admin-only item
  delete, paginated/searchable/sortable `GET /items`, full response
  schemas, in-memory-Mongo integration tests.
- Production hardening: rate limiting (global + auth), `/health/ready`
  MongoDB readiness probe, `x-request-id` on responses/logs, graceful
  shutdown, 1 MiB body cap, `TRUST_PROXY` opt-in.
- `npm run bench` autocannon benchmark script with reference numbers.
- Developer experience: `docker-compose.yml` (API + MongoDB), ESLint +
  Prettier wired into CI, `LICENSE`, `CONTRIBUTING.md`, `.nvmrc`.

### Changed

- Login/register responses now include `refreshToken` and `user.role`;
  `GET /items` returns a pagination envelope instead of a bare array.
- `nodemon` moved to `devDependencies` (production installs stay lean).

### Fixed

- Vulnerable transitive `picomatch` / `minimatch` copies patched
  (minimatch forced to 11.x via `overrides`).

## [1.0.0] - 2026-12-13

### Added

- Fastify 5 + Mongoose 9 showcase template: JWT auth (register/login/me),
  validated items CRUD, OpenAPI/Swagger UI at `/documentation`, Helmet +
  CORS, structured logging, Dockerfile, CI on Node 20/22, `node:test`
  suite, Dependabot + CodeQL, issue/PR templates.
