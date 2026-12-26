import { useEffect, useState } from 'react';
import {
  Video,
  Plus,
  Pencil,
  Trash2,
  Eye,
  EyeOff,
  Star,
  Upload,
  Image as ImageIcon,
  X,
} from 'lucide-react';
import AdminLayout from '../components/AdminLayout';
import AdminRefreshButton from '../components/AdminRefreshButton';
import api, { getErrorMessage } from '../utils/api';
import { useToast } from '../context/ToastContext';
import { formatINR, resolveImageUrl } from '../utils/formatters';

export default function AdminReelsPage() {
  const { showToast } = useToast();
  const [reels, setReels] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [editingReel, setEditingReel] = useState(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [thumbnailUrl, setThumbnailUrl] = useState('');
  const [videoFile, setVideoFile] = useState(null);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState('');
  const [thumbFile, setThumbFile] = useState(null);
  const [thumbPreviewUrl, setThumbPreviewUrl] = useState('');
  const [productId, setProductId] = useState('');
  const [sortOrder, setSortOrder] = useState(0);
  const [isFeatured, setIsFeatured] = useState(false);
  const [isPublished, setIsPublished] = useState(true);
  const [uploadProgress, setUploadProgress] = useState(0);

  const [thumbModalReel, setThumbModalReel] = useState(null);
  const [newThumbFile, setNewThumbFile] = useState(null);
  const [newThumbPreview, setNewThumbPreview] = useState('');
  const [savingThumb, setSavingThumb] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);

  const loadData = async ({ isManual = false } = {}) => {
    if (isManual && refreshing) return;
    if (isManual) setRefreshing(true);
    else if (reels.length === 0) setLoading(true);
    try {
      const [reelsRes, prodsRes] = await Promise.all([
        api.get('/admin/reels'),
        api.get('/products?includeInactive=true'),
      ]);
      setReels(reelsRes.data?.reels || []);
      setProducts(prodsRes.data?.products || []);
      setLastUpdated(new Date());
      if (isManual) showToast('Reels & videos refreshed');
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load reels'), 'error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const resetForm = () => {
    if (videoPreviewUrl && videoPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(videoPreviewUrl);
    }
    if (thumbPreviewUrl && thumbPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(thumbPreviewUrl);
    }
    setEditingReel(null);
    setTitle('');
    setDescription('');
    setVideoUrl('');
    setThumbnailUrl('');
    setVideoFile(null);
    setVideoPreviewUrl('');
    setThumbFile(null);
    setThumbPreviewUrl('');
    setProductId('');
    setSortOrder(0);
    setIsFeatured(false);
    setIsPublished(true);
    setUploadProgress(0);
  };

  const startEdit = (reel) => {
    if (videoPreviewUrl && videoPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(videoPreviewUrl);
    }
    if (thumbPreviewUrl && thumbPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(thumbPreviewUrl);
    }
    setEditingReel(reel);
    setTitle(reel.title || '');
    setDescription(reel.description || '');
    setVideoUrl(reel.videoUrl || '');
    setThumbnailUrl(reel.thumbnailUrl || '');
    setVideoFile(null);
    setVideoPreviewUrl(reel.videoUrl ? resolveImageUrl(reel.videoUrl) : '');
    setThumbFile(null);
    setThumbPreviewUrl(reel.thumbnailUrl ? resolveImageUrl(reel.thumbnailUrl) : '');
    setProductId(reel.productId?._id || reel.productId || '');
    setSortOrder(Number(reel.sortOrder) || 0);
    setIsFeatured(Boolean(reel.isFeatured));
    setIsPublished(reel.isPublished !== false);
    setUploadProgress(0);
  };

  const handleVideoFilePick = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const allowed = ['video/mp4', 'video/webm', 'video/quicktime'];
    const extOk = /\.(mp4|webm|mov)$/i.test(file.name || '');
    if (!allowed.includes(file.type) && !extOk) {
      showToast('Please select a valid MP4, WEBM, or MOV video file', 'error');
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      showToast('Video file must be 50MB or smaller', 'error');
      return;
    }
    if (videoPreviewUrl && videoPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(videoPreviewUrl);
    }
    setVideoFile(file);
    setVideoPreviewUrl(URL.createObjectURL(file));
  };

  const handleFormThumbPick = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    const extOk = /\.(jpg|jpeg|png|webp)$/i.test(file.name || '');
    if (!allowed.includes(file.type) && !extOk) {
      showToast('Thumbnail must be JPG, PNG, or WEBP', 'error');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast('Thumbnail image must be 5MB or smaller', 'error');
      return;
    }
    if (thumbPreviewUrl && thumbPreviewUrl.startsWith('blob:')) {
      URL.revokeObjectURL(thumbPreviewUrl);
    }
    setThumbFile(file);
    setThumbPreviewUrl(URL.createObjectURL(file));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (saving) return;
    if (!title.trim()) {
      showToast('Reel title is required', 'error');
      return;
    }
    if (!videoFile && !videoUrl.trim()) {
      showToast('Please upload a video file or enter a video URL', 'error');
      return;
    }

    setSaving(true);
    setUploadProgress(0);
    try {
      const fd = new FormData();
      fd.append('title', title.trim());
      fd.append('description', description.trim());
      if (!videoFile && videoUrl.trim()) fd.append('videoUrl', videoUrl.trim());
      if (!thumbFile && thumbnailUrl.trim()) fd.append('thumbnailUrl', thumbnailUrl.trim());
      if (videoFile) fd.append('video', videoFile);
      if (thumbFile) fd.append('thumbnail', thumbFile);
      fd.append('productId', productId || '');
      fd.append('sortOrder', String(Number(sortOrder) || 0));
      fd.append('isFeatured', String(isFeatured));
      fd.append('isPublished', String(isPublished));
      fd.append('isActive', 'true');

      const config = {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (evt) => {
          if (evt.total) {
            setUploadProgress(Math.round((evt.loaded * 100) / evt.total));
          }
        },
      };

      if (editingReel) {
        const { data } = await api.put(`/admin/reels/${editingReel._id}`, fd, config);
        setReels((prev) => prev.map((r) => (r._id === editingReel._id ? data : r)));
        showToast('Reel updated successfully');
        resetForm();
      } else {
        await api.post('/admin/reels', fd, config);
        showToast('Reel saved successfully');
        resetForm();
        loadData();
      }
    } catch (err) {
      showToast(
        getErrorMessage(err, editingReel ? 'Failed to update reel' : 'Failed to upload reel'),
        'error'
      );
    } finally {
      setSaving(false);
      setUploadProgress(0);
    }
  };

  const toggleField = async (reel, field, value) => {
    try {
      const { data } = await api.put(`/admin/reels/${reel._id}`, { [field]: value });
      setReels((prev) => prev.map((r) => (r._id === reel._id ? data : r)));
      showToast('Reel updated');
    } catch (err) {
      showToast(getErrorMessage(err, 'Update failed'), 'error');
    }
  };

  const handleDelete = async (reel) => {
    if (!window.confirm(`Delete "${reel.title}" permanently?`)) return;
    try {
      await api.delete(`/admin/reels/${reel._id}`);
      setReels((prev) => prev.filter((r) => r._id !== reel._id));
      showToast('Reel deleted', 'info');
    } catch (err) {
      showToast(getErrorMessage(err, 'Delete failed'), 'error');
    }
  };

  const openThumbModal = (reel) => {
    if (newThumbPreview) URL.revokeObjectURL(newThumbPreview);
    setThumbModalReel(reel);
    setNewThumbFile(null);
    setNewThumbPreview('');
  };

  const closeThumbModal = () => {
    if (newThumbPreview) URL.revokeObjectURL(newThumbPreview);
    setThumbModalReel(null);
    setNewThumbFile(null);
    setNewThumbPreview('');
  };

  const handleThumbFileSelect = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    const extOk = /\.(jpg|jpeg|png|webp)$/i.test(file.name || '');
    if (!allowed.includes(file.type) && !extOk) {
      showToast('Only JPG, PNG, or WEBP thumbnail images are allowed', 'error');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast('Thumbnail image must be 5MB or smaller', 'error');
      return;
    }

    if (newThumbPreview) URL.revokeObjectURL(newThumbPreview);
    setNewThumbFile(file);
    setNewThumbPreview(URL.createObjectURL(file));
  };

  const handleSaveThumbnail = async () => {
    if (!thumbModalReel || !newThumbFile) {
      showToast('Please select a thumbnail image first', 'error');
      return;
    }
    setSavingThumb(true);
    try {
      const fd = new FormData();
      fd.append('thumbnail', newThumbFile);
      const { data } = await api.put(`/admin/reels/${thumbModalReel._id}`, fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setReels((prev) => prev.map((r) => (r._id === thumbModalReel._id ? data : r)));
      showToast('Reel thumbnail updated successfully!');
      closeThumbModal();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to update thumbnail'), 'error');
    } finally {
      setSavingThumb(false);
    }
  };

  const handleRemoveThumbnail = async () => {
    if (!thumbModalReel) return;
    setSavingThumb(true);
    try {
      const { data } = await api.put(`/admin/reels/${thumbModalReel._id}`, {
        removeThumbnail: true,
      });
      setReels((prev) => prev.map((r) => (r._id === thumbModalReel._id ? data : r)));
      showToast('Custom thumbnail removed (using video frame fallback)', 'info');
      closeThumbModal();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to remove thumbnail'), 'error');
    } finally {
      setSavingThumb(false);
    }
  };

  return (
    <AdminLayout
      title="Reels / Videos Manager"
      subtitle="Upload shoppable 9:16 reels, link girls ethnic outfits, and control publishing"
      actions={
        <AdminRefreshButton
          onRefresh={() => loadData({ isManual: true })}
          refreshing={refreshing}
          lastUpdated={lastUpdated}
        />
      }
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 bg-white rounded-2xl border border-amber-200/80 p-5 shadow-xs space-y-3.5 h-fit"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-bold text-[#8B1E3F] flex items-center gap-2">
              <Video className="w-4 h-4 text-[#D97706]" />
              {editingReel ? 'Edit Shoppable Reel' : 'Add Shoppable Reel'}
            </h2>
            {editingReel && (
              <button
                type="button"
                onClick={resetForm}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-stone-100 hover:bg-stone-200 text-stone-700"
              >
                <X className="w-3.5 h-3.5" />
                Cancel Edit
              </button>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              Reel Title *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Navratri Mirror Work Twirl"
              className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              Description
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short caption for shoppers..."
              className="w-full px-3 py-2 text-sm border border-stone-300 rounded-xl"
            />
          </div>

          <div className="p-3 rounded-xl bg-[#FAF8F5] border border-stone-200 space-y-2">
            <label className="block text-xs font-semibold text-stone-700">
              {editingReel
                ? 'Replace Video (MP4/WEBM/MOV) or Keep Existing'
                : 'Upload Video (MP4/WEBM/MOV) or Paste Video URL *'}
            </label>
            {(videoPreviewUrl || (!videoFile && videoUrl)) && (
              <div className="rounded-xl overflow-hidden bg-stone-900 border border-amber-200/70 max-h-48">
                <video
                  src={videoPreviewUrl || resolveImageUrl(videoUrl)}
                  controls
                  muted
                  playsInline
                  className="w-full max-h-48 object-contain mx-auto"
                />
              </div>
            )}
            <label className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-dashed border-[#8B1E3F]/50 text-xs font-semibold text-[#8B1E3F] cursor-pointer hover:bg-rose-50/40">
              <Upload className="w-4 h-4" />
              <span className="truncate">
                {videoFile
                  ? videoFile.name
                  : editingReel
                  ? 'Upload Replacement Video (max 50MB)'
                  : 'Choose Video File (up to 50MB)'}
              </span>
              <input
                type="file"
                accept="video/mp4,video/webm,video/quicktime,.mp4,.webm,.mov"
                className="hidden"
                onChange={handleVideoFilePick}
              />
            </label>
            <input
              type="text"
              value={videoUrl}
              onChange={(e) => {
                setVideoUrl(e.target.value);
                if (!videoFile) setVideoPreviewUrl(e.target.value ? resolveImageUrl(e.target.value) : '');
              }}
              placeholder="Or paste video URL (https://... or /uploads/...)"
              className="w-full px-3 py-2 text-xs bg-white border border-stone-300 rounded-xl"
            />
          </div>

          <div className="p-3 rounded-xl bg-[#FAF8F5] border border-stone-200 space-y-2">
            <label className="block text-xs font-semibold text-stone-700">
              {editingReel ? 'Thumbnail Image (Keep or Replace)' : 'Thumbnail Image (Optional)'}
            </label>
            {(thumbPreviewUrl || (!thumbFile && thumbnailUrl)) && (
              <div className="rounded-xl overflow-hidden bg-white border border-stone-200 h-28 flex items-center justify-center">
                <img
                  src={thumbPreviewUrl || resolveImageUrl(thumbnailUrl)}
                  alt="Thumbnail preview"
                  className="max-h-28 w-auto object-contain"
                />
              </div>
            )}
            <label className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-dashed border-stone-300 text-xs font-semibold text-stone-700 cursor-pointer hover:bg-stone-50">
              <Upload className="w-4 h-4" />
              <span className="truncate">
                {thumbFile
                  ? thumbFile.name
                  : editingReel
                  ? 'Upload Replacement Thumbnail'
                  : 'Choose Thumbnail Image'}
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                className="hidden"
                onChange={handleFormThumbPick}
              />
            </label>
            <input
              type="text"
              value={thumbnailUrl}
              onChange={(e) => {
                setThumbnailUrl(e.target.value);
                if (!thumbFile) setThumbPreviewUrl(e.target.value ? resolveImageUrl(e.target.value) : '');
              }}
              placeholder="Or paste thumbnail URL"
              className="w-full px-3 py-2 text-xs bg-white border border-stone-300 rounded-xl"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Linked Product
              </label>
              <select
                value={productId}
                onChange={(e) => setProductId(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-stone-300 rounded-xl bg-white"
              >
                <option value="">-- Optional: Link a Product --</option>
                {products.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Display Order
              </label>
              <input
                type="number"
                min="0"
                value={sortOrder}
                onChange={(e) => setSortOrder(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs border border-stone-300 rounded-xl"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-5 pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-stone-700 cursor-pointer">
              <input
                type="checkbox"
                checked={isPublished}
                onChange={(e) => setIsPublished(e.target.checked)}
                className="rounded accent-[#8B1E3F]"
              />
              Publish Immediately
            </label>
            <label className="inline-flex items-center gap-2 text-xs font-semibold text-stone-700 cursor-pointer">
              <input
                type="checkbox"
                checked={isFeatured}
                onChange={(e) => setIsFeatured(e.target.checked)}
                className="rounded accent-[#D97706]"
              />
              Featured Reel
            </label>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="w-full py-2.5 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center justify-center gap-2"
          >
            {editingReel ? <Pencil className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            {saving
              ? uploadProgress > 0
                ? `${editingReel ? 'Updating' : 'Uploading'} (${uploadProgress}%)...`
                : editingReel
                ? 'Updating Reel...'
                : 'Uploading Reel...'
              : editingReel
              ? 'Update Reel'
              : 'Save Reel'}
          </button>
        </form>

        <div className="lg:col-span-7 space-y-3">
          {loading ? (
            <div className="bg-white rounded-2xl border p-8 animate-pulse h-64" />
          ) : reels.length === 0 ? (
            <div className="bg-white rounded-2xl border p-10 text-center text-stone-400">
              No reels added yet. Upload your first girls ethnic wear reel on the left.
            </div>
          ) : (
            reels.map((r) => {
              const published = r.isPublished !== false;
              const active = r.isActive !== false;
              const thumb = r.thumbnailUrl || r.productId?.images?.[0]?.url || '';
              return (
                <div
                  key={r._id}
                  className="bg-white rounded-2xl border border-stone-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="w-16 h-24 rounded-xl bg-stone-900 overflow-hidden shrink-0 border border-amber-200">
                      {thumb ? (
                        <img
                          src={resolveImageUrl(thumb)}
                          alt={r.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <video
                          src={resolveImageUrl(r.videoUrl)}
                          muted
                          className="w-full h-full object-cover"
                        />
                      )}
                    </div>
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p className="font-bold text-stone-900 truncate">{r.title}</p>
                        {r.isFeatured && (
                          <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold">
                            Featured
                          </span>
                        )}
                      </div>
                      {r.productId && (
                        <p className="text-xs font-semibold text-[#8B1E3F] truncate">
                          Linked: {r.productId.name} ({formatINR(r.productId.price || r.productId.variants?.[0]?.price || 0)})
                        </p>
                      )}
                      <p className="text-[11px] text-stone-400 truncate">
                        Order: {r.sortOrder ?? 0} • {published && active ? 'Live on Homepage & /reels' : 'Hidden'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEdit(r)}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                        editingReel?._id === r._id
                          ? 'bg-[#8B1E3F] text-white border-[#8B1E3F]'
                          : 'border-[#8B1E3F]/30 bg-rose-50/60 text-[#8B1E3F] hover:bg-rose-100'
                      }`}
                      title="Edit Reel"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Edit
                    </button>

                    <button
                      type="button"
                      onClick={() => openThumbModal(r)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold border border-amber-300 bg-amber-50/70 text-[#8B1E3F] hover:bg-amber-100 transition-colors"
                    >
                      <ImageIcon className="w-3.5 h-3.5" />
                      Edit Thumbnail
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleField(r, 'isPublished', !published)}
                      className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-semibold border ${
                        published
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : 'bg-stone-100 text-stone-600 border-stone-200'
                      }`}
                    >
                      {published ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      {published ? 'Published' : 'Unpublished'}
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleField(r, 'isFeatured', !r.isFeatured)}
                      className={`p-1.5 rounded-lg border ${
                        r.isFeatured
                          ? 'bg-amber-50 border-amber-300 text-[#D97706]'
                          : 'border-stone-200 text-stone-400'
                      }`}
                      title="Toggle Featured"
                    >
                      <Star className={`w-4 h-4 ${r.isFeatured ? 'fill-[#D97706]' : ''}`} />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDelete(r)}
                      className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 border border-red-200"
                      title="Delete Reel"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {thumbModalReel && (
        <div
          onClick={closeThumbModal}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-[#FAF8F5] rounded-3xl max-w-md w-full p-6 border border-amber-200 shadow-2xl space-y-4"
          >
            <div className="flex items-center justify-between border-b border-amber-200/80 pb-3">
              <div>
                <h3 className="font-display text-lg font-bold text-[#8B1E3F]">
                  Edit Reel Thumbnail
                </h3>
                <p className="text-xs text-stone-500 truncate max-w-[260px]">
                  {thumbModalReel.title}
                </p>
              </div>
              <button
                type="button"
                onClick={closeThumbModal}
                className="p-1.5 rounded-full text-stone-500 hover:bg-amber-100"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex justify-center">
              <div className="w-40 aspect-[9/16] rounded-2xl overflow-hidden bg-stone-900 border-2 border-[#D97706]/60 shadow-inner">
                {newThumbPreview ? (
                  <img
                    src={newThumbPreview}
                    alt="New thumbnail preview"
                    className="w-full h-full object-cover"
                  />
                ) : thumbModalReel.thumbnailUrl ? (
                  <img
                    src={resolveImageUrl(thumbModalReel.thumbnailUrl)}
                    alt={thumbModalReel.title}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <video
                    src={resolveImageUrl(thumbModalReel.videoUrl)}
                    muted
                    preload="metadata"
                    className="w-full h-full object-cover"
                  />
                )}
              </div>
            </div>

            <label className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white border-2 border-dashed border-[#8B1E3F]/40 hover:border-[#8B1E3F] text-xs font-semibold text-[#8B1E3F] cursor-pointer transition-colors">
              <Upload className="w-4 h-4" />
              <span className="truncate">
                {newThumbFile
                  ? newThumbFile.name
                  : 'Choose JPG, PNG, or WEBP Thumbnail (Max 5MB)'}
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={handleThumbFileSelect}
              />
            </label>

            <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
              {thumbModalReel.thumbnailUrl && (
                <button
                  type="button"
                  disabled={savingThumb}
                  onClick={handleRemoveThumbnail}
                  className="flex-1 py-2.5 px-4 rounded-full border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold transition-colors disabled:opacity-50"
                >
                  Remove Custom Thumbnail
                </button>
              )}
              <button
                type="button"
                disabled={savingThumb || !newThumbFile}
                onClick={handleSaveThumbnail}
                className="flex-1 py-2.5 px-4 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] disabled:bg-stone-300 text-white text-xs font-semibold transition-colors"
              >
                {savingThumb ? 'Saving...' : 'Save Thumbnail'}
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
