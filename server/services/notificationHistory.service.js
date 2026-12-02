/**
 * Notification History Service
 * Combines the authenticated user's persisted read/past notifications with
 * historical MongoDB Events and Reports so the notification center is never empty.
 */
const mongoose = require('mongoose');
const Notification = require('../models/Notification');
const Event = require('../models/Event');
const Report = require('../models/Report');

/**
 * Fetches notification history strictly scoped to `userId`:
 * 1. All persisted notifications belonging to `userId` that are already read (or older alerts)
 * 2. Historical Event & Report records from MongoDB not already represented in `userId`'s notifications
 *
 * @param {string} userId
 * @param {{ limit?: number }} [options]
 * @returns {Promise<{ history: Array<Object>, total: number }>}
 */
async function getNotificationHistory(userId, { limit = 30 } = {}) {
  const safeLimit = Math.min(60, Math.max(5, parseInt(limit, 10) || 30));
  const recipientId = new mongoose.Types.ObjectId(userId);

  const [userNotifications, pastEvents, pastReports] = await Promise.all([
    Notification.find({ recipient: recipientId })
      .sort({ createdAt: -1, _id: -1 })
      .limit(safeLimit)
      .lean(),
    Event.find()
      .populate('createdBy', 'name')
      .sort({ createdAt: -1, _id: -1 })
      .limit(safeLimit)
      .lean(),
    Report.find()
      .populate('createdBy', 'name')
      .sort({ createdAt: -1, _id: -1 })
      .limit(safeLimit)
      .lean(),
  ]);

  // Track related IDs already present in the user's persisted notifications to avoid duplicates
  const existingRelatedKeys = new Set(
    userNotifications.map((n) => `${n.entityType}:${String(n.relatedId)}`)
  );

  // 1. User's own persisted read notifications
  const persistedHistory = userNotifications
    .filter((n) => Boolean(n.read))
    .map((n) => ({
      ...n,
      id: String(n._id),
      isHistoricalRecord: false,
    }));

  // 2. Historical Events from MongoDB
  const eventHistory = pastEvents
    .filter((ev) => !existingRelatedKeys.has(`event:${String(ev._id)}`))
    .map((ev) => {
      const creatorName = ev.createdBy?.name?.trim();
      const actorPhrase = creatorName ? ` by ${creatorName}` : '';
      return {
        _id: `hist-ev-${ev._id}`,
        id: `hist-ev-${ev._id}`,
        recipient: recipientId,
        title: 'Past Community Event',
        message: `"${ev.title}" at ${ev.venue || 'Civic Grounds'}${actorPhrase}.`,
        type: 'NEW_EVENT',
        entityType: 'event',
        relatedId: ev._id,
        relatedEventId: ev._id,
        relatedReportId: null,
        actionLabel: 'View Event',
        read: true,
        readAt: ev.createdAt,
        createdAt: ev.createdAt || ev.startDate,
        isHistoricalRecord: true,
      };
    });

  // 3. Historical Civic Issue Reports from MongoDB
  const reportHistory = pastReports
    .filter((rep) => !existingRelatedKeys.has(`issue:${String(rep._id)}`))
    .map((rep) => {
      const creatorName = rep.createdBy?.name?.trim();
      const actorPhrase = creatorName ? ` by ${creatorName}` : '';
      const statusLabel = (rep.status || 'active').toUpperCase();
      return {
        _id: `hist-rep-${rep._id}`,
        id: `hist-rep-${rep._id}`,
        recipient: recipientId,
        title: `Past Issue (${statusLabel})`,
        message: `"${rep.title}" (${rep.category || 'Civic'})${actorPhrase}.`,
        type: 'NEW_ISSUE',
        entityType: 'issue',
        relatedId: rep._id,
        relatedEventId: null,
        relatedReportId: rep._id,
        actionLabel: 'View Issue',
        read: true,
        readAt: rep.createdAt,
        createdAt: rep.createdAt,
        isHistoricalRecord: true,
      };
    });

  const combined = [...persistedHistory, ...eventHistory, ...reportHistory].sort((a, b) => {
    const tA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
    const tB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
    return tB - tA;
  });

  const sliced = combined.slice(0, safeLimit);

  return {
    history: sliced,
    total: combined.length,
  };
}

module.exports = {
  getNotificationHistory,
};
