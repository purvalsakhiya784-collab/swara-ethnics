import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart } from 'lucide-react';
import { useWishlist } from '../context/WishlistContext';
import {
  formatINR,
  getDiscountPercent,
  getMinMaxPrice,
  getTotalStock,
  resolveImageUrl,
} from '../utils/formatters';

export default function ProductCard({ product }) {
  const { isWishlisted, isPending, toggleWishlist } = useWishlist();
  const [activeImgIdx, setActiveImgIdx] = useState(0);
  const [hovered, setHovered] = useState(false);
  const wishlisted = isWishlisted(product._id);
  const wishlistBusy = isPending(product._id);
  const { min, max } = getMinMaxPrice(product.variants);
  const totalStock = getTotalStock(product.variants);
  const firstVariant = product.variants?.[0];
  const discount = firstVariant ? getDiscountPercent(firstVariant.price, firstVariant.mrp) : 0;
  const images = product.images || [];

  useEffect(() => {
    if (!hovered || images.length <= 1) return undefined;
    const timer = setInterval(() => {
      setActiveImgIdx((prev) => (prev + 1) % images.length);
    }, 1200);
    return () => clearInterval(timer);
  }, [hovered, images.length]);

  return (
    <Link
      to={`/product/${product._id}`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => {
        setHovered(false);
        setActiveImgIdx(0);
      }}
      className="group bg-white rounded-2xl border border-stone-200/80 overflow-hidden shadow-sm hover:shadow-md hover:border-[#D97706]/60 transition-all flex flex-col"
    >
      <div className="relative aspect-[4/5] bg-[#FAF8F5] overflow-hidden">
        {images.length > 0 ? (
          (hovered ? images : [images[0]]).map((img, idx) => (
            <img
              key={`${img.url}-${idx}`}
              src={resolveImageUrl(img.url, { width: 600 })}
              alt={idx === 0 ? product.name : `${product.name} view ${idx + 1}`}
              width={400}
              height={500}
              loading="lazy"
              decoding="async"
              onError={(e) => {
                const fallback = resolveImageUrl('/uploads/samples/coord-magenta-1.jpg');
                if (e.currentTarget.src !== fallback && !e.currentTarget.dataset.fallbackApplied) {
                  e.currentTarget.dataset.fallbackApplied = '1';
                  e.currentTarget.src = fallback;
                }
              }}
              style={{
                transition:
                  'opacity 700ms cubic-bezier(0.4, 0, 0.2, 1), transform 700ms ease-out',
                willChange: 'opacity, transform',
              }}
              className={`absolute inset-0 w-full h-full object-cover ${
                idx === activeImgIdx ? 'opacity-100' : 'opacity-0 pointer-events-none'
              } ${hovered && idx === activeImgIdx ? 'scale-105' : 'scale-100'}`}
            />
          ))
        ) : (
          <div className="w-full h-full flex items-center justify-center text-stone-400 text-sm">
            No Image
          </div>
        )}

        {images.length > 1 && (
          <div
            className={`hidden sm:flex items-center gap-1 px-2 py-1 rounded-full bg-black/25 backdrop-blur-[2px] absolute bottom-2.5 left-1/2 -translate-x-1/2 z-10 transition-opacity duration-700 pointer-events-none ${
              hovered ? 'opacity-100' : 'opacity-0'
            }`}
          >
            {images.map((_, idx) => (
              <span
                key={idx}
                className={`h-1.5 rounded-full transition-all duration-700 ${
                  idx === activeImgIdx ? 'w-3.5 bg-[#D97706]' : 'w-1.5 bg-white/65'
                }`}
              />
            ))}
          </div>
        )}

        <button
          type="button"
          disabled={wishlistBusy}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            toggleWishlist(product._id);
          }}
          aria-label={wishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
          title={wishlisted ? 'Remove from Wishlist' : 'Add to Wishlist'}
          className={`absolute top-2 left-2 sm:top-3 sm:left-3 z-20 w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center shadow-sm backdrop-blur-xs transition-all duration-200 ${
            wishlisted
              ? 'bg-white text-[#8B1E3F] scale-105'
              : 'bg-white/85 text-stone-600 hover:text-[#8B1E3F] hover:scale-105'
          } ${wishlistBusy ? 'opacity-60 animate-pulse' : ''}`}
        >
          <Heart
            className={`w-4 h-4 transition-transform ${
              wishlisted ? 'fill-[#8B1E3F] text-[#8B1E3F]' : ''
            }`}
          />
        </button>

        {discount > 0 && (
          <span className="absolute top-2 right-2 sm:top-3 sm:right-3 z-10 px-1.5 sm:px-2 py-0.5 rounded-md text-[10px] sm:text-[11px] font-bold bg-[#8B1E3F] text-amber-100">
            {discount}% OFF
          </span>
        )}

        {(totalStock === 0 || product.status === 'Out of Stock') && (
          <div className="absolute inset-0 z-10 bg-stone-900/45 flex items-center justify-center">
            <span className="px-3 py-1.5 rounded-full bg-white text-stone-900 text-xs font-bold uppercase tracking-wider">
              Sold Out
            </span>
          </div>
        )}
      </div>

      <div className="p-2.5 sm:p-4 flex-1 flex flex-col justify-between gap-2 sm:gap-2.5">
        {images.length > 1 && (
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {images.map((img, idx) => (
              <button
                key={`${img.url}-${idx}`}
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  setActiveImgIdx(idx);
                }}
                className={`w-9 h-11 rounded-md overflow-hidden border-2 shrink-0 transition-all ${
                  idx === activeImgIdx
                    ? 'border-[#8B1E3F]'
                    : 'border-stone-200 opacity-75 hover:opacity-100'
                }`}
                title={`View photo ${idx + 1}`}
              >
                <img
                  src={resolveImageUrl(img.url)}
                  alt=""
                  onError={(e) => {
                    const fallback = resolveImageUrl('/uploads/samples/coord-magenta-1.jpg');
                    if (e.currentTarget.src !== fallback && !e.currentTarget.dataset.fallbackApplied) {
                      e.currentTarget.dataset.fallbackApplied = '1';
                      e.currentTarget.src = fallback;
                    }
                  }}
                  className="w-full h-full object-cover"
                />
              </button>
            ))}
          </div>
        )}
        <div>
          <p className="text-xs text-[#D97706] font-semibold uppercase tracking-wide">
            {[product.fabric, product.workType].filter(Boolean).join(' • ') ||
              product.productType ||
              product.category}
          </p>
          <h3 className="font-display text-sm sm:text-base font-semibold text-stone-900 mt-0.5 line-clamp-2 group-hover:text-[#8B1E3F] transition-colors">
            {product.name}
          </h3>
        </div>

        <div>
          <div className="flex flex-wrap gap-1 mb-2.5">
            {(product.variants || []).slice(0, 4).map((v) => (
              <span
                key={v.ageGroup}
                className={`text-[10px] px-1.5 py-0.5 rounded border ${
                  v.stock > 0
                    ? 'bg-[#FAF8F5] border-stone-200 text-stone-600'
                    : 'bg-stone-100 border-stone-200 text-stone-400 line-through'
                }`}
              >
                {v.ageGroup}
              </span>
            ))}
            {(product.variants || []).length > 4 && (
              <span className="text-[10px] px-1.5 py-0.5 text-stone-500">
                +{product.variants.length - 4}
              </span>
            )}
          </div>

          <div className="flex items-baseline justify-between gap-1 pt-2 border-t border-stone-100">
            <div className="flex items-baseline gap-1 sm:gap-1.5 tabular-nums min-w-0">
              <span className="text-sm sm:text-base font-bold text-[#8B1E3F] truncate">
                {min === max ? formatINR(min) : `${formatINR(min)} – ${formatINR(max)}`}
              </span>
              {firstVariant?.mrp > firstVariant?.price && min === max && (
                <span className="text-[11px] sm:text-xs text-stone-400 line-through hidden sm:inline">
                  {formatINR(firstVariant.mrp)}
                </span>
              )}
            </div>
            <span className="text-[11px] sm:text-xs font-medium text-stone-500 shrink-0">{product.color}</span>
          </div>
        </div>
      </div>
    </Link>
  );
}
