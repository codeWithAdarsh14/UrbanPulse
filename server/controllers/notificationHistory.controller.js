/**
 * Notification History Controller
 * Serves authenticated notification history combining read alerts and historical civic activity.
 */
const mongoose = require('mongoose');
const notificationHistoryService = require('../services/notificationHistory.service');

exports.getHistory = async (req, res) => {
  const userId = req.user?.id || req.user?._id;
  if (!userId || !mongoose.Types.ObjectId.isValid(userId)) {
    return res.status(401).json({
      status: 'error',
      message: 'Access denied. Authentication token required.',
    });
  }

  try {
    const result = await notificationHistoryService.getNotificationHistory(String(userId), {
      limit: req.query.limit,
    });

    return res.status(200).json({
      status: 'success',
      data: result.history,
      total: result.total,
    });
  } catch (err) {
    console.error('Error fetching notification history:', err);
    return res.status(500).json({
      status: 'error',
      message: 'Failed to retrieve notification history',
    });
  }
};
