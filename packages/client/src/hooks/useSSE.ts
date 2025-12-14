import { useEffect, useState, useCallback, useRef } from 'react';
import type { Message } from 'shared';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

interface UseSSEReturn {
  messages: Message[];
  isConnected: boolean;
  error: string | null;
  clearMessages: () => void;
}

export function useSSE(token: string | null): UseSSEReturn {
  const [messages, setMessages] = useState<Message[]>([]);
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [, setReconnectIn] = useState<number>(0);

  const eventSourceRef = useRef<EventSource | null>(null);
  const reconnectTimeoutRef = useRef<NodeJS.Timeout>();
  const reconnectAttemptsRef = useRef(0);
  const countdownIntervalRef = useRef<NodeJS.Timeout>();

  const connect = useCallback(() => {
    if (!token) {
      setIsConnected(false);
      return;
    }

    // Close existing connection
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
    }

    // Clear any pending reconnection
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
    }

    // Clear countdown interval
    if (countdownIntervalRef.current) {
      clearInterval(countdownIntervalRef.current);
    }

    setReconnectIn(0);
    setError(null);
    console.log('Connecting to SSE...');

    try {
      // Create new EventSource with token as query parameter
      const eventSource = new EventSource(
        `${API_URL}/api/events?token=${token}`,
        {
          withCredentials: true,
        }
      );

      eventSource.addEventListener('connected', (event) => {
        console.log('SSE connected:', event.data);
        setIsConnected(true);
        setError(null);
        reconnectAttemptsRef.current = 0;
      });

      eventSource.addEventListener('message', (event) => {
        try {
          const message: Message = JSON.parse(event.data);
          setMessages((prev) => [...prev, message]);
        } catch (err) {
          console.error('Failed to parse message:', err);
        }
      });

      eventSource.onerror = (err) => {
        console.error('SSE error:', err);
        console.error('EventSource readyState:', eventSource.readyState);
        setIsConnected(false);
        eventSource.close();

        // Exponential backoff for reconnection
        reconnectAttemptsRef.current++;
        const delay = Math.min(
          1000 * Math.pow(2, reconnectAttemptsRef.current),
          30000
        );
        const delaySeconds = Math.ceil(delay / 1000);

        console.log(
          `Will reconnect in ${delaySeconds}s (attempt ${reconnectAttemptsRef.current})`
        );

        // Set initial countdown value
        setReconnectIn(delaySeconds);
        setError(`Connection lost. Reconnecting in ${delaySeconds}s...`);

        // Start countdown
        let remainingSeconds = delaySeconds;
        countdownIntervalRef.current = setInterval(() => {
          remainingSeconds--;
          setReconnectIn(remainingSeconds);
          setError(`Connection lost. Reconnecting in ${remainingSeconds}s...`);

          if (remainingSeconds <= 0 && countdownIntervalRef.current) {
            clearInterval(countdownIntervalRef.current);
          }
        }, 1000);

        // Schedule reconnection
        reconnectTimeoutRef.current = setTimeout(() => {
          console.log(
            `Reconnecting SSE (attempt ${reconnectAttemptsRef.current})...`
          );
          if (countdownIntervalRef.current) {
            clearInterval(countdownIntervalRef.current);
          }
          connect();
        }, delay);
      };

      eventSourceRef.current = eventSource;
    } catch (err) {
      console.error('Failed to create EventSource:', err);
      setError('Failed to establish connection');
      setIsConnected(false);
    }
  }, [token]);

  useEffect(() => {
    if (token) {
      connect();
    } else {
      // No token, disconnect
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
        eventSourceRef.current = null;
      }
      setIsConnected(false);
    }

    return () => {
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
      }
      if (reconnectTimeoutRef.current) {
        clearTimeout(reconnectTimeoutRef.current);
      }
      if (countdownIntervalRef.current) {
        clearInterval(countdownIntervalRef.current);
      }
    };
  }, [token, connect]);

  const clearMessages = useCallback(() => {
    setMessages([]);
  }, []);

  return {
    messages,
    isConnected,
    error,
    clearMessages,
  };
}
