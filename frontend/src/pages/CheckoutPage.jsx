import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CheckCircle2,
  MapPin,
  Banknote,
  CreditCard,
  MessageCircle,
  ArrowRight,
  Lock,
  Tag,
  X,
} from 'lucide-react';
import api, { getErrorMessage } from '../utils/api';
import CouponCelebration from '../components/CouponCelebration';
import { trackCheckoutStart } from '../utils/analytics';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { useTerms } from '../context/TermsContext';
import {
  formatINR,
  formatDateDDMMYYYY,
  buildWhatsAppOrderUrl,
  sanitizePhoneInput,
} from '../utils/formatters';

export default function CheckoutPage() {
  const { user, isAuthenticated, saveAddress } = useAuth();
  const { items, cartTotal, clearCart } = useCart();
  const { showToast } = useToast();
  const { hasAcceptedLatest, isBlocked, requireTermsOrPrompt, openTermsModal } = useTerms();
  const navigate = useNavigate();

  const [storeConfig, setStoreConfig] = useState({
    razorpayEnabled: false,
    razorpayKeyId: '',
    storeWhatsappNumber: '919925917011',
    storeName: 'SwaraEthnics',
  });

  const [address, setAddress] = useState({
    fullName: user?.name || '',
    phone: user?.phone || '',
    street: '',
    city: '',
    state: '',
    pincode: '',
  });
  const [billingSameAsShipping, setBillingSameAsShipping] = useState(true);
  const [billingAddress, setBillingAddress] = useState({
    fullName: user?.name || '',
    phone: user?.phone || '',
    email: user?.email || '',
    street: '',
    city: '',
    state: '',
    pincode: '',
  });
  const [saveToProfile, setSaveToProfile] = useState(true);
  const [paymentMethod, setPaymentMethod] = useState('WhatsApp');
  const [paymentSettings, setPaymentSettings] = useState({
    codEnabled: false,
    whatsappEnabled: true,
    razorpayEnabled: false,
  });
  const [paymentSettingsLoaded, setPaymentSettingsLoaded] = useState(false);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [publishedTermsVersion, setPublishedTermsVersion] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState(null);
  const [couponLoading, setCouponLoading] = useState(false);
  const [couponError, setCouponError] = useState('');
  const [couponSuccess, setCouponSuccess] = useState('');
  const [couponShake, setCouponShake] = useState(false);
  const [celebrationKey, setCelebrationKey] = useState(0);
  const [animatedDiscount, setAnimatedDiscount] = useState(0);
  const shakeTimerRef = useRef(null);

  const discountAmount = appliedCoupon
    ? Math.min(Number(appliedCoupon.discountAmount) || 0, cartTotal)
    : 0;
  const finalTotal = Math.max(0, cartTotal - discountAmount);

  useEffect(() => {
    return () => {
      if (shakeTimerRef.current) window.clearTimeout(shakeTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (discountAmount <= 0) {
      setAnimatedDiscount(0);
      return undefined;
    }
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setAnimatedDiscount(discountAmount);
      return undefined;
    }
    let rafId = 0;
    const start = performance.now();
    const duration = 550;
    const tick = (now) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setAnimatedDiscount(Math.round(discountAmount * eased));
      if (progress < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };
    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [discountAmount]);

  const triggerInvalidShake = () => {
    if (shakeTimerRef.current) window.clearTimeout(shakeTimerRef.current);
    setCouponShake(false);
    window.requestAnimationFrame(() => {
      setCouponShake(true);
      shakeTimerRef.current = window.setTimeout(() => setCouponShake(false), 480);
    });
  };
  const [submitting, setSubmitting] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState(null);
  const [upiId, setUpiId] = useState('');

  useEffect(() => {
    api
      .get('/orders/config')
      .then(({ data }) => setStoreConfig(data))
      .catch(() => { });
    api
      .get('/orders/payment-settings', {
        params: { _t: Date.now() },
        headers: { 'Cache-Control': 'no-cache', Pragma: 'no-cache' },
      })
      .then(({ data }) => {
        if (!data) return;
        const next = {
          codEnabled: Boolean(data.codEnabled),
          whatsappEnabled: Boolean(data.whatsappEnabled),
          razorpayEnabled: Boolean(data.razorpayEnabled),
        };
        setPaymentSettings(next);
        setPaymentMethod((prev) => {
          if (prev === 'WhatsApp' && next.whatsappEnabled) return 'WhatsApp';
          if (prev === 'COD' && next.codEnabled) return 'COD';
          if (prev === 'Razorpay' && next.razorpayEnabled) return 'Razorpay';
          if (next.whatsappEnabled) return 'WhatsApp';
          if (next.codEnabled) return 'COD';
          if (next.razorpayEnabled) return 'Razorpay';
          return '';
        });
      })
      .catch(() => {})
      .finally(() => setPaymentSettingsLoaded(true));
    api
      .get('/terms/published')
      .then(({ data }) => {
        if (data?.policy?.version) setPublishedTermsVersion(data.policy.version);
      })
      .catch(() => { });
    if (items.length > 0) {
      trackCheckoutStart();
    }
  }, []);

  useEffect(() => {
    if (user?.addresses?.length > 0 && !address.street) {
      const def = user.addresses.find((a) => a.isDefault) || user.addresses[0];
      setAddress({
        fullName: def.fullName || user.name || '',
        phone: def.phone || user.phone || '',
        street: def.street || '',
        city: def.city || '',
        state: def.state || '',
        pincode: def.pincode || '',
      });
    } else if (user && !address.street) {
      setAddress((prev) => ({
        ...prev,
        fullName: user.name || prev.fullName,
        phone: user.phone || prev.phone,
      }));
    }
  }, [user, address.street]);

  const selectSavedAddress = (saved) => {
    setAddress({
      fullName: saved.fullName,
      phone: saved.phone,
      street: saved.street,
      city: saved.city,
      state: saved.state,
      pincode: saved.pincode,
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (items.length === 0) return;

    setSubmitting(true);
    try {
      if (isAuthenticated && saveToProfile) {
        const exists = (user?.addresses || []).some(
          (a) => a.street === address.street && a.pincode === address.pincode
        );
        if (!exists) {
          await saveAddress({ address }).catch(() => { });
        }
      }

      if (!requireTermsOrPrompt('place an order')) {
        setSubmitting(false);
        return;
      }

      if (!termsAccepted) {
        showToast('Please accept the Terms & Conditions before placing your order', 'error');
        setSubmitting(false);
        return;
      }

      const isSelectedMethodEnabled =
        (paymentMethod === 'COD' && paymentSettings.codEnabled) ||
        (paymentMethod === 'WhatsApp' && paymentSettings.whatsappEnabled) ||
        (paymentMethod === 'Razorpay' && paymentSettings.razorpayEnabled);

      if (!isSelectedMethodEnabled) {
        showToast('Please select an available payment method.', 'error');
        setSubmitting(false);
        return;
      }

      const payload = {
        shippingAddress: address,
        billingSameAsShipping,
        billingAddress: billingSameAsShipping
          ? (billingAddress.email || user?.email
              ? { ...address, email: billingAddress.email || user?.email || '' }
              : undefined)
          : billingAddress,
        items: items.map((i) => ({
          product: i.productId,
          ageGroup: i.ageGroup,
          quantity: i.quantity,
        })),
        couponCode: appliedCoupon?.code || undefined,
        paymentMethod,
        termsAccepted: true,
      };

      const { data } = await api.post('/orders', payload);

      if (paymentMethod === 'Razorpay' && data.razorpayOrder && window.Razorpay) {
        const options = {
          key: data.razorpayKeyId,
          amount: data.razorpayOrder.amount,
          currency: data.razorpayOrder.currency,
          name: storeConfig.storeName,
          description: `Order ${data.order.orderId}`,
          order_id: data.razorpayOrder.id,
          handler: async (response) => {
            const verifyRes = await api.post('/orders/razorpay/verify', {
              orderId: data.order._id,
              ...response,
            });
            clearCart();
            setConfirmedOrder(verifyRes.data.order);
            showToast('Payment successful & order confirmed!');
          },
          prefill: {
            name: address.fullName,
            contact: address.phone,
          },
          theme: { color: '#8B1E3F' },
        };
        const rzp = new window.Razorpay(options);
        rzp.open();
      } else {
        clearCart();
        if (data.storeWhatsappNumber) {
          setStoreConfig((prev) => ({
            ...prev,
            storeWhatsappNumber: data.storeWhatsappNumber,
          }));
        }
        if (data.upiId) setUpiId(data.upiId);
        setConfirmedOrder(data.order);
        showToast(
          paymentMethod === 'COD'
            ? `Order ${data.order.orderId} confirmed with Cash on Delivery!`
            : `Order ${data.order.orderId} placed! Complete payment on WhatsApp.`
        );
      }
    } catch (err) {
      const errMsg = getErrorMessage(err, 'Unable to place order');
      if (appliedCoupon && /coupon|minimum purchase|expired|usage limit/i.test(errMsg)) {
        setAppliedCoupon(null);
        setCouponSuccess('');
        setCouponError(errMsg);
      }
      showToast(errMsg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleApplyCoupon = async () => {
    const trimmed = couponInput.trim().toUpperCase();
    if (!trimmed) {
      setCouponError('Please enter a coupon code');
      setCouponSuccess('');
      triggerInvalidShake();
      return;
    }
    setCouponLoading(true);
    setCouponError('');
    setCouponSuccess('');
    try {
      const { data } = await api.post('/orders/validate-coupon', {
        code: trimmed,
        subtotal: cartTotal,
      });
      if (!data?.valid) {
        throw new Error('Invalid or inapplicable coupon code');
      }
      const nextCoupon = {
        code: data.code || trimmed,
        discountAmount: Number(data.discountAmount) || 0,
        discountType: data.discountType || '',
        discountValue: Number(data.discountValue) || 0,
        title: data.title || '',
      };
      setAppliedCoupon(nextCoupon);
      setCouponInput(nextCoupon.code);
      setCouponSuccess(
        `Coupon "${nextCoupon.code}" applied! You save ${formatINR(nextCoupon.discountAmount)}.`
      );
      if (nextCoupon.discountAmount > 0) {
        setCelebrationKey((k) => k + 1);
      }
      showToast(`Coupon ${nextCoupon.code} applied!`);
    } catch (err) {
      setAppliedCoupon(null);
      setCouponError(getErrorMessage(err, 'Invalid or inapplicable coupon code'));
      triggerInvalidShake();
    } finally {
      setCouponLoading(false);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponInput('');
    setCouponError('');
    setCouponSuccess('');
    showToast('Coupon removed', 'info');
  };

  if (confirmedOrder) {
    const waUrl = buildWhatsAppOrderUrl({
      phone: storeConfig.storeWhatsappNumber,
      order: confirmedOrder,
      upiId,
    });

    return (
      <div className="max-w-2xl mx-auto px-4 py-14">
        <div className="bg-white rounded-3xl p-8 border border-amber-200 shadow-sm text-center space-y-5">
          <div className="w-16 h-16 rounded-full bg-amber-100 text-[#D97706] flex items-center justify-center mx-auto">
            <MessageCircle className="w-9 h-9" />
          </div>
          <div>
            <p className="text-xs uppercase tracking-widest text-[#D97706] font-bold">
              Payment Pending • Waiting for Admin Confirmation
            </p>
            <h1 className="font-display text-3xl font-bold text-stone-900 mt-1">
              Order Placed — Complete Payment
            </h1>
            <p className="text-sm text-stone-600 mt-2">
              Order ID:{' '}
              <span className="font-bold text-[#8B1E3F]">{confirmedOrder.orderId}</span> •
              Placed on {formatDateDDMMYYYY(confirmedOrder.createdAt)}
            </p>
          </div>

          <div className="bg-[#FAF8F5] rounded-2xl p-4 text-left text-sm space-y-2 border border-stone-200">
            <div className="flex justify-between">
              <span className="text-stone-500">Payment Method</span>
              <span className="font-semibold">{confirmedOrder.paymentMethod}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-stone-500">Payment Status</span>
              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-[#8B1E3F] text-xs font-bold">
                {confirmedOrder.paymentStatus || 'Pending'}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-stone-500">Final Payable Amount</span>
              <span className="font-bold text-[#8B1E3F] tabular-nums">
                {formatINR(confirmedOrder.totalAmount)}
              </span>
            </div>
            <div className="pt-2 border-t border-stone-200 text-xs text-stone-600">
              Delivering to: {confirmedOrder.shippingAddress?.fullName},{' '}
              {confirmedOrder.shippingAddress?.street},{' '}
              {confirmedOrder.shippingAddress?.city} -{' '}
              {confirmedOrder.shippingAddress?.pincode}
            </div>
          </div>

          <p className="text-xs text-stone-500 leading-relaxed">
            Click below to open WhatsApp with your pre-filled order summary (please press{' '}
            <strong>Send</strong> in WhatsApp). After completing UPI/GPay payment, submit your
            UTR / screenshot in <strong>My Orders</strong> for Admin verification.
          </p>

          <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2">
            {confirmedOrder.paymentMethod === 'WhatsApp' && (
              <a
                href={waUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold"
              >
                <MessageCircle className="w-4 h-4" />
                Send Order on WhatsApp
              </a>
            )}
            {isAuthenticated ? (
              <button
                onClick={() => navigate(`/orders?submitPayment=${confirmedOrder._id}`)}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] text-white text-sm font-semibold"
              >
                Submit Payment Proof
                <ArrowRight className="w-4 h-4" />
              </button>
            ) : (
              <Link
                to="/shop"
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] text-white text-sm font-semibold"
              >
                Continue Shopping
              </Link>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center">
        <h1 className="font-display text-2xl font-bold text-stone-900">
          Your cart is empty
        </h1>
        <Link
          to="/shop"
          className="inline-block mt-4 px-6 py-2.5 rounded-full bg-[#8B1E3F] text-white text-sm font-semibold"
        >
          Browse Collection
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <h1 className="font-display text-3xl font-bold text-stone-900 mb-6">Checkout</h1>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-7 space-y-6">
          {isAuthenticated && user?.addresses?.length > 0 && (
            <div className="bg-white rounded-2xl p-5 border border-stone-200">
              <h2 className="font-display text-lg font-bold text-stone-900 mb-3 flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#8B1E3F]" />
                Saved Delivery Addresses
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {user.addresses.map((saved) => (
                  <button
                    type="button"
                    key={saved._id}
                    onClick={() => selectSavedAddress(saved)}
                    className={`text-left p-3 rounded-xl border text-xs transition-all ${address.street === saved.street && address.pincode === saved.pincode
                      ? 'border-[#8B1E3F] bg-[#FDF2F5]'
                      : 'border-stone-200 hover:border-[#8B1E3F]'
                      }`}
                  >
                    <p className="font-bold text-stone-900">{saved.fullName}</p>
                    <p className="text-stone-600 mt-0.5">
                      {saved.street}, {saved.city}, {saved.state} - {saved.pincode}
                    </p>
                    <p className="text-stone-500 mt-0.5">Phone: {saved.phone}</p>
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="bg-white rounded-2xl p-6 border border-stone-200 space-y-4">
            <h2 className="font-display text-xl font-bold text-stone-900">
              Delivery Address
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Parent / Recipient Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={address.fullName}
                  onChange={(e) => setAddress({ ...address, fullName: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-sm border border-stone-200 rounded-xl focus:outline-none focus:border-[#8B1E3F]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Mobile Number *
                </label>
                <input
                  type="tel"
                  required
                  inputMode="numeric"
                  maxLength={10}
                  pattern="\d{10}"
                  title="Enter a valid 10-digit mobile number"
                  value={address.phone}
                  onChange={(e) =>
                    setAddress({ ...address, phone: sanitizePhoneInput(e.target.value) })
                  }
                  placeholder="10-digit Indian mobile"
                  className="w-full px-3.5 py-2.5 text-sm border border-stone-200 rounded-xl focus:outline-none focus:border-[#8B1E3F]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                House / Flat / Society / Street Address *
              </label>
              <input
                type="text"
                required
                value={address.street}
                onChange={(e) => setAddress({ ...address, street: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm border border-stone-200 rounded-xl focus:outline-none focus:border-[#8B1E3F]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  City *
                </label>
                <input
                  type="text"
                  required
                  value={address.city}
                  onChange={(e) => setAddress({ ...address, city: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-sm border border-stone-200 rounded-xl focus:outline-none focus:border-[#8B1E3F]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  State *
                </label>
                <input
                  type="text"
                  required
                  value={address.state}
                  onChange={(e) => setAddress({ ...address, state: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-sm border border-stone-200 rounded-xl focus:outline-none focus:border-[#8B1E3F]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  PIN Code *
                </label>
                <input
                  type="text"
                  required
                  pattern="[0-9]{6}"
                  title="Enter 6-digit PIN code"
                  value={address.pincode}
                  onChange={(e) => setAddress({ ...address, pincode: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-sm border border-stone-200 rounded-xl focus:outline-none focus:border-[#8B1E3F]"
                />
              </div>
            </div>

            {isAuthenticated && (
              <label className="flex items-center gap-2 text-xs text-stone-600 pt-1">
                <input
                  type="checkbox"
                  checked={saveToProfile}
                  onChange={(e) => setSaveToProfile(e.target.checked)}
                  className="accent-[#8B1E3F]"
                />
                Save this address to my account for faster checkout
              </label>
            )}

            <div className="pt-3 border-t border-stone-100 space-y-3">
              <label className="flex items-center gap-2 text-xs font-semibold text-stone-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={billingSameAsShipping}
                  onChange={(e) => setBillingSameAsShipping(e.target.checked)}
                  className="accent-[#8B1E3F]"
                />
                Billing address same as shipping address
              </label>

              {!billingSameAsShipping && (
                <div className="rounded-2xl bg-[#FAF8F5] border border-amber-200/80 p-4 space-y-3">
                  <h3 className="font-display text-base font-bold text-[#8B1E3F]">
                    Billing Information
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1">
                        Billing Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={billingAddress.fullName}
                        onChange={(e) =>
                          setBillingAddress({ ...billingAddress, fullName: e.target.value })
                        }
                        className="w-full px-3 py-2 text-sm bg-white border border-stone-200 rounded-xl focus:outline-none focus:border-[#8B1E3F]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1">
                        Billing Phone *
                      </label>
                      <input
                        type="tel"
                        required
                        inputMode="numeric"
                        maxLength={10}
                        pattern="\d{10}"
                        value={billingAddress.phone}
                        onChange={(e) =>
                          setBillingAddress({
                            ...billingAddress,
                            phone: sanitizePhoneInput(e.target.value),
                          })
                        }
                        className="w-full px-3 py-2 text-sm bg-white border border-stone-200 rounded-xl focus:outline-none focus:border-[#8B1E3F]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1">
                        Billing Email
                      </label>
                      <input
                        type="email"
                        value={billingAddress.email}
                        onChange={(e) =>
                          setBillingAddress({ ...billingAddress, email: e.target.value })
                        }
                        className="w-full px-3 py-2 text-sm bg-white border border-stone-200 rounded-xl focus:outline-none focus:border-[#8B1E3F]"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">
                      Billing Street Address *
                    </label>
                    <input
                      type="text"
                      required
                      value={billingAddress.street}
                      onChange={(e) =>
                        setBillingAddress({ ...billingAddress, street: e.target.value })
                      }
                      className="w-full px-3 py-2 text-sm bg-white border border-stone-200 rounded-xl focus:outline-none focus:border-[#8B1E3F]"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1">
                        City *
                      </label>
                      <input
                        type="text"
                        required
                        value={billingAddress.city}
                        onChange={(e) =>
                          setBillingAddress({ ...billingAddress, city: e.target.value })
                        }
                        className="w-full px-3 py-2 text-sm bg-white border border-stone-200 rounded-xl focus:outline-none focus:border-[#8B1E3F]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1">
                        State *
                      </label>
                      <input
                        type="text"
                        required
                        value={billingAddress.state}
                        onChange={(e) =>
                          setBillingAddress({ ...billingAddress, state: e.target.value })
                        }
                        className="w-full px-3 py-2 text-sm bg-white border border-stone-200 rounded-xl focus:outline-none focus:border-[#8B1E3F]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-stone-700 mb-1">
                        PIN Code *
                      </label>
                      <input
                        type="text"
                        required
                        pattern="[0-9]{6}"
                        value={billingAddress.pincode}
                        onChange={(e) =>
                          setBillingAddress({ ...billingAddress, pincode: e.target.value })
                        }
                        className="w-full px-3 py-2 text-sm bg-white border border-stone-200 rounded-xl focus:outline-none focus:border-[#8B1E3F]"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="bg-white rounded-2xl p-6 border border-stone-200 space-y-3">
            <h2 className="font-display text-xl font-bold text-stone-900">
              Payment Method
            </h2>

            {paymentSettingsLoaded &&
              !paymentSettings.codEnabled &&
              !paymentSettings.whatsappEnabled &&
              !paymentSettings.razorpayEnabled && (
                <div className="rounded-xl bg-rose-50 border border-rose-200 p-4 text-xs text-rose-700 font-medium">
                  No payment methods are currently enabled. Please contact store support to complete your order.
                </div>
              )}

            {paymentSettings.codEnabled && (
              <label
                className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition-all ${
                  paymentMethod === 'COD'
                    ? 'border-[#8B1E3F] bg-[#FDF2F5]'
                    : 'border-stone-200 hover:border-stone-300'
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  value="COD"
                  checked={paymentMethod === 'COD'}
                  onChange={() => setPaymentMethod('COD')}
                  className="mt-1 accent-[#8B1E3F]"
                />
                <Banknote className="w-5 h-5 text-[#8B1E3F] shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-bold text-stone-900">Cash on Delivery (COD)</p>
                  <p className="text-xs text-stone-500">
                    Pay in cash or UPI upon delivery at your doorstep.
                  </p>
                </div>
              </label>
            )}

            {paymentSettings.whatsappEnabled && (
              <label
                className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition-all ${
                  paymentMethod === 'WhatsApp'
                    ? 'border-[#8B1E3F] bg-[#FDF2F5]'
                    : 'border-stone-200 hover:border-stone-300'
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  value="WhatsApp"
                  checked={paymentMethod === 'WhatsApp'}
                  onChange={() => setPaymentMethod('WhatsApp')}
                  className="mt-1 accent-[#8B1E3F]"
                />
                <MessageCircle className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-bold text-stone-900">
                    Confirm &amp; Pay via WhatsApp
                  </p>
                  <p className="text-xs text-stone-500">
                    Reserve your sizes now and complete UPI/GPay directly with our family store on WhatsApp.
                  </p>
                  <p className="text-xs text-emerald-600 font-semibold mt-1">
                    Available
                  </p>
                </div>
              </label>
            )}

            {paymentSettings.razorpayEnabled && (
              <label
                className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer transition-all ${
                  paymentMethod === 'Razorpay'
                    ? 'border-[#8B1E3F] bg-[#FDF2F5]'
                    : 'border-stone-200 hover:border-stone-300'
                }`}
              >
                <input
                  type="radio"
                  name="paymentMethod"
                  value="Razorpay"
                  checked={paymentMethod === 'Razorpay'}
                  onChange={() => setPaymentMethod('Razorpay')}
                  className="mt-1 accent-[#8B1E3F]"
                />
                <CreditCard className="w-5 h-5 text-[#D97706] shrink-0 mt-0.5" />
                <div>
                  <p className="text-sm font-bold text-stone-900">
                    Online Payment (Razorpay UPI / Cards)
                  </p>
                  <p className="text-xs text-stone-500">
                    Instant payment via UPI, Debit/Credit Cards, or Netbanking.
                  </p>
                </div>
              </label>
            )}
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="bg-white rounded-2xl p-6 border border-amber-200/80 shadow-sm sticky top-24 space-y-4">
            <h2 className="font-display text-xl font-bold text-stone-900">
              Review Order Items
            </h2>

            <div className="divide-y divide-stone-100 max-h-72 overflow-y-auto pr-1">
              {items.map((item) => (
                <div
                  key={`${item.productId}-${item.ageGroup}`}
                  className="py-3 flex items-center justify-between gap-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-stone-800 truncate">{item.name}</p>
                    <p className="text-xs text-stone-500">
                      Age: {item.ageGroup} × {item.quantity}
                    </p>
                  </div>
                  <span className="font-bold text-stone-900 tabular-nums shrink-0">
                    {formatINR(item.price * item.quantity)}
                  </span>
                </div>
              ))}
            </div>

            <div className="border-t border-stone-200 pt-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-stone-600 flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5 text-[#D97706]" />
                  Apply Coupon
                </span>
                {appliedCoupon && (
                  <button
                    type="button"
                    onClick={handleRemoveCoupon}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#8B1E3F] hover:underline"
                  >
                    <X className="w-3.5 h-3.5" />
                    Remove Coupon
                  </button>
                )}
              </div>

              <div className={`flex items-stretch gap-2 ${couponShake ? 'coupon-input-shake' : ''}`}>
                <div className="relative flex-1 min-w-0">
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
                        if (!appliedCoupon && !couponLoading) handleApplyCoupon();
                      }
                    }}
                    disabled={Boolean(appliedCoupon) || couponLoading}
                    placeholder="Enter coupon code (e.g. SWARA10)"
                    className={`w-full px-3 py-2 text-sm uppercase rounded-xl border transition-all focus:outline-none disabled:opacity-90 ${
                      appliedCoupon
                        ? 'pr-9 border-[#D6A33A] bg-amber-50/40 ring-1 ring-[#D6A33A]/45 font-semibold text-stone-900'
                        : couponError
                          ? 'border-rose-400 bg-rose-50/50 focus:border-rose-500'
                          : 'bg-[#FAF8F5] border-amber-200/90 focus:border-[#8B1E3F]'
                    }`}
                  />
                  {appliedCoupon && (
                    <CheckCircle2
                      aria-label="Coupon applied"
                      className="w-4 h-4 text-emerald-600 drop-shadow-[0_0_6px_rgba(214,163,58,0.75)] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    />
                  )}
                </div>
                {!appliedCoupon && (
                  <button
                    type="button"
                    onClick={handleApplyCoupon}
                    disabled={couponLoading || !couponInput.trim()}
                    className="px-4 py-2 rounded-xl bg-[#8B1E3F] hover:bg-[#6E1631] disabled:bg-stone-300 text-white text-xs font-semibold shrink-0 transition-colors"
                  >
                    {couponLoading ? 'Applying...' : 'Apply'}
                  </button>
                )}
              </div>

              {couponError && (
                <div className="coupon-glass-error px-3 py-2 text-xs text-rose-700 font-medium">
                  {couponError}
                </div>
              )}
              {appliedCoupon ? (
                <CouponCelebration
                  active={Boolean(appliedCoupon)}
                  celebrationKey={celebrationKey}
                  coupon={appliedCoupon}
                />
              ) : (
                couponSuccess && (
                  <p className="text-xs text-emerald-700 font-medium flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>
                      Coupon &ldquo;{appliedCoupon?.code}&rdquo; applied! You save{' '}
                      <span className="font-bold tabular-nums">{formatINR(animatedDiscount)}</span>.
                    </span>
                  </p>
                )
              )}
            </div>

            <div className="border-t border-stone-200 pt-4 space-y-2 text-sm">
              <div className="flex justify-between text-stone-600">
                <span>Subtotal</span>
                <span className="font-semibold text-stone-800 tabular-nums">
                  {formatINR(cartTotal)}
                </span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Coupon Discount ({appliedCoupon?.code})</span>
                  <span className="font-semibold tabular-nums">
                    -{formatINR(animatedDiscount)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-stone-600">
                <span>Shipping</span>
                <span className="font-semibold text-emerald-700">FREE</span>
              </div>
              <div className="flex justify-between items-baseline text-base pt-1 border-t border-stone-100">
                <span className="font-bold text-stone-900">Total Amount</span>
                <span className="text-2xl font-bold text-[#8B1E3F] tabular-nums">
                  {formatINR(finalTotal)}
                </span>
              </div>
            </div>

            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#FAF8F5] border border-amber-200/80 text-xs text-stone-700 cursor-pointer">
              <input
                type="checkbox"
                checked={termsAccepted}
                onChange={(e) => setTermsAccepted(e.target.checked)}
                className="mt-0.5 accent-[#8B1E3F] w-4 h-4 shrink-0"
              />
              <span className="leading-relaxed">
                I have read and agree to the{' '}
                <Link
                  to="/terms-and-conditions"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold text-[#8B1E3F] underline hover:text-[#D97706]"
                >
                  Swara Ethnics Terms &amp; Conditions
                </Link>
                {publishedTermsVersion ? ` (v${publishedTermsVersion})` : ''}, including the
                No Return &amp; No Exchange policy with statutory exceptions.
              </span>
            </label>

            {!hasAcceptedLatest && (
              <div className="rounded-xl bg-amber-50 border border-amber-300 p-3 text-xs text-stone-700 flex items-center justify-between gap-2">
                <span>
                  {isBlocked
                    ? 'Your account access is restricted by Admin.'
                    : 'Please accept our latest Terms & Conditions to unlock checkout.'}
                </span>
                {!isBlocked && (
                  <button
                    type="button"
                    onClick={openTermsModal}
                    className="px-3 py-1 rounded-full bg-[#8B1E3F] text-white font-semibold shrink-0"
                  >
                    Accept Now
                  </button>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={
                submitting ||
                !termsAccepted ||
                isBlocked ||
                !paymentMethod
              }
              className="w-full py-3.5 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] disabled:bg-stone-400 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-md transition-colors"
            >
              <Lock className="w-4 h-4" />
              {submitting ? 'Placing Order...' : `Place Order (${formatINR(finalTotal)})`}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
