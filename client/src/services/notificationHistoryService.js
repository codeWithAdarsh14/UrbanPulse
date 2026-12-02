/**
 * Notification History Service
 * Fetches historical notifications (read alerts + past MongoDB events/reports)
 * for the authenticated user.
 */
import { request } from './api';

export async function fetchNotificationHistory({ limit = 30 } = {}) {
  const params = new URLSearchParams({ limit });
  const res = await request(`/api/notifications/history?${params.toString()}`);
  return {
    history: Array.isArray(res.data) ? res.data : [],
    total: typeof res.total === 'number' ? res.total : 0,
  };
}
