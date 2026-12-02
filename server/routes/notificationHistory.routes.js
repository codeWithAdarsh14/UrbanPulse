/**
 * Notification History Routes
 * Requires valid JWT authentication via `protect`.
 */
const express = require('express');
const router = express.Router();
const notificationHistoryController = require('../controllers/notificationHistory.controller');
const { protect } = require('../middleware/auth.middleware');

router.use(protect);

// GET /api/notifications/history
router.get('/', notificationHistoryController.getHistory);

module.exports = router;
