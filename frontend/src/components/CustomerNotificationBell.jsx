import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Bell,
  Package,
  CreditCard,
  Truck,
  Tag,
  Ticket,
  UserCheck,
  Megaphone,
  Info,
  CheckCheck,
  Trash2,
  ArrowRight,
} from 'lucide-react';
import { useNotifications } from '../context/NotificationContext';

export const getCategoryMeta = (category) => {
  switch (category) {
    case 'Orders':
      return { Icon: Package, cls: 'bg-rose-50 text-[#8B1E3F]' };
    case 'Payments':
      return { Icon: CreditCard, cls: 'bg-emerald-50 text-emerald-700' };
    case 'Shipping':
      return { Icon: Truck, cls: 'bg-sky-50 text-sky-700' };
    case 'Offers':
      return { Icon: Tag, cls: 'bg-amber-50 text-[#D97706]' };
    case 'Coupons':
      return { Icon: Ticket, cls: 'bg-purple-50 text-purple-700' };
    case 'Account':
      return { Icon: UserCheck, cls: 'bg-indigo-50 text-indigo-700' };
    case 'Announcements':
      return { Icon: Megaphone, cls: 'bg-rose-50 text-[#8B1E3F]' };
    default:
      return { Icon: Info, cls: 'bg-stone-100 text-stone-600' };
  }
};

export const formatDateTime = (val) => {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
};

export default function CustomerNotificationBell() {
  const {
    customerNotifications,
    customerUnreadCount,
    customerUnreadBadge,
    markCustomerNotificationRead,
    markAllCustomerNotificationsRead,
    deleteCustomerNotification,
    fetchCustomerNotifications,
  } = useNotifications();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const ref = useRef(null);
  const navigate = useNavigate();

  const safeNotifications = Array.isArray(customerNotifications) ? customerNotifications : [];

  useEffect(() => {
    const handleOutside = (e) => {
      if (ref.current && !ref.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
    };
  }, []);

  const loadNotifications = async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      await fetchCustomerNotifications({ limit: 8, throwOnError: true });
    } catch {
      setErrorMsg('Unable to load notifications right now.');
    } finally {
      setLoading(false);
    }
  };

  const handleToggle = () => {
    const next = !open;
    setOpen(next);
    if (next) {
      loadNotifications();
    }
  };

  const handleItemClick = async (n) => {
    if (!n.isRead) {
      await markCustomerNotificationRead(n._id);
    }
    setOpen(false);
    const dest = n.actionUrl || n.link || '/notifications';
    if (/^https?:\/\//i.test(dest)) {
      window.open(dest, '_blank', 'noopener,noreferrer');
    } else {
      navigate(dest);
    }
  };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={handleToggle}
        className="relative p-1.5 sm:p-2 rounded-full hover:bg-amber-50 text-stone-700 hover:text-[#8B1E3F] transition-colors"
        aria-label={
          customerUnreadCount > 0
            ? `Notifications (${customerUnreadCount} unread)`
            : 'Notifications'
        }
      >
        <Bell className="w-5 h-5" />
        {customerUnreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#8B1E3F] text-white text-[10px] font-bold flex items-center justify-center shadow-xs">
            {customerUnreadBadge}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Customer Notifications"
          className="fixed inset-x-3 top-16 sm:absolute sm:inset-x-auto sm:right-0 sm:top-auto sm:mt-2 sm:w-96 rounded-2xl bg-white border border-amber-200 shadow-2xl overflow-hidden z-50"
        >
          <div className="px-4 py-3 bg-[#FAF8F5] border-b border-amber-200/80 flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold text-[#8B1E3F]">
                Notifications
              </h3>
              <p className="text-[11px] text-stone-500">
                {customerUnreadCount > 0
                  ? `${customerUnreadCount} unread`
                  : 'All caught up'}
              </p>
            </div>
            {customerUnreadCount > 0 && (
              <button
                type="button"
                onClick={markAllCustomerNotificationsRead}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#8B1E3F] hover:underline"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-stone-100">
            {loading && safeNotifications.length === 0 ? (
              <div className="p-8 text-center text-xs text-stone-500">
                Loading notifications...
              </div>
            ) : errorMsg ? (
              <div className="p-6 text-center space-y-2">
                <p className="text-xs text-rose-600">{errorMsg}</p>
                <button
                  type="button"
                  onClick={loadNotifications}
                  className="px-3 py-1.5 rounded-full bg-[#8B1E3F] text-white text-[11px] font-semibold"
                >
                  Retry
                </button>
              </div>
            ) : safeNotifications.length === 0 ? (
              <div className="p-8 text-center text-xs text-stone-400">
                No notifications yet.
              </div>
            ) : (
              safeNotifications.slice(0, 8).map((n, idx) => {
                if (!n) return null;
                const { Icon, cls } = getCategoryMeta(n.category);
                return (
                  <div
                    key={n._id || idx}
                    onClick={() => handleItemClick(n)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => e.key === 'Enter' && handleItemClick(n)}
                    className={`p-3.5 flex items-start gap-3 cursor-pointer transition-colors ${
                      n.isRead ? 'bg-white hover:bg-stone-50' : 'bg-amber-50/60 hover:bg-amber-50'
                    }`}
                  >
                    <span className={`p-2 rounded-xl shrink-0 ${cls}`}>
                      <Icon className="w-4 h-4" />
                    </span>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-stone-900 truncate">
                          {n.title || 'Notification'}
                        </p>
                        {!n.isRead && (
                          <span className="w-2 h-2 rounded-full bg-[#8B1E3F] shrink-0" />
                        )}
                      </div>
                      <p className="text-[11px] text-stone-600 line-clamp-2">
                        {n.message || n.description || ''}
                      </p>
                      <div className="flex items-center justify-between pt-1 text-[10px] text-stone-400">
                        <span>
                          {n.category || 'General'} • {formatDateTime(n.createdAt)}
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteCustomerNotification(n._id);
                          }}
                          className="p-1 rounded hover:bg-red-50 text-stone-400 hover:text-red-600"
                          aria-label="Delete notification"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <Link
            to="/notifications"
            onClick={() => setOpen(false)}
            className="flex items-center justify-center gap-1.5 px-4 py-2.5 bg-[#FAF8F5] border-t border-amber-200/80 text-xs font-semibold text-[#8B1E3F] hover:bg-amber-50 transition-colors"
          >
            View All Notifications
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}
    </div>
  );
}
