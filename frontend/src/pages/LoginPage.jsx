import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LogIn, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getErrorMessage } from '../utils/api';
import GoogleAuthButton from '../components/GoogleAuthButton';
import EmailOtpVerification from '../components/EmailOtpVerification';

export default function LoginPage() {
  const { login, resendEmailOtp, loading } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const rawFrom = location.state?.from || '/';
  const redirectTo =
    rawFrom === '/login' || rawFrom === '/register' ? '/' : rawFrom;

  const [email, setEmail] = useState(
    () => location.state?.registeredEmail || location.state?.verifiedEmail || ''
  );
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [unverifiedEmail, setUnverifiedEmail] = useState('');
  const [otpCooldown, setOtpCooldown] = useState(45);
  const [showOtpStep, setShowOtpStep] = useState(false);
  const [justVerified, setJustVerified] = useState(() =>
    Boolean(location.state?.registeredEmail || location.state?.verifiedEmail)
  );

  const handleSubmit = async (e) => {
    e.preventDefault();
    setUnverifiedEmail('');
    try {
      const loggedIn = await login(email, password);
      showToast(`Welcome back, ${loggedIn.name}!`);
      if (loggedIn.role === 'admin' && redirectTo === '/') {
        navigate('/admin');
      } else {
        navigate(redirectTo);
      }
    } catch (err) {
      const data = err?.response?.data;
      if (data?.code === 'EMAIL_NOT_VERIFIED') {
        setUnverifiedEmail(data.email || email.trim().toLowerCase());
      }
      showToast(getErrorMessage(err, 'Invalid credentials'), 'error');
    }
  };

  const handleOpenVerification = async () => {
    const targetEmail = unverifiedEmail || email.trim().toLowerCase();
    if (!targetEmail) return;
    try {
      const res = await resendEmailOtp(targetEmail);
      setOtpCooldown(Number(res?.resendCooldownSeconds) || 45);
      showToast(res?.message || 'Verification OTP sent to your email.');
    } catch (err) {
      const retry = Number(err?.response?.data?.retryAfterSeconds);
      if (retry > 0) setOtpCooldown(retry);
      showToast(getErrorMessage(err, 'Please enter your verification OTP'), 'info');
    }
    setShowOtpStep(true);
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12">
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-amber-200 shadow-sm space-y-6">
        {showOtpStep ? (
          <EmailOtpVerification
            email={unverifiedEmail || email.trim().toLowerCase()}
            initialCooldown={otpCooldown}
            onVerified={() => {
              setShowOtpStep(false);
              setUnverifiedEmail('');
              setJustVerified(true);
            }}
            onBack={() => setShowOtpStep(false)}
          />
        ) : (
          <>
            <div className="text-center">
              <h1 className="font-display text-3xl font-bold text-[#8B1E3F]">Sign In</h1>
              <p className="text-sm text-stone-600 mt-1">
                Access your saved delivery addresses and track orders
              </p>
            </div>

            {justVerified && (
              <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3.5 text-xs text-emerald-800 font-medium">
                {location.state?.registeredEmail
                  ? 'Account created and email verified! Please sign in with your email and password.'
                  : 'Email verified successfully! Please sign in with your email and password.'}
              </div>
            )}

            {unverifiedEmail && (
              <div className="rounded-2xl bg-[#FCE4EC] border border-[#EFA4BC] p-3.5 text-xs text-[#8B1E3F] space-y-2">
                <p className="font-semibold">
                  Please verify your email address before logging in.
                </p>
                <button
                  type="button"
                  onClick={handleOpenVerification}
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
              className="w-full px-3.5 py-2.5 text-sm border border-stone-200 rounded-xl focus:outline-none focus:border-[#8B1E3F]"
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

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] disabled:bg-stone-400 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors"
          >
            <LogIn className="w-4 h-4" />
            {loading ? 'Signing in...' : 'Sign In'}
          </button>
        </form>

        <GoogleAuthButton
          onSuccess={(loggedIn) => {
            showToast(`Welcome back, ${loggedIn.name}!`);
            if (loggedIn.role === 'admin' && redirectTo === '/') {
              navigate('/admin');
            } else {
              navigate(redirectTo);
            }
          }}
        />

        <p className="text-center text-sm text-stone-600">
          New to SwaraEthnics?{' '}
          <Link to="/register" className="font-semibold text-[#8B1E3F] hover:underline">
            Create an account
          </Link>
        </p>
          </>
        )}
      </div>
    </div>
  );
}
