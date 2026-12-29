import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Star,
  CheckCircle2,
  PenLine,
  Upload,
  Trash2,
  Pencil,
  LogIn,
  UserPlus,
  X,
} from 'lucide-react';
import api, { getErrorMessage } from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useTerms } from '../context/TermsContext';
import { formatDateDDMMYYYY, resolveImageUrl } from '../utils/formatters';

export default function ProductReviewsSection({ productId, productName }) {
  const { user, isAuthenticated } = useAuth();
  const { showToast } = useToast();
  const { requireTermsOrPrompt } = useTerms();
  const location = useLocation();

  const [reviews, setReviews] = useState([]);
  const [averageRating, setAverageRating] = useState(0);
  const [totalReviews, setTotalReviews] = useState(0);
  const [myReview, setMyReview] = useState(null);
  const [loading, setLoading] = useState(true);

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [rating, setRating] = useState(5);
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const [files, setFiles] = useState([]);
  const [previews, setPreviews] = useState([]);
  const [submitting, setSubmitting] = useState(false);

  const loadReviews = async () => {
    if (!productId) return;
    setLoading(true);
    try {
      const { data } = await api.get('/reviews', { params: { productId } });
      setReviews(Array.isArray(data?.reviews) ? data.reviews : []);
      setAverageRating(Number(data?.averageRating) || 0);
      setTotalReviews(Number(data?.totalReviews) || 0);
      setMyReview(data?.myReview || null);
    } catch {
      setReviews([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadReviews();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId, isAuthenticated]);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('openReview') === '1' && isAuthenticated && !myReview) {
      setFormOpen(true);
    }
  }, [location.search, isAuthenticated, myReview]);

  const handleFileChange = (e) => {
    const selected = Array.from(e.target.files || []).slice(0, 4);
    e.target.value = '';
    const valid = selected.filter((f) =>
      ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'].includes(f.type) &&
      f.size <= 5 * 1024 * 1024
    );
    if (valid.length !== selected.length) {
      showToast('Only JPG, PNG, WEBP images up to 5MB are allowed', 'error');
    }
    previews.forEach((p) => URL.revokeObjectURL(p));
    setFiles(valid);
    setPreviews(valid.map((f) => URL.createObjectURL(f)));
  };

  const resetForm = () => {
    previews.forEach((p) => URL.revokeObjectURL(p));
    setEditingId(null);
    setRating(5);
    setTitle('');
    setComment('');
    setFiles([]);
    setPreviews([]);
    setFormOpen(false);
  };

  const handleStartEdit = () => {
    if (!myReview) return;
    setEditingId(myReview._id);
    setRating(myReview.rating || 5);
    setTitle(myReview.title || '');
    setComment(myReview.comment || '');
    setFiles([]);
    setPreviews([]);
    setFormOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!requireTermsOrPrompt('submit a product review')) {
      return;
    }
    if (!isAuthenticated) {
      showToast('Please sign in to submit a review', 'error');
      return;
    }
    if (!title.trim() || !comment.trim()) {
      showToast('Please enter both a review title and description', 'error');
      return;
    }

    setSubmitting(true);
    try {
      if (editingId) {
        await api.put(`/reviews/${editingId}`, {
          rating,
          title: title.trim(),
          comment: comment.trim(),
        });
        showToast('Review updated and submitted for approval!');
      } else {
        const fd = new FormData();
        fd.append('productId', productId);
        fd.append('productName', productName || '');
        fd.append('rating', String(rating));
        fd.append('title', title.trim());
        fd.append('comment', comment.trim());
        files.forEach((file) => fd.append('images', file));

        const { data } = await api.post('/reviews', fd, {
          headers: { 'Content-Type': 'multipart/form-data' },
        });
        showToast(data?.message || 'Review submitted for approval!');
      }
      resetForm();
      loadReviews();
    } catch (err) {
      showToast(getErrorMessage(err, 'Could not submit review'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteMyReview = async () => {
    if (!myReview || !window.confirm('Delete your review?')) return;
    try {
      await api.delete(`/reviews/${myReview._id}`);
      showToast('Your review was deleted', 'info');
      setMyReview(null);
      loadReviews();
    } catch (err) {
      showToast(getErrorMessage(err, 'Delete failed'), 'error');
    }
  };

  const returnToWithReview = `${location.pathname}?openReview=1`;

  return (
    <section className="mt-14 pt-10 border-t border-amber-200/80">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-[#D97706]">
            CUSTOMER REVIEWS
          </p>
          <h2 className="font-display text-2xl font-bold text-[#8B1E3F] mt-1">
            Ratings &amp; Family Feedback
          </h2>
          <div className="flex items-center gap-2 mt-1.5">
            <div className="flex items-center gap-0.5">
              {[1, 2, 3, 4, 5].map((n) => (
                <Star
                  key={n}
                  className={`w-4 h-4 ${
                    n <= Math.round(averageRating)
                      ? 'text-[#D97706] fill-[#D97706]'
                      : 'text-stone-300'
                  }`}
                />
              ))}
            </div>
            <span className="text-sm font-bold text-stone-900">
              {totalReviews > 0 ? `${averageRating} / 5` : 'No ratings yet'}
            </span>
            <span className="text-xs text-stone-500">
              ({totalReviews} approved {totalReviews === 1 ? 'review' : 'reviews'})
            </span>
          </div>
        </div>

        {!myReview && (
          <button
            type="button"
            onClick={() => setFormOpen((prev) => !prev)}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] text-white text-xs sm:text-sm font-semibold shadow-sm transition-colors self-start sm:self-auto"
          >
            <PenLine className="w-4 h-4" />
            Write a Review
          </button>
        )}
      </div>

      {/* Guest Login Prompt or Authenticated Review Form */}
      {formOpen && (
        <div className="bg-white rounded-3xl border border-amber-200 p-5 sm:p-6 mb-8 shadow-sm">
          {!isAuthenticated ? (
            <div className="text-center py-4 space-y-3 max-w-md mx-auto">
              <h3 className="font-display text-xl font-bold text-[#8B1E3F]">
                Sign in to Write a Review
              </h3>
              <p className="text-xs sm:text-sm text-stone-600">
                Only registered Swara Ethnics customers can submit verified product reviews.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                <Link
                  to="/login"
                  state={{ from: returnToWithReview }}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] text-white text-xs font-semibold"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  Login
                </Link>
                <Link
                  to="/register"
                  state={{ from: returnToWithReview }}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full border-2 border-[#8B1E3F] text-[#8B1E3F] hover:bg-rose-50 text-xs font-semibold"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Create Account
                </Link>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="flex items-center justify-between border-b border-stone-100 pb-3">
                <h3 className="font-display text-lg font-bold text-[#8B1E3F]">
                  {editingId ? 'Edit Your Review' : 'Write Your Review'}
                </h3>
                <button
                  type="button"
                  onClick={resetForm}
                  className="p-1.5 rounded-full text-stone-400 hover:text-stone-700"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    Customer Name (Verified Account)
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={user?.name || ''}
                    className="w-full px-3.5 py-2 text-sm bg-stone-100 border border-stone-200 rounded-xl text-stone-700 cursor-not-allowed"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-600 mb-1">
                    Customer Email (Verified Account)
                  </label>
                  <input
                    type="email"
                    readOnly
                    value={user?.email || ''}
                    className="w-full px-3.5 py-2 text-sm bg-stone-100 border border-stone-200 rounded-xl text-stone-700 cursor-not-allowed"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Star Rating *
                </label>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setRating(star)}
                      className="p-1 rounded-lg hover:bg-amber-50"
                    >
                      <Star
                        className={`w-6 h-6 ${
                          star <= rating
                            ? 'text-[#D97706] fill-[#D97706]'
                            : 'text-stone-300'
                        }`}
                      />
                    </button>
                  ))}
                  <span className="ml-2 text-xs font-semibold text-stone-600">
                    {rating} / 5
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Review Title *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Gorgeous embroidery & soft cotton lining!"
                  className="w-full px-3.5 py-2 text-sm border border-stone-300 rounded-xl focus:border-[#8B1E3F] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Review Description *
                </label>
                <textarea
                  rows={3}
                  required
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Share how the fit, fabric quality, and festive look turned out..."
                  className="w-full px-3.5 py-2 text-sm border border-stone-300 rounded-xl focus:border-[#8B1E3F] focus:outline-none"
                />
              </div>

              {!editingId && (
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1.5">
                    Review Photos (Optional, up to 4)
                  </label>
                  <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-dashed border-[#8B1E3F]/50 bg-[#FAF8F5] text-xs font-semibold text-[#8B1E3F] cursor-pointer hover:bg-rose-50/40">
                    <Upload className="w-4 h-4" />
                    Upload Photos (JPG, PNG, WEBP)
                    <input
                      type="file"
                      multiple
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={handleFileChange}
                    />
                  </label>
                  {previews.length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-2.5">
                      {previews.map((src, idx) => (
                        <img
                          key={idx}
                          src={src}
                          alt={`Preview ${idx + 1}`}
                          className="w-16 h-16 rounded-xl object-cover border border-amber-200"
                        />
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={resetForm}
                  className="px-4 py-2 rounded-full border border-stone-300 text-xs font-semibold text-stone-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-2 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] disabled:bg-stone-400 text-white text-xs font-semibold"
                >
                  {submitting
                    ? 'Submitting...'
                    : editingId
                    ? 'Update Review'
                    : 'Submit Review'}
                </button>
              </div>
            </form>
          )}
        </div>
      )}

      {/* Logged-in Customer's Own Review (Even if Pending Approval) */}
      {myReview && (
        <div className="bg-[#FAF8F5] rounded-2xl border border-amber-300 p-5 mb-6 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-[#8B1E3F]">
                Your Review
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                  myReview.status === 'approved'
                    ? 'bg-emerald-100 text-emerald-800'
                    : myReview.status === 'rejected'
                    ? 'bg-red-100 text-red-700'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {myReview.status === 'approved'
                  ? 'Approved'
                  : myReview.status === 'rejected'
                  ? 'Rejected'
                  : 'Pending Approval'}
              </span>
              {myReview.verifiedPurchase && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Verified Purchase
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleStartEdit}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-stone-300 bg-white text-xs font-semibold text-stone-700 hover:border-[#8B1E3F]"
              >
                <Pencil className="w-3 h-3" /> Edit
              </button>
              <button
                type="button"
                onClick={handleDeleteMyReview}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-red-200 bg-red-50 text-xs font-semibold text-red-700 hover:bg-red-100"
              >
                <Trash2 className="w-3 h-3" /> Delete
              </button>
            </div>
          </div>
          {myReview.title && <p className="font-bold text-sm text-stone-900">{myReview.title}</p>}
          <p className="text-xs sm:text-sm text-stone-700">{myReview.comment}</p>
        </div>
      )}

      {/* Approved Reviews List */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2].map((n) => (
            <div key={n} className="h-36 bg-white rounded-2xl border animate-pulse" />
          ))}
        </div>
      ) : reviews.length === 0 ? (
        <div className="bg-white rounded-2xl border border-stone-200 p-8 text-center text-sm text-stone-500">
          No approved reviews for this outfit yet. Be the first to review!
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {reviews.map((r) => (
            <article
              key={r._id}
              className="bg-white rounded-2xl border border-amber-200/70 p-5 shadow-xs space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-sm text-stone-900">{r.name}</span>
                    {r.verifiedPurchase && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-teal-50 text-teal-700 text-[10px] font-bold">
                        <CheckCircle2 className="w-3 h-3" />
                        Verified Purchase
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-0.5 mt-1">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Star
                        key={star}
                        className={`w-3.5 h-3.5 ${
                          star <= r.rating
                            ? 'text-[#D97706] fill-[#D97706]'
                            : 'text-stone-300'
                        }`}
                      />
                    ))}
                  </div>
                </div>
                <span className="text-[11px] text-stone-400">
                  {formatDateDDMMYYYY(r.createdAt)}
                </span>
              </div>

              {r.title && <h4 className="font-bold text-sm text-[#8B1E3F]">{r.title}</h4>}
              <p className="text-xs sm:text-sm text-stone-700 leading-relaxed">{r.comment}</p>

              {(r.images || []).length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {r.images.map((img, idx) => (
                    <img
                      key={idx}
                      src={resolveImageUrl(img.url)}
                      alt={`Review ${idx + 1}`}
                      className="w-16 h-16 rounded-xl object-cover border border-stone-200"
                    />
                  ))}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
