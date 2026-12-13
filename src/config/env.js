// Central environment config. Fail fast in production on missing secrets.
function loadEnv(env = process.env) {
  const nodeEnv = env.NODE_ENV || 'development'
  const jwtSecret = env.JWT_SECRET || 'dev-only-secret-change-me'

  if (nodeEnv === 'production' && (!env.JWT_SECRET || env.JWT_SECRET === 'change-me-to-a-long-random-secret')) {
    throw new Error('JWT_SECRET must be set to a long, random value in production')
  }

  return {
    nodeEnv,
    port: Number(env.PORT) || 3000,
    host: env.HOST || '0.0.0.0',
    mongodbUri: env.MONGODB_URI || 'mongodb://localhost:27017/fnms-api',
    jwtSecret,
    logLevel: env.LOG_LEVEL || 'info'
  }
}

module.exports = { loadEnv, config: loadEnv() }
