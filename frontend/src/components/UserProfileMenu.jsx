import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  User,
  Package,
  Heart,
  ShieldCheck,
  Settings,
  KeyRound,
  LogOut,
  ChevronDown,
  ExternalLink,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useWishlist } from '../context/WishlistContext';
import UserAvatar from './UserAvatar';

export function AdminProfileMenu({ variant = 'storefront' }) {
  const { user, isAdmin, logout } = useAuth();
  const resolvedIsAdmin = typeof isAdmin === 'boolean' ? isAdmin : user?.role === 'admin';
  const [open, setOpen] = useState(false);
  const menuRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    const handleOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleLogout = () => {
    setOpen(false);
    logout();
    navigate(resolvedIsAdmin ? '/admin/login' : '/login');
  };

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="inline-flex items-center gap-2 text-sm font-medium text-stone-700 hover:text-[#8B1E3F] pl-1.5 pr-3 py-1 rounded-full bg-white border border-amber-200 hover:border-[#8B1E3F]/50 transition-colors shadow-xs"
        aria-expanded={open}
        aria-label="Admin profile menu"
      >
        <UserAvatar user={user} size="xs" />
        <span className="max-w-[110px] truncate text-xs sm:text-sm font-semibold text-stone-800">
          {user?.name?.split(' ')[0] || 'Admin'}
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-stone-400 transition-transform ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-72 rounded-2xl bg-white border border-amber-200 shadow-xl overflow-hidden z-50">
          <div className="p-4 bg-gradient-to-br from-[#FAF8F5] to-amber-50/70 border-b border-amber-200/70 flex items-center gap-3">
            <UserAvatar user={user} size="md" className="border border-amber-300" />
            <div className="min-w-0">
              <p className="text-sm font-bold text-stone-900 truncate">{user?.name || 'Admin'}</p>
              <p className="text-xs text-stone-500 truncate">{user?.email}</p>
              <span className="inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[#8B1E3F] text-amber-100">
                Owner / Admin
              </span>
            </div>
          </div>

          <div className="p-2 space-y-0.5 text-sm">
            <Link
              to="/admin/profile"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-stone-700 hover:bg-amber-50 hover:text-[#8B1E3F] font-medium transition-colors"
            >
              <User className="w-4 h-4 text-[#8B1E3F]" />
              My Profile
            </Link>
            <Link
              to="/admin/profile?tab=preferences"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-stone-700 hover:bg-amber-50 hover:text-[#8B1E3F] font-medium transition-colors"
            >
              <Settings className="w-4 h-4 text-[#8B1E3F]" />
              Account Settings
            </Link>
            <Link
              to="/admin/profile?tab=security"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-stone-700 hover:bg-amber-50 hover:text-[#8B1E3F] font-medium transition-colors"
            >
              <KeyRound className="w-4 h-4 text-[#8B1E3F]" />
              Security Settings
            </Link>
            {variant === 'storefront' ? (
              <Link
                to="/admin"
                onClick={() => setOpen(false)}
                className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-[#8B1E3F] bg-amber-50/70 hover:bg-amber-100 font-semibold transition-colors"
              >
                <ShieldCheck className="w-4 h-4" />
                Admin Dashboard
              </Link>
            ) : (
              <Link
                to="/"
                onClick={() => setOpen(false)}
                className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-[#8B1E3F] bg-amber-50/70 hover:bg-amber-100 font-semibold transition-colors"
              >
                <ExternalLink className="w-4 h-4" />
                View Storefront
              </Link>
            )}
            <div className="pt-1 mt-1 border-t border-stone-100">
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-red-600 hover:bg-red-50 font-medium transition-colors text-left"
              >
                <LogOut className="w-4 h-4" />
                Logout
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function CustomerProfileMenu({ transparent = false }) {
  const { user, logout } = useAuth();
  const { wishlistCount } = useWishlist();
  const [open, setOpen] = useState(false);
  const menuRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    const handleOutside = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleLogout = () => {
    setOpen(false);
    logout();
    navigate('/');
  };

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className={`inline-flex items-center gap-2 text-sm font-medium pl-1.5 pr-3 py-1 rounded-full transition-colors shadow-xs ${
          transparent
            ? 'bg-white/20 text-white border border-white/40 backdrop-blur-sm hover:bg-white/30'
            : 'text-stone-700 hover:text-[#8B1E3F] bg-white border border-stone-200 hover:border-[#8B1E3F]/40'
        }`}
        aria-expanded={open}
        aria-label="Customer profile menu"
      >
        <UserAvatar user={user} size="xs" />
        <span className="max-w-[100px] truncate">{user?.name?.split(' ')[0] || 'Account'}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 transition-transform ${
            transparent ? 'text-amber-100' : 'text-stone-400'
          } ${open ? 'rotate-180' : ''}`}
        />
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-72 rounded-2xl bg-white border border-amber-200 shadow-xl overflow-hidden z-50">
          <div className="p-4 bg-gradient-to-br from-[#FAF8F5] to-amber-50/70 border-b border-amber-200/70 flex items-center gap-3">
            <UserAvatar user={user} size="md" className="border border-amber-300" />
            <div className="min-w-0">
              <p className="text-sm font-bold text-stone-900 truncate">{user?.name}</p>
              <p className="text-xs text-stone-500 truncate">{user?.email}</p>
              <span className="inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-100 text-[#8B1E3F]">
                Customer
              </span>
            </div>
          </div>

          <div className="p-2 space-y-0.5 text-sm">
            <Link
              to="/profile"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-stone-700 hover:bg-amber-50 hover:text-[#8B1E3F] font-medium transition-colors"
            >
              <User className="w-4 h-4 text-[#8B1E3F]" />
              My Profile
            </Link>
            <Link
              to="/orders"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-stone-700 hover:bg-amber-50 hover:text-[#8B1E3F] font-medium transition-colors"
            >
              <Package className="w-4 h-4 text-[#8B1E3F]" />
              My Orders
            </Link>
            <Link
              to="/wishlist"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-stone-700 hover:bg-amber-50 hover:text-[#8B1E3F] font-medium transition-colors"
            >
              <Heart className="w-4 h-4 text-[#8B1E3F]" />
              Wishlist
              {wishlistCount > 0 && (
                <span className="ml-auto px-2 py-0.5 rounded-full bg-amber-100 text-[#8B1E3F] text-[11px] font-bold">
                  {wishlistCount}
                </span>
              )}
            </Link>
            <Link
              to="/profile?tab=security"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-stone-700 hover:bg-amber-50 hover:text-[#8B1E3F] font-medium transition-colors"
            >
              <Settings className="w-4 h-4 text-[#8B1E3F]" />
              Account Settings
            </Link>
            <div className="pt-1 mt-1 border-t border-stone-100">
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-red-600 hover:bg-red-50 font-medium transition-colors text-left"
              >
                <LogOut className="w-4 h-4" />
                Logout
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function UserProfileMenu({ variant = 'storefront', transparent = false }) {
  const { isAdmin } = useAuth();
  if (isAdmin) {
    return <AdminProfileMenu variant={variant} />;
  }
  return <CustomerProfileMenu transparent={transparent} />;
}
