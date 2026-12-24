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

export default function AdSlot({ targetPage = 'Homepage', position = 'Top' }) {
  const [ads, setAds] = useState([]);
  const navigate = useNavigate();

  useEffect(() => {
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
  }, [targetPage, position]);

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

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 space-y-4">
      {ads.map((ad) => (
        <div
          key={ad._id}
          onClick={() => handleClick(ad)}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === 'Enter' && handleClick(ad)}
          className="group relative rounded-3xl overflow-hidden border border-[#EFA4BC] bg-gradient-to-r from-[#8B1E3F] via-[#7A1836] to-[#5E1128] text-white shadow-md hover:shadow-xl transition-all cursor-pointer"
        >
          {(ad.desktopImage || ad.mobileImage) && (
            <div className="relative h-44 sm:h-52 w-full overflow-hidden">
              {ad.desktopImage && (
                <img
                  src={resolveImageUrl(ad.desktopImage)}
                  alt={ad.title}
                  loading="lazy"
                  className={`${
                    ad.mobileImage ? 'hidden sm:block' : 'block'
                  } w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-500`}
                />
              )}
              {ad.mobileImage && (
                <img
                  src={resolveImageUrl(ad.mobileImage)}
                  alt={ad.title}
                  loading="lazy"
                  className="sm:hidden w-full h-full object-cover"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-r from-[#5E1128]/90 via-[#8B1E3F]/65 to-transparent" />
            </div>
          )}

          <div
            className={`${
              ad.desktopImage || ad.mobileImage ? 'absolute inset-0' : ''
            } p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4`}
          >
            <div className="space-y-1.5 max-w-xl">
              {ad.couponId?.code && (
                <span className="inline-flex items-center gap-1 px-3 py-0.5 rounded-full bg-[#FCE4EC] text-[#8B1E3F] text-[11px] font-bold uppercase tracking-wider">
                  <Tag className="w-3 h-3" />
                  Use Code: {ad.couponId.code}
                </span>
              )}
              <h3 className="font-display text-xl sm:text-2xl font-bold text-amber-50">
                {ad.title}
              </h3>
              {ad.description && (
                <p className="text-xs sm:text-sm text-amber-100/90 line-clamp-2">
                  {ad.description}
                </p>
              )}
            </div>

            <span className="inline-flex items-center gap-1.5 self-start sm:self-center px-5 py-2.5 rounded-full bg-[#D97706] group-hover:bg-amber-500 text-white text-xs sm:text-sm font-semibold shadow-sm shrink-0 transition-colors">
              {ad.ctaText || 'Shop Now'}
              <ArrowRight className="w-4 h-4" />
            </span>
          </div>
        </div>
      ))}
    </section>
  );
}
