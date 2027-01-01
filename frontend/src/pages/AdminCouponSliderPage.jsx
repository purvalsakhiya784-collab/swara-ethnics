import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  Gift,
  History,
  Monitor,
  Palette,
  RotateCcw,
  Save,
  Smartphone,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import AdminLayout from '../components/AdminLayout';
import AdminRefreshButton from '../components/AdminRefreshButton';
import HomepageCouponSlider from '../components/HomepageCouponSlider';
import api, { getErrorMessage } from '../utils/api';
import { useToast } from '../context/ToastContext';
import { formatDateDDMMYYYY, formatINR } from '../utils/formatters';

const DEFAULT_DRAFT = {
  enabled: true,
  tabLabel: '2027 SPECIAL OFFERS',
  campaignTitle: '2027 Special Offers',
  campaignSubtitle: 'Save More, Shop More!',
  yearLabel: '2027',
  promotionalHeading: 'A Little Gift for You!',
  promotionalText: 'SWARA ETHNICS – NEW YEAR SPECIAL',
  ctaButtonText: 'Shop Now & Save',
  ctaButtonUrl: '/shop',
  selectedCouponId: '',
  giftBoxImage: '',
  giftBoxImagePublicId: '',
  promoImage: '',
  promoImagePublicId: '',
  backgroundImage: '',
  backgroundImagePublicId: '',
  backgroundColor: '#4A0D20',
  backgroundSecondaryColor: '#2A0510',
  goldBorderColor: '#D6A33A',
  accentPinkColor: '#F9A8D4',
  glassmorphismEnabled: true,
  glassBlurPx: 18,
  animationType: 'gift-fireworks',
  animationIntensity: 'grand',
  position: 'right',
  showOnDesktop: true,
  showOnMobile: true,
  startDate: '',
  endDate: '',
};

const toDateInput = (val) => {
  if (!val) return '';
  const d = new Date(val);
  return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10);
};

const normalizeDraftFromServer = (raw = {}) => ({
  ...DEFAULT_DRAFT,
  ...raw,
  selectedCouponId: raw.selectedCouponId || '',
  startDate: toDateInput(raw.startDate),
  endDate: toDateInput(raw.endDate),
});

export default function AdminCouponSliderPage() {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);

  const [configMeta, setConfigMeta] = useState(null);
  const [draft, setDraft] = useState(DEFAULT_DRAFT);
  const [coupons, setCoupons] = useState([]);
  const [activeTab, setActiveTab] = useState('content');
  const [previewDevice, setPreviewDevice] = useState('desktop');
  const [savingDraft, setSavingDraft] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [canceling, setCanceling] = useState(false);
  const [restoringId, setRestoringId] = useState('');
  const [uploadingField, setUploadingField] = useState('');
  const [hasLocalEdits, setHasLocalEdits] = useState(false);

  const loadData = async ({ isManual = false } = {}) => {
    if (isManual && refreshing) return;
    if (isManual) setRefreshing(true);
    else if (!configMeta) setLoading(true);
    try {
      const { data } = await api.get('/admin/coupon-slider');
      setConfigMeta(data.config || null);
      setDraft(normalizeDraftFromServer(data.config?.draft || {}));
      setCoupons(data.coupons || []);
      setHasLocalEdits(false);
      setLastUpdated(new Date());
      if (isManual) showToast('Coupon slider settings refreshed');
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load coupon slider settings'), 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateField = (key, value) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
    setHasLocalEdits(true);
  };

  const buildPayload = () => ({
    ...draft,
    selectedCouponId: draft.selectedCouponId || null,
    startDate: draft.startDate || null,
    endDate: draft.endDate || null,
  });

  const handleSaveDraft = async () => {
    setSavingDraft(true);
    try {
      const { data } = await api.put('/admin/coupon-slider/draft', buildPayload());
      setConfigMeta(data.config);
      setDraft(normalizeDraftFromServer(data.config?.draft || {}));
      setHasLocalEdits(false);
      showToast('Draft saved (not yet published live)');
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to save draft'), 'error');
    } finally {
      setSavingDraft(false);
    }
  };

  const handlePublish = async () => {
    if (
      !window.confirm(
        'Publish these Homepage Coupon Slider settings live to the storefront?'
      )
    ) {
      return;
    }
    setPublishing(true);
    try {
      const { data } = await api.post('/admin/coupon-slider/publish', buildPayload());
      setConfigMeta(data.config);
      setDraft(normalizeDraftFromServer(data.config?.draft || {}));
      setHasLocalEdits(false);
      showToast(data?.message || 'Published live to homepage');
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to publish changes'), 'error');
    } finally {
      setPublishing(false);
    }
  };

  const handleCancelChanges = async () => {
    if (!window.confirm('Discard unpublished changes and revert to the live published version?')) {
      return;
    }
    setCanceling(true);
    try {
      const { data } = await api.post('/admin/coupon-slider/cancel-draft');
      setConfigMeta(data.config);
      setDraft(normalizeDraftFromServer(data.config?.draft || {}));
      setHasLocalEdits(false);
      showToast('Reverted to published version', 'info');
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to cancel changes'), 'error');
    } finally {
      setCanceling(false);
    }
  };

  const handleRestoreVersion = async (version) => {
    if (
      !window.confirm(
        `Restore Version v${version.versionNumber} (${version.settings?.campaignTitle || 'Campaign'}) and publish it live?`
      )
    ) {
      return;
    }
    setRestoringId(version._id);
    try {
      const { data } = await api.post(`/admin/coupon-slider/restore/${version._id}`);
      setConfigMeta(data.config);
      setDraft(normalizeDraftFromServer(data.config?.draft || {}));
      setHasLocalEdits(false);
      showToast(data?.message || `Restored v${version.versionNumber}`);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to restore version'), 'error');
    } finally {
      setRestoringId('');
    }
  };

  const handleImageUpload = async (field, publicIdField, file) => {
    if (!file) return;
    setUploadingField(field);
    try {
      const fd = new FormData();
      fd.append('image', file);
      const { data } = await api.post('/admin/coupon-slider/upload-image', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setDraft((prev) => ({
        ...prev,
        [field]: data.url || '',
        [publicIdField]: data.public_id || '',
      }));
      setHasLocalEdits(true);
      showToast('Image uploaded');
    } catch (err) {
      showToast(getErrorMessage(err, 'Image upload failed'), 'error');
    } finally {
      setUploadingField('');
    }
  };

  const applyPresetCampaign = (preset) => {
    const presets = {
      newyear: {
        tabLabel: '2027 SPECIAL OFFERS',
        campaignTitle: '2027 Special Offers',
        campaignSubtitle: 'Save More, Shop More!',
        yearLabel: '2027',
        promotionalHeading: 'A Little Gift for You!',
        promotionalText: 'SWARA ETHNICS – NEW YEAR SPECIAL',
      },
      navratri: {
        tabLabel: 'NAVRATRI 2027 OFFERS',
        campaignTitle: 'Navratri 2027 Special',
        campaignSubtitle: 'Celebrate Garba Nights in Style!',
        yearLabel: '2027',
        promotionalHeading: 'Navratri Festive Gift!',
        promotionalText: 'SWARA ETHNICS – NAVRATRI SPECIAL',
      },
      diwali: {
        tabLabel: 'DIWALI 2027 OFFERS',
        campaignTitle: 'Diwali 2027 Collection',
        campaignSubtitle: 'Sparkle with Festive Savings!',
        yearLabel: '2027',
        promotionalHeading: 'Diwali Gift for You!',
        promotionalText: 'SWARA ETHNICS – DIWALI SPECIAL',
      },
      wedding: {
        tabLabel: 'WEDDING OFFERS',
        campaignTitle: 'Wedding Collection',
        campaignSubtitle: 'Royal Ethnic Wear Savings!',
        yearLabel: '2027',
        promotionalHeading: 'Wedding Season Gift!',
        promotionalText: 'SWARA ETHNICS – WEDDING SPECIAL',
      },
    };
    const next = presets[preset];
    if (!next) return;
    setDraft((prev) => ({ ...prev, ...next }));
    setHasLocalEdits(true);
  };

  const unpublishedBadge = hasLocalEdits || configMeta?.hasUnpublishedChanges;

  return (
    <AdminLayout
      title="Homepage Coupon Slider"
      subtitle="Marketing → Customize campaign text, coupons, scheduling, glassmorphism, and live preview"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <AdminRefreshButton
            onRefresh={() => loadData({ isManual: true })}
            refreshing={refreshing}
            lastUpdated={lastUpdated}
          />
          <button
            type="button"
            onClick={handleCancelChanges}
            disabled={canceling || !unpublishedBadge}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-stone-300 bg-white hover:bg-stone-50 disabled:opacity-45 text-xs font-semibold text-stone-700"
          >
            <X className="w-3.5 h-3.5" />
            Cancel Changes
          </button>
          <button
            type="button"
            onClick={handleSaveDraft}
            disabled={savingDraft}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-amber-400 bg-amber-50 hover:bg-amber-100 text-[#8B1E3F] text-xs font-semibold"
          >
            <Save className="w-3.5 h-3.5" />
            {savingDraft ? 'Saving...' : 'Save Draft'}
          </button>
          <button
            type="button"
            onClick={handlePublish}
            disabled={publishing}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] text-white text-xs font-semibold shadow-sm"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {publishing ? 'Publishing...' : 'Publish Changes'}
          </button>
        </div>
      }
    >
      {loading ? (
        <div className="bg-white rounded-2xl p-8 border animate-pulse h-96" />
      ) : (
        <div className="space-y-4">
          {/* Status Strip */}
          <div className="bg-white rounded-2xl border border-amber-200/80 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2.5">
              <span
                className={`px-2.5 py-1 rounded-full font-semibold ${
                  draft.enabled
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-stone-200 text-stone-700'
                }`}
              >
                {draft.enabled ? 'Slider Enabled' : 'Slider Disabled'}
              </span>
              {unpublishedBadge ? (
                <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 font-semibold">
                  Unpublished Draft Changes
                </span>
              ) : (
                <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 font-semibold">
                  Live &amp; In Sync
                </span>
              )}
            </div>
            {configMeta?.lastUpdatedBy?.name && (
              <p className="text-stone-500">
                Last updated by{' '}
                <span className="font-semibold text-stone-800">
                  {configMeta.lastUpdatedBy.name}
                </span>
                {configMeta.updatedAt
                  ? ` on ${formatDateDDMMYYYY(configMeta.updatedAt)}`
                  : ''}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            {/* LEFT: Configuration Editor */}
            <div className="xl:col-span-6 min-w-0 bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-xs">
              <div className="flex flex-wrap border-b border-stone-200 bg-[#FAF8F5] px-3 pt-2.5 gap-1">
                {[
                  { id: 'content', label: 'Campaign & Text', icon: Gift },
                  { id: 'coupon', label: 'Coupon & Schedule', icon: Sparkles },
                  { id: 'design', label: 'Design & Media', icon: Palette },
                  { id: 'versions', label: 'Version History', icon: History },
                ].map((tab) => {
                  const Icon = tab.icon;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-t-xl border-b-2 transition-colors ${
                        activeTab === tab.id
                          ? 'border-[#8B1E3F] text-[#8B1E3F] bg-white'
                          : 'border-transparent text-stone-500 hover:text-stone-800'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              <div className="p-5 space-y-4">
                {activeTab === 'content' && (
                  <>
                    <div className="flex items-center justify-between p-3 rounded-xl bg-[#FAF8F5] border border-amber-200/80">
                      <div>
                        <p className="text-sm font-bold text-stone-900">
                          Enable Homepage Coupon Slider
                        </p>
                        <p className="text-xs text-stone-500">
                          Turn the floating offers slider on or off on the homepage.
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        checked={draft.enabled}
                        onChange={(e) => updateField('enabled', e.target.checked)}
                        className="w-5 h-5 accent-[#8B1E3F] cursor-pointer"
                      />
                    </div>

                    <div>
                      <p className="text-xs font-semibold text-stone-600 mb-1.5">
                        Quick Campaign Presets
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { key: 'newyear', label: 'New Year 2027' },
                          { key: 'navratri', label: 'Navratri 2027' },
                          { key: 'diwali', label: 'Diwali 2027' },
                          { key: 'wedding', label: 'Wedding Collection' },
                        ].map((p) => (
                          <button
                            key={p.key}
                            type="button"
                            onClick={() => applyPresetCampaign(p.key)}
                            className="px-2.5 py-1 rounded-full bg-amber-50 hover:bg-amber-100 border border-amber-200 text-[#8B1E3F] text-[11px] font-semibold"
                          >
                            {p.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-stone-700 mb-1">
                          Vertical Tab Text
                        </label>
                        <input
                          type="text"
                          value={draft.tabLabel}
                          onChange={(e) => updateField('tabLabel', e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-stone-700 mb-1">
                          Year / Badge Label
                        </label>
                        <input
                          type="text"
                          value={draft.yearLabel}
                          onChange={(e) => updateField('yearLabel', e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-stone-700 mb-1">
                          Campaign Title
                        </label>
                        <input
                          type="text"
                          value={draft.campaignTitle}
                          onChange={(e) => updateField('campaignTitle', e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-stone-700 mb-1">
                          Campaign Subtitle
                        </label>
                        <input
                          type="text"
                          value={draft.campaignSubtitle}
                          onChange={(e) => updateField('campaignSubtitle', e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1">
                        Celebration Heading
                      </label>
                      <input
                        type="text"
                        value={draft.promotionalHeading}
                        onChange={(e) => updateField('promotionalHeading', e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1">
                        Promotional Eyebrow Text
                      </label>
                      <input
                        type="text"
                        value={draft.promotionalText}
                        onChange={(e) => updateField('promotionalText', e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-stone-700 mb-1">
                          CTA Button Text
                        </label>
                        <input
                          type="text"
                          value={draft.ctaButtonText}
                          onChange={(e) => updateField('ctaButtonText', e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-stone-700 mb-1">
                          CTA Button Link
                        </label>
                        <input
                          type="text"
                          value={draft.ctaButtonUrl}
                          onChange={(e) => updateField('ctaButtonUrl', e.target.value)}
                          placeholder="/shop"
                          className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl"
                        />
                      </div>
                    </div>
                  </>
                )}

                {activeTab === 'coupon' && (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1">
                        Featured Active Coupon (from Coupons Manager)
                      </label>
                      <select
                        value={draft.selectedCouponId || ''}
                        onChange={(e) => updateField('selectedCouponId', e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl bg-white"
                      >
                        <option value="">Auto-select latest active coupon</option>
                        {coupons.map((c) => (
                          <option key={c._id} value={c._id}>
                            {c.code} —{' '}
                            {c.discountType === 'percentage'
                              ? `${c.discountValue}% OFF`
                              : `${formatINR(c.discountValue)} OFF`}{' '}
                            {c.isActive ? '(Active)' : '(Inactive)'}
                          </option>
                        ))}
                      </select>
                      <p className="text-[11px] text-stone-500 mt-1">
                        Discounts and expiry rules are always validated live by the backend coupon engine.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                      <div>
                        <label className="block text-xs font-semibold text-stone-700 mb-1">
                          Campaign Start Date (Optional)
                        </label>
                        <input
                          type="date"
                          value={draft.startDate}
                          onChange={(e) => updateField('startDate', e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-stone-700 mb-1">
                          Campaign End Date (Optional)
                        </label>
                        <input
                          type="date"
                          value={draft.endDate}
                          onChange={(e) => updateField('endDate', e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl"
                        />
                      </div>
                    </div>
                  </>
                )}

                {activeTab === 'design' && (
                  <>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {[
                        { key: 'backgroundColor', label: 'Primary Bg' },
                        { key: 'backgroundSecondaryColor', label: 'Secondary Bg' },
                        { key: 'goldBorderColor', label: 'Gold Border' },
                        { key: 'accentPinkColor', label: 'Pink Accent' },
                      ].map((col) => (
                        <div key={col.key}>
                          <label className="block text-xs font-semibold text-stone-700 mb-1">
                            {col.label}
                          </label>
                          <div className="flex items-center gap-2 border border-stone-300 rounded-xl px-2 py-1.5">
                            <input
                              type="color"
                              value={draft[col.key]}
                              onChange={(e) => updateField(col.key, e.target.value)}
                              className="w-6 h-6 rounded cursor-pointer border-0"
                            />
                            <span className="text-[11px] font-mono text-stone-600 truncate">
                              {draft[col.key]}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-stone-700 mb-1">
                          Position
                        </label>
                        <select
                          value={draft.position}
                          onChange={(e) => updateField('position', e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl bg-white"
                        >
                          <option value="right">Right Side</option>
                          <option value="left">Left Side</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-stone-700 mb-1">
                          Animation Type
                        </label>
                        <select
                          value={draft.animationType}
                          onChange={(e) => updateField('animationType', e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl bg-white"
                        >
                          <option value="gift-fireworks">Gift + Fireworks</option>
                          <option value="sparkle-glow">Sparkle Glow</option>
                          <option value="minimal-fade">Minimal Fade</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-stone-700 mb-1">
                          Intensity
                        </label>
                        <select
                          value={draft.animationIntensity}
                          onChange={(e) => updateField('animationIntensity', e.target.value)}
                          className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl bg-white"
                        >
                          <option value="grand">Grand</option>
                          <option value="medium">Medium</option>
                          <option value="subtle">Subtle</option>
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                      <label className="flex items-center gap-2 text-xs font-semibold text-stone-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draft.glassmorphismEnabled}
                          onChange={(e) =>
                            updateField('glassmorphismEnabled', e.target.checked)
                          }
                          className="rounded accent-[#8B1E3F]"
                        />
                        Glassmorphism Blur
                      </label>
                      <label className="flex items-center gap-2 text-xs font-semibold text-stone-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draft.showOnDesktop}
                          onChange={(e) => updateField('showOnDesktop', e.target.checked)}
                          className="rounded accent-[#8B1E3F]"
                        />
                        Show on Desktop
                      </label>
                      <label className="flex items-center gap-2 text-xs font-semibold text-stone-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={draft.showOnMobile}
                          onChange={(e) => updateField('showOnMobile', e.target.checked)}
                          className="rounded accent-[#8B1E3F]"
                        />
                        Show on Mobile
                      </label>
                    </div>

                    {draft.glassmorphismEnabled && (
                      <div>
                        <label className="block text-xs font-semibold text-stone-700 mb-1">
                          Backdrop Blur ({draft.glassBlurPx}px)
                        </label>
                        <input
                          type="range"
                          min="0"
                          max="36"
                          value={draft.glassBlurPx}
                          onChange={(e) =>
                            updateField('glassBlurPx', Number(e.target.value))
                          }
                          className="w-full accent-[#8B1E3F]"
                        />
                      </div>
                    )}

                    {/* Media Uploads */}
                    <div className="space-y-3 pt-2 border-t border-stone-200">
                      {[
                        {
                          field: 'giftBoxImage',
                          pub: 'giftBoxImagePublicId',
                          label: 'Custom Gift Box Image (Optional)',
                        },
                        {
                          field: 'promoImage',
                          pub: 'promoImagePublicId',
                          label: 'Promotional Banner Image (Optional)',
                        },
                        {
                          field: 'backgroundImage',
                          pub: 'backgroundImagePublicId',
                          label: 'Panel Background Image (Optional)',
                        },
                      ].map((img) => (
                        <div key={img.field} className="space-y-1">
                          <label className="block text-xs font-semibold text-stone-700">
                            {img.label}
                          </label>
                          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
                            <input
                              type="text"
                              value={draft[img.field]}
                              onChange={(e) => updateField(img.field, e.target.value)}
                              placeholder="Image URL or upload..."
                              className="flex-1 min-w-0 px-3 py-1.5 text-xs border border-stone-300 rounded-xl"
                            />
                            <label className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-[#8B1E3F] text-xs font-semibold cursor-pointer shrink-0">
                              <Upload className="w-3.5 h-3.5" />
                              {uploadingField === img.field ? 'Uploading...' : 'Upload'}
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  e.target.value = '';
                                  handleImageUpload(img.field, img.pub, f);
                                }}
                              />
                            </label>
                            {draft[img.field] && (
                              <button
                                type="button"
                                onClick={() => {
                                  updateField(img.field, '');
                                  updateField(img.pub, '');
                                }}
                                className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                                title="Remove image"
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </>
                )}

                {activeTab === 'versions' && (
                  <div className="space-y-2.5 max-h-[460px] overflow-y-auto pr-1">
                    {!configMeta?.versions?.length ? (
                      <p className="text-sm text-stone-500 py-8 text-center">
                        No published versions yet. Click <strong>Publish Changes</strong> to create v1.
                      </p>
                    ) : (
                      configMeta.versions.map((ver) => (
                        <div
                          key={ver._id}
                          className="rounded-xl border border-stone-200 p-3 flex flex-wrap sm:flex-nowrap items-center justify-between gap-3 bg-[#FAF8F5]"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="px-2 py-0.5 rounded-full bg-[#8B1E3F] text-white text-[11px] font-bold">
                                v{ver.versionNumber}
                              </span>
                              <span className="text-xs font-bold text-stone-900 truncate">
                                {ver.settings?.campaignTitle || 'Campaign'}
                              </span>
                            </div>
                            <p className="text-[11px] text-stone-500 mt-1">
                              {ver.note || 'Published'} ·{' '}
                              {ver.publishedBy?.name || 'Admin'} ·{' '}
                              {formatDateDDMMYYYY(ver.publishedAt)}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={restoringId === ver._id}
                            onClick={() => handleRestoreVersion(ver)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-amber-300 bg-white hover:bg-amber-50 text-[#8B1E3F] text-xs font-semibold shrink-0"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            {restoringId === ver._id ? 'Restoring...' : 'Restore'}
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* RIGHT: Real-Time Live Preview */}
            <div className="xl:col-span-6 min-w-0 bg-white rounded-2xl border border-stone-200 overflow-hidden shadow-xs flex flex-col">
              <div className="px-4 sm:px-5 py-3.5 border-b border-stone-200 bg-[#FAF8F5] flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2">
                  <Eye className="w-4 h-4 text-[#8B1E3F]" />
                  <span className="text-sm font-bold text-stone-900">
                    Real-Time Live Preview
                  </span>
                </div>
                <div className="inline-flex rounded-xl border border-stone-200 bg-white p-1 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => setPreviewDevice('desktop')}
                    className={`inline-flex items-center gap-1 px-3 py-1 rounded-lg ${
                      previewDevice === 'desktop'
                        ? 'bg-[#8B1E3F] text-white'
                        : 'text-stone-600'
                    }`}
                  >
                    <Monitor className="w-3.5 h-3.5" />
                    Desktop
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreviewDevice('mobile')}
                    className={`inline-flex items-center gap-1 px-3 py-1 rounded-lg ${
                      previewDevice === 'mobile'
                        ? 'bg-[#8B1E3F] text-white'
                        : 'text-stone-600'
                    }`}
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    Mobile
                  </button>
                </div>
              </div>

              <div className="p-3 sm:p-4 bg-stone-100 flex-1 flex items-center justify-center overflow-hidden">
                <div
                  className={`relative rounded-2xl border border-stone-300 bg-gradient-to-br from-[#FFF8ED] via-rose-50/40 to-amber-50/60 overflow-hidden shadow-inner transition-all ${
                    previewDevice === 'mobile'
                      ? 'w-full max-w-[360px] h-[560px]'
                      : 'w-full h-[560px]'
                  }`}
                >
                  <div className="p-5 space-y-3 opacity-55 pointer-events-none select-none">
                    <div className="h-4 w-28 rounded bg-[#8B1E3F]/20" />
                    <div className="h-8 w-64 rounded bg-stone-300/70" />
                    <div className="grid grid-cols-2 gap-3 pt-2">
                      <div className="h-32 rounded-xl bg-white/80 border border-amber-200/70" />
                      <div className="h-32 rounded-xl bg-white/80 border border-amber-200/70" />
                    </div>
                  </div>

                  {!draft.enabled ? (
                    <div className="absolute inset-0 flex items-center justify-center p-6 text-center">
                      <span className="px-4 py-2 rounded-full bg-stone-800/80 text-white text-xs font-semibold">
                        Slider is currently disabled
                      </span>
                    </div>
                  ) : (
                    <HomepageCouponSlider
                      previewConfig={draft}
                      previewCoupons={coupons.filter((c) => c.isActive)}
                      previewDefaultOpen={true}
                      previewDevice={previewDevice}
                    />
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
