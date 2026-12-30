import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LogIn,
  Eye,
  EyeOff,
  Mail,
  Lock,
  MailCheck,
  KeyRound,
  RefreshCw,
  ArrowLeft,
  CheckCircle2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import api, { getErrorMessage } from '../utils/api';
import AuthSplitLayout from '../components/AuthSplitLayout';
import GoogleAuthButton from '../components/GoogleAuthButton';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function LoginPage() {
  const { login, isAuthenticated, isAdmin, loading } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const rawFrom = location.state?.from || '/';
  const redirectTo =
    rawFrom === '/login' || rawFrom === '/register' || rawFrom.startsWith('/admin')
      ? '/'
      : rawFrom;

  // step: 'login' | 'forgot_email' | 'forgot_otp' | 'forgot_reset'
  const [step, setStep] = useState('login');

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [infoMsg, setInfoMsg] = useState('');

  // Customer Forgot/Reset OTP state
  const [resetEmail, setResetEmail] = useState('');
  const [otp, setOtp] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (isAuthenticated) {
      navigate(isAdmin ? '/admin/dashboard' : redirectTo, { replace: true });
    }
  }, [isAuthenticated, isAdmin, navigate, redirectTo]);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setInfoMsg('');
    try {
      const loggedIn = await login(email.trim(), password);
      showToast(`Welcome back, ${loggedIn.name}!`);
      if (loggedIn.role === 'admin') {
        navigate('/admin/dashboard', { replace: true });
      } else {
        navigate(redirectTo, { replace: true });
      }
    } catch (err) {
      const msg = getErrorMessage(err, 'Invalid email or password');
      setErrorMsg(msg);
      showToast(msg, 'error');
    }
  };

  const handleSendResetOtp = async (e) => {
    if (e) e.preventDefault();
    const target = resetEmail.trim().toLowerCase();
    if (!EMAIL_REGEX.test(target)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (cooldown > 0 || busy) return;

    setBusy(true);
    setErrorMsg('');
    setInfoMsg('');
    try {
      const { data } = await api.post('/auth/forgot-password', { email: target });
      setCooldown(Number(data?.resendCooldownSeconds) || 60);
      setInfoMsg(
        data?.message ||
          'If an active customer account exists for this email, a 6-digit reset OTP has been sent.'
      );
      setStep('forgot_otp');
      showToast('Reset OTP sent if your account exists.');
    } catch (err) {
      const retry =
        Number(err?.response?.data?.retryAfterSeconds) ||
        Number(err?.response?.headers?.['retry-after']);
      if (retry > 0) setCooldown((prev) => Math.max(prev, retry));
      const msg = getErrorMessage(err, 'Unable to send reset OTP right now');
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
      const { data } = await api.post('/auth/verify-reset-otp', {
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

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (newPassword.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMsg('New Password and Confirm Password do not match.');
      return;
    }

    setBusy(true);
    try {
      const targetEmail = resetEmail.trim().toLowerCase();
      const { data } = await api.post('/auth/reset-password', {
        email: targetEmail,
        resetToken,
        newPassword,
        confirmPassword,
      });
      showToast(data?.message || 'Password reset successfully!');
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

  return (
    <AuthSplitLayout>
      {step === 'forgot_email' && (
        <div className="space-y-5">
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
              Forgot Password
            </h1>
            <p className="text-xs sm:text-sm text-stone-300">
              Enter your registered email to receive a 6-digit password reset OTP.
            </p>
          </div>

          <form onSubmit={handleSendResetOtp} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-stone-200 mb-1">
                Registered Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="priya@example.com"
                  className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-[#231D21] border border-stone-700 text-white placeholder:text-stone-500 rounded-xl focus:outline-none focus:border-[#FBBF24]"
                />
              </div>
            </div>

            {errorMsg && (
              <p className="text-xs text-rose-200 bg-rose-950/60 border border-rose-500/40 rounded-xl px-3 py-2 text-center">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-3 rounded-full bg-gradient-to-r from-[#8B1E3F] to-[#A6264C] hover:from-[#9F2449] hover:to-[#B82D57] disabled:opacity-60 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-all shadow-lg"
            >
              <MailCheck className="w-4 h-4" />
              {busy ? 'Sending OTP...' : 'Send Reset OTP'}
            </button>
          </form>

          <button
            type="button"
            onClick={() => {
              setStep('login');
              setErrorMsg('');
            }}
            className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-stone-300 hover:text-[#FBBF24]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Login
          </button>
        </div>
      )}

      {step === 'forgot_otp' && (
        <div className="space-y-5">
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
              Verify Reset OTP
            </h1>
            <p className="text-xs sm:text-sm text-stone-300">
              Enter the 6-digit code sent to <strong className="text-[#FBBF24]">{resetEmail}</strong>
            </p>
          </div>

          {infoMsg && (
            <p className="text-xs text-amber-100 bg-[#231D21] border border-[#FBBF24]/40 rounded-xl px-3 py-2 text-center">
              {infoMsg}
            </p>
          )}

          <form onSubmit={handleVerifyResetOtp} className="space-y-4">
            <input
              type="text"
              inputMode="numeric"
              maxLength={6}
              required
              value={otp}
              onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="123456"
              className="w-full px-4 py-3 text-center text-xl font-mono tracking-widest bg-[#231D21] border border-stone-700 text-white rounded-xl focus:outline-none focus:border-[#FBBF24]"
            />

            {errorMsg && (
              <p className="text-xs text-rose-200 bg-rose-950/60 border border-rose-500/40 rounded-xl px-3 py-2 text-center">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={busy || otp.length !== 6}
              className="w-full py-3 rounded-full bg-gradient-to-r from-[#8B1E3F] to-[#A6264C] hover:from-[#9F2449] hover:to-[#B82D57] disabled:opacity-60 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-all shadow-lg"
            >
              <KeyRound className="w-4 h-4" />
              {busy ? 'Verifying...' : 'Verify OTP'}
            </button>
          </form>

          <div className="flex items-center justify-between text-xs text-stone-300">
            <button
              type="button"
              onClick={() => handleSendResetOtp()}
              disabled={cooldown > 0 || busy}
              className="inline-flex items-center gap-1 font-semibold text-[#FBBF24] hover:underline disabled:text-stone-500 disabled:no-underline"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
              {cooldown > 0 ? `Resend OTP in ${cooldown}s` : 'Resend OTP'}
            </button>
            <button
              type="button"
              onClick={() => {
                setStep('forgot_email');
                setOtp('');
                setErrorMsg('');
              }}
              className="text-stone-400 hover:text-white"
            >
              Change Email
            </button>
          </div>
        </div>
      )}

      {step === 'forgot_reset' && (
        <div className="space-y-5">
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
              Set New Password
            </h1>
            <p className="text-xs sm:text-sm text-stone-300">
              Create a new password for <strong className="text-[#FBBF24]">{resetEmail}</strong>.
            </p>
          </div>

          <form onSubmit={handleResetPassword} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-stone-200 mb-1">
                New Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showNewPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full pl-10 pr-10 py-2.5 text-sm bg-[#231D21] border border-stone-700 text-white placeholder:text-stone-500 rounded-xl focus:outline-none focus:border-[#FBBF24]"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPassword((p) => !p)}
                  aria-label="Toggle new password"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-[#FBBF24]"
                >
                  {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-200 mb-1">
                Confirm New Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  className="w-full pl-10 pr-10 py-2.5 text-sm bg-[#231D21] border border-stone-700 text-white placeholder:text-stone-500 rounded-xl focus:outline-none focus:border-[#FBBF24]"
                />
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((p) => !p)}
                  aria-label="Toggle confirm password"
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-[#FBBF24]"
                >
                  {showConfirmPassword ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>

            {errorMsg && (
              <p className="text-xs text-rose-200 bg-rose-950/60 border border-rose-500/40 rounded-xl px-3 py-2 text-center">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-3 rounded-full bg-gradient-to-r from-[#8B1E3F] to-[#A6264C] hover:from-[#9F2449] hover:to-[#B82D57] disabled:opacity-60 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-all shadow-lg"
            >
              <CheckCircle2 className="w-4 h-4" />
              {busy ? 'Updating Password...' : 'Reset Password'}
            </button>
          </form>
        </div>
      )}

      {step === 'login' && (
      <div className="space-y-5">
        <div className="space-y-1.5">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
            Welcome Back!
          </h1>
          <p className="text-xs sm:text-sm text-stone-300">
            Sign in to continue shopping with Swara Ethnics.
          </p>
        </div>

        {infoMsg && (
          <p className="text-xs text-emerald-200 bg-emerald-950/50 border border-emerald-500/40 rounded-xl px-3 py-2 text-center">
            {infoMsg}
          </p>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-stone-200 mb-1">
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="priya@example.com"
                className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-[#231D21] border border-stone-700 text-white placeholder:text-stone-500 rounded-xl focus:outline-none focus:border-[#FBBF24]"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-semibold text-stone-200">
                Password
              </label>
              <button
                type="button"
                onClick={() => {
                  setResetEmail(email.trim());
                  setErrorMsg('');
                  setInfoMsg('');
                  setStep('forgot_email');
                }}
                className="text-[11px] font-medium text-[#FBBF24] hover:underline"
              >
                Forgot Password?
              </button>
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-10 pr-10 py-2.5 text-sm bg-[#231D21] border border-stone-700 text-white placeholder:text-stone-500 rounded-xl focus:outline-none focus:border-[#FBBF24]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-[#FBBF24]"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {errorMsg && (
            <p className="text-xs text-rose-200 bg-rose-950/60 border border-rose-500/40 rounded-xl px-3 py-2 text-center">
              {errorMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-full bg-gradient-to-r from-[#8B1E3F] to-[#A6264C] hover:from-[#9F2449] hover:to-[#B82D57] disabled:opacity-60 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-all shadow-lg"
          >
            <LogIn className="w-4 h-4" />
            {loading ? 'Signing in...' : 'Login'}
          </button>
        </form>

        <GoogleAuthButton
          onSuccess={(loggedIn) => {
            showToast(`Welcome to SwaraEthnics, ${loggedIn.name}!`);
            navigate(redirectTo, { replace: true });
          }}
        />

        <p className="text-center text-xs sm:text-sm text-stone-300 pt-1">
          Don&apos;t have an account?{' '}
          <Link to="/register" className="font-semibold text-[#FBBF24] hover:underline">
            Create Account
          </Link>
        </p>
      </div>
      )}
    </AuthSplitLayout>
  );
}
