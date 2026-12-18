# Security Policy

## Supported versions

| Version | Supported |
| ------- | --------- |
| 1.0.x   | ✅        |
| < 1.0   | ❌        |

## Reporting a vulnerability

Please do **not** open a public issue for security problems.

Use GitHub's private vulnerability reporting instead:
**Security tab → Report a vulnerability**
(https://github.com/mrestifo/fnms-api/security/advisories/new)

Include what you found, how to reproduce it, and the impact you believe it
has. You'll get an acknowledgement, and fixes land on `develop` first, then
release to `master`.

## Scope notes for template users

This is a starter template. Before deploying anything built from it:

- Set a real `JWT_SECRET` (the app refuses to boot in production without one).
- Point `MONGODB_URI` at your own database with least-privilege credentials.
- Keep dependencies current — Dependabot version and security updates are
  configured in `.github/dependabot.yml`, and CodeQL scans run on every
  push/PR to `develop` and `master`.
