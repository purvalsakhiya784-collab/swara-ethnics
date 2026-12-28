const express = require('express');
const { protect } = require('../middleware/authMiddleware');
const {
  getCustomerNotifications,
  getCustomerUnreadCount,
  markCustomerNotificationRead,
  markAllCustomerNotificationsRead,
  deleteCustomerNotification,
  deleteReadCustomerNotifications,
} = require('../controllers/notificationController');

const router = express.Router();

router.use(protect);

router.get('/', getCustomerNotifications);
router.get('/unread-count', getCustomerUnreadCount);
router.patch('/read-all', markAllCustomerNotificationsRead);
router.patch('/:id/read', markCustomerNotificationRead);
router.delete('/read', deleteReadCustomerNotifications);
router.delete('/:id', deleteCustomerNotification);

module.exports = router;
