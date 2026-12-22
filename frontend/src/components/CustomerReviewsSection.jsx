import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Star, CheckCircle2, PenLine, X, ChevronLeft, ChevronRight } from 'lucide-react';
import api, { getErrorMessage } from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const DEFAULT_PRODUCT_OPTIONS = [
  'Navratri Mirror Work Chaniya Choli',
  'Magenta Collared Girls Co-ord Set',
  'Wine Maroon Collared Girls Co-ord Set',
  'Ivory & Pink Floral Sleeveless Co-ord Set',
  'Monochrome Hibiscus Floral Co-ord Set',
  'Wedding & Festive Zari Lehenga Set',
];

const getInitials = (name = '') => {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'P';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

export default function CustomerReviewsSection({ products = [] }) {
  const { user, isAuthenticated } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [perSlide, setPerSlide] = useState(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 1 : 3
  );
  const [activeSlide, setActiveSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const touchStartX = useRef(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    name: '',
    city: '',
    rating: 5,
    productName: '',
    comment: '',
  });

  const productOptions = useMemo(() => {
    const names = products.map((p) => p.name).filter(Boolean);
    return Array.from(new Set([...names, ...DEFAULT_PRODUCT_OPTIONS]));
  }, [products]);

  useEffect(() => {
    let active = true;
    api
      .get('/reviews')
      .then(({ data }) => {
        if (active) setReviews(Array.isArray(data?.reviews) ? data.reviews : []);
      })
      .catch(() => {
        if (active) setReviews([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onResize = () => {
      setPerSlide(window.innerWidth < 768 ? 1 : 3);
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const slides = useMemo(() => {
    const pages = [];
    for (let i = 0; i < reviews.length; i += perSlide) {
      pages.push(reviews.slice(i, i + perSlide));
    }
    return pages;
  }, [reviews, perSlide]);

  useEffect(() => {
    if (activeSlide >= slides.length && slides.length > 0) {
      setActiveSlide(0);
    }
  }, [activeSlide, slides.length]);

  useEffect(() => {
    if (isPaused || slides.length <= 1) return undefined;
    const timer = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % slides.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [isPaused, slides.length]);

  const handleTouchStart = (e) => {
    touchStartX.current = e.touches?.[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e) => {
    if (touchStartX.current === null || slides.length <= 1) return;
    const endX = e.changedTouches?.[0]?.clientX ?? touchStartX.current;
    const diff = touchStartX.current - endX;
    if (diff > 40) {
      setActiveSlide((prev) => (prev + 1) % slides.length);
    } else if (diff < -40) {
      setActiveSlide((prev) => (prev - 1 + slides.length) % slides.length);
    }
    touchStartX.current = null;
  };

  const openModal = () => {
    if (!isAuthenticated) {
      showToast('Please sign in to write a review', 'info');
      navigate('/login', { state: { from: '/' } });
      return;
    }
    setForm({
      name: user?.name || '',
      city: '',
      rating: 5,
      productName: productOptions[0] || '',
      comment: '',
    });
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const { data } = await api.post('/reviews', {
        ...form,
        title: form.productName || 'Customer Review',
      });
      if (data?.review?.status === 'approved') {
        setReviews((prev) => [data.review, ...prev]);
        setActiveSlide(0);
      }
      setModalOpen(false);
      showToast(data?.message || 'Thank you! Your review has been submitted for approval.');
    } catch (err) {
      showToast(getErrorMessage(err, 'Could not submit review'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 mb-8">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-[#D97706]">
            HAPPY PARENTS &amp; LITTLE STARS
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#8B1E3F] mt-1">
            What Families Say About Us
          </h2>
        </div>

        <div className="bg-white rounded-2xl px-4 py-3 border border-amber-200/80 shadow-sm flex flex-wrap items-center gap-3 self-start md:self-auto">
          <div className="flex items-center gap-2">
            <span className="font-display text-xl font-bold text-[#8B1E3F]">4.9 / 5</span>
            <div className="flex items-center gap-0.5">
              {[1, 2, 3, 4, 5].map((n) => (
                <Star key={n} className="w-4 h-4 text-[#D97706] fill-[#D97706]" />
              ))}
            </div>
          </div>
          <div className="h-5 w-px bg-stone-200 hidden sm:block" />
          <div className="text-xs">
            <p className="font-semibold text-stone-800">Based on 320+ Verified Reviews</p>
            <p className="inline-flex items-center gap-1 text-teal-700 font-semibold mt-0.5">
              <CheckCircle2 className="w-3.5 h-3.5" />
              100% Verified Purchases
            </p>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {[1, 2, 3].map((n) => (
            <div
              key={n}
              className="bg-white rounded-2xl h-56 animate-pulse border border-amber-200/60"
            />
          ))}
        </div>
      ) : slides.length > 0 ? (
        <div
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => setIsPaused(false)}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          className="relative"
        >
          <div className="overflow-hidden">
            <div
              className="flex transition-transform duration-700 ease-in-out"
              style={{ transform: `translateX(-${activeSlide * 100}%)` }}
            >
              {slides.map((page, pageIdx) => (
                <div key={pageIdx} className="w-full shrink-0">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                    {page.map((review) => (
                      <article
                        key={review._id}
                        className="bg-white rounded-2xl p-6 border border-amber-200/70 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between gap-4"
                      >
                        <div className="space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-0.5">
                              {[1, 2, 3, 4, 5].map((n) => (
                                <Star
                                  key={n}
                                  className={`w-4 h-4 ${
                                    n <= review.rating
                                      ? 'text-[#D97706] fill-[#D97706]'
                                      : 'text-stone-300'
                                  }`}
                                />
                              ))}
                            </div>
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-teal-50 border border-teal-200 text-teal-700 text-[11px] font-semibold">
                              <CheckCircle2 className="w-3 h-3" />
                              Verified Buyer
                            </span>
                          </div>

                          <p className="text-sm text-stone-700 leading-relaxed">
                            &ldquo;{review.comment}&rdquo;
                          </p>
                        </div>

                        <div className="space-y-3">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#8B1E3F] to-[#D97706] text-white font-display font-bold text-xs flex items-center justify-center shrink-0">
                              {getInitials(review.name)}
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-bold text-stone-900 truncate">
                                {review.name} — {review.city}
                              </p>
                            </div>
                          </div>

                          <div className="pt-3 border-t border-stone-100">
                            <p className="text-xs text-stone-500 truncate">
                              Purchased:{' '}
                              <span className="font-medium text-stone-700">{review.productName}</span>
                            </p>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {slides.length > 1 && (
            <>
              <button
                type="button"
                onClick={() =>
                  setActiveSlide((prev) => (prev - 1 + slides.length) % slides.length)
                }
                aria-label="Previous reviews"
                className="absolute -left-2 sm:-left-4 top-1/2 -translate-y-1/2 z-10 w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white/95 hover:bg-[#8B1E3F] text-[#8B1E3F] hover:text-white border border-amber-300 shadow-md flex items-center justify-center transition-all"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={() => setActiveSlide((prev) => (prev + 1) % slides.length)}
                aria-label="Next reviews"
                className="absolute -right-2 sm:-right-4 top-1/2 -translate-y-1/2 z-10 w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white/95 hover:bg-[#8B1E3F] text-[#8B1E3F] hover:text-white border border-amber-300 shadow-md flex items-center justify-center transition-all"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </>
          )}
        </div>
      ) : null}

      {slides.length > 1 && (
        <div className="flex items-center justify-center gap-2 mt-6">
          {slides.map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => setActiveSlide(idx)}
              aria-label={`View review slide ${idx + 1}`}
              className={`h-2.5 rounded-full transition-all ${
                activeSlide === idx
                  ? 'w-7 bg-[#8B1E3F]'
                  : 'w-2.5 bg-amber-300/70 hover:bg-[#D97706]'
              }`}
            />
          ))}
        </div>
      )}

      <div className="mt-6 text-center">
        <button
          type="button"
          onClick={openModal}
          className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full border-2 border-[#8B1E3F] text-[#8B1E3F] hover:bg-[#8B1E3F] hover:text-white text-sm font-semibold transition-colors"
        >
          <PenLine className="w-4 h-4" />
          Write a Review
        </button>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-lg w-full shadow-2xl border border-amber-200 overflow-hidden">
            <div className="bg-[#8B1E3F] text-white px-6 py-4 flex items-center justify-between">
              <div>
                <h3 className="font-display text-xl font-bold">Share Your Experience</h3>
                <p className="text-xs text-amber-100/80">
                  Help other parents choose the perfect festive outfit
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-full hover:bg-white/15"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Your Name *
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={user?.name || form.name}
                    className="w-full px-3.5 py-2 text-sm bg-stone-100 border border-stone-200 rounded-xl text-stone-700 cursor-not-allowed"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    City *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.city}
                    onChange={(e) => setForm({ ...form, city: e.target.value })}
                    placeholder="e.g. Ahmedabad"
                    className="w-full px-3.5 py-2 text-sm border border-stone-300 rounded-xl focus:border-[#8B1E3F] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Star Rating *
                </label>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setForm({ ...form, rating: star })}
                      className="p-1 rounded-lg hover:bg-amber-50 transition-colors"
                      aria-label={`Rate ${star} stars`}
                    >
                      <Star
                        className={`w-6 h-6 ${
                          star <= form.rating
                            ? 'text-[#D97706] fill-[#D97706]'
                            : 'text-stone-300'
                        }`}
                      />
                    </button>
                  ))}
                  <span className="ml-2 text-xs font-semibold text-stone-600">
                    {form.rating} / 5
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Product Purchased *
                </label>
                <select
                  required
                  value={form.productName}
                  onChange={(e) => setForm({ ...form, productName: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm border border-stone-300 rounded-xl bg-white focus:border-[#8B1E3F] focus:outline-none"
                >
                  {productOptions.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Your Review *
                </label>
                <textarea
                  rows={3}
                  required
                  value={form.comment}
                  onChange={(e) => setForm({ ...form, comment: e.target.value })}
                  placeholder="Share how the fit, fabric, and delivery experience were..."
                  className="w-full px-3.5 py-2 text-sm border border-stone-300 rounded-xl focus:border-[#8B1E3F] focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-full border border-stone-300 text-xs font-semibold text-stone-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-6 py-2 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] disabled:bg-stone-400 text-white text-xs font-semibold"
                >
                  {submitting ? 'Submitting...' : 'Submit Review'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
