import { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Home,
  ArrowUp,
  ArrowDown,
  Save,
  Eye,
  Trash2,
  Plus,
  Upload,
  Loader2,
  Image as ImageIcon,
} from 'lucide-react';
import AdminLayout from '../components/AdminLayout';
import AdminRefreshButton from '../components/AdminRefreshButton';
import ProductCard from '../components/ProductCard';
import api, { getErrorMessage } from '../utils/api';
import { useToast } from '../context/ToastContext';
import { formatINR, getMinMaxPrice, resolveImageUrl } from '../utils/formatters';
import { DEFAULT_HOMEPAGE_SECTIONS } from '../utils/homepageSections';

const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;

const mergeHomepageSections = (incoming = {}) => ({
  trendingLooks: {
    ...DEFAULT_HOMEPAGE_SECTIONS.trendingLooks,
    ...(incoming.trendingLooks || {}),
    cards:
      Array.isArray(incoming.trendingLooks?.cards) && incoming.trendingLooks.cards.length > 0
        ? incoming.trendingLooks.cards
        : DEFAULT_HOMEPAGE_SECTIONS.trendingLooks.cards,
  },
  littleLooks: {
    ...DEFAULT_HOMEPAGE_SECTIONS.littleLooks,
    ...(incoming.littleLooks || {}),
    cards:
      Array.isArray(incoming.littleLooks?.cards) && incoming.littleLooks.cards.length > 0
        ? incoming.littleLooks.cards
        : DEFAULT_HOMEPAGE_SECTIONS.littleLooks.cards,
  },
});

export default function AdminHomepageProductsPage() {
  const { showToast } = useToast();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState('all'); // all | selected | unselected
  const [showPreview, setShowPreview] = useState(false);
  const [activeTab, setActiveTab] = useState('products'); // products | sections
  const [sectionsConfig, setSectionsConfig] = useState(DEFAULT_HOMEPAGE_SECTIONS);
  const [savingSections, setSavingSections] = useState(false);
  const [uploadingKey, setUploadingKey] = useState('');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);

  const loadProducts = async ({ isManual = false } = {}) => {
    if (isManual && refreshing) return;
    if (isManual) setRefreshing(true);
    else if (products.length === 0) setLoading(true);
    try {
      const [prodsRes, settingsRes] = await Promise.all([
        api.get('/products?includeInactive=true'),
        api.get('/admin/settings').catch(() => null),
      ]);
      const data = prodsRes.data;
      const list = Array.isArray(data) ? data : data?.products || [];
      setProducts(
        list.map((p) => ({
          ...p,
          showOnHomepage: Boolean(p.showOnHomepage),
          homepageOrder: Number(p.homepageOrder) || 0,
        }))
      );
      if (settingsRes?.data?.settings?.homepageSections) {
        setSectionsConfig(mergeHomepageSections(settingsRes.data.settings.homepageSections));
      }
      setLastUpdated(new Date());
      if (isManual) showToast('Homepage products refreshed');
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load products'), 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadProducts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isProductActive = (prod) =>
    prod.isActive !== false && (prod.status === 'Active' || !prod.status);

  const selectedHomepageProducts = useMemo(() => {
    return products
      .filter((p) => p.showOnHomepage && isProductActive(p))
      .sort((a, b) => (a.homepageOrder || 0) - (b.homepageOrder || 0));
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (filterMode === 'selected' && !p.showOnHomepage) return false;
      if (filterMode === 'unselected' && p.showOnHomepage) return false;
      if (!q) return true;
      return (
        (p.name || '').toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q)
      );
    });
  }, [products, search, filterMode]);

  const toggleHomepage = (prod) => {
    if (!prod.showOnHomepage && !isProductActive(prod)) {
      showToast('Only Active products can be displayed on the homepage', 'error');
      return;
    }
    const nextOrder =
      !prod.showOnHomepage && (!prod.homepageOrder || prod.homepageOrder === 0)
        ? selectedHomepageProducts.length + 1
        : prod.homepageOrder;

    setProducts((prev) =>
      prev.map((p) =>
        p._id === prod._id
          ? { ...p, showOnHomepage: !p.showOnHomepage, homepageOrder: nextOrder }
          : p
      )
    );
  };

  const updateOrderValue = (productId, rawValue) => {
    const parsed = rawValue === '' ? 0 : Math.max(0, Number(rawValue) || 0);
    setProducts((prev) =>
      prev.map((p) => (p._id === productId ? { ...p, homepageOrder: parsed } : p))
    );
  };

  const moveSelectedProduct = (productId, direction) => {
    const ordered = [...selectedHomepageProducts];
    const idx = ordered.findIndex((p) => p._id === productId);
    const swapIdx = idx + direction;
    if (idx < 0 || swapIdx < 0 || swapIdx >= ordered.length) return;

    const [moved] = ordered.splice(idx, 1);
    ordered.splice(swapIdx, 0, moved);

    const orderMap = new Map(ordered.map((p, i) => [p._id, i + 1]));
    setProducts((prev) =>
      prev.map((p) =>
        orderMap.has(p._id) ? { ...p, homepageOrder: orderMap.get(p._id) } : p
      )
    );
  };

  const handleSaveChanges = async () => {
    setSaving(true);
    try {
      const items = products.map((p) => ({
        productId: p._id,
        showOnHomepage: Boolean(p.showOnHomepage && isProductActive(p)),
        homepageOrder: Number(p.homepageOrder) || 0,
      }));
      await api.put('/products/homepage', { items });
      showToast('Homepage products updated successfully');
      await loadProducts();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to save homepage products'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const updateSectionField = (sectionKey, field, value) => {
    setSectionsConfig((prev) => ({
      ...prev,
      [sectionKey]: {
        ...prev[sectionKey],
        [field]: value,
      },
    }));
  };

  const updateSectionCard = (sectionKey, idx, field, value) => {
    setSectionsConfig((prev) => {
      const nextCards = [...(prev[sectionKey]?.cards || [])];
      nextCards[idx] = { ...nextCards[idx], [field]: value };
      return {
        ...prev,
        [sectionKey]: {
          ...prev[sectionKey],
          cards: nextCards,
        },
      };
    });
  };

  const persistSectionsConfig = async (nextConfig, toastMsg = 'Homepage editorial sections saved!') => {
    setSavingSections(true);
    try {
      const { data } = await api.put('/admin/settings', { homepageSections: nextConfig });
      const saved = data?.settings?.homepageSections
        ? mergeHomepageSections(data.settings.homepageSections)
        : nextConfig;
      setSectionsConfig(saved);
      window.dispatchEvent(
        new CustomEvent('swara:store-config-updated', { detail: data?.settings || { homepageSections: saved } })
      );
      if (toastMsg) showToast(toastMsg);
      return saved;
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to save sections'), 'error');
      return null;
    } finally {
      setSavingSections(false);
    }
  };

  const handleSaveSections = async () => {
    await persistSectionsConfig(sectionsConfig);
  };

  const validateImageFile = (file) => {
    if (!file) return 'No file selected';
    const typeOk = ALLOWED_IMAGE_TYPES.includes(file.type);
    const extOk = /\.(jpg|jpeg|png|webp)$/i.test(file.name || '');
    if (!typeOk && !extOk) {
      return 'Only JPG, JPEG, PNG, or WEBP images are allowed';
    }
    if (file.size > MAX_IMAGE_SIZE_BYTES) {
      return `"${file.name}" exceeds the 5MB size limit`;
    }
    return null;
  };

  const handleCardImageUpload = async (secKey, idx, e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const errMsg = validateImageFile(file);
    if (errMsg) {
      showToast(errMsg, 'error');
      return;
    }

    const key = `${secKey}-${idx}`;
    setUploadingKey(key);
    setUploadProgress(0);
    const oldPublicId = sectionsConfig[secKey]?.cards?.[idx]?.imagePublicId || '';

    try {
      const fd = new FormData();
      fd.append('images', file);
      const { data } = await api.post('/products/upload', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (evt) => {
          if (evt.total) {
            setUploadProgress(Math.round((evt.loaded * 100) / evt.total));
          }
        },
      });
      const uploaded = data?.images?.[0];
      if (!uploaded?.url) {
        throw new Error('Upload completed without a valid image URL');
      }

      const nextCards = [...(sectionsConfig[secKey]?.cards || [])];
      nextCards[idx] = {
        ...nextCards[idx],
        image: uploaded.url,
        imagePublicId: uploaded.public_id || '',
      };
      const nextConfig = {
        ...sectionsConfig,
        [secKey]: {
          ...sectionsConfig[secKey],
          cards: nextCards,
        },
      };

      const saved = await persistSectionsConfig(
        nextConfig,
        `Card ${idx + 1} image uploaded & saved!`
      );
      if (saved && oldPublicId && oldPublicId !== uploaded.public_id) {
        api.delete('/products/upload', { data: { public_id: oldPublicId } }).catch(() => {});
      }
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to upload image'), 'error');
    } finally {
      setUploadingKey('');
      setUploadProgress(0);
    }
  };

  const handleBulkCardImageUpload = async (secKey, e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const cards = sectionsConfig[secKey]?.cards || [];
    const selected = files.slice(0, cards.length);
    for (const f of selected) {
      const errMsg = validateImageFile(f);
      if (errMsg) {
        showToast(errMsg, 'error');
        return;
      }
    }

    setUploadingKey(`${secKey}-bulk`);
    setUploadProgress(0);
    try {
      const fd = new FormData();
      selected.forEach((f) => fd.append('images', f));
      const { data } = await api.post('/products/upload', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (evt) => {
          if (evt.total) {
            setUploadProgress(Math.round((evt.loaded * 100) / evt.total));
          }
        },
      });
      const uploadedList = data?.images || [];
      if (uploadedList.length === 0) {
        throw new Error('No images returned from server');
      }

      const oldIds = [];
      const nextCards = [...cards];
      uploadedList.forEach((up, i) => {
        if (nextCards[i] && up?.url) {
          if (nextCards[i].imagePublicId && nextCards[i].imagePublicId !== up.public_id) {
            oldIds.push(nextCards[i].imagePublicId);
          }
          nextCards[i] = {
            ...nextCards[i],
            image: up.url,
            imagePublicId: up.public_id || '',
          };
        }
      });

      const nextConfig = {
        ...sectionsConfig,
        [secKey]: {
          ...sectionsConfig[secKey],
          cards: nextCards,
        },
      };

      const saved = await persistSectionsConfig(
        nextConfig,
        `${uploadedList.length} card image(s) uploaded & saved!`
      );
      if (saved) {
        oldIds.forEach((pid) => {
          api.delete('/products/upload', { data: { public_id: pid } }).catch(() => {});
        });
      }
    } catch (err) {
      showToast(getErrorMessage(err, 'Bulk image upload failed'), 'error');
    } finally {
      setUploadingKey('');
      setUploadProgress(0);
    }
  };

  return (
    <AdminLayout
      title="Homepage Products Manager"
      subtitle="Select active products, manage display order, and customize homepage sections"
      actions={
        <AdminRefreshButton
          onRefresh={() => loadProducts({ isManual: true })}
          refreshing={refreshing}
          lastUpdated={lastUpdated}
        />
      }
    >
      <div className="flex flex-wrap gap-2 mb-5">
        <button
          type="button"
          onClick={() => setActiveTab('products')}
          className={`px-4 py-2 rounded-full text-xs font-semibold border ${
            activeTab === 'products'
              ? 'bg-[#8B1E3F] text-white border-[#8B1E3F]'
              : 'bg-white text-stone-700 border-stone-200'
          }`}
        >
          Homepage Products
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('sections')}
          className={`px-4 py-2 rounded-full text-xs font-semibold border ${
            activeTab === 'sections'
              ? 'bg-[#8B1E3F] text-white border-[#8B1E3F]'
              : 'bg-white text-stone-700 border-stone-200'
          }`}
        >
          Trending &amp; Care Sections
        </button>
      </div>

      {activeTab === 'sections' ? (
        <div className="space-y-6">
          {['trendingLooks', 'littleLooks'].map((secKey) => {
            const sec = sectionsConfig[secKey] || {};
            return (
              <div key={secKey} className="bg-white rounded-2xl border border-amber-200/80 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-stone-100 pb-3">
                  <div>
                    <h2 className="font-display text-lg font-bold text-[#8B1E3F]">
                      {sec.title || secKey}
                    </h2>
                    <p className="text-xs text-stone-500">
                      Customize heading, images, button text, links, and visibility
                    </p>
                  </div>
                  <div className="flex items-center gap-4">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-50 hover:bg-amber-100 border border-amber-300 text-[#8B1E3F] text-xs font-semibold cursor-pointer transition-colors">
                      {uploadingKey === `${secKey}-bulk` ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          Uploading {uploadProgress}%
                        </>
                      ) : (
                        <>
                          <Upload className="w-3.5 h-3.5" />
                          Upload Multiple Images
                        </>
                      )}
                      <input
                        type="file"
                        multiple
                        accept="image/jpeg,image/jpg,image/png,image/webp"
                        disabled={Boolean(uploadingKey)}
                        onChange={(e) => handleBulkCardImageUpload(secKey, e)}
                        className="hidden"
                      />
                    </label>
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-stone-700">
                      Order:
                      <input
                        type="number"
                        value={sec.sortOrder ?? 1}
                        onChange={(e) =>
                          updateSectionField(secKey, 'sortOrder', Number(e.target.value))
                        }
                        className="w-16 px-2 py-1 border rounded-lg text-xs"
                      />
                    </label>
                    <label className="inline-flex items-center gap-2 text-xs font-semibold text-stone-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={sec.enabled !== false}
                        onChange={(e) =>
                          updateSectionField(secKey, 'enabled', e.target.checked)
                        }
                        className="rounded accent-[#8B1E3F]"
                      />
                      Enabled
                    </label>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-stone-600 mb-1">
                      Section Heading
                    </label>
                    <input
                      type="text"
                      value={sec.title || ''}
                      onChange={(e) => updateSectionField(secKey, 'title', e.target.value)}
                      className="w-full px-3 py-2 text-sm border rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-600 mb-1">
                      Subtitle
                    </label>
                    <input
                      type="text"
                      value={sec.subtitle || ''}
                      onChange={(e) => updateSectionField(secKey, 'subtitle', e.target.value)}
                      className="w-full px-3 py-2 text-sm border rounded-xl"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {(sec.cards || []).map((card, idx) => (
                    <div
                      key={card.id || idx}
                      className="p-3.5 rounded-xl border border-stone-200 bg-[#FAF8F5] space-y-2"
                    >
                      <p className="text-xs font-bold text-[#8B1E3F]">Card {idx + 1}</p>
                      <input
                        type="text"
                        value={card.title || ''}
                        onChange={(e) => updateSectionCard(secKey, idx, 'title', e.target.value)}
                        placeholder="Card Title"
                        className="w-full px-2.5 py-1.5 text-xs bg-white border rounded-lg"
                      />
                      <input
                        type="text"
                        value={card.description || ''}
                        onChange={(e) =>
                          updateSectionCard(secKey, idx, 'description', e.target.value)
                        }
                        placeholder="Description"
                        className="w-full px-2.5 py-1.5 text-xs bg-white border rounded-lg"
                      />
                      <div className="space-y-1.5">
                        <div className="relative h-36 rounded-lg overflow-hidden bg-white border border-stone-200 flex items-center justify-center">
                          {card.image ? (
                            <img
                              src={resolveImageUrl(card.image)}
                              alt={card.title || `Card ${idx + 1}`}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="flex flex-col items-center text-stone-400 text-[11px]">
                              <ImageIcon className="w-5 h-5 mb-1" />
                              No image
                            </div>
                          )}
                          {uploadingKey === `${secKey}-${idx}` && (
                            <div className="absolute inset-0 bg-black/60 text-white flex flex-col items-center justify-center text-xs font-semibold">
                              <Loader2 className="w-5 h-5 animate-spin mb-1" />
                              Uploading {uploadProgress}%
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <label className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#8B1E3F] hover:bg-[#6E1631] text-white text-[11px] font-semibold cursor-pointer transition-colors">
                            <Upload className="w-3.5 h-3.5" />
                            {card.image ? 'Replace Image' : 'Upload Image'}
                            <input
                              type="file"
                              accept="image/jpeg,image/jpg,image/png,image/webp"
                              disabled={Boolean(uploadingKey)}
                              onChange={(e) => handleCardImageUpload(secKey, idx, e)}
                              className="hidden"
                            />
                          </label>
                        </div>
                        <input
                          type="text"
                          value={card.image || ''}
                          onChange={(e) => updateSectionCard(secKey, idx, 'image', e.target.value)}
                          placeholder="Or paste Image URL (/uploads/... or https://...)"
                          className="w-full px-2.5 py-1.5 text-xs bg-white border rounded-lg"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={card.buttonText || ''}
                          onChange={(e) =>
                            updateSectionCard(secKey, idx, 'buttonText', e.target.value)
                          }
                          placeholder="Button Text"
                          className="w-full px-2.5 py-1.5 text-xs bg-white border rounded-lg"
                        />
                        <input
                          type="text"
                          value={card.link || ''}
                          onChange={(e) => updateSectionCard(secKey, idx, 'link', e.target.value)}
                          placeholder="Destination Link"
                          className="w-full px-2.5 py-1.5 text-xs bg-white border rounded-lg"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}

          <div className="flex justify-end">
            <button
              type="button"
              disabled={savingSections}
              onClick={handleSaveSections}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] text-white text-sm font-semibold disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              {savingSections ? 'Saving Sections...' : 'Save Homepage Sections'}
            </button>
          </div>
        </div>
      ) : (
        <>
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 mb-5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 sm:w-72">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by product name or SKU..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-stone-300 rounded-xl focus:outline-none focus:border-[#8B1E3F]"
            />
          </div>

          <div className="inline-flex rounded-xl border border-stone-200 bg-white p-1 text-xs font-semibold">
            {[
              { key: 'all', label: `All (${products.length})` },
              {
                key: 'selected',
                label: `On Homepage (${selectedHomepageProducts.length})`,
              },
              {
                key: 'unselected',
                label: `Not Selected (${
                  products.filter((p) => !p.showOnHomepage).length
                })`,
              },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilterMode(tab.key)}
                className={`px-3 py-1.5 rounded-lg transition-colors ${
                  filterMode === tab.key
                    ? 'bg-[#8B1E3F] text-white'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setShowPreview((v) => !v)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full border border-[#8B1E3F] text-[#8B1E3F] hover:bg-rose-50 text-sm font-semibold transition-colors"
          >
            <Eye className="w-4 h-4" />
            {showPreview ? 'Hide Preview' : `Preview (${selectedHomepageProducts.length})`}
          </button>

          <button
            type="button"
            disabled={saving || loading}
            onClick={handleSaveChanges}
            className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] text-white text-sm font-semibold shadow-sm transition-colors disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Saving...' : 'Save Homepage Order'}
          </button>
        </div>
      </div>

      {selectedHomepageProducts.length > 0 && (
        <div className="bg-white rounded-2xl border border-amber-200/80 p-4 sm:p-5 mb-6 shadow-sm">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <Home className="w-4 h-4 text-[#8B1E3F]" />
              <h2 className="font-display text-base sm:text-lg font-bold text-stone-900">
                Selected Homepage Products ({selectedHomepageProducts.length})
              </h2>
            </div>
            <span className="text-xs text-stone-500">
              Displayed in ascending order on the Home Page
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {selectedHomepageProducts.map((prod, idx) => {
              const { min } = getMinMaxPrice(prod.variants || []);
              return (
                <div
                  key={prod._id}
                  className="flex items-center justify-between gap-3 p-2.5 rounded-xl border border-stone-200 bg-[#FAF8F5]"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="w-6 h-6 rounded-full bg-[#8B1E3F] text-white text-xs font-bold flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>
                    {prod.images?.[0]?.url && (
                      <img
                        src={resolveImageUrl(prod.images[0].url)}
                        alt={prod.name}
                        className="w-10 h-12 rounded-lg object-cover border border-stone-200 shrink-0"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-stone-900 truncate">
                        {prod.name}
                      </p>
                      <p className="text-[11px] text-stone-500">
                        {prod.sku ? `${prod.sku} • ` : ''}
                        {formatINR(min)}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveSelectedProduct(prod._id, -1)}
                      className="p-1.5 rounded-lg bg-white border border-stone-200 text-stone-700 hover:bg-stone-100 disabled:opacity-30"
                      title="Move up"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === selectedHomepageProducts.length - 1}
                      onClick={() => moveSelectedProduct(prod._id, 1)}
                      className="p-1.5 rounded-lg bg-white border border-stone-200 text-stone-700 hover:bg-stone-100 disabled:opacity-30"
                      title="Move down"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleHomepage(prod)}
                      className="p-1.5 rounded-lg bg-red-50 border border-red-200 text-red-700 hover:bg-red-100"
                      title="Remove from homepage (keeps in Shop All)"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {showPreview && (
        <div className="bg-white rounded-2xl border border-stone-200 p-4 sm:p-6 mb-6 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-display text-lg font-bold text-[#8B1E3F]">
                Home Page Preview
              </h2>
              <p className="text-xs text-stone-500">
                Live preview of active products currently selected for the Home Page
              </p>
            </div>
          </div>
          {selectedHomepageProducts.length === 0 ? (
            <p className="text-sm text-stone-500 py-6 text-center">
              No active products selected for the Home Page yet.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {selectedHomepageProducts.map((product) => (
                <ProductCard key={product._id} product={product} />
              ))}
            </div>
          )}
        </div>
      )}

      {loading ? (
        <div className="bg-white rounded-2xl p-8 border animate-pulse h-64" />
      ) : filteredProducts.length === 0 ? (
        <div className="bg-white rounded-2xl p-10 text-center border border-stone-200">
          <p className="text-sm text-stone-600">
            No products match your search or filter.
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-[#FAF8F5] text-stone-600 text-xs uppercase border-b border-stone-200">
                <tr>
                  <th className="px-4 py-3 font-semibold">Product</th>
                  <th className="px-4 py-3 font-semibold">Category</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold">Display Order</th>
                  <th className="px-4 py-3 font-semibold text-right">
                    Homepage Visibility
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filteredProducts.map((prod) => {
                  const active = isProductActive(prod);
                  const statusLabel =
                    prod.status || (prod.isActive ? 'Active' : 'Draft');
                  return (
                    <tr key={prod._id} className="hover:bg-amber-50/30">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          {prod.images?.[0]?.url && (
                            <img
                              src={resolveImageUrl(prod.images[0].url)}
                              alt={prod.name}
                              className="w-11 h-13 rounded-lg object-cover border border-stone-200 shrink-0"
                            />
                          )}
                          <div>
                            <p className="font-semibold text-stone-900">{prod.name}</p>
                            {prod.sku && (
                              <p className="text-[11px] text-stone-500">
                                SKU: {prod.sku}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-xs font-medium text-stone-700">
                        {prod.category}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-flex px-2.5 py-1 rounded-full text-xs font-semibold ${
                            active
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-stone-200 text-stone-700'
                          }`}
                        >
                          {statusLabel}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <input
                          type="number"
                          min="0"
                          disabled={!prod.showOnHomepage || !active}
                          value={prod.homepageOrder ?? 0}
                          onChange={(e) => updateOrderValue(prod._id, e.target.value)}
                          className="w-20 px-2.5 py-1.5 text-xs border border-stone-300 rounded-lg bg-white disabled:bg-stone-100 disabled:text-stone-400"
                        />
                      </td>
                      <td className="px-4 py-3 text-right">
                        {prod.showOnHomepage && active ? (
                          <button
                            type="button"
                            onClick={() => toggleHomepage(prod)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-semibold transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Remove from Homepage
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!active}
                            onClick={() => toggleHomepage(prod)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] text-white text-xs font-semibold transition-colors disabled:bg-stone-200 disabled:text-stone-500 disabled:cursor-not-allowed"
                            title={
                              active
                                ? 'Show on Homepage'
                                : 'Only Active products can appear on Homepage'
                            }
                          >
                            <Plus className="w-3.5 h-3.5" />
                            Show on Homepage
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
        </>
      )}
    </AdminLayout>
  );
}
