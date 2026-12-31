import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { UserPlus, Eye, EyeOff, Mail, Lock, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getErrorMessage } from '../utils/api';
import AuthSplitLayout from '../components/AuthSplitLayout';
import GoogleAuthButton from '../components/GoogleAuthButton';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const USERNAME_REGEX = /^[a-zA-Z0-9_.-]{3,30}$/;

function getPasswordStrength(password) {
  if (!password) return { label: '', color: 'bg-stone-700', width: 'w-0' };
  let score = 0;
  if (password.length >= 6) score += 1;
  if (password.length >= 8) score += 1;
  if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 1;
  if (/\d/.test(password) || /[^A-Za-z0-9]/.test(password)) score += 1;

  if (score <= 1) return { label: 'Weak', color: 'bg-red-500', width: 'w-1/4' };
  if (score === 2) return { label: 'Fair', color: 'bg-amber-500', width: 'w-2/4' };
  if (score === 3) return { label: 'Good', color: 'bg-emerald-500', width: 'w-3/4' };
  return { label: 'Strong', color: 'bg-emerald-400', width: 'w-full' };
}

export default function RegisterPage() {
  const { register, isAuthenticated, isAdmin, loading } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const [form, setForm] = useState({
    firstName: '',
    lastName: '',
    username: '',
    email: '',
    password: '',
    confirmPassword: '',
    acceptTerms: false,
  });

  useEffect(() => {
    if (isAuthenticated) {
      navigate(isAdmin ? '/admin/dashboard' : '/', { replace: true });
    }
  }, [isAuthenticated, isAdmin, navigate]);

  const strength = useMemo(() => getPasswordStrength(form.password), [form.password]);
  const isEmailValid = !form.email || EMAIL_REGEX.test(form.email.trim());
  const isUsernameValid = !form.username || USERNAME_REGEX.test(form.username.trim());
  const passwordsMatch = !form.confirmPassword || form.password === form.confirmPassword;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (!form.firstName.trim() || !form.lastName.trim()) {
      setErrorMsg('First name and last name are required.');
      return;
    }
    if (!USERNAME_REGEX.test(form.username.trim())) {
      setErrorMsg('Username must be 3–30 characters (letters, numbers, _, ., -).');
      return;
    }
    if (!EMAIL_REGEX.test(form.email.trim())) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (form.password.length < 6) {
      setErrorMsg('Password must be at least 6 characters.');
      return;
    }
    if (form.password !== form.confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }
    if (!form.acceptTerms) {
      setErrorMsg('Please accept the Terms & Conditions and Privacy Policy.');
      return;
    }

    try {
      const res = await register({
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        username: form.username.trim().toLowerCase(),
        email: form.email.trim().toLowerCase(),
        password: form.password,
        confirmPassword: form.confirmPassword,
        acceptTerms: form.acceptTerms,
      });
      showToast(`Welcome to SwaraEthnics, ${res.name}!`);
      navigate('/', { replace: true });
    } catch (err) {
      const msg = getErrorMessage(err, 'Registration failed');
      setErrorMsg(msg);
      showToast(msg, 'error');
    }
  };

  return (
    <AuthSplitLayout>
      <div className="space-y-5">
        <div className="space-y-1.5">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#4A0D20]">
            Create Your Account
          </h1>
          <p className="text-xs sm:text-sm text-[#6B3A4B]">
            Join Swara Ethnics and discover beautiful ethnic styles for little stars.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#32121D] mb-1">
                First Name
              </label>
              <input
                type="text"
                required
                placeholder="Priya"
                value={form.firstName}
                onChange={(e) => setForm({ ...form, firstName: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D6A33A]/50 text-[#32121D] placeholder:text-stone-400 rounded-xl focus:outline-none focus:border-[#922448] focus:ring-2 focus:ring-[#922448]/15"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#32121D] mb-1">
                Last Name
              </label>
              <input
                type="text"
                required
                placeholder="Sharma"
                value={form.lastName}
                onChange={(e) => setForm({ ...form, lastName: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm bg-white border border-[#D6A33A]/50 text-[#32121D] placeholder:text-stone-400 rounded-xl focus:outline-none focus:border-[#922448] focus:ring-2 focus:ring-[#922448]/15"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#32121D] mb-1">
              Username
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-[#922448]/70 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                placeholder="priya_sharma"
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value })}
                className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-white border border-[#D6A33A]/50 text-[#32121D] placeholder:text-stone-400 rounded-xl focus:outline-none focus:border-[#922448] focus:ring-2 focus:ring-[#922448]/15"
              />
            </div>
            {!isUsernameValid && (
              <p className="text-[11px] text-rose-400 mt-1">
                Use 3–30 characters (letters, numbers, _, ., -).
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#32121D] mb-1">
              Email Address
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-[#922448]/70 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                placeholder="priya@example.com"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full pl-10 pr-3.5 py-2.5 text-sm bg-white border border-[#D6A33A]/50 text-[#32121D] placeholder:text-stone-400 rounded-xl focus:outline-none focus:border-[#922448] focus:ring-2 focus:ring-[#922448]/15"
              />
            </div>
            {!isEmailValid && (
              <p className="text-[11px] text-rose-400 mt-1">
                Please enter a valid email address.
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#32121D] mb-1">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#922448]/70 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                placeholder="Minimum 6 characters"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className="w-full pl-10 pr-10 py-2.5 text-sm bg-white border border-[#D6A33A]/50 text-[#32121D] placeholder:text-stone-400 rounded-xl focus:outline-none focus:border-[#922448] focus:ring-2 focus:ring-[#922448]/15"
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
            {form.password && (
              <div className="mt-1.5 space-y-1">
                <div className="h-1.5 w-full bg-stone-800 rounded-full overflow-hidden">
                  <div className={`h-full transition-all ${strength.color} ${strength.width}`} />
                </div>
                <p className="text-[11px] text-stone-400">
                  Password strength: <span className="font-semibold text-stone-200">{strength.label}</span>
                </p>
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#32121D] mb-1">
              Confirm Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-[#922448]/70 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type={showConfirmPassword ? 'text' : 'password'}
                required
                minLength={6}
                placeholder="Re-enter password"
                value={form.confirmPassword}
                onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
                className="w-full pl-10 pr-10 py-2.5 text-sm bg-white border border-[#D6A33A]/50 text-[#32121D] placeholder:text-stone-400 rounded-xl focus:outline-none focus:border-[#922448] focus:ring-2 focus:ring-[#922448]/15"
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword((prev) => !prev)}
                aria-label={showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-[#FBBF24]"
              >
                {showConfirmPassword ? (
                  <EyeOff className="w-4 h-4" />
                ) : (
                  <Eye className="w-4 h-4" />
                )}
              </button>
            </div>
            {!passwordsMatch && (
              <p className="text-[11px] text-rose-400 mt-1">
                Passwords do not match.
              </p>
            )}
          </div>

          <label className="flex items-start gap-2.5 text-xs text-[#6B3A4B] cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={form.acceptTerms}
              onChange={(e) => setForm({ ...form, acceptTerms: e.target.checked })}
              className="mt-0.5 accent-[#922448] rounded"
            />
            <span>
              I agree to the{' '}
              <Link
                to="/terms-and-conditions"
                className="text-[#922448] hover:underline font-semibold"
              >
                Terms &amp; Conditions
              </Link>{' '}
              and{' '}
              <Link
                to="/terms-and-conditions"
                className="text-[#922448] hover:underline font-semibold"
              >
                Privacy Policy
              </Link>
              .
            </span>
          </label>

          {errorMsg && (
            <p className="text-xs text-rose-800 bg-rose-50 border border-rose-200 rounded-xl px-3 py-2 text-center">
              {errorMsg}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-full bg-gradient-to-r from-[#8B1E3F] to-[#A6264C] hover:from-[#9F2449] hover:to-[#B82D57] disabled:opacity-60 text-white font-semibold text-sm inline-flex items-center justify-center gap-2 transition-all shadow-lg"
          >
            <UserPlus className="w-4 h-4" />
            {loading ? 'Creating Account...' : 'Create Account'}
          </button>
        </form>

        <GoogleAuthButton
          onSuccess={(loggedIn) => {
            showToast(`Welcome to SwaraEthnics, ${loggedIn.name}!`);
            navigate('/', { replace: true });
          }}
        />

        <p className="text-center text-xs sm:text-sm text-[#6B3A4B] pt-1">
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-[#922448] hover:text-[#B45309] hover:underline">
            Login
          </Link>
        </p>
      </div>
    </AuthSplitLayout>
  );
}
