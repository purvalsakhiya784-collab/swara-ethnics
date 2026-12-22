import { useEffect, useState } from 'react';
import {
  Video,
  Plus,
  Trash2,
  Eye,
  EyeOff,
  Star,
  Upload,
} from 'lucide-react';
import AdminLayout from '../components/AdminLayout';
import api, { getErrorMessage } from '../utils/api';
import { useToast } from '../context/ToastContext';
import { formatINR, resolveImageUrl } from '../utils/formatters';

export default function AdminReelsPage() {
  const { showToast } = useToast();
  const [reels, setReels] = useState([]);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [thumbnailUrl, setThumbnailUrl] = useState('');
  const [videoFile, setVideoFile] = useState(null);
  const [thumbFile, setThumbFile] = useState(null);
  const [productId, setProductId] = useState('');
  const [sortOrder, setSortOrder] = useState(0);
  const [isFeatured, setIsFeatured] = useState(false);
  const [isPublished, setIsPublished] = useState(true);

  const loadData = async () => {
    setLoading(true);
    try {
      const [reelsRes, prodsRes] = await Promise.all([
        api.get('/admin/reels'),
        api.get('/products?includeInactive=true'),
      ]);
      setReels(reelsRes.data?.reels || []);
      setProducts(prodsRes.data?.products || []);
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to load reels'), 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!title.trim()) {
      showToast('Reel title is required', 'error');
      return;
    }
    if (!videoFile && !videoUrl.trim()) {
      showToast('Please upload a video file or enter a video URL', 'error');
      return;
    }

    setSaving(true);
    try {
      const fd = new FormData();
      fd.append('title', title.trim());
      fd.append('description', description.trim());
      if (videoUrl.trim()) fd.append('videoUrl', videoUrl.trim());
      if (thumbnailUrl.trim()) fd.append('thumbnailUrl', thumbnailUrl.trim());
      if (videoFile) fd.append('video', videoFile);
      if (thumbFile) fd.append('thumbnail', thumbFile);
      if (productId) fd.append('productId', productId);
      fd.append('sortOrder', String(Number(sortOrder) || 0));
      fd.append('isFeatured', String(isFeatured));
      fd.append('isPublished', String(isPublished));
      fd.append('isActive', 'true');

      await api.post('/admin/reels', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      showToast('Reel saved successfully');
      setTitle('');
      setDescription('');
      setVideoUrl('');
      setThumbnailUrl('');
      setVideoFile(null);
      setThumbFile(null);
      setProductId('');
      setSortOrder(0);
      setIsFeatured(false);
      setIsPublished(true);
      loadData();
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to upload reel'), 'error');
    } finally {
      setSaving(false);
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

  return (
    <AdminLayout
      title="Reels / Videos Manager"
      subtitle="Upload shoppable 9:16 reels, link girls ethnic outfits, and control publishing"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleCreate}
          className="lg:col-span-5 bg-white rounded-2xl border border-amber-200/80 p-5 shadow-xs space-y-3.5 h-fit"
        >
          <h2 className="font-display text-lg font-bold text-[#8B1E3F] flex items-center gap-2">
            <Video className="w-4 h-4 text-[#D97706]" />
            Add Shoppable Reel
          </h2>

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
              Upload Video (MP4/WEBM/MOV) or Paste Video URL *
            </label>
            <label className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-dashed border-[#8B1E3F]/50 text-xs font-semibold text-[#8B1E3F] cursor-pointer hover:bg-rose-50/40">
              <Upload className="w-4 h-4" />
              <span className="truncate">
                {videoFile ? videoFile.name : 'Choose Video File (up to 50MB)'}
              </span>
              <input
                type="file"
                accept="video/mp4,video/webm,video/quicktime"
                className="hidden"
                onChange={(e) => setVideoFile(e.target.files?.[0] || null)}
              />
            </label>
            <input
              type="text"
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              placeholder="Or paste video URL (https://... or /uploads/...)"
              className="w-full px-3 py-2 text-xs bg-white border border-stone-300 rounded-xl"
            />
          </div>

          <div className="p-3 rounded-xl bg-[#FAF8F5] border border-stone-200 space-y-2">
            <label className="block text-xs font-semibold text-stone-700">
              Thumbnail Image (Optional)
            </label>
            <label className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-dashed border-stone-300 text-xs font-semibold text-stone-700 cursor-pointer hover:bg-stone-50">
              <Upload className="w-4 h-4" />
              <span className="truncate">
                {thumbFile ? thumbFile.name : 'Choose Thumbnail Image'}
              </span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => setThumbFile(e.target.files?.[0] || null)}
              />
            </label>
            <input
              type="text"
              value={thumbnailUrl}
              onChange={(e) => setThumbnailUrl(e.target.value)}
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
            <Plus className="w-4 h-4" />
            {saving ? 'Uploading Reel...' : 'Save Reel'}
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
    </AdminLayout>
  );
}
