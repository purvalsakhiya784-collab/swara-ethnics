import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { LogIn, Eye, EyeOff, ShieldCheck, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getErrorMessage } from '../utils/api';
import GoogleAuthButton from '../components/GoogleAuthButton';

export default function LoginPage() {
  const { login, loading } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const rawFrom = location.state?.from || '/';
  const redirectTo =
    rawFrom === '/login' || rawFrom === '/register' ? '/' : rawFrom;

  const [showAdminLogin, setShowAdminLogin] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const handleAdminSubmit = async (e) => {
    e.preventDefault();
    try {
      const loggedIn = await login(email, password);
      showToast(`Welcome back, ${loggedIn.name}!`);
      if (loggedIn.role === 'admin' && redirectTo === '/') {
        navigate('/admin');
      } else {
        navigate(redirectTo);
      }
    } catch (err) {
      showToast(getErrorMessage(err, 'Invalid credentials'), 'error');
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12">
      <div className="bg-white rounded-3xl p-7 sm:p-8 border border-amber-200 shadow-sm space-y-6">
        <div className="text-center space-y-2">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-gradient-to-br from-[#8B1E3F] to-[#D97706] text-white shadow-sm mx-auto">
            <Sparkles className="w-5 h-5" />
          </div>
          <h1 className="font-display text-3xl font-bold text-[#8B1E3F]">Sign In</h1>
          <p className="text-sm text-stone-600">
            Sign in securely with your Google Account.
          </p>
        </div>

        <GoogleAuthButton
          onSuccess={(loggedIn) => {
            showToast(`Welcome to SwaraEthnics, ${loggedIn.name}!`);
            if (loggedIn.role === 'admin' && redirectTo === '/') {
              navigate('/admin');
            } else {
              navigate(redirectTo);
            }
          }}
        />

        <div className="pt-2 border-t border-stone-100 text-center">
          <button
            type="button"
            onClick={() => setShowAdminLogin((prev) => !prev)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-500 hover:text-[#8B1E3F] transition-colors"
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            {showAdminLogin ? 'Hide Admin Sign In' : 'Admin Sign In'}
          </button>
        </div>

        {showAdminLogin && (
          <form onSubmit={handleAdminSubmit} className="space-y-4 pt-1">
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">
                Admin Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@swaraethnics.com"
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
              {loading ? 'Signing in...' : 'Sign In as Admin'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
