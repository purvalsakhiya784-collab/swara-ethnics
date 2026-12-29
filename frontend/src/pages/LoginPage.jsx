import { useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import GoogleAuthButton from '../components/GoogleAuthButton';

export default function LoginPage() {
  const { isAuthenticated, isAdmin } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const rawFrom = location.state?.from || '/';
  const redirectTo =
    rawFrom === '/login' || rawFrom === '/register' || rawFrom.startsWith('/admin')
      ? '/'
      : rawFrom;

  useEffect(() => {
    if (isAuthenticated) {
      navigate(isAdmin ? '/admin/dashboard' : redirectTo, { replace: true });
    }
  }, [isAuthenticated, isAdmin, navigate, redirectTo]);

  return (
    <div className="max-w-md mx-auto px-4 py-12">
      <div className="bg-white rounded-3xl p-7 sm:p-8 border border-amber-200 shadow-sm space-y-6">
        <div className="text-center space-y-2.5">
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-gradient-to-br from-[#8B1E3F] to-[#D97706] text-white shadow-sm mx-auto">
            <Sparkles className="w-5 h-5" />
          </div>
          <p className="text-[11px] font-bold uppercase tracking-widest text-amber-700">
            Swara Ethnics
          </p>
          <h1 className="font-display text-3xl font-bold text-[#8B1E3F]">
            Welcome Back!
          </h1>
          <p className="text-sm text-stone-600">
            Sign in to continue shopping.
          </p>
        </div>

        <GoogleAuthButton
          onSuccess={(loggedIn) => {
            showToast(`Welcome to SwaraEthnics, ${loggedIn.name}!`);
            navigate(redirectTo, { replace: true });
          }}
        />
      </div>
    </div>
  );
}
