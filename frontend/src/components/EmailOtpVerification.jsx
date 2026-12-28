import { useEffect, useRef, useState } from 'react';
import { MailCheck, RefreshCw, ArrowLeft, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getErrorMessage } from '../utils/api';

const OTP_LENGTH = 6;

export default function EmailOtpVerification({
  email,
  initialCooldown = 45,
  onVerified,
  onBack,
  compact = false,
}) {
  const { verifyEmailOtp, resendEmailOtp, loading } = useAuth();
  const { showToast } = useToast();

  const [digits, setDigits] = useState(Array(OTP_LENGTH).fill(''));
  const [cooldown, setCooldown] = useState(initialCooldown);
  const [resending, setResending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const inputRefs = useRef([]);

  useEffect(() => {
    inputRefs.current[0]?.focus();
  }, []);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  const otpValue = digits.join('');

  const handleChange = (index, rawValue) => {
    const cleaned = String(rawValue || '').replace(/\D/g, '');
    if (!cleaned) {
      const next = [...digits];
      next[index] = '';
      setDigits(next);
      setErrorMsg('');
      return;
    }

    if (cleaned.length > 1) {
      const next = [...digits];
      cleaned
        .slice(0, OTP_LENGTH)
        .split('')
        .forEach((ch, idx) => {
          if (index + idx < OTP_LENGTH) {
            next[index + idx] = ch;
          }
        });
      setDigits(next);
      setErrorMsg('');
      const focusIdx = Math.min(index + cleaned.length, OTP_LENGTH - 1);
      inputRefs.current[focusIdx]?.focus();
      return;
    }

    const next = [...digits];
    next[index] = cleaned;
    setDigits(next);
    setErrorMsg('');
    if (index < OTP_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index, e) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handlePaste = (e) => {
    const pasted = e.clipboardData?.getData('text')?.replace(/\D/g, '') || '';
    if (!pasted) return;
    e.preventDefault();
    const next = Array(OTP_LENGTH)
      .fill('')
      .map((_, i) => pasted[i] || '');
    setDigits(next);
    setErrorMsg('');
    const focusIdx = Math.min(pasted.length, OTP_LENGTH) - 1;
    if (focusIdx >= 0) inputRefs.current[focusIdx]?.focus();
  };

  const handleVerify = async (e) => {
    e.preventDefault();
    if (otpValue.length !== OTP_LENGTH) {
      setErrorMsg('Please enter the complete 6-digit verification code.');
      return;
    }
    setErrorMsg('');
    try {
      const res = await verifyEmailOtp({ email, otp: otpValue });
      showToast(res?.message || 'Email verified successfully! Please sign in.');
      onVerified?.(res);
    } catch (err) {
      const msg = getErrorMessage(err, 'Invalid or expired OTP');
      setErrorMsg(msg);
      showToast(msg, 'error');
    }
  };

  const handleResend = async () => {
    if (cooldown > 0 || resending) return;
    setResending(true);
    setErrorMsg('');
    try {
      const res = await resendEmailOtp(email);
      setCooldown(Number(res?.resendCooldownSeconds) || 45);
      setDigits(Array(OTP_LENGTH).fill(''));
      inputRefs.current[0]?.focus();
      showToast(res?.message || 'A new OTP has been sent to your email.');
    } catch (err) {
      const retry = Number(err?.response?.data?.retryAfterSeconds);
      if (retry > 0) setCooldown(retry);
      const msg = getErrorMessage(err, 'Failed to resend OTP');
      setErrorMsg(msg);
      showToast(msg, 'error');
    } finally {
      setResending(false);
    }
  };

  return (
    <div className={compact ? 'space-y-4' : 'space-y-5'}>
      <div className="text-center space-y-2">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-[#FCE4EC] text-[#8B1E3F] border border-[#EFA4BC] mx-auto">
          <MailCheck className="w-6 h-6" />
        </div>
        <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#8B1E3F]">
          Verify Your Email
        </h2>
        <p className="text-xs sm:text-sm text-stone-600 leading-relaxed">
          We sent a 6-digit verification code to{' '}
          <strong className="text-stone-900 break-all">{email}</strong>.
          <span className="block text-[11px] text-stone-500 mt-1">
            Code expires in 5 minutes.
          </span>
        </p>
      </div>

      <form onSubmit={handleVerify} className="space-y-4">
        <div
          className="flex items-center justify-center gap-2 sm:gap-2.5"
          onPaste={handlePaste}
        >
          {digits.map((digit, idx) => (
            <input
              key={idx}
              ref={(el) => {
                inputRefs.current[idx] = el;
              }}
              type="text"
              inputMode="numeric"
              autoComplete={idx === 0 ? 'one-time-code' : 'off'}
              maxLength={6}
              value={digit}
              onChange={(e) => handleChange(idx, e.target.value)}
              onKeyDown={(e) => handleKeyDown(idx, e)}
              aria-label={`OTP digit ${idx + 1}`}
              className="w-10 h-12 sm:w-12 sm:h-13 text-center text-lg sm:text-xl font-bold text-[#8B1E3F] bg-[#FAF8F5] border border-stone-300 rounded-xl focus:outline-none focus:border-[#8B1E3F] focus:ring-2 focus:ring-[#8B1E3F]/20 transition"
            />
          ))}
        </div>

        {errorMsg && (
          <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2 text-center">
            {errorMsg}
          </p>
        )}

        <button
          type="submit"
          disabled={loading || otpValue.length !== OTP_LENGTH}
          className="w-full py-3 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] disabled:bg-stone-300 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors"
        >
          <ShieldCheck className="w-4 h-4" />
          {loading ? 'Verifying...' : 'Verify & Continue'}
        </button>
      </form>

      <div className="flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-stone-600 pt-1">
        <button
          type="button"
          onClick={handleResend}
          disabled={cooldown > 0 || resending}
          className="inline-flex items-center gap-1.5 font-semibold text-[#8B1E3F] hover:underline disabled:text-stone-400 disabled:no-underline"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${resending ? 'animate-spin' : ''}`} />
          {cooldown > 0
            ? `Resend OTP in ${cooldown}s`
            : resending
            ? 'Sending OTP...'
            : 'Resend OTP'}
        </button>

        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1 text-stone-500 hover:text-[#8B1E3F]"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Change email
          </button>
        )}
      </div>
    </div>
  );
}
