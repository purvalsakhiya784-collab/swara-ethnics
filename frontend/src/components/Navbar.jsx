import { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import api from '../utils/api';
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
import CustomerNotificationBell from './CustomerNotificationBell';

const DEFAULT_ANNOUNCEMENT_TEXT =
  'Handcrafted Kids Chaniya Choli • Free Pan-India Shipping above ₹1,499 • COD & WhatsApp Orders';

export default function Navbar() {
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const { cartCount } = useCart();
  const { wishlistCount } = useWishlist();
  const [searchTerm, setSearchTerm] = useState('');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [announcement, setAnnouncement] = useState(null);
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    const loadAnnouncement = () => {
      api
        .get('/orders/config', {
          params: { _t: Date.now() },
          headers: {
            'Cache-Control': 'no-cache',
            Pragma: 'no-cache',
          },
        })
        .then(({ data }) => {
          if (!active) return;
          const a = data?.announcement;
          if (!a) {
            setAnnouncement(null);
            return;
          }
          const isVisible = a.isVisible !== undefined ? Boolean(a.isVisible) : a.enabled !== false;
          setAnnouncement({
            isVisible,
            text: String(a.text ?? DEFAULT_ANNOUNCEMENT_TEXT).trim(),
            bgColor: a.bgColor || '#8B1E3F',
            textColor: a.textColor || '#FEF3C7',
            marquee: Boolean(a.marquee),
          });
        })
        .catch(() => {
          if (active) setAnnouncement(null);
        });
    };

    loadAnnouncement();
    const handleConfigUpdate = (event) => {
      const s = event?.detail;
      if (s && typeof s === 'object') {
        setAnnouncement({
          isVisible: s.announcementEnabled !== false,
          text: String(s.announcementBar ?? DEFAULT_ANNOUNCEMENT_TEXT).trim(),
          bgColor: s.announcementBgColor || '#8B1E3F',
          textColor: s.announcementTextColor || '#FEF3C7',
          marquee: Boolean(s.announcementMarquee),
        });
      } else {
        loadAnnouncement();
      }
    };
    window.addEventListener('swara:store-config-updated', handleConfigUpdate);
    return () => {
      active = false;
      window.removeEventListener('swara:store-config-updated', handleConfigUpdate);
    };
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
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-amber-200/70 shadow-xs no-print">
      {announcement === null ? (
        <div className="h-7 bg-[#8B1E3F]" aria-hidden="true" />
      ) : (
        announcement.isVisible &&
        announcement.text && (
          <div
            className="h-7 flex items-center justify-center text-[11px] sm:text-xs px-3 sm:px-4 text-center font-medium tracking-wide overflow-hidden"
            style={{
              backgroundColor: announcement.bgColor,
              color: announcement.textColor,
            }}
          >
            <span
              className={
                announcement.marquee
                  ? 'inline-block animate-marquee whitespace-nowrap'
                  : 'block truncate max-w-full'
              }
            >
              {announcement.text}
            </span>
          </div>
        )
      )}

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-4">
          <Link to="/" className="flex items-center gap-2 sm:gap-2.5 min-w-0 shrink">
            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[#8B1E3F] to-[#D97706] flex items-center justify-center text-white shadow-sm">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <span className="font-display text-base sm:text-xl font-bold text-[#8B1E3F] block leading-none truncate">
                SwaraEthnics
              </span>
              <span className="text-[9px] sm:text-[10px] uppercase tracking-[0.12em] sm:tracking-[0.2em] text-[#D97706] font-semibold block truncate">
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

          <div className="flex items-center gap-0.5 sm:gap-2.5 shrink-0">
            {isAuthenticated && !isAdmin && <CustomerNotificationBell />}
            <Link
              to="/wishlist"
              className="relative p-1.5 sm:p-2 rounded-full hover:bg-amber-50 text-stone-700 hover:text-[#8B1E3F] transition-colors"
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
              className="relative p-1.5 sm:p-2 rounded-full hover:bg-amber-50 text-stone-700 hover:text-[#8B1E3F] transition-colors"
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
                <UserProfileMenu variant="storefront" />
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
              className="lg:hidden p-1.5 sm:p-2 rounded-lg text-stone-700 hover:bg-amber-50"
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
                    const wasAdmin = isAdmin;
                    logout();
                    setMobileOpen(false);
                    navigate(wasAdmin ? '/admin/login' : '/login');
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
