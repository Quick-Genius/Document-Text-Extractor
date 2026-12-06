import { useState, useEffect, useRef, useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useAppAuth } from '../context/authState';
import type { WebSocketMessage } from '../types/document';

interface UseWebSocketReturn {
  isConnected: boolean;
  subscribe: (jobId: string) => void;
  unsubscribe: (jobId: string) => void;
  lastMessage: WebSocketMessage | null;
}

export function useWebSocket(userId: string): UseWebSocketReturn {
  const { getToken, isClerkEnabled } = useAppAuth();
  const [isConnected, setIsConnected] = useState(false);
  const [lastMessage, setLastMessage] = useState<WebSocketMessage | null>(null);
  const subscribedJobs = useRef<Set<string>>(new Set());
  const reconnectAttempts = useRef(0);
  const reconnectTimeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pingInterval = useRef<ReturnType<typeof setInterval> | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!userId) return;

    let cancelled = false;

    const clearTimers = () => {
      if (pingInterval.current) {
        clearInterval(pingInterval.current);
        pingInterval.current = null;
      }
      if (reconnectTimeout.current) {
        clearTimeout(reconnectTimeout.current);
        reconnectTimeout.current = null;
      }
    };

    const connect = async () => {
      if (cancelled) return;
      const authToken = isClerkEnabled ? await getToken() : userId;
      if (cancelled || !authToken) return;
      const baseUrl = import.meta.env.VITE_WS_URL || 'ws://localhost:8000/api/v1/ws';
      const ws = new WebSocket(`${baseUrl}?token=${encodeURIComponent(authToken)}`);
      wsRef.current = ws;

      ws.onopen = () => {
        if (cancelled) {
          ws.close();
          return;
        }
        setIsConnected(true);
        reconnectAttempts.current = 0;

        subscribedJobs.current.forEach((jobId) => {
          ws.send(JSON.stringify({ type: 'subscribe', jobId }));
        });

        pingInterval.current = setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping' }));
          }
        }, 30_000);
      };

      ws.onmessage = (event) => {
        try {
          const message: WebSocketMessage = JSON.parse(event.data);
          setLastMessage(message);

          const eventName = message.eventType || message.data?.status || message.type;
          if (
            eventName === 'job_completed' ||
            eventName === 'job_failed' ||
            eventName === 'job_cancelled'
          ) {
            queryClient.invalidateQueries({ queryKey: ['document'] });
            queryClient.invalidateQueries({ queryKey: ['documents'] });
            queryClient.invalidateQueries({ queryKey: ['dashboardStats'] });
          }
        } catch (err) {
          console.error('Failed to parse WebSocket message:', err);
        }
      };

      ws.onerror = (error) => {
        console.error('WebSocket error:', error);
      };

      ws.onclose = () => {
        setIsConnected(false);
        if (pingInterval.current) {
          clearInterval(pingInterval.current);
          pingInterval.current = null;
        }
        if (!cancelled && reconnectAttempts.current < 5) {
          const delay = Math.min(1000 * Math.pow(2, reconnectAttempts.current), 30_000);
          reconnectTimeout.current = setTimeout(() => {
            reconnectAttempts.current += 1;
            connect();
          }, delay);
        }
      };
    };

    connect();

    return () => {
      cancelled = true;
      clearTimers();
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.close();
        wsRef.current = null;
      }
      setIsConnected(false);
    };
  }, [userId, isClerkEnabled, getToken, queryClient]);

  const subscribe = useCallback((jobId: string) => {
    subscribedJobs.current.add(jobId);
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'subscribe', jobId }));
    }
  }, []);

  const unsubscribe = useCallback((jobId: string) => {
    subscribedJobs.current.delete(jobId);
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'unsubscribe', jobId }));
    }
  }, []);

  return { isConnected, subscribe, unsubscribe, lastMessage };
}
