/**
 * Real-Time Socket.IO Service
 * Authenticates socket connections via JWT and delivers user-scoped notifications
 * exclusively to each recipient's private room (`user:<userId>`).
 */
const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const { JWT_SECRET } = require('../config/jwt');

let ioInstance = null;

/**
 * Attaches Socket.IO to the HTTP server and configures JWT handshake authentication.
 * @param {import('http').Server} httpServer
 * @param {string[]} allowedOrigins
 * @returns {import('socket.io').Server}
 */
function initRealtimeServer(httpServer, allowedOrigins = []) {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (!origin || allowedOrigins.includes(origin)) {
          return callback(null, true);
        }
        if (process.env.NODE_ENV !== 'production') {
          return callback(null, true);
        }
        return callback(new Error('Not allowed by CORS'));
      },
      credentials: true,
      methods: ['GET', 'POST'],
    },
  });

  // Authenticate every socket connection via JWT before joining any room
  ioInstance.use((socket, next) => {
    try {
      const authToken = socket.handshake.auth?.token;
      const headerAuth = socket.handshake.headers?.authorization;
      let token = authToken;

      if (!token && headerAuth && headerAuth.startsWith('Bearer ')) {
        token = headerAuth.split(' ')[1];
      }

      if (!token) {
        return next(new Error('Authentication required for real-time notifications'));
      }

      const decoded = jwt.verify(token, JWT_SECRET);
      if (!decoded || !decoded.id) {
        return next(new Error('Invalid authentication token'));
      }

      socket.userId = String(decoded.id);
      socket.userRole = decoded.role || 'citizen';
      return next();
    } catch (err) {
      return next(new Error('Invalid or expired authentication token'));
    }
  });

  ioInstance.on('connection', (socket) => {
    const userRoom = `user:${socket.userId}`;
    socket.join(userRoom);

    socket.on('error', (err) => {
      console.warn(`Socket error for user ${socket.userId}:`, err?.message || err);
    });
  });

  return ioInstance;
}

/**
 * Emits an event strictly to a single authenticated user's private room.
 * Gracefully no-ops if Socket.IO has not been initialized.
 * @param {string} userId
 * @param {string} eventName
 * @param {Object} payload
 */
function emitToUser(userId, eventName, payload) {
  if (!ioInstance || !userId) return;
  try {
    ioInstance.to(`user:${String(userId)}`).emit(eventName, payload);
  } catch (err) {
    console.warn(`Failed to emit "${eventName}" to user ${userId}:`, err?.message || err);
  }
}

function getIO() {
  return ioInstance;
}

module.exports = {
  initRealtimeServer,
  emitToUser,
  getIO,
};
