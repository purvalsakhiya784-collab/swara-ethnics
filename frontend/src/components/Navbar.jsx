import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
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
  Heart,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { GirlsDesktopMegaMenu, GirlsMobileAccordion } from './GirlsMegaMenu';
import UserAvatar from './UserAvatar';
import UserProfileMenu from './UserProfileMenu';

export default function Navbar() {
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const { cartCount } = useCart();
  const { wishlistCount } = useWishlist();
  const [searchTerm, setSearchTerm] = useState('');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  const isHomePage = location.pathname === '/';
  const isGlass = isHomePage;

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 36);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [location.pathname]);

  const handleSearch = (e) => {
    e.preventDefault();
    const q = searchTerm.trim();
    navigate(q ? `/shop?search=${encodeURIComponent(q)}` : '/shop');
    setMobileOpen(false);
  };

  const navLinkClass = ({ isActive }) =>
    `text-sm font-medium transition-colors ${
      isGlass
        ? isActive
          ? 'text-amber-300 font-semibold drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]'
          : 'text-white/95 hover:text-amber-200 drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]'
        : isActive
        ? 'text-[#8B1E3F] font-semibold'
        : 'text-stone-700 hover:text-[#8B1E3F]'
    }`;

  return (
    <header
      className={`${
        isHomePage
          ? 'fixed top-0 inset-x-0 z-40 pointer-events-none no-print'
          : 'sticky top-0 z-40 bg-[#FAF8F5]/95 backdrop-blur border-b border-amber-200/70 shadow-sm transition-all duration-300 no-print'
      }`}
    >
      <div
        className={`${
          isGlass
            ? 'pointer-events-auto bg-[#8B1E3F]/85 backdrop-blur-md border-b border-white/15'
            : 'bg-[#8B1E3F]'
        } text-amber-100 text-xs py-1.5 px-4 text-center font-medium tracking-wide transition-colors duration-300`}
      >
        Handcrafted Kids Chaniya Choli • Free Pan-India Shipping above ₹1,499 • COD &amp; WhatsApp Orders
      </div>

      <div
        className={
          isGlass
            ? 'max-w-7xl mx-auto px-3 sm:px-6 lg:px-8 pt-2.5 pointer-events-auto'
            : 'max-w-7xl mx-auto px-4 sm:px-6 lg:px-8'
        }
      >
        <div
          className={`flex items-center justify-between h-16 gap-4 transition-all duration-300 ${
            isGlass
              ? `px-4 sm:px-6 rounded-[16px] backdrop-blur-[12px] border shadow-[0_8px_32px_rgba(30,8,15,0.28)] ${
                  scrolled
                    ? 'bg-[rgba(75,25,38,0.85)] border-amber-200/25 shadow-[0_12px_36px_rgba(30,8,15,0.38)]'
                    : 'bg-[rgba(75,25,38,0.45)] border-white/20'
                }`
              : ''
          }`}
        >
          <Link to="/" className="flex items-center gap-2.5 shrink-0">
            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#8B1E3F] to-[#D97706] flex items-center justify-center text-white shadow-sm ring-1 ring-white/30">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <span
                className={`font-display text-lg sm:text-xl font-bold block leading-none transition-colors ${
                  isGlass
                    ? 'text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.5)]'
                    : 'text-[#8B1E3F]'
                }`}
              >
                SwaraEthnics
              </span>
              <span
                className={`text-[10px] uppercase tracking-[0.2em] font-semibold transition-colors ${
                  isGlass
                    ? 'text-amber-300 drop-shadow-[0_1px_2px_rgba(0,0,0,0.5)]'
                    : 'text-[#D97706]'
                }`}
              >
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
              className={`w-full pl-4 pr-10 py-2 text-sm rounded-full focus:outline-none transition-colors ${
                isGlass
                  ? 'bg-white/15 text-white placeholder:text-amber-100/85 border border-white/25 backdrop-blur-sm focus:bg-white focus:text-stone-800 focus:placeholder:text-stone-400'
                  : 'bg-white border border-stone-200 focus:border-[#8B1E3F] focus:ring-1 focus:ring-[#8B1E3F]'
              }`}
            />
            <button
              type="submit"
              className={`absolute right-3 transition-colors ${
                isGlass
                  ? 'text-amber-100 hover:text-white'
                  : 'text-stone-400 hover:text-[#8B1E3F]'
              }`}
              aria-label="Search products"
            >
              <Search className="w-4 h-4" />
            </button>
          </form>

          <nav className="hidden lg:flex items-center gap-6">
            <NavLink to="/" className={navLinkClass} end>
              Home
            </NavLink>
            <GirlsDesktopMegaMenu transparent={isGlass} />
            <NavLink to="/shop" className={navLinkClass}>
              Shop All
            </NavLink>
            <NavLink to="/reels" className={navLinkClass}>
              Reels
            </NavLink>
            <NavLink
              to="/shop?category=Navratri+Special"
              className={`text-sm font-medium transition-colors ${
                isGlass
                  ? 'text-white/95 hover:text-amber-200 drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]'
                  : 'text-stone-700 hover:text-[#8B1E3F]'
              }`}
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
              className={`relative p-2 rounded-full transition-colors ${
                isGlass
                  ? 'text-white hover:bg-white/15 hover:text-amber-200 drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]'
                  : 'hover:bg-amber-50 text-stone-700 hover:text-[#8B1E3F]'
              }`}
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
              className={`relative p-2 rounded-full transition-colors ${
                isGlass
                  ? 'text-white hover:bg-white/15 hover:text-amber-200 drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]'
                  : 'hover:bg-amber-50 text-stone-700 hover:text-[#8B1E3F]'
              }`}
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
              <div className="hidden sm:block">
                <UserProfileMenu variant="storefront" transparent={isGlass} />
              </div>
            ) : (
              <Link
                to="/login"
                className={`hidden sm:inline-flex items-center gap-1.5 text-sm font-semibold px-4 py-2 rounded-full transition-colors ${
                  isGlass
                    ? 'bg-white/20 hover:bg-white/30 text-white border border-white/35 backdrop-blur-sm'
                    : 'bg-[#8B1E3F] text-white hover:bg-[#6E1631]'
                }`}
              >
                <User className="w-4 h-4" />
                Login
              </Link>
            )}

            <button
              onClick={() => setMobileOpen((o) => !o)}
              className={`lg:hidden p-2 rounded-lg transition-colors ${
                isGlass
                  ? 'text-white hover:bg-white/15 drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]'
                  : 'text-stone-700 hover:bg-amber-50'
              }`}
              aria-label="Toggle Menu"
            >
              {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {mobileOpen && (
        <div
          className={`lg:hidden pointer-events-auto px-4 py-4 space-y-3 ${
            isGlass
              ? 'max-w-7xl mx-auto mt-2 mx-3 sm:mx-6 rounded-2xl bg-white/95 backdrop-blur-md border border-amber-200/80 shadow-2xl'
              : 'border-t border-amber-200/70 bg-white'
          }`}
        >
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
                <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-[#FAF8F5] border border-amber-200/70">
                  <UserAvatar user={user} size="sm" />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-stone-900 truncate">{user?.name}</p>
                    <p className="text-xs text-stone-500 truncate">{user?.email}</p>
                  </div>
                </div>
                <Link
                  to={isAdmin ? '/admin/profile' : '/profile'}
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
