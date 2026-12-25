import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { useEffect } from 'react';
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
import DelayedLoginModal from './components/DelayedLoginModal';
import FloatingActionButtons from './components/FloatingActionButtons';
import AdPopupBanner from './components/AdPopupBanner';
import ProtectedRoute from './components/ProtectedRoute';
import HomePage from './pages/HomePage';
import ShopPage from './pages/ShopPage';
import ProductDetailPage from './pages/ProductDetailPage';
import CartPage from './pages/CartPage';
import CheckoutPage from './pages/CheckoutPage';
import OrdersPage from './pages/OrdersPage';
import ProfilePage from './pages/ProfilePage';
import WishlistPage from './pages/WishlistPage';
import ReelsPage from './pages/ReelsPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import TermsAndConditionsPage from './pages/TermsAndConditionsPage';
import AdminDashboardPage from './pages/AdminDashboardPage';
import { AdminPersistentShell } from './components/AdminLayout';
import TrustFeaturesSection from './components/TrustFeaturesSection';
import AdminProductsPage from './pages/AdminProductsPage';
import AdminHomepageProductsPage from './pages/AdminHomepageProductsPage';
import AdminHeroManagerPage from './pages/AdminHeroManagerPage';
import AdminOrdersPage from './pages/AdminOrdersPage';
import AdminCustomersPage from './pages/AdminCustomersPage';
import AdminCouponsPage from './pages/AdminCouponsPage';
import AdminInventoryPage from './pages/AdminInventoryPage';
import AdminAnalyticsPage from './pages/AdminAnalyticsPage';
import AdminReelsPage from './pages/AdminReelsPage';
import AdminCategoriesPage from './pages/AdminCategoriesPage';
import AdminProfilePage from './pages/AdminProfilePage';
import AdminTermsPage from './pages/AdminTermsPage';
import AdminAdsPage from './pages/AdminAdsPage';
import {
  AdminReviewsPage,
  AdminWishlistInsightsPage,
  AdminNotificationsPage,
  AdminSettingsPage,
} from './pages/AdminWorkspacePages';

function AppShell() {
  const location = useLocation();
  const isAdminRoute = location.pathname.startsWith('/admin');

  useEffect(() => {
    if (!isAdminRoute) {
      trackPageView(location.pathname);
    }
  }, [isAdminRoute, location.pathname]);

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5]">
      {!isAdminRoute && <Navbar />}
      <main className="flex-1">
        <ErrorBoundary key={location.pathname}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/shop" element={<ShopPage />} />
          <Route path="/product/:id" element={<ProductDetailPage />} />
          <Route path="/cart" element={<CartPage />} />
          <Route path="/reels" element={<ReelsPage />} />
          <Route path="/checkout" element={<CheckoutPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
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
            path="/admin"
            element={
              <ProtectedRoute adminOnly>
                <AdminPersistentShell />
              </ProtectedRoute>
            }
          >
            <Route index element={<AdminDashboardPage />} />
            <Route path="products" element={<AdminProductsPage />} />
            <Route path="categories" element={<AdminCategoriesPage />} />
            <Route path="homepage-products" element={<AdminHomepageProductsPage />} />
            <Route path="hero-banners" element={<AdminHeroManagerPage />} />
            <Route path="orders" element={<AdminOrdersPage />} />
            <Route path="customers" element={<AdminCustomersPage />} />
            <Route path="coupons" element={<AdminCouponsPage mode="coupons" />} />
            <Route path="offers" element={<AdminCouponsPage mode="offers" />} />
            <Route path="reviews" element={<AdminReviewsPage />} />
            <Route path="wishlist" element={<AdminWishlistInsightsPage />} />
            <Route path="notifications" element={<AdminNotificationsPage />} />
            <Route path="analytics" element={<AdminAnalyticsPage />} />
            <Route path="inventory" element={<AdminInventoryPage />} />
            <Route path="reels" element={<AdminReelsPage />} />
            <Route path="settings" element={<AdminSettingsPage />} />
            <Route path="terms" element={<AdminTermsPage />} />
            <Route path="ads" element={<AdminAdsPage />} />
            <Route path="profile" element={<AdminProfilePage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </ErrorBoundary>
      </main>
      {!isAdminRoute && <TrustFeaturesSection />}
      {!isAdminRoute && <Footer />}
      {!isAdminRoute && <FloatingActionButtons />}
      {!isAdminRoute && <DelayedLoginModal />}
      {!isAdminRoute && <AdPopupBanner />}
    </div>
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
