import { Link } from 'react-router-dom';
import {
  Heart,
  ShoppingBag,
  Trash2,
  ArrowRight,
  RefreshCw,
} from 'lucide-react';
import { useWishlist } from '../context/WishlistContext';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import {
  formatINR,
  getDiscountPercent,
  getTotalStock,
  resolveImageUrl,
} from '../utils/formatters';

export default function WishlistPage() {
  const {
    items,
    loading,
    error,
    isPending,
    removeFromWishlist,
    clearWishlist,
    refreshWishlist,
  } = useWishlist();
  const { addToCart } = useCart();
  const { showToast } = useToast();

  const handleMoveToCart = async (product) => {
    const isAvailable =
      product &&
      product.isActive !== false &&
      (product.status === 'Active' || !product.status);

    if (!isAvailable) {
      showToast('This product is currently unavailable', 'error');
      return;
    }

    const availableVariant = (product.variants || []).find(
      (v) => Number(v.stock) > 0
    );

    if (!availableVariant) {
      showToast('This product is currently out of stock', 'error');
      return;
    }

    const res = await addToCart(product, availableVariant, 1);
    if (res?.ok) {
      showToast(
        `${product.name} (${availableVariant.ageGroup}) added to cart! Kept in your wishlist.`
      );
    } else if (res?.reason) {
      showToast(res.reason, 'error');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-stone-900">
            My Wishlist
          </h1>
          <p className="text-sm text-stone-600 mt-0.5">
            {items.length} saved {items.length === 1 ? 'item' : 'items'}
          </p>
        </div>

        {items.length > 0 && (
          <button
            type="button"
            disabled={loading}
            onClick={() => {
              if (window.confirm('Remove all items from your wishlist?')) {
                clearWishlist();
              }
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-semibold transition-colors disabled:opacity-50"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Clear Wishlist
          </button>
        )}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="bg-white rounded-2xl h-96 animate-pulse border border-stone-200"
            />
          ))}
        </div>
      ) : error ? (
        <div className="bg-white rounded-3xl p-10 text-center border border-red-200 space-y-4">
          <p className="text-sm text-red-600 font-medium">{error}</p>
          <button
            type="button"
            onClick={refreshWishlist}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#8B1E3F] text-white text-sm font-semibold hover:bg-[#6E1631] transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            Try Again
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white rounded-3xl p-10 sm:p-14 text-center border border-amber-200/70 max-w-lg mx-auto">
          <div className="w-16 h-16 rounded-full bg-rose-50 text-[#8B1E3F] flex items-center justify-center mx-auto mb-4">
            <Heart className="w-8 h-8" />
          </div>
          <h2 className="font-display text-2xl font-bold text-stone-900">
            Your wishlist is empty
          </h2>
          <p className="text-sm text-stone-600 mt-1.5">
            Tap the heart icon on any outfit you love to save it here for later.
          </p>
          <Link
            to="/shop"
            className="mt-6 inline-flex items-center gap-2 px-6 py-3 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] text-white text-sm font-semibold transition-colors"
          >
            Explore Collection
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {items.map((entry) => {
            const product = entry.product;
            if (!product) return null;

            const variants = product.variants || [];
            const firstVariant =
              variants.find((v) => Number(v.stock) > 0) || variants[0];
            const sellingPrice = firstVariant
              ? Number(firstVariant.price) || 0
              : Number(product.discountPrice || product.price) || 0;
            const mrpPrice = firstVariant?.mrp
              ? Number(firstVariant.mrp)
              : product.discountPrice && product.price
              ? Number(product.price)
              : 0;
            const discount = getDiscountPercent(sellingPrice, mrpPrice);
            const totalStock = getTotalStock(variants);
            const isAvailable =
              product.isActive !== false &&
              (product.status === 'Active' || !product.status);
            const inStock = isAvailable && totalStock > 0;
            const busy = isPending(product._id);

            return (
              <div
                key={entry._id || product._id}
                className="bg-white rounded-2xl border border-stone-200/80 overflow-hidden shadow-sm flex flex-col"
              >
                <Link
                  to={`/product/${product._id}`}
                  className="relative aspect-[4/5] bg-[#FAF8F5] overflow-hidden block group"
                >
                  {product.images?.[0]?.url ? (
                    <img
                      src={resolveImageUrl(product.images[0].url)}
                      alt={product.name}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-stone-400 text-sm">
                      No Image
                    </div>
                  )}

                  {discount > 0 && (
                    <span className="absolute top-3 right-3 px-2 py-0.5 rounded-md text-[11px] font-bold bg-[#8B1E3F] text-amber-100">
                      {discount}% OFF
                    </span>
                  )}

                  {!inStock && (
                    <div className="absolute inset-0 bg-stone-900/45 flex items-center justify-center">
                      <span className="px-3 py-1.5 rounded-full bg-white text-stone-900 text-xs font-bold uppercase tracking-wider">
                        {isAvailable ? 'Out of Stock' : 'Unavailable'}
                      </span>
                    </div>
                  )}
                </Link>

                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                          inStock
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-red-50 text-red-700'
                        }`}
                      >
                        {inStock
                          ? 'In Stock'
                          : isAvailable
                          ? 'Out of Stock'
                          : 'Unavailable'}
                      </span>
                    </div>

                    <Link
                      to={`/product/${product._id}`}
                      className="font-display text-base font-semibold text-stone-900 hover:text-[#8B1E3F] line-clamp-2 transition-colors"
                    >
                      {product.name}
                    </Link>

                    <div className="flex items-baseline gap-2 mt-1.5">
                      <span className="text-base font-bold text-[#8B1E3F]">
                        {formatINR(sellingPrice)}
                      </span>
                      {mrpPrice > sellingPrice && (
                        <span className="text-xs text-stone-400 line-through">
                          {formatINR(mrpPrice)}
                        </span>
                      )}
                      {discount > 0 && (
                        <span className="text-xs font-semibold text-emerald-700">
                          {discount}% off
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-stone-100">
                    <button
                      type="button"
                      disabled={!inStock}
                      onClick={() => handleMoveToCart(product)}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] disabled:bg-stone-200 disabled:text-stone-500 disabled:cursor-not-allowed text-white text-xs font-semibold transition-colors"
                    >
                      <ShoppingBag className="w-3.5 h-3.5" />
                      {inStock ? 'Move to Cart' : 'Unavailable'}
                    </button>

                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => removeFromWishlist(product._id)}
                      aria-label={`Remove ${product.name} from wishlist`}
                      title="Remove from Wishlist"
                      className="p-2 rounded-full border border-stone-200 text-stone-500 hover:text-red-600 hover:border-red-200 hover:bg-red-50 transition-colors disabled:opacity-50"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
