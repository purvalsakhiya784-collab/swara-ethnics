const express = require('express');
const { trackEvent } = require('../controllers/analyticsController');
const { optionalAuth } = require('../middleware/authMiddleware');

const router = express.Router();

router.post('/track', optionalAuth, trackEvent);

module.exports = router;
