import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { X, LogIn, Eye, EyeOff, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useTerms } from '../context/TermsContext';
import { getErrorMessage } from '../utils/api';
import GoogleAuthButton from './GoogleAuthButton';
import TermsPopupModal from './TermsPopupModal';
import EmailOtpVerification from './EmailOtpVerification';

const LOGIN_SESSION_KEY = 'swara_login_popup_seen';
const TERMS_SESSION_KEY = 'swara_terms_popup_seen';

export default function DelayedLoginModal() {
  const { isAuthenticated, login, resendEmailOtp, loading } = useAuth();
  const { showToast } = useToast();
  const {
    publishedPolicy,
    policyLoaded,
    hasAcceptedLatest,
    termsModalOpen,
    openTermsModal,
    closeTermsModal,
  } = useTerms();
  const location = useLocation();

  const [isOpen, setIsOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [unverifiedEmail, setUnverifiedEmail] = useState('');
  const [showOtpStep, setShowOtpStep] = useState(false);
  const [otpCooldown, setOtpCooldown] = useState(45);

  const termsTimerRef = useRef(null);
  const hasAcceptedRef = useRef(hasAcceptedLatest);
  const policyLoadedRef = useRef(policyLoaded);

  useEffect(() => {
    hasAcceptedRef.current = hasAcceptedLatest;
    if (hasAcceptedLatest && termsModalOpen) {
      closeTermsModal();
    }
  }, [hasAcceptedLatest, termsModalOpen, closeTermsModal]);

  useEffect(() => {
    policyLoadedRef.current = policyLoaded;
  }, [policyLoaded]);

  const isExcludedRoute =
    location.pathname === '/login' ||
    location.pathname === '/register' ||
    location.pathname === '/checkout' ||
    location.pathname === '/terms-and-conditions' ||
    location.pathname.startsWith('/admin');

  const clearTermsTimer = () => {
    if (termsTimerRef.current) {
      clearTimeout(termsTimerRef.current);
      termsTimerRef.current = null;
    }
  };

  const scheduleTermsPopup = (delayMs = 5000) => {
    clearTermsTimer();
    try {
      if (sessionStorage.getItem(TERMS_SESSION_KEY) === 'true') {
        return;
      }
    } catch {
      return;
    }

    termsTimerRef.current = setTimeout(() => {
      termsTimerRef.current = null;
      if (isExcludedRoute || hasAcceptedRef.current || !policyLoadedRef.current) return;
      try {
        if (sessionStorage.getItem(TERMS_SESSION_KEY) === 'true') return;
        sessionStorage.setItem(TERMS_SESSION_KEY, 'true');
      } catch {
        // ignore storage errors
      }
      openTermsModal();
    }, delayMs);
  };

  useEffect(() => {
    if (isExcludedRoute) {
      setIsOpen(false);
      closeTermsModal();
      clearTermsTimer();
      return undefined;
    }

    if (isAuthenticated) {
      setIsOpen(false);
      if (policyLoaded && !hasAcceptedLatest) {
        scheduleTermsPopup(5000);
      } else if (hasAcceptedLatest) {
        clearTermsTimer();
      }
      return () => clearTermsTimer();
    }

    let loginAlreadySeen = false;
    try {
      loginAlreadySeen = sessionStorage.getItem(LOGIN_SESSION_KEY) === 'true';
    } catch {
      return undefined;
    }

    if (loginAlreadySeen) {
      return undefined;
    }

    const loginTimer = setTimeout(() => {
      try {
        sessionStorage.setItem(LOGIN_SESSION_KEY, 'true');
      } catch {
        // ignore storage errors
      }
      setIsOpen(true);
    }, 10000);

    return () => {
      clearTimeout(loginTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, isExcludedRoute, hasAcceptedLatest, policyLoaded]);

  useEffect(() => {
    return () => clearTermsTimer();
  }, []);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        closeModal();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const closeModal = () => {
    try {
      sessionStorage.setItem(LOGIN_SESSION_KEY, 'true');
    } catch {
      // ignore storage errors
    }
    setIsOpen(false);
    if (!isExcludedRoute) {
      scheduleTermsPopup(5000);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setUnverifiedEmail('');
    try {
      const loggedIn = await login(email, password);
      showToast(`Welcome back, ${loggedIn.name}!`);
      closeModal();
    } catch (err) {
      const data = err?.response?.data;
      if (data?.code === 'EMAIL_NOT_VERIFIED') {
        setUnverifiedEmail(data.email || email.trim().toLowerCase());
      }
      showToast(getErrorMessage(err, 'Invalid credentials'), 'error');
    }
  };

  const handleOpenOtp = async () => {
    const targetEmail = unverifiedEmail || email.trim().toLowerCase();
    if (!targetEmail) return;
    try {
      const res = await resendEmailOtp(targetEmail);
      setOtpCooldown(Number(res?.resendCooldownSeconds) || 45);
      showToast(res?.message || 'Verification OTP sent to your email.');
    } catch (err) {
      const retry = Number(err?.response?.data?.retryAfterSeconds);
      if (retry > 0) setOtpCooldown(retry);
      showToast(getErrorMessage(err, 'Enter your verification OTP'), 'info');
    }
    setShowOtpStep(true);
  };

  return (
    <>
      {isOpen && !isAuthenticated && !isExcludedRoute && (
        <div
          onClick={closeModal}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
        >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative bg-[#FAF8F5] rounded-3xl max-w-md w-full p-6 sm:p-8 border border-amber-200 shadow-2xl space-y-5"
      >
        <button
          type="button"
          onClick={closeModal}
          aria-label="Close login modal"
          className="absolute top-4 right-4 p-1.5 rounded-full text-stone-500 hover:text-[#8B1E3F] hover:bg-amber-100/70 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        {showOtpStep ? (
          <div className="pt-2">
            <EmailOtpVerification
              compact
              email={unverifiedEmail || email.trim().toLowerCase()}
              initialCooldown={otpCooldown}
              onVerified={() => {
                setShowOtpStep(false);
                setUnverifiedEmail('');
              }}
              onBack={() => setShowOtpStep(false)}
            />
          </div>
        ) : (
          <>
        <div className="text-center space-y-2 pt-1">
          <div className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-gradient-to-br from-[#8B1E3F] to-[#D97706] text-white shadow-sm mx-auto">
            <Sparkles className="w-5 h-5" />
          </div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#8B1E3F]">
            Welcome to SwaraEthnics
          </h2>
          <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
            Sign in to track orders, save favourites, and get early access to new festive drops.
          </p>
        </div>

        {unverifiedEmail && (
          <div className="rounded-2xl bg-[#FCE4EC] border border-[#EFA4BC] p-3 text-xs text-[#8B1E3F] space-y-2">
            <p className="font-semibold">
              Please verify your email address before logging in.
            </p>
            <button
              type="button"
              onClick={handleOpenOtp}
              className="inline-flex items-center justify-center px-3.5 py-1.5 rounded-full bg-[#8B1E3F] text-white font-bold hover:bg-[#6E1631] transition"
            >
              Verify Email &amp; Resend OTP
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              Email Address
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="priya@example.com"
              className="w-full px-3.5 py-2.5 text-sm bg-white border border-stone-200 rounded-xl focus:outline-none focus:border-[#8B1E3F]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              Password
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-3.5 pr-10 py-2.5 text-sm bg-white border border-stone-200 rounded-xl focus:outline-none focus:border-[#8B1E3F]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-[#8B1E3F] transition-colors"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] disabled:bg-stone-400 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors shadow-sm"
          >
            <LogIn className="w-4 h-4" />
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <GoogleAuthButton
          onSuccess={(loggedIn) => {
            showToast(`Welcome back, ${loggedIn.name}!`);
            closeModal();
          }}
        />

        <div className="text-center space-y-2.5 pt-1">
          <p className="text-sm text-stone-600">
            New to SwaraEthnics?{' '}
            <Link
              to="/register"
              onClick={closeModal}
              className="font-semibold text-[#8B1E3F] hover:underline"
            >
              Create an account
            </Link>
          </p>
          <button
            type="button"
            onClick={closeModal}
            className="text-xs font-medium text-stone-500 hover:text-[#8B1E3F] underline underline-offset-2 transition-colors"
          >
            Continue browsing as Guest
          </button>
        </div>
          </>
        )}
      </div>
    </div>
      )}

      <TermsPopupModal
        isOpen={!isOpen && termsModalOpen && !isExcludedRoute}
        policy={publishedPolicy}
      />
    </>
  );
}
