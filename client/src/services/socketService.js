/**
 * Socket.IO Client Service
 * Maintains an authenticated real-time socket connection for user-scoped notifications.
 */
import { io } from 'socket.io-client';
import { API_BASE_URL } from './api';

let socket = null;
let currentToken = null;

/**
 * Connects (or reuses existing connection) to the Socket.IO server using the verified JWT.
 * @param {string} token
 * @returns {import('socket.io-client').Socket | null}
 */
export function connectNotificationSocket(token) {
  if (!token) {
    disconnectNotificationSocket();
    return null;
  }

  if (socket && currentToken === token) {
    if (!socket.connected) {
      socket.connect();
    }
    return socket;
  }

  if (socket) {
    socket.disconnect();
    socket = null;
  }

  currentToken = token;
  socket = io(API_BASE_URL || undefined, {
    path: '/socket.io',
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1500,
    reconnectionDelayMax: 10000,
  });

  return socket;
}

export function disconnectNotificationSocket() {
  currentToken = null;
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}

export function getNotificationSocket() {
  return socket;
}
