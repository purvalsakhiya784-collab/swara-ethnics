import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Star,
  CheckCircle2,
  PenLine,
  X,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  Quote,
} from 'lucide-react';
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

const REVIEW_DURATION_MS = 6000;

const getCircularOffset = (index, activeIndex, total) => {
  if (total <= 1) return 0;
  let diff = index - activeIndex;
  const half = total / 2;
  if (diff > half) diff -= total;
  if (diff < -half) diff += total;
  return diff;
};

export default function CustomerReviewsSection({ products = [] }) {
  const { user, isAuthenticated } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isHovered, setIsHovered] = useState(false);
  const [isFocused, setIsFocused] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(() =>
    typeof window !== 'undefined' &&
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  );
  const [viewportWidth, setViewportWidth] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1280
  );

  const [detailReview, setDetailReview] = useState(null);
  const [allReviewsOpen, setAllReviewsOpen] = useState(false);
  const [allReviewsFilter, setAllReviewsFilter] = useState('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    name: '',
    city: '',
    rating: 5,
    productName: '',
    comment: '',
  });

  const touchStartX = useRef(null);
  const touchStartY = useRef(null);
  const headingIndicatorRef = useRef(null);
  const cardProgressRef = useRef(null);
  const elapsedRef = useRef(0);
  const lastFrameRef = useRef(null);
  const rafRef = useRef(null);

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
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return undefined;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e) => setPrefersReducedMotion(e.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  useEffect(() => {
    if (activeIndex >= reviews.length && reviews.length > 0) {
      setActiveIndex(0);
    }
  }, [activeIndex, reviews.length]);

  const resetProgressVisual = useCallback(() => {
    elapsedRef.current = 0;
    lastFrameRef.current = null;
    if (headingIndicatorRef.current) {
      headingIndicatorRef.current.style.left = '0%';
    }
    if (cardProgressRef.current) {
      cardProgressRef.current.style.width = '0%';
    }
  }, []);

  const goToIndex = useCallback(
    (nextIndex) => {
      if (reviews.length <= 1) return;
      const normalized = ((nextIndex % reviews.length) + reviews.length) % reviews.length;
      resetProgressVisual();
      setActiveIndex(normalized);
    },
    [reviews.length, resetProgressVisual]
  );

  const goNext = useCallback(() => {
    goToIndex(activeIndex + 1);
  }, [activeIndex, goToIndex]);

  const goPrev = useCallback(() => {
    goToIndex(activeIndex - 1);
  }, [activeIndex, goToIndex]);

  const isPaused =
    isHovered ||
    isFocused ||
    prefersReducedMotion ||
    Boolean(detailReview) ||
    allReviewsOpen ||
    modalOpen ||
    reviews.length <= 1;

  useEffect(() => {
    if (isPaused) {
      lastFrameRef.current = null;
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      return undefined;
    }

    const tick = (now) => {
      if (lastFrameRef.current === null) {
        lastFrameRef.current = now;
      }
      const delta = now - lastFrameRef.current;
      lastFrameRef.current = now;
      elapsedRef.current += delta;

      const pct = Math.min(100, (elapsedRef.current / REVIEW_DURATION_MS) * 100);
      if (headingIndicatorRef.current) {
        headingIndicatorRef.current.style.left = `${pct * 0.72}%`;
      }
      if (cardProgressRef.current) {
        cardProgressRef.current.style.width = `${pct}%`;
      }

      if (elapsedRef.current >= REVIEW_DURATION_MS) {
        elapsedRef.current = 0;
        lastFrameRef.current = now;
        if (headingIndicatorRef.current) {
          headingIndicatorRef.current.style.left = '0%';
        }
        if (cardProgressRef.current) {
          cardProgressRef.current.style.width = '0%';
        }
        setActiveIndex((prev) => (reviews.length > 0 ? (prev + 1) % reviews.length : 0));
        return;
      }

      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);

    return () => {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [isPaused, activeIndex, reviews.length]);

  const handleTouchStart = (e) => {
    touchStartX.current = e.touches?.[0]?.clientX ?? null;
    touchStartY.current = e.touches?.[0]?.clientY ?? null;
  };

  const handleTouchEnd = (e) => {
    if (touchStartX.current === null || reviews.length <= 1) return;
    const endX = e.changedTouches?.[0]?.clientX ?? touchStartX.current;
    const endY = e.changedTouches?.[0]?.clientY ?? touchStartY.current;
    const diffX = touchStartX.current - endX;
    const diffY = Math.abs((touchStartY.current ?? endY) - endY);

    if (Math.abs(diffX) > 40 && Math.abs(diffX) > diffY) {
      if (diffX > 0) goNext();
      else goPrev();
    }
    touchStartX.current = null;
    touchStartY.current = null;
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
        resetProgressVisual();
        setActiveIndex(0);
      }
      setModalOpen(false);
      showToast(data?.message || 'Thank you! Your review has been submitted for approval.');
    } catch (err) {
      showToast(getErrorMessage(err, 'Could not submit review'), 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const averageRating = useMemo(() => {
    if (reviews.length === 0) return null;
    const sum = reviews.reduce((acc, r) => acc + (Number(r.rating) || 5), 0);
    return (sum / reviews.length).toFixed(1);
  }, [reviews]);

  const isMobile = viewportWidth < 768;
  const isTablet = viewportWidth >= 768 && viewportWidth < 1024;
  const maxVisibleOffset = isMobile ? 0 : isTablet || reviews.length < 5 ? 1 : 2;

  const getCardStyle = (offset) => {
    if (isMobile) {
      return {
        transform: `translateX(${offset * 105}%) scale(${offset === 0 ? 1 : 0.94})`,
        opacity: offset === 0 ? 1 : 0,
        zIndex: offset === 0 ? 30 : 0,
        pointerEvents: offset === 0 ? 'auto' : 'none',
      };
    }

    const abs = Math.abs(offset);
    if (abs > maxVisibleOffset) {
      return {
        transform: `translateX(${offset > 0 ? 130 : -130}%) scale(0.74)`,
        opacity: 0,
        zIndex: 0,
        pointerEvents: 'none',
      };
    }

    if (offset === 0) {
      return {
        transform: 'translateX(0%) scale(1)',
        opacity: 1,
        zIndex: 30,
        pointerEvents: 'auto',
      };
    }

    if (abs === 1) {
      const shift = isTablet ? 44 : 52;
      return {
        transform: `translateX(${offset * shift}%) scale(0.88)`,
        opacity: 0.72,
        zIndex: 20,
        pointerEvents: 'auto',
      };
    }

    return {
      transform: `translateX(${offset * 46}%) scale(0.76)`,
      opacity: 0.38,
      zIndex: 10,
      pointerEvents: 'auto',
    };
  };

  return (
    <section
      aria-label="Customer Testimonials"
      className="relative overflow-hidden bg-gradient-to-b from-[#FAF8F5] via-[#FFF9F5] to-[#FAF8F5] py-14 sm:py-16 border-y border-amber-200/50"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="text-center max-w-2xl mx-auto">
          <p className="text-[11px] sm:text-xs font-bold uppercase tracking-[0.2em] text-[#D97706]">
            AUTHENTIC PARENT STORIES
          </p>
          <h2 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold text-[#8B1E3F] mt-2">
            What Parents Say About Us
          </h2>
          {/* Heading Progress Indicator */}
          <div
            role="progressbar"
            aria-label="Testimonial rotation progress"
            aria-valuemin={0}
            aria-valuemax={100}
            className="relative mx-auto mt-3.5 h-1.5 w-32 sm:w-44 rounded-full bg-stone-200/90 overflow-hidden"
          >
            <div
              ref={headingIndicatorRef}
              style={{ left: '0%' }}
              className="absolute top-0 bottom-0 w-[28%] rounded-full bg-gradient-to-r from-[#D97706] to-[#EA580C] transition-none"
            />
          </div>
          <p className="text-sm sm:text-base text-stone-600 mt-3">
            Little smiles, beautiful memories and happy customers.
          </p>

          {reviews.length > 0 && (
            <div className="mt-5 inline-flex flex-wrap items-center justify-center gap-2.5 px-4 py-2 rounded-full bg-white/90 border border-amber-200/80 shadow-xs text-xs">
              <span className="font-display font-bold text-[#8B1E3F] text-sm">
                {averageRating} / 5
              </span>
              <span className="flex items-center gap-0.5" aria-hidden="true">
                {[1, 2, 3, 4, 5].map((n) => (
                  <Star key={n} className="w-3.5 h-3.5 text-[#D97706] fill-[#D97706]" />
                ))}
              </span>
              <span className="text-stone-300">•</span>
              <span className="inline-flex items-center gap-1 font-semibold text-teal-700">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {reviews.length} {reviews.length === 1 ? 'Review' : 'Reviews'}
              </span>
            </div>
          )}
        </div>

        {/* Carousel Area */}
        {loading ? (
          <div className="mt-10 max-w-xl mx-auto">
            <div className="h-1.5 w-48 mx-auto rounded-full bg-stone-200 mb-6 animate-pulse" />
            <div className="bg-white rounded-3xl h-72 animate-pulse border border-amber-200/60 shadow-sm" />
          </div>
        ) : reviews.length > 0 ? (
          <div
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => setIsHovered(false)}
            onFocusCapture={() => setIsFocused(true)}
            onBlurCapture={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) {
                setIsFocused(false);
              }
            }}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            className="mt-8 sm:mt-10"
          >
            {/* Layered Testimonial Stack */}
            <div className="relative max-w-5xl mx-auto flex items-center justify-center">
              {reviews.length > 1 && (
                <button
                  type="button"
                  onClick={goPrev}
                  aria-label="Previous review"
                  className="hidden md:flex absolute left-0 lg:-left-4 top-1/2 -translate-y-1/2 z-40 w-11 h-11 rounded-full bg-white hover:bg-[#8B1E3F] text-[#8B1E3F] hover:text-white border border-amber-300/90 shadow-lg items-center justify-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B1E3F]"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
              )}

              <div className="relative w-full max-w-[340px] sm:max-w-[460px] md:max-w-[520px] min-h-[310px] sm:min-h-[320px] flex items-center justify-center">
                {reviews.map((review, idx) => {
                  const offset = getCircularOffset(idx, activeIndex, reviews.length);
                  const isActive = offset === 0;
                  const isVerified = Boolean(
                    review.isVerifiedPurchase || review.verifiedPurchase
                  );
                  const cardStyle = getCardStyle(offset);

                  return (
                    <article
                      key={review._id || idx}
                      aria-hidden={!isActive}
                      onClick={() => {
                        if (isActive) {
                          setDetailReview(review);
                        } else {
                          goToIndex(idx);
                        }
                      }}
                      style={cardStyle}
                      className={`absolute inset-x-0 mx-auto w-full overflow-hidden rounded-3xl bg-white p-6 sm:p-8 cursor-pointer select-none transition-all duration-500 ease-out motion-reduce:transition-none ${
                        isActive
                          ? 'border-2 border-[#D97706]/55 shadow-[0_22px_55px_-15px_rgba(139,30,63,0.22)]'
                          : 'border border-amber-200/70 shadow-md hover:opacity-90'
                      }`}
                    >
                      {/* Top-border animated progress line on the active center review card */}
                      {isActive && reviews.length > 1 && (
                        <div
                          aria-hidden="true"
                          className="absolute top-0 left-0 right-0 h-1 bg-stone-100"
                        >
                          <div
                            ref={cardProgressRef}
                            style={{ width: '0%' }}
                            className="h-full bg-gradient-to-r from-[#D97706] via-[#EA580C] to-[#8B1E3F] transition-none"
                          />
                        </div>
                      )}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-1" aria-label={`${review.rating} out of 5 stars`}>
                          {[1, 2, 3, 4, 5].map((n) => (
                            <Star
                              key={n}
                              className={`w-4 h-4 ${
                                n <= Number(review.rating)
                                  ? 'text-[#D97706] fill-[#D97706]'
                                  : 'text-stone-200'
                              }`}
                            />
                          ))}
                        </div>

                        <div className="flex items-center gap-2">
                          {isVerified && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-semibold">
                              <CheckCircle2 className="w-3 h-3" />
                              Verified
                            </span>
                          )}
                          <span
                            aria-hidden="true"
                            className="w-8 h-8 rounded-full bg-[#FCE4EC]/70 text-[#8B1E3F] flex items-center justify-center shrink-0"
                          >
                            <Quote className="w-4 h-4" />
                          </span>
                        </div>
                      </div>

                      <p className="mt-4 text-sm sm:text-[15px] text-stone-700 leading-relaxed line-clamp-4 min-h-[5.5rem]">
                        &ldquo;{review.comment}&rdquo;
                      </p>

                      <div className="mt-5 pt-4 border-t border-amber-100 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <UserAvatar
                            src={review.user?.avatar}
                            name={review.name}
                            size="sm"
                            gradientClass="bg-gradient-to-br from-[#8B1E3F] to-[#D97706] text-white"
                          />
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-stone-900 truncate">
                              {review.name}
                            </p>
                            {review.city ? (
                              <p className="text-xs text-stone-500 truncate">{review.city}</p>
                            ) : (
                              <p className="text-[11px] text-stone-400">
                                {formatDateDDMMYYYY(review.createdAt)}
                              </p>
                            )}
                          </div>
                        </div>

                        {review.productName && (
                          <span className="text-[11px] font-semibold text-[#8B1E3F] bg-[#FCE4EC]/50 px-2.5 py-1 rounded-full truncate max-w-[145px] shrink-0">
                            {review.productName}
                          </span>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>

              {reviews.length > 1 && (
                <button
                  type="button"
                  onClick={goNext}
                  aria-label="Next review"
                  className="hidden md:flex absolute right-0 lg:-right-4 top-1/2 -translate-y-1/2 z-40 w-11 h-11 rounded-full bg-white hover:bg-[#8B1E3F] text-[#8B1E3F] hover:text-white border border-amber-300/90 shadow-lg items-center justify-center transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B1E3F]"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              )}
            </div>

            {/* Mobile Previous / Next controls */}
            {reviews.length > 1 && (
              <div className="flex md:hidden items-center justify-center gap-4 mt-5">
                <button
                  type="button"
                  onClick={goPrev}
                  aria-label="Previous review"
                  className="w-9 h-9 rounded-full bg-white border border-amber-300 text-[#8B1E3F] shadow-sm flex items-center justify-center active:scale-95"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-xs font-medium text-stone-500">
                  Swipe or tap arrows
                </span>
                <button
                  type="button"
                  onClick={goNext}
                  aria-label="Next review"
                  className="w-9 h-9 rounded-full bg-white border border-amber-300 text-[#8B1E3F] shadow-sm flex items-center justify-center active:scale-95"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="mt-8 max-w-lg mx-auto rounded-3xl bg-white border border-amber-200/80 p-8 text-center shadow-sm">
            <p className="text-sm text-stone-600">
              No customer reviews yet. Be the first parent to share your Swara Ethnics story!
            </p>
          </div>
        )}

        {/* Action Buttons */}
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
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
      </div>

      {/* Full Review Detail Modal */}
      {detailReview && (
        <div
          onClick={() => setDetailReview(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-md w-full border border-[#EFA4BC] shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <UserAvatar
                  src={detailReview.user?.avatar}
                  name={detailReview.name}
                  size="sm"
                  gradientClass="bg-gradient-to-br from-[#8B1E3F] to-[#D97706] text-white"
                />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-stone-900 truncate">
                    {detailReview.name}
                    {detailReview.city ? ` • ${detailReview.city}` : ''}
                  </p>
                  <p className="text-[11px] text-stone-400">
                    {formatDateDDMMYYYY(detailReview.createdAt)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailReview(null)}
                aria-label="Close review details"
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
                      n <= Number(detailReview.rating)
                        ? 'text-[#D97706] fill-[#D97706]'
                        : 'text-stone-300'
                    }`}
                  />
                ))}
              </div>
              {(detailReview.isVerifiedPurchase || detailReview.verifiedPurchase) && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
                  <CheckCircle2 className="w-3 h-3" />
                  Verified Buyer
                </span>
              )}
            </div>

            <p className="text-sm text-stone-700 leading-relaxed">
              &ldquo;{detailReview.comment}&rdquo;
            </p>
            {detailReview.productName && (
              <p className="text-xs text-stone-500">
                Purchased:{' '}
                <strong className="text-[#8B123D]">{detailReview.productName}</strong>
              </p>
            )}

            <div className="pt-2 border-t border-[#FCE4EC] flex items-center justify-between">
              <button
                type="button"
                onClick={() => {
                  setDetailReview(null);
                  setAllReviewsOpen(true);
                }}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#8B123D]"
              >
                View All Reviews
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setDetailReview(null)}
                className="px-4 py-1.5 rounded-full bg-[#8B1E3F] text-white text-xs font-semibold"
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
            <div className="bg-[#8B1E3F] text-white px-6 py-4 flex items-center justify-between">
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
                aria-label="Close all reviews"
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
                      ? 'bg-[#8B1E3F] text-white border-[#8B1E3F]'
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
                            gradientClass="bg-gradient-to-br from-[#8B1E3F] to-[#D97706] text-white"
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
                      {r.productName && (
                        <p className="text-[11px] text-stone-500">
                          Purchased: <strong className="text-[#8B123D]">{r.productName}</strong>
                        </p>
                      )}
                    </div>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {/* Write a Review Modal */}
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
                aria-label="Close review form"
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
