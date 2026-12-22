import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  ShoppingBag,
  User,
  Search,
  Menu,
  X,
  ShieldCheck,
  LogOut,
  Package,
  Sparkles,
  ChevronDown,
  MapPin,
  Heart,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { GirlsDesktopMegaMenu, GirlsMobileAccordion } from './GirlsMegaMenu';

const getInitials = (name = '') => {
  const parts = String(name).trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'U';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
};

export default function Navbar() {
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const { cartCount } = useCart();
  const { wishlistCount } = useWishlist();
  const [searchTerm, setSearchTerm] = useState('');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileRef = useRef(null);
  const navigate = useNavigate();

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const handleSearch = (e) => {
    e.preventDefault();
    const q = searchTerm.trim();
    navigate(q ? `/shop?search=${encodeURIComponent(q)}` : '/shop');
    setMobileOpen(false);
  };

  const navLinkClass = ({ isActive }) =>
    `text-sm font-medium transition-colors ${
      isActive ? 'text-[#8B1E3F] font-semibold' : 'text-stone-700 hover:text-[#8B1E3F]'
    }`;

  return (
    <header className="sticky top-0 z-40 bg-[#FAF8F5]/95 backdrop-blur border-b border-amber-200/70 no-print">
      <div className="bg-[#8B1E3F] text-amber-100 text-xs py-1.5 px-4 text-center font-medium tracking-wide">
        Handcrafted Kids Chaniya Choli • Free Pan-India Shipping above ₹1,499 • COD & WhatsApp Orders
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-4">
          <Link to="/" className="flex items-center gap-2.5 shrink-0">
            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#8B1E3F] to-[#D97706] flex items-center justify-center text-white shadow-sm">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <span className="font-display text-lg sm:text-xl font-bold text-[#8B1E3F] block leading-none">
                SwaraEthnics
              </span>
              <span className="text-[10px] uppercase tracking-[0.2em] text-[#D97706] font-semibold">
                Ethnic Wear
              </span>
            </div>
          </Link>

          <form
            onSubmit={handleSearch}
            className="hidden md:flex items-center flex-1 max-w-md relative"
          >
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search mirror work, cotton, Navratri..."
              className="w-full pl-4 pr-10 py-2 text-sm bg-white border border-stone-200 rounded-full focus:outline-none focus:border-[#8B1E3F] focus:ring-1 focus:ring-[#8B1E3F]"
            />
            <button
              type="submit"
              className="absolute right-3 text-stone-400 hover:text-[#8B1E3F]"
              aria-label="Search products"
            >
              <Search className="w-4 h-4" />
            </button>
          </form>

          <nav className="hidden lg:flex items-center gap-6">
            <NavLink to="/" className={navLinkClass} end>
              Home
            </NavLink>
            <GirlsDesktopMegaMenu />
            <NavLink to="/shop" className={navLinkClass}>
              Shop All
            </NavLink>
            <NavLink to="/reels" className={navLinkClass}>
              Reels
            </NavLink>
            <NavLink
              to="/shop?category=Navratri+Special"
              className="text-sm font-medium text-stone-700 hover:text-[#8B1E3F]"
            >
              Navratri
            </NavLink>
            {isAuthenticated && (
              <NavLink to="/orders" className={navLinkClass}>
                My Orders
              </NavLink>
            )}
            {isAdmin && (
              <NavLink
                to="/admin"
                className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-full bg-amber-100 text-[#8B1E3F] border border-amber-300 hover:bg-amber-200 transition-colors"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                Admin
              </NavLink>
            )}
          </nav>

          <div className="flex items-center gap-2 sm:gap-3">
            <Link
              to="/wishlist"
              className="relative p-2 rounded-full hover:bg-amber-50 text-stone-700 hover:text-[#8B1E3F] transition-colors"
              aria-label="My Wishlist"
            >
              <Heart className="w-5 h-5" />
              {wishlistCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#D97706] text-white text-[11px] font-bold flex items-center justify-center">
                  {wishlistCount}
                </span>
              )}
            </Link>

            <Link
              to="/cart"
              className="relative p-2 rounded-full hover:bg-amber-50 text-stone-700 hover:text-[#8B1E3F] transition-colors"
              aria-label="Shopping Cart"
            >
              <ShoppingBag className="w-5 h-5" />
              {cartCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-[#8B1E3F] text-white text-[11px] font-bold flex items-center justify-center">
                  {cartCount}
                </span>
              )}
            </Link>

            {isAuthenticated ? (
              <div ref={profileRef} className="relative hidden sm:block">
                <button
                  type="button"
                  onClick={() => setProfileOpen((o) => !o)}
                  className="inline-flex items-center gap-2 text-sm font-medium text-stone-700 hover:text-[#8B1E3F] pl-1.5 pr-3 py-1 rounded-full bg-white border border-stone-200 hover:border-[#8B1E3F]/40 transition-colors shadow-xs"
                >
                  <span className="w-6 h-6 rounded-full bg-[#8B1E3F] text-white text-[11px] font-bold flex items-center justify-center">
                    {getInitials(user?.name)}
                  </span>
                  <span className="max-w-[100px] truncate">{user?.name?.split(' ')[0]}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-stone-400 transition-transform ${
                      profileOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {profileOpen && (
                  <div className="absolute right-0 mt-2 w-72 rounded-2xl bg-white border border-amber-200 shadow-xl overflow-hidden z-50">
                    <div className="p-4 bg-gradient-to-br from-[#FAF8F5] to-amber-50/70 border-b border-amber-200/70 flex items-center gap-3">
                      <div className="w-11 h-11 rounded-full bg-gradient-to-br from-[#8B1E3F] to-[#D97706] text-white font-display font-bold text-sm flex items-center justify-center shrink-0">
                        {getInitials(user?.name)}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-stone-900 truncate">{user?.name}</p>
                        <p className="text-xs text-stone-500 truncate">{user?.email}</p>
                        <span
                          className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                            isAdmin
                              ? 'bg-[#8B1E3F] text-amber-100'
                              : 'bg-amber-100 text-[#8B1E3F]'
                          }`}
                        >
                          {isAdmin ? 'Owner / Admin' : 'Customer'}
                        </span>
                      </div>
                    </div>

                    <div className="p-2 space-y-0.5 text-sm">
                      <Link
                        to="/profile"
                        onClick={() => setProfileOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-stone-700 hover:bg-amber-50 hover:text-[#8B1E3F] font-medium transition-colors"
                      >
                        <User className="w-4 h-4 text-[#8B1E3F]" />
                        My Profile
                      </Link>
                      <Link
                        to="/orders"
                        onClick={() => setProfileOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-stone-700 hover:bg-amber-50 hover:text-[#8B1E3F] font-medium transition-colors"
                      >
                        <Package className="w-4 h-4 text-[#8B1E3F]" />
                        My Orders
                      </Link>
                      <Link
                        to="/wishlist"
                        onClick={() => setProfileOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-stone-700 hover:bg-amber-50 hover:text-[#8B1E3F] font-medium transition-colors"
                      >
                        <Heart className="w-4 h-4 text-[#8B1E3F]" />
                        My Wishlist
                        {wishlistCount > 0 && (
                          <span className="ml-auto px-2 py-0.5 rounded-full bg-amber-100 text-[#8B1E3F] text-[11px] font-bold">
                            {wishlistCount}
                          </span>
                        )}
                      </Link>
                      <Link
                        to="/profile?tab=addresses"
                        onClick={() => setProfileOpen(false)}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-stone-700 hover:bg-amber-50 hover:text-[#8B1E3F] font-medium transition-colors"
                      >
                        <MapPin className="w-4 h-4 text-[#8B1E3F]" />
                        Saved Addresses
                      </Link>
                      {isAdmin && (
                        <Link
                          to="/admin"
                          onClick={() => setProfileOpen(false)}
                          className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-[#8B1E3F] bg-amber-50/70 hover:bg-amber-100 font-semibold transition-colors"
                        >
                          <ShieldCheck className="w-4 h-4" />
                          Admin Panel
                        </Link>
                      )}
                      <div className="pt-1 mt-1 border-t border-stone-100">
                        <button
                          type="button"
                          onClick={() => {
                            setProfileOpen(false);
                            logout();
                          }}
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
            ) : (
              <Link
                to="/login"
                className="hidden sm:inline-flex items-center gap-1.5 text-sm font-semibold px-4 py-2 rounded-full bg-[#8B1E3F] text-white hover:bg-[#6E1631] transition-colors"
              >
                <User className="w-4 h-4" />
                Login
              </Link>
            )}

            <button
              onClick={() => setMobileOpen((o) => !o)}
              className="lg:hidden p-2 rounded-lg text-stone-700 hover:bg-amber-50"
              aria-label="Toggle Menu"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {mobileOpen && (
        <div className="lg:hidden border-t border-amber-200/70 bg-white px-4 py-4 space-y-3">
          <form onSubmit={handleSearch} className="relative">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search Chaniya Choli..."
              className="w-full pl-4 pr-10 py-2 text-sm bg-[#FAF8F5] border border-stone-200 rounded-full focus:outline-none focus:border-[#8B1E3F]"
            />
            <button type="submit" className="absolute right-3 top-2.5 text-stone-400">
              <Search className="w-4 h-4" />
            </button>
          </form>

          <div className="flex flex-col gap-2 pt-1">
            <Link
              to="/"
              onClick={() => setMobileOpen(false)}
              className="px-3 py-2 rounded-lg text-sm font-medium text-stone-700 hover:bg-amber-50"
            >
              Home
            </Link>
            <GirlsMobileAccordion onNavigate={() => setMobileOpen(false)} />
            <Link
              to="/shop"
              onClick={() => setMobileOpen(false)}
              className="px-3 py-2 rounded-lg text-sm font-medium text-stone-700 hover:bg-amber-50"
            >
              Shop All
            </Link>
            <Link
              to="/reels"
              onClick={() => setMobileOpen(false)}
              className="px-3 py-2 rounded-lg text-sm font-medium text-stone-700 hover:bg-amber-50"
            >
              Reels
            </Link>
            <Link
              to="/shop?category=Navratri+Special"
              onClick={() => setMobileOpen(false)}
              className="px-3 py-2 rounded-lg text-sm font-medium text-stone-700 hover:bg-amber-50"
            >
              Navratri Collection
            </Link>
            {isAuthenticated ? (
              <>
                <Link
                  to="/profile"
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-stone-700 hover:bg-amber-50"
                >
                  <User className="w-4 h-4 text-[#8B1E3F]" />
                  My Profile
                </Link>
                <Link
                  to="/orders"
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-stone-700 hover:bg-amber-50"
                >
                  <Package className="w-4 h-4 text-[#8B1E3F]" />
                  My Orders
                </Link>
                <Link
                  to="/wishlist"
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-stone-700 hover:bg-amber-50"
                >
                  <Heart className="w-4 h-4 text-[#8B1E3F]" />
                  My Wishlist ({wishlistCount})
                </Link>
                {isAdmin && (
                  <Link
                    to="/admin"
                    onClick={() => setMobileOpen(false)}
                    className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-semibold text-[#8B1E3F] bg-amber-50"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    Admin Panel
                  </Link>
                )}
                <button
                  onClick={() => {
                    logout();
                    setMobileOpen(false);
                  }}
                  className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-red-600 hover:bg-red-50 text-left"
                >
                  <LogOut className="w-4 h-4" />
                  Logout
                </button>
              </>
            ) : (
              <Link
                to="/login"
                onClick={() => setMobileOpen(false)}
                className="px-4 py-2 rounded-full bg-[#8B1E3F] text-white text-sm font-semibold text-center"
              >
                Login / Register
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
