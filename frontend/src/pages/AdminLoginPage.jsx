import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  LogIn,
  Eye,
  EyeOff,
  MailCheck,
  KeyRound,
  RefreshCw,
  ArrowLeft,
  CheckCircle2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import api, { getErrorMessage } from '../utils/api';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const getPasswordChecks = (pw) => ({
  length: pw.length >= 8,
  upper: /[A-Z]/.test(pw),
  lower: /[a-z]/.test(pw),
  number: /\d/.test(pw),
  special: /[^A-Za-z0-9]/.test(pw),
});

export default function AdminLoginPage() {
  const { adminLogin, user, isAuthenticated, isAdmin, loading, sessionReady } = useAuth();
  const resolvedIsAdmin = typeof isAdmin === 'boolean' ? isAdmin : user?.role === 'admin';
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const rawFrom =
    location.state?.from ||
    new URLSearchParams(location.search).get('redirect') ||
    '/admin/dashboard';
  const redirectTo =
    rawFrom.startsWith('/admin') && rawFrom !== '/admin/login'
      ? rawFrom
      : '/admin/dashboard';

  // step: 'login' | 'forgot_email' | 'forgot_otp' | 'forgot_reset'
  const [step, setStep] = useState('login');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Forgot/Reset OTP state
  const [resetEmail, setResetEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [busy, setBusy] = useState(false);
  const [infoMsg, setInfoMsg] = useState('');

  useEffect(() => {
    if (!sessionReady || !isAuthenticated || !resolvedIsAdmin) return;
    navigate(redirectTo, { replace: true });
  }, [sessionReady, isAuthenticated, resolvedIsAdmin, navigate, redirectTo]);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      const loggedIn = await adminLogin(email, password);
      showToast(`Welcome back, ${loggedIn.name}!`);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      const msg = getErrorMessage(err, 'Invalid admin credentials');
      setErrorMsg(msg);
      showToast(msg, 'error');
    }
  };

  const handleSendResetOtp = async (e) => {
    if (e) e.preventDefault();
    const target = resetEmail.trim().toLowerCase();
    if (!EMAIL_REGEX.test(target)) {
      setErrorMsg('Please enter a valid admin email address.');
      return;
    }
    if (cooldown > 0 || busy) return;

    setBusy(true);
    setErrorMsg('');
    setInfoMsg('');
    try {
      const { data } = await api.post('/auth/admin/forgot-password', { email: target });
      setCooldown(Number(data?.resendCooldownSeconds) || 60);
      setInfoMsg(
        data?.message ||
          'If an active admin account exists for this email, a 6-digit reset OTP has been sent.'
      );
      setStep('forgot_otp');
      showToast('Reset code sent if admin account exists.');
    } catch (err) {
      const retry =
        Number(err?.response?.data?.retryAfterSeconds) ||
        Number(err?.response?.headers?.['retry-after']);
      if (retry > 0) setCooldown((prev) => Math.max(prev, retry));
      const msg = getErrorMessage(err, 'Unable to process password reset request');
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyResetOtp = async (e) => {
    e.preventDefault();
    const cleanedOtp = otp.replace(/\D/g, '').slice(0, 6);
    if (cleanedOtp.length !== 6) {
      setErrorMsg('Please enter the 6-digit OTP code.');
      return;
    }

    setBusy(true);
    setErrorMsg('');
    try {
      const { data } = await api.post('/auth/admin/verify-reset-otp', {
        email: resetEmail.trim().toLowerCase(),
        otp: cleanedOtp,
      });
      setResetToken(data?.resetToken || '');
      setInfoMsg(data?.message || 'OTP verified. Please set your new password.');
      setStep('forgot_reset');
      showToast('OTP verified!');
    } catch (err) {
      const msg = getErrorMessage(err, 'Invalid or expired OTP');
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setBusy(false);
    }
  };

  const pwChecks = getPasswordChecks(newPassword);
  const isStrongPw = Object.values(pwChecks).every(Boolean);

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (!isStrongPw) {
      setErrorMsg(
        'Password must be at least 8 characters with uppercase, lowercase, number, and special character.'
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('New Password and Confirm Password do not match.');
      return;
    }

    setBusy(true);
    try {
      const targetEmail = resetEmail.trim().toLowerCase();
      const { data } = await api.post('/auth/admin/reset-password', {
        email: targetEmail,
        resetToken,
        newPassword,
        confirmPassword,
      });
      showToast(data?.message || 'Admin password reset successfully!');
      setEmail(targetEmail);
      setPassword('');
      setOtp('');
      setResetToken('');
      setNewPassword('');
      setConfirmPassword('');
      setInfoMsg('Password updated successfully. Please sign in with your new password.');
      setStep('login');
    } catch (err) {
      const msg = getErrorMessage(err, 'Unable to reset password');
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setBusy(false);
    }
  };

  if (!sessionReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF8F5]">
        <div className="w-8 h-8 rounded-full border-2 border-[#8B1E3F] border-t-transparent animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#FAF8F5] px-4 py-12">
      <div className="max-w-md w-full bg-white rounded-3xl p-6 sm:p-8 border border-amber-200 shadow-lg space-y-6">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-gradient-to-br from-[#8B1E3F] to-[#6E1631] text-[#FCE4EC] shadow-sm mx-auto">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <p className="text-[11px] font-bold uppercase tracking-widest text-amber-700">
            Swara Ethnics Admin Portal
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#8B1E3F]">
            {step === 'login'
              ? 'Admin Sign In'
              : step === 'forgot_email'
              ? 'Forgot Admin Password'
              : step === 'forgot_otp'
              ? 'Verify Reset OTP'
              : 'Set New Password'}
          </h1>
          <p className="text-xs sm:text-sm text-stone-600">
            {step === 'login'
              ? 'Authorized store administrators only'
              : step === 'forgot_email'
              ? 'Enter your registered admin email to receive a 6-digit OTP'
              : step === 'forgot_otp'
              ? `Enter the 6-digit code sent to ${resetEmail.trim().toLowerCase()}`
              : 'Create a strong new password for your admin account'}
          </p>
        </div>

        {infoMsg && (
          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-800 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>{infoMsg}</span>
          </div>
        )}

        {step === 'login' && (
          <form onSubmit={handleLoginSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Admin Email
              </label>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@swaraethnics.com"
                className="w-full px-3.5 py-2.5 text-sm border border-stone-200 rounded-xl focus:outline-none focus:border-[#8B1E3F]"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-stone-700">
                  Admin Password
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg('');
                    setInfoMsg('');
                    setResetEmail(email.trim());
                    setStep('forgot_email');
                  }}
                  className="text-xs font-semibold text-[#8B1E3F] hover:underline"
                >
                  Forgot Password?
                </button>
              </div>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-3.5 pr-10 py-2.5 text-sm border border-stone-200 rounded-xl focus:outline-none focus:border-[#8B1E3F]"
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

            {errorMsg && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2 text-center">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] disabled:bg-stone-400 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors"
            >
              <LogIn className="w-4 h-4" />
              {loading ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        )}

        {step === 'forgot_email' && (
          <form onSubmit={handleSendResetOtp} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Registered Admin Email
              </label>
              <input
                type="email"
                required
                value={resetEmail}
                onChange={(e) => setResetEmail(e.target.value)}
                placeholder="admin@swaraethnics.com"
                className="w-full px-3.5 py-2.5 text-sm border border-stone-200 rounded-xl focus:outline-none focus:border-[#8B1E3F]"
              />
            </div>

            {errorMsg && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2 text-center">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-3 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] disabled:bg-stone-400 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors"
            >
              <MailCheck className="w-4 h-4" />
              {busy ? 'Sending OTP...' : 'Send Reset OTP'}
            </button>

            <button
              type="button"
              onClick={() => {
                setErrorMsg('');
                setInfoMsg('');
                setStep('login');
              }}
              className="w-full text-xs font-semibold text-stone-500 hover:text-[#8B1E3F] inline-flex items-center justify-center gap-1"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Admin Sign In
            </button>
          </form>
        )}

        {step === 'forgot_otp' && (
          <form onSubmit={handleVerifyResetOtp} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                6-Digit OTP Code (valid for 5 minutes)
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                required
                value={otp}
                onChange={(e) => {
                  setOtp(e.target.value.replace(/\D/g, '').slice(0, 6));
                  setErrorMsg('');
                }}
                placeholder="123456"
                className="w-full px-3.5 py-2.5 text-center text-lg font-mono tracking-widest border border-stone-200 rounded-xl focus:outline-none focus:border-[#8B1E3F]"
              />
            </div>

            {errorMsg && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2 text-center">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={busy || otp.length !== 6}
              className="w-full py-3 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] disabled:bg-stone-300 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors"
            >
              <ShieldCheck className="w-4 h-4" />
              {busy ? 'Verifying...' : 'Verify OTP'}
            </button>

            <div className="flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => handleSendResetOtp()}
                disabled={cooldown > 0 || busy}
                className="inline-flex items-center gap-1 font-semibold text-[#8B1E3F] hover:underline disabled:text-stone-400 disabled:no-underline"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
                {cooldown > 0 ? `Resend OTP in ${cooldown}s` : 'Resend OTP'}
              </button>

              <button
                type="button"
                onClick={() => {
                  setErrorMsg('');
                  setStep('forgot_email');
                }}
                className="text-stone-500 hover:text-[#8B1E3F]"
              >
                Change email
              </button>
            </div>
          </form>
        )}

        {step === 'forgot_reset' && (
          <form onSubmit={handleResetPassword} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                New Password
              </label>
              <div className="relative">
                <input
                  type={showNewPassword ? 'text' : 'password'}
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-3.5 pr-10 py-2.5 text-sm border border-stone-200 rounded-xl focus:outline-none focus:border-[#8B1E3F]"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((prev) => !prev)}
                  aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-[#8B1E3F]"
                >
                  {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              <ul className="mt-2 grid grid-cols-2 gap-1 text-[11px] text-stone-500">
                <li className={pwChecks.length ? 'text-emerald-700 font-semibold' : ''}>
                  • 8+ characters
                </li>
                <li className={pwChecks.upper ? 'text-emerald-700 font-semibold' : ''}>
                  • Uppercase (A–Z)
                </li>
                <li className={pwChecks.lower ? 'text-emerald-700 font-semibold' : ''}>
                  • Lowercase (a–z)
                </li>
                <li className={pwChecks.number ? 'text-emerald-700 font-semibold' : ''}>
                  • Number (0–9)
                </li>
                <li className={pwChecks.special ? 'text-emerald-700 font-semibold' : ''}>
                  • Special char (!@#$)
                </li>
              </ul>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Confirm New Password
              </label>
              <div className="relative">
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-3.5 pr-10 py-2.5 text-sm border border-stone-200 rounded-xl focus:outline-none focus:border-[#8B1E3F]"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  aria-label={showConfirmPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-[#8B1E3F]"
                >
                  {showConfirmPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
              {confirmPassword && newPassword !== confirmPassword && (
                <p className="text-[11px] text-red-600 mt-1">
                  Passwords do not match.
                </p>
              )}
            </div>

            {errorMsg && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2 text-center">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={busy || !isStrongPw || newPassword !== confirmPassword}
              className="w-full py-3 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] disabled:bg-stone-300 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors"
            >
              <KeyRound className="w-4 h-4" />
              {busy ? 'Resetting Password...' : 'Reset Admin Password'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
