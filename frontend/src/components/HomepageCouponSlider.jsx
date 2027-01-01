import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Gift,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import api, { getErrorMessage } from '../utils/api';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { formatINR, resolveImageUrl } from '../utils/formatters';
import CouponCelebration from './CouponCelebration';
import './HomepageCouponSlider.css';

export default function HomepageCouponSlider({
  previewConfig = null,
  previewCoupons = null,
  previewDefaultOpen = false,
  previewDevice = 'desktop',
}) {
  const isPreview = Boolean(previewConfig);
  const { cartTotal } = useCart();
  const { showToast } = useToast();

  const [isOpen, setIsOpen] = useState(Boolean(previewDefaultOpen));
  const [sliderActive, setSliderActive] = useState(true);
  const [sliderConfig, setSliderConfig] = useState(previewConfig);
  const [selectedBackendCoupon, setSelectedBackendCoupon] = useState(null);
  const [activeCoupons, setActiveCoupons] = useState(previewCoupons || []);
  const [loadingCoupons, setLoadingCoupons] = useState(!isPreview);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [validating, setValidating] = useState(false);
  const [couponError, setCouponError] = useState('');
  const [couponShake, setCouponShake] = useState(false);
  const [celebrationKey, setCelebrationKey] = useState(0);
  const [copiedCode, setCopiedCode] = useState('');

  const shakeTimerRef = useRef(null);
  const copyTimerRef = useRef(null);

  useEffect(() => {
    if (isPreview) {
      setSliderConfig(previewConfig);
      setSliderActive(previewConfig?.enabled !== false);
      if (Array.isArray(previewCoupons)) {
        setActiveCoupons(previewCoupons);
      }
      return undefined;
    }

    let active = true;
    setLoadingCoupons(true);
    Promise.all([
      api.get('/orders/coupon-slider').catch(() => null),
      api.get('/orders/active-coupons').catch(() => null),
    ])
      .then(([sliderRes, couponsRes]) => {
        if (!active) return;
        if (sliderRes?.data) {
          setSliderActive(sliderRes.data.active !== false);
          setSliderConfig(sliderRes.data.config || null);
          setSelectedBackendCoupon(sliderRes.data.selectedCoupon || null);
        }
        const list = Array.isArray(couponsRes?.data?.coupons)
          ? couponsRes.data.coupons
          : [];
        setActiveCoupons(list);
      })
      .finally(() => {
        if (active) setLoadingCoupons(false);
      });

    return () => {
      active = false;
    };
  }, [isPreview, previewConfig, previewCoupons]);

  useEffect(() => {
    return () => {
      if (shakeTimerRef.current) window.clearTimeout(shakeTimerRef.current);
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const triggerInvalidShake = () => {
    if (shakeTimerRef.current) window.clearTimeout(shakeTimerRef.current);
    setCouponShake(false);
    window.requestAnimationFrame(() => {
      setCouponShake(true);
      shakeTimerRef.current = window.setTimeout(() => setCouponShake(false), 480);
    });
  };

  const handleCopyCode = async (code) => {
    const clean = String(code || '').trim().toUpperCase();
    if (!clean) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(clean);
      }
      setCopiedCode(clean);
      showToast(`Coupon ${clean} copied!`);
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(() => setCopiedCode(''), 2000);
    } catch {
      showToast(`Use code ${clean} at checkout`, 'info');
    }
  };

  const validateAndApply = async (rawCode) => {
    const trimmed = String(rawCode || '').trim().toUpperCase();
    if (!trimmed) {
      setCouponError('Please enter a coupon code');
      triggerInvalidShake();
      return;
    }

    setValidating(true);
    setCouponError('');
    try {
      const subtotalForCheck = cartTotal > 0 ? cartTotal : 2000;
      const { data } = await api.post('/orders/validate-coupon', {
        code: trimmed,
        subtotal: subtotalForCheck,
      });
      if (!data?.valid) {
        throw new Error('Invalid or inapplicable coupon code');
      }
      const nextCoupon = {
        code: data.code || trimmed,
        title: data.title || '',
        discountType: data.discountType || '',
        discountValue: Number(data.discountValue) || 0,
        discountAmount: Number(data.discountAmount) || 0,
      };
      setAppliedCoupon(nextCoupon);
      setCouponInput(nextCoupon.code);
      if (nextCoupon.discountAmount > 0) {
        setCelebrationKey((k) => k + 1);
      }
      showToast(`Coupon ${nextCoupon.code} validated!`);
    } catch (err) {
      setAppliedCoupon(null);
      setCouponError(getErrorMessage(err, 'Invalid or expired coupon code'));
      triggerInvalidShake();
    } finally {
      setValidating(false);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponInput('');
    setCouponError('');
  };

  if (!sliderActive) return null;

  const cfg = sliderConfig || {};
  const isLeft = cfg.position === 'left';
  const showOnDesktop = cfg.showOnDesktop !== false;
  const showOnMobile = cfg.showOnMobile !== false;
  if (isPreview) {
    if (previewDevice === 'desktop' && !showOnDesktop) return null;
    if (previewDevice === 'mobile' && !showOnMobile) return null;
  } else if (!showOnDesktop && !showOnMobile) {
    return null;
  }

  const visibilityClass = isPreview
    ? 'flex'
    : showOnDesktop && showOnMobile
      ? ''
      : showOnDesktop
        ? 'hidden md:flex'
        : 'flex md:hidden';

  const tabLabel = cfg.tabLabel || '2027 SPECIAL OFFERS';
  const campaignTitle = cfg.campaignTitle || '2027 Special Offers';
  const campaignSubtitle = cfg.campaignSubtitle || 'Save More, Shop More!';
  const ctaButtonText = cfg.ctaButtonText || 'Shop Now & Save';
  const ctaButtonUrl = cfg.ctaButtonUrl || '/shop';
  const bgPrimary = cfg.backgroundColor || '#4A0D20';
  const bgSecondary = cfg.backgroundSecondaryColor || '#2A0510';
  const goldBorder = cfg.goldBorderColor || '#D6A33A';
  const glassEnabled = cfg.glassmorphismEnabled !== false;
  const glassBlurPx = Number(cfg.glassBlurPx ?? 18);

  const matchedPreviewCoupon =
    isPreview && cfg.selectedCouponId
      ? activeCoupons.find((c) => String(c._id) === String(cfg.selectedCouponId))
      : null;

  const featuredOffer =
    matchedPreviewCoupon || selectedBackendCoupon || activeCoupons[0] || null;

  const previewCoupon = appliedCoupon
    ? appliedCoupon
    : featuredOffer
      ? {
          code: featuredOffer.code,
          title: featuredOffer.title,
          discountType: featuredOffer.discountType,
          discountValue: featuredOffer.discountValue,
          discountAmount:
            featuredOffer.discountType === 'fixed'
              ? Number(featuredOffer.discountValue) || 0
              : Math.round(
                  ((cartTotal > 0 ? cartTotal : Math.max(featuredOffer.minPurchaseAmount || 0, 2000)) *
                    (Number(featuredOffer.discountValue) || 0)) /
                    100
                ),
        }
      : null;

  const resolvedCelebrationConfig = {
    ...cfg,
    giftBoxImage: cfg.giftBoxImage ? resolveImageUrl(cfg.giftBoxImage) : '',
    promoImage: cfg.promoImage ? resolveImageUrl(cfg.promoImage) : '',
  };

  const panelStyle = {
    borderColor: `${goldBorder}b8`,
    backgroundColor: bgPrimary,
    backgroundImage: cfg.backgroundImage
      ? `linear-gradient(155deg, ${bgPrimary}e0, ${bgSecondary}eb), url(${resolveImageUrl(
          cfg.backgroundImage
        )})`
      : `linear-gradient(155deg, ${bgPrimary}${glassEnabled ? 'eb' : ''}, ${bgSecondary}${
          glassEnabled ? 'f2' : ''
        })`,
    backgroundSize: 'cover',
    backgroundPosition: 'center',
    backdropFilter: glassEnabled ? `blur(${glassBlurPx}px)` : 'none',
    WebkitBackdropFilter: glassEnabled ? `blur(${glassBlurPx}px)` : 'none',
  };

  const tabStyle = {
    borderColor: `${goldBorder}d9`,
    background: `linear-gradient(180deg, ${bgPrimary} 0%, ${bgSecondary} 100%)`,
  };

  return (
    <>
      {/* CLOSED STATE: Vertical Tab */}
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        aria-label={`Open ${campaignTitle}`}
        aria-expanded={isOpen}
        style={tabStyle}
        className={`offers-vertical-tab ${isLeft ? 'offers-vertical-tab--left' : ''} ${
          isPreview ? 'offers-vertical-tab--preview' : ''
        } ${visibilityClass} px-2.5 py-4 flex items-center gap-2 text-[#FFF8ED] cursor-pointer no-print ${
          isOpen ? 'offers-vertical-tab--hidden' : ''
        }`}
      >
        {isLeft ? (
          <ChevronRight className="w-3.5 h-3.5 text-[#FDE68A] offers-arrow-nudge rotate-90" />
        ) : (
          <ChevronLeft className="w-3.5 h-3.5 text-[#FDE68A] offers-arrow-nudge rotate-90" />
        )}
        <Gift className="w-4 h-4 text-[#FDE68A] offers-gift-glow rotate-90" />
        <span className="offers-tab-text text-[11px] font-bold uppercase text-[#FDE68A] whitespace-nowrap">
          {tabLabel}
        </span>
        <Sparkles className="w-3 h-3 text-pink-300 rotate-90" />
      </button>

      {/* OPEN STATE: Slide Panel */}
      <aside
        aria-label={campaignTitle}
        aria-hidden={!isOpen}
        style={panelStyle}
        className={`offers-slide-panel ${isLeft ? 'offers-slide-panel--left' : ''} ${
          isPreview ? 'offers-slide-panel--preview' : ''
        } ${
          isPreview && previewDevice === 'mobile' ? 'offers-slide-panel--preview-mobile' : ''
        } ${visibilityClass} no-print ${
          isOpen ? 'offers-slide-panel--open' : 'offers-slide-panel--closed'
        }`}
      >
        {/* Header */}
        <div
          className="px-4 py-3 sm:px-5 sm:py-4 border-b flex items-center justify-between gap-2.5 shrink-0"
          style={{ borderColor: `${goldBorder}55` }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: `${goldBorder}33`,
                border: `1px solid ${goldBorder}99`,
              }}
            >
              <Gift className="w-4 h-4 sm:w-5 sm:h-5 text-[#FDE68A] offers-gift-glow" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-lg font-bold text-[#FFF8ED] leading-tight break-words">
                {campaignTitle}
              </h2>
              <p className="text-[11px] font-medium text-amber-200/85 break-words">
                {campaignSubtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsOpen(false)}
            aria-label={`Close ${campaignTitle}`}
            className="inline-flex items-center gap-0.5 p-1.5 sm:p-2 rounded-full bg-white/10 hover:bg-white/20 text-[#FFF8ED] transition-colors shrink-0"
          >
            {isLeft ? (
              <ChevronLeft className="w-4 h-4 text-[#FDE68A]" />
            ) : (
              <ChevronRight className="w-4 h-4 text-[#FDE68A]" />
            )}
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden offers-panel-scroll p-3.5 sm:p-5 space-y-3.5 sm:space-y-4">
          {previewCoupon ? (
            <CouponCelebration
              active={isOpen}
              celebrationKey={appliedCoupon ? celebrationKey : 0}
              coupon={previewCoupon}
              config={resolvedCelebrationConfig}
            />
          ) : (
            <div className="rounded-2xl border border-[#D6A33A]/40 bg-black/20 p-4 text-center space-y-1.5">
              <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#F3D27A]">
                {cfg.promotionalText || 'SWARA ETHNICS'}
              </p>
              <p className="font-display text-base font-bold text-[#FFF8ED]">
                {loadingCoupons
                  ? 'Loading active offers...'
                  : cfg.promotionalHeading || 'A Little Gift for You!'}
              </p>
              <p className="text-xs text-amber-100/80">
                {loadingCoupons
                  ? 'Checking latest festive coupon codes...'
                  : 'Enter a coupon code below to validate your festive discount.'}
              </p>
            </div>
          )}

          {/* Coupon Input & Validation */}
          <div className="rounded-2xl border border-[#D6A33A]/35 bg-black/25 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-200 flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-[#D6A33A]" />
                {appliedCoupon ? 'Coupon Applied' : 'Apply Coupon Code'}
              </span>
              {appliedCoupon && (
                <button
                  type="button"
                  onClick={handleRemoveCoupon}
                  className="text-[11px] font-semibold text-pink-200 hover:text-white underline"
                >
                  Remove
                </button>
              )}
            </div>

            <div className={`flex items-stretch gap-1.5 sm:gap-2 ${couponShake ? 'coupon-input-shake' : ''}`}>
              <input
                type="text"
                value={couponInput}
                onChange={(e) => {
                  setCouponInput(e.target.value.toUpperCase());
                  if (couponError) setCouponError('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    if (!validating) validateAndApply(couponInput);
                  }
                }}
                placeholder="Enter code (e.g. SWARA10)"
                className="flex-1 min-w-0 px-2.5 sm:px-3 py-2 text-xs sm:text-sm uppercase rounded-xl bg-white/10 border border-[#D6A33A]/50 text-[#FFF8ED] placeholder:text-amber-100/45 focus:outline-none focus:border-[#FDE68A]"
              />
              <button
                type="button"
                onClick={() => validateAndApply(couponInput)}
                disabled={validating || !couponInput.trim()}
                className="px-3 sm:px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#D6A33A] to-[#F3D27A] hover:brightness-105 disabled:opacity-50 text-[#32121D] text-xs font-bold shrink-0 transition-all"
              >
                {validating ? 'Checking...' : 'Apply'}
              </button>
            </div>

            {couponError && (
              <div className="coupon-glass-error px-3 py-2 text-xs text-rose-800 font-semibold">
                {couponError}
              </div>
            )}

            {appliedCoupon && (
              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => handleCopyCode(appliedCoupon.code)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/20 border border-[#D6A33A]/50 text-[11px] font-semibold text-[#FDE68A]"
                >
                  {copiedCode === appliedCoupon.code ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-300" />
                      Copied!
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      Copy Coupon
                    </>
                  )}
                </button>
                <Link
                  to={ctaButtonUrl}
                  onClick={() => setIsOpen(false)}
                  className="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-gradient-to-r from-[#D6A33A] to-[#F3D27A] text-[#32121D] text-[11px] font-bold"
                >
                  Shop Now <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            )}
          </div>

          {/* Active Offers from Backend */}
          {activeCoupons.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wider text-amber-200/90">
                Available Active Coupons ({activeCoupons.length})
              </p>
              <div className="space-y-2">
                {activeCoupons.map((c) => {
                  const badge =
                    c.discountType === 'percentage'
                      ? `${c.discountValue}% OFF`
                      : `${formatINR(c.discountValue)} OFF`;
                  return (
                    <div
                      key={c._id || c.code}
                      className="rounded-xl border border-[#D6A33A]/35 bg-white/5 px-3 py-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-extrabold tracking-wide text-[#FDE68A]">
                            {c.code}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-[#D6A33A]/20 text-[10px] font-bold text-amber-200">
                            {badge}
                          </span>
                        </div>
                        <p className="text-[11px] text-amber-100/75 truncate mt-0.5">
                          {c.title || 'Festive Offer'}
                          {c.minPurchaseAmount > 0
                            ? ` · Min ${formatINR(c.minPurchaseAmount)}`
                            : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleCopyCode(c.code)}
                          title="Copy coupon code"
                          className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-[#FDE68A]"
                        >
                          {copiedCode === c.code ? (
                            <Check className="w-3.5 h-3.5 text-emerald-300" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => validateAndApply(c.code)}
                          className="px-2.5 py-1 rounded-lg bg-[#D6A33A] hover:brightness-105 text-[#32121D] text-[11px] font-bold"
                        >
                          Apply
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <Link
            to={ctaButtonUrl}
            onClick={() => setIsOpen(false)}
            className="w-full py-2.5 px-4 rounded-full bg-gradient-to-r from-[#D6A33A] via-[#F3D27A] to-[#D6A33A] hover:brightness-105 text-[#32121D] text-xs font-bold flex items-center justify-center gap-1.5 shadow-md transition-all"
          >
            {ctaButtonText} <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </aside>
    </>
  );
}
