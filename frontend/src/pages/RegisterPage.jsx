import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  UserPlus,
  Eye,
  EyeOff,
  MailCheck,
  CheckCircle2,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getErrorMessage } from '../utils/api';
import { sanitizePhoneInput } from '../utils/formatters';
import GoogleAuthButton from '../components/GoogleAuthButton';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function RegisterPage() {
  const {
    sendRegistrationOtp,
    verifyRegistrationOtp,
    register,
    loading,
  } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);

  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
  });

  // Inline email OTP verification state
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpMessage, setOtpMessage] = useState('');
  const [otpError, setOtpError] = useState('');
  const [cooldown, setCooldown] = useState(0);
  const [emailVerified, setEmailVerified] = useState(false);
  const [verifiedEmailAddress, setVerifiedEmailAddress] = useState('');
  const [verificationToken, setVerificationToken] = useState('');

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const normalizedEmail = form.email.trim().toLowerCase();
  const isEmailValid = EMAIL_REGEX.test(normalizedEmail);
  const isPhoneValid = /^\d{10}$/.test(form.phone.trim());
  const isPasswordValid = form.password.length >= 6;
  const passwordsMatch =
    form.confirmPassword.length > 0 && form.password === form.confirmPassword;
  const canCreateAccount =
    Boolean(form.name.trim()) &&
    isEmailValid &&
    emailVerified &&
    verifiedEmailAddress === normalizedEmail &&
    Boolean(verificationToken) &&
    isPhoneValid &&
    isPasswordValid &&
    passwordsMatch &&
    !loading;

  const handleEmailChange = (value) => {
    setForm((prev) => ({ ...prev, email: value }));
    const nextNormalized = value.trim().toLowerCase();
    if (nextNormalized !== verifiedEmailAddress) {
      if (emailVerified || otpSent || verificationToken) {
        setEmailVerified(false);
        setVerifiedEmailAddress('');
        setVerificationToken('');
        setOtpSent(false);
        setOtpCode('');
        setOtpMessage('');
        setOtpError('');
      }
    }
  };

  const handleSendOtp = async () => {
    if (!isEmailValid) {
      const msg = 'Please enter a valid email address first.';
      setOtpError(msg);
      showToast(msg, 'error');
      return;
    }
    if (cooldown > 0 || sendingOtp) return;

    setSendingOtp(true);
    setOtpError('');
    try {
      const res = await sendRegistrationOtp({
        email: normalizedEmail,
        name: form.name.trim(),
      });
      setOtpSent(true);
      setCooldown(Number(res?.resendCooldownSeconds) || 45);
      setOtpMessage(res?.message || "We've sent a verification code to your email.");
      showToast(res?.message || "We've sent a verification code to your email.");
    } catch (err) {
      const status = err?.response?.status;
      const retryFromBody = Number(err?.response?.data?.retryAfterSeconds);
      const retryFromHeader = Number(err?.response?.headers?.['retry-after']);
      const retry = retryFromBody > 0 ? retryFromBody : retryFromHeader;
      if (retry > 0) {
        setCooldown((prev) => Math.max(prev, retry));
      }
      const msg =
        status === 429
          ? err?.response?.data?.message ||
            `Too many verification requests. Please wait ${retry || 45} seconds before trying again.`
          : getErrorMessage(err, 'Failed to send verification code');
      setOtpError(msg);
      showToast(msg, 'error');
    } finally {
      setSendingOtp(false);
    }
  };

  const handleVerifyOtp = async () => {
    const cleaned = otpCode.replace(/\D/g, '').slice(0, 6);
    if (cleaned.length !== 6) {
      const msg = 'Please enter the 6-digit OTP sent to your email.';
      setOtpError(msg);
      return;
    }

    setVerifyingOtp(true);
    setOtpError('');
    try {
      const res = await verifyRegistrationOtp({
        email: normalizedEmail,
        otp: cleaned,
      });
      setEmailVerified(true);
      setVerifiedEmailAddress(res?.email || normalizedEmail);
      setVerificationToken(res?.verificationToken || '');
      setOtpMessage('Email verified successfully!');
      showToast(res?.message || 'Email verified successfully!');
    } catch (err) {
      const msg = getErrorMessage(err, 'Invalid or expired verification code');
      setOtpError(msg);
      showToast(msg, 'error');
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!emailVerified || !verificationToken || verifiedEmailAddress !== normalizedEmail) {
      showToast('Please verify your email address with OTP before creating an account.', 'error');
      return;
    }
    if (!passwordsMatch) {
      showToast('Password and Confirm Password do not match.', 'error');
      return;
    }

    try {
      const res = await register({
        name: form.name.trim(),
        email: normalizedEmail,
        phone: form.phone.trim(),
        password: form.password,
        confirmPassword: form.confirmPassword,
        verificationToken,
      });
      showToast(
        res?.message || 'Account created successfully! Please sign in to continue.'
      );
      navigate('/login', {
        state: { registeredEmail: res?.email || normalizedEmail },
      });
    } catch (err) {
      showToast(getErrorMessage(err, 'Registration failed'), 'error');
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-10 sm:py-12">
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-amber-200 shadow-sm space-y-6">
        <div className="text-center">
          <h1 className="font-display text-3xl font-bold text-[#8B1E3F]">
            Create Account
          </h1>
          <p className="text-sm text-stone-600 mt-1">
            Verify your email and complete your festive profile
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Step 1: Personal Details */}
          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              Full Name
            </label>
            <input
              type="text"
              required
              placeholder="Priya Sharma"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full px-3.5 py-2.5 text-sm border border-stone-200 rounded-xl focus:outline-none focus:border-[#8B1E3F]"
            />
          </div>

          <div className="space-y-2.5">
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-semibold text-stone-700">
                  Email Address
                </label>
                {emailVerified && verifiedEmailAddress === normalizedEmail && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                    <CheckCircle2 className="w-3 h-3" />
                    Verified
                  </span>
                )}
              </div>
              <input
                type="email"
                required
                placeholder="priya@example.com"
                value={form.email}
                onChange={(e) => handleEmailChange(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm border border-stone-200 rounded-xl focus:outline-none focus:border-[#8B1E3F]"
              />
            </div>

            {!emailVerified && (
              <button
                type="button"
                onClick={handleSendOtp}
                disabled={sendingOtp || !isEmailValid || cooldown > 0}
                className="w-full py-2.5 px-4 rounded-xl bg-[#FCE4EC] hover:bg-[#F8BBD0]/70 disabled:bg-stone-100 disabled:text-stone-400 text-[#8B1E3F] border border-[#EFA4BC] font-semibold text-xs inline-flex items-center justify-center gap-2 transition-colors"
              >
                <MailCheck className="w-4 h-4 shrink-0" />
                {sendingOtp
                  ? 'Sending Verification Code...'
                  : cooldown > 0
                  ? `Resend OTP in ${cooldown}s`
                  : otpSent
                  ? 'Resend Verification Code'
                  : 'Verify Email'}
              </button>
            )}

            {/* Step 2: Inline Email OTP Verification */}
            {(otpSent || emailVerified) && (
              <div
                className={`rounded-2xl p-3.5 border space-y-2.5 ${
                  emailVerified
                    ? 'bg-emerald-50/70 border-emerald-200'
                    : 'bg-[#FAF8F5] border-amber-200'
                }`}
              >
                {emailVerified ? (
                  <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>
                      Email <strong className="break-all">{verifiedEmailAddress}</strong> is verified.
                    </span>
                  </div>
                ) : (
                  <>
                    <p className="text-xs text-stone-700 font-medium">
                      {otpMessage || "We've sent a verification code to your email."}
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        placeholder="Enter 6-digit OTP"
                        value={otpCode}
                        onChange={(e) => {
                          setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                          setOtpError('');
                        }}
                        className="flex-1 px-3.5 py-2 text-sm font-mono tracking-widest text-center sm:text-left bg-white border border-stone-300 rounded-xl focus:outline-none focus:border-[#8B1E3F]"
                      />
                      <button
                        type="button"
                        onClick={handleVerifyOtp}
                        disabled={verifyingOtp || otpCode.length !== 6}
                        className="px-4 py-2 rounded-xl bg-[#8B1E3F] hover:bg-[#6E1631] disabled:bg-stone-300 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors shrink-0"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        {verifyingOtp ? 'Verifying...' : 'Verify OTP'}
                      </button>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-stone-500">
                      <span>Valid for 5 minutes</span>
                      <button
                        type="button"
                        onClick={handleSendOtp}
                        disabled={cooldown > 0 || sendingOtp}
                        className="inline-flex items-center gap-1 font-semibold text-[#8B1E3F] hover:underline disabled:text-stone-400 disabled:no-underline"
                      >
                        <RefreshCw className={`w-3 h-3 ${sendingOtp ? 'animate-spin' : ''}`} />
                        {cooldown > 0 ? `Resend OTP in ${cooldown}s` : 'Resend OTP'}
                      </button>
                    </div>
                  </>
                )}

                {otpError && (
                  <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5">
                    {otpError}
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Step 3: Remaining Registration Details */}
          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              Mobile Number
            </label>
            <input
              type="tel"
              required
              inputMode="numeric"
              maxLength={10}
              pattern="\d{10}"
              title="Enter a valid 10-digit mobile number"
              placeholder="10-digit mobile number"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: sanitizePhoneInput(e.target.value) })}
              className="w-full px-3.5 py-2.5 text-sm border border-stone-200 rounded-xl focus:outline-none focus:border-[#8B1E3F]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              Password (min 6 characters)
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                placeholder="••••••••"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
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

          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              Confirm Password
            </label>
            <div className="relative">
              <input
                type={showConfirmPassword ? 'text' : 'password'}
                required
                minLength={6}
                placeholder="••••••••"
                value={form.confirmPassword}
                onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
                className="w-full pl-3.5 pr-10 py-2.5 text-sm border border-stone-200 rounded-xl focus:outline-none focus:border-[#8B1E3F]"
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((prev) => !prev)}
                aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-[#8B1E3F] transition-colors"
              >
                {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
            {form.confirmPassword && !passwordsMatch && (
              <p className="text-[11px] text-red-600 mt-1">
                Passwords do not match.
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={!canCreateAccount}
            className="w-full py-3 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] disabled:bg-stone-300 disabled:cursor-not-allowed text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors"
          >
            <UserPlus className="w-4 h-4" />
            {loading ? 'Creating Account...' : 'Create Account'}
          </button>
        </form>

        <GoogleAuthButton
          onSuccess={(loggedIn) => {
            showToast(`Welcome to SwaraEthnics, ${loggedIn.name}!`);
            navigate('/');
          }}
        />

        <p className="text-center text-sm text-stone-600">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-[#8B1E3F] hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
