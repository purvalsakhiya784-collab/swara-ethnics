import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Play,
  Pause,
  Volume2,
  VolumeX,
  Heart,
  Share2,
  ShoppingBag,
  ExternalLink,
} from 'lucide-react';
import api, { getErrorMessage } from '../utils/api';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { formatINR, getMinMaxPrice, resolveImageUrl } from '../utils/formatters';

// Module-level coordinator so only one reel plays at a time across the page
let currentActiveReel = null;

const claimActiveReel = (videoEl, onPauseCallback) => {
  if (currentActiveReel && currentActiveReel.videoEl !== videoEl) {
    try {
      currentActiveReel.videoEl.pause();
    } catch {
      // ignore
    }
    currentActiveReel.onPause();
  }
  currentActiveReel = { videoEl, onPause: onPauseCallback };
};

const releaseActiveReel = (videoEl) => {
  if (currentActiveReel && currentActiveReel.videoEl === videoEl) {
    currentActiveReel = null;
  }
};

export default function ShoppableReelCard({ reel, autoPlayInView = true }) {
  const { addToCart } = useCart();
  const { showToast } = useToast();
  const videoRef = useRef(null);
  const cardRef = useRef(null);

  const [shouldLoadVideo, setShouldLoadVideo] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const [muted, setMuted] = useState(true);
  const [likesCount, setLikesCount] = useState(reel.likesCount || 0);
  const [liked, setLiked] = useState(false);

  const product = reel.productId && typeof reel.productId === 'object' ? reel.productId : null;
  const poster = resolveImageUrl(reel.thumbnailUrl || product?.images?.[0]?.url || '');
  const videoSrc = resolveImageUrl(reel.videoUrl);

  const sellingPrice = product
    ? product.variants?.length
      ? getMinMaxPrice(product.variants).min
      : Number(product.discountPrice || product.price) || 0
    : 0;

  // Lazy-load video source only when near viewport
  useEffect(() => {
    const el = cardRef.current;
    if (!el) return undefined;

    const preloadObserver = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setShouldLoadVideo(true);
          preloadObserver.disconnect();
        }
      },
      { rootMargin: '250px' }
    );

    preloadObserver.observe(el);
    return () => preloadObserver.disconnect();
  }, []);

  // Auto-play muted when >= 60% visible, pause when leaving viewport
  useEffect(() => {
    const el = cardRef.current;
    const vid = videoRef.current;
    if (!el || !vid || !shouldLoadVideo) return undefined;

    vid.defaultMuted = true;
    vid.muted = true;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;

        if (entry.isIntersecting && entry.intersectionRatio >= 0.6 && autoPlayInView) {
          vid.muted = true;
          setMuted(true);
          claimActiveReel(vid, () => setPlaying(false));
          const playPromise = vid.play();
          if (playPromise && typeof playPromise.then === 'function') {
            playPromise
              .then(() => setPlaying(true))
              .catch(() => {
                setPlaying(false);
                releaseActiveReel(vid);
              });
          }
        } else {
          if (!vid.paused) {
            vid.pause();
          }
          setPlaying(false);
          releaseActiveReel(vid);
        }
      },
      { threshold: [0, 0.6] }
    );

    observer.observe(el);
    return () => {
      observer.disconnect();
      releaseActiveReel(vid);
    };
  }, [autoPlayInView, shouldLoadVideo]);

  const togglePlay = () => {
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.paused) {
      claimActiveReel(vid, () => setPlaying(false));
      vid
        .play()
        .then(() => setPlaying(true))
        .catch(() => {
          setPlaying(false);
          releaseActiveReel(vid);
        });
    } else {
      vid.pause();
      setPlaying(false);
      releaseActiveReel(vid);
    }
  };

  const toggleMute = (e) => {
    e.stopPropagation();
    const vid = videoRef.current;
    if (!vid) return;
    vid.muted = !vid.muted;
    setMuted(vid.muted);
  };

  const handleLike = async (e) => {
    e.stopPropagation();
    try {
      const { data } = await api.post(`/reels/${reel._id}/like`);
      setLikesCount(data.likesCount ?? likesCount);
      setLiked(Boolean(data.liked));
    } catch {
      // ignore
    }
  };

  const handleShare = async (e) => {
    e.stopPropagation();
    const shareUrl = product
      ? `${window.location.origin}/product/${product._id}`
      : `${window.location.origin}/reels`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: reel.title,
          text: reel.description || reel.title,
          url: shareUrl,
        });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(shareUrl);
        showToast('Reel link copied!');
      }
    } catch {
      // user cancelled share
    }
  };

  const handleAddToCart = async (e) => {
    e.stopPropagation();
    if (!product) return;
    const isAvailable =
      product.isActive !== false && (product.status === 'Active' || !product.status);
    if (!isAvailable) {
      showToast('This outfit is currently unavailable', 'error');
      return;
    }
    const availableVariant = (product.variants || []).find((v) => Number(v.stock) > 0);
    if (!availableVariant) {
      showToast('This outfit is currently out of stock', 'error');
      return;
    }
    try {
      const res = await addToCart(product, availableVariant, 1);
      if (res?.ok) {
        showToast(`${product.name} (${availableVariant.ageGroup}) added to cart!`);
      } else if (res?.reason) {
        showToast(res.reason, 'error');
      }
    } catch (err) {
      showToast(getErrorMessage(err, 'Could not add to cart'), 'error');
    }
  };

  return (
    <div
      ref={cardRef}
      className="relative aspect-[9/16] rounded-2xl overflow-hidden bg-stone-950 border border-amber-200/70 shadow-md group select-none"
    >
      {/* Thumbnail shown until video starts playing */}
      {poster && (
        <img
          src={poster}
          alt={reel.title}
          loading="lazy"
          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-300 pointer-events-none ${
            hasStarted && playing ? 'opacity-0' : 'opacity-100'
          }`}
        />
      )}

      <video
        ref={videoRef}
        src={shouldLoadVideo ? videoSrc : undefined}
        poster={poster || undefined}
        playsInline
        loop
        muted={muted}
        preload="metadata"
        onPlaying={() => {
          setHasStarted(true);
          setPlaying(true);
        }}
        onPause={() => setPlaying(false)}
        onClick={togglePlay}
        className="w-full h-full object-cover cursor-pointer"
      />

      {/* Top Controls */}
      <div className="absolute top-3 left-3 right-3 flex items-center justify-between pointer-events-none z-10">
        <button
          type="button"
          onClick={togglePlay}
          className="pointer-events-auto w-8 h-8 rounded-full bg-black/45 backdrop-blur-xs text-white flex items-center justify-center hover:bg-black/65 transition-colors"
          aria-label={playing ? 'Pause video' : 'Play video'}
        >
          {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
        </button>

        <button
          type="button"
          onClick={toggleMute}
          className="pointer-events-auto w-8 h-8 rounded-full bg-black/45 backdrop-blur-xs text-white flex items-center justify-center hover:bg-black/65 transition-colors"
          aria-label={muted ? 'Unmute video' : 'Mute video'}
        >
          {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Right Side Like & Share */}
      <div className="absolute right-2.5 bottom-28 flex flex-col items-center gap-2.5 z-10">
        <button
          type="button"
          onClick={handleLike}
          className="flex flex-col items-center gap-0.5 text-white"
          aria-label="Like reel"
        >
          <span className="w-9 h-9 rounded-full bg-black/45 backdrop-blur-xs flex items-center justify-center hover:bg-[#8B1E3F] transition-colors">
            <Heart className={`w-4 h-4 ${liked ? 'fill-rose-400 text-rose-400' : ''}`} />
          </span>
          <span className="text-[10px] font-bold drop-shadow">{likesCount}</span>
        </button>

        <button
          type="button"
          onClick={handleShare}
          className="w-9 h-9 rounded-full bg-black/45 backdrop-blur-xs text-white flex items-center justify-center hover:bg-[#D97706] transition-colors"
          aria-label="Share reel"
        >
          <Share2 className="w-4 h-4" />
        </button>
      </div>

      {/* Bottom Gradient & Shoppable Product Card */}
      <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/90 via-black/60 to-transparent text-white space-y-2 z-10">
        <p className="text-xs font-bold line-clamp-1 text-amber-100">{reel.title}</p>

        {product ? (
          <div className="bg-white/95 backdrop-blur rounded-xl p-2 text-stone-900 space-y-2 shadow-lg">
            <div className="flex items-center gap-2 min-w-0">
              {product.images?.[0]?.url && (
                <img
                  src={resolveImageUrl(product.images[0].url)}
                  alt={product.name}
                  loading="lazy"
                  className="w-9 h-11 rounded-lg object-cover border border-stone-200 shrink-0"
                />
              )}
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-bold text-stone-900 truncate">
                  {product.name}
                </p>
                <p className="text-xs font-bold text-[#8B1E3F]">
                  {formatINR(sellingPrice)}
                </p>
              </div>
              <Link
                to={`/product/${product._id}`}
                className="p-1.5 rounded-lg bg-amber-50 text-[#8B1E3F] hover:bg-amber-100 shrink-0"
                title="View Product"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <Link
                to={`/product/${product._id}`}
                className="py-1.5 px-2 rounded-lg border border-[#8B1E3F] text-[#8B1E3F] hover:bg-rose-50 text-[10px] font-bold text-center transition-colors"
              >
                Shop This Look
              </Link>
              <button
                type="button"
                onClick={handleAddToCart}
                className="py-1.5 px-2 rounded-lg bg-[#8B1E3F] hover:bg-[#6E1631] text-white text-[10px] font-bold inline-flex items-center justify-center gap-1 transition-colors"
              >
                <ShoppingBag className="w-3 h-3" />
                Add to Cart
              </button>
            </div>
          </div>
        ) : (
          <Link
            to="/shop"
            className="inline-block px-3 py-1.5 rounded-full bg-[#D97706] text-white text-[11px] font-semibold"
          >
            Explore Collection
          </Link>
        )}
      </div>
    </div>
  );
}
