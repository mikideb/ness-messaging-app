import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import Fastify, { FastifyInstance } from 'fastify';
import fastifyCookie from '@fastify/cookie';
import fastifyCors from '@fastify/cors';
import { authRoutes } from '../../routes/auth.routes';
import { AuthService } from '../../services/auth.service';

describe('Auth Integration Tests', () => {
  let app: FastifyInstance;
  let authService: AuthService;

  beforeAll(async () => {
    // Create a test Fastify instance
    app = Fastify({ logger: false });

    await app.register(fastifyCookie);
    await app.register(fastifyCors, {
      origin: 'http://localhost:5173',
      credentials: true,
    });

    await app.register(authRoutes);

    authService = new AuthService();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('POST /api/auth/register', () => {
    it('should register a new user successfully', async () => {
      const username = `testuser${Date.now()}`;
      const password = 'Test1234';

      const response = await app.inject({
        method: 'POST',
        url: '/api/auth/register',
        payload: {
          username,
          password,
        },
      });

      expect(response.statusCode).toBe(201);

      const body = JSON.parse(response.body);
      expect(body).toHaveProperty('user');
      expect(body).toHaveProperty('accessToken');
      expect(body.user.username).toBe(username);
      expect(body.user).toHaveProperty('id');
      expect(body.user).toHaveProperty('createdAt');

      // Verify token is valid
      const decoded = authService.verifyToken(body.accessToken);
      expect(decoded.userId).toBe(body.user.id);
      expect(decoded.username).toBe(username);
      expect(decoded.type).toBe('access');
    });

    it('should set refresh token cookie', async () => {
      const username = `testuser${Date.now()}`;
      const password = 'Test1234';

      const response = await app.inject({
        method: 'POST',
        url: '/api/auth/register',
        payload: {
          username,
          password,
        },
      });

      expect(response.statusCode).toBe(201);
      expect(response.headers['set-cookie']).toBeDefined();
      expect(response.headers['set-cookie']).toMatch(/refreshToken=/);
    });

    it('should reject invalid username (too short)', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/auth/register',
        payload: {
          username: 'ab',
          password: 'Test1234',
        },
      });

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('Validation failed');
    });

    it('should reject invalid password (no uppercase)', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/auth/register',
        payload: {
          username: 'testuser',
          password: 'test1234',
        },
      });

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('Validation failed');
    });

    it('should reject invalid password (no number)', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/auth/register',
        payload: {
          username: 'testuser',
          password: 'TestTest',
        },
      });

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('Validation failed');
    });

    it('should reject username with special characters', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/auth/register',
        payload: {
          username: 'test@user',
          password: 'Test1234',
        },
      });

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('Validation failed');
    });
  });

  describe('POST /api/auth/login', () => {
    const testUsername = 'alice';
    const testPassword = 'Test123456';

    it('should login existing user successfully', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/auth/login',
        payload: {
          username: testUsername,
          password: testPassword,
        },
      });

      expect(response.statusCode).toBe(200);

      const body = JSON.parse(response.body);
      expect(body).toHaveProperty('user');
      expect(body).toHaveProperty('accessToken');
      expect(body.user.username).toBe(testUsername);
    });

    it('should reject invalid credentials', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/auth/login',
        payload: {
          username: testUsername,
          password: 'WrongPassword123',
        },
      });

      expect(response.statusCode).toBe(401);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('Invalid username or password');
    });

    it('should reject non-existent user', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/auth/login',
        payload: {
          username: 'nonexistentuser',
          password: 'Test1234',
        },
      });

      expect(response.statusCode).toBe(401);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('Invalid username or password');
    });
  });

  describe('POST /api/auth/refresh', () => {
    it('should refresh access token with valid refresh token', async () => {
      // First login to get refresh token
      const loginResponse = await app.inject({
        method: 'POST',
        url: '/api/auth/login',
        payload: {
          username: 'alice',
          password: 'Test123456',
        },
      });

      const cookiesHeader = loginResponse.headers['set-cookie'];
      const cookies = Array.isArray(cookiesHeader) ? cookiesHeader : [cookiesHeader];
      const refreshTokenCookie = cookies.find((c: string) => c?.startsWith('refreshToken='));

      // Now refresh
      const response = await app.inject({
        method: 'POST',
        url: '/api/auth/refresh',
        headers: {
          cookie: refreshTokenCookie || '',
        },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body).toHaveProperty('accessToken');

      // Verify new token is valid
      const decoded = authService.verifyToken(body.accessToken);
      expect(decoded.type).toBe('access');
    });

    it('should reject refresh without token', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/auth/refresh',
      });

      expect(response.statusCode).toBe(401);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('No refresh token provided');
    });
  });

  describe('GET /api/auth/me', () => {
    it('should return current user info with valid token', async () => {
      // First login
      const loginResponse = await app.inject({
        method: 'POST',
        url: '/api/auth/login',
        payload: {
          username: 'alice',
          password: 'Test123456',
        },
      });

      const { accessToken, user } = JSON.parse(loginResponse.body);

      // Get user info
      const response = await app.inject({
        method: 'GET',
        url: '/api/auth/me',
        headers: {
          authorization: `Bearer ${accessToken}`,
        },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.user.id).toBe(user.id);
      expect(body.user.username).toBe(user.username);
    });

    it('should reject request without token', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/auth/me',
      });

      expect(response.statusCode).toBe(401);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('No authorization header provided');
    });

    it('should reject request with invalid token', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/auth/me',
        headers: {
          authorization: 'Bearer invalid-token',
        },
      });

      expect(response.statusCode).toBe(403);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('Invalid or expired token');
    });
  });

  describe('POST /api/auth/logout', () => {
    it('should logout and clear refresh token cookie', async () => {
      // First login
      const loginResponse = await app.inject({
        method: 'POST',
        url: '/api/auth/login',
        payload: {
          username: 'alice',
          password: 'Test123456',
        },
      });

      const { accessToken } = JSON.parse(loginResponse.body);

      // Logout
      const response = await app.inject({
        method: 'POST',
        url: '/api/auth/logout',
        headers: {
          authorization: `Bearer ${accessToken}`,
        },
      });

      expect(response.statusCode).toBe(200);
      const body = JSON.parse(response.body);
      expect(body.message).toBe('Logged out successfully');

      // Verify refresh token cookie is cleared
      const cookiesHeader = response.headers['set-cookie'];
      const cookies = Array.isArray(cookiesHeader) ? cookiesHeader : [cookiesHeader];
      const refreshCookie = cookies.find((c: string) => c?.startsWith('refreshToken='));
      expect(refreshCookie).toMatch(/Max-Age=0|Expires=/);
    });
  });
});
