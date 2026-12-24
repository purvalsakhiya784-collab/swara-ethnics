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
                <AdminDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/products"
            element={
              <ProtectedRoute adminOnly>
                <AdminProductsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/categories"
            element={
              <ProtectedRoute adminOnly>
                <AdminCategoriesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/homepage-products"
            element={
              <ProtectedRoute adminOnly>
                <AdminHomepageProductsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/hero-banners"
            element={
              <ProtectedRoute adminOnly>
                <AdminHeroManagerPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/orders"
            element={
              <ProtectedRoute adminOnly>
                <AdminOrdersPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/customers"
            element={
              <ProtectedRoute adminOnly>
                <AdminCustomersPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/coupons"
            element={
              <ProtectedRoute adminOnly>
                <AdminCouponsPage mode="coupons" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/offers"
            element={
              <ProtectedRoute adminOnly>
                <AdminCouponsPage mode="offers" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/reviews"
            element={
              <ProtectedRoute adminOnly>
                <AdminReviewsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/wishlist"
            element={
              <ProtectedRoute adminOnly>
                <AdminWishlistInsightsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/notifications"
            element={
              <ProtectedRoute adminOnly>
                <AdminNotificationsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/analytics"
            element={
              <ProtectedRoute adminOnly>
                <AdminAnalyticsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/inventory"
            element={
              <ProtectedRoute adminOnly>
                <AdminInventoryPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/reels"
            element={
              <ProtectedRoute adminOnly>
                <AdminReelsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/settings"
            element={
              <ProtectedRoute adminOnly>
                <AdminSettingsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/terms"
            element={
              <ProtectedRoute adminOnly>
                <AdminTermsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/ads"
            element={
              <ProtectedRoute adminOnly>
                <AdminAdsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/profile"
            element={
              <ProtectedRoute adminOnly>
                <AdminProfilePage />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </ErrorBoundary>
      </main>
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
