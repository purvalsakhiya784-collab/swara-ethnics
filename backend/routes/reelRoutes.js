const express = require('express');
const { getPublicReels, toggleLikeReel } = require('../controllers/reelController');
const { optionalAuth } = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/', getPublicReels);
router.post('/:id/like', optionalAuth, toggleLikeReel);

module.exports = router;
