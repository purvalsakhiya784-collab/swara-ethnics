import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import api, { getErrorMessage } from '../utils/api';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';
import { useTerms } from './TermsContext';

const WishlistContext = createContext(null);
const PENDING_WISHLIST_KEY = 'swara_pending_wishlist';

export function WishlistProvider({ children }) {
  const { user, isAuthenticated } = useAuth();
  const { showToast } = useToast();
  const { requireTermsOrPrompt } = useTerms();
  const navigate = useNavigate();
  const location = useLocation();

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [pendingIds, setPendingIds] = useState([]);
  const hydratedUserIdRef = useRef(null);

  const setPending = (productId, active) => {
    setPendingIds((prev) => {
      const id = String(productId);
      if (active) {
        return prev.includes(id) ? prev : [...prev, id];
      }
      return prev.filter((item) => item !== id);
    });
  };

  const fetchWishlist = useCallback(async () => {
    if (!isAuthenticated || !user?._id) {
      setItems([]);
      setError('');
      setLoading(false);
      return [];
    }

    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/wishlist');
      const list = Array.isArray(data?.items) ? data.items : [];
      setItems(list);
      return list;
    } catch (err) {
      const msg = getErrorMessage(err, 'Unable to load your wishlist right now.');
      setError(msg);
      return [];
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, user?._id]);

  useEffect(() => {
    if (!isAuthenticated || !user?._id) {
      hydratedUserIdRef.current = null;
      setItems([]);
      setError('');
      setLoading(false);
      return;
    }

    if (hydratedUserIdRef.current === user._id) return;
    hydratedUserIdRef.current = user._id;

    const runHydration = async () => {
      let pendingProductId = null;
      try {
        pendingProductId = sessionStorage.getItem(PENDING_WISHLIST_KEY);
        if (pendingProductId) {
          sessionStorage.removeItem(PENDING_WISHLIST_KEY);
        }
      } catch {
        pendingProductId = null;
      }

      if (pendingProductId) {
        try {
          await api.post(`/wishlist/${pendingProductId}`);
          showToast('Saved to your wishlist!');
        } catch {
          // ignore if product no longer exists
        }
      }

      await fetchWishlist();
    };

    runHydration();
  }, [isAuthenticated, user?._id, fetchWishlist, showToast]);

  const wishlistedSet = useMemo(
    () =>
      new Set(
        items
          .map((entry) => String(entry.product?._id || entry.productId || ''))
          .filter(Boolean)
      ),
    [items]
  );

  const isWishlisted = useCallback(
    (productId) => wishlistedSet.has(String(productId || '')),
    [wishlistedSet]
  );

  const isPending = useCallback(
    (productId) => pendingIds.includes(String(productId || '')),
    [pendingIds]
  );

  const requireAuthForWishlist = useCallback(
    (productId) => {
      if (isAuthenticated) return true;
      try {
        if (productId) {
          sessionStorage.setItem(PENDING_WISHLIST_KEY, String(productId));
        }
      } catch {
        // ignore storage errors
      }
      showToast('Please sign in to save items to your wishlist', 'info');
      navigate('/login', {
        state: { from: `${location.pathname}${location.search}` },
      });
      return false;
    },
    [isAuthenticated, location.pathname, location.search, navigate, showToast]
  );

  const addToWishlist = useCallback(
    async (productId) => {
      if (!requireTermsOrPrompt('save items to your wishlist')) return false;
      if (!productId || !requireAuthForWishlist(productId)) return false;
      const id = String(productId);
      if (pendingIds.includes(id)) return false;
      if (wishlistedSet.has(id)) {
        showToast('Already in your wishlist', 'info');
        return true;
      }

      setPending(id, true);
      try {
        const { data } = await api.post(`/wishlist/${id}`);
        if (data?.item) {
          setItems((prev) => {
            const exists = prev.some(
              (entry) => String(entry.product?._id || entry.productId) === id
            );
            return exists ? prev : [data.item, ...prev];
          });
        } else {
          await fetchWishlist();
        }
        showToast('Added to your wishlist!');
        return true;
      } catch (err) {
        showToast(getErrorMessage(err, 'Failed to add to wishlist'), 'error');
        return false;
      } finally {
        setPending(id, false);
      }
    },
    [fetchWishlist, pendingIds, requireAuthForWishlist, showToast, wishlistedSet]
  );

  const removeFromWishlist = useCallback(
    async (productId) => {
      if (!requireTermsOrPrompt('update your wishlist')) return false;
      if (!productId || !isAuthenticated) return false;
      const id = String(productId);
      if (pendingIds.includes(id)) return false;

      setPending(id, true);
      try {
        await api.delete(`/wishlist/${id}`);
        setItems((prev) =>
          prev.filter((entry) => String(entry.product?._id || entry.productId) !== id)
        );
        showToast('Removed from wishlist', 'info');
        return true;
      } catch (err) {
        showToast(getErrorMessage(err, 'Failed to remove from wishlist'), 'error');
        return false;
      } finally {
        setPending(id, false);
      }
    },
    [isAuthenticated, pendingIds, showToast]
  );

  const toggleWishlist = useCallback(
    async (productId) => {
      if (!productId || !requireAuthForWishlist(productId)) return false;
      if (wishlistedSet.has(String(productId))) {
        return removeFromWishlist(productId);
      }
      return addToWishlist(productId);
    },
    [addToWishlist, removeFromWishlist, requireAuthForWishlist, wishlistedSet]
  );

  const clearWishlist = useCallback(async () => {
    if (!isAuthenticated) return false;
    setLoading(true);
    try {
      await api.delete('/wishlist');
      setItems([]);
      showToast('Wishlist cleared', 'info');
      return true;
    } catch (err) {
      showToast(getErrorMessage(err, 'Failed to clear wishlist'), 'error');
      return false;
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, showToast]);

  return (
    <WishlistContext.Provider
      value={{
        items,
        wishlistCount: items.length,
        loading,
        error,
        isWishlisted,
        isPending,
        toggleWishlist,
        addToWishlist,
        removeFromWishlist,
        clearWishlist,
        refreshWishlist: fetchWishlist,
      }}
    >
      {children}
    </WishlistContext.Provider>
  );
}

export const useWishlist = () => {
  const ctx = useContext(WishlistContext);
  if (!ctx) throw new Error('useWishlist must be used inside WishlistProvider');
  return ctx;
};
