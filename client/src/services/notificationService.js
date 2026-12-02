/**
 * Frontend Notification Service
 * Communicates with authenticated /api/notifications endpoints via `request()`.
 */
import { request } from './api';

/**
 * Fetch authenticated user's persisted notifications (newest first)
 */
export async function fetchNotifications({ page = 1, limit = 50 } = {}) {
  const params = new URLSearchParams({ page, limit });
  const res = await request(`/api/notifications?${params.toString()}`);
  return {
    notifications: Array.isArray(res.data) ? res.data : [],
    unreadCount: typeof res.unreadCount === 'number' ? res.unreadCount : 0,
    pagination: res.pagination || {},
  };
}

/**
 * Fetch unread notification count for authenticated user
 */
export async function fetchUnreadCount() {
  const res = await request('/api/notifications/unread-count');
  return typeof res.unreadCount === 'number' ? res.unreadCount : 0;
}

/**
 * Mark a specific notification as read in MongoDB
 */
export async function markNotificationRead(notificationId) {
  const res = await request(`/api/notifications/${notificationId}/read`, {
    method: 'PATCH',
  });
  return {
    notification: res.data,
    unreadCount: typeof res.unreadCount === 'number' ? res.unreadCount : null,
  };
}

/**
 * Mark all unread notifications for the authenticated user as read
 */
export async function markAllNotificationsRead() {
  const res = await request('/api/notifications/read-all', {
    method: 'PATCH',
  });
  return {
    modifiedCount: res.modifiedCount || 0,
    unreadCount: typeof res.unreadCount === 'number' ? res.unreadCount : 0,
  };
}
