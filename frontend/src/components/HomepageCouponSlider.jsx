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
import { formatINR } from '../utils/formatters';
import CouponCelebration from './CouponCelebration';
import './HomepageCouponSlider.css';

export default function HomepageCouponSlider() {
  const { cartTotal } = useCart();
  const { showToast } = useToast();

  const [isOpen, setIsOpen] = useState(false);
  const [activeCoupons, setActiveCoupons] = useState([]);
  const [loadingCoupons, setLoadingCoupons] = useState(false);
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
    let active = true;
    setLoadingCoupons(true);
    api
      .get('/orders/active-coupons')
      .then(({ data }) => {
        if (!active) return;
        const list = Array.isArray(data?.coupons) ? data.coupons : [];
        setActiveCoupons(list);
      })
      .catch(() => {
        if (active) setActiveCoupons([]);
      })
      .finally(() => {
        if (active) setLoadingCoupons(false);
      });

    return () => {
      active = false;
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

  const featuredOffer = activeCoupons[0] || null;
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

  return (
    <>
      {/* CLOSED STATE: Right-Side Vertical Tab */}
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        aria-label="Open 2027 Special Offers"
        aria-expanded={isOpen}
        className={`offers-vertical-tab px-2.5 py-4 flex items-center gap-2 text-[#FFF8ED] cursor-pointer no-print ${
          isOpen ? 'offers-vertical-tab--hidden' : ''
        }`}
      >
        <ChevronLeft className="w-3.5 h-3.5 text-[#FDE68A] offers-arrow-nudge rotate-90" />
        <Gift className="w-4 h-4 text-[#FDE68A] offers-gift-glow rotate-90" />
        <span className="offers-tab-text text-[11px] font-bold uppercase text-[#FDE68A] whitespace-nowrap">
          2027 SPECIAL OFFERS
        </span>
        <Sparkles className="w-3 h-3 text-pink-300 rotate-90" />
      </button>

      {/* OPEN STATE: Right-Side Glassmorphism Slide Panel */}
      <aside
        aria-label="2027 Special Offers Panel"
        aria-hidden={!isOpen}
        className={`offers-slide-panel no-print ${
          isOpen ? 'offers-slide-panel--open' : 'offers-slide-panel--closed'
        }`}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#D6A33A]/35 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[#D6A33A]/20 border border-[#D6A33A]/60 flex items-center justify-center shrink-0">
              <Gift className="w-5 h-5 text-[#FDE68A] offers-gift-glow" />
            </span>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold text-[#FFF8ED] leading-tight truncate">
                2027 Special Offers
              </h2>
              <p className="text-[11px] font-medium text-amber-200/85 truncate">
                Save More, Shop More!
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setIsOpen(false)}
            aria-label="Close 2027 Special Offers"
            className="inline-flex items-center gap-0.5 p-2 rounded-full bg-white/10 hover:bg-white/20 text-[#FFF8ED] transition-colors shrink-0"
          >
            <ChevronRight className="w-4 h-4 text-[#FDE68A]" />
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden offers-panel-scroll p-4 sm:p-5 space-y-4">
          {/* Main 2027 Gift Box Celebration */}
          {previewCoupon ? (
            <CouponCelebration
              active={isOpen}
              celebrationKey={appliedCoupon ? celebrationKey : 0}
              coupon={previewCoupon}
            />
          ) : (
            <div className="rounded-2xl border border-[#D6A33A]/40 bg-black/20 p-4 text-center space-y-1.5">
              <p className="text-[10px] font-bold uppercase tracking-[0.22em] text-[#F3D27A]">
                SWARA ETHNICS · 2027
              </p>
              <p className="font-display text-base font-bold text-[#FFF8ED]">
                {loadingCoupons ? 'Loading active offers...' : 'A Little Gift for You!'}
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

            <div className={`flex items-stretch gap-2 ${couponShake ? 'coupon-input-shake' : ''}`}>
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
                className="flex-1 min-w-0 px-3 py-2 text-xs sm:text-sm uppercase rounded-xl bg-white/10 border border-[#D6A33A]/50 text-[#FFF8ED] placeholder:text-amber-100/45 focus:outline-none focus:border-[#FDE68A]"
              />
              <button
                type="button"
                onClick={() => validateAndApply(couponInput)}
                disabled={validating || !couponInput.trim()}
                className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#D6A33A] to-[#F3D27A] hover:brightness-105 disabled:opacity-50 text-[#32121D] text-xs font-bold shrink-0 transition-all"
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
                  to="/shop"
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
            to="/shop"
            onClick={() => setIsOpen(false)}
            className="w-full py-2.5 px-4 rounded-full bg-gradient-to-r from-[#D6A33A] via-[#F3D27A] to-[#D6A33A] hover:brightness-105 text-[#32121D] text-xs font-bold flex items-center justify-center gap-1.5 shadow-md transition-all"
          >
            Shop Now &amp; Save <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </aside>
    </>
  );
}
