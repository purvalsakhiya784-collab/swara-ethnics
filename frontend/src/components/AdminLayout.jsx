import {
  Suspense,
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { NavLink, Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Shirt,
  FolderTree,
  ClipboardList,
  Users,
  Ticket,
  Star,
  Heart,
  Bell,
  BarChart3,
  Boxes,
  Home,
  Video,
  Settings,
  UserCheck,
  LogOut,
  Menu,
  X,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  ExternalLink,
  Image as ImageIcon,
  FileText,
  Megaphone,
  Gift,
  CreditCard,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationContext';
import UserAvatar from './UserAvatar';
import { AdminProfileMenu } from './UserProfileMenu';

const SIDEBAR_ITEMS = [
  { label: 'Dashboard', to: '/admin', icon: LayoutDashboard, end: true },
  { label: 'Products', to: '/admin/products', icon: Shirt },
  { label: 'Categories', to: '/admin/categories', icon: FolderTree },
  { label: 'Orders', to: '/admin/orders', icon: ClipboardList },
  { label: 'Customers', to: '/admin/customers', icon: Users },
  { label: 'Coupons', to: '/admin/coupons', icon: Ticket },
  { label: 'Ads Management', to: '/admin/ads', icon: Megaphone },
  { label: 'Reviews', to: '/admin/reviews', icon: Star },
  { label: 'Wishlist', to: '/admin/wishlist', icon: Heart },
  { label: 'Notifications', to: '/admin/notifications', icon: Bell },
  { label: 'Analytics & Reports', to: '/admin/analytics', icon: BarChart3 },
  { label: 'Inventory Management', to: '/admin/inventory', icon: Boxes },
  { label: 'Homepage Manager', to: '/admin/homepage-products', icon: Home },
  { label: 'Homepage Hero Manager', to: '/admin/hero-banners', icon: ImageIcon },
  { label: 'Homepage Coupon Slider', to: '/admin/coupon-slider', icon: Gift },
  { label: 'Reels / Videos Manager', to: '/admin/reels', icon: Video },
  { label: 'Settings', to: '/admin/settings', icon: Settings },
  { label: 'Payment Settings', to: '/admin/payment-settings', icon: CreditCard },
  { label: 'Terms & Conditions', to: '/admin/terms', icon: FileText },
  { label: 'Admin Profile', to: '/admin/profile', icon: UserCheck },
];

const AdminShellContext = createContext(null);
let persistedDesktopSidebarScrollTop = 0;

function useHeaderStoreValue(store) {
  const [val, setVal] = useState(() => store.current.data);
  useEffect(() => {
    const listener = (next) => setVal(next);
    store.current.listeners.add(listener);
    return () => {
      store.current.listeners.delete(listener);
    };
  }, [store]);
  return val;
}

function AdminHeaderTitle({ store }) {
  const { title, subtitle } = useHeaderStoreValue(store);
  return (
    <div className="min-w-0">
      <h1 className="font-display text-xl sm:text-2xl font-bold text-[#8B1E3F] truncate">
        {title}
      </h1>
      {subtitle && (
        <p className="text-xs sm:text-sm text-stone-500 truncate">{subtitle}</p>
      )}
    </div>
  );
}

function AdminHeaderActions({ store }) {
  const { actions } = useHeaderStoreValue(store);
  return <>{actions}</>;
}

function AdminShellUI({
  title,
  subtitle,
  actions,
  headerStore,
  children,
}) {
  const { user, logout } = useAuth();
  const { unreadCount, unreadBadge } = useNotifications();
  const navigate = useNavigate();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const mainScrollRef = useRef(null);
  const desktopSidebarScrollRef = useRef(null);

  useEffect(() => {
    if (mainScrollRef.current) {
      mainScrollRef.current.scrollTop = 0;
    }
  }, [location.pathname]);

  useLayoutEffect(() => {
    if (
      desktopSidebarScrollRef.current &&
      desktopSidebarScrollRef.current.scrollTop !== persistedDesktopSidebarScrollTop
    ) {
      desktopSidebarScrollRef.current.scrollTop = persistedDesktopSidebarScrollTop;
    }
  }, [location.pathname]);

  const handleToggleCollapse = () => {
    setCollapsed((prev) => !prev);
  };

  const handleLogout = () => {
    logout();
    navigate('/admin/login');
  };

  const renderNavItems = (isMobile = false) => (
    <div
      ref={!isMobile ? desktopSidebarScrollRef : undefined}
      onScroll={
        !isMobile
          ? (e) => {
              persistedDesktopSidebarScrollTop = e.currentTarget.scrollTop;
            }
          : undefined
      }
      className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden admin-sidebar-scroll py-3 px-2.5 space-y-1"
    >
      {SIDEBAR_ITEMS.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => isMobile && setMobileOpen(false)}
            title={collapsed && !isMobile ? item.label : undefined}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs sm:text-sm font-medium transition-all ${
                isActive
                  ? 'bg-gradient-to-r from-[#D97706] to-[#B45309] text-white shadow-md font-semibold'
                  : 'text-amber-100/85 hover:bg-white/10 hover:text-white'
              } ${collapsed && !isMobile ? 'justify-center px-2' : ''}`
            }
          >
            <Icon className="w-4 h-4 shrink-0" />
            {(!collapsed || isMobile) && <span className="truncate">{item.label}</span>}
          </NavLink>
        );
      })}
    </div>
  );

  return (
    <div className="h-[100dvh] w-full overflow-hidden flex bg-[#FAF8F5] admin-print-root">
      {/* Desktop / Tablet Collapsible Sidebar */}
      <aside
        className={`hidden md:flex flex-col h-full shrink-0 overflow-hidden bg-gradient-to-b from-[#5E1128] via-[#7A1836] to-[#4A0E20] text-white border-r border-amber-900/30 transition-all duration-300 no-print ${
          collapsed ? 'w-20' : 'w-64'
        }`}
      >
        <div className="h-16 px-4 flex items-center justify-between border-b border-white/10 shrink-0">
          {!collapsed && (
            <Link to="/admin" className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#D97706] to-amber-400 flex items-center justify-center text-white shadow shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <span className="font-display text-base font-bold text-amber-50 block leading-none truncate">
                  Swara Ethnics
                </span>
                <span className="text-[10px] uppercase tracking-widest text-amber-300 font-semibold">
                  Admin Studio
                </span>
              </div>
            </Link>
          )}
          <button
            type="button"
            onClick={handleToggleCollapse}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-amber-100 transition-colors mx-auto"
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? (
              <ChevronRight className="w-4 h-4" />
            ) : (
              <ChevronLeft className="w-4 h-4" />
            )}
          </button>
        </div>

        {renderNavItems(false)}

        <div className="p-3 border-t border-white/10 space-y-1.5 shrink-0">
          <Link
            to="/admin/profile"
            className={`flex items-center gap-2.5 px-2.5 py-2 rounded-xl bg-white/10 hover:bg-white/15 transition-colors ${
              collapsed ? 'justify-center px-1.5' : ''
            }`}
            title={user?.name || 'Admin Profile'}
          >
            <UserAvatar user={user} size="sm" className="border border-amber-300/60" />
            {!collapsed && (
              <div className="min-w-0 text-left">
                <p className="text-xs font-bold text-amber-50 truncate">
                  {user?.name || 'Admin'}
                </p>
                <p className="text-[10px] text-amber-200/80 truncate">{user?.email}</p>
              </div>
            )}
          </Link>
          <Link
            to="/"
            className={`flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium text-amber-100/90 hover:bg-white/10 transition-colors ${
              collapsed ? 'justify-center px-2' : ''
            }`}
            title="View Storefront"
          >
            <ExternalLink className="w-4 h-4 shrink-0" />
            {!collapsed && <span>View Storefront</span>}
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className={`w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold text-rose-200 hover:bg-red-500/20 hover:text-white transition-colors ${
              collapsed ? 'justify-center px-2' : ''
            }`}
            title="Logout"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!collapsed && <span>Logout</span>}
          </button>
        </div>
      </aside>

      {/* Mobile Off-canvas Sidebar */}
      {mobileOpen && (
        <div
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-50 bg-black/55 backdrop-blur-xs md:hidden flex"
        >
          <aside
            onClick={(e) => e.stopPropagation()}
            className="w-72 max-w-[85vw] h-full flex flex-col bg-gradient-to-b from-[#5E1128] via-[#7A1836] to-[#4A0E20] text-white shadow-2xl"
          >
            <div className="h-16 px-4 flex items-center justify-between border-b border-white/10">
              <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 max-w-full">
                <div className="w-8 h-8 rounded-full bg-[#D97706] flex items-center justify-center text-white">
                  <Sparkles className="w-4 h-4" />
                </div>
                <span className="font-display text-base font-bold text-amber-50">
                  Swara Ethnics
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="p-1.5 rounded-lg bg-white/10 text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {renderNavItems(true)}
            <div className="p-3 border-t border-white/10 space-y-1.5">
              <Link
                to="/admin/profile"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15"
              >
                <UserAvatar user={user} size="sm" className="border border-amber-300/60" />
                <div className="min-w-0">
                  <p className="text-xs font-bold text-amber-50 truncate">
                    {user?.name || 'Admin'}
                  </p>
                  <p className="text-[10px] text-amber-200/80 truncate">{user?.email}</p>
                </div>
              </Link>
              <Link
                to="/"
                onClick={() => setMobileOpen(false)}
                className="flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-medium text-amber-100 hover:bg-white/10"
              >
                <ExternalLink className="w-4 h-4" />
                View Storefront
              </Link>
              <button
                type="button"
                onClick={handleLogout}
                className="w-full flex items-center gap-3 px-3 py-2 rounded-xl text-xs font-semibold text-rose-200 hover:bg-red-500/20"
              >
                <LogOut className="w-4 h-4" />
                Logout
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 h-full flex flex-col overflow-hidden">
        <header className="shrink-0 z-30 bg-white/95 backdrop-blur border-b border-amber-200/70 px-4 sm:px-6 lg:px-8 py-3.5 no-print">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="md:hidden p-2 rounded-xl border border-stone-200 text-[#8B1E3F] hover:bg-amber-50"
                aria-label="Open admin menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              {headerStore ? (
                <AdminHeaderTitle store={headerStore} />
              ) : (
                <div className="min-w-0">
                  <h1 className="font-display text-xl sm:text-2xl font-bold text-[#8B1E3F] truncate">
                    {title}
                  </h1>
                  {subtitle && (
                    <p className="text-xs sm:text-sm text-stone-500 truncate">{subtitle}</p>
                  )}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:gap-2.5 max-w-full">
              {headerStore ? <AdminHeaderActions store={headerStore} /> : actions}
              <Link
                to="/admin/notifications"
                className="relative p-2 rounded-full border border-stone-200 text-stone-600 hover:text-[#8B1E3F] hover:border-[#D97706] transition-colors"
                title={
                  unreadCount > 0
                    ? `${unreadCount} unread notifications`
                    : 'Notifications'
                }
                aria-label={
                  unreadCount > 0
                    ? `Notifications (${unreadCount} unread)`
                    : 'Notifications'
                }
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#8B1E3F] text-white text-[10px] font-bold flex items-center justify-center shadow-sm">
                    {unreadBadge}
                  </span>
                )}
              </Link>
              <div className="hidden sm:block">
                <AdminProfileMenu variant="admin" />
              </div>
            </div>
          </div>
        </header>

        <main
          ref={mainScrollRef}
          className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden admin-main-scroll p-4 sm:p-6 lg:p-8"
        >
          <div className="max-w-[1600px] w-full mx-auto">{children}</div>
        </main>
      </div>
    </div>
  );
}

export function AdminPersistentShell() {
  const headerStore = useRef({
    data: { title: '', subtitle: '', actions: null },
    listeners: new Set(),
  });

  const setHeader = useRef((next) => {
    headerStore.current.data = next;
    headerStore.current.listeners.forEach((fn) => fn(next));
  }).current;

  return (
    <AdminShellContext.Provider value={setHeader}>
      <AdminShellUI headerStore={headerStore}>
        <Suspense
          fallback={
            <div className="space-y-4 animate-pulse">
              <div className="h-8 w-56 bg-stone-200 rounded-xl" />
              <div className="h-64 bg-white rounded-2xl border border-stone-200" />
            </div>
          }
        >
          <Outlet />
        </Suspense>
      </AdminShellUI>
    </AdminShellContext.Provider>
  );
}

export default function AdminLayout({ title, subtitle, actions, children }) {
  const setHeader = useContext(AdminShellContext);

  useLayoutEffect(() => {
    if (!setHeader) return;
    setHeader({ title, subtitle, actions });
  });

  if (setHeader) {
    return <>{children}</>;
  }

  return (
    <AdminShellUI title={title} subtitle={subtitle} actions={actions}>
      {children}
    </AdminShellUI>
  );
}
