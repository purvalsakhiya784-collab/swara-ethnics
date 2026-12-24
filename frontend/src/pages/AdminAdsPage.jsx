import { useEffect, useState } from 'react';
import {
  Megaphone,
  Plus,
  Pencil,
  Trash2,
  Eye,
  Copy,
  Play,
  Pause,
  X,
  Upload,
  Tag,
  BarChart3,
} from 'lucide-react';
import AdminLayout from '../components/AdminLayout';
import AdminRefreshButton from '../components/AdminRefreshButton';
import api, { getErrorMessage } from '../utils/api';
import { useToast } from '../context/ToastContext';
import { formatDateDDMMYYYY, resolveImageUrl } from '../utils/formatters';

const AD_TYPES = [
  'Homepage Hero Banner',
  'Promotional Banner',
  'Popup Advertisement',
  'Product Advertisement',
  'Category Advertisement',
  'Festival Campaign',
];
const TARGET_PAGES = ['Homepage', 'Shop All', 'Category Page', 'Product Page'];
const DISPLAY_POSITIONS = ['Top', 'Middle', 'Bottom', 'Popup'];
const AD_STATUSES = ['Draft', 'Scheduled', 'Active', 'Paused', 'Expired'];
const PROMOTION_TYPES = [
  'No Discount',
  'Existing Coupon',
  'Existing Offer',
  'Product Discount',
  'Category Discount',
];

const EMPTY_FORM = {
  title: '',
  campaignName: '',
  description: '',
  adType: 'Promotional Banner',
  targetPage: 'Homepage',
  position: 'Top',
  startDate: '',
  endDate: '',
  priority: 0,
  status: 'Active',
  ctaText: 'Shop Now',
  destinationUrl: '/shop',
  displayMode: 'image-with-overlay',
  promotionType: 'No Discount',
  couponId: '',
  productId: '',
  categoryId: '',
  popupFrequency: 'once_per_session',
  desktopImage: '',
  mobileImage: '',
};

const toDateTimeLocal = (val) => {
  if (!val) return '';
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
};

const STATUS_BADGE = {
  Active: 'bg-emerald-100 text-emerald-800',
  Scheduled: 'bg-amber-100 text-[#8B1E3F]',
  Paused: 'bg-stone-200 text-stone-700',
  Draft: 'bg-blue-50 text-blue-700',
  Expired: 'bg-red-100 text-red-700',
};

export default function AdminAdsPage() {
  const { showToast } = useToast();

  const [ads, setAds] = useState([]);
  const [stats, setStats] = useState({
    totalAds: 0,
    activeAds: 0,
    scheduledAds: 0,
    expiredAds: 0,
    totalImpressions: 0,
    totalClicks: 0,
    ctr: 0,
  });
  const [campaignPerformance, setCampaignPerformance] = useState([]);
  const [coupons, setCoupons] = useState([]);
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [desktopFile, setDesktopFile] = useState(null);
  const [mobileFile, setMobileFile] = useState(null);
  const [desktopPreview, setDesktopPreview] = useState('');
  const [mobilePreview, setMobilePreview] = useState('');
  const [saving, setSaving] = useState(false);

  const [previewAd, setPreviewAd] = useState(null);

  const loadData = async ({ isManual = false } = {}) => {
    if (isManual && refreshing) return;
    if (isManual) setRefreshing(true);
    else if (ads.length === 0) setLoading(true);
    try {
      const [adsRes, couponsRes, prodsRes, catsRes] = await Promise.all([
        api.get('/ads/admin/all'),
        api.get('/admin/coupons').catch(() => ({ data: { coupons: [] } })),
        api.get('/products?includeInactive=true').catch(() => ({ data: { products: [] } })),
        api.get('/admin/categories').catch(() => ({ data: { categories: [] } })),
      ]);
      setAds(adsRes.data?.ads || []);
      if (adsRes.data?.stats) setStats(adsRes.data.stats);
      setCampaignPerformance(adsRes.data?.campaignPerformance || []);
      setCoupons(couponsRes.data?.coupons || []);
      setProducts(prodsRes.data?.products || []);
      setCategories(catsRes.data?.categories || []);
      setLastUpdated(new Date());
      if (isManual) showToast('Ads & analytics refreshed');
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load advertisements'), 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const clearFiles = () => {
    if (desktopPreview && desktopPreview.startsWith('blob:')) {
      URL.revokeObjectURL(desktopPreview);
    }
    if (mobilePreview && mobilePreview.startsWith('blob:')) {
      URL.revokeObjectURL(mobilePreview);
    }
    setDesktopFile(null);
    setMobileFile(null);
    setDesktopPreview('');
    setMobilePreview('');
  };

  const openCreate = () => {
    clearFiles();
    setEditingId(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (ad) => {
    clearFiles();
    setEditingId(ad._id);
    setForm({
      title: ad.title || '',
      campaignName: ad.campaignName || '',
      description: ad.description || '',
      adType: ad.adType || 'Promotional Banner',
      targetPage: ad.targetPage || 'Homepage',
      position: ad.position || 'Top',
      startDate: toDateTimeLocal(ad.startDate),
      endDate: toDateTimeLocal(ad.endDate),
      priority: ad.priority || 0,
      status: ad.status || 'Draft',
      ctaText: ad.ctaText || 'Shop Now',
      destinationUrl: ad.destinationUrl || '/shop',
      displayMode: ad.displayMode || 'image-with-overlay',
      promotionType: ad.promotionType || 'No Discount',
      couponId: ad.couponId?._id || ad.couponId || '',
      productId: ad.productId?._id || ad.productId || '',
      categoryId: ad.categoryId?._id || ad.categoryId || '',
      popupFrequency: ad.popupFrequency || 'once_per_session',
      desktopImage: ad.desktopImage || '',
      mobileImage: ad.mobileImage || '',
    });
    setDesktopPreview(ad.desktopImage ? resolveImageUrl(ad.desktopImage) : '');
    setMobilePreview(ad.mobileImage ? resolveImageUrl(ad.mobileImage) : '');
    setModalOpen(true);
  };

  const handleFilePick = (type, e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (
      !['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(file.type) ||
      file.size > 5 * 1024 * 1024
    ) {
      showToast('Select a JPG, PNG, or WEBP image (max 5MB)', 'error');
      return;
    }
    const url = URL.createObjectURL(file);
    if (type === 'desktop') {
      if (desktopPreview.startsWith('blob:')) URL.revokeObjectURL(desktopPreview);
      setDesktopFile(file);
      setDesktopPreview(url);
    } else {
      if (mobilePreview.startsWith('blob:')) URL.revokeObjectURL(mobilePreview);
      setMobileFile(file);
      setMobilePreview(url);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) {
      showToast('Advertisement title is required', 'error');
      return;
    }
    setSaving(true);
    try {
      const fd = new FormData();
      const keys = [
        'title',
        'campaignName',
        'description',
        'adType',
        'targetPage',
        'position',
        'startDate',
        'endDate',
        'priority',
        'status',
        'ctaText',
        'destinationUrl',
        'displayMode',
        'promotionType',
        'couponId',
        'productId',
        'categoryId',
        'popupFrequency',
      ];
      for (const k of keys) {
        if ((k === 'startDate' || k === 'endDate') && form[k]) {
          const parsed = new Date(form[k]);
          fd.append(k, Number.isNaN(parsed.getTime()) ? form[k] : parsed.toISOString());
        } else {
          fd.append(k, form[k] ?? '');
        }
      }
      if (desktopFile) fd.append('desktopImage', desktopFile);
      if (mobileFile) fd.append('mobileImage', mobileFile);

      if (editingId) {
        await api.put(`/ads/admin/${editingId}`, fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        showToast('Advertisement updated!');
      } else {
        await api.post('/ads/admin', fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        showToast('Advertisement created!');
      }
      setModalOpen(false);
      clearFiles();
      loadData();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to save advertisement'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (ad) => {
    const nextStatus = ad.effectiveStatus === 'Active' ? 'Paused' : 'Active';
    try {
      await api.patch(`/ads/admin/${ad._id}/status`, { status: nextStatus });
      showToast(nextStatus === 'Active' ? 'Advertisement activated' : 'Advertisement paused');
      loadData();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to update status'), 'error');
    }
  };

  const handleDuplicate = async (ad) => {
    try {
      await api.post(`/ads/admin/${ad._id}/duplicate`);
      showToast('Advertisement duplicated as Draft');
      loadData();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to duplicate advertisement'), 'error');
    }
  };

  const handleDelete = async (ad) => {
    if (!window.confirm(`Delete "${ad.title}" permanently?`)) return;
    try {
      await api.delete(`/ads/admin/${ad._id}`);
      showToast('Advertisement deleted', 'info');
      loadData();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to delete advertisement'), 'error');
    }
  };

  const handleCouponSelect = (couponId) => {
    const c = coupons.find((x) => x._id === couponId);
    setForm((prev) => ({
      ...prev,
      couponId,
      destinationUrl: c ? `/shop?coupon=${encodeURIComponent(c.code)}` : prev.destinationUrl,
    }));
  };

  const handleProductSelect = (productId) => {
    setForm((prev) => ({
      ...prev,
      productId,
      destinationUrl: productId ? `/product/${productId}` : prev.destinationUrl,
    }));
  };

  const handleCategorySelect = (categoryId) => {
    const cat = categories.find((c) => c._id === categoryId);
    setForm((prev) => ({
      ...prev,
      categoryId,
      destinationUrl: cat
        ? `/shop?category=${encodeURIComponent(cat.name)}`
        : prev.destinationUrl,
    }));
  };

  return (
    <AdminLayout
      title="Ads Management"
      subtitle="Create scheduled banners, promotional popups, and coupon-linked campaigns"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <AdminRefreshButton
            onRefresh={() => loadData({ isManual: true })}
            refreshing={refreshing}
            lastUpdated={lastUpdated}
          />
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] text-white text-xs font-semibold shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            Create Advertisement
          </button>
        </div>
      }
    >
      {/* KPI Statistics */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 mb-6">
        {[
          { label: 'Total Ads', value: stats.totalAds },
          { label: 'Active Ads', value: stats.activeAds, accent: 'text-emerald-700' },
          { label: 'Scheduled', value: stats.scheduledAds, accent: 'text-[#D97706]' },
          { label: 'Expired', value: stats.expiredAds, accent: 'text-red-600' },
          { label: 'Impressions', value: stats.totalImpressions },
          { label: 'Clicks', value: stats.totalClicks },
          { label: 'CTR', value: `${stats.ctr}%`, accent: 'text-[#8B1E3F]' },
        ].map((k) => (
          <div
            key={k.label}
            className="bg-white rounded-2xl border border-amber-200/80 p-3.5 shadow-xs"
          >
            <p className="text-[11px] font-semibold text-stone-500 uppercase">{k.label}</p>
            <p className={`font-display text-2xl font-bold mt-1 ${k.accent || 'text-stone-900'}`}>
              {k.value}
            </p>
          </div>
        ))}
      </div>

      {/* Ads Table */}
      {loading ? (
        <div className="bg-white rounded-2xl border p-8 h-64 animate-pulse" />
      ) : (
        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="bg-[#FAF8F5] text-stone-600 text-xs uppercase border-b border-stone-200">
                  <tr>
                    <th className="px-4 py-3">Advertisement</th>
                    <th className="px-4 py-3">Type &amp; Placement</th>
                    <th className="px-4 py-3">Offer / Link</th>
                    <th className="px-4 py-3">Schedule</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Performance</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {ads.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center text-stone-400">
                        No advertisements created yet. Click &ldquo;Create Advertisement&rdquo; to launch a campaign.
                      </td>
                    </tr>
                  ) : (
                    ads.map((ad) => (
                      <tr key={ad._id} className="hover:bg-amber-50/30">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            {ad.desktopImage || ad.mobileImage ? (
                              <img
                                src={resolveImageUrl(ad.desktopImage || ad.mobileImage)}
                                alt={ad.title}
                                className="w-16 h-10 rounded-lg object-cover border shrink-0"
                              />
                            ) : (
                              <div className="w-16 h-10 rounded-lg bg-[#FCE4EC] text-[#8B1E3F] flex items-center justify-center shrink-0">
                                <Megaphone className="w-4 h-4" />
                              </div>
                            )}
                            <div className="min-w-0">
                              <p className="font-bold text-stone-900 truncate max-w-[180px]">
                                {ad.title}
                              </p>
                              <p className="text-xs text-stone-500 truncate">
                                {ad.campaignName || 'General'} • Priority {ad.priority}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <p className="font-semibold text-stone-800">{ad.adType}</p>
                          <p className="text-stone-500">
                            {ad.targetPage} • {ad.position}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-xs">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#FCE4EC] text-[#8B1E3F] font-semibold">
                            <Tag className="w-3 h-3" />
                            {ad.promotionType}
                          </span>
                          {ad.couponId?.code && (
                            <p className="font-mono text-[11px] text-emerald-700 font-bold mt-1">
                              Code: {ad.couponId.code}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-xs text-stone-500 whitespace-nowrap">
                          <p>Start: {ad.startDate ? formatDateDDMMYYYY(ad.startDate) : 'Immediate'}</p>
                          <p>End: {ad.endDate ? formatDateDDMMYYYY(ad.endDate) : 'No expiry'}</p>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                              STATUS_BADGE[ad.effectiveStatus] || 'bg-stone-100 text-stone-700'
                            }`}
                          >
                            {ad.effectiveStatus}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs whitespace-nowrap">
                          <p>
                            <strong>{ad.impressions}</strong> imp •{' '}
                            <strong>{ad.clicks}</strong> clicks
                          </p>
                          <p className="text-[#8B1E3F] font-bold">CTR: {ad.ctr}%</p>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex flex-wrap justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => setPreviewAd(ad)}
                              className="p-1.5 rounded-lg border border-stone-200 hover:border-[#8B1E3F] text-stone-600 hover:text-[#8B1E3F]"
                              title="Preview"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEdit(ad)}
                              className="p-1.5 rounded-lg border border-stone-200 hover:border-[#8B1E3F] text-stone-600 hover:text-[#8B1E3F]"
                              title="Edit"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleStatus(ad)}
                              className="p-1.5 rounded-lg border border-stone-200 hover:border-[#8B1E3F] text-stone-600 hover:text-[#8B1E3F]"
                              title={ad.effectiveStatus === 'Active' ? 'Pause' : 'Activate'}
                            >
                              {ad.effectiveStatus === 'Active' ? (
                                <Pause className="w-3.5 h-3.5" />
                              ) : (
                                <Play className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDuplicate(ad)}
                              className="p-1.5 rounded-lg border border-stone-200 hover:border-[#8B1E3F] text-stone-600 hover:text-[#8B1E3F]"
                              title="Duplicate"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(ad)}
                              className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                              title="Delete"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Campaign Performance Summary */}
          {campaignPerformance.length > 0 && (
            <div className="bg-white rounded-2xl border border-amber-200/80 p-5 shadow-xs">
              <h2 className="font-display text-lg font-bold text-[#8B1E3F] flex items-center gap-2 mb-3">
                <BarChart3 className="w-4 h-4 text-[#D97706]" />
                Campaign-wise Performance
              </h2>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAF8F5] text-stone-600 uppercase border-b">
                    <tr>
                      <th className="px-3 py-2">Campaign</th>
                      <th className="px-3 py-2">Ads</th>
                      <th className="px-3 py-2">Impressions</th>
                      <th className="px-3 py-2">Clicks</th>
                      <th className="px-3 py-2">CTR</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {campaignPerformance.map((c) => (
                      <tr key={c.campaignName}>
                        <td className="px-3 py-2 font-bold text-stone-800">{c.campaignName}</td>
                        <td className="px-3 py-2">{c.adsCount}</td>
                        <td className="px-3 py-2">{c.impressions}</td>
                        <td className="px-3 py-2">{c.clicks}</td>
                        <td className="px-3 py-2 font-bold text-[#8B1E3F]">{c.ctr}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div
          onClick={() => setModalOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-3xl w-full border border-amber-200 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
          >
            <div className="bg-[#8B1E3F] text-white px-6 py-4 flex items-center justify-between">
              <h3 className="font-display text-lg font-bold">
                {editingId ? 'Edit Advertisement' : 'Create Advertisement'}
              </h3>
              <button type="button" onClick={() => setModalOpen(false)}>
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-6 overflow-y-auto space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">
                    Advertisement Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">
                    Internal Campaign Name
                  </label>
                  <input
                    type="text"
                    value={form.campaignName}
                    onChange={(e) => setForm({ ...form, campaignName: e.target.value })}
                    placeholder="e.g. Navratri Sale 2026"
                    className="w-full px-3 py-2 border border-stone-300 rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-stone-700 mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Ad Type</label>
                  <select
                    value={form.adType}
                    onChange={(e) => {
                      const nextType = e.target.value;
                      setForm((prev) => ({
                        ...prev,
                        adType: nextType,
                        position:
                          nextType === 'Popup Advertisement' ? 'Popup' : prev.position,
                      }));
                    }}
                    className="w-full px-3 py-2 border border-stone-300 rounded-xl bg-white"
                  >
                    {AD_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Target Page</label>
                  <select
                    value={form.targetPage}
                    onChange={(e) => setForm({ ...form, targetPage: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-xl bg-white"
                  >
                    {TARGET_PAGES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">
                    Display Position
                  </label>
                  <select
                    value={form.position}
                    onChange={(e) => setForm({ ...form, position: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-xl bg-white"
                  >
                    {DISPLAY_POSITIONS.map((pos) => (
                      <option key={pos} value={pos}>
                        {pos}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Start Date</label>
                  <input
                    type="datetime-local"
                    value={form.startDate}
                    onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                    className="w-full px-2.5 py-2 border border-stone-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">End Date</label>
                  <input
                    type="datetime-local"
                    value={form.endDate}
                    onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                    className="w-full px-2.5 py-2 border border-stone-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Priority</label>
                  <input
                    type="number"
                    value={form.priority}
                    onChange={(e) => setForm({ ...form, priority: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">Status</label>
                  <select
                    value={form.status}
                    onChange={(e) => setForm({ ...form, status: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-xl bg-white"
                  >
                    {AD_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Offers & Discounts Integration */}
              <div className="rounded-2xl bg-[#FAF8F5] border border-amber-200/80 p-4 space-y-3">
                <p className="font-bold text-[#8B1E3F] uppercase tracking-wider">
                  Offers &amp; Discounts Integration
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold text-stone-700 mb-1">
                      Promotion Type
                    </label>
                    <select
                      value={form.promotionType}
                      onChange={(e) =>
                        setForm({ ...form, promotionType: e.target.value })
                      }
                      className="w-full px-3 py-2 border border-stone-300 rounded-xl bg-white"
                    >
                      {PROMOTION_TYPES.map((pt) => (
                        <option key={pt} value={pt}>
                          {pt}
                        </option>
                      ))}
                    </select>
                  </div>

                  {['Existing Coupon', 'Existing Offer'].includes(form.promotionType) && (
                    <div>
                      <label className="block font-semibold text-stone-700 mb-1">
                        Select Existing Coupon / Offer
                      </label>
                      <select
                        value={form.couponId}
                        onChange={(e) => handleCouponSelect(e.target.value)}
                        className="w-full px-3 py-2 border border-stone-300 rounded-xl bg-white"
                      >
                        <option value="">-- Choose Coupon --</option>
                        {coupons.map((c) => (
                          <option key={c._id} value={c._id}>
                            {c.code} — {c.title || `${c.discountValue}${c.discountType === 'percentage' ? '%' : '₹'} off`}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {form.promotionType === 'Product Discount' && (
                    <div>
                      <label className="block font-semibold text-stone-700 mb-1">
                        Select Product
                      </label>
                      <select
                        value={form.productId}
                        onChange={(e) => handleProductSelect(e.target.value)}
                        className="w-full px-3 py-2 border border-stone-300 rounded-xl bg-white"
                      >
                        <option value="">-- Choose Product --</option>
                        {products.map((p) => (
                          <option key={p._id} value={p._id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {form.promotionType === 'Category Discount' && (
                    <div>
                      <label className="block font-semibold text-stone-700 mb-1">
                        Select Category
                      </label>
                      <select
                        value={form.categoryId}
                        onChange={(e) => handleCategorySelect(e.target.value)}
                        className="w-full px-3 py-2 border border-stone-300 rounded-xl bg-white"
                      >
                        <option value="">-- Choose Category --</option>
                        {categories.map((cat) => (
                          <option key={cat._id} value={cat._id}>
                            {cat.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">
                    CTA Button Text
                  </label>
                  <input
                    type="text"
                    value={form.ctaText}
                    onChange={(e) => setForm({ ...form, ctaText: e.target.value })}
                    className="w-full px-3 py-2 border border-stone-300 rounded-xl"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">
                    Destination URL *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.destinationUrl}
                    onChange={(e) => setForm({ ...form, destinationUrl: e.target.value })}
                    placeholder="/shop"
                    className="w-full px-3 py-2 border border-stone-300 rounded-xl"
                  />
                </div>
                {form.position === 'Popup' && (
                  <div>
                    <label className="block font-semibold text-stone-700 mb-1">
                      Popup Frequency
                    </label>
                    <select
                      value={form.popupFrequency}
                      onChange={(e) =>
                        setForm({ ...form, popupFrequency: e.target.value })
                      }
                      className="w-full px-3 py-2 border border-stone-300 rounded-xl bg-white"
                    >
                      <option value="once_per_session">Once per session</option>
                      <option value="once_per_day">Once per day</option>
                      <option value="always">Every visit</option>
                    </select>
                  </div>
                )}
              </div>

              <div>
                <label className="block font-semibold text-stone-700 mb-1">
                  Banner Display Mode
                </label>
                <select
                  value={form.displayMode}
                  onChange={(e) => setForm({ ...form, displayMode: e.target.value })}
                  className="w-full px-3 py-2 border border-stone-300 rounded-xl bg-white"
                >
                  <option value="image-with-overlay">
                    Image + Text Overlay Mode (show title, description &amp; CTA panel)
                  </option>
                  <option value="image-only">
                    Image-only Creative Mode (uploaded artwork has its own text/CTA; clickable banner)
                  </option>
                </select>
                <p className="text-[11px] text-stone-500 mt-1">
                  Choose Image-only Creative Mode when your uploaded banner already includes title, description, or Shop Now CTA.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-semibold text-stone-700 mb-1">
                    Desktop Banner Image (Cloudinary)
                  </label>
                  <label className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border-2 border-dashed border-amber-300 bg-[#FAF8F5] cursor-pointer text-[#8B1E3F] font-semibold">
                    <Upload className="w-4 h-4" />
                    Upload Desktop Banner
                    <input
                      type="file"
                      accept="image/jpeg,image/jpg,image/png,image/webp"
                      onChange={(e) => handleFilePick('desktop', e)}
                      className="hidden"
                    />
                  </label>
                  {desktopPreview && (
                    <img
                      src={desktopPreview}
                      alt="Desktop preview"
                      className="mt-2 h-24 w-full object-cover rounded-xl border"
                    />
                  )}
                </div>

                <div>
                  <label className="block font-semibold text-stone-700 mb-1">
                    Mobile Banner Image (Cloudinary)
                  </label>
                  <label className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border-2 border-dashed border-amber-300 bg-[#FAF8F5] cursor-pointer text-[#8B1E3F] font-semibold">
                    <Upload className="w-4 h-4" />
                    Upload Mobile Banner
                    <input
                      type="file"
                      accept="image/jpeg,image/jpg,image/png,image/webp"
                      onChange={(e) => handleFilePick('mobile', e)}
                      className="hidden"
                    />
                  </label>
                  {mobilePreview && (
                    <img
                      src={mobilePreview}
                      alt="Mobile preview"
                      className="mt-2 h-24 w-full object-cover rounded-xl border"
                    />
                  )}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-full border border-stone-300 font-semibold text-stone-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-6 py-2 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] text-white font-semibold"
                >
                  {saving ? 'Saving...' : editingId ? 'Update Advertisement' : 'Create Advertisement'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Preview Modal */}
      {previewAd && (
        <div
          onClick={() => setPreviewAd(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-2xl w-full p-6 border border-amber-200 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b pb-3">
              <h3 className="font-display text-lg font-bold text-[#8B1E3F]">
                Preview: {previewAd.title}
              </h3>
              <button type="button" onClick={() => setPreviewAd(null)}>
                <X className="w-5 h-5" />
              </button>
            </div>
            {(previewAd.desktopImage || previewAd.mobileImage) && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {previewAd.desktopImage && (
                  <div className="bg-[#FAF8F5] rounded-2xl border border-[#FCE4EC] p-2.5 flex flex-col items-center">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8B1E3F] mb-1.5">
                      Desktop Preview
                    </span>
                    <img
                      src={resolveImageUrl(previewAd.desktopImage)}
                      alt={`${previewAd.title} desktop`}
                      className="max-w-full max-h-64 w-auto h-auto object-contain object-center mx-auto rounded-xl"
                    />
                  </div>
                )}
                {previewAd.mobileImage && (
                  <div className="bg-[#FAF8F5] rounded-2xl border border-[#FCE4EC] p-2.5 flex flex-col items-center">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8B1E3F] mb-1.5">
                      Mobile / Tablet Preview
                    </span>
                    <img
                      src={resolveImageUrl(previewAd.mobileImage)}
                      alt={`${previewAd.title} mobile`}
                      className="max-w-full max-h-64 w-auto h-auto object-contain object-center mx-auto rounded-xl"
                    />
                  </div>
                )}
              </div>
            )}
            <div className="space-y-1">
              <p className="font-bold text-stone-900">{previewAd.title}</p>
              <p className="text-xs text-stone-600">{previewAd.description}</p>
              {previewAd.couponId?.code && (
                <span className="inline-block mt-1 px-3 py-1 rounded-full bg-[#FCE4EC] text-[#8B1E3F] text-xs font-bold">
                  Use Code: {previewAd.couponId.code}
                </span>
              )}
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
