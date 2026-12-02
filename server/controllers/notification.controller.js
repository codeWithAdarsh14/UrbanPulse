/**
 * Notification Controller
 * Exposes authenticated user-scoped notification endpoints.
 * User identity is always resolved from verified JWT (`req.user.id`).
 */
const mongoose = require('mongoose');
const notificationService = require('../services/notification.service');

function extractAuthenticatedUserId(req) {
  const userId = req.user?.id || req.user?._id;
  if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
    return null;
  }
  return String(userId);
}

// GET /api/notifications
exports.getNotifications = async (req, res) => {
  const userId = extractAuthenticatedUserId(req);
  if (!userId) {
    return res.status(401).json({
      status: 'error',
      message: 'Access denied. Authentication token required.',
    });
  }

  try {
    const result = await notificationService.getUserNotifications(userId, {
      page: req.query.page,
      limit: req.query.limit,
    });

    return res.status(200).json({
      status: 'success',
      data: result.notifications,
      unreadCount: result.unreadCount,
      pagination: result.pagination,
    });
  } catch (err) {
    console.error('Error fetching notifications:', err);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to retrieve notifications',
    });
  }
};

// GET /api/notifications/unread-count
exports.getUnreadCount = async (req, res) => {
  const userId = extractAuthenticatedUserId(req);
  if (!userId) {
    return res.status(401).json({
      status: 'error',
      message: 'Access denied. Authentication token required.',
    });
  }

  try {
    const unreadCount = await notificationService.getUnreadCount(userId);
    return res.status(200).json({
      status: 'success',
      unreadCount,
    });
  } catch (err) {
    console.error('Error fetching unread count:', err);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to retrieve unread notification count',
    });
  }
};

// PATCH /api/notifications/:id/read
exports.markAsRead = async (req, res) => {
  const userId = extractAuthenticatedUserId(req);
  if (!userId) {
    return res.status(401).json({
      status: 'error',
      message: 'Access denied. Authentication token required.',
    });
  }

  try {
    const result = await notificationService.markNotificationAsRead(userId, req.params.id);
    return res.status(200).json({
      status: 'success',
      data: result.notification,
      unreadCount: result.unreadCount,
    });
  } catch (err) {
    if (err.status === 400 || err.status === 404) {
      return res.status(err.status).json({
        status: 'error',
        message: err.message,
      });
    }
    console.error('Error marking notification as read:', err);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to update notification',
    });
  }
};

// PATCH /api/notifications/read-all
exports.markAllAsRead = async (req, res) => {
  const userId = extractAuthenticatedUserId(req);
  if (!userId) {
    return res.status(401).json({
      status: 'error',
      message: 'Access denied. Authentication token required.',
    });
  }

  try {
    const result = await notificationService.markAllNotificationsAsRead(userId);
    return res.status(200).json({
      status: 'success',
      modifiedCount: result.modifiedCount,
      unreadCount: result.unreadCount,
    });
  } catch (err) {
    console.error('Error marking all notifications as read:', err);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to mark notifications as read',
    });
  }
};
