import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { v4 as uuidv4 } from 'uuid';
import { AuthService } from '../services/auth.service';

export async function eventsRoutes(fastify: FastifyInstance) {
  const authService = new AuthService();

  /**
   * OPTIONS /api/events
   * Handle CORS preflight for SSE
   */
  fastify.options('/api/events', async (request: FastifyRequest, reply: FastifyReply) => {
    reply.header('Access-Control-Allow-Origin', request.headers.origin || 'http://localhost:5173');
    reply.header('Access-Control-Allow-Credentials', 'true');
    reply.header('Access-Control-Allow-Methods', 'GET, OPTIONS');
    reply.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    reply.status(204).send();
  });

  /**
   * GET /api/events
   * SSE endpoint for real-time message broadcasting
   * Token can be provided via query parameter or Authorization header
   */
  fastify.get<{ Querystring: { token?: string } }>(
    '/api/events',
    async (
      request: FastifyRequest<{ Querystring: { token?: string } }>,
      reply: FastifyReply
    ) => {
      // Set CORS headers explicitly for SSE
      reply.header('Access-Control-Allow-Origin', request.headers.origin || 'http://localhost:5173');
      reply.header('Access-Control-Allow-Credentials', 'true');
      reply.header('Access-Control-Allow-Methods', 'GET, OPTIONS');
      reply.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');

      try {
        // Get token from query parameter or Authorization header
        let token = request.query.token;

        if (!token) {
          const authHeader = request.headers.authorization;
          if (authHeader && authHeader.startsWith('Bearer ')) {
            token = authHeader.substring(7);
          }
        }

        if (!token) {
          return reply.status(401).send({
            error: 'No authentication token provided',
          });
        }

        // Verify token
        const payload = authService.verifyToken(token);

        if (payload.type !== 'access') {
          return reply.status(403).send({
            error: 'Invalid token type',
          });
        }

        // Generate unique connection ID
        const connectionId = uuidv4();

        // Add connection to SSE service
        fastify.sseService.addConnection(connectionId, payload.userId, reply);

        // The connection will be kept alive by the SSE service
        // Don't return anything - let the connection stay open
      } catch (error: any) {
        if (error.message === 'Invalid token') {
          return reply.status(403).send({
            error: 'Invalid or expired token',
          });
        }

        console.error('SSE connection error:', error);
        return reply.status(500).send({
          error: 'Failed to establish SSE connection',
        });
      }
    }
  );
}
