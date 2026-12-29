import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { LogIn, Eye, EyeOff, Mail, Lock } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getErrorMessage } from '../utils/api';
import AuthSplitLayout from '../components/AuthSplitLayout';
import GoogleAuthButton from '../components/GoogleAuthButton';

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

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showForgotHelp, setShowForgotHelp] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (isAuthenticated) {
      navigate(isAdmin ? '/admin/dashboard' : redirectTo, { replace: true });
    }
  }, [isAuthenticated, isAdmin, navigate, redirectTo]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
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

  return (
    <AuthSplitLayout>
      <div className="space-y-5">
        <div className="space-y-1.5">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
            Welcome Back!
          </h1>
          <p className="text-xs sm:text-sm text-stone-300">
            Sign in to continue shopping with Swara Ethnics.
          </p>
        </div>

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
                onClick={() => setShowForgotHelp((prev) => !prev)}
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

          {showForgotHelp && (
            <div className="rounded-xl bg-[#231D21] border border-[#FBBF24]/30 p-3 text-xs text-stone-300">
              Need help accessing your account? Sign in with your linked Google account below or message our support team on WhatsApp (+91 9925917011).
            </div>
          )}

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
    </AuthSplitLayout>
  );
}
