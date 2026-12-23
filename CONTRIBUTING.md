# Contributing

Thanks for helping improve this template. Small, focused PRs land fastest.

## Setup

```bash
nvm use          # Node version from .nvmrc (engines: >=20.19)
npm ci
cp .env.example .env
docker compose up -d mongo   # or point MONGODB_URI at your own MongoDB
npm run dev
```

Full stack in one command instead: `docker compose up --build`.

## Before you push

```bash
npm run lint          # ESLint (flat config, recommended rules)
npm run format:check  # Prettier — run `npm run format` to fix
npm test              # node:test, no database needed
```

CI runs all three plus `npm run check` on Node 20 and 22; `develop` and
`master` require green CI + CodeQL before merging.

## Flow

- Branch from `develop`; PRs target `develop` (`master` is the release branch).
- Keep the template generic: no app-specific business logic, no secrets,
  env-driven config with safe local defaults.
- New endpoints need validation schemas, OpenAPI docs, and a test.
- Update `CHANGELOG.md` under **Unreleased** for user-visible changes.
- Security issues: see [SECURITY.md](SECURITY.md) — please don't open a
  public issue for a vulnerability.
