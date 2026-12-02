/**
 * Notification Routes
 * All endpoints require valid Bearer JWT authentication via `protect`.
 */
const express = require('express');
const router = express.Router();
const notificationController = require('../controllers/notification.controller');
const { protect } = require('../middleware/auth.middleware');

router.use(protect);

// GET /api/notifications -> authenticated user's notifications (newest first)
router.get('/', notificationController.getNotifications);

// GET /api/notifications/unread-count -> unread count for authenticated user
router.get('/unread-count', notificationController.getUnreadCount);

// PATCH /api/notifications/read-all -> mark all user notifications as read
router.patch('/read-all', notificationController.markAllAsRead);
router.put('/read-all', notificationController.markAllAsRead);

// PATCH /api/notifications/:id/read -> mark specific notification as read
router.patch('/:id/read', notificationController.markAsRead);
router.put('/:id/read', notificationController.markAsRead);

module.exports = router;
