import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Star, CheckCircle2, PenLine, X, ChevronLeft, ChevronRight, ArrowRight } from 'lucide-react';
import api, { getErrorMessage } from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import UserAvatar from './UserAvatar';
import { formatDateDDMMYYYY } from '../utils/formatters';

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
  const carouselRef = useRef(null);
  const hoverTimerRef = useRef(null);

  const [hoveredPopup, setHoveredPopup] = useState(null); // { review, left, top }
  const [mobilePopupReview, setMobilePopupReview] = useState(null);
  const [allReviewsOpen, setAllReviewsOpen] = useState(false);
  const [allReviewsFilter, setAllReviewsFilter] = useState('all'); // all | 5 | 4 | verified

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
    if (isPaused || slides.length <= 1 || hoveredPopup || mobilePopupReview || allReviewsOpen) {
      return undefined;
    }
    const timer = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % slides.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [isPaused, slides.length, hoveredPopup, mobilePopupReview, allReviewsOpen]);

  useEffect(() => {
    setHoveredPopup(null);
  }, [activeSlide]);

  useEffect(() => {
    return () => {
      if (hoverTimerRef.current) clearTimeout(hoverTimerRef.current);
    };
  }, []);

  const clearHoverTimer = () => {
    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
  };

  const openCardPopup = (review, cardEl) => {
    clearHoverTimer();
    if (!cardEl || !carouselRef.current) return;
    if (typeof window !== 'undefined' && window.innerWidth < 768) return;

    const containerRect = carouselRef.current.getBoundingClientRect();
    const cardRect = cardEl.getBoundingClientRect();
    const popupWidth = Math.min(340, containerRect.width - 16);
    const rawCenter = cardRect.left - containerRect.left + cardRect.width / 2;
    const clampedLeft = Math.max(
      popupWidth / 2 + 8,
      Math.min(rawCenter, containerRect.width - popupWidth / 2 - 8)
    );

    setHoveredPopup({
      review,
      left: clampedLeft,
      top: cardRect.top - containerRect.top,
      width: popupWidth,
    });
  };

  const scheduleClosePopup = () => {
    clearHoverTimer();
    hoverTimerRef.current = setTimeout(() => {
      setHoveredPopup(null);
    }, 150);
  };

  const handleCardTap = (review, cardEl) => {
    if (typeof window !== 'undefined' && window.innerWidth < 768) {
      setMobilePopupReview(review);
    } else {
      openCardPopup(review, cardEl);
    }
  };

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
          ref={carouselRef}
          onMouseEnter={() => setIsPaused(true)}
          onMouseLeave={() => {
            setIsPaused(false);
            scheduleClosePopup();
          }}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
          className="relative"
        >
          {/* Floating Desktop Hover Popup (outside overflow-hidden to avoid clipping) */}
          {hoveredPopup && (
            <div
              role="dialog"
              aria-label={`Full review by ${hoveredPopup.review.name}`}
              onMouseEnter={clearHoverTimer}
              onMouseLeave={scheduleClosePopup}
              style={{
                left: `${hoveredPopup.left}px`,
                top: `${hoveredPopup.top}px`,
                width: `${hoveredPopup.width}px`,
                transform: 'translate(-50%, calc(-100% - 14px))',
              }}
              className="hidden md:block absolute z-40 rounded-2xl bg-white border border-[#EFA4BC] shadow-2xl p-4 sm:p-5 transition-all duration-200 ease-out motion-reduce:transition-none"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <UserAvatar
                      src={hoveredPopup.review.user?.avatar}
                      name={hoveredPopup.review.name}
                      size="sm"
                      gradientClass="bg-gradient-to-br from-[#8B123D] to-[#EFA4BC] text-white"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-stone-900 truncate">
                        {hoveredPopup.review.name}
                        {hoveredPopup.review.city ? ` • ${hoveredPopup.review.city}` : ''}
                      </p>
                      <p className="text-[11px] text-stone-400">
                        {formatDateDDMMYYYY(hoveredPopup.review.createdAt)}
                      </p>
                    </div>
                  </div>
                  {(hoveredPopup.review.isVerifiedPurchase ||
                    hoveredPopup.review.verifiedPurchase) && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold shrink-0">
                      <CheckCircle2 className="w-3 h-3" />
                      Verified Buyer
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-0.5">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Star
                        key={n}
                        className={`w-3.5 h-3.5 ${
                          n <= hoveredPopup.review.rating
                            ? 'text-[#D97706] fill-[#D97706]'
                            : 'text-stone-300'
                        }`}
                      />
                    ))}
                  </div>
                  {hoveredPopup.review.productName && (
                    <span className="text-[11px] font-semibold text-[#8B123D] truncate max-w-[170px]">
                      {hoveredPopup.review.productName}
                    </span>
                  )}
                </div>

                <p className="text-xs sm:text-[13px] text-stone-700 leading-relaxed max-h-36 overflow-y-auto pr-1">
                  &ldquo;{hoveredPopup.review.comment}&rdquo;
                </p>

                <div className="pt-2 border-t border-[#FCE4EC] flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => {
                      setHoveredPopup(null);
                      setAllReviewsOpen(true);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-bold text-[#8B123D] hover:text-[#D97706] transition-colors"
                  >
                    View All Reviews
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setHoveredPopup(null)}
                    className="text-[11px] text-stone-400 hover:text-stone-700"
                  >
                    Close
                  </button>
                </div>
              </div>

              {/* Downward pointer arrow */}
              <div
                aria-hidden="true"
                className="w-3.5 h-3.5 bg-white border-r border-b border-[#EFA4BC] rotate-45 absolute left-1/2 -bottom-2 -translate-x-1/2"
              />
            </div>
          )}

          <div className="overflow-hidden py-3 -my-3 px-1 -mx-1">
            <div
              className="flex transition-transform duration-700 ease-in-out"
              style={{ transform: `translateX(-${activeSlide * 100}%)` }}
            >
              {slides.map((page, pageIdx) => (
                <div key={pageIdx} className="w-full shrink-0">
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                    {page.map((review) => {
                      const isCardActive = hoveredPopup?.review?._id === review._id;
                      const isVerified = Boolean(
                        review.isVerifiedPurchase || review.verifiedPurchase
                      );
                      return (
                        <article
                          key={review._id}
                          tabIndex={0}
                          onMouseEnter={(e) => openCardPopup(review, e.currentTarget)}
                          onMouseLeave={scheduleClosePopup}
                          onFocus={(e) => openCardPopup(review, e.currentTarget)}
                          onBlur={scheduleClosePopup}
                          onClick={(e) => handleCardTap(review, e.currentTarget)}
                          className={`bg-white rounded-2xl p-6 border cursor-pointer flex flex-col justify-between gap-4 transition-all duration-300 ease-out motion-reduce:transition-none motion-reduce:transform-none focus:outline-none ${
                            isCardActive
                              ? '-translate-y-2 scale-[1.02] border-[#EFA4BC] ring-2 ring-[#FCE4EC] shadow-xl'
                              : 'border-amber-200/70 shadow-sm hover:-translate-y-2 hover:scale-[1.02] hover:border-[#EFA4BC] hover:shadow-xl'
                          }`}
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
                              {isVerified && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-semibold">
                                  <CheckCircle2 className="w-3 h-3" />
                                  Verified Buyer
                                </span>
                              )}
                            </div>

                            <p className="text-sm text-stone-700 leading-relaxed line-clamp-4">
                              &ldquo;{review.comment}&rdquo;
                            </p>
                          </div>

                          <div className="space-y-3">
                            <div className="flex items-center gap-3">
                              <UserAvatar
                                src={review.user?.avatar}
                                name={review.name}
                                size="sm"
                                gradientClass="bg-gradient-to-br from-[#8B1E3F] to-[#D97706] text-white"
                              />
                              <div className="min-w-0">
                                <p className="text-sm font-bold text-stone-900 truncate">
                                  {review.name}
                                  {review.city ? ` — ${review.city}` : ''}
                                </p>
                                <p className="text-[11px] text-stone-400">
                                  {formatDateDDMMYYYY(review.createdAt)}
                                </p>
                              </div>
                            </div>

                            <div className="pt-3 border-t border-stone-100">
                              <p className="text-xs text-stone-500 truncate">
                                Purchased:{' '}
                                <span className="font-medium text-stone-700">
                                  {review.productName}
                                </span>
                              </p>
                            </div>
                          </div>
                        </article>
                      );
                    })}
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

      <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          onClick={openModal}
          className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full border-2 border-[#8B1E3F] text-[#8B1E3F] hover:bg-[#8B1E3F] hover:text-white text-sm font-semibold transition-colors"
        >
          <PenLine className="w-4 h-4" />
          Write a Review
        </button>
        {reviews.length > 0 && (
          <button
            type="button"
            onClick={() => setAllReviewsOpen(true)}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#FCE4EC] hover:bg-[#EFA4BC]/40 text-[#8B123D] border border-[#EFA4BC] text-sm font-semibold transition-colors"
          >
            View All Reviews ({reviews.length})
            <ArrowRight className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Mobile Tap Review Detail Modal */}
      {mobilePopupReview && (
        <div
          onClick={() => setMobilePopupReview(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 md:hidden"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-sm w-full border border-[#EFA4BC] shadow-2xl p-5 space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <UserAvatar
                  src={mobilePopupReview.user?.avatar}
                  name={mobilePopupReview.name}
                  size="sm"
                  gradientClass="bg-gradient-to-br from-[#8B123D] to-[#EFA4BC] text-white"
                />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-stone-900 truncate">
                    {mobilePopupReview.name}
                    {mobilePopupReview.city ? ` • ${mobilePopupReview.city}` : ''}
                  </p>
                  <p className="text-[11px] text-stone-400">
                    {formatDateDDMMYYYY(mobilePopupReview.createdAt)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMobilePopupReview(null)}
                className="p-1 rounded-full text-stone-400 hover:text-stone-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-0.5">
                {[1, 2, 3, 4, 5].map((n) => (
                  <Star
                    key={n}
                    className={`w-4 h-4 ${
                      n <= mobilePopupReview.rating
                        ? 'text-[#D97706] fill-[#D97706]'
                        : 'text-stone-300'
                    }`}
                  />
                ))}
              </div>
              {(mobilePopupReview.isVerifiedPurchase ||
                mobilePopupReview.verifiedPurchase) && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
                  <CheckCircle2 className="w-3 h-3" />
                  Verified Buyer
                </span>
              )}
            </div>

            <p className="text-sm text-stone-700 leading-relaxed">
              &ldquo;{mobilePopupReview.comment}&rdquo;
            </p>
            <p className="text-xs text-stone-500">
              Purchased:{' '}
              <strong className="text-[#8B123D]">{mobilePopupReview.productName}</strong>
            </p>

            <div className="pt-2 border-t border-[#FCE4EC] flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  setMobilePopupReview(null);
                  setAllReviewsOpen(true);
                }}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#8B123D]"
              >
                View All Reviews
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setMobilePopupReview(null)}
                className="px-4 py-1.5 rounded-full bg-[#8B123D] text-white text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* View All Reviews Modal */}
      {allReviewsOpen && (
        <div
          onClick={() => setAllReviewsOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-3xl w-full border border-[#EFA4BC] shadow-2xl overflow-hidden max-h-[88vh] flex flex-col"
          >
            <div className="bg-[#8B123D] text-white px-6 py-4 flex items-center justify-between">
              <div>
                <h3 className="font-display text-xl font-bold">
                  All Family Reviews ({reviews.length})
                </h3>
                <p className="text-xs text-[#FCE4EC]">
                  Authentic customer experiences across Swara Ethnics
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAllReviewsOpen(false)}
                className="p-1.5 rounded-full hover:bg-white/15"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-6 py-3 bg-[#FCE4EC]/40 border-b border-[#EFA4BC]/50 flex flex-wrap items-center gap-2">
              {[
                { id: 'all', label: 'All Reviews' },
                { id: '5', label: '5 ★' },
                { id: '4', label: '4 ★' },
                { id: 'verified', label: 'Verified Buyers' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setAllReviewsFilter(f.id)}
                  className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${
                    allReviewsFilter === f.id
                      ? 'bg-[#8B123D] text-white border-[#8B123D]'
                      : 'bg-white text-stone-700 border-[#EFA4BC]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="p-6 overflow-y-auto space-y-3">
              {reviews
                .filter((r) => {
                  if (allReviewsFilter === '5') return Number(r.rating) === 5;
                  if (allReviewsFilter === '4') return Number(r.rating) === 4;
                  if (allReviewsFilter === 'verified') {
                    return Boolean(r.isVerifiedPurchase || r.verifiedPurchase);
                  }
                  return true;
                })
                .map((r) => {
                  const isVerified = Boolean(r.isVerifiedPurchase || r.verifiedPurchase);
                  return (
                    <div
                      key={r._id}
                      className="rounded-2xl border border-[#EFA4BC]/60 bg-[#FAF8F5] p-4 space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <UserAvatar
                            src={r.user?.avatar}
                            name={r.name}
                            size="xs"
                            gradientClass="bg-gradient-to-br from-[#8B123D] to-[#EFA4BC] text-white"
                          />
                          <span className="text-sm font-bold text-stone-900">
                            {r.name}
                            {r.city ? ` • ${r.city}` : ''}
                          </span>
                          <span className="text-[11px] text-stone-400">
                            {formatDateDDMMYYYY(r.createdAt)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <div className="flex items-center gap-0.5">
                            {[1, 2, 3, 4, 5].map((n) => (
                              <Star
                                key={n}
                                className={`w-3.5 h-3.5 ${
                                  n <= r.rating
                                    ? 'text-[#D97706] fill-[#D97706]'
                                    : 'text-stone-300'
                                }`}
                              />
                            ))}
                          </div>
                          {isVerified && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
                              <CheckCircle2 className="w-3 h-3" />
                              Verified Buyer
                            </span>
                          )}
                        </div>
                      </div>
                      <p className="text-xs sm:text-sm text-stone-700 leading-relaxed">
                        &ldquo;{r.comment}&rdquo;
                      </p>
                      <p className="text-[11px] text-stone-500">
                        Purchased: <strong className="text-[#8B123D]">{r.productName}</strong>
                      </p>
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}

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
