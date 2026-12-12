// Read .env values
if (process.env.NODE_ENV !== 'production') require('dotenv').config();

// Require the framework and instantiate it
const fastify = require('fastify')({
    logger: true
})

// Import Swagger Options
const swagger = require('./src/config/swagger')

// Declare routes
const routes = require('./src/routes');

// Require external modules
const mongoose = require('mongoose')

const connectdb = async () => {

    // Set MongoDB URI
    const uri = process.env.MONGODB_URI || 'mongodb://localhost/testdb';

    // Mongoose Connection Options
    // Note: useNewUrlParser / useUnifiedTopology were removed in
    // Mongoose 6+ (always on) and are no longer valid options.
    const options = {
        autoIndex: false, // Don't build indexes
        serverSelectionTimeoutMS: 5000, // Keep trying to send operations for 5 seconds
        socketTimeoutMS: 45000, // Close sockets after 45 seconds of inactivity
        family: 4 // Use IPv4, skip trying IPv6
    };

    // Connect to DB
    await mongoose.connect(uri, options)
        .then(() => {
            fastify.log.info('MongoDB connected…');
        })
        .catch(err => {
            fastify.log.error(err);
            process.exit(1);
        })
}

// Run the server!
const start = async () => {
    try {
        // Register Swagger (spec generation) and Swagger UI.
        // @fastify/swagger must be registered — and awaited — before
        // any routes, otherwise Fastify 5 loads the plugin after the
        // routes are added and they are missing from the spec.
        await fastify.register(require('@fastify/swagger'), swagger.options)
        await fastify.register(require('@fastify/swagger-ui'), {
            routePrefix: '/documentation'
        })

        // Initialize Routes with Fastify
        routes.forEach((route, index) => {
            fastify.route(route)
        })

        //Connect to database
        await connectdb();

        //Start fastify server
        // Fastify 5 only accepts the options-object form of listen()
        await fastify.listen({ port: Number(process.env.PORT) || 3000, host: '0.0.0.0' });

        //Initialize Swagger documentation
        await fastify.swagger();

        fastify.log.info(`server listening on ${fastify.server.address().port}`)
    } catch (err) {
        fastify.log.error(err)
        process.exit(1)
    }
}

//Start the Server
start();
