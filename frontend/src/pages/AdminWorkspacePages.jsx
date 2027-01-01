import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Trash2, Star, Bell, Video, Save, CheckCheck } from 'lucide-react';
import AdminLayout from '../components/AdminLayout';
import AdminRefreshButton from '../components/AdminRefreshButton';
import AdminCustomerNotificationsManager from '../components/AdminCustomerNotificationsManager';
import api, { getErrorMessage } from '../utils/api';
import { useToast } from '../context/ToastContext';
import { useNotifications } from '../context/NotificationContext';
import { formatDateDDMMYYYY, formatINR, resolveImageUrl } from '../utils/formatters';

export function AdminCategoriesPage() {
  const { showToast } = useToast();
  const [categories, setCategories] = useState([]);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  const load = async () => {
    try {
      const { data } = await api.get('/admin/categories');
      setCategories(data.categories || []);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load categories'), 'error');
    }
  };
  useEffect(() => { load(); }, []);

  const handleAdd = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    try {
      await api.post('/admin/categories', { name: name.trim(), description: description.trim() });
      setName('');
      setDescription('');
      showToast('Category added');
      load();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to add category'), 'error');
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this category?')) return;
    await api.delete(`/admin/categories/${id}`);
    setCategories((p) => p.filter((c) => c._id !== id));
    showToast('Category deleted', 'info');
  };

  return (
    <AdminLayout title="Categories Manager" subtitle="Manage girls ethnic wear categories">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form onSubmit={handleAdd} className="lg:col-span-4 bg-white rounded-2xl border p-5 space-y-3 h-fit">
          <h2 className="font-display text-lg font-bold text-[#8B1E3F]">Add Category</h2>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Category Name"
            className="w-full px-3 py-2 text-sm border rounded-xl"
          />
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Short description..."
            className="w-full px-3 py-2 text-sm border rounded-xl"
          />
          <button type="submit" className="w-full py-2.5 rounded-full bg-[#8B1E3F] text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5">
            <Plus className="w-4 h-4" /> Add Category
          </button>
        </form>
        <div className="lg:col-span-8 bg-white rounded-2xl border overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
            <thead className="bg-[#FAF8F5] text-xs uppercase border-b">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Slug</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {categories.map((c) => (
                <tr key={c._id}>
                  <td className="px-4 py-3 font-semibold">{c.name}</td>
                  <td className="px-4 py-3 text-xs text-stone-500">{c.slug}</td>
                  <td className="px-4 py-3 text-right">
                    <button type="button" onClick={() => handleDelete(c._id)} className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </div>
      </div>
    </AdminLayout>
  );
}

export function AdminReviewsPage() {
  const { showToast } = useToast();
  const [reviews, setReviews] = useState([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [notifTab, setNotifTab] = useState('alerts'); // alerts | customer-campaigns

  const loadReviews = ({ isManual = false } = {}) => {
    if (isManual && refreshing) return;
    if (isManual) setRefreshing(true);
    api
      .get('/admin/reviews')
      .then(({ data }) => {
        setReviews(data.reviews || []);
        setLastUpdated(new Date());
        if (isManual) showToast('Reviews refreshed');
      })
      .catch(() => {})
      .finally(() => setRefreshing(false));
  };

  useEffect(() => {
    loadReviews();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleModerate = async (id, status) => {
    try {
      const { data } = await api.put(`/admin/reviews/${id}`, { status });
      setReviews((p) => p.map((r) => (r._id === id ? { ...r, status: data.status } : r)));
      showToast(`Review ${status}`);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to update review'), 'error');
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this review permanently?')) return;
    await api.delete(`/admin/reviews/${id}`);
    setReviews((p) => p.filter((r) => r._id !== id));
    showToast('Review deleted', 'info');
  };

  const filtered = reviews.filter((r) =>
    statusFilter === 'all' ? true : (r.status || 'approved') === statusFilter
  );

  return (
    <AdminLayout
      title="Customer Reviews"
      subtitle="Approve, reject, and moderate verified customer reviews"
      actions={
        <AdminRefreshButton
          onRefresh={() => loadReviews({ isManual: true })}
          refreshing={refreshing}
          lastUpdated={lastUpdated}
        />
      }
    >
      <div className="flex flex-wrap gap-2 mb-5">
        {['all', 'pending', 'approved', 'rejected'].map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setStatusFilter(tab)}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold capitalize border ${
              statusFilter === tab
                ? 'bg-[#8B1E3F] text-white border-[#8B1E3F]'
                : 'bg-white text-stone-700 border-stone-200'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.length === 0 ? (
          <div className="col-span-full bg-white rounded-2xl border p-10 text-center text-stone-400">
            No reviews in this filter.
          </div>
        ) : (
          filtered.map((r) => {
            const st = r.status || 'approved';
            return (
              <div key={r._id} className="bg-white rounded-2xl border p-5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-bold text-stone-900">{r.name}</p>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          st === 'approved'
                            ? 'bg-emerald-100 text-emerald-800'
                            : st === 'rejected'
                            ? 'bg-red-100 text-red-700'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {st}
                      </span>
                      {r.verifiedPurchase && (
                        <span className="px-2 py-0.5 rounded-full bg-teal-50 text-teal-700 text-[10px] font-bold">
                          Verified Purchase
                        </span>
                      )}
                    </div>
                    {r.email && <p className="text-[11px] text-stone-400">{r.email}</p>}
                    <p className="text-xs font-semibold text-[#8B1E3F] mt-0.5">{r.productName}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(r._id)}
                    className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg"
                    title="Delete Review"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex items-center gap-0.5 text-[#D97706]">
                  {Array.from({ length: r.rating || 5 }).map((_, i) => (
                    <Star key={i} className="w-3.5 h-3.5 fill-[#D97706]" />
                  ))}
                </div>
                {r.title && <p className="text-xs font-bold text-stone-900">{r.title}</p>}
                <p className="text-xs text-stone-600">{r.comment}</p>

                {(r.images || []).length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {r.images.map((img, i) => (
                      <img
                        key={i}
                        src={resolveImageUrl(img.url)}
                        alt=""
                        className="w-12 h-12 rounded-lg object-cover border"
                      />
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap gap-2 pt-2 border-t border-stone-100">
                  {st !== 'approved' && (
                    <button
                      type="button"
                      onClick={() => handleModerate(r._id, 'approved')}
                      className="px-3 py-1 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
                    >
                      Approve
                    </button>
                  )}
                  {st !== 'rejected' && (
                    <button
                      type="button"
                      onClick={() => handleModerate(r._id, 'rejected')}
                      className="px-3 py-1 rounded-full bg-amber-100 hover:bg-amber-200 text-amber-900 text-xs font-semibold"
                    >
                      Reject
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </AdminLayout>
  );
}

export function AdminWishlistInsightsPage() {
  const { showToast } = useToast();
  const [entries, setEntries] = useState([]);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [notifTab, setNotifTab] = useState('alerts'); // alerts | customer-campaigns

  const loadWishlist = ({ isManual = false } = {}) => {
    if (isManual && refreshing) return;
    if (isManual) setRefreshing(true);
    api
      .get('/admin/wishlist')
      .then(({ data }) => {
        setEntries(data.entries || []);
        setLastUpdated(new Date());
        if (isManual) showToast('Wishlist insights refreshed');
      })
      .catch(() => {})
      .finally(() => setRefreshing(false));
  };

  useEffect(() => {
    loadWishlist();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <AdminLayout
      title="Customer Wishlist Insights"
      subtitle="See which girls ethnic outfits customers are saving most"
      actions={
        <AdminRefreshButton
          onRefresh={() => loadWishlist({ isManual: true })}
          refreshing={refreshing}
          lastUpdated={lastUpdated}
        />
      }
    >
      <div className="bg-white rounded-2xl border overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-[#FAF8F5] text-xs uppercase border-b">
              <tr>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Saved On</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {entries.length === 0 ? (
                <tr><td colSpan={3} className="py-10 text-center text-stone-400">No wishlist entries yet.</td></tr>
              ) : entries.map((e) => (
                <tr key={e._id}>
                  <td className="px-4 py-3 flex items-center gap-2.5">
                    {e.productId?.images?.[0]?.url && (
                      <img src={resolveImageUrl(e.productId.images[0].url)} alt="" className="w-9 h-11 rounded object-cover border" />
                    )}
                    <div>
                      <p className="font-semibold">{e.productId?.name || 'Product'}</p>
                      <p className="text-xs text-[#8B1E3F]">{formatINR(e.productId?.price || 0)}</p>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs">{e.userId?.name || 'Customer'} ({e.userId?.email})</td>
                  <td className="px-4 py-3 text-xs text-stone-500">{formatDateDDMMYYYY(e.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AdminLayout>
  );
}

export function AdminNotificationsPage() {
  const {
    unreadCount,
    latestAdminNotification,
    markNotificationRead,
    markAllNotificationsRead,
    setUnreadCount,
  } = useNotifications();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [notifTab, setNotifTab] = useState('alerts'); // alerts | customer-campaigns

  const loadNotifications = ({ isManual = false } = {}) => {
    if (isManual && refreshing) return;
    if (isManual) setRefreshing(true);
    api
      .get('/admin/notifications')
      .then(({ data }) => {
        setNotifications(data.notifications || []);
        if (typeof data?.unreadCount === 'number') {
          setUnreadCount(data.unreadCount);
        }
        setLastUpdated(new Date());
      })
      .catch(() => {})
      .finally(() => {
        setLoading(false);
        setRefreshing(false);
      });
  };

  useEffect(() => {
    loadNotifications();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [latestAdminNotification]);

  const handleNotificationClick = (n) => {
    if (!n.isRead) {
      setNotifications((prev) =>
        prev.map((item) => (item.id === n.id ? { ...item, isRead: true } : item))
      );
      markNotificationRead(n._id || n.id);
    }
  };

  const handleMarkAllRead = async () => {
    setNotifications((prev) => prev.map((item) => ({ ...item, isRead: true })));
    await markAllNotificationsRead();
  };

  return (
    <AdminLayout
      title="Notifications"
      subtitle="Live alerts for new orders, returns, low stock, and reviews"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <AdminRefreshButton
            onRefresh={() => loadNotifications({ isManual: true })}
            refreshing={refreshing}
            lastUpdated={lastUpdated}
          />
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={handleMarkAllRead}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] text-white text-xs font-semibold shadow-sm transition-colors"
            >
              <CheckCheck className="w-4 h-4" />
              Mark All Read ({unreadCount})
            </button>
          )}
        </div>
      }
    >
      <div className="flex flex-wrap gap-2 mb-5">
        <button
          type="button"
          onClick={() => setNotifTab('alerts')}
          className={`px-4 py-2 rounded-full text-xs font-semibold border ${
            notifTab === 'alerts'
              ? 'bg-[#8B1E3F] text-white border-[#8B1E3F]'
              : 'bg-white text-stone-700 border-stone-200'
          }`}
        >
          Admin Alerts
        </button>
        <button
          type="button"
          onClick={() => setNotifTab('customer-campaigns')}
          className={`px-4 py-2 rounded-full text-xs font-semibold border ${
            notifTab === 'customer-campaigns'
              ? 'bg-[#8B1E3F] text-white border-[#8B1E3F]'
              : 'bg-white text-stone-700 border-stone-200'
          }`}
        >
          Notification Management (Customers)
        </button>
      </div>

      {notifTab === 'customer-campaigns' ? (
        <AdminCustomerNotificationsManager />
      ) : (
      <div className="space-y-2.5">
        {loading ? (
          <div className="h-32 bg-white rounded-2xl border animate-pulse" />
        ) : notifications.length === 0 ? (
          <div className="bg-white rounded-2xl border p-10 text-center text-stone-400">
            All caught up!
          </div>
        ) : (
          notifications.map((n) => (
            <Link
              key={n.id}
              to={n.link}
              onClick={() => handleNotificationClick(n)}
              className={`flex items-center justify-between gap-3 rounded-2xl border p-4 transition-colors ${
                n.isRead
                  ? 'bg-white border-stone-200 hover:border-[#8B1E3F]/60'
                  : 'bg-amber-50/70 border-amber-300 hover:border-[#8B1E3F]'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <span
                  className={`p-2 rounded-xl shrink-0 ${
                    n.isRead
                      ? 'bg-stone-100 text-stone-500'
                      : 'bg-[#8B1E3F] text-amber-100'
                  }`}
                >
                  <Bell className="w-4 h-4" />
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-bold text-stone-900 truncate">{n.title}</p>
                    {!n.isRead && (
                      <span className="w-2 h-2 rounded-full bg-[#8B1E3F] shrink-0" />
                    )}
                  </div>
                  <p className="text-xs text-stone-500 truncate">{n.description}</p>
                </div>
              </div>
              <span className="text-xs text-stone-400 shrink-0">
                {formatDateDDMMYYYY(n.timestamp)}
              </span>
            </Link>
          ))
        )}
      </div>
      )}
    </AdminLayout>
  );
}

export function AdminReelsPage() {
  const { showToast } = useToast();
  const [reels, setReels] = useState([]);
  const [title, setTitle] = useState('');
  const [videoUrl, setVideoUrl] = useState('');

  const load = () => api.get('/admin/reels').then(({ data }) => setReels(data.reels || [])).catch(() => {});
  useEffect(() => { load(); }, []);

  const handleAdd = async (e) => {
    e.preventDefault();
    try {
      await api.post('/admin/reels', { title, videoUrl });
      setTitle('');
      setVideoUrl('');
      showToast('Reel added');
      load();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to add reel'), 'error');
    }
  };

  const handleDelete = async (id) => {
    await api.delete(`/admin/reels/${id}`);
    setReels((p) => p.filter((r) => r._id !== id));
    showToast('Reel deleted', 'info');
  };

  return (
    <AdminLayout title="Reels / Videos Manager" subtitle="Manage festive twirl reels and product showcase videos">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form onSubmit={handleAdd} className="lg:col-span-4 bg-white rounded-2xl border p-5 space-y-3 h-fit">
          <h2 className="font-display text-lg font-bold text-[#8B1E3F] flex items-center gap-2"><Video className="w-4 h-4" /> Add Reel / Video</h2>
          <input type="text" required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Reel Title" className="w-full px-3 py-2 text-sm border rounded-xl" />
          <input type="url" required value={videoUrl} onChange={(e) => setVideoUrl(e.target.value)} placeholder="https://..." className="w-full px-3 py-2 text-sm border rounded-xl" />
          <button type="submit" className="w-full py-2.5 rounded-full bg-[#8B1E3F] text-white text-sm font-semibold">Add Video</button>
        </form>
        <div className="lg:col-span-8 space-y-3">
          {reels.length === 0 ? (
            <div className="bg-white rounded-2xl border p-10 text-center text-stone-400">No reels added yet.</div>
          ) : reels.map((r) => (
            <div key={r._id} className="bg-white rounded-2xl border p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-bold text-stone-900">{r.title}</p>
                <a href={r.videoUrl} target="_blank" rel="noreferrer" className="text-xs text-[#8B1E3F] underline truncate block">{r.videoUrl}</a>
              </div>
              <button type="button" onClick={() => handleDelete(r._id)} className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg"><Trash2 className="w-4 h-4" /></button>
            </div>
          ))}
        </div>
      </div>
    </AdminLayout>
  );
}

export function AdminSettingsPage() {
  const { showToast } = useToast();
  const [settings, setSettings] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api.get('/admin/settings').then(({ data }) => setSettings(data.settings)).catch(() => {});
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const { data } = await api.put('/admin/settings', settings);
      setSettings(data.settings);
      window.dispatchEvent(
        new CustomEvent('swara:store-config-updated', { detail: data.settings })
      );
      showToast('Store & announcement settings saved');
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to save settings'), 'error');
    } finally {
      setSaving(false);
    }
  };

  if (!settings) {
    return <AdminLayout title="Store Settings"><div className="h-48 bg-white rounded-2xl animate-pulse border" /></AdminLayout>;
  }

  const announcementEnabled = settings.announcementEnabled !== false;
  const announcementText =
    settings.announcementBar ||
    'Handcrafted Kids Chaniya Choli • Free Pan-India Shipping above ₹1,499 • COD & WhatsApp Orders';
  const announcementBg = settings.announcementBgColor || '#8B1E3F';
  const announcementColor = settings.announcementTextColor || '#FEF3C7';

  return (
    <AdminLayout title="Store Settings" subtitle="Configure Swara Ethnics store preferences & announcement bar">
      <form onSubmit={handleSave} className="space-y-6 max-w-3xl">
        <div className="bg-white rounded-2xl border p-6 space-y-4">
          <h2 className="font-display text-lg font-bold text-[#8B1E3F]">General Store Settings</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Store Name</label>
              <input type="text" value={settings.storeName || ''} onChange={(e) => setSettings({ ...settings, storeName: e.target.value })} className="w-full px-3 py-2 text-sm border rounded-xl" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">WhatsApp Number</label>
              <input type="text" value={settings.whatsappNumber || ''} onChange={(e) => setSettings({ ...settings, whatsappNumber: e.target.value })} className="w-full px-3 py-2 text-sm border rounded-xl" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Free Shipping Threshold (₹)</label>
              <input type="number" value={settings.freeShippingThreshold ?? 1499} onChange={(e) => setSettings({ ...settings, freeShippingThreshold: Number(e.target.value) })} className="w-full px-3 py-2 text-sm border rounded-xl" />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Low Stock Alert Threshold</label>
              <input type="number" value={settings.lowStockThreshold ?? 2} onChange={(e) => setSettings({ ...settings, lowStockThreshold: Number(e.target.value) })} className="w-full px-3 py-2 text-sm border rounded-xl" />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-[#8B1E3F]">
                Announcement Bar Management
              </h2>
              <p className="text-xs text-stone-500">
                Customize the top storefront announcement bar and preview changes before saving.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-stone-700 cursor-pointer">
              <input
                type="checkbox"
                checked={announcementEnabled}
                onChange={(e) =>
                  setSettings({ ...settings, announcementEnabled: e.target.checked })
                }
                className="w-4 h-4 accent-[#8B1E3F] rounded"
              />
              {announcementEnabled ? 'Enabled on Storefront' : 'Disabled'}
            </label>
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              Announcement Text
            </label>
            <input
              type="text"
              value={settings.announcementBar ?? ''}
              onChange={(e) => setSettings({ ...settings, announcementBar: e.target.value })}
              placeholder="Handcrafted Kids Chaniya Choli • Free Pan-India Shipping above ₹1,499 • COD & WhatsApp Orders"
              className="w-full px-3 py-2 text-sm border rounded-xl"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Background Color
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={announcementBg}
                  onChange={(e) =>
                    setSettings({ ...settings, announcementBgColor: e.target.value })
                  }
                  className="w-10 h-9 rounded-lg border cursor-pointer p-0.5"
                />
                <input
                  type="text"
                  value={announcementBg}
                  onChange={(e) =>
                    setSettings({ ...settings, announcementBgColor: e.target.value })
                  }
                  className="flex-1 px-3 py-2 text-sm border rounded-xl font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Text Color
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={announcementColor}
                  onChange={(e) =>
                    setSettings({ ...settings, announcementTextColor: e.target.value })
                  }
                  className="w-10 h-9 rounded-lg border cursor-pointer p-0.5"
                />
                <input
                  type="text"
                  value={announcementColor}
                  onChange={(e) =>
                    setSettings({ ...settings, announcementTextColor: e.target.value })
                  }
                  className="flex-1 px-3 py-2 text-sm border rounded-xl font-mono"
                />
              </div>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-stone-700 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(settings.announcementMarquee)}
              onChange={(e) =>
                setSettings({ ...settings, announcementMarquee: e.target.checked })
              }
              className="w-4 h-4 accent-[#8B1E3F] rounded"
            />
            Enable smooth scrolling marquee effect for longer announcements
          </label>

          <div className="space-y-1.5 pt-1">
            <span className="block text-[11px] font-semibold uppercase tracking-wider text-stone-500">
              Live Preview
            </span>
            {announcementEnabled ? (
              <div
                className="rounded-xl py-2 px-4 text-xs text-center font-medium tracking-wide overflow-hidden border border-stone-200"
                style={{ backgroundColor: announcementBg, color: announcementColor }}
              >
                <span className={settings.announcementMarquee ? 'inline-block animate-marquee whitespace-nowrap' : ''}>
                  {announcementText}
                </span>
              </div>
            ) : (
              <div className="rounded-xl py-2 px-4 text-xs text-center text-stone-400 bg-stone-50 border border-dashed border-stone-300">
                Announcement bar is currently disabled and hidden from storefront visitors.
              </div>
            )}
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] disabled:opacity-60 text-white text-sm font-semibold transition-colors"
        >
          <Save className="w-4 h-4" />
          {saving ? 'Saving...' : 'Save Settings'}
        </button>
      </form>
    </AdminLayout>
  );
}
