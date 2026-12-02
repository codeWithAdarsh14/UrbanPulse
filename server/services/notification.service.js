/**
 * Notification Service
 * Handles MongoDB persistence, duplicate prevention, user fan-out, and
 * user-scoped real-time delivery for UrbanPulse notifications.
 */
const mongoose = require('mongoose');
const Notification = require('../models/Notification');
const User = require('../models/User');
const { emitToUser } = require('./realtime.service');

/**
 * Inserts notifications cleanly while ignoring any duplicate-key collisions
 * (enforced by the unique index on { recipient, type, relatedId }).
 * Returns only the newly persisted documents so real-time events are never duplicated.
 *
 * @param {Array<Object>} docs
 * @returns {Promise<Array<Object>>}
 */
async function persistNotificationsSafely(docs) {
  if (!Array.isArray(docs) || docs.length === 0) return [];

  try {
    const inserted = await Notification.insertMany(docs, { ordered: false });
    return inserted;
  } catch (err) {
    // Handle partial success on duplicate key (code 11000) without failing the whole batch
    if (err && (err.code === 11000 || Array.isArray(err.insertedDocs))) {
      return Array.isArray(err.insertedDocs) ? err.insertedDocs : [];
    }
    throw err;
  }
}

/**
 * Resolves display name for the actor strictly from MongoDB User record.
 * @param {string|null} creatorId
 * @returns {Promise<string>}
 */
async function resolveCreatorName(creatorId) {
  if (!creatorId || !mongoose.Types.ObjectId.isValid(creatorId)) {
    return 'A citizen';
  }
  const creator = await User.findById(creatorId).select('name').lean();
  return creator?.name?.trim() || 'A citizen';
}

/**
 * Creates and delivers notifications when a new Event is saved in MongoDB:
 * 1. Sends an EVENT_CREATED confirmation strictly to the authenticated creator.
 * 2. Sends a NEW_EVENT notification to every other registered user in MongoDB.
 *
 * @param {Object} savedEvent - Persisted Mongoose Event document
 * @param {Object|null} authUser - Decoded JWT user (`req.user`)
 */
async function notifyOnEventCreated(savedEvent, authUser) {
  if (!savedEvent || !savedEvent._id) return { createdCount: 0 };

  const creatorId =
    authUser && (authUser.id || authUser._id) && mongoose.Types.ObjectId.isValid(authUser.id || authUser._id)
      ? String(authUser.id || authUser._id)
      : savedEvent.createdBy
      ? String(savedEvent.createdBy)
      : null;

  try {
    const [creatorName, allUsers] = await Promise.all([
      resolveCreatorName(creatorId),
      User.find({}, '_id').lean(),
    ]);

    const docsToInsert = [];
    const seenRecipients = new Set();

    if (creatorId) {
      const creatorObjId = new mongoose.Types.ObjectId(creatorId);
      seenRecipients.add(creatorId);
      docsToInsert.push({
        recipient: creatorObjId,
        actor: creatorObjId,
        title: 'Event Created Successfully!',
        message: `Your event "${savedEvent.title}" has been successfully created and published.`,
        type: 'EVENT_CREATED',
        entityType: 'event',
        relatedId: savedEvent._id,
        relatedEventId: savedEvent._id,
        actionLabel: 'View Event',
        read: false,
      });
    }

    for (const userDoc of allUsers) {
      const recipientId = String(userDoc._id);
      if (seenRecipients.has(recipientId)) continue;
      seenRecipients.add(recipientId);

      docsToInsert.push({
        recipient: userDoc._id,
        actor: creatorId ? new mongoose.Types.ObjectId(creatorId) : null,
        title: 'New Event Added!',
        message: `A new event "${savedEvent.title}" has been added by ${creatorName}.`,
        type: 'NEW_EVENT',
        entityType: 'event',
        relatedId: savedEvent._id,
        relatedEventId: savedEvent._id,
        actionLabel: 'View Event',
        read: false,
      });
    }

    const persisted = await persistNotificationsSafely(docsToInsert);

    for (const notif of persisted) {
      emitToUser(notif.recipient, 'notification:new', notif.toJSON ? notif.toJSON() : notif);
    }

    return { createdCount: persisted.length };
  } catch (err) {
    console.error('Failed to dispatch event notifications:', err);
    return { createdCount: 0, error: err.message };
  }
}

/**
 * Creates and delivers notifications when a new Issue Report is saved in MongoDB:
 * 1. Sends an ISSUE_REPORTED confirmation strictly to the authenticated creator.
 * 2. Sends a NEW_ISSUE notification to every other registered user in MongoDB.
 *
 * @param {Object} savedReport - Persisted Mongoose Report document
 * @param {Object|null} authUser - Decoded JWT user (`req.user`)
 */
async function notifyOnReportCreated(savedReport, authUser) {
  if (!savedReport || !savedReport._id) return { createdCount: 0 };

  const creatorId =
    authUser && (authUser.id || authUser._id) && mongoose.Types.ObjectId.isValid(authUser.id || authUser._id)
      ? String(authUser.id || authUser._id)
      : savedReport.createdBy
      ? String(savedReport.createdBy)
      : null;

  try {
    const [creatorName, allUsers] = await Promise.all([
      resolveCreatorName(creatorId),
      User.find({}, '_id').lean(),
    ]);

    const docsToInsert = [];
    const seenRecipients = new Set();

    if (creatorId) {
      const creatorObjId = new mongoose.Types.ObjectId(creatorId);
      seenRecipients.add(creatorId);
      docsToInsert.push({
        recipient: creatorObjId,
        actor: creatorObjId,
        title: 'Issue Reported Successfully!',
        message: `Your issue "${savedReport.title}" has been successfully submitted.`,
        type: 'ISSUE_REPORTED',
        entityType: 'issue',
        relatedId: savedReport._id,
        relatedReportId: savedReport._id,
        actionLabel: 'View Issue',
        read: false,
      });
    }

    for (const userDoc of allUsers) {
      const recipientId = String(userDoc._id);
      if (seenRecipients.has(recipientId)) continue;
      seenRecipients.add(recipientId);

      docsToInsert.push({
        recipient: userDoc._id,
        actor: creatorId ? new mongoose.Types.ObjectId(creatorId) : null,
        title: 'New Issue Reported!',
        message: `A new issue "${savedReport.title}" has been reported by ${creatorName}.`,
        type: 'NEW_ISSUE',
        entityType: 'issue',
        relatedId: savedReport._id,
        relatedReportId: savedReport._id,
        actionLabel: 'View Issue',
        read: false,
      });
    }

    const persisted = await persistNotificationsSafely(docsToInsert);

    for (const notif of persisted) {
      emitToUser(notif.recipient, 'notification:new', notif.toJSON ? notif.toJSON() : notif);
    }

    return { createdCount: persisted.length };
  } catch (err) {
    console.error('Failed to dispatch report notifications:', err);
    return { createdCount: 0, error: err.message };
  }
}

/**
 * Retrieves paginated notifications strictly for the authenticated recipient, newest first.
 */
async function getUserNotifications(userId, { page = 1, limit = 50 } = {}) {
  const safePage = Math.max(1, parseInt(page, 10) || 1);
  const safeLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 50));
  const skip = (safePage - 1) * safeLimit;
  const recipientId = new mongoose.Types.ObjectId(userId);

  const [notifications, total, unreadCount] = await Promise.all([
    Notification.find({ recipient: recipientId })
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(safeLimit),
    Notification.countDocuments({ recipient: recipientId }),
    Notification.countDocuments({ recipient: recipientId, read: false }),
  ]);

  return {
    notifications,
    unreadCount,
    pagination: {
      total,
      page: safePage,
      limit: safeLimit,
      pages: Math.ceil(total / safeLimit),
    },
  };
}

/**
 * Returns unread notification count strictly for the authenticated user.
 */
async function getUnreadCount(userId) {
  const recipientId = new mongoose.Types.ObjectId(userId);
  return Notification.countDocuments({ recipient: recipientId, read: false });
}

/**
 * Marks a single notification as read strictly if it belongs to `userId`.
 */
async function markNotificationAsRead(userId, notificationId) {
  if (!mongoose.Types.ObjectId.isValid(notificationId)) {
    const err = new Error(`"${notificationId}" is not a valid notification ID`);
    err.status = 400;
    throw err;
  }

  const recipientId = new mongoose.Types.ObjectId(userId);
  const notifObjId = new mongoose.Types.ObjectId(notificationId);

  const updated = await Notification.findOneAndUpdate(
    { _id: notifObjId, recipient: recipientId },
    { $set: { read: true, readAt: new Date() } },
    { returnDocument: 'after' }
  );

  if (!updated) {
    const err = new Error('Notification not found');
    err.status = 404;
    throw err;
  }

  const unreadCount = await getUnreadCount(userId);
  emitToUser(userId, 'notification:read', {
    notificationId: String(updated._id),
    unreadCount,
  });

  return { notification: updated, unreadCount };
}

/**
 * Marks all unread notifications belonging to `userId` as read.
 */
async function markAllNotificationsAsRead(userId) {
  const recipientId = new mongoose.Types.ObjectId(userId);

  const result = await Notification.updateMany(
    { recipient: recipientId, read: false },
    { $set: { read: true, readAt: new Date() } }
  );

  emitToUser(userId, 'notification:read-all', { unreadCount: 0 });

  return {
    modifiedCount: result.modifiedCount ?? result.nModified ?? 0,
    unreadCount: 0,
  };
}

module.exports = {
  notifyOnEventCreated,
  notifyOnReportCreated,
  getUserNotifications,
  getUnreadCount,
  markNotificationAsRead,
  markAllNotificationsAsRead,
};
