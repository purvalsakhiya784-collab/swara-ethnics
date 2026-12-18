import { Link, useNavigate } from 'react-router-dom';
import { Trash2, Minus, Plus, ShoppingBag, ArrowRight } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { formatINR, resolveImageUrl } from '../utils/formatters';

export default function CartPage() {
  const { items, cartTotal, updateQuantity, removeFromCart } = useCart();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const handleQtyChange = (item, nextQty) => {
    const res = updateQuantity(item.productId, item.ageGroup, nextQty);
    if (!res.ok) {
      showToast(res.reason, 'error');
    }
  };

  if (items.length === 0) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center">
        <div className="w-16 h-16 rounded-full bg-amber-100 text-[#8B1E3F] flex items-center justify-center mx-auto mb-4">
          <ShoppingBag className="w-8 h-8" />
        </div>
        <h1 className="font-display text-3xl font-bold text-stone-900">Your Cart is Empty</h1>
        <p className="text-sm text-stone-600 mt-2">
          Explore our handcrafted Navratri and wedding Chaniya Cholis for kids.
        </p>
        <Link
          to="/shop"
          className="inline-flex items-center gap-2 mt-6 px-6 py-3 rounded-full bg-[#8B1E3F] text-white font-semibold text-sm hover:bg-[#6E1631]"
        >
          Start Shopping
          <ArrowRight className="w-4 h-4" />
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <h1 className="font-display text-3xl font-bold text-stone-900 mb-6">
        Shopping Cart ({items.reduce((s, i) => s + i.quantity, 0)} items)
      </h1>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-8 space-y-4">
          {items.map((item) => (
            <div
              key={`${item.productId}-${item.ageGroup}`}
              className="bg-white rounded-2xl p-4 sm:p-5 border border-stone-200 flex flex-col sm:flex-row gap-4 items-start sm:items-center"
            >
              <Link
                to={`/product/${item.productId}`}
                className="w-24 h-28 rounded-xl overflow-hidden bg-[#FAF8F5] border border-stone-200 shrink-0"
              >
                {item.image ? (
                  <img
                    src={resolveImageUrl(item.image)}
                    alt={item.name}
                    className="w-full h-full object-cover"
                  />
                ) : null}
              </Link>

              <div className="flex-1 min-w-0 w-full">
                <span className="text-xs font-semibold text-[#D97706] uppercase">
                  {item.category}
                </span>
                <Link
                  to={`/product/${item.productId}`}
                  className="block font-display text-lg font-bold text-stone-900 hover:text-[#8B1E3F] break-words leading-snug"
                >
                  {item.name}
                </Link>
                <div className="mt-1 flex flex-wrap gap-2 text-xs text-stone-600">
                  <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 font-semibold text-[#8B1E3F]">
                    Age: {item.ageGroup}
                  </span>
                  {item.lengthInches > 0 && (
                    <span className="px-2 py-0.5 rounded bg-stone-100">
                      Length: {item.lengthInches}&quot;
                    </span>
                  )}
                  <span className="text-stone-400">Stock left: {item.maxStock}</span>
                </div>
              </div>

              <div className="flex sm:flex-col items-center sm:items-end justify-between w-full sm:w-auto gap-3">
                <div className="text-left sm:text-right tabular-nums">
                  <p className="text-lg font-bold text-[#8B1E3F]">
                    {formatINR(item.price * item.quantity)}
                  </p>
                  <p className="text-xs text-stone-400">{formatINR(item.price)} each</p>
                </div>

                <div className="flex items-center gap-2">
                  <div className="inline-flex items-center border border-stone-200 rounded-full bg-[#FAF8F5]">
                    <button
                      onClick={() => handleQtyChange(item, item.quantity - 1)}
                      className="p-1.5 text-stone-600 hover:text-[#8B1E3F]"
                      aria-label="Decrease quantity"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="px-3 text-sm font-bold tabular-nums">
                      {item.quantity}
                    </span>
                    <button
                      onClick={() => handleQtyChange(item, item.quantity + 1)}
                      disabled={item.quantity >= item.maxStock}
                      className="p-1.5 text-stone-600 hover:text-[#8B1E3F] disabled:opacity-40"
                      aria-label="Increase quantity"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <button
                    onClick={() => {
                      removeFromCart(item.productId, item.ageGroup);
                      showToast('Removed item from cart', 'info');
                    }}
                    className="p-2 rounded-full text-stone-400 hover:text-red-600 hover:bg-red-50"
                    aria-label="Remove item"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="lg:col-span-4">
          <div className="bg-white rounded-2xl p-6 border border-amber-200/80 shadow-sm sticky top-24 space-y-4">
            <h2 className="font-display text-xl font-bold text-stone-900">
              Order Summary
            </h2>

            <div className="space-y-2.5 text-sm border-b border-stone-200 pb-4">
              <div className="flex justify-between text-stone-600">
                <span>Subtotal</span>
                <span className="font-semibold tabular-nums">{formatINR(cartTotal)}</span>
              </div>
              <div className="flex justify-between text-stone-600">
                <span>Festive Shipping</span>
                <span className="font-semibold text-emerald-700">FREE</span>
              </div>
            </div>

            <div className="flex justify-between items-baseline">
              <span className="font-bold text-stone-900">Total Payable</span>
              <span className="text-2xl font-bold text-[#8B1E3F] tabular-nums">
                {formatINR(cartTotal)}
              </span>
            </div>

            <button
              onClick={() => navigate('/checkout')}
              className="w-full py-3.5 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-md transition-colors"
            >
              Proceed to Checkout
              <ArrowRight className="w-4 h-4" />
            </button>

            <Link
              to="/shop"
              className="block text-center text-xs font-semibold text-stone-500 hover:text-[#8B1E3F]"
            >
              Continue Shopping
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
