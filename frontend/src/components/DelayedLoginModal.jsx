import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { X, Sparkles, LogIn, Mail, Lock, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useTerms } from '../context/TermsContext';
import { getErrorMessage } from '../utils/api';
import GoogleAuthButton from './GoogleAuthButton';
import TermsPopupModal from './TermsPopupModal';

const LOGIN_SESSION_KEY = 'swara_login_popup_seen';
const TERMS_SESSION_KEY = 'swara_terms_popup_seen';

export default function DelayedLoginModal() {
  const { isAuthenticated, login, loading } = useAuth();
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
  const [errorMsg, setErrorMsg] = useState('');

  const termsTimerRef = useRef(null);
  const loginTimerRef = useRef(null);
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

  const clearLoginTimer = () => {
    if (loginTimerRef.current) {
      clearTimeout(loginTimerRef.current);
      loginTimerRef.current = null;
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

  // Dedicated 10-second timer for guest login popup (independent of TermsContext loading)
  useEffect(() => {
    if (isExcludedRoute || isAuthenticated) {
      setIsOpen(false);
      clearLoginTimer();
      return undefined;
    }

    let loginAlreadySeen = false;
    try {
      loginAlreadySeen = sessionStorage.getItem(LOGIN_SESSION_KEY) === 'true';
    } catch {
      loginAlreadySeen = false;
    }

    if (loginAlreadySeen || isOpen || loginTimerRef.current) {
      return undefined;
    }

    loginTimerRef.current = setTimeout(() => {
      loginTimerRef.current = null;
      setIsOpen(true);
    }, 10000);

    return () => {
      clearLoginTimer();
    };
  }, [isAuthenticated, isExcludedRoute, isOpen]);

  // Separate effect for Terms & Conditions popup handoff
  useEffect(() => {
    if (isExcludedRoute) {
      closeTermsModal();
      clearTermsTimer();
      return undefined;
    }

    if (isAuthenticated) {
      if (policyLoaded && !hasAcceptedLatest) {
        scheduleTermsPopup(5000);
      } else if (hasAcceptedLatest) {
        clearTermsTimer();
      }
      return () => clearTermsTimer();
    }

    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, isExcludedRoute, hasAcceptedLatest, policyLoaded]);

  useEffect(() => {
    return () => {
      clearLoginTimer();
      clearTermsTimer();
    };
  }, []);

  const closeModal = () => {
    try {
      sessionStorage.setItem(LOGIN_SESSION_KEY, 'true');
    } catch {
      // ignore storage errors
    }
    setPassword('');
    setErrorMsg('');
    setIsOpen(false);
    if (!isExcludedRoute) {
      scheduleTermsPopup(5000);
    }
  };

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

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      const loggedIn = await login(email.trim(), password);
      showToast(`Welcome back, ${loggedIn.name}!`);
      closeModal();
    } catch (err) {
      const msg = getErrorMessage(err, 'Invalid email or password');
      setErrorMsg(msg);
      showToast(msg, 'error');
    }
  };

  return (
    <>
      {isOpen && !isAuthenticated && !isExcludedRoute && (
        <aside
          role="dialog"
          aria-label="Sign in to Swara Ethnics"
          className="fixed bottom-4 left-3 sm:bottom-5 sm:left-5 z-50 w-[calc(100vw-24px)] max-w-[320px] sm:w-[295px] sm:max-w-[300px] rounded-2xl bg-[#FFF8ED] text-[#32121D] border border-[#D6A33A]/60 shadow-[0_20px_50px_-12px_rgba(74,13,32,0.4)] overflow-hidden"
        >
          <div
            aria-hidden="true"
            className="h-1 w-full bg-gradient-to-r from-[#4A0D20] via-[#D6A33A] to-[#922448]"
          />

          {/* Subtle bottom-corner ethnic motif */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-8 -right-8 w-24 h-24 rounded-full bg-gradient-to-tl from-[#D6A33A]/20 to-transparent"
          />

          <div className="relative px-3.5 py-3.5 space-y-2.5">
            <button
              type="button"
              onClick={closeModal}
              aria-label="Close login popup"
              className="absolute top-2.5 right-2.5 p-1 rounded-full text-[#6B3A4B] hover:text-[#4A0D20] hover:bg-[#D6A33A]/15 transition-colors"
            >
              <X className="w-4 h-4" />
            </button>

            {/* Logo + Heading */}
            <div className="space-y-1 pr-6">
              <div className="inline-flex items-center gap-1.5">
                <span className="w-6 h-6 rounded-lg bg-gradient-to-br from-[#4A0D20] via-[#922448] to-[#D6A33A] text-[#FFF8ED] flex items-center justify-center shadow-xs">
                  <Sparkles className="w-3.5 h-3.5" />
                </span>
                <span className="font-display text-xs font-bold tracking-wide text-[#922448]">
                  Swara Ethnics
                </span>
              </div>
              <h2 className="font-display text-lg font-bold text-[#4A0D20] leading-tight">
                Welcome Back!
              </h2>
              <p className="text-[11px] text-[#6B3A4B] leading-snug">
                Sign in to continue shopping with Swara Ethnics.
              </p>
            </div>

            {/* Compact Login Form */}
            <form onSubmit={handleSubmit} className="space-y-2">
              <div className="relative">
                <Mail className="w-3.5 h-3.5 text-[#922448]/70 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Email address"
                  aria-label="Email address"
                  className="w-full h-9 pl-9 pr-3 text-xs bg-white border border-[#D6A33A]/50 text-[#32121D] placeholder:text-stone-400 rounded-xl focus:outline-none focus:border-[#922448] focus:ring-2 focus:ring-[#922448]/15"
                />
              </div>

              <div className="relative">
                <Lock className="w-3.5 h-3.5 text-[#922448]/70 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password"
                  aria-label="Password"
                  className="w-full h-9 pl-9 pr-8 text-xs bg-white border border-[#D6A33A]/50 text-[#32121D] placeholder:text-stone-400 rounded-xl focus:outline-none focus:border-[#922448] focus:ring-2 focus:ring-[#922448]/15"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-[#922448]"
                >
                  {showPassword ? (
                    <EyeOff className="w-3.5 h-3.5" />
                  ) : (
                    <Eye className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>

              {errorMsg && (
                <p className="text-[11px] text-rose-800 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5 text-center">
                  {errorMsg}
                </p>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2 px-4 rounded-full bg-gradient-to-r from-[#4A0D20] via-[#7A1B39] to-[#922448] hover:from-[#5C1129] hover:to-[#A6264C] disabled:opacity-60 text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5 transition-all shadow-md"
              >
                <LogIn className="w-3.5 h-3.5" />
                {loading ? 'Signing in...' : 'Login'}
              </button>
            </form>

            {/* Google Sign-In (includes OR divider) */}
            <GoogleAuthButton
              buttonWidth={256}
              onSuccess={(loggedIn) => {
                showToast(`Welcome to SwaraEthnics, ${loggedIn.name}!`);
                closeModal();
              }}
            />

            {/* Footer */}
            <p className="text-center text-[11px] text-[#6B3A4B] pt-0.5">
              Don&apos;t have an account?{' '}
              <Link
                to="/register"
                onClick={closeModal}
                className="font-semibold text-[#922448] hover:text-[#B45309] hover:underline"
              >
                Create Account
              </Link>
            </p>
          </div>
        </aside>
      )}

      <TermsPopupModal
        isOpen={!isOpen && termsModalOpen && !isExcludedRoute}
        policy={publishedPolicy}
      />
    </>
  );
}
