import Fastify from 'fastify';
import fastifyCookie from '@fastify/cookie';
import fastifyCors from '@fastify/cors';
import fastifyHelmet from '@fastify/helmet';
import fastifyRateLimit from '@fastify/rate-limit';
import Redis from 'ioredis';
import { env, validateEnv } from './config/env';
import { disconnectDatabase } from './config/database';
import { SSEService } from './services/sse.service';
import { authRoutes } from './routes/auth.routes';
import { messagesRoutes } from './routes/messages.routes';
import { eventsRoutes } from './routes/events.routes';

// Extend Fastify instance to include SSE service
declare module 'fastify' {
  interface FastifyInstance {
    sseService: SSEService;
  }
}

// Validate environment variables
validateEnv();

// Create Fastify instance
const fastify = Fastify({
  logger: {
    level: env.logLevel,
    transport:
      env.nodeEnv === 'development'
        ? {
            target: 'pino-pretty',
            options: {
              translateTime: 'HH:MM:ss Z',
              ignore: 'pid,hostname',
            },
          }
        : undefined,
  },
  // Connection settings for high concurrency
  connectionTimeout: 0, // No timeout for SSE connections
  keepAliveTimeout: 72000, // 72 seconds
  maxRequestsPerSocket: 0, // No limit for SSE
  requestIdHeader: 'x-request-id',
  requestIdLogLabel: 'reqId',
  disableRequestLogging: false,
  trustProxy: true, // Enable if behind a reverse proxy
});

// Increase max listeners for EventEmitter (for many SSE connections)
fastify.server.setMaxListeners(0);

async function start() {
  try {
    // Register plugins

    // Cookie support (for refresh tokens)
    await fastify.register(fastifyCookie);

    // CORS
    await fastify.register(fastifyCors, {
      origin: env.corsOrigin,
      credentials: true, // Allow cookies
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    });

    // Security headers
    await fastify.register(fastifyHelmet, {
      contentSecurityPolicy: false, // Disable for SSE
      crossOriginEmbedderPolicy: false,
    });

    // Rate limiting
    const redisClient = new Redis(env.redisUrl);

    await fastify.register(fastifyRateLimit, {
      max: env.rateLimitMax,
      timeWindow: env.rateLimitWindow,
      redis: redisClient,
      skipOnError: false,
      nameSpace: 'rl:',
    });

    // Initialize SSE service
    const sseService = new SSEService();
    fastify.decorate('sseService', sseService);

    // Register routes
    await fastify.register(authRoutes);
    await fastify.register(messagesRoutes);
    await fastify.register(eventsRoutes);

    // Health check endpoint
    fastify.get('/api/health', async (request, reply) => {
      return reply.send({
        status: 'ok',
        timestamp: new Date().toISOString(),
        connections: sseService.getConnectionCount(),
        uptime: process.uptime(),
      });
    });

    // Root endpoint
    fastify.get('/', async (request, reply) => {
      return reply.send({
        name: 'Ness Messaging API',
        version: '1.0.0',
        status: 'running',
      });
    });

    // Error handler
    fastify.setErrorHandler((error, request, reply) => {
      fastify.log.error(error);

      // Don't send error details in production
      const errorResponse =
        env.nodeEnv === 'development'
          ? {
              error: error.message,
              stack: error.stack,
            }
          : {
              error: 'Internal server error',
            };

      reply.status(error.statusCode || 500).send(errorResponse);
    });

    // Graceful shutdown
    const signals: NodeJS.Signals[] = ['SIGTERM', 'SIGINT'];
    for (const signal of signals) {
      process.on(signal, async () => {
        fastify.log.info(`Received ${signal}, starting graceful shutdown...`);

        try {
          // Stop accepting new connections
          await fastify.close();

          // Shutdown SSE service
          await sseService.shutdown();

          // Disconnect database
          await disconnectDatabase();

          // Disconnect Redis
          redisClient.disconnect();

          fastify.log.info('Graceful shutdown complete');
          process.exit(0);
        } catch (error) {
          fastify.log.error({ error }, 'Error during shutdown');
          process.exit(1);
        }
      });
    }

    // Start server
    await fastify.listen({
      port: env.port,
      host: env.host,
    });

    fastify.log.info(
      `Server listening on ${env.host}:${env.port} in ${env.nodeEnv} mode`
    );
    fastify.log.info(`CORS enabled for: ${env.corsOrigin}`);
  } catch (error) {
    fastify.log.error({ error }, 'Failed to start server');
    process.exit(1);
  }
}

// Start the server
start();
