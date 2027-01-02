import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { Suspense, lazy, useEffect } from 'react';
import ErrorBoundary from './components/ErrorBoundary';
import { trackPageView } from './utils/analytics';
import { AuthProvider } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import { WishlistProvider } from './context/WishlistContext';
import { ToastProvider } from './context/ToastContext';
import { NotificationProvider } from './context/NotificationContext';
import { TermsProvider } from './context/TermsContext';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import FloatingActionButtons from './components/FloatingActionButtons';
import ProtectedRoute from './components/ProtectedRoute';
import TrustFeaturesSection from './components/TrustFeaturesSection';
import HomePage from './pages/HomePage';
import AdminLoginPage from './pages/AdminLoginPage';
import DelayedLoginModal from './components/DelayedLoginModal';
const AdPopupBanner = lazy(() => import('./components/AdPopupBanner'));
const ShopPage = lazy(() => import('./pages/ShopPage'));
const ProductDetailPage = lazy(() => import('./pages/ProductDetailPage'));
const CartPage = lazy(() => import('./pages/CartPage'));
const CheckoutPage = lazy(() => import('./pages/CheckoutPage'));
const OrdersPage = lazy(() => import('./pages/OrdersPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const WishlistPage = lazy(() => import('./pages/WishlistPage'));
const ReelsPage = lazy(() => import('./pages/ReelsPage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const TermsAndConditionsPage = lazy(() => import('./pages/TermsAndConditionsPage'));
const NotificationsPage = lazy(() => import('./pages/NotificationsPage'));
const AdminPersistentShell = lazy(() =>
  import('./components/AdminLayout').then((m) => ({ default: m.AdminPersistentShell }))
);
const AdminDashboardPage = lazy(() => import('./pages/AdminDashboardPage'));
const AdminProductsPage = lazy(() => import('./pages/AdminProductsPage'));
const AdminHomepageProductsPage = lazy(() => import('./pages/AdminHomepageProductsPage'));
const AdminHeroManagerPage = lazy(() => import('./pages/AdminHeroManagerPage'));
const AdminOrdersPage = lazy(() => import('./pages/AdminOrdersPage'));
const AdminCustomersPage = lazy(() => import('./pages/AdminCustomersPage'));
const AdminCouponsPage = lazy(() => import('./pages/AdminCouponsPage'));
const AdminInventoryPage = lazy(() => import('./pages/AdminInventoryPage'));
const AdminAnalyticsPage = lazy(() => import('./pages/AdminAnalyticsPage'));
const AdminReelsPage = lazy(() => import('./pages/AdminReelsPage'));
const AdminCategoriesPage = lazy(() => import('./pages/AdminCategoriesPage'));
const AdminProfilePage = lazy(() => import('./pages/AdminProfilePage'));
const AdminTermsPage = lazy(() => import('./pages/AdminTermsPage'));
const AdminAdsPage = lazy(() => import('./pages/AdminAdsPage'));
const AdminCouponSliderPage = lazy(() => import('./pages/AdminCouponSliderPage'));
const AdminPaymentSettingsPage = lazy(() => import('./pages/AdminPaymentSettingsPage'));
const AdminReviewsPage = lazy(() =>
  import('./pages/AdminWorkspacePages').then((m) => ({ default: m.AdminReviewsPage }))
);
const AdminWishlistInsightsPage = lazy(() =>
  import('./pages/AdminWorkspacePages').then((m) => ({ default: m.AdminWishlistInsightsPage }))
);
const AdminNotificationsPage = lazy(() =>
  import('./pages/AdminWorkspacePages').then((m) => ({ default: m.AdminNotificationsPage }))
);
const AdminSettingsPage = lazy(() =>
  import('./pages/AdminWorkspacePages').then((m) => ({ default: m.AdminSettingsPage }))
);

function AppShell() {
  const location = useLocation();
  const isAdminRoute = location.pathname.startsWith('/admin');

  useEffect(() => {
    if (import.meta.env.DEV) {
      console.debug('[Router]', { pathname: location.pathname, isAdminRoute });
    }
    if (!isAdminRoute) {
      trackPageView(location.pathname);
    }
  }, [isAdminRoute, location.pathname]);

  return (
    <ErrorBoundary>
      <div className="min-h-screen flex flex-col bg-[#FAF8F5]">
        {!isAdminRoute && <Navbar />}
        <main className="flex-1">
          <ErrorBoundary key={location.pathname}>
            <Suspense
              fallback={
                <div className="min-h-[60vh] flex items-center justify-center">
                  <div className="w-8 h-8 rounded-full border-2 border-[#8B1E3F] border-t-transparent animate-spin" />
                </div>
              }
            >
              <Routes>
                <Route path="/" element={<HomePage />} />
                <Route path="/shop" element={<ShopPage />} />
                <Route path="/product/:id" element={<ProductDetailPage />} />
                <Route path="/cart" element={<CartPage />} />
                <Route path="/reels" element={<ReelsPage />} />
                <Route path="/checkout" element={<CheckoutPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/admin/login" element={<AdminLoginPage />} />
                <Route path="/terms-and-conditions" element={<TermsAndConditionsPage />} />

                <Route
                  path="/orders"
                  element={
                    <ProtectedRoute>
                      <OrdersPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/profile"
                  element={
                    <ProtectedRoute>
                      <ProfilePage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/wishlist"
                  element={
                    <ProtectedRoute>
                      <WishlistPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/notifications"
                  element={
                    <ProtectedRoute>
                      <NotificationsPage />
                    </ProtectedRoute>
                  }
                />

                <Route
                  path="/admin"
                  element={
                    <ProtectedRoute adminOnly>
                      <AdminPersistentShell />
                    </ProtectedRoute>
                  }
                >
                  <Route index element={<AdminDashboardPage />} />
                  <Route path="dashboard" element={<AdminDashboardPage />} />
                  <Route path="products" element={<AdminProductsPage />} />
                  <Route path="categories" element={<AdminCategoriesPage />} />
                  <Route path="homepage-products" element={<AdminHomepageProductsPage />} />
                  <Route path="hero-banners" element={<AdminHeroManagerPage />} />
                  <Route path="orders" element={<AdminOrdersPage />} />
                  <Route path="customers" element={<AdminCustomersPage />} />
                  <Route path="coupons" element={<AdminCouponsPage />} />
                  <Route path="reviews" element={<AdminReviewsPage />} />
                  <Route path="wishlist" element={<AdminWishlistInsightsPage />} />
                  <Route path="notifications" element={<AdminNotificationsPage />} />
                  <Route path="analytics" element={<AdminAnalyticsPage />} />
                  <Route path="inventory" element={<AdminInventoryPage />} />
                  <Route path="reels" element={<AdminReelsPage />} />
                  <Route path="settings" element={<AdminSettingsPage />} />
                  <Route path="terms" element={<AdminTermsPage />} />
                  <Route path="ads" element={<AdminAdsPage />} />
                  <Route path="coupon-slider" element={<AdminCouponSliderPage />} />
                  <Route path="payment-settings" element={<AdminPaymentSettingsPage />} />
                  <Route path="profile" element={<AdminProfilePage />} />
                  <Route path="*" element={<Navigate to="/admin/dashboard" replace />} />
                </Route>
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </ErrorBoundary>
        </main>
        {!isAdminRoute && <TrustFeaturesSection />}
        {!isAdminRoute && <Footer />}
        {!isAdminRoute && <FloatingActionButtons />}
        {!isAdminRoute && <DelayedLoginModal />}
        {!isAdminRoute && (
          <Suspense fallback={null}>
            <AdPopupBanner />
          </Suspense>
        )}
      </div>
    </ErrorBoundary>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <TermsProvider>
            <NotificationProvider>
              <CartProvider>
                <WishlistProvider>
                  <AppShell />
                </WishlistProvider>
              </CartProvider>
            </NotificationProvider>
          </TermsProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
