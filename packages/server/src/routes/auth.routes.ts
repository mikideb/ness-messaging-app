import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { AuthService } from '../services/auth.service';
import { AuditService } from '../services/audit.service';
import { authMiddleware } from '../middleware/auth.middleware';
import { prisma } from '../config/database';
import type { RegisterRequest, LoginRequest } from 'shared';

// Validation schemas
const registerSchema = z.object({
  username: z
    .string()
    .min(3, 'Username must be at least 3 characters')
    .max(30, 'Username must not exceed 30 characters')
    .regex(/^[a-zA-Z0-9_]+$/, 'Username can only contain letters, numbers, and underscores'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(
      /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/,
      'Password must contain at least one lowercase letter, one uppercase letter, and one number'
    ),
});

const loginSchema = z.object({
  username: z.string().min(1, 'Username is required'),
  password: z.string().min(1, 'Password is required'),
});

export async function authRoutes(fastify: FastifyInstance) {
  const authService = new AuthService();
  const auditService = new AuditService();

  /**
   * POST /api/auth/register
   * Register a new user
   */
  fastify.post<{ Body: RegisterRequest }>(
    '/api/auth/register',
    async (request: FastifyRequest<{ Body: RegisterRequest }>, reply: FastifyReply) => {
      try {
        // Validate request body
        const result = registerSchema.safeParse(request.body);

        if (!result.success) {
          return reply.status(400).send({
            error: 'Validation failed',
            details: result.error.errors,
          });
        }

        const { username, password } = result.data;

        // Register user
        const { user, accessToken, refreshToken } = await authService.register(
          username,
          password
        );

        // Set refresh token as httpOnly cookie
        reply.setCookie('refreshToken', refreshToken, {
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'strict',
          maxAge: 7 * 24 * 60 * 60, // 7 days in seconds
          path: '/',
        });

        // Log registration event
        await auditService.log({
          userId: user.id,
          eventType: 'REGISTRATION',
          ipAddress: request.ip,
          userAgent: request.headers['user-agent'],
        });

        return reply.status(201).send({
          user: {
            id: user.id,
            username: user.username,
            createdAt: user.createdAt.toISOString(),
          },
          accessToken,
        });
      } catch (error: any) {
        // Handle unique constraint violation (duplicate username)
        if (error.code === 'P2002') {
          return reply.status(409).send({
            error: 'Username already exists',
          });
        }

        console.error('Registration error:', error);
        return reply.status(500).send({
          error: 'Registration failed',
        });
      }
    }
  );

  /**
   * POST /api/auth/login
   * Login with username and password
   */
  fastify.post<{ Body: LoginRequest }>(
    '/api/auth/login',
    async (request: FastifyRequest<{ Body: LoginRequest }>, reply: FastifyReply) => {
      try {
        // Validate request body
        const result = loginSchema.safeParse(request.body);

        if (!result.success) {
          return reply.status(400).send({
            error: 'Validation failed',
            details: result.error.errors,
          });
        }

        const { username, password } = result.data;

        // Login user
        const { user, accessToken, refreshToken } = await authService.login(
          username,
          password
        );

        // Set refresh token as httpOnly cookie
        reply.setCookie('refreshToken', refreshToken, {
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'strict',
          maxAge: 7 * 24 * 60 * 60,
          path: '/',
        });

        // Log login event
        await auditService.log({
          userId: user.id,
          eventType: 'LOGIN',
          ipAddress: request.ip,
          userAgent: request.headers['user-agent'],
        });

        return reply.send({
          user: {
            id: user.id,
            username: user.username,
            createdAt: user.createdAt.toISOString(),
          },
          accessToken,
        });
      } catch (error: any) {
        if (error.message === 'Invalid credentials') {
          return reply.status(401).send({
            error: 'Invalid username or password',
          });
        }

        console.error('Login error:', error);
        return reply.status(500).send({
          error: 'Login failed',
        });
      }
    }
  );

  /**
   * POST /api/auth/refresh
   * Refresh access token using refresh token from cookie
   */
  fastify.post('/api/auth/refresh', async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      const refreshToken = request.cookies.refreshToken;

      if (!refreshToken) {
        return reply.status(401).send({
          error: 'No refresh token provided',
        });
      }

      const { accessToken } = await authService.refresh(refreshToken);

      return reply.send({ accessToken });
    } catch (error: any) {
      return reply.status(403).send({
        error: 'Invalid or expired refresh token',
      });
    }
  });

  /**
   * POST /api/auth/logout
   * Logout and clear refresh token cookie
   */
  fastify.post(
    '/api/auth/logout',
    { preHandler: [authMiddleware] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      // Clear refresh token cookie
      reply.clearCookie('refreshToken', {
        path: '/',
      });

      // Log logout event
      await auditService.log({
        userId: request.user.userId,
        eventType: 'LOGOUT',
        ipAddress: request.ip,
      });

      return reply.send({ message: 'Logged out successfully' });
    }
  );

  /**
   * GET /api/auth/me
   * Get current user info
   */
  fastify.get(
    '/api/auth/me',
    { preHandler: [authMiddleware] },
    async (request: FastifyRequest, reply: FastifyReply) => {
      try {
        // Fetch user from database to get complete info
        const user = await prisma.user.findUnique({
          where: { id: request.user.userId },
          select: {
            id: true,
            username: true,
            createdAt: true,
          },
        });

        if (!user) {
          return reply.status(404).send({
            error: 'User not found',
          });
        }

        return reply.send({
          user: {
            id: user.id,
            username: user.username,
            createdAt: user.createdAt.toISOString(),
          },
        });
      } catch (error) {
        console.error('Error fetching user:', error);
        return reply.status(500).send({
          error: 'Failed to fetch user data',
        });
      }
    }
  );
}
