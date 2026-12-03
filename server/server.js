/**
 * @fileoverview Entry point for the UrbanPulse Express API server.
 * Configures middleware, mounts API route handlers, defines fallback/error
 * middleware, and starts the HTTP listener after connecting to MongoDB.
 */

// Load environment variables from .env before importing modules that depend on them
require('dotenv').config();
const http = require('http');
const express = require('express');
const cors = require('cors');

const { connectDB } = require('./config/database');
const { initRealtimeServer } = require('./services/realtime.service');
const healthRoutes = require('./routes/health.routes');
const reportRoutes = require('./routes/report.routes');
const eventRoutes = require('./routes/event.routes');
const authRoutes = require('./routes/auth.routes');
const userRoutes = require('./routes/user.routes');
const notificationHistoryRoutes = require('./routes/notificationHistory.routes');
const notificationRoutes = require('./routes/notification.routes');

const app = express();
app.set('trust proxy', 1);
const PORT = process.env.PORT || 5000;

// Middleware
// Known frontend origins: production uses CLIENT_URL only; localhost origins are added in non-production
const isProduction = process.env.NODE_ENV === 'production';
const envOrigins = (process.env.CLIENT_URL || '')
  .split(',')
  .map((s) => s.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const devOrigins = isProduction
  ? []
  : [
      'http://localhost:5173',
      'http://localhost:5174',
      'http://127.0.0.1:5173',
      'http://127.0.0.1:5174',
    ];

const allowedOrigins = [...new Set([...envOrigins, ...devOrigins])];

app.use(cors({
  origin: (origin, callback) => {
    // Permit requests with no Origin header (e.g., health checks, curl, Postman) as well as listed origins
    if (!origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }
    if (!isProduction) {
      return callback(null, true);
    }
    return callback(new Error('Not allowed by CORS'));
  },
  credentials: true
}));
// Allow up to 50mb payloads for JSON and URL-encoded bodies (e.g., image uploads)
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Routes
app.use('/api/health', healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/events', eventRoutes);
app.use('/api/notifications/history', notificationHistoryRoutes);
app.use('/api/notifications', notificationRoutes);

// Root route
app.get('/', (req, res) => {
  res.json({
    name: 'UrbanPulse API',
    version: '1.0.0',
    documentation: 'See README.md for endpoint specifications',
    healthCheck: '/api/health'
  });
});

// 404 handler for undefined routes
app.use((req, res) => {
  res.status(404).json({
    status: 'error',
    message: `Cannot ${req.method} ${req.originalUrl}`
  });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('Unhandled server error:', err);
  res.status(err.status || 500).json({
    status: 'error',
    message: err.message || 'Internal Server Error'
  });
});

// Start listening only after a successful database connection
// Guard with require.main === module so importing { app } in tests does not bind a port
const httpServer = http.createServer(app);
initRealtimeServer(httpServer, allowedOrigins);
let server;
if (require.main === module) {
  connectDB()
    .then(() => {
      const host = process.env.HOST || '0.0.0.0';
      server = httpServer.listen(PORT, host, () => {
        console.log(`UrbanPulse Server running on http://${host}:${PORT}`);
        console.log(`Health endpoint available at http://${host}:${PORT}/api/health`);
      });
    })
    .catch((err) => {
      console.error('Startup failed:', err.message);
      process.exit(1);
    });
}

module.exports = { app, server, httpServer };
