const mongoose = require('mongoose');
const Notification = require('../models/Notification');
const NotificationCampaign = require('../models/NotificationCampaign');
const User = require('../models/User');
const Order = require('../models/Order');
const {
  sanitizeText,
  isValidActionUrl,
  createCustomerNotification,
} = require('../utils/customerNotifications');
const { NOTIFICATION_CATEGORIES } = require('../models/Notification');
const { AUDIENCE_TYPES } = require('../models/NotificationCampaign');

const getCustomerNotifications = async (req, res, next) => {
  try {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const category = String(req.query.category || '').trim();
    const unreadOnly = req.query.unreadOnly === 'true';

    const filter = {
      recipientRole: 'customer',
      customerId: req.user._id,
    };
    if (category && category !== 'All' && NOTIFICATION_CATEGORIES.includes(category)) {
      filter.category = category;
    }
    if (unreadOnly) {
      filter.isRead = false;
    }

    const [notifications, total, unreadCount] = await Promise.all([
      Notification.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Notification.countDocuments(filter),
      Notification.countDocuments({
        recipientRole: 'customer',
        customerId: req.user._id,
        isRead: false,
      }),
    ]);

    res.json({
      notifications,
      total,
      page,
      totalPages: Math.max(1, Math.ceil(total / limit)),
      unreadCount,
    });
  } catch (err) {
    next(err);
  }
};

const getCustomerUnreadCount = async (req, res, next) => {
  try {
    const unreadCount = await Notification.countDocuments({
      recipientRole: 'customer',
      customerId: req.user._id,
      isRead: false,
    });
    res.json({ unreadCount });
  } catch (err) {
    next(err);
  }
};

const markCustomerNotificationRead = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      res.status(400);
      return next(new Error('Invalid notification ID'));
    }

    const updated = await Notification.findOneAndUpdate(
      {
        _id: req.params.id,
        recipientRole: 'customer',
        customerId: req.user._id,
      },
      { $set: { isRead: true, readAt: new Date() } },
      { new: true }
    ).lean();

    if (!updated) {
      res.status(404);
      return next(new Error('Notification not found'));
    }

    const unreadCount = await Notification.countDocuments({
      recipientRole: 'customer',
      customerId: req.user._id,
      isRead: false,
    });

    res.json({ notification: updated, unreadCount });
  } catch (err) {
    next(err);
  }
};

const markAllCustomerNotificationsRead = async (req, res, next) => {
  try {
    await Notification.updateMany(
      {
        recipientRole: 'customer',
        customerId: req.user._id,
        isRead: false,
      },
      { $set: { isRead: true, readAt: new Date() } }
    );
    res.json({ ok: true, unreadCount: 0 });
  } catch (err) {
    next(err);
  }
};

const deleteCustomerNotification = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      res.status(400);
      return next(new Error('Invalid notification ID'));
    }

    const deleted = await Notification.findOneAndDelete({
      _id: req.params.id,
      recipientRole: 'customer',
      customerId: req.user._id,
    }).lean();

    if (!deleted) {
      res.status(404);
      return next(new Error('Notification not found'));
    }

    const unreadCount = await Notification.countDocuments({
      recipientRole: 'customer',
      customerId: req.user._id,
      isRead: false,
    });

    res.json({ ok: true, unreadCount });
  } catch (err) {
    next(err);
  }
};

const deleteReadCustomerNotifications = async (req, res, next) => {
  try {
    const result = await Notification.deleteMany({
      recipientRole: 'customer',
      customerId: req.user._id,
      isRead: true,
    });
    res.json({ ok: true, deletedCount: result.deletedCount || 0 });
  } catch (err) {
    next(err);
  }
};

const sendAdminCustomerNotification = async (req, res, next) => {
  try {
    const {
      title,
      message,
      category = 'General',
      audienceType = 'All Active Customers',
      customerIds = [],
      customerId = '',
      actionUrl = '',
      actionLabel = '',
    } = req.body || {};

    const cleanTitle = sanitizeText(title, 140);
    const cleanMessage = sanitizeText(message, 1000);
    if (!cleanTitle || !cleanMessage) {
      res.status(400);
      return next(new Error('Notification title and message are required'));
    }
    if (!NOTIFICATION_CATEGORIES.includes(category)) {
      res.status(400);
      return next(new Error('Invalid notification category'));
    }
    if (!AUDIENCE_TYPES.includes(audienceType)) {
      res.status(400);
      return next(new Error('Invalid target audience type'));
    }
    if (!isValidActionUrl(actionUrl)) {
      res.status(400);
      return next(new Error('Action URL must start with "/" or "http(s)://"'));
    }

    const baseCustomerFilter = {
      role: 'customer',
      isActive: { $ne: false },
      termsAccessStatus: { $ne: 'blocked' },
    };

    let targets = [];
    if (audienceType === 'Individual Customer') {
      const targetId = customerId || (Array.isArray(customerIds) ? customerIds[0] : '');
      if (!targetId || !mongoose.Types.ObjectId.isValid(targetId)) {
        res.status(400);
        return next(new Error('Please select a valid customer'));
      }
      targets = await User.find({ ...baseCustomerFilter, _id: targetId })
        .select('_id')
        .lean();
    } else if (audienceType === 'Selected Customers') {
      const validIds = (Array.isArray(customerIds) ? customerIds : []).filter((id) =>
        mongoose.Types.ObjectId.isValid(id)
      );
      if (validIds.length === 0) {
        res.status(400);
        return next(new Error('Please select at least one customer'));
      }
      targets = await User.find({ ...baseCustomerFilter, _id: { $in: validIds } })
        .select('_id')
        .lean();
    } else if (audienceType === 'Customers With Orders') {
      const orderedUserIds = await Order.distinct('user', { user: { $ne: null } });
      targets = await User.find({ ...baseCustomerFilter, _id: { $in: orderedUserIds } })
        .select('_id')
        .lean();
    } else if (audienceType === 'Customers Without Orders') {
      const orderedUserIds = await Order.distinct('user', { user: { $ne: null } });
      targets = await User.find({ ...baseCustomerFilter, _id: { $nin: orderedUserIds } })
        .select('_id')
        .lean();
    } else {
      targets = await User.find(baseCustomerFilter).select('_id').lean();
    }

    if (targets.length === 0) {
      res.status(400);
      return next(new Error('No eligible active customers match the selected audience'));
    }

    const campaign = await NotificationCampaign.create({
      title: cleanTitle,
      message: cleanMessage,
      category,
      audienceType,
      targetCustomerIds: targets.map((t) => t._id),
      actionUrl: String(actionUrl || '').trim(),
      actionLabel: sanitizeText(actionLabel || '', 60),
      totalRecipients: targets.length,
      createdBy: req.user._id,
    });

    let sentCount = 0;
    for (const target of targets) {
      const created = await createCustomerNotification({
        customerId: target._id,
        title: cleanTitle,
        message: cleanMessage,
        category,
        notificationType: 'manual',
        actionUrl: String(actionUrl || '').trim(),
        actionLabel: sanitizeText(actionLabel || '', 60),
        campaignId: campaign._id,
      });
      if (created) sentCount += 1;
    }

    res.status(201).json({
      campaign,
      sentCount,
      totalRecipients: targets.length,
    });
  } catch (err) {
    next(err);
  }
};

const getAdminNotificationAnalytics = async (req, res, next) => {
  try {
    const [
      totalCustomerNotifications,
      readNotifications,
      unreadNotifications,
      categoryBreakdown,
      campaigns,
    ] = await Promise.all([
      Notification.countDocuments({ recipientRole: 'customer' }),
      Notification.countDocuments({ recipientRole: 'customer', isRead: true }),
      Notification.countDocuments({ recipientRole: 'customer', isRead: false }),
      Notification.aggregate([
        { $match: { recipientRole: 'customer' } },
        {
          $group: {
            _id: '$category',
            total: { $sum: 1 },
            read: { $sum: { $cond: ['$isRead', 1, 0] } },
            unread: { $sum: { $cond: ['$isRead', 0, 1] } },
          },
        },
        { $sort: { total: -1 } },
      ]),
      NotificationCampaign.find().sort({ createdAt: -1 }).limit(30).lean(),
    ]);

    const campaignIds = campaigns.map((c) => c._id);
    const campaignStatsRaw =
      campaignIds.length > 0
        ? await Notification.aggregate([
            { $match: { campaignId: { $in: campaignIds } } },
            {
              $group: {
                _id: '$campaignId',
                totalRecipients: { $sum: 1 },
                readCount: { $sum: { $cond: ['$isRead', 1, 0] } },
                unreadCount: { $sum: { $cond: ['$isRead', 0, 1] } },
              },
            },
          ])
        : [];

    const statsMap = new Map(campaignStatsRaw.map((s) => [String(s._id), s]));
    const history = campaigns.map((c) => {
      const st = statsMap.get(String(c._id)) || {
        totalRecipients: c.totalRecipients || 0,
        readCount: 0,
        unreadCount: c.totalRecipients || 0,
      };
      return {
        ...c,
        totalRecipients: st.totalRecipients,
        readCount: st.readCount,
        unreadCount: st.unreadCount,
      };
    });

    res.json({
      analytics: {
        totalSent: totalCustomerNotifications,
        totalCampaigns: campaigns.length,
        readNotifications,
        unreadNotifications,
        categoryBreakdown,
      },
      history,
    });
  } catch (err) {
    next(err);
  }
};

const getAdminNotificationCampaignDetail = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      res.status(400);
      return next(new Error('Invalid notification/campaign ID'));
    }
    const campaign = await NotificationCampaign.findById(req.params.id).lean();
    if (!campaign) {
      res.status(404);
      return next(new Error('Notification campaign not found'));
    }
    const recipients = await Notification.find({ campaignId: campaign._id })
      .populate('customerId', 'name email phone')
      .sort({ isRead: -1, createdAt: -1 })
      .limit(100)
      .lean();
    res.json({ campaign, recipients });
  } catch (err) {
    next(err);
  }
};

const deleteAdminNotificationCampaign = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      res.status(400);
      return next(new Error('Invalid notification/campaign ID'));
    }
    await NotificationCampaign.findByIdAndDelete(req.params.id);
    await Notification.deleteMany({ campaignId: req.params.id });
    res.json({ ok: true, message: 'Notification campaign deleted' });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  getCustomerNotifications,
  getCustomerUnreadCount,
  markCustomerNotificationRead,
  markAllCustomerNotificationsRead,
  deleteCustomerNotification,
  deleteReadCustomerNotifications,
  sendAdminCustomerNotification,
  getAdminNotificationAnalytics,
  getAdminNotificationCampaignDetail,
  deleteAdminNotificationCampaign,
};
