import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import api from '../utils/api';
import { trackAddToCart } from '../utils/analytics';
import { useAuth } from './AuthContext';
import { useTerms } from './TermsContext';
import { useToast } from './ToastContext';

const CartContext = createContext(null);
const CART_KEY = 'rangoli_cart';

const readLocalCart = () => {
  try {
    const saved = localStorage.getItem(CART_KEY);
    return saved ? JSON.parse(saved) : [];
  } catch {
    return [];
  }
};

const mergeCartItems = (serverItems = [], localItems = []) => {
  const merged = [...serverItems];
  for (const local of localItems) {
    const idx = merged.findIndex(
      (s) => s.productId === local.productId && s.ageGroup === local.ageGroup
    );
    if (idx === -1) {
      merged.push(local);
    }
  }
  return merged;
};

export function CartProvider({ children }) {
  const { user, isAuthenticated } = useAuth();
  const { hasAcceptedLatest, isBlocked, setPendingCartAction } = useTerms();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [items, setItems] = useState(readLocalCart);
  const hydratedUserIdRef = useRef(null);
  const prevAuthRef = useRef(isAuthenticated);

  useEffect(() => {
    let active = true;

    if (isAuthenticated && user?._id) {
      if (hydratedUserIdRef.current === user._id) return;

      const localAtLogin = prevAuthRef.current ? [] : readLocalCart();
      api
        .get('/auth/cart')
        .then(async ({ data }) => {
          if (!active) return;
          const serverCart = Array.isArray(data?.cart) ? data.cart : [];
          const nextItems =
            localAtLogin.length > 0 ? mergeCartItems(serverCart, localAtLogin) : serverCart;

          hydratedUserIdRef.current = user._id;
          setItems(nextItems);
          localStorage.setItem(CART_KEY, JSON.stringify(nextItems));

          if (localAtLogin.length > 0 && nextItems.length !== serverCart.length) {
            await api.put('/auth/cart', { items: nextItems }).catch(() => {});
          }
        })
        .catch(() => {
          if (active) {
            hydratedUserIdRef.current = user._id;
          }
        });
    } else if (prevAuthRef.current && !isAuthenticated) {
      hydratedUserIdRef.current = null;
      setItems([]);
      localStorage.removeItem(CART_KEY);
    }

    prevAuthRef.current = isAuthenticated;
    return () => {
      active = false;
    };
  }, [isAuthenticated, user?._id]);

  useEffect(() => {
    localStorage.setItem(CART_KEY, JSON.stringify(items));
    if (isAuthenticated && user?._id && hydratedUserIdRef.current === user._id) {
      api.put('/auth/cart', { items }).catch(() => {});
    }
  }, [items, isAuthenticated, user?._id]);

  const addToCart = useCallback(
    (product, variant, quantity = 1, options = {}) => {
      if (!isAuthenticated) {
        return {
          ok: false,
          requireAuth: true,
          reason: 'Please sign in to add items to your cart',
        };
      }
      if (!product || !variant) return { ok: false, reason: 'Select an age size first' };
      if (variant.stock <= 0) return { ok: false, reason: 'Selected size is out of stock' };
      if (quantity > variant.stock) {
        return {
          ok: false,
          reason: `Only ${variant.stock} pieces available in ${variant.ageGroup}`,
        };
      }
      if (!options?.skipTermsCheck) {
        if (isBlocked) {
          return {
            ok: false,
            reason: 'Your account access is restricted by Admin. Please contact support.',
          };
        }
        if (!hasAcceptedLatest) {
          setPendingCartAction({
            product,
            variant,
            quantity,
            returnTo: `${location.pathname}${location.search || ''}`,
          });
          showToast(
            'Please accept our Terms & Conditions before adding products to your cart.',
            'info'
          );
          navigate('/terms-and-conditions', { state: { fromCart: true } });
          return {
            ok: false,
            requireTerms: true,
          };
        }
      }

    let result = { ok: true };
    setItems((prev) => {
      const idx = prev.findIndex(
        (i) => i.productId === product._id && i.ageGroup === variant.ageGroup
      );

      if (idx > -1) {
        const currentQty = prev[idx].quantity;
        const desiredQty = currentQty + quantity;
        if (desiredQty > variant.stock) {
          result = {
            ok: false,
            reason: `Only ${variant.stock} pieces available in ${variant.ageGroup}`,
          };
          return prev;
        }
        const updated = [...prev];
        updated[idx] = {
          ...updated[idx],
          quantity: desiredQty,
          price: variant.price,
          mrp: variant.mrp || 0,
          maxStock: variant.stock,
        };
        return updated;
      }

      if (quantity > variant.stock) {
        result = {
          ok: false,
          reason: `Only ${variant.stock} pieces available in ${variant.ageGroup}`,
        };
        return prev;
      }

      return [
        ...prev,
        {
          productId: product._id,
          name: product.name,
          slug: product.slug,
          image: product.images?.[0]?.url || '',
          category: product.category,
          color: product.color,
          ageGroup: variant.ageGroup,
          lengthInches: variant.lengthInches,
          price: variant.price,
          mrp: variant.mrp || 0,
          maxStock: variant.stock,
          quantity,
        },
      ];
    });

    if (result.ok) {
      trackAddToCart(product);
    }

    return result;
  },
  [
    isAuthenticated,
    isBlocked,
    hasAcceptedLatest,
    setPendingCartAction,
    location.pathname,
    location.search,
    showToast,
    navigate,
  ]
  );

  const updateQuantity = useCallback((productId, ageGroup, nextQty) => {
    if (nextQty <= 0) {
      setItems((prev) =>
        prev.filter((i) => !(i.productId === productId && i.ageGroup === ageGroup))
      );
      return { ok: true };
    }

    let result = { ok: true };
    setItems((prev) =>
      prev.map((item) => {
        if (item.productId !== productId || item.ageGroup !== ageGroup) return item;
        if (nextQty > item.maxStock) {
          result = {
            ok: false,
            reason: `Only ${item.maxStock} left in stock for ${ageGroup}`,
          };
          return item;
        }
        return { ...item, quantity: nextQty };
      })
    );
    return result;
  },
  [
    isAuthenticated,
    isBlocked,
    hasAcceptedLatest,
    setPendingCartAction,
    location.pathname,
    location.search,
    showToast,
    navigate,
  ]
  );

  const removeFromCart = useCallback((productId, ageGroup) => {
    setItems((prev) =>
      prev.filter((i) => !(i.productId === productId && i.ageGroup === ageGroup))
    );
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
  }, []);

  const cartCount = items.reduce((sum, i) => sum + i.quantity, 0);
  const cartTotal = items.reduce((sum, i) => sum + i.price * i.quantity, 0);

  return (
    <CartContext.Provider
      value={{
        items,
        cartCount,
        cartTotal,
        addToCart,
        updateQuantity,
        removeFromCart,
        clearCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within CartProvider');
  return ctx;
}
