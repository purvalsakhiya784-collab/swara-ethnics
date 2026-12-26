import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight, Tag } from 'lucide-react';
import api from '../utils/api';
import { resolveImageUrl } from '../utils/formatters';

const getVisitorSession = () => {
  try {
    let vid = localStorage.getItem('swara_visitor_id');
    if (!vid) {
      vid = `vis-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      localStorage.setItem('swara_visitor_id', vid);
    }
    let sid = sessionStorage.getItem('swara_session_id');
    if (!sid) {
      sid = `ses-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      sessionStorage.setItem('swara_session_id', sid);
    }
    return { visitorId: vid, sessionId: sid };
  } catch {
    return { visitorId: 'vis-anon', sessionId: 'ses-anon' };
  }
};

export const trackAdInteraction = (adId, eventType) => {
  if (!adId) return;
  const { visitorId, sessionId } = getVisitorSession();
  api.post(`/ads/${adId}/track`, { eventType, visitorId, sessionId }).catch(() => {});
};

export const resolveAdDestination = (ad) => {
  if (ad?.destinationUrl) return ad.destinationUrl;
  if (ad?.productId?._id) return `/product/${ad.productId._id}`;
  if (ad?.categoryId?.name) {
    return `/shop?category=${encodeURIComponent(ad.categoryId.name)}`;
  }
  if (ad?.couponId?.code) {
    return `/shop?coupon=${encodeURIComponent(ad.couponId.code)}`;
  }
  return '/shop';
};

export default function AdSlot({
  targetPage = 'Homepage',
  position = 'Top',
  adOverride = null,
  adsOverride = null,
}) {
  const [ads, setAds] = useState([]);
  const [activeSlide, setActiveSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const touchStartX = useRef(null);
  const navigate = useNavigate();

  const overrideList = Array.isArray(adsOverride)
    ? adsOverride
    : adOverride
    ? [adOverride]
    : null;
  const overrideKey = overrideList
    ? overrideList.map((a) => a?._id || '').join('|')
    : '';

  useEffect(() => {
    if (overrideList) {
      setAds(overrideList);
      setActiveSlide(0);
      for (const ad of overrideList) {
        trackAdInteraction(ad._id, 'impression');
      }
      return undefined;
    }
    let active = true;
    api
      .get('/ads/active', { params: { targetPage, position } })
      .then(({ data }) => {
        if (!active) return;
        const list = Array.isArray(data?.ads) ? data.ads : [];
        setAds(list);
        setActiveSlide(0);
        for (const ad of list) {
          trackAdInteraction(ad._id, 'impression');
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetPage, position, overrideKey]);

  const isHeroTop = targetPage === 'Homepage' && position === 'Top';
  const renderedAds = overrideList || ads;
  const slideCount = renderedAds.length;
  const safeIdx = slideCount > 0 ? activeSlide % slideCount : 0;

  useEffect(() => {
    if (!isHeroTop || isPaused || slideCount <= 1) return undefined;
    const timer = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % slideCount);
    }, 4500);
    return () => clearInterval(timer);
  }, [isHeroTop, isPaused, slideCount]);

  if (slideCount === 0) return null;

  const handleClick = (ad) => {
    trackAdInteraction(ad._id, 'click');
    const url = resolveAdDestination(ad);
    if (/^https?:\/\//i.test(url)) {
      window.open(url, '_blank', 'noopener,noreferrer');
    } else {
      navigate(url);
    }
  };

  const renderAdCard = (ad) => {
    const hasImage = Boolean(ad.desktopImage || ad.mobileImage);
    const isImageOnly = hasImage && ad.displayMode === 'image-only';

    return (
      <div
        key={ad._id}
        onClick={() => handleClick(ad)}
        role="button"
        tabIndex={0}
        aria-label={ad.title || 'Promotional Banner'}
        onKeyDown={(e) => e.key === 'Enter' && handleClick(ad)}
        className={`group relative rounded-2xl sm:rounded-3xl overflow-hidden border shadow-md hover:shadow-xl transition-all cursor-pointer ${
          hasImage
            ? 'border-[#EFA4BC] bg-[#FAF8F5]'
            : 'border-[#EFA4BC] bg-gradient-to-r from-[#8B1E3F] via-[#7A1836] to-[#5E1128] text-white'
        }`}
      >
        {hasImage && (
          <div
            className={`relative w-full overflow-hidden ${
              isHeroTop ? 'aspect-[16/9] bg-[#FAF8F5]' : ''
            }`}
          >
            <picture className="block w-full h-full">
              {ad.desktopImage && (
                <source
                  media="(min-width: 1024px)"
                  srcSet={resolveImageUrl(ad.desktopImage, { width: 1400 })}
                />
              )}
              <img
                src={resolveImageUrl(ad.mobileImage || ad.desktopImage, { width: 760 })}
                alt={ad.title}
                width={1920}
                height={1080}
                loading={isHeroTop && safeIdx === 0 ? 'eager' : 'lazy'}
                decoding={isHeroTop && safeIdx === 0 ? 'sync' : 'async'}
                fetchpriority={isHeroTop && safeIdx === 0 ? 'high' : 'auto'}
                className="w-full h-full object-contain object-center block group-hover:scale-[1.01] transition-transform duration-500"
              />
            </picture>
          </div>
        )}

        {!isImageOnly && (
          <div
            className={
              hasImage
                ? `w-full bg-[#FFFDF9]/95 border-t border-[#FCE4EC] px-4 pt-4 sm:px-7 sm:pt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-5 ${
                    isHeroTop && slideCount > 1 ? 'pb-12 sm:pb-14' : 'pb-4 sm:pb-5'
                  }`
                : `p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                    isHeroTop && slideCount > 1 ? 'pb-12 sm:pb-14' : ''
                  }`
            }
          >
            <div className="space-y-1.5 max-w-2xl">
              {ad.couponId?.code && (
                <span className="inline-flex items-center gap-1 px-3 py-0.5 rounded-full bg-[#FCE4EC] border border-[#EFA4BC]/70 text-[#8B1E3F] text-[11px] font-bold uppercase tracking-wider">
                  <Tag className="w-3 h-3" />
                  Use Code: {ad.couponId.code}
                </span>
              )}
              <h3
                className={`font-display text-lg sm:text-2xl font-bold ${
                  hasImage ? 'text-[#8B1E3F]' : 'text-amber-50'
                }`}
              >
                {ad.title}
              </h3>
              {ad.description && (
                <p
                  className={`text-xs sm:text-sm line-clamp-2 ${
                    hasImage ? 'text-stone-800' : 'text-amber-100/90'
                  }`}
                >
                  {ad.description}
                </p>
              )}
            </div>

            {(ad.ctaText || !hasImage) && (
              <span
                className={`inline-flex items-center gap-1.5 self-start sm:self-center px-5 py-2.5 rounded-full text-white text-xs sm:text-sm font-semibold shadow-sm shrink-0 transition-colors ${
                  hasImage
                    ? 'bg-[#8B1E3F] group-hover:bg-[#6E1631]'
                    : 'bg-[#D97706] group-hover:bg-amber-500'
                }`}
              >
                {ad.ctaText || 'Shop Now'}
                <ArrowRight className="w-4 h-4" />
              </span>
            )}
          </div>
        )}
      </div>
    );
  };

  const handleTouchStart = (e) => {
    touchStartX.current = e.touches?.[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e) => {
    if (touchStartX.current === null || slideCount <= 1) return;
    const endX = e.changedTouches?.[0]?.clientX ?? touchStartX.current;
    const diff = touchStartX.current - endX;
    if (diff > 40) setActiveSlide((prev) => (prev + 1) % slideCount);
    else if (diff < -40) setActiveSlide((prev) => (prev - 1 + slideCount) % slideCount);
    touchStartX.current = null;
  };

  if (isHeroTop) {
    return (
      <section
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="w-full max-w-[1920px] mx-auto px-3 sm:px-6 lg:px-8 pb-4"
      >
        <div className="relative">
          {renderAdCard(renderedAds[safeIdx])}

          {slideCount > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveSlide((prev) => (prev - 1 + slideCount) % slideCount);
                }}
                aria-label="Previous hero advertisement"
                className="flex items-center justify-center absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-[#8B1E3F]/80 hover:bg-[#D97706] border border-amber-200/60 text-white backdrop-blur-sm transition-all shadow-md z-20"
              >
                <ChevronLeft className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setActiveSlide((prev) => (prev + 1) % slideCount);
                }}
                aria-label="Next hero advertisement"
                className="flex items-center justify-center absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-[#8B1E3F]/80 hover:bg-[#D97706] border border-amber-200/60 text-white backdrop-blur-sm transition-all shadow-md z-20"
              >
                <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5" />
              </button>

              <div className="absolute bottom-3.5 sm:bottom-5 left-1/2 -translate-x-1/2 flex items-center justify-center gap-2 z-30 px-3 py-1.5 rounded-full bg-[#4A0E20]/75 backdrop-blur-sm border border-amber-200/40 shadow-lg">
                {renderedAds.map((ad, idx) => (
                  <button
                    key={ad._id || idx}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setActiveSlide(idx);
                    }}
                    aria-label={`Go to advertisement ${idx + 1}`}
                    className={`h-2.5 rounded-full transition-all ${
                      safeIdx === idx
                        ? 'w-7 bg-[#FCD34D] ring-2 ring-white/60'
                        : 'w-2.5 bg-white/60 hover:bg-white'
                    }`}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      </section>
    );
  }

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 space-y-4">
      {renderedAds.map(renderAdCard)}
    </section>
  );
}
