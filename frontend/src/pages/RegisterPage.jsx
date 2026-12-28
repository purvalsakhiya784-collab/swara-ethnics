import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { UserPlus, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getErrorMessage } from '../utils/api';
import { sanitizePhoneInput } from '../utils/formatters';
import GoogleAuthButton from '../components/GoogleAuthButton';
import EmailOtpVerification from '../components/EmailOtpVerification';

export default function RegisterPage() {
  const { register, loading } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [showPassword, setShowPassword] = useState(false);
  const [pendingVerification, setPendingVerification] = useState(null);

  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      const res = await register(form);
      if (res?.requiresEmailVerification) {
        setPendingVerification({
          email: res.email || form.email.trim().toLowerCase(),
          cooldown: Number(res.resendCooldownSeconds) || 45,
        });
        showToast(res.message || 'Verification OTP sent to your email.');
        return;
      }
      showToast(
        'Email verification could not be initiated. Please try again.',
        'error'
      );
    } catch (err) {
      if (err?.response?.data?.requiresEmailVerification) {
        setPendingVerification({
          email: err.response.data.email || form.email.trim().toLowerCase(),
          cooldown: Number(err.response.data.retryAfterSeconds) || 45,
        });
      }
      showToast(getErrorMessage(err, 'Registration failed'), 'error');
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12">
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-amber-200 shadow-sm space-y-6">
        {pendingVerification ? (
          <EmailOtpVerification
            email={pendingVerification.email}
            initialCooldown={pendingVerification.cooldown}
            onVerified={() =>
              navigate('/login', {
                state: { verifiedEmail: pendingVerification.email },
              })
            }
            onBack={() => setPendingVerification(null)}
          />
        ) : (
          <>
            <div className="text-center">
              <h1 className="font-display text-3xl font-bold text-[#8B1E3F]">
                Create Account
              </h1>
              <p className="text-sm text-stone-600 mt-1">
                Save addresses and track your festive orders effortlessly
              </p>
            </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              Full Name
            </label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="w-full px-3.5 py-2.5 text-sm border border-stone-200 rounded-xl focus:outline-none focus:border-[#8B1E3F]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              Email Address
            </label>
            <input
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full px-3.5 py-2.5 text-sm border border-stone-200 rounded-xl focus:outline-none focus:border-[#8B1E3F]"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              Phone Number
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

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] disabled:bg-stone-400 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors"
          >
            <UserPlus className="w-4 h-4" />
            {loading ? 'Creating account...' : 'Register'}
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
          </>
        )}
      </div>
    </div>
  );
}
