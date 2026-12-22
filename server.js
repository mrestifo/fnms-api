// Entry point: connect to MongoDB, then start listening.
// All Fastify setup lives in src/app.js so it can be tested in isolation.
if (process.env.NODE_ENV !== 'production') require('dotenv').config()

const mongoose = require('mongoose')
const { buildApp } = require('./src/app')
const { config } = require('./src/config/env')

async function start() {
  const fastify = await buildApp()

  try {
    await mongoose.connect(config.mongodbUri, {
      autoIndex: false,
      serverSelectionTimeoutMS: 5000,
      socketTimeoutMS: 45000,
      family: 4
    })
    fastify.log.info('MongoDB connected…')

    // Graceful shutdown: stop accepting connections, drain in-flight
    // requests, then close MongoDB. Force-exit if draining stalls.
    let shuttingDown = false
    for (const signal of ['SIGTERM', 'SIGINT']) {
      process.on(signal, async () => {
        if (shuttingDown) return
        shuttingDown = true
        fastify.log.info(`${signal} received, shutting down…`)
        const force = setTimeout(() => process.exit(1), 10000)
        force.unref()
        try {
          await fastify.close()
          await mongoose.disconnect()
          fastify.log.info('shutdown complete')
          process.exit(0)
        } catch (err) {
          fastify.log.error(err)
          process.exit(1)
        }
      })
    }

    await fastify.listen({ port: config.port, host: config.host })
    fastify.log.info(`server listening on ${fastify.server.address().port}`)
    fastify.log.info('API docs at /documentation')
  } catch (err) {
    fastify.log.error(err)
    process.exit(1)
  }
}

start()
