import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus, Trash2, Star, Bell, Video, Save } from 'lucide-react';
import AdminLayout from '../components/AdminLayout';
import api, { getErrorMessage } from '../utils/api';
import { useToast } from '../context/ToastContext';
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
    </AdminLayout>
  );
}

export function AdminReviewsPage() {
  const { showToast } = useToast();
  const [reviews, setReviews] = useState([]);

  useEffect(() => {
    api.get('/admin/reviews').then(({ data }) => setReviews(data.reviews || [])).catch(() => {});
  }, []);

  const handleDelete = async (id) => {
    await api.delete(`/admin/reviews/${id}`);
    setReviews((p) => p.filter((r) => r._id !== id));
    showToast('Review deleted', 'info');
  };

  return (
    <AdminLayout title="Customer Reviews" subtitle="Moderate and manage verified customer reviews">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {reviews.map((r) => (
          <div key={r._id} className="bg-white rounded-2xl border p-5 space-y-2">
            <div className="flex items-start justify-between">
              <div>
                <p className="font-bold text-stone-900">{r.name} <span className="text-xs font-normal text-stone-500">({r.city})</span></p>
                <p className="text-xs font-semibold text-[#8B1E3F]">{r.productName}</p>
              </div>
              <button type="button" onClick={() => handleDelete(r._id)} className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg">
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
            <div className="flex items-center gap-0.5 text-[#D97706]">
              {Array.from({ length: r.rating || 5 }).map((_, i) => <Star key={i} className="w-3.5 h-3.5 fill-[#D97706]" />)}
            </div>
            <p className="text-xs text-stone-600">{r.comment}</p>
          </div>
        ))}
      </div>
    </AdminLayout>
  );
}

export function AdminWishlistInsightsPage() {
  const [entries, setEntries] = useState([]);
  useEffect(() => {
    api.get('/admin/wishlist').then(({ data }) => setEntries(data.entries || [])).catch(() => {});
  }, []);

  return (
    <AdminLayout title="Customer Wishlist Insights" subtitle="See which girls ethnic outfits customers are saving most">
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
  const [notifications, setNotifications] = useState([]);
  useEffect(() => {
    api.get('/admin/notifications').then(({ data }) => setNotifications(data.notifications || [])).catch(() => {});
  }, []);

  return (
    <AdminLayout title="Notifications" subtitle="Live alerts for new orders, returns, low stock, and reviews">
      <div className="space-y-2.5">
        {notifications.length === 0 ? (
          <div className="bg-white rounded-2xl border p-10 text-center text-stone-400">All caught up!</div>
        ) : notifications.map((n) => (
          <Link key={n.id} to={n.link} className="flex items-center justify-between gap-3 bg-white rounded-2xl border p-4 hover:border-[#8B1E3F] transition-colors">
            <div className="flex items-center gap-3">
              <span className="p-2 rounded-xl bg-amber-50 text-[#8B1E3F]"><Bell className="w-4 h-4" /></span>
              <div>
                <p className="text-sm font-bold text-stone-900">{n.title}</p>
                <p className="text-xs text-stone-500">{n.description}</p>
              </div>
            </div>
            <span className="text-xs text-stone-400 shrink-0">{formatDateDDMMYYYY(n.timestamp)}</span>
          </Link>
        ))}
      </div>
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

  useEffect(() => {
    api.get('/admin/settings').then(({ data }) => setSettings(data.settings)).catch(() => {});
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      const { data } = await api.put('/admin/settings', settings);
      setSettings(data.settings);
      showToast('Store settings saved');
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to save settings'), 'error');
    }
  };

  if (!settings) {
    return <AdminLayout title="Store Settings"><div className="h-48 bg-white rounded-2xl animate-pulse border" /></AdminLayout>;
  }

  return (
    <AdminLayout title="Store Settings" subtitle="Configure Swara Ethnics store preferences">
      <form onSubmit={handleSave} className="bg-white rounded-2xl border p-6 max-w-2xl space-y-4">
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
        <div>
          <label className="block text-xs font-semibold text-stone-700 mb-1">Announcement Bar</label>
          <input type="text" value={settings.announcementBar || ''} onChange={(e) => setSettings({ ...settings, announcementBar: e.target.value })} className="w-full px-3 py-2 text-sm border rounded-xl" />
        </div>
        <button type="submit" className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#8B1E3F] text-white text-sm font-semibold">
          <Save className="w-4 h-4" /> Save Settings
        </button>
      </form>
    </AdminLayout>
  );
}
