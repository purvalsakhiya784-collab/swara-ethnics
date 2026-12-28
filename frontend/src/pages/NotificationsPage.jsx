import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, Trash2, ArrowRight } from 'lucide-react';
import api, { getErrorMessage } from '../utils/api';
import { useNotifications } from '../context/NotificationContext';
import { useToast } from '../context/ToastContext';
import { formatDateTime, getCategoryMeta } from '../components/CustomerNotificationBell';

const CATEGORIES = [
  'All',
  'Orders',
  'Payments',
  'Shipping',
  'Offers',
  'Coupons',
  'Account',
  'Announcements',
  'General',
];

export default function NotificationsPage() {
  const {
    customerUnreadCount,
    markCustomerNotificationRead,
    markAllCustomerNotificationsRead,
    deleteCustomerNotification,
    deleteReadCustomerNotifications,
    fetchCustomerNotifications,
  } = useNotifications();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState('All');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);

  const loadPage = async (targetPage = page, cat = category, onlyUnread = unreadOnly) => {
    setLoading(true);
    try {
      const params = { page: targetPage, limit: 15 };
      if (cat !== 'All') params.category = cat;
      if (onlyUnread) params.unreadOnly = 'true';
      const { data } = await api.get('/notifications', { params });
      setItems(data.notifications || []);
      setTotalPages(data.totalPages || 1);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load notifications'), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPage(page, category, unreadOnly);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, category, unreadOnly]);

  const handleOpenItem = async (n) => {
    if (!n.isRead) {
      await markCustomerNotificationRead(n._id);
      setItems((prev) =>
        prev.map((item) => (item._id === n._id ? { ...item, isRead: true } : item))
      );
    }
    const dest = n.actionUrl || n.link;
    if (dest && dest !== '/notifications') {
      if (/^https?:\/\//i.test(dest)) {
        window.open(dest, '_blank', 'noopener,noreferrer');
      } else {
        navigate(dest);
      }
    }
  };

  const handleMarkAllRead = async () => {
    await markAllCustomerNotificationsRead();
    setItems((prev) => prev.map((item) => ({ ...item, isRead: true })));
    showToast('All notifications marked as read');
  };

  const handleDeleteOne = async (e, id) => {
    e.stopPropagation();
    await deleteCustomerNotification(id);
    setItems((prev) => prev.filter((item) => item._id !== id));
    showToast('Notification deleted', 'info');
  };

  const handleDeleteAllRead = async () => {
    await deleteReadCustomerNotifications();
    setItems((prev) => prev.filter((item) => !item.isRead));
    fetchCustomerNotifications({ limit: 8 });
    showToast('Read notifications cleared', 'info');
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#8B1E3F]">
            My Notifications
          </h1>
          <p className="text-sm text-stone-600 mt-0.5">
            {customerUnreadCount > 0
              ? `You have ${customerUnreadCount} unread notification(s)`
              : 'Stay updated on orders, payments, offers, and account activity'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {customerUnreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] text-white text-xs font-semibold"
            >
              <CheckCheck className="w-4 h-4" />
              Mark All Read
            </button>
          )}
          <button
            type="button"
            onClick={handleDeleteAllRead}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-stone-300 bg-white hover:border-red-300 hover:text-red-600 text-stone-700 text-xs font-semibold"
          >
            <Trash2 className="w-4 h-4" />
            Delete Read
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => {
                setCategory(c);
                setPage(1);
              }}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                category === c
                  ? 'bg-[#8B1E3F] text-white border-[#8B1E3F]'
                  : 'bg-white text-stone-700 border-stone-200 hover:border-[#8B1E3F]/50'
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-semibold text-stone-700 cursor-pointer">
          <input
            type="checkbox"
            checked={unreadOnly}
            onChange={(e) => {
              setUnreadOnly(e.target.checked);
              setPage(1);
            }}
            className="rounded accent-[#8B1E3F]"
          />
          Unread only
        </label>
      </div>

      {loading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-20 rounded-2xl bg-white border animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white rounded-3xl border border-amber-200 p-12 text-center space-y-3">
          <Bell className="w-10 h-10 text-amber-400 mx-auto" />
          <h2 className="font-display text-xl font-bold text-stone-800">
            No notifications found
          </h2>
          <p className="text-sm text-stone-500">
            When you place orders or receive special offers, notifications will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((n) => {
            const { Icon, cls } = getCategoryMeta(n.category);
            return (
              <div
                key={n._id}
                onClick={() => handleOpenItem(n)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => e.key === 'Enter' && handleOpenItem(n)}
                className={`rounded-2xl border p-4 flex items-start justify-between gap-4 cursor-pointer transition-colors ${
                  n.isRead
                    ? 'bg-white border-stone-200 hover:border-[#8B1E3F]/50'
                    : 'bg-amber-50/70 border-amber-300 hover:border-[#8B1E3F]'
                }`}
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <span className={`p-2.5 rounded-xl shrink-0 ${cls}`}>
                    <Icon className="w-5 h-5" />
                  </span>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-bold text-sm text-stone-900">{n.title}</p>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-stone-100 text-stone-600">
                        {n.category || 'General'}
                      </span>
                      {!n.isRead && (
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#8B1E3F] text-white">
                          New
                        </span>
                      )}
                    </div>
                    <p className="text-xs sm:text-sm text-stone-600">
                      {n.message || n.description}
                    </p>
                    <div className="flex flex-wrap items-center gap-3 pt-0.5 text-[11px] text-stone-400">
                      <span>{formatDateTime(n.createdAt)}</span>
                      {n.actionUrl && n.actionUrl !== '/notifications' && (
                        <span className="inline-flex items-center gap-1 font-semibold text-[#8B1E3F]">
                          {n.actionLabel || 'View Details'}
                          <ArrowRight className="w-3 h-3" />
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={(e) => handleDeleteOne(e, n._id)}
                  className="p-2 rounded-lg text-stone-400 hover:text-red-600 hover:bg-red-50 shrink-0"
                  aria-label="Delete notification"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-2 pt-2">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="px-4 py-1.5 rounded-full border text-xs font-semibold disabled:opacity-40"
          >
            Previous
          </button>
          <span className="text-xs text-stone-600">
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="px-4 py-1.5 rounded-full border text-xs font-semibold disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
