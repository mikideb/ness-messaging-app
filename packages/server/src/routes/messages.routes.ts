import { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import { z } from 'zod';
import { MessageService } from '../services/message.service';
import { AuditService } from '../services/audit.service';
import { authMiddleware } from '../middleware/auth.middleware';
import type { SendMessageRequest, MessageHistoryQuery } from 'shared';

// Validation schemas
const sendMessageSchema = z.object({
  content: z
    .string()
    .min(1, 'Message content cannot be empty')
    .max(5000, 'Message content cannot exceed 5000 characters'),
});

const messageHistorySchema = z.object({
  limit: z.number().int().min(1).max(100).optional(),
  offset: z.number().int().min(0).optional(),
  before: z.string().datetime().optional(),
});

export async function messagesRoutes(fastify: FastifyInstance) {
  const messageService = new MessageService();
  const auditService = new AuditService();

  /**
   * POST /api/messages/send
   * Send a new message (broadcasts to all connected clients)
   */
  fastify.post<{ Body: SendMessageRequest }>(
    '/api/messages/send',
    { preHandler: [authMiddleware] },
    async (request: FastifyRequest<{ Body: SendMessageRequest }>, reply: FastifyReply) => {
      try {
        // Validate request body
        const result = sendMessageSchema.safeParse(request.body);

        if (!result.success) {
          return reply.status(400).send({
            error: 'Validation failed',
            details: result.error.errors,
          });
        }

        const { content } = result.data;
        const userId = request.user.userId;

        // Create message (encrypted and stored)
        const message = await messageService.createMessage(userId, content);

        // Broadcast to all connected clients via SSE service
        await fastify.sseService.broadcastMessage(message);

        // Log event
        await auditService.log({
          userId,
          eventType: 'MESSAGE_SENT',
          metadata: { messageId: message.id },
        });

        return reply.status(201).send({ message });
      } catch (error: any) {
        console.error('Send message error:', error);
        return reply.status(500).send({
          error: 'Failed to send message',
        });
      }
    }
  );

  /**
   * GET /api/messages/history
   * Get message history with pagination
   */
  fastify.get<{ Querystring: MessageHistoryQuery }>(
    '/api/messages/history',
    { preHandler: [authMiddleware] },
    async (
      request: FastifyRequest<{ Querystring: MessageHistoryQuery }>,
      reply: FastifyReply
    ) => {
      try {
        // Parse and validate query parameters
        const query = request.query as any;
        const limit = query.limit
          ? Math.min(parseInt(query.limit.toString()), 100)
          : 50;

        const offset = query.offset
          ? parseInt(query.offset.toString())
          : 0;

        const before = query.before
          ? new Date(query.before)
          : undefined;

        // Get messages
        const { messages, total } = await messageService.getMessages({
          limit,
          offset,
          before,
        });

        return reply.send({
          messages,
          total,
          hasMore: offset + messages.length < total,
        });
      } catch (error: any) {
        console.error('Get message history error:', error);
        return reply.status(500).send({
          error: 'Failed to retrieve message history',
        });
      }
    }
  );

  /**
   * GET /api/messages/:id
   * Get a specific message by ID
   */
  fastify.get<{ Params: { id: string } }>(
    '/api/messages/:id',
    { preHandler: [authMiddleware] },
    async (request: FastifyRequest<{ Params: { id: string } }>, reply: FastifyReply) => {
      try {
        const message = await messageService.getMessage(request.params.id);

        if (!message) {
          return reply.status(404).send({
            error: 'Message not found',
          });
        }

        return reply.send({ message });
      } catch (error: any) {
        console.error('Get message error:', error);
        return reply.status(500).send({
          error: 'Failed to retrieve message',
        });
      }
    }
  );
}
