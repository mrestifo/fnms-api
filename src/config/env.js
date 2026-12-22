// Central environment config. Fail fast in production on missing secrets.
function loadEnv(env = process.env) {
  const nodeEnv = env.NODE_ENV || 'development'
  const jwtSecret = env.JWT_SECRET || 'dev-only-secret-change-me'

  if (
    nodeEnv === 'production' &&
    (!env.JWT_SECRET || env.JWT_SECRET === 'change-me-to-a-long-random-secret')
  ) {
    throw new Error(
      'JWT_SECRET must be set to a long, random value in production'
    )
  }

  return {
    nodeEnv,
    port: Number(env.PORT) || 3000,
    host: env.HOST || '0.0.0.0',
    mongodbUri: env.MONGODB_URI || 'mongodb://localhost:27017/fnms-api',
    jwtSecret,
    logLevel: env.LOG_LEVEL || 'info',
    // Rate limits (requests per minute, per IP). Auth endpoints get a
    // much tighter budget to blunt credential stuffing.
    rateLimitMax: Number(env.RATE_LIMIT_MAX) || 300,
    authRateLimitMax: Number(env.AUTH_RATE_LIMIT_MAX) || 10,
    // Set TRUST_PROXY=true only behind a proxy you control (it makes
    // rate limiting and req.ip use X-Forwarded-For).
    trustProxy: env.TRUST_PROXY === 'true',
    // Short-lived access JWT + long-lived rotating refresh token.
    accessTokenTtl: env.ACCESS_TOKEN_TTL || '15m',
    refreshTokenTtlDays: Number(env.REFRESH_TOKEN_TTL_DAYS) || 30
  }
}

module.exports = { loadEnv, config: loadEnv() }
