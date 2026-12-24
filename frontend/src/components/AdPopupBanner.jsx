import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { X, Tag, ArrowRight } from 'lucide-react';
import api from '../utils/api';
import { useTerms } from '../context/TermsContext';
import { resolveImageUrl } from '../utils/formatters';
import { resolveAdDestination, trackAdInteraction } from './AdSlot';

const POPUP_SEEN_PREFIX = 'swara_ad_popup_seen_';

const shouldShowPopup = (ad) => {
  if (!ad?._id) return false;
  const freq = ad.popupFrequency || 'once_per_session';
  if (freq === 'always') return true;
  const key = `${POPUP_SEEN_PREFIX}${ad._id}`;
  try {
    if (freq === 'once_per_session') {
      return sessionStorage.getItem(key) !== 'true';
    }
    if (freq === 'once_per_day') {
      const today = new Date().toISOString().slice(0, 10);
      return localStorage.getItem(key) !== today;
    }
  } catch {
    return false;
  }
  return true;
};

const markPopupSeen = (ad) => {
  if (!ad?._id) return;
  const freq = ad.popupFrequency || 'once_per_session';
  const key = `${POPUP_SEEN_PREFIX}${ad._id}`;
  try {
    if (freq === 'once_per_session') {
      sessionStorage.setItem(key, 'true');
    } else if (freq === 'once_per_day') {
      localStorage.setItem(key, new Date().toISOString().slice(0, 10));
    }
  } catch {
    // ignore storage errors
  }
};

export default function AdPopupBanner() {
  const { termsModalOpen } = useTerms();
  const location = useLocation();
  const navigate = useNavigate();
  const [popupAd, setPopupAd] = useState(null);

  const isExcluded =
    location.pathname.startsWith('/admin') ||
    location.pathname === '/checkout' ||
    location.pathname === '/login' ||
    location.pathname === '/register' ||
    location.pathname === '/terms-and-conditions';

  useEffect(() => {
    if (isExcluded || termsModalOpen) return undefined;

    let targetPage = '';
    if (location.pathname === '/') targetPage = 'Homepage';
    else if (location.pathname.startsWith('/shop')) targetPage = 'Shop All';
    else if (location.pathname.startsWith('/product/')) targetPage = 'Product Page';

    const timer = setTimeout(() => {
      api
        .get('/ads/active', {
          params: {
            position: 'Popup',
            ...(targetPage ? { targetPage } : {}),
          },
        })
        .then(({ data }) => {
          const list = Array.isArray(data?.ads) ? data.ads : [];
          const eligible = list.find((ad) => shouldShowPopup(ad));
          if (eligible) {
            markPopupSeen(eligible);
            setPopupAd(eligible);
            trackAdInteraction(eligible._id, 'impression');
          } else if (list.length > 0) {
            console.info('[AdPopupBanner] Active popup skipped by frequency control');
          }
        })
        .catch((err) => {
          console.error('[AdPopupBanner] Failed to fetch active popup:', err?.message);
        });
    }, 2500);

    return () => clearTimeout(timer);
  }, [isExcluded, termsModalOpen, location.pathname]);

  if (!popupAd || termsModalOpen || isExcluded) return null;

  const handleCta = () => {
    trackAdInteraction(popupAd._id, 'click');
    const url = resolveAdDestination(popupAd);
    setPopupAd(null);
    if (/^https?:\/\//i.test(url)) {
      window.open(url, '_blank', 'noopener,noreferrer');
    } else {
      navigate(url);
    }
  };

  return (
    <div
      onClick={() => setPopupAd(null)}
      className="fixed inset-0 z-[45] flex items-center justify-center bg-black/55 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative bg-white rounded-3xl max-w-md sm:max-w-lg w-full max-h-[90dvh] border border-[#EFA4BC] shadow-2xl overflow-y-auto flex flex-col"
      >
        <button
          type="button"
          onClick={() => setPopupAd(null)}
          aria-label="Close promotional popup"
          className="absolute top-3 right-3 z-10 p-1.5 rounded-full bg-white/90 text-stone-700 hover:text-[#8B1E3F] shadow"
        >
          <X className="w-4 h-4" />
        </button>

        {(popupAd.desktopImage || popupAd.mobileImage) && (
          <div className="w-full bg-[#FAF8F5] border-b border-[#FCE4EC] flex items-center justify-center p-2.5 sm:p-3 shrink-0">
            <img
              src={resolveImageUrl(popupAd.desktopImage || popupAd.mobileImage)}
              alt={popupAd.title}
              className={`${
                popupAd.mobileImage && popupAd.desktopImage ? 'hidden sm:block' : 'block'
              } max-w-full max-h-[48vh] w-auto h-auto object-contain object-center mx-auto rounded-xl`}
            />
            {popupAd.mobileImage && popupAd.desktopImage && (
              <img
                src={resolveImageUrl(popupAd.mobileImage)}
                alt={popupAd.title}
                className="sm:hidden max-w-full max-h-[42vh] w-auto h-auto object-contain object-center mx-auto rounded-xl"
              />
            )}
          </div>
        )}

        <div className="p-6 text-center space-y-3">
          {popupAd.couponId?.code && (
            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#FCE4EC] text-[#8B1E3F] text-xs font-bold uppercase tracking-wider">
              <Tag className="w-3.5 h-3.5" />
              Use Code: {popupAd.couponId.code}
            </span>
          )}
          <h3 className="font-display text-2xl font-bold text-[#8B1E3F]">
            {popupAd.title}
          </h3>
          {popupAd.description && (
            <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
              {popupAd.description}
            </p>
          )}
          <button
            type="button"
            onClick={handleCta}
            className="w-full py-3 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 shadow-sm transition-colors"
          >
            {popupAd.ctaText || 'Shop Now'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
