import { prisma } from '../config/database';
import { messageEncryptionService } from '../config/encryption';
import type { Message } from 'shared';

export interface MessageQuery {
  limit?: number;
  offset?: number;
  before?: Date;
}

export interface MessageHistoryResult {
  messages: Message[];
  total: number;
}

export class MessageService {
  /**
   * Create a new message (encrypted)
   */
  async createMessage(userId: string, content: string): Promise<Message> {
    // Encrypt the message content
    const { encrypted, iv, authTag } = messageEncryptionService.encryptMessage(content);

    // Store encrypted message in database
    const message = await prisma.message.create({
      data: {
        userId,
        encryptedContent: encrypted,
        encryptionIv: iv,
        encryptionAuthTag: authTag,
      },
      include: {
        user: {
          select: {
            id: true,
            username: true,
          },
        },
      },
    });

    // Return decrypted message for response
    return {
      id: message.id,
      content, // Already decrypted (we have the original)
      createdAt: message.createdAt.toISOString(),
      user: {
        id: message.user.id,
        username: message.user.username,
      },
    };
  }

  /**
   * Get messages with pagination
   * Returns decrypted messages
   */
  async getMessages(query: MessageQuery): Promise<MessageHistoryResult> {
    const { limit = 50, offset = 0, before } = query;

    // Build where clause
    const where = before ? { createdAt: { lt: before } } : {};

    // Get messages
    const [messages, total] = await Promise.all([
      prisma.message.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: Math.min(limit, 100), // Max 100
        skip: offset,
        include: {
          user: {
            select: {
              id: true,
              username: true,
            },
          },
        },
      }),
      prisma.message.count({ where }),
    ]);

    // Decrypt messages
    const decryptedMessages: Message[] = messages.map((msg) => ({
      id: msg.id,
      content: messageEncryptionService.decryptMessage(
        msg.encryptedContent,
        msg.encryptionIv,
        msg.encryptionAuthTag
      ),
      createdAt: msg.createdAt.toISOString(),
      user: {
        id: msg.user.id,
        username: msg.user.username,
      },
    }));

    return {
      messages: decryptedMessages,
      total,
    };
  }

  /**
   * Get a single message by ID (decrypted)
   */
  async getMessage(messageId: string): Promise<Message | null> {
    const message = await prisma.message.findUnique({
      where: { id: messageId },
      include: {
        user: {
          select: {
            id: true,
            username: true,
          },
        },
      },
    });

    if (!message) {
      return null;
    }

    return {
      id: message.id,
      content: messageEncryptionService.decryptMessage(
        message.encryptedContent,
        message.encryptionIv,
        message.encryptionAuthTag
      ),
      createdAt: message.createdAt.toISOString(),
      user: {
        id: message.user.id,
        username: message.user.username,
      },
    };
  }

  /**
   * Delete a message (admin/cleanup purposes)
   */
  async deleteMessage(messageId: string): Promise<void> {
    await prisma.message.delete({
      where: { id: messageId },
    });
  }

  /**
   * Get message count
   */
  async getMessageCount(): Promise<number> {
    return prisma.message.count();
  }
}
