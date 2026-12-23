import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import { resolveImageUrl } from '../utils/formatters';

export default function HeroBannerSlider({
  banners = [],
  fallbackImage = '/uploads/samples/coord-magenta-1.jpg',
  previewMode = false,
  forceMobile = false,
}) {
  const [activeSlide, setActiveSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const touchStartX = useRef(null);

  const slideCount = banners.length;
  const safeIdx = slideCount > 0 ? activeSlide % slideCount : 0;
  const currentBanner = banners[safeIdx];
  const autoplayEnabled =
    !previewMode && slideCount > 1 && currentBanner?.autoplay !== false;

  useEffect(() => {
    setActiveSlide(0);
  }, [slideCount]);

  useEffect(() => {
    if (isPaused || !autoplayEnabled) return undefined;
    const timer = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % slideCount);
    }, 4500);
    return () => clearInterval(timer);
  }, [isPaused, autoplayEnabled, slideCount]);

  const goToPrevSlide = () => {
    if (slideCount <= 1) return;
    setActiveSlide((prev) => (prev - 1 + slideCount) % slideCount);
  };

  const goToNextSlide = () => {
    if (slideCount <= 1) return;
    setActiveSlide((prev) => (prev + 1) % slideCount);
  };

  const handleTouchStart = (e) => {
    touchStartX.current = e.touches?.[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e) => {
    if (touchStartX.current === null || slideCount <= 1) return;
    const endX = e.changedTouches?.[0]?.clientX ?? touchStartX.current;
    const diff = touchStartX.current - endX;
    if (diff > 40) goToNextSlide();
    else if (diff < -40) goToPrevSlide();
    touchStartX.current = null;
  };

  if (slideCount === 0) return null;

  return (
    <section
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="relative overflow-hidden bg-gradient-to-br from-[#5E1128] via-[#8B1E3F] to-[#4A0E20] text-white"
    >
      <div
        className="flex transition-transform duration-700 ease-in-out"
        style={{ transform: `translateX(-${safeIdx * 100}%)` }}
      >
        {banners.map((slide, idx) => {
          const deskImg = slide.desktopImage ? resolveImageUrl(slide.desktopImage) : '';
          const mobImg = slide.mobileImage
            ? resolveImageUrl(slide.mobileImage)
            : deskImg;
          const portraitImg = forceMobile
            ? mobImg || resolveImageUrl(fallbackImage)
            : deskImg || mobImg || resolveImageUrl(fallbackImage);

          const alignCls =
            slide.textAlign === 'center'
              ? 'text-center items-center'
              : slide.textAlign === 'right'
              ? 'text-right items-end'
              : 'text-left items-start';

          const vPosCls =
            slide.verticalPosition === 'top'
              ? 'items-start'
              : slide.verticalPosition === 'bottom'
              ? 'items-end'
              : 'items-center';

          const imgPosCls =
            slide.imagePosition === 'top'
              ? 'object-top'
              : slide.imagePosition === 'bottom'
              ? 'object-bottom'
              : 'object-center';

          return (
            <div
              key={slide._id || idx}
              className="w-full shrink-0 relative"
              style={slide.bgColor ? { backgroundColor: slide.bgColor } : undefined}
            >
              {slide.overlayOpacity > 0 && (
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    backgroundColor: slide.overlayColor || '#4A0E20',
                    opacity: slide.overlayOpacity ?? 0.25,
                  }}
                />
              )}

              <div
                className={`relative z-10 max-w-7xl mx-auto px-5 sm:px-10 lg:px-14 pt-12 pb-16 sm:py-20 min-h-[520px] sm:min-h-[500px] grid ${
                  forceMobile ? 'grid-cols-1' : 'grid-cols-1 lg:grid-cols-12'
                } gap-8 lg:gap-10 ${vPosCls}`}
              >
                <div
                  className={`${
                    forceMobile ? '' : 'lg:col-span-7'
                  } flex flex-col ${alignCls} space-y-5 sm:space-y-6`}
                >
                  {slide.subtitle && (
                    <div
                      className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-400/20 border border-amber-300/40 text-xs font-semibold tracking-wide"
                      style={{ color: slide.subtitleColor || '#FDE68A' }}
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      {slide.subtitle}
                    </div>
                  )}

                  <h1
                    className={`font-display ${
                      forceMobile ? 'text-3xl' : 'text-3xl sm:text-5xl lg:text-6xl'
                    } font-bold leading-tight`}
                    style={{ color: slide.headingColor || '#FFFBEB' }}
                  >
                    {slide.title}{' '}
                    {slide.highlightedText && (
                      <span style={{ color: slide.accentColor || '#FCD34D' }}>
                        {slide.highlightedText}
                      </span>
                    )}
                  </h1>

                  {slide.description && (
                    <p
                      className="text-sm sm:text-lg max-w-xl leading-relaxed"
                      style={{ color: slide.descriptionColor || '#FEF3C7' }}
                    >
                      {slide.description}
                    </p>
                  )}

                  <div className="flex flex-wrap gap-3 pt-1">
                    {slide.buttonText &&
                      (previewMode ? (
                        <span className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-[#D97706] text-white font-semibold text-sm shadow-lg">
                          {slide.buttonText}
                          <ArrowRight className="w-4 h-4" />
                        </span>
                      ) : String(slide.buttonUrl || '').startsWith('http') ? (
                        <a
                          href={slide.buttonUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-[#D97706] hover:bg-amber-500 text-white font-semibold text-sm shadow-lg transition-all"
                        >
                          {slide.buttonText}
                          <ArrowRight className="w-4 h-4" />
                        </a>
                      ) : (
                        <Link
                          to={slide.buttonUrl || '/shop'}
                          className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-[#D97706] hover:bg-amber-500 text-white font-semibold text-sm shadow-lg transition-all"
                        >
                          {slide.buttonText}
                          <ArrowRight className="w-4 h-4" />
                        </Link>
                      ))}

                    {slide.secondaryButtonText &&
                      (previewMode ? (
                        <span className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-white/10 border border-amber-200/40 text-amber-50 font-semibold text-sm">
                          {slide.secondaryButtonText}
                        </span>
                      ) : String(slide.secondaryButtonUrl || '').startsWith('http') ? (
                        <a
                          href={slide.secondaryButtonUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-white/10 hover:bg-white/20 border border-amber-200/40 text-amber-50 font-semibold text-sm transition-all"
                        >
                          {slide.secondaryButtonText}
                        </a>
                      ) : (
                        <Link
                          to={slide.secondaryButtonUrl || '/shop'}
                          className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-white/10 hover:bg-white/20 border border-amber-200/40 text-amber-50 font-semibold text-sm transition-all"
                        >
                          {slide.secondaryButtonText}
                        </Link>
                      ))}
                  </div>
                </div>

                {/* Exact Right-Side Promotional Layout: 4:5 Portrait + 2 Offer Cards */}
                <div
                  className={`${
                    forceMobile ? '' : 'lg:col-span-5'
                  } grid grid-cols-12 gap-3 sm:gap-4 items-stretch`}
                >
                  <div className="col-span-7 relative rounded-2xl overflow-hidden border-2 border-amber-300/50 shadow-2xl aspect-[4/5] bg-[#4A0E20]">
                    <img
                      src={portraitImg}
                      alt={slide.highlightedText || slide.title}
                      loading={idx === 0 ? 'eager' : 'lazy'}
                      className={`w-full h-full object-cover ${imgPosCls}`}
                    />
                    {(slide.productImageBadge || slide.productImageCaption) && (
                      <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/80 to-transparent">
                        {slide.productImageBadge && (
                          <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#D97706] text-white text-[10px] font-bold uppercase tracking-wider">
                            {slide.productImageBadge}
                          </span>
                        )}
                        {slide.productImageCaption && (
                          <p className="font-display text-xs sm:text-sm font-bold text-amber-50 mt-1 line-clamp-1">
                            {slide.productImageCaption}
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="col-span-5 flex flex-col gap-3">
                    <div className="flex-1 bg-white/10 backdrop-blur-sm border border-amber-200/25 rounded-2xl p-3.5 flex flex-col justify-center space-y-1">
                      <p className="text-[10px] uppercase tracking-wider text-amber-300 font-semibold">
                        {slide.offerCard1Eyebrow || 'Pure Comfort'}
                      </p>
                      <p className="font-display text-base sm:text-lg font-bold leading-snug">
                        {slide.offerCard1Title || '100% Cotton Inner'}
                      </p>
                      <p className="text-[11px] text-amber-100/80 line-clamp-3">
                        {slide.offerCard1Body ||
                          'Zero itch lining gentle on delicate skin for long Garba nights.'}
                      </p>
                    </div>

                    <div className="flex-1 bg-white/10 backdrop-blur-sm border border-amber-200/25 rounded-2xl p-3.5 flex flex-col justify-center space-y-1">
                      <p className="text-[10px] uppercase tracking-wider text-amber-300 font-semibold">
                        {slide.offerCard2Eyebrow || 'Age-Wise Fit'}
                      </p>
                      <p className="font-display text-base sm:text-lg font-bold leading-snug">
                        {slide.offerCard2Title || '1 to 12 Yrs'}
                      </p>
                      <p className="text-[11px] text-amber-100/80 line-clamp-3">
                        {slide.offerCard2Body ||
                          'Adjustable drawstring waist & exact lehenga lengths in inches.'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {slideCount > 1 && (
        <>
          <button
            type="button"
            onClick={goToPrevSlide}
            aria-label="Previous slide"
            className="hidden sm:flex items-center justify-center absolute left-3 lg:left-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-amber-400/15 hover:bg-[#D97706] border border-amber-300/40 text-amber-100 backdrop-blur-sm transition-all shadow-md z-20"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={goToNextSlide}
            aria-label="Next slide"
            className="hidden sm:flex items-center justify-center absolute right-3 lg:right-4 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full bg-amber-400/15 hover:bg-[#D97706] border border-amber-300/40 text-amber-100 backdrop-blur-sm transition-all shadow-md z-20"
          >
            <ChevronRight className="w-5 h-5" />
          </button>

          <div className="absolute bottom-5 left-1/2 -translate-x-1/2 flex items-center gap-2.5 z-20">
            {banners.map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setActiveSlide(idx)}
                aria-label={`Go to slide ${idx + 1}`}
                className={`h-2.5 rounded-full transition-all ${
                  safeIdx === idx
                    ? 'w-7 bg-[#D97706] ring-2 ring-amber-200/60'
                    : 'w-2.5 bg-amber-200/40 hover:bg-amber-200/70'
                }`}
              />
            ))}
          </div>
        </>
      )}
    </section>
  );
}
