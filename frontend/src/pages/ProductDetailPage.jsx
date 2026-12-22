import { useEffect, useRef, useState } from 'react';
import { useParams, Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ShoppingBag,
  MessageCircle,
  Ruler,
  Sparkles,
  Check,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  ZoomIn,
  Minus,
  Plus,
  Heart,
} from 'lucide-react';
import api, { getErrorMessage } from '../utils/api';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { useToast } from '../context/ToastContext';
import SizeChartModal from '../components/SizeChartModal';
import ShoppableReelCard from '../components/ShoppableReelCard';
import ProductReviewsSection from '../components/ProductReviewsSection';
import {
  formatINR,
  getDiscountPercent,
  buildWhatsAppOrderUrl,
  resolveImageUrl,
} from '../utils/formatters';

export default function ProductDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { addToCart } = useCart();
  const { isWishlisted, isPending, toggleWishlist } = useWishlist();
  const { showToast } = useToast();

  const [product, setProduct] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeImgIdx, setActiveImgIdx] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const [galleryPaused, setGalleryPaused] = useState(false);
  const touchStartX = useRef(null);
  const [selectedVariant, setSelectedVariant] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [sizeChartOpen, setSizeChartOpen] = useState(false);
  const [productReels, setProductReels] = useState([]);
  const [whatsappNumber, setWhatsappNumber] = useState('919876543210');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');

    Promise.all([
      api.get(`/products/${id}`),
      api.get('/orders/config').catch(() => null),
      api.get('/reels', { params: { productId: id } }).catch(() => null),
    ])
      .then(([prodRes, cfgRes, reelsRes]) => {
        if (!active) return;
        const p = prodRes?.data;
        if (!p || typeof p !== 'object' || !p._id) {
          setError('Product not found');
          setProduct(null);
          return;
        }
        setProduct(p);
        const firstInStock =
          (p.variants || []).find((v) => v.stock > 0) || p.variants?.[0] || null;
        setSelectedVariant(firstInStock);
        setActiveImgIdx(0);
        setQuantity(1);
        if (cfgRes?.data?.storeWhatsappNumber) {
          setWhatsappNumber(cfgRes.data.storeWhatsappNumber);
        }
        setProductReels(
          Array.isArray(reelsRes?.data?.reels) ? reelsRes.data.reels : []
        );
      })
      .catch((err) => {
        if (active) setError(getErrorMessage(err, 'Product not found'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id]);

  const galleryCount = product?.images?.length || 0;

  useEffect(() => {
    if (galleryCount <= 1 || galleryPaused || zoomed) return undefined;
    const timer = setInterval(() => {
      setActiveImgIdx((prev) => (prev + 1) % galleryCount);
    }, 3800);
    return () => clearInterval(timer);
  }, [galleryCount, galleryPaused, zoomed, activeImgIdx]);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
          <div className="aspect-[4/5] bg-white rounded-3xl animate-pulse border border-stone-200" />
          <div className="space-y-4">
            <div className="h-8 bg-white rounded-xl w-3/4 animate-pulse" />
            <div className="h-6 bg-white rounded-xl w-1/3 animate-pulse" />
            <div className="h-32 bg-white rounded-xl animate-pulse" />
            <ProductReviewsSection productId={product._id} productName={product.name} />
    </div>
          <ProductReviewsSection productId={product._id} productName={product.name} />
    </div>
        <ProductReviewsSection productId={product._id} productName={product.name} />
    </div>
    );
  }

  if (error || !product) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center">
        <h2 className="font-display text-2xl font-bold text-stone-900">
          {error || 'Product not found'}
        </h2>
        <Link
          to="/shop"
          className="inline-flex items-center gap-2 mt-4 px-5 py-2.5 rounded-full bg-[#8B1E3F] text-white text-sm font-semibold"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Shop
        </Link>
        <ProductReviewsSection productId={product._id} productName={product.name} />
    </div>
    );
  }

  const images = product.images?.length
    ? product.images
    : [{ url: '', public_id: '' }];
  const activeImage = images[activeImgIdx]?.url || '';
  const discount = selectedVariant
    ? getDiscountPercent(selectedVariant.price, selectedVariant.mrp)
    : 0;

  const handleSelectVariant = (variant) => {
    setSelectedVariant(variant);
    setQuantity(1);
  };

  const handleAddToCart = () => {
    if (!selectedVariant) {
      showToast('Please select an age size first', 'error');
      return;
    }
    const res = addToCart(product, selectedVariant, quantity);
    if (res.ok) {
      showToast(`Added ${product.name} (${selectedVariant.ageGroup}) to cart!`);
    } else {
      showToast(res.reason, 'error');
      if (res.requireAuth) {
        navigate('/login', { state: { from: location.pathname } });
      }
    }
  };

  const whatsappUrl = buildWhatsAppOrderUrl({
    phone: whatsappNumber,
    productName: product.name,
    ageGroup: selectedVariant?.ageGroup || 'Any Size',
    price: selectedVariant?.price || 0,
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <Link
        to="/shop"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-stone-600 hover:text-[#8B1E3F] mb-6"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Catalog
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">
        <div className="lg:col-span-6 space-y-4">
          <div
            onClick={() => setZoomed((z) => !z)}
            onMouseEnter={() => setGalleryPaused(true)}
            onMouseLeave={() => setGalleryPaused(false)}
            onTouchStart={(e) => {
              touchStartX.current = e.touches?.[0]?.clientX ?? null;
            }}
            onTouchEnd={(e) => {
              if (touchStartX.current === null || images.length <= 1) return;
              const endX = e.changedTouches?.[0]?.clientX ?? touchStartX.current;
              const diff = touchStartX.current - endX;
              if (diff > 40) {
                setActiveImgIdx((prev) => (prev + 1) % images.length);
                setZoomed(false);
              } else if (diff < -40) {
                setActiveImgIdx((prev) => (prev - 1 + images.length) % images.length);
                setZoomed(false);
              }
              touchStartX.current = null;
            }}
            className="relative aspect-[4/5] bg-white rounded-3xl border border-amber-200/80 overflow-hidden cursor-zoom-in shadow-sm"
          >
            {activeImage ? (
              <div
                className="flex h-full transition-transform duration-500 ease-in-out"
                style={{ transform: `translateX(-${activeImgIdx * 100}%)` }}
              >
                {images.map((img, idx) => (
                  <div key={`${img.url}-${idx}`} className="w-full h-full shrink-0 overflow-hidden">
                    <img
                      src={resolveImageUrl(img.url)}
                      alt={`${product.name} ${idx + 1}`}
                      className={`w-full h-full object-cover transition-transform duration-500 ${
                        zoomed && idx === activeImgIdx
                          ? 'scale-150 cursor-zoom-out'
                          : 'scale-100'
                      }`}
                    />
                    <ProductReviewsSection productId={product._id} productName={product.name} />
    </div>
                ))}
                <ProductReviewsSection productId={product._id} productName={product.name} />
    </div>
            ) : (
              <div className="w-full h-full flex items-center justify-center text-stone-400">
                No Image Available
                <ProductReviewsSection productId={product._id} productName={product.name} />
    </div>
            )}

            {images.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveImgIdx((prev) => (prev - 1 + images.length) % images.length);
                    setZoomed(false);
                  }}
                  aria-label="Previous image"
                  className="absolute left-3 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-[#FAF8F5]/90 hover:bg-[#8B1E3F] text-[#8B1E3F] hover:text-white border border-amber-300/80 shadow-md flex items-center justify-center transition-all"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setActiveImgIdx((prev) => (prev + 1) % images.length);
                    setZoomed(false);
                  }}
                  aria-label="Next image"
                  className="absolute right-3 top-1/2 -translate-y-1/2 z-10 w-9 h-9 rounded-full bg-[#FAF8F5]/90 hover:bg-[#8B1E3F] text-[#8B1E3F] hover:text-white border border-amber-300/80 shadow-md flex items-center justify-center transition-all"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
                <div className="absolute bottom-3.5 left-1/2 -translate-x-1/2 z-10 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#FAF8F5]/85 border border-amber-200/80 shadow-sm">
                  {images.map((_, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setActiveImgIdx(idx);
                        setZoomed(false);
                      }}
                      aria-label={`View image ${idx + 1}`}
                      className={`h-2 rounded-full transition-all ${
                        idx === activeImgIdx
                          ? 'w-5 bg-[#8B1E3F]'
                          : 'w-2 bg-amber-600/40 hover:bg-amber-600/70'
                      }`}
                    />
                  ))}
                  <ProductReviewsSection productId={product._id} productName={product.name} />
    </div>
              </>
            )}

            <span className="absolute bottom-3 right-3 z-10 px-2.5 py-1 rounded-full bg-white/90 text-stone-700 text-xs font-medium inline-flex items-center gap-1 shadow">
              <ZoomIn className="w-3.5 h-3.5 text-[#8B1E3F]" />
              {zoomed ? 'Click to reset' : 'Click to zoom'}
            </span>
            <ProductReviewsSection productId={product._id} productName={product.name} />
    </div>

          {images.length > 1 && (
            <div className="flex gap-3 overflow-x-auto pb-1">
              {images.map((img, idx) => (
                <button
                  key={`${img.url}-${idx}`}
                  onClick={() => {
                    setActiveImgIdx(idx);
                    setZoomed(false);
                  }}
                  className={`w-20 h-24 rounded-xl overflow-hidden border-2 shrink-0 transition-all ${
                    idx === activeImgIdx
                      ? 'border-[#8B1E3F] ring-2 ring-[#8B1E3F]/20'
                      : 'border-stone-200 opacity-75 hover:opacity-100'
                  }`}
                >
                  <img
                    src={resolveImageUrl(img.url)}
                    alt={`${product.name} view ${idx + 1}`}
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
              <ProductReviewsSection productId={product._id} productName={product.name} />
    </div>
          )}
          <ProductReviewsSection productId={product._id} productName={product.name} />
    </div>

        <div className="lg:col-span-6 space-y-6">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="px-3 py-1 rounded-full bg-amber-100 text-[#8B1E3F] text-xs font-semibold">
                {product.category}
              </span>
              {product.isFeatured && (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#D97706] text-white text-xs font-semibold">
                  <Sparkles className="w-3 h-3" />
                  Festive Bestseller
                </span>
              )}
              <ProductReviewsSection productId={product._id} productName={product.name} />
    </div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-stone-900">
              {product.name}
            </h1>
            <p className="mt-3 text-sm sm:text-base text-stone-600 leading-relaxed">
              {product.description}
            </p>
            <ProductReviewsSection productId={product._id} productName={product.name} />
    </div>

          {selectedVariant && (
            <div className="p-4 rounded-2xl bg-white border border-amber-200/80 flex flex-wrap items-baseline justify-between gap-3">
              <div className="flex items-baseline gap-2.5 tabular-nums">
                <span className="text-3xl font-bold text-[#8B1E3F]">
                  {formatINR(selectedVariant.price)}
                </span>
                {selectedVariant.mrp > selectedVariant.price && (
                  <>
                    <span className="text-base text-stone-400 line-through">
                      {formatINR(selectedVariant.mrp)}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-xs font-bold">
                      Save {discount}%
                    </span>
                  </>
                )}
                <ProductReviewsSection productId={product._id} productName={product.name} />
    </div>

              <span
                className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                  selectedVariant.stock === 0
                    ? 'bg-red-100 text-red-700'
                    : selectedVariant.stock <= 2
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-emerald-100 text-emerald-800'
                }`}
              >
                {selectedVariant.stock === 0
                  ? 'Out of Stock'
                  : selectedVariant.stock <= 2
                  ? `Hurry! Only ${selectedVariant.stock} left`
                  : `In Stock (${selectedVariant.stock} available)`}
              </span>
              <ProductReviewsSection productId={product._id} productName={product.name} />
    </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-bold text-stone-800">
                Select Kid&apos;s Age Size
              </span>
              <button
                type="button"
                onClick={() => setSizeChartOpen(true)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8B1E3F] hover:underline"
              >
                <Ruler className="w-4 h-4" />
                View Size Chart (Inches)
              </button>
              <ProductReviewsSection productId={product._id} productName={product.name} />
    </div>

            <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
              {(product.variants || []).map((v) => {
                const isSelected = selectedVariant?.ageGroup === v.ageGroup;
                const disabled = v.stock <= 0;
                return (
                  <button
                    key={v.ageGroup}
                    type="button"
                    disabled={disabled}
                    onClick={() => handleSelectVariant(v)}
                    className={`relative px-3 py-2.5 rounded-xl border text-left transition-all ${
                      disabled
                        ? 'bg-stone-100 border-stone-200 text-stone-400 cursor-not-allowed opacity-65'
                        : isSelected
                        ? 'bg-[#8B1E3F] text-white border-[#8B1E3F] shadow-sm'
                        : 'bg-white text-stone-800 border-stone-200 hover:border-[#8B1E3F]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className={`text-sm font-bold ${disabled ? 'line-through' : ''}`}>
                        {v.ageGroup}
                      </span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-amber-300" />}
                      <ProductReviewsSection productId={product._id} productName={product.name} />
    </div>
                    <div
                      className={`text-[11px] mt-0.5 ${
                        isSelected ? 'text-amber-100' : 'text-stone-500'
                      }`}
                    >
                      {v.lengthInches ? `Len: ${v.lengthInches}"` : formatINR(v.price)}
                      <ProductReviewsSection productId={product._id} productName={product.name} />
    </div>
                  </button>
                );
              })}
              <ProductReviewsSection productId={product._id} productName={product.name} />
    </div>
            <ProductReviewsSection productId={product._id} productName={product.name} />
    </div>

          {selectedVariant && selectedVariant.stock > 0 && (
            <div className="flex items-center gap-4">
              <span className="text-sm font-semibold text-stone-700">Quantity</span>
              <div className="inline-flex items-center border border-stone-300 rounded-full bg-white">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="p-2 text-stone-600 hover:text-[#8B1E3F]"
                  aria-label="Decrease quantity"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="px-4 text-sm font-bold tabular-nums">{quantity}</span>
                <button
                  type="button"
                  onClick={() =>
                    setQuantity((q) => Math.min(selectedVariant.stock, q + 1))
                  }
                  className="p-2 text-stone-600 hover:text-[#8B1E3F]"
                  aria-label="Increase quantity"
                >
                  <Plus className="w-4 h-4" />
                </button>
                <ProductReviewsSection productId={product._id} productName={product.name} />
    </div>
              <ProductReviewsSection productId={product._id} productName={product.name} />
    </div>
          )}

          <div className="flex flex-col sm:flex-row gap-3 pt-1">
            <button
              type="button"
              disabled={!selectedVariant || selectedVariant.stock <= 0}
              onClick={handleAddToCart}
              className="flex-1 inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] disabled:bg-stone-300 disabled:cursor-not-allowed text-white font-semibold text-sm shadow-md transition-colors"
            >
              <ShoppingBag className="w-4 h-4" />
              {selectedVariant?.stock > 0 ? 'Add to Cart' : 'Out of Stock'}
            </button>

            <a
              href={whatsappUrl}
              target="_blank"
              rel="noreferrer"
              className="flex-1 inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm shadow-md transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              Order / Inquire on WhatsApp
            </a>
            <ProductReviewsSection productId={product._id} productName={product.name} />
    </div>

          <button
            type="button"
            disabled={isPending(product._id)}
            onClick={() => toggleWishlist(product._id)}
            className={`w-full inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full border-2 font-semibold text-sm transition-colors ${
              isWishlisted(product._id)
                ? 'border-[#8B1E3F] bg-rose-50 text-[#8B1E3F] hover:bg-rose-100'
                : 'border-stone-300 bg-white text-stone-700 hover:border-[#8B1E3F] hover:text-[#8B1E3F]'
            } disabled:opacity-60`}
          >
            <Heart
              className={`w-4 h-4 ${
                isWishlisted(product._id) ? 'fill-[#8B1E3F] text-[#8B1E3F]' : ''
              }`}
            />
            {isPending(product._id)
              ? 'Updating Wishlist...'
              : isWishlisted(product._id)
              ? 'Saved in Wishlist (Remove)'
              : 'Add to Wishlist'}
          </button>

          <div className="bg-white rounded-2xl border border-stone-200 p-5">
            <h3 className="font-display text-base font-bold text-stone-900 mb-3">
              Craft & Fabric Specifications
            </h3>
            <dl className="grid grid-cols-2 gap-y-3 gap-x-4 text-sm">
              <div>
                <dt className="text-xs text-stone-500">Fabric</dt>
                <dd className="font-semibold text-stone-800">{product.fabric || 'Pure Cotton'}</dd>
                <ProductReviewsSection productId={product._id} productName={product.name} />
    </div>
              <div>
                <dt className="text-xs text-stone-500">Work Type</dt>
                <dd className="font-semibold text-stone-800">{product.workType || 'Traditional'}</dd>
                <ProductReviewsSection productId={product._id} productName={product.name} />
    </div>
              <div>
                <dt className="text-xs text-stone-500">Primary Color</dt>
                <dd className="font-semibold text-stone-800">{product.color}</dd>
                <ProductReviewsSection productId={product._id} productName={product.name} />
    </div>
              <div>
                <dt className="text-xs text-stone-500">Wash Care</dt>
                <dd className="font-semibold text-stone-800">
                  {product.washCare || 'Gentle Hand Wash'}
                </dd>
                <ProductReviewsSection productId={product._id} productName={product.name} />
    </div>
            </dl>
            <ProductReviewsSection productId={product._id} productName={product.name} />
    </div>
          <ProductReviewsSection productId={product._id} productName={product.name} />
    </div>
        <ProductReviewsSection productId={product._id} productName={product.name} />
    </div>

      <SizeChartModal
        isOpen={sizeChartOpen}
        onClose={() => setSizeChartOpen(false)}
        variants={product.variants}
      />

      {productReels.length > 0 && (
        <section className="mt-14 pt-10 border-t border-amber-200/80">
          <div className="flex items-center justify-between mb-6">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-[#D97706]">
                SHOPPABLE VIDEOS
              </p>
              <h2 className="font-display text-2xl font-bold text-[#8B1E3F] mt-1">
                See It in Motion
              </h2>
              <ProductReviewsSection productId={product._id} productName={product.name} />
    </div>
            <Link
              to="/reels"
              className="text-sm font-semibold text-[#8B1E3F] hover:underline"
            >
              View All Reels
            </Link>
            <ProductReviewsSection productId={product._id} productName={product.name} />
    </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
            {productReels.map((reel) => (
              <ShoppableReelCard key={reel._id} reel={reel} />
            ))}
            <ProductReviewsSection productId={product._id} productName={product.name} />
    </div>
        </section>
      )}
      <ProductReviewsSection productId={product._id} productName={product.name} />
    </div>
  );
}
