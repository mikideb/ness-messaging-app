import { FastifyRequest, FastifyReply } from 'fastify';
import { AuthService } from '../services/auth.service';
import type { JWTPayload } from 'shared';

// Extend Fastify request to include user
declare module 'fastify' {
  interface FastifyRequest {
    user: JWTPayload;
  }
}

const authService = new AuthService();

/**
 * Authentication middleware
 * Verifies JWT token from Authorization header
 */
export async function authMiddleware(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  try {
    // Get token from Authorization header
    const authHeader = request.headers.authorization;

    if (!authHeader) {
      return reply.status(401).send({
        error: 'No authorization header provided',
      });
    }

    // Extract token (format: "Bearer <token>")
    const parts = authHeader.split(' ');

    if (parts.length !== 2 || parts[0] !== 'Bearer') {
      return reply.status(401).send({
        error: 'Invalid authorization header format. Expected: Bearer <token>',
      });
    }

    const token = parts[1];

    // Verify token
    const payload = authService.verifyToken(token);

    // Check if it's an access token
    if (payload.type !== 'access') {
      return reply.status(403).send({
        error: 'Invalid token type. Access token required.',
      });
    }

    // Attach user to request
    request.user = payload;
  } catch (error: any) {
    if (error.message === 'Invalid token') {
      return reply.status(403).send({
        error: 'Invalid or expired token',
      });
    }

    return reply.status(500).send({
      error: 'Authentication error',
    });
  }
}

/**
 * Optional authentication middleware
 * Does not fail if no token is provided
 */
export async function optionalAuthMiddleware(
  request: FastifyRequest,
  reply: FastifyReply
): Promise<void> {
  try {
    const authHeader = request.headers.authorization;

    if (authHeader) {
      const parts = authHeader.split(' ');

      if (parts.length === 2 && parts[0] === 'Bearer') {
        const token = parts[1];
        const payload = authService.verifyToken(token);

        if (payload.type === 'access') {
          request.user = payload;
        }
      }
    }
  } catch (error) {
    // Ignore errors in optional auth
  }
}
