import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Tag } from 'lucide-react';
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
}) {
  const [ads, setAds] = useState([]);
  const navigate = useNavigate();

  useEffect(() => {
    if (adOverride) {
      setAds([adOverride]);
      trackAdInteraction(adOverride._id, 'impression');
      return undefined;
    }
    let active = true;
    api
      .get('/ads/active', { params: { targetPage, position } })
      .then(({ data }) => {
        if (!active) return;
        const list = Array.isArray(data?.ads) ? data.ads : [];
        setAds(list);
        for (const ad of list) {
          trackAdInteraction(ad._id, 'impression');
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [targetPage, position, adOverride]);

  if (ads.length === 0) return null;

  const handleClick = (ad) => {
    trackAdInteraction(ad._id, 'click');
    const url = resolveAdDestination(ad);
    if (/^https?:\/\//i.test(url)) {
      window.open(url, '_blank', 'noopener,noreferrer');
    } else {
      navigate(url);
    }
  };

  const isHeroTop = targetPage === 'Homepage' && position === 'Top';
  const renderedAds = adOverride ? [adOverride] : ads;

  return (
    <section
      className={
        isHeroTop
          ? 'w-full max-w-[1920px] mx-auto px-3 sm:px-6 lg:px-8 py-4 space-y-4'
          : 'max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 space-y-4'
      }
    >
      {renderedAds.map((ad) => {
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
              <div className="relative w-full overflow-hidden">
                <picture className="block w-full">
                  {ad.desktopImage && (
                    <source
                      media="(min-width: 1024px)"
                      srcSet={resolveImageUrl(ad.desktopImage)}
                    />
                  )}
                  <img
                    src={resolveImageUrl(ad.mobileImage || ad.desktopImage)}
                    alt={ad.title}
                    loading="lazy"
                    className="w-full h-auto block group-hover:scale-[1.01] transition-transform duration-500"
                  />
                </picture>
              </div>
            )}

            {!isImageOnly && (
              <div
                className={
                  hasImage
                    ? 'w-full bg-[#FFFDF9]/95 border-t border-[#FCE4EC] px-4 py-4 sm:px-7 sm:py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-5'
                    : 'p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4'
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
      })}
    </section>
  );
}
