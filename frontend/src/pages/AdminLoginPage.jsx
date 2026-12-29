import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { ShieldCheck, LogIn, Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getErrorMessage } from '../utils/api';

export default function AdminLoginPage() {
  const { adminLogin, isAuthenticated, isAdmin, loading, sessionReady } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const rawFrom = location.state?.from || '/admin/dashboard';
  const redirectTo =
    rawFrom.startsWith('/admin') && rawFrom !== '/admin/login'
      ? rawFrom
      : '/admin/dashboard';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    if (import.meta.env.DEV) {
      console.debug('[AdminLoginPage]', {
        pathname: location.pathname,
        isAuthenticated,
        isAdmin,
        sessionReady,
        loading,
      });
    }
    if (!sessionReady || !isAuthenticated) return;
    if (isAdmin) {
      if (import.meta.env.DEV) {
        console.debug('[AdminLoginPage] Redirecting authenticated admin -> /admin/dashboard');
      }
      navigate('/admin/dashboard', { replace: true });
    } else {
      if (import.meta.env.DEV) {
        console.debug('[AdminLoginPage] Redirecting authenticated customer -> /');
      }
      navigate('/', { replace: true });
    }
  }, [sessionReady, isAuthenticated, isAdmin, loading, location.pathname, navigate]);

  const handleSubmit = async (e) => {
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

  if (!sessionReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#FAF8F5]">
        <div className="w-8 h-8 rounded-full border-2 border-[#8B1E3F] border-t-transparent animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#FAF8F5] px-4 py-12">
      <div className="max-w-md w-full bg-white rounded-3xl p-7 sm:p-8 border border-amber-200 shadow-lg space-y-6">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-gradient-to-br from-[#8B1E3F] to-[#6E1631] text-[#FCE4EC] shadow-sm mx-auto">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <p className="text-[11px] font-bold uppercase tracking-widest text-amber-700">
            Swara Ethnics Admin Portal
          </p>
          <h1 className="font-display text-3xl font-bold text-[#8B1E3F]">
            Admin Sign In
          </h1>
          <p className="text-xs sm:text-sm text-stone-600">
            Authorized store administrators only
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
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
            <label className="block text-xs font-semibold text-stone-700 mb-1">
              Admin Password
            </label>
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
      </div>
    </div>
  );
}
