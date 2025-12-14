import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { SSEService } from '../../services/sse.service';
import { FastifyReply } from 'fastify';

// Mock Redis
const mockRedis = vi.fn();
const mockSubscriber = {
  subscribe: vi.fn(),
  on: vi.fn(),
  quit: vi.fn(),
};
const mockPublisher = {
  publish: vi.fn(),
  quit: vi.fn(),
};

vi.mock('ioredis', () => ({
  default: vi.fn((config: any) => {
    // Return subscriber for second call, publisher for first
    if (mockRedis.mock.calls.length === 0) {
      mockRedis();
      return mockPublisher;
    }
    mockRedis();
    return mockSubscriber;
  }),
}));

describe('SSEService', () => {
  let sseService: SSEService;
  let mockReply: Partial<FastifyReply>;

  beforeEach(() => {
    vi.clearAllMocks();

    // Mock FastifyReply
    mockReply = {
      raw: {
        writeHead: vi.fn(),
        write: vi.fn(),
        end: vi.fn(),
        on: vi.fn(),
      } as any,
    };

    sseService = new SSEService();
  });

  afterEach(async () => {
    if (sseService) {
      await sseService.shutdown();
    }
  });

  describe('addConnection', () => {
    it('should add a new SSE connection', () => {
      const connectionId = 'conn-123';
      const userId = 'user-123';

      sseService.addConnection(connectionId, userId, mockReply as FastifyReply);

      expect(mockReply.raw?.writeHead).toHaveBeenCalledWith(200, {
        'Content-Type': 'text/event-stream',
        'Cache-Control': 'no-cache, no-transform',
        'Connection': 'keep-alive',
        'X-Accel-Buffering': 'no',
        'Access-Control-Allow-Origin': expect.any(String),
        'Access-Control-Allow-Credentials': 'true',
      });

      expect(sseService.getConnectionCount()).toBe(1);
    });

    it('should send initial connection event', () => {
      const connectionId = 'conn-123';
      const userId = 'user-123';

      sseService.addConnection(connectionId, userId, mockReply as FastifyReply);

      expect(mockReply.raw?.write).toHaveBeenCalledWith(
        expect.stringContaining('event: connected')
      );
      expect(mockReply.raw?.write).toHaveBeenCalledWith(
        expect.stringContaining(connectionId)
      );
    });

    it('should set up close event listener', () => {
      const connectionId = 'conn-123';
      const userId = 'user-123';

      sseService.addConnection(connectionId, userId, mockReply as FastifyReply);

      expect(mockReply.raw?.on).toHaveBeenCalledWith('close', expect.any(Function));
    });

    it('should set up error event listener', () => {
      const connectionId = 'conn-123';
      const userId = 'user-123';

      sseService.addConnection(connectionId, userId, mockReply as FastifyReply);

      expect(mockReply.raw?.on).toHaveBeenCalledWith('error', expect.any(Function));
    });

    it('should track multiple connections', () => {
      const mockReply2 = { ...mockReply, raw: { ...mockReply.raw } };

      sseService.addConnection('conn-1', 'user-1', mockReply as FastifyReply);
      sseService.addConnection('conn-2', 'user-2', mockReply2 as FastifyReply);

      expect(sseService.getConnectionCount()).toBe(2);
    });
  });

  describe('removeConnection', () => {
    it('should remove an existing connection', () => {
      const connectionId = 'conn-123';
      const userId = 'user-123';

      sseService.addConnection(connectionId, userId, mockReply as FastifyReply);
      expect(sseService.getConnectionCount()).toBe(1);

      sseService.removeConnection(connectionId);
      expect(sseService.getConnectionCount()).toBe(0);
    });

    it('should end the reply stream when removing connection', () => {
      const connectionId = 'conn-123';
      const userId = 'user-123';

      sseService.addConnection(connectionId, userId, mockReply as FastifyReply);
      sseService.removeConnection(connectionId);

      expect(mockReply.raw?.end).toHaveBeenCalled();
    });

    it('should handle removing non-existent connection gracefully', () => {
      expect(() => {
        sseService.removeConnection('non-existent');
      }).not.toThrow();
    });
  });

  describe('sendEvent', () => {
    it('should send event to specific connection', () => {
      const connectionId = 'conn-123';
      const userId = 'user-123';

      sseService.addConnection(connectionId, userId, mockReply as FastifyReply);

      // Clear previous calls
      vi.clearAllMocks();

      sseService.sendEvent(connectionId, {
        type: 'test',
        data: { message: 'Hello' },
      });

      expect(mockReply.raw?.write).toHaveBeenCalledWith(
        'event: test\ndata: {"message":"Hello"}\n\n'
      );
    });

    it('should handle sending to non-existent connection gracefully', () => {
      expect(() => {
        sseService.sendEvent('non-existent', {
          type: 'test',
          data: {},
        });
      }).not.toThrow();
    });

    it('should format SSE messages correctly', () => {
      const connectionId = 'conn-123';
      const userId = 'user-123';

      sseService.addConnection(connectionId, userId, mockReply as FastifyReply);
      vi.clearAllMocks();

      sseService.sendEvent(connectionId, {
        type: 'message',
        data: { id: '123', content: 'Test' },
      });

      const writeCall = (mockReply.raw?.write as any).mock.calls[0][0];
      expect(writeCall).toContain('event: message\n');
      expect(writeCall).toContain('data: ');
      expect(writeCall).toContain('"id":"123"');
      expect(writeCall).toContain('"content":"Test"');
      expect(writeCall.endsWith('\n\n')).toBe(true);
    });
  });

  describe('broadcastMessage', () => {
    it('should publish message to Redis', async () => {
      const message = { id: 'msg-123', content: 'Test' };

      await sseService.broadcastMessage(message);

      expect(mockPublisher.publish).toHaveBeenCalledWith(
        'messages:broadcast',
        JSON.stringify(message)
      );
    });

    it('should handle Redis publish errors', async () => {
      mockPublisher.publish.mockRejectedValueOnce(new Error('Redis error'));

      await expect(
        sseService.broadcastMessage({ test: 'data' })
      ).rejects.toThrow('Redis error');
    });
  });

  describe('getConnectionCount', () => {
    it('should return correct connection count', () => {
      expect(sseService.getConnectionCount()).toBe(0);

      const mockReply2 = { ...mockReply, raw: { ...mockReply.raw } };
      const mockReply3 = { ...mockReply, raw: { ...mockReply.raw } };

      sseService.addConnection('conn-1', 'user-1', mockReply as FastifyReply);
      expect(sseService.getConnectionCount()).toBe(1);

      sseService.addConnection('conn-2', 'user-2', mockReply2 as FastifyReply);
      expect(sseService.getConnectionCount()).toBe(2);

      sseService.addConnection('conn-3', 'user-3', mockReply3 as FastifyReply);
      expect(sseService.getConnectionCount()).toBe(3);

      sseService.removeConnection('conn-2');
      expect(sseService.getConnectionCount()).toBe(2);
    });
  });

  describe('getUserConnections', () => {
    it('should return all connections for a specific user', () => {
      const mockReply2 = { ...mockReply, raw: { ...mockReply.raw } };
      const mockReply3 = { ...mockReply, raw: { ...mockReply.raw } };

      sseService.addConnection('conn-1', 'user-123', mockReply as FastifyReply);
      sseService.addConnection('conn-2', 'user-123', mockReply2 as FastifyReply);
      sseService.addConnection('conn-3', 'user-456', mockReply3 as FastifyReply);

      const user123Connections = sseService.getUserConnections('user-123');
      expect(user123Connections).toHaveLength(2);
      expect(user123Connections.every(conn => conn.userId === 'user-123')).toBe(true);
    });

    it('should return empty array for user with no connections', () => {
      const connections = sseService.getUserConnections('non-existent-user');
      expect(connections).toEqual([]);
    });
  });

  describe('shutdown', () => {
    it('should close all connections on shutdown', async () => {
      const mockReply2 = { ...mockReply, raw: { ...mockReply.raw } };

      sseService.addConnection('conn-1', 'user-1', mockReply as FastifyReply);
      sseService.addConnection('conn-2', 'user-2', mockReply2 as FastifyReply);

      expect(sseService.getConnectionCount()).toBe(2);

      await sseService.shutdown();

      expect(mockReply.raw?.end).toHaveBeenCalled();
      expect(mockReply2.raw?.end).toHaveBeenCalled();
      expect(sseService.getConnectionCount()).toBe(0);
    });

    it('should disconnect Redis clients on shutdown', async () => {
      await sseService.shutdown();

      expect(mockPublisher.quit).toHaveBeenCalled();
      expect(mockSubscriber.quit).toHaveBeenCalled();
    });
  });
});
