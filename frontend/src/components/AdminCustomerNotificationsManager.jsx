import { useEffect, useMemo, useState } from 'react';
import { Send, Users, CheckCheck, Bell, Trash2, Search } from 'lucide-react';
import api, { getErrorMessage } from '../utils/api';
import { useToast } from '../context/ToastContext';
import { formatDateDDMMYYYY } from '../utils/formatters';

const CATEGORIES = [
  'Orders',
  'Payments',
  'Shipping',
  'Offers',
  'Coupons',
  'Account',
  'Announcements',
  'General',
];

const AUDIENCE_TYPES = [
  'All Active Customers',
  'Selected Customers',
  'Customers With Orders',
  'Customers Without Orders',
  'Individual Customer',
];

export default function AdminCustomerNotificationsManager() {
  const { showToast } = useToast();
  const [analytics, setAnalytics] = useState(null);
  const [history, setHistory] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [customerSearch, setCustomerSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  const [form, setForm] = useState({
    title: '',
    message: '',
    category: 'Announcements',
    audienceType: 'All Active Customers',
    customerIds: [],
    actionUrl: '',
    actionLabel: '',
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const [analyticsRes, custRes] = await Promise.all([
        api.get('/admin/notifications/analytics'),
        api.get('/admin/customers', { params: { status: 'active' } }).catch(() => null),
      ]);
      setAnalytics(analyticsRes.data?.analytics || null);
      setHistory(analyticsRes.data?.history || []);
      setCustomers(custRes?.data?.customers || []);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load notification analytics'), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    return customers.filter((c) => {
      if (c.isActive === false || c.termsAccessStatus === 'blocked') return false;
      if (!q) return true;
      return (
        (c.name || '').toLowerCase().includes(q) ||
        (c.email || '').toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q)
      );
    });
  }, [customers, customerSearch]);

  const toggleCustomerSelection = (id) => {
    if (form.audienceType === 'Individual Customer') {
      setForm((prev) => ({ ...prev, customerIds: [id] }));
      return;
    }
    setForm((prev) => {
      const exists = prev.customerIds.includes(id);
      return {
        ...prev,
        customerIds: exists
          ? prev.customerIds.filter((x) => x !== id)
          : [...prev.customerIds, id],
      };
    });
  };

  const handleSend = async (e) => {
    e.preventDefault();
    if (sending) return;
    if (!form.title.trim() || !form.message.trim()) {
      showToast('Title and message are required', 'error');
      return;
    }
    setSending(true);
    try {
      const payload = {
        ...form,
        customerId: form.audienceType === 'Individual Customer' ? form.customerIds[0] || '' : '',
      };
      const { data } = await api.post('/admin/notifications/send', payload);
      showToast(`Notification sent to ${data.sentCount} customer(s)!`);
      setForm({
        title: '',
        message: '',
        category: 'Announcements',
        audienceType: 'All Active Customers',
        customerIds: [],
        actionUrl: '',
        actionLabel: '',
      });
      loadData();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to send notification'), 'error');
    } finally {
      setSending(false);
    }
  };

  const handleDeleteCampaign = async (id) => {
    if (!window.confirm('Delete this notification campaign and its recipient entries?')) return;
    try {
      await api.delete(`/admin/notifications/${id}`);
      showToast('Campaign deleted', 'info');
      loadData();
    } catch (err) {
      showToast(getErrorMessage(err, 'Delete failed'), 'error');
    }
  };

  return (
    <div className="space-y-6">
      {analytics && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-2xl border p-4">
            <p className="text-xs text-stone-500">Total Notifications Sent</p>
            <p className="font-display text-2xl font-bold text-[#8B1E3F] mt-1">
              {analytics.totalSent || 0}
            </p>
          </div>
          <div className="bg-white rounded-2xl border p-4">
            <p className="text-xs text-stone-500">Manual Campaigns</p>
            <p className="font-display text-2xl font-bold text-stone-900 mt-1">
              {analytics.totalCampaigns || 0}
            </p>
          </div>
          <div className="bg-white rounded-2xl border p-4">
            <p className="text-xs text-stone-500">Read Notifications</p>
            <p className="font-display text-2xl font-bold text-emerald-700 mt-1">
              {analytics.readNotifications || 0}
            </p>
          </div>
          <div className="bg-white rounded-2xl border p-4">
            <p className="text-xs text-stone-500">Unread Notifications</p>
            <p className="font-display text-2xl font-bold text-[#D97706] mt-1">
              {analytics.unreadNotifications || 0}
            </p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSend}
          className="lg:col-span-6 bg-white rounded-2xl border border-amber-200/80 p-5 space-y-4 h-fit"
        >
          <h2 className="font-display text-lg font-bold text-[#8B1E3F] flex items-center gap-2">
            <Send className="w-4 h-4 text-[#D97706]" />
            Send Customer Notification
          </h2>

          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              Notification Title *
            </label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g. Navratri Festive Sale is Live!"
              className="w-full px-3 py-2 text-sm border rounded-xl"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              Message *
            </label>
            <textarea
              rows={3}
              required
              value={form.message}
              onChange={(e) => setForm({ ...form, message: e.target.value })}
              placeholder="Write a clear message for your customers..."
              className="w-full px-3 py-2 text-sm border rounded-xl"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Category
              </label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="w-full px-3 py-2 text-xs border rounded-xl bg-white"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Target Audience
              </label>
              <select
                value={form.audienceType}
                onChange={(e) =>
                  setForm({ ...form, audienceType: e.target.value, customerIds: [] })
                }
                className="w-full px-3 py-2 text-xs border rounded-xl bg-white"
              >
                {AUDIENCE_TYPES.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {['Selected Customers', 'Individual Customer'].includes(form.audienceType) && (
            <div className="rounded-xl border bg-[#FAF8F5] p-3 space-y-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  placeholder="Search active customers..."
                  className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-white border rounded-lg"
                />
              </div>
              <div className="max-h-40 overflow-y-auto space-y-1">
                {filteredCustomers.map((c) => {
                  const selected = form.customerIds.includes(c._id);
                  return (
                    <label
                      key={c._id}
                      className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg bg-white border text-xs cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <input
                          type={
                            form.audienceType === 'Individual Customer' ? 'radio' : 'checkbox'
                          }
                          checked={selected}
                          onChange={() => toggleCustomerSelection(c._id)}
                          className="accent-[#8B1E3F]"
                        />
                        <span className="font-semibold truncate">{c.name}</span>
                      </div>
                      <span className="text-[10px] text-stone-400 truncate">{c.email}</span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Action Button Label (Optional)
              </label>
              <input
                type="text"
                value={form.actionLabel}
                onChange={(e) => setForm({ ...form, actionLabel: e.target.value })}
                placeholder="e.g. Shop Now"
                className="w-full px-3 py-2 text-xs border rounded-xl"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Destination URL (Optional)
              </label>
              <input
                type="text"
                value={form.actionUrl}
                onChange={(e) => setForm({ ...form, actionUrl: e.target.value })}
                placeholder="/shop"
                className="w-full px-3 py-2 text-xs border rounded-xl"
              />
            </div>
          </div>

          {(form.title || form.message) && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3 space-y-1">
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#8B1E3F]">
                Preview • {form.category}
              </span>
              <p className="text-xs font-bold text-stone-900">{form.title || 'Title'}</p>
              <p className="text-[11px] text-stone-600">{form.message || 'Message'}</p>
            </div>
          )}

          <button
            type="submit"
            disabled={sending}
            className="w-full py-2.5 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
          >
            <Send className="w-4 h-4" />
            {sending ? 'Sending Notification...' : 'Send Notification'}
          </button>
        </form>

        <div className="lg:col-span-6 space-y-3">
          <h3 className="font-display text-lg font-bold text-[#8B1E3F] flex items-center gap-2">
            <Users className="w-4 h-4 text-[#D97706]" />
            Sent Campaign History
          </h3>
          {loading ? (
            <div className="h-40 bg-white rounded-2xl border animate-pulse" />
          ) : history.length === 0 ? (
            <div className="bg-white rounded-2xl border p-8 text-center text-xs text-stone-400">
              No manual customer notification campaigns sent yet.
            </div>
          ) : (
            <div className="space-y-2.5">
              {history.map((c) => (
                <div
                  key={c._id}
                  className="bg-white rounded-2xl border border-stone-200 p-4 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-stone-900">{c.title}</p>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-[#8B1E3F] border border-amber-200">
                        {c.category}
                      </span>
                    </div>
                    <p className="text-xs text-stone-600 line-clamp-2">{c.message}</p>
                    <p className="text-[11px] text-stone-400">
                      {c.audienceType} • Recipients: <strong>{c.totalRecipients}</strong> • Read:{' '}
                      <strong className="text-emerald-700">{c.readCount}</strong> • Unread:{' '}
                      <strong>{c.unreadCount}</strong> • {formatDateDDMMYYYY(c.createdAt)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteCampaign(c._id)}
                    className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 border border-red-200 shrink-0"
                    title="Delete campaign"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
