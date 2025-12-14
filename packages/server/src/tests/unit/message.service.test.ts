import { describe, it, expect, vi, beforeEach } from 'vitest';
import { MessageService } from '../../services/message.service';

// Mock encryption service before imports
vi.mock('../../config/encryption', () => ({
  messageEncryptionService: {
    encryptMessage: vi.fn((text: string) => ({
      encrypted: `encrypted-${text}`,
      iv: 'mock-iv',
      authTag: 'mock-auth-tag',
    })),
    decryptMessage: vi.fn((encrypted: string, iv: string, authTag: string) =>
      encrypted.replace('encrypted-', '')
    ),
  },
}));

// Mock Prisma
vi.mock('../../config/database', () => ({
  prisma: {
    message: {
      create: vi.fn(),
      findMany: vi.fn(),
      findUnique: vi.fn(),
      count: vi.fn(),
    },
    user: {
      findUnique: vi.fn(),
    },
  },
}));

describe('MessageService', () => {
  let messageService: MessageService;
  let mockPrisma: any;
  let mockEncryptionService: any;

  beforeEach(async () => {
    // Import mocked modules
    const database = await import('../../config/database');
    const encryption = await import('../../config/encryption');

    mockPrisma = database.prisma as any;
    mockEncryptionService = encryption.messageEncryptionService as any;

    messageService = new MessageService();
    vi.clearAllMocks();
  });

  describe('createMessage', () => {
    it('should create and encrypt a message successfully', async () => {
      const userId = 'user-123';
      const content = 'Hello, World!';
      const mockUser = {
        id: userId,
        username: 'testuser',
        createdAt: new Date(),
      };

      const mockMessage = {
        id: 'msg-123',
        encryptedContent: 'encrypted-Hello, World!',
        encryptionIv: 'mock-iv',
        encryptionAuthTag: 'mock-auth-tag',
        userId,
        createdAt: new Date(),
        user: mockUser,
      };

      mockPrisma.message.create.mockResolvedValue(mockMessage);

      const result = await messageService.createMessage(userId, content);

      expect(mockEncryptionService.encryptMessage).toHaveBeenCalledWith(content);
      expect(mockPrisma.message.create).toHaveBeenCalledWith({
        data: {
          userId,
          encryptedContent: 'encrypted-Hello, World!',
          encryptionIv: 'mock-iv',
          encryptionAuthTag: 'mock-auth-tag',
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

      expect(result).toEqual({
        id: 'msg-123',
        content: 'Hello, World!', // Decrypted
        createdAt: mockMessage.createdAt.toISOString(),
        user: {
          id: userId,
          username: 'testuser',
        },
      });
    });

    it('should handle empty message content', async () => {
      const userId = 'user-123';
      const content = '';

      const mockMessage = {
        id: 'msg-123',
        encryptedContent: 'encrypted-',
        encryptionIv: 'mock-iv',
        encryptionAuthTag: 'mock-auth-tag',
        userId,
        createdAt: new Date(),
        user: {
          id: userId,
          username: 'testuser',
          createdAt: new Date(),
        },
      };

      mockPrisma.message.create.mockResolvedValue(mockMessage);

      const result = await messageService.createMessage(userId, content);

      expect(result.content).toBe('');
    });

    it('should handle special characters in message', async () => {
      const userId = 'user-123';
      const content = 'Test @#$%^&* 👋';

      const mockMessage = {
        id: 'msg-123',
        encryptedContent: `encrypted-${content}`,
        encryptionIv: 'mock-iv',
        encryptionAuthTag: 'mock-auth-tag',
        userId,
        createdAt: new Date(),
        user: {
          id: userId,
          username: 'testuser',
          createdAt: new Date(),
        },
      };

      mockPrisma.message.create.mockResolvedValue(mockMessage);

      const result = await messageService.createMessage(userId, content);

      expect(result.content).toBe(content);
    });
  });

  describe('getMessages', () => {
    it('should retrieve and decrypt messages with pagination', async () => {
      const mockMessages = [
        {
          id: 'msg-1',
          encryptedContent: 'encrypted-Message 1',
          encryptionIv: 'mock-iv',
          encryptionAuthTag: 'mock-auth-tag',
          userId: 'user-123',
          createdAt: new Date('2024-01-01'),
          user: {
            id: 'user-123',
            username: 'testuser',
            createdAt: new Date(),
          },
        },
        {
          id: 'msg-2',
          encryptedContent: 'encrypted-Message 2',
          encryptionIv: 'mock-iv',
          encryptionAuthTag: 'mock-auth-tag',
          userId: 'user-456',
          createdAt: new Date('2024-01-02'),
          user: {
            id: 'user-456',
            username: 'anotheruser',
            createdAt: new Date(),
          },
        },
      ];

      mockPrisma.message.findMany.mockResolvedValue(mockMessages);
      mockPrisma.message.count.mockResolvedValue(2);

      const result = await messageService.getMessages({ limit: 10, offset: 0 });

      expect(mockPrisma.message.findMany).toHaveBeenCalledWith({
        where: {},
        orderBy: { createdAt: 'desc' },
        take: 10,
        skip: 0,
        include: {
          user: {
            select: {
              id: true,
              username: true,
            },
          },
        },
      });

      expect(result.messages).toHaveLength(2);
      expect(result.messages[0].content).toBe('Message 1');
      expect(result.messages[1].content).toBe('Message 2');
      expect(result.total).toBe(2);
    });

    it('should apply limit and offset correctly', async () => {
      mockPrisma.message.findMany.mockResolvedValue([]);
      mockPrisma.message.count.mockResolvedValue(100);

      await messageService.getMessages({ limit: 20, offset: 40 });

      expect(mockPrisma.message.findMany).toHaveBeenCalledWith({
        where: {},
        orderBy: { createdAt: 'desc' },
        take: 20,
        skip: 40,
        include: {
          user: {
            select: {
              id: true,
              username: true,
            },
          },
        },
      });
    });

    it('should filter by date when "before" parameter is provided', async () => {
      const beforeDate = new Date('2024-01-15');

      mockPrisma.message.findMany.mockResolvedValue([]);
      mockPrisma.message.count.mockResolvedValue(0);

      await messageService.getMessages({
        limit: 10,
        offset: 0,
        before: beforeDate,
      });

      expect(mockPrisma.message.findMany).toHaveBeenCalledWith({
        take: 10,
        skip: 0,
        where: {
          createdAt: {
            lt: beforeDate,
          },
        },
        orderBy: { createdAt: 'desc' },
        include: expect.any(Object),
      });
    });

    it('should return empty array when no messages found', async () => {
      mockPrisma.message.findMany.mockResolvedValue([]);
      mockPrisma.message.count.mockResolvedValue(0);

      const result = await messageService.getMessages({ limit: 10, offset: 0 });

      expect(result.messages).toEqual([]);
      expect(result.total).toBe(0);
    });
  });

  describe('getMessage', () => {
    it('should retrieve and decrypt a single message', async () => {
      const mockMessage = {
        id: 'msg-123',
        encryptedContent: 'encrypted-Test message',
        encryptionIv: 'mock-iv',
        encryptionAuthTag: 'mock-auth-tag',
        userId: 'user-123',
        createdAt: new Date(),
        user: {
          id: 'user-123',
          username: 'testuser',
          createdAt: new Date(),
        },
      };

      mockPrisma.message.findUnique.mockResolvedValue(mockMessage);

      const result = await messageService.getMessage('msg-123');

      expect(mockPrisma.message.findUnique).toHaveBeenCalledWith({
        where: { id: 'msg-123' },
        include: {
          user: {
            select: {
              id: true,
              username: true,
            },
          },
        },
      });

      expect(result).not.toBeNull();
      expect(result?.content).toBe('Test message');
    });

    it('should return null when message not found', async () => {
      mockPrisma.message.findUnique.mockResolvedValue(null);

      const result = await messageService.getMessage('non-existent-id');

      expect(result).toBeNull();
    });
  });

  describe('decryption', () => {
    it('should decrypt all message contents', async () => {
      const mockMessages = [
        {
          id: 'msg-1',
          encryptedContent: 'encrypted-Secret message 1',
          encryptionIv: 'mock-iv',
          encryptionAuthTag: 'mock-auth-tag',
          userId: 'user-123',
          createdAt: new Date(),
          user: {
            id: 'user-123',
            username: 'testuser',
            createdAt: new Date(),
          },
        },
        {
          id: 'msg-2',
          encryptedContent: 'encrypted-Secret message 2',
          encryptionIv: 'mock-iv',
          encryptionAuthTag: 'mock-auth-tag',
          userId: 'user-123',
          createdAt: new Date(),
          user: {
            id: 'user-123',
            username: 'testuser',
            createdAt: new Date(),
          },
        },
      ];

      mockPrisma.message.findMany.mockResolvedValue(mockMessages);
      mockPrisma.message.count.mockResolvedValue(2);

      const result = await messageService.getMessages({ limit: 10, offset: 0 });

      expect(mockEncryptionService.decryptMessage).toHaveBeenCalledTimes(2);
      expect(result.messages[0].content).toBe('Secret message 1');
      expect(result.messages[1].content).toBe('Secret message 2');
    });
  });
});
