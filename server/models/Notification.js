/**
 * Notification Model
 * Stores persisted per-user notifications in MongoDB so alerts survive refreshes and logins.
 */
const mongoose = require('mongoose');

const NOTIFICATION_TYPES = [
  'NEW_EVENT',
  'NEW_ISSUE',
  'EVENT_CREATED',
  'ISSUE_REPORTED',
];

const notificationSchema = new mongoose.Schema(
  {
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Recipient user ID is required'],
      index: true,
    },
    actor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    title: {
      type: String,
      required: [true, 'Notification title is required'],
      trim: true,
      maxlength: 200,
    },
    message: {
      type: String,
      required: [true, 'Notification message is required'],
      trim: true,
      maxlength: 1000,
    },
    type: {
      type: String,
      enum: {
        values: NOTIFICATION_TYPES,
        message: 'Invalid notification type',
      },
      required: [true, 'Notification type is required'],
    },
    entityType: {
      type: String,
      enum: ['event', 'issue'],
      required: [true, 'Entity type is required'],
    },
    relatedId: {
      type: mongoose.Schema.Types.ObjectId,
      required: [true, 'Related event or issue ID is required'],
    },
    relatedEventId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Event',
      default: null,
    },
    relatedReportId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Report',
      default: null,
    },
    actionLabel: {
      type: String,
      default: 'View Details',
      trim: true,
    },
    read: {
      type: Boolean,
      default: false,
      index: true,
    },
    readAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Compound index for fast chronological per-user retrieval
notificationSchema.index({ recipient: 1, createdAt: -1 });
// Compound index for fast unread counts
notificationSchema.index({ recipient: 1, read: 1 });
// Unique index prevents duplicate notifications for the same submission/recipient/type
notificationSchema.index({ recipient: 1, type: 1, relatedId: 1 }, { unique: true });

notificationSchema.methods.toJSON = function () {
  const obj = this.toObject();
  obj.id = obj._id;
  delete obj.__v;
  return obj;
};

const Notification =
  mongoose.models.Notification ||
  mongoose.model('Notification', notificationSchema, 'notifications');

module.exports = Notification;
module.exports.NOTIFICATION_TYPES = NOTIFICATION_TYPES;
