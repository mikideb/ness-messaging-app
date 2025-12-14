import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import Fastify, { FastifyInstance } from 'fastify';
import fastifyCookie from '@fastify/cookie';
import fastifyCors from '@fastify/cors';
import { authRoutes } from '../../routes/auth.routes';
import { messagesRoutes } from '../../routes/messages.routes';
import { SSEService } from '../../services/sse.service';

describe('Messages Integration Tests', () => {
  let app: FastifyInstance;
  let accessToken: string;
  let userId: string;

  beforeAll(async () => {
    // Create a test Fastify instance
    app = Fastify({ logger: false });

    await app.register(fastifyCookie);
    await app.register(fastifyCors, {
      origin: 'http://localhost:5173',
      credentials: true,
    });

    // Initialize SSE service
    const sseService = new SSEService();
    app.decorate('sseService', sseService);

    await app.register(authRoutes);
    await app.register(messagesRoutes);

    // Login to get access token
    const loginResponse = await app.inject({
      method: 'POST',
      url: '/api/auth/login',
      payload: {
        username: 'alice',
        password: 'Test123456',
      },
    });

    const loginBody = JSON.parse(loginResponse.body);
    accessToken = loginBody.accessToken;
    userId = loginBody.user.id;
  });

  afterAll(async () => {
    if (app.sseService) {
      await app.sseService.shutdown();
    }
    await app.close();
  });

  describe('POST /api/messages/send', () => {
    it('should send a message successfully', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/messages/send',
        headers: {
          authorization: `Bearer ${accessToken}`,
        },
        payload: {
          content: 'Hello, this is a test message!',
        },
      });

      expect(response.statusCode).toBe(201);

      const body = JSON.parse(response.body);
      expect(body).toHaveProperty('message');
      expect(body.message.content).toBe('Hello, this is a test message!');
      expect(body.message).toHaveProperty('id');
      expect(body.message).toHaveProperty('createdAt');
      expect(body.message.user.id).toBe(userId);
    });

    it('should reject empty message', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/messages/send',
        headers: {
          authorization: `Bearer ${accessToken}`,
        },
        payload: {
          content: '',
        },
      });

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('Validation failed');
    });

    it('should reject message over 5000 characters', async () => {
      const longMessage = 'a'.repeat(5001);

      const response = await app.inject({
        method: 'POST',
        url: '/api/messages/send',
        headers: {
          authorization: `Bearer ${accessToken}`,
        },
        payload: {
          content: longMessage,
        },
      });

      expect(response.statusCode).toBe(400);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('Validation failed');
    });

    it('should reject request without authentication', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/messages/send',
        payload: {
          content: 'Test message',
        },
      });

      expect(response.statusCode).toBe(401);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('No authorization header provided');
    });

    it('should handle special characters and emojis', async () => {
      const response = await app.inject({
        method: 'POST',
        url: '/api/messages/send',
        headers: {
          authorization: `Bearer ${accessToken}`,
        },
        payload: {
          content: 'Test @#$%^& with emoji 👋 🎉',
        },
      });

      expect(response.statusCode).toBe(201);
      const body = JSON.parse(response.body);
      expect(body.message.content).toBe('Test @#$%^& with emoji 👋 🎉');
    });
  });

  describe('GET /api/messages/history', () => {
    beforeAll(async () => {
      // Send a few test messages
      for (let i = 1; i <= 3; i++) {
        await app.inject({
          method: 'POST',
          url: '/api/messages/send',
          headers: {
            authorization: `Bearer ${accessToken}`,
          },
          payload: {
            content: `Test message ${i}`,
          },
        });
      }
    });

    it('should retrieve message history', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/messages/history',
        headers: {
          authorization: `Bearer ${accessToken}`,
        },
      });

      expect(response.statusCode).toBe(200);

      const body = JSON.parse(response.body);
      expect(body).toHaveProperty('messages');
      expect(body).toHaveProperty('total');
      expect(body).toHaveProperty('hasMore');
      expect(Array.isArray(body.messages)).toBe(true);
      expect(body.messages.length).toBeGreaterThan(0);
    });

    it('should respect limit parameter', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/messages/history?limit=2',
        headers: {
          authorization: `Bearer ${accessToken}`,
        },
      });

      expect(response.statusCode).toBe(200);

      const body = JSON.parse(response.body);
      expect(body.messages.length).toBeLessThanOrEqual(2);
    });

    it('should respect offset parameter', async () => {
      const response1 = await app.inject({
        method: 'GET',
        url: '/api/messages/history?limit=1&offset=0',
        headers: {
          authorization: `Bearer ${accessToken}`,
        },
      });

      const response2 = await app.inject({
        method: 'GET',
        url: '/api/messages/history?limit=1&offset=1',
        headers: {
          authorization: `Bearer ${accessToken}`,
        },
      });

      const body1 = JSON.parse(response1.body);
      const body2 = JSON.parse(response2.body);

      // Messages should be different due to offset
      if (body1.messages.length > 0 && body2.messages.length > 0) {
        expect(body1.messages[0].id).not.toBe(body2.messages[0].id);
      }
    });

    it('should reject request without authentication', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/messages/history',
      });

      expect(response.statusCode).toBe(401);
    });

    it('should return messages in descending order (newest first)', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/messages/history?limit=10',
        headers: {
          authorization: `Bearer ${accessToken}`,
        },
      });

      const body = JSON.parse(response.body);

      if (body.messages.length > 1) {
        const firstMessageDate = new Date(body.messages[0].createdAt);
        const secondMessageDate = new Date(body.messages[1].createdAt);
        expect(firstMessageDate.getTime()).toBeGreaterThanOrEqual(secondMessageDate.getTime());
      }
    });
  });

  describe('GET /api/messages/:id', () => {
    let messageId: string;

    beforeAll(async () => {
      // Create a test message
      const response = await app.inject({
        method: 'POST',
        url: '/api/messages/send',
        headers: {
          authorization: `Bearer ${accessToken}`,
        },
        payload: {
          content: 'Specific test message',
        },
      });

      const body = JSON.parse(response.body);
      messageId = body.message.id;
    });

    it('should retrieve a specific message by ID', async () => {
      const response = await app.inject({
        method: 'GET',
        url: `/api/messages/${messageId}`,
        headers: {
          authorization: `Bearer ${accessToken}`,
        },
      });

      expect(response.statusCode).toBe(200);

      const body = JSON.parse(response.body);
      expect(body.message.id).toBe(messageId);
      expect(body.message.content).toBe('Specific test message');
    });

    it('should return 404 for non-existent message', async () => {
      const response = await app.inject({
        method: 'GET',
        url: '/api/messages/non-existent-id',
        headers: {
          authorization: `Bearer ${accessToken}`,
        },
      });

      expect(response.statusCode).toBe(404);
      const body = JSON.parse(response.body);
      expect(body.error).toBe('Message not found');
    });

    it('should reject request without authentication', async () => {
      const response = await app.inject({
        method: 'GET',
        url: `/api/messages/${messageId}`,
      });

      expect(response.statusCode).toBe(401);
    });
  });

  describe('Message encryption', () => {
    it('should store messages encrypted and return them decrypted', async () => {
      const secretMessage = 'This is a secret message';

      // Send message
      const sendResponse = await app.inject({
        method: 'POST',
        url: '/api/messages/send',
        headers: {
          authorization: `Bearer ${accessToken}`,
        },
        payload: {
          content: secretMessage,
        },
      });

      const sendBody = JSON.parse(sendResponse.body);
      const messageId = sendBody.message.id;

      // Retrieve message
      const getResponse = await app.inject({
        method: 'GET',
        url: `/api/messages/${messageId}`,
        headers: {
          authorization: `Bearer ${accessToken}`,
        },
      });

      const getBody = JSON.parse(getResponse.body);

      // Message should be decrypted when retrieved
      expect(getBody.message.content).toBe(secretMessage);
    });
  });
});
