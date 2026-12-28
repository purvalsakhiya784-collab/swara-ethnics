import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  FileText,
  Calendar,
  ShieldCheck,
  ListChecks,
  ArrowUp,
  MessageCircle,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import api, { getErrorMessage } from '../utils/api';
import { formatDateDDMMYYYY } from '../utils/formatters';
import { useAuth } from '../context/AuthContext';
import { useTerms } from '../context/TermsContext';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';

export default function TermsAndConditionsPage() {
  const { isAdmin } = useAuth();
  const {
    hasAcceptedLatest,
    accepting,
    acceptTerms,
    pendingCartAction,
    clearPendingCartAction,
  } = useTerms();
  const { addToCart } = useCart();
  const { showToast } = useToast();
  const location = useLocation();
  const navigate = useNavigate();

  const [policy, setPolicy] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeSection, setActiveSection] = useState(1);
  const [agreed, setAgreed] = useState(false);

  const loadTerms = async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/terms/published');
      setPolicy(data.policy || null);
    } catch (err) {
      setError(getErrorMessage(err, 'Unable to load Terms & Conditions'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTerms();
  }, []);

  const scrollToSection = (sectionNumber, slug) => {
    setActiveSection(sectionNumber);
    const el = document.getElementById(`section-${sectionNumber}-${slug}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-6">
        <div className="h-44 rounded-3xl bg-stone-200 animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-4 h-96 rounded-2xl bg-stone-200 animate-pulse" />
          <div className="lg:col-span-8 h-[600px] rounded-2xl bg-stone-200 animate-pulse" />
        </div>
      </div>
    );
  }

  if (error || !policy) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <div className="bg-white rounded-3xl border border-red-200 p-8 shadow-sm space-y-4">
          <FileText className="w-10 h-10 text-[#8B1E3F] mx-auto" />
          <h1 className="font-display text-2xl font-bold text-stone-900">
            Unable to Load Terms & Conditions
          </h1>
          <p className="text-sm text-stone-600">{error || 'Please try again shortly.'}</p>
          <button
            type="button"
            onClick={loadTerms}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#8B1E3F] text-white text-sm font-semibold hover:bg-[#6E1631]"
          >
            <RefreshCw className="w-4 h-4" />
            Retry
          </button>
        </div>
      </div>
    );
  }

  const sections = policy.sections || [];
  const showCartNotice = Boolean(
    (pendingCartAction || location.state?.fromCart) && !hasAcceptedLatest && !isAdmin
  );

  const handleAcceptAndContinue = async () => {
    if (!agreed || accepting) return;
    const ok = await acceptTerms();
    if (!ok) return;

    if (pendingCartAction?.product && pendingCartAction?.variant) {
      const pending = pendingCartAction;
      clearPendingCartAction();
      const res = addToCart(pending.product, pending.variant, pending.quantity || 1, {
        skipTermsCheck: true,
      });
      if (res?.ok) {
        showToast(
          `Added ${pending.product.name} (${pending.variant.ageGroup}) to cart!`
        );
      } else if (res?.reason) {
        showToast(res.reason, 'error');
      }
      navigate(pending.returnTo || '/cart', { replace: true });
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-8">
      {showCartNotice && (
        <div className="rounded-2xl bg-amber-50 border border-amber-300 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-[#8B1E3F] shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-bold text-[#8B1E3F]">
                Please accept our Terms &amp; Conditions before adding products to your cart.
              </p>
              {pendingCartAction?.product && (
                <p className="text-xs text-stone-600 mt-0.5">
                  Pending item: <strong>{pendingCartAction.product.name}</strong> (
                  {pendingCartAction.variant?.ageGroup}, Qty: {pendingCartAction.quantity || 1})
                  will be added automatically once you accept below.
                </p>
              )}
            </div>
          </div>
          <a
            href="#accept-terms-box"
            className="inline-flex items-center justify-center px-4 py-2 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] text-white text-xs font-semibold shrink-0"
          >
            Jump to Accept
          </a>
        </div>
      )}
      {/* Header Banner */}
      <div className="bg-gradient-to-br from-[#5E1128] via-[#8B1E3F] to-[#4A0E20] text-white rounded-3xl p-6 sm:p-10 shadow-lg border border-amber-300/30">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-amber-300/30 text-xs font-semibold text-amber-200">
              <ShieldCheck className="w-3.5 h-3.5 text-amber-300" />
              Official Store Policy • Girls Ethnic Wear (Ages 1–12 Years)
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-amber-50">
              {policy.title || 'Terms & Conditions'}
            </h1>
            <p className="text-sm text-amber-100/90 leading-relaxed">
              Please read these terms carefully before using Swara Ethnics or placing an order.
              Our policies are drafted in accordance with Indian consumer protection and
              e-commerce regulations.
            </p>
          </div>

          <div className="bg-white/10 backdrop-blur-sm border border-amber-200/25 rounded-2xl p-4 sm:p-5 shrink-0 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-4">
              <span className="text-amber-200/80 uppercase tracking-wider font-semibold">
                Policy Version
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-[#D97706] text-white font-bold">
                v{policy.version}
              </span>
            </div>
            <div className="flex items-center gap-2 text-amber-100">
              <Calendar className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span>
                Last Updated:{' '}
                <strong className="text-white">
                  {formatDateDDMMYYYY(policy.lastUpdated || policy.updatedAt)}
                </strong>
              </span>
            </div>
            <div className="text-amber-200/80">
              Total Sections: <strong className="text-white">{sections.length}</strong>
            </div>
          </div>
        </div>
      </div>

      {/* Main Layout: Table of Contents + Sections */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <aside className="lg:col-span-4 lg:sticky lg:top-24 bg-white rounded-2xl border border-amber-200/80 shadow-sm p-5 space-y-3">
          <div className="flex items-center gap-2 pb-2.5 border-b border-stone-100">
            <ListChecks className="w-4 h-4 text-[#8B1E3F]" />
            <h2 className="font-display text-lg font-bold text-[#8B1E3F]">
              Table of Contents
            </h2>
          </div>
          <nav className="max-h-[60vh] lg:max-h-[70vh] overflow-y-auto pr-1 space-y-1">
            {sections.map((sec) => {
              const isCurrent = activeSection === sec.sectionNumber;
              return (
                <button
                  key={`${sec.sectionNumber}-${sec.slug}`}
                  type="button"
                  onClick={() => scrollToSection(sec.sectionNumber, sec.slug)}
                  className={`w-full text-left px-3 py-2 rounded-xl text-xs sm:text-sm transition-colors flex items-start gap-2 ${
                    isCurrent
                      ? 'bg-[#8B1E3F] text-white font-semibold shadow-xs'
                      : 'text-stone-700 hover:bg-amber-50 hover:text-[#8B1E3F]'
                  }`}
                >
                  <span
                    className={`font-bold shrink-0 ${
                      isCurrent ? 'text-amber-200' : 'text-[#D97706]'
                    }`}
                  >
                    {sec.sectionNumber}.
                  </span>
                  <span className="leading-snug">{sec.title}</span>
                </button>
              );
            })}
          </nav>
        </aside>

        <div className="lg:col-span-8 space-y-5">
          {sections.map((sec) => (
            <section
              key={`${sec.sectionNumber}-${sec.slug}`}
              id={`section-${sec.sectionNumber}-${sec.slug}`}
              className="scroll-mt-24 bg-white rounded-2xl border border-amber-200/70 p-5 sm:p-7 shadow-sm space-y-2.5"
            >
              <div className="flex items-start gap-3">
                <span className="w-8 h-8 rounded-full bg-amber-100 text-[#8B1E3F] font-display font-bold text-sm flex items-center justify-center shrink-0 border border-amber-300/70">
                  {sec.sectionNumber}
                </span>
                <h2 className="font-display text-lg sm:text-xl font-bold text-[#8B1E3F] pt-0.5">
                  {sec.title}
                </h2>
              </div>
              <p className="text-sm sm:text-[15px] text-stone-700 leading-relaxed whitespace-pre-line pl-11">
                {sec.content}
              </p>
            </section>
          ))}

          {/* Contact & Quick Actions Footer */}
          <div className="bg-gradient-to-r from-[#FAF8F5] to-amber-50/70 rounded-2xl border border-amber-200 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-lg font-bold text-[#8B1E3F]">
                Questions about our Terms or an Order?
              </h3>
              <p className="text-xs sm:text-sm text-stone-600 mt-0.5">
                Reach our Ahmedabad Family Store & Grievance Desk on WhatsApp (+91 99259 17011).
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <a
                href="https://wa.me/919925917011?text=Hello%20Swara%20Ethnics!%20I%20have%20a%20question%20about%20your%20Terms%20and%20Conditions."
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                Contact Store Desk
              </a>
              <Link
                to="/shop"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] text-white text-xs font-semibold"
              >
                Continue Shopping
              </Link>
              <button
                type="button"
                onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-full border border-stone-300 bg-white text-stone-700 hover:border-[#8B1E3F] text-xs font-semibold"
              >
                <ArrowUp className="w-3.5 h-3.5" />
                Top
              </button>
            </div>
          </div>

          {!isAdmin && (
            <div
              id="accept-terms-box"
              className="rounded-2xl border-2 border-amber-300 bg-white p-5 sm:p-6 shadow-sm space-y-4"
            >
              {hasAcceptedLatest ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-emerald-700">
                    <CheckCircle2 className="w-5 h-5 shrink-0" />
                    <div>
                      <p className="text-sm font-bold">
                        Terms &amp; Conditions Accepted (v{policy.version})
                      </p>
                      <p className="text-xs text-stone-600">
                        You have accepted the current store policy and can add items to your cart and checkout.
                      </p>
                    </div>
                  </div>
                  <Link
                    to="/shop"
                    className="px-4 py-2 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] text-white text-xs font-semibold"
                  >
                    Shop Collection
                  </Link>
                </div>
              ) : (
                <div className="space-y-4">
                  <label className="flex items-start gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={agreed}
                      onChange={(e) => setAgreed(e.target.checked)}
                      className="mt-1 w-4 h-4 accent-[#8B1E3F] rounded shrink-0"
                    />
                    <span className="text-xs sm:text-sm text-stone-700 leading-relaxed">
                      I have read and accept the Swara Ethnics{' '}
                      <strong className="text-[#8B1E3F]">
                        Terms &amp; Conditions (v{policy.version})
                      </strong>
                      , including the shipping, cancellation, and no return/exchange policy.
                    </span>
                  </label>
                  <div className="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      disabled={!agreed || accepting}
                      onClick={handleAcceptAndContinue}
                      className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] disabled:bg-stone-300 disabled:cursor-not-allowed text-white text-sm font-semibold shadow-sm transition-colors"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      {accepting
                        ? 'Saving Acceptance...'
                        : pendingCartAction
                        ? 'Accept Terms & Add to Cart'
                        : 'Accept Terms & Conditions'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
