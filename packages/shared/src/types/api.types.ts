import { Message } from './message.types';

export interface SendMessageRequest {
  content: string;
}

export interface SendMessageResponse {
  message: Message;
}

export interface MessageHistoryQuery {
  limit?: number;
  offset?: number;
  before?: string;
}

export interface MessageHistoryResponse {
  messages: Message[];
  total: number;
  hasMore: boolean;
}

export interface HealthResponse {
  status: 'ok' | 'error';
  timestamp: string;
  connections: number;
  uptime: number;
}

export interface ErrorResponse {
  error: string;
  details?: any;
}

export interface SSEEvent {
  type: 'connected' | 'message' | 'heartbeat' | 'error';
  data: any;
}
