import { FastifyReply } from 'fastify';
import Redis from 'ioredis';
import { env } from '../config/env';

export interface SSEConnection {
  id: string;
  userId: string;
  reply: FastifyReply;
  lastHeartbeat: number;
}

export interface SSEEvent {
  type: string;
  data: any;
}

export class SSEService {
  private connections: Map<string, SSEConnection> = new Map();
  private redis: Redis;
  private subscriber: Redis;
  private heartbeatInterval: NodeJS.Timeout | null = null;
  private cleanupInterval: NodeJS.Timeout | null = null;

  constructor() {
    // Redis client for publishing
    this.redis = new Redis(env.redisUrl, {
      maxRetriesPerRequest: 3,
      enableReadyCheck: true,
      lazyConnect: false,
    });

    // Separate Redis client for subscribing (required by ioredis)
    this.subscriber = new Redis(env.redisUrl, {
      maxRetriesPerRequest: 3,
      enableReadyCheck: true,
      lazyConnect: false,
    });

    this.setupSubscriber();
    this.startHeartbeat();
    this.startCleanup();
  }

  /**
   * Setup Redis subscriber for cross-process broadcasting
   */
  private setupSubscriber(): void {
    this.subscriber.subscribe('messages:broadcast', (err) => {
      if (err) {
        console.error('Failed to subscribe to messages:broadcast:', err);
      } else {
        console.log('Subscribed to messages:broadcast channel');
      }
    });

    this.subscriber.on('message', (channel, message) => {
      if (channel === 'messages:broadcast') {
        try {
          const data = JSON.parse(message);
          this.broadcastToAll(data);
        } catch (error) {
          console.error('Failed to parse broadcast message:', error);
        }
      }
    });

    this.subscriber.on('error', (error) => {
      console.error('Redis subscriber error:', error);
    });
  }

  /**
   * Add a new SSE connection
   */
  addConnection(connectionId: string, userId: string, reply: FastifyReply): void {
    // Setup SSE headers with CORS support
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no', // Disable nginx buffering
      'Access-Control-Allow-Origin': env.corsOrigin,
      'Access-Control-Allow-Credentials': 'true',
    });

    // Store connection
    this.connections.set(connectionId, {
      id: connectionId,
      userId,
      reply,
      lastHeartbeat: Date.now(),
    });

    // Send initial connection success event
    this.sendEvent(connectionId, {
      type: 'connected',
      data: { connectionId },
    });

    // Handle client disconnect
    reply.raw.on('close', () => {
      this.removeConnection(connectionId);
    });

    reply.raw.on('error', (error) => {
      console.error(`Connection error for ${connectionId}:`, error);
      this.removeConnection(connectionId);
    });

    console.log(
      `SSE connection added: ${connectionId} (user: ${userId}), ` +
      `Total connections: ${this.connections.size}`
    );
  }

  /**
   * Remove a connection
   */
  removeConnection(connectionId: string): void {
    const connection = this.connections.get(connectionId);
    if (connection) {
      try {
        connection.reply.raw.end();
      } catch (error) {
        // Ignore errors when ending connection
      }
      this.connections.delete(connectionId);
      console.log(
        `SSE connection removed: ${connectionId}, ` +
        `Total connections: ${this.connections.size}`
      );
    }
  }

  /**
   * Send event to a specific connection
   */
  sendEvent(connectionId: string, event: SSEEvent): void {
    const connection = this.connections.get(connectionId);
    if (!connection) return;

    try {
      const eventData = `event: ${event.type}\ndata: ${JSON.stringify(event.data)}\n\n`;
      connection.reply.raw.write(eventData);
    } catch (error) {
      console.error(`Error sending event to ${connectionId}:`, error);
      this.removeConnection(connectionId);
    }
  }

  /**
   * Broadcast message to all connections via Redis pub/sub
   * This ensures messages reach all workers in cluster mode
   */
  async broadcastMessage(message: any): Promise<void> {
    try {
      await this.redis.publish('messages:broadcast', JSON.stringify(message));
    } catch (error) {
      console.error('Failed to publish message to Redis:', error);
      throw error;
    }
  }

  /**
   * Broadcast to all local connections (called by Redis subscriber)
   */
  private broadcastToAll(message: any): void {
    const event: SSEEvent = {
      type: 'message',
      data: message,
    };

    let successCount = 0;
    let failCount = 0;

    this.connections.forEach((connection) => {
      try {
        this.sendEvent(connection.id, event);
        successCount++;
      } catch (error) {
        failCount++;
      }
    });

    if (failCount > 0) {
      console.log(
        `Broadcast complete: ${successCount} succeeded, ${failCount} failed`
      );
    }
  }

  /**
   * Send heartbeat to all connections
   * Runs every 30 seconds
   */
  private sendHeartbeats(): void {
    const now = Date.now();

    this.connections.forEach((connection) => {
      this.sendEvent(connection.id, {
        type: 'heartbeat',
        data: { timestamp: now },
      });
      connection.lastHeartbeat = now;
    });
  }

  /**
   * Start heartbeat interval
   */
  private startHeartbeat(): void {
    this.heartbeatInterval = setInterval(() => {
      this.sendHeartbeats();
    }, 30000); // 30 seconds
  }

  /**
   * Remove stale connections (no heartbeat response in 90 seconds)
   */
  private cleanupStaleConnections(): void {
    const now = Date.now();
    const staleThreshold = 90000; // 90 seconds

    const staleConnections: string[] = [];

    this.connections.forEach((connection, id) => {
      if (now - connection.lastHeartbeat > staleThreshold) {
        staleConnections.push(id);
      }
    });

    if (staleConnections.length > 0) {
      console.log(`Cleaning up ${staleConnections.length} stale connections`);
      staleConnections.forEach((id) => this.removeConnection(id));
    }
  }

  /**
   * Start cleanup interval
   */
  private startCleanup(): void {
    this.cleanupInterval = setInterval(() => {
      this.cleanupStaleConnections();
    }, 60000); // 1 minute
  }

  /**
   * Get current connection count
   */
  getConnectionCount(): number {
    return this.connections.size;
  }

  /**
   * Get connections for a specific user
   */
  getUserConnections(userId: string): SSEConnection[] {
    return Array.from(this.connections.values()).filter(
      (conn) => conn.userId === userId
    );
  }

  /**
   * Shutdown service (cleanup)
   */
  async shutdown(): Promise<void> {
    console.log('Shutting down SSE service...');

    // Clear intervals
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
    }
    if (this.cleanupInterval) {
      clearInterval(this.cleanupInterval);
    }

    // Close all connections
    this.connections.forEach((connection) => {
      try {
        connection.reply.raw.end();
      } catch (error) {
        // Ignore errors
      }
    });
    this.connections.clear();

    // Disconnect Redis clients
    await Promise.all([
      this.redis.quit(),
      this.subscriber.quit(),
    ]);

    console.log('SSE service shutdown complete');
  }
}
