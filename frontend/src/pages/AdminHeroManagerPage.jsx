import { useEffect, useState } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  ArrowUp,
  ArrowDown,
  Upload,
  Monitor,
  Smartphone,
  Save,
  X,
  Copy,
  Eye,
  Image as ImageIcon,
} from 'lucide-react';
import AdminLayout from '../components/AdminLayout';
import AdminRefreshButton from '../components/AdminRefreshButton';
import HeroBannerSlider from '../components/HeroBannerSlider';
import api, { getErrorMessage } from '../utils/api';
import { useToast } from '../context/ToastContext';
import { formatDateDDMMYYYY, resolveImageUrl } from '../utils/formatters';

const EMPTY_BANNER = {
  title: 'Handcrafted Chaniya Cholis for Little',
  highlightedText: 'Festive Stars',
  subtitle: 'Navratri & Wedding Collection 2026',
  description:
    'Designed by our family studio in Gujarat with authentic mirror work, Gamthi embroidery, and ultra-soft cotton lining so kids twirl comfortably from 1 to 12 years.',
  buttonText: 'Shop Navratri Collection',
  buttonUrl: '/shop?category=Navratri+Special',
  secondaryButtonText: 'Explore Wedding Wear',
  secondaryButtonUrl: '/shop?category=Wedding+%26+Festive',
  desktopImage: '/uploads/samples/coord-magenta-1.jpg',
  mobileImage: '/uploads/samples/coord-magenta-1.jpg',
  productImageBadge: 'Family Store Promise',
  productImageCaption: 'Cash on Delivery & WhatsApp Sizing Help',
  offerCard1Eyebrow: 'Pure Comfort',
  offerCard1Title: '100% Cotton Inner',
  offerCard1Body: 'Zero itch lining gentle on delicate skin for long Garba nights.',
  offerCard2Eyebrow: 'Age-Wise Fit',
  offerCard2Title: '1 to 12 Yrs',
  offerCard2Body: 'Adjustable drawstring waist & exact lehenga lengths in inches.',
  headingColor: '#FFFBEB',
  subtitleColor: '#FDE68A',
  descriptionColor: '#FEF3C7',
  accentColor: '#FCD34D',
  bgColor: '#8B1E3F',
  textAlign: 'left',
  verticalPosition: 'center',
  imagePosition: 'center',
  overlayColor: '#4A0E20',
  overlayOpacity: 0.25,
  autoplay: true,
  isActive: true,
  sortOrder: 0,
  startDate: '',
  endDate: '',
};

export default function AdminHeroManagerPage() {
  const { showToast } = useToast();
  const [banners, setBanners] = useState([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [previewBanner, setPreviewBanner] = useState(null);
  const [form, setForm] = useState(EMPTY_BANNER);
  const [desktopFile, setDesktopFile] = useState(null);
  const [mobileFile, setMobileFile] = useState(null);
  const [desktopPreview, setDesktopPreview] = useState('');
  const [mobilePreview, setMobilePreview] = useState('');
  const [previewDevice, setPreviewDevice] = useState('desktop');
  const [uploadProgress, setUploadProgress] = useState(0);
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);

  const loadBanners = async ({ isManual = false } = {}) => {
    if (isManual && refreshing) return;
    if (isManual) setRefreshing(true);
    else if (banners.length === 0) setLoading(true);
    try {
      const { data } = await api.get('/hero-banners/admin');
      setBanners(data.banners || []);
      setLastUpdated(new Date());
      if (isManual) showToast('Hero banners refreshed');
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load hero banners'), 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadBanners();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const clearPreviews = () => {
    if (desktopPreview) URL.revokeObjectURL(desktopPreview);
    if (mobilePreview) URL.revokeObjectURL(mobilePreview);
    setDesktopFile(null);
    setMobileFile(null);
    setDesktopPreview('');
    setMobilePreview('');
    setUploadProgress(0);
  };

  const openCreate = () => {
    clearPreviews();
    setEditingId(null);
    setForm({ ...EMPTY_BANNER, sortOrder: banners.length + 1 });
    setEditorOpen(true);
  };

  const openEdit = (b) => {
    clearPreviews();
    setEditingId(b._id);
    setForm({
      title: b.title || '',
      highlightedText: b.highlightedText || '',
      subtitle: b.subtitle || '',
      description: b.description || '',
      buttonText: b.buttonText || 'Shop Now',
      buttonUrl: b.buttonUrl || '/shop',
      secondaryButtonText: b.secondaryButtonText || '',
      secondaryButtonUrl: b.secondaryButtonUrl || '',
      desktopImage: b.desktopImage || '',
      mobileImage: b.mobileImage || '',
      productImageBadge: b.productImageBadge || '',
      productImageCaption: b.productImageCaption || '',
      offerCard1Eyebrow: b.offerCard1Eyebrow || '',
      offerCard1Title: b.offerCard1Title || '',
      offerCard1Body: b.offerCard1Body || '',
      offerCard2Eyebrow: b.offerCard2Eyebrow || '',
      offerCard2Title: b.offerCard2Title || '',
      offerCard2Body: b.offerCard2Body || '',
      headingColor: b.headingColor || '#FFFBEB',
      subtitleColor: b.subtitleColor || '#FDE68A',
      descriptionColor: b.descriptionColor || '#FEF3C7',
      accentColor: b.accentColor || '#FCD34D',
      bgColor: b.bgColor || '#8B1E3F',
      textAlign: b.textAlign || 'left',
      verticalPosition: b.verticalPosition || 'center',
      imagePosition: b.imagePosition || 'center',
      overlayColor: b.overlayColor || '#4A0E20',
      overlayOpacity: b.overlayOpacity ?? 0.25,
      autoplay: b.autoplay !== false,
      isActive: b.isActive !== false,
      sortOrder: b.sortOrder ?? 0,
      startDate: b.startDate ? String(b.startDate).slice(0, 10) : '',
      endDate: b.endDate ? String(b.endDate).slice(0, 10) : '',
    });
    setEditorOpen(true);
  };

  const handleCancel = () => {
    clearPreviews();
    setEditorOpen(false);
    setEditingId(null);
  };

  const handleFileSelect = (target, e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (
      !['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(file.type) ||
      file.size > 5 * 1024 * 1024
    ) {
      showToast('Only JPG, PNG, or WEBP images up to 5MB are allowed', 'error');
      return;
    }
    const url = URL.createObjectURL(file);
    if (target === 'desktop') {
      if (desktopPreview) URL.revokeObjectURL(desktopPreview);
      setDesktopFile(file);
      setDesktopPreview(url);
    } else {
      if (mobilePreview) URL.revokeObjectURL(mobilePreview);
      setMobileFile(file);
      setMobilePreview(url);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) {
      showToast('Main heading is required', 'error');
      return;
    }
    if (form.startDate && form.endDate && form.startDate > form.endDate) {
      showToast('End date must be after start date', 'error');
      return;
    }

    setSaving(true);
    setUploadProgress(0);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => {
        if (v !== undefined && v !== null) fd.append(k, String(v));
      });
      if (desktopFile) fd.append('desktopImage', desktopFile);
      if (mobileFile) fd.append('mobileImage', mobileFile);

      const config = {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (evt) => {
          if (evt.total) {
            setUploadProgress(Math.round((evt.loaded * 100) / evt.total));
          }
        },
      };

      if (editingId) {
        await api.put(`/hero-banners/admin/${editingId}`, fd, config);
        showToast('Hero banner updated!');
      } else {
        await api.post('/hero-banners/admin', fd, config);
        showToast('Hero banner created!');
      }

      handleCancel();
      loadBanners();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to save hero banner'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = async (b) => {
    try {
      await api.post(`/hero-banners/admin/${b._id}/duplicate`);
      showToast('Hero banner duplicated!');
      loadBanners();
    } catch (err) {
      showToast(getErrorMessage(err, 'Duplicate failed'), 'error');
    }
  };

  const moveSlide = async (idx, dir) => {
    const swapIdx = idx + dir;
    if (swapIdx < 0 || swapIdx >= banners.length) return;
    const next = [...banners];
    const [moved] = next.splice(idx, 1);
    next.splice(swapIdx, 0, moved);
    const items = next.map((b, i) => ({ id: b._id, sortOrder: i + 1 }));
    setBanners(next.map((b, i) => ({ ...b, sortOrder: i + 1 })));
    try {
      await api.put('/hero-banners/admin/reorder', { items });
      showToast('Slide order updated');
    } catch (err) {
      showToast(getErrorMessage(err, 'Reorder failed'), 'error');
      loadBanners();
    }
  };

  const toggleActive = async (b) => {
    try {
      const { data } = await api.put(`/hero-banners/admin/${b._id}`, {
        isActive: !b.isActive,
      });
      setBanners((prev) => prev.map((x) => (x._id === b._id ? data : x)));
      showToast(data.isActive ? 'Hero slide activated' : 'Hero slide deactivated');
    } catch (err) {
      showToast(getErrorMessage(err, 'Update failed'), 'error');
    }
  };

  const handleDelete = async (b) => {
    if (!window.confirm(`Delete hero slide "${b.title}"?`)) return;
    try {
      await api.delete(`/hero-banners/admin/${b._id}`);
      setBanners((prev) => prev.filter((x) => x._id !== b._id));
      showToast('Hero slide deleted', 'info');
    } catch (err) {
      showToast(getErrorMessage(err, 'Delete failed'), 'error');
    }
  };

  const livePreviewSlide = {
    ...form,
    desktopImage: desktopPreview || form.desktopImage,
    mobileImage: mobilePreview || form.mobileImage,
  };

  return (
    <AdminLayout
      title="Homepage Hero Manager"
      subtitle="Edit hero slides using the exact Swara Ethnics Homepage Hero Banner layout"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <AdminRefreshButton
            onRefresh={() => loadBanners({ isManual: true })}
            refreshing={refreshing}
            lastUpdated={lastUpdated}
          />
          {!editorOpen && (
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] text-white text-xs font-semibold shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" />
              Add New Banner
            </button>
          )}
        </div>
      }
    >
      {editorOpen ? (
        <div className="space-y-6">
          {/* Live Preview using the EXACT Homepage HeroBannerSlider component */}
          <div className="bg-white rounded-2xl border border-amber-200/80 p-4 sm:p-5 shadow-xs space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold text-[#8B1E3F]">
                  Live Homepage Hero Preview
                </h2>
                <p className="text-xs text-stone-500">
                  Rendered with the exact same HeroBannerSlider component used on the public Homepage
                </p>
              </div>
              <div className="inline-flex rounded-xl border border-stone-200 bg-[#FAF8F5] p-1 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setPreviewDevice('desktop')}
                  className={`inline-flex items-center gap-1 px-3 py-1 rounded-lg ${
                    previewDevice === 'desktop' ? 'bg-[#8B1E3F] text-white' : 'text-stone-600'
                  }`}
                >
                  <Monitor className="w-3.5 h-3.5" /> Desktop
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewDevice('mobile')}
                  className={`inline-flex items-center gap-1 px-3 py-1 rounded-lg ${
                    previewDevice === 'mobile' ? 'bg-[#8B1E3F] text-white' : 'text-stone-600'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" /> Mobile
                </button>
              </div>
            </div>

            <div
              className={`mx-auto rounded-2xl overflow-hidden border border-amber-200 shadow-lg ${
                previewDevice === 'mobile' ? 'max-w-[390px]' : 'w-full'
              }`}
            >
              <HeroBannerSlider
                banners={[livePreviewSlide]}
                previewMode
                forceMobile={previewDevice === 'mobile'}
              />
            </div>
          </div>

          <form
            onSubmit={handleSave}
            className="bg-white rounded-2xl border border-amber-200/80 p-5 sm:p-6 shadow-xs space-y-5"
          >
            <div className="flex items-center justify-between border-b pb-3">
              <h2 className="font-display text-lg font-bold text-[#8B1E3F]">
                {editingId ? 'Edit Hero Banner Content' : 'Create New Hero Banner'}
              </h2>
              <button type="button" onClick={handleCancel}>
                <X className="w-5 h-5 text-stone-500" />
              </button>
            </div>

            {/* Left Content Fields */}
            <div className="space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#D97706]">
                Left Content Area
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Promotional Badge Text
                  </label>
                  <input
                    type="text"
                    value={form.subtitle}
                    onChange={(e) => setForm({ ...form, subtitle: e.target.value })}
                    className="w-full px-3 py-2 text-sm border rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Main Heading *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.title}
                    onChange={(e) => setForm({ ...form, title: e.target.value })}
                    className="w-full px-3 py-2 text-sm border rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Highlighted Heading Text
                  </label>
                  <input
                    type="text"
                    value={form.highlightedText}
                    onChange={(e) => setForm({ ...form, highlightedText: e.target.value })}
                    placeholder="e.g. Festive Stars"
                    className="w-full px-3 py-2 text-sm border rounded-xl"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-3 py-2 text-sm border rounded-xl"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Primary Button Text
                  </label>
                  <input
                    type="text"
                    value={form.buttonText}
                    onChange={(e) => setForm({ ...form, buttonText: e.target.value })}
                    className="w-full px-3 py-2 text-sm border rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Primary Button URL
                  </label>
                  <input
                    type="text"
                    value={form.buttonUrl}
                    onChange={(e) => setForm({ ...form, buttonUrl: e.target.value })}
                    className="w-full px-3 py-2 text-sm border rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Secondary Button Text
                  </label>
                  <input
                    type="text"
                    value={form.secondaryButtonText}
                    onChange={(e) => setForm({ ...form, secondaryButtonText: e.target.value })}
                    className="w-full px-3 py-2 text-sm border rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Secondary Button URL
                  </label>
                  <input
                    type="text"
                    value={form.secondaryButtonUrl}
                    onChange={(e) => setForm({ ...form, secondaryButtonUrl: e.target.value })}
                    className="w-full px-3 py-2 text-sm border rounded-xl"
                  />
                </div>
              </div>
            </div>

            {/* Right Promotional Content Fields */}
            <div className="space-y-3 pt-3 border-t border-stone-200">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#D97706]">
                Right Promotional Area (Image &amp; Offer Cards)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3.5 rounded-2xl bg-[#FAF8F5] border border-stone-200">
                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-stone-700">
                    Main / Desktop Image (JPG/PNG/WEBP)
                  </label>
                  <label className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-dashed border-[#8B1E3F]/50 text-xs font-semibold text-[#8B1E3F] cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span className="truncate">{desktopFile ? desktopFile.name : 'Upload Desktop Image'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => handleFileSelect('desktop', e)}
                    />
                  </label>
                  <input
                    type="text"
                    value={form.desktopImage}
                    onChange={(e) => setForm({ ...form, desktopImage: e.target.value })}
                    placeholder="Or image URL"
                    className="w-full px-2.5 py-1.5 text-xs bg-white border rounded-lg"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-semibold text-stone-700">
                    Mobile Image (Optional)
                  </label>
                  <label className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-dashed border-stone-300 text-xs font-semibold text-stone-700 cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span className="truncate">{mobileFile ? mobileFile.name : 'Upload Mobile Image'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={(e) => handleFileSelect('mobile', e)}
                    />
                  </label>
                  <input
                    type="text"
                    value={form.mobileImage}
                    onChange={(e) => setForm({ ...form, mobileImage: e.target.value })}
                    placeholder="Or image URL"
                    className="w-full px-2.5 py-1.5 text-xs bg-white border rounded-lg"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Image Badge
                  </label>
                  <input
                    type="text"
                    value={form.productImageBadge}
                    onChange={(e) => setForm({ ...form, productImageBadge: e.target.value })}
                    className="w-full px-3 py-2 text-sm border rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Image Supporting Caption
                  </label>
                  <input
                    type="text"
                    value={form.productImageCaption}
                    onChange={(e) => setForm({ ...form, productImageCaption: e.target.value })}
                    className="w-full px-3 py-2 text-sm border rounded-xl"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="p-3 rounded-xl bg-[#FAF8F5] border border-stone-200 space-y-2">
                  <p className="text-xs font-bold text-[#8B1E3F]">Offer Card 1</p>
                  <input
                    type="text"
                    value={form.offerCard1Eyebrow}
                    onChange={(e) => setForm({ ...form, offerCard1Eyebrow: e.target.value })}
                    placeholder="Eyebrow (e.g. Pure Comfort)"
                    className="w-full px-2.5 py-1.5 text-xs bg-white border rounded-lg"
                  />
                  <input
                    type="text"
                    value={form.offerCard1Title}
                    onChange={(e) => setForm({ ...form, offerCard1Title: e.target.value })}
                    placeholder="Heading (e.g. 100% Cotton Inner)"
                    className="w-full px-2.5 py-1.5 text-xs bg-white border rounded-lg"
                  />
                  <input
                    type="text"
                    value={form.offerCard1Body}
                    onChange={(e) => setForm({ ...form, offerCard1Body: e.target.value })}
                    placeholder="Description"
                    className="w-full px-2.5 py-1.5 text-xs bg-white border rounded-lg"
                  />
                </div>

                <div className="p-3 rounded-xl bg-[#FAF8F5] border border-stone-200 space-y-2">
                  <p className="text-xs font-bold text-[#8B1E3F]">Offer Card 2</p>
                  <input
                    type="text"
                    value={form.offerCard2Eyebrow}
                    onChange={(e) => setForm({ ...form, offerCard2Eyebrow: e.target.value })}
                    placeholder="Eyebrow (e.g. Age-Wise Fit)"
                    className="w-full px-2.5 py-1.5 text-xs bg-white border rounded-lg"
                  />
                  <input
                    type="text"
                    value={form.offerCard2Title}
                    onChange={(e) => setForm({ ...form, offerCard2Title: e.target.value })}
                    placeholder="Heading (e.g. 1 to 12 Yrs)"
                    className="w-full px-2.5 py-1.5 text-xs bg-white border rounded-lg"
                  />
                  <input
                    type="text"
                    value={form.offerCard2Body}
                    onChange={(e) => setForm({ ...form, offerCard2Body: e.target.value })}
                    placeholder="Description"
                    className="w-full px-2.5 py-1.5 text-xs bg-white border rounded-lg"
                  />
                </div>
              </div>
            </div>

            {/* Design & Schedule Controls */}
            <div className="space-y-3 pt-3 border-t border-stone-200">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#D97706]">
                Design, Colors &amp; Schedule
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                    Background
                  </label>
                  <input
                    type="color"
                    value={form.bgColor}
                    onChange={(e) => setForm({ ...form, bgColor: e.target.value })}
                    className="w-full h-9 rounded-lg border cursor-pointer"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                    Heading
                  </label>
                  <input
                    type="color"
                    value={form.headingColor}
                    onChange={(e) => setForm({ ...form, headingColor: e.target.value })}
                    className="w-full h-9 rounded-lg border cursor-pointer"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                    Accent
                  </label>
                  <input
                    type="color"
                    value={form.accentColor}
                    onChange={(e) => setForm({ ...form, accentColor: e.target.value })}
                    className="w-full h-9 rounded-lg border cursor-pointer"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                    Subtitle
                  </label>
                  <input
                    type="color"
                    value={form.subtitleColor}
                    onChange={(e) => setForm({ ...form, subtitleColor: e.target.value })}
                    className="w-full h-9 rounded-lg border cursor-pointer"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                    Description
                  </label>
                  <input
                    type="color"
                    value={form.descriptionColor}
                    onChange={(e) => setForm({ ...form, descriptionColor: e.target.value })}
                    className="w-full h-9 rounded-lg border cursor-pointer"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-stone-600 mb-1">
                    Overlay
                  </label>
                  <input
                    type="color"
                    value={form.overlayColor}
                    onChange={(e) => setForm({ ...form, overlayColor: e.target.value })}
                    className="w-full h-9 rounded-lg border cursor-pointer"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Text Align
                  </label>
                  <select
                    value={form.textAlign}
                    onChange={(e) => setForm({ ...form, textAlign: e.target.value })}
                    className="w-full px-3 py-2 text-xs border rounded-xl bg-white"
                  >
                    <option value="left">Left</option>
                    <option value="center">Center</option>
                    <option value="right">Right</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Image Crop / Focus
                  </label>
                  <select
                    value={form.imagePosition}
                    onChange={(e) => setForm({ ...form, imagePosition: e.target.value })}
                    className="w-full px-3 py-2 text-xs border rounded-xl bg-white"
                  >
                    <option value="center">Center</option>
                    <option value="top">Top</option>
                    <option value="bottom">Bottom</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Start Date
                  </label>
                  <input
                    type="date"
                    value={form.startDate}
                    onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                    className="w-full px-3 py-2 text-xs border rounded-xl"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    End Date
                  </label>
                  <input
                    type="date"
                    value={form.endDate}
                    onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                    className="w-full px-3 py-2 text-xs border rounded-xl"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-6">
                <label className="inline-flex items-center gap-2 text-xs font-semibold">
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
                    className="rounded accent-[#8B1E3F]"
                  />
                  Active
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-semibold">
                  <input
                    type="checkbox"
                    checked={form.autoplay}
                    onChange={(e) => setForm({ ...form, autoplay: e.target.checked })}
                    className="rounded accent-[#D97706]"
                  />
                  Autoplay Slider
                </label>
                <div className="flex items-center gap-2 text-xs font-semibold">
                  <span>Overlay Opacity ({Math.round((form.overlayOpacity ?? 0.25) * 100)}%)</span>
                  <input
                    type="range"
                    min="0"
                    max="0.9"
                    step="0.05"
                    value={form.overlayOpacity}
                    onChange={(e) => setForm({ ...form, overlayOpacity: Number(e.target.value) })}
                    className="accent-[#8B1E3F]"
                  />
                </div>
              </div>
            </div>

            {saving && uploadProgress > 0 && (
              <div className="w-full bg-stone-200 rounded-full h-2 overflow-hidden">
                <div
                  className="bg-[#8B1E3F] h-full transition-all"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            )}

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={handleCancel}
                className="px-5 py-2.5 rounded-full border border-stone-300 text-xs font-semibold text-stone-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] disabled:bg-stone-400 text-white text-xs font-semibold"
              >
                <Save className="w-3.5 h-3.5" />
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </div>
      ) : loading ? (
        <div className="bg-white rounded-2xl p-8 border animate-pulse h-64" />
      ) : (
        <div className="space-y-4">
          {banners.length > 0 && (
            <div className="bg-white rounded-2xl border border-amber-200/80 p-4 space-y-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[#D97706]">
                Active Homepage Slider Preview ({banners.filter((b) => b.isActive).length} active)
              </p>
              <div className="rounded-2xl overflow-hidden border border-amber-200">
                <HeroBannerSlider banners={banners.filter((b) => b.isActive)} previewMode />
              </div>
            </div>
          )}

          {banners.map((b, idx) => (
            <div
              key={b._id}
              className="bg-white rounded-2xl border border-stone-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-24 h-16 rounded-xl bg-[#5E1128] overflow-hidden border border-amber-200 shrink-0 flex items-center justify-center">
                  {b.desktopImage ? (
                    <img
                      src={resolveImageUrl(b.desktopImage)}
                      alt={b.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <ImageIcon className="w-5 h-5 text-amber-200" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-bold text-stone-900 truncate">
                      {b.title}{' '}
                      {b.highlightedText && (
                        <span className="text-[#8B1E3F]">{b.highlightedText}</span>
                      )}
                    </p>
                    {b.isDefault && (
                      <span className="px-2 py-0.5 rounded-full bg-amber-100 border border-amber-300 text-[#8B1E3F] text-[10px] font-bold uppercase tracking-wider shrink-0">
                        Default / Inbuilt Banner
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-stone-500 truncate">{b.subtitle}</p>
                  <p className="text-[11px] text-stone-400 mt-0.5">
                    Order: {idx + 1} •{' '}
                    {b.startDate ? formatDateDDMMYYYY(b.startDate) : 'Immediate'} →{' '}
                    {b.endDate ? formatDateDDMMYYYY(b.endDate) : 'No expiry'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => moveSlide(idx, -1)}
                  className="p-1.5 rounded-lg border disabled:opacity-30"
                  title="Move up"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={idx === banners.length - 1}
                  onClick={() => moveSlide(idx, 1)}
                  className="p-1.5 rounded-lg border disabled:opacity-30"
                  title="Move down"
                >
                  <ArrowDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => toggleActive(b)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold ${
                    b.isActive
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-stone-200 text-stone-600'
                  }`}
                >
                  {b.isActive ? 'Active' : 'Inactive'}
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewBanner(b)}
                  className="p-1.5 rounded-lg text-stone-700 hover:bg-stone-100 border border-stone-200"
                  title="Preview"
                >
                  <Eye className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDuplicate(b)}
                  className="p-1.5 rounded-lg text-[#D97706] hover:bg-amber-50 border border-stone-200"
                  title="Duplicate"
                >
                  <Copy className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => openEdit(b)}
                  className="p-1.5 rounded-lg text-[#8B1E3F] hover:bg-amber-50 border border-stone-200"
                  title="Edit"
                >
                  <Pencil className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(b)}
                  className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 border border-red-200"
                  title="Delete"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {previewBanner && (
        <div
          onClick={() => setPreviewBanner(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-6xl w-full bg-white rounded-3xl overflow-hidden border border-amber-200 shadow-2xl"
          >
            <div className="px-5 py-3 bg-[#FAF8F5] border-b flex items-center justify-between">
              <span className="font-display font-bold text-[#8B1E3F]">
                Banner Preview: {previewBanner.title}
              </span>
              <button type="button" onClick={() => setPreviewBanner(null)}>
                <X className="w-5 h-5 text-stone-500" />
              </button>
            </div>
            <HeroBannerSlider banners={[previewBanner]} previewMode />
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
