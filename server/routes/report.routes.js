/**
 * Report routes
 * Mounts all civic report endpoints under /api/reports (configured in server.js).
 */
const express = require('express');
const router = express.Router();
const reportController = require('../controllers/report.controller');
const { protect } = require('../middleware/auth.middleware');

// Authenticated endpoints: creating reports and casting confirmation/dispute votes
router.post('/', protect, reportController.createReport);
router.post('/:id/confirm', protect, reportController.confirmReport);
router.post('/:id/dispute', protect, reportController.disputeReport);

// Public read endpoints; declare /nearby before /:id so "nearby" is not captured as an :id param
router.get('/', reportController.getReports);
router.get('/nearby', reportController.getNearbyReports);
router.get('/:id', reportController.getReportById);

module.exports = router;