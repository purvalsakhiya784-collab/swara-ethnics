import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  ShieldCheck,
  Truck,
  Ruler,
  X,
} from 'lucide-react';
import api, { getErrorMessage } from '../utils/api';
import ProductCard from '../components/ProductCard';
import LookbookSection from '../components/LookbookSection';
import CustomerReviewsSection from '../components/CustomerReviewsSection';
import ShoppableReelCard from '../components/ShoppableReelCard';
import SizeChartModal from '../components/SizeChartModal';
import { resolveImageUrl } from '../utils/formatters';
import { DEFAULT_HOMEPAGE_SECTIONS } from '../utils/homepageSections';

const QUICK_AGE_GROUPS = [
  { label: '1-2 Yrs', sub: 'Toddler Twirls', badge: '18" Length' },
  { label: '3-4 Yrs', sub: 'Little Princess', badge: '22" Length' },
  { label: '5-6 Yrs', sub: 'Garba Ready', badge: '26" Length' },
  { label: '7-8 Yrs', sub: 'Festive Grace', badge: '30" Length' },
  { label: '9-12 Yrs', sub: 'Junior Heritage', badge: '34"-37" Length' },
];

const OCCASION_CARDS = [
  {
    name: 'Navratri Special',
    tagline: 'Vibrant Garba flares with traditional Kutchi motifs',
    bg: 'from-[#8B1E3F] to-[#5E1128]',
  },
  {
    name: 'Wedding & Festive',
    tagline: 'Rich zari borders & festive celebratory drapes',
    bg: 'from-[#9A3412] to-[#7C2D12]',
  },
  {
    name: 'Mirror Work',
    tagline: 'Authentic shisha sparkle handcrafted for dance nights',
    bg: 'from-[#0F766E] to-[#115E59]',
  },
  {
    name: 'Cotton Daily',
    tagline: 'Breathable mulmul & handblock prints for comfort',
    bg: 'from-[#15803D] to-[#14532D]',
  },
  {
    name: 'Designer Silk',
    tagline: 'Heirloom Banarasi & art silk boutique ensembles',
    bg: 'from-[#BE185D] to-[#831843]',
  },
];

const HERO_SLIDES = [
  {
    badge: 'Navratri & Wedding Collection 2026',
    titleStart: 'Handcrafted Chaniya Cholis for Little',
    titleHighlight: 'Festive Stars',
    subtext:
      'Designed by our family studio in Gujarat with authentic mirror work, Gamthi embroidery, and ultra-soft cotton lining so kids twirl comfortably from 1 to 12 years.',
    primaryCta: {
      label: 'Shop Navratri Collection',
      to: '/shop?category=Navratri+Special',
    },
    secondaryCta: {
      label: 'Explore Wedding Wear',
      to: '/shop?category=Wedding+%26+Festive',
    },
    cards: [
      {
        eyebrow: 'Pure Comfort',
        title: '100% Cotton Inner',
        body: 'Zero itch lining gentle on delicate skin for long Garba nights.',
      },
      {
        eyebrow: 'Age-Wise Fit',
        title: '1 to 12 Yrs',
        body: 'Adjustable drawstring waist & exact lehenga lengths in inches.',
      },
    ],
    promise: {
      eyebrow: 'Family Store Promise',
      title: 'Cash on Delivery & WhatsApp Sizing Help',
    },
  },
  {
    badge: 'Limited Time Festive Offer',
    titleStart: 'Festive Combo: Buy 2, Get Extra',
    titleHighlight: '15% Off',
    subtext:
      'Use code SWARA15 at checkout. Free shipping across India on orders above ₹1,499.',
    primaryCta: {
      label: 'Shop Combo',
      to: '/shop',
    },
    secondaryCta: {
      label: 'View All Offers',
      to: '/shop?category=Wedding+%26+Festive',
    },
    cards: [
      {
        eyebrow: 'Combo Savings',
        title: 'Extra 15% Off',
        body: 'Apply code SWARA15 on any 2 or more festive outfits at checkout.',
      },
      {
        eyebrow: 'Pan-India Delivery',
        title: 'Free Shipping',
        body: 'Complimentary doorstep delivery on all orders above ₹1,499.',
      },
    ],
    promise: {
      eyebrow: 'Festive Celebration Deal',
      title: 'Bundle & Save Across All Kids Ethnic Collections',
    },
  },
  {
    badge: 'Custom Fit & Sizing Help',
    titleStart: 'Authentic Mirror Work for Every',
    titleHighlight: 'Little Twirl',
    subtext:
      'Need help choosing the right length or age size? Chat directly with our family studio on WhatsApp.',
    primaryCta: {
      label: 'Explore Navratri',
      to: '/shop?category=Navratri+Special',
    },
    secondaryCta: {
      label: 'WhatsApp Sizing Help',
      href: 'https://wa.me/919876543210?text=Namaste!%20I%20need%20help%20choosing%20the%20right%20size%20for%20a%20Kids%20Chaniya%20Choli.',
    },
    cards: [
      {
        eyebrow: 'Tailored Lengths',
        title: '18" to 37" Fit',
        body: 'Exact lehenga & blouse sizing guidance for every age group.',
      },
      {
        eyebrow: 'Direct Studio Help',
        title: 'WhatsApp Support',
        body: 'Instant photo previews and size recommendations from our team.',
      },
    ],
    promise: {
      eyebrow: 'Personalised Sizing Care',
      title: '1-on-1 Guidance Before Your Little One’s Big Day',
    },
  },
];

export default function HomePage() {
  const [featured, setFeatured] = useState([]);
  const [reels, setReels] = useState([]);
  const [reelsLoading, setReelsLoading] = useState(true);
  const [dynamicCategories, setDynamicCategories] = useState([]);
  const [heroBanners, setHeroBanners] = useState([]);
  const [sectionsConfig, setSectionsConfig] = useState(DEFAULT_HOMEPAGE_SECTIONS);
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);
  const [fabricCareOpen, setFabricCareOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState('');
  const [activeSlide, setActiveSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const touchStartX = useRef(null);

  const activeHeroCount = heroBanners.length > 0 ? heroBanners.length : HERO_SLIDES.length;
  const activeHeroAutoplay =
    heroBanners.length > 0 ? heroBanners[activeSlide % heroBanners.length]?.autoplay !== false : true;

  useEffect(() => {
    if (isPaused || activeHeroCount <= 1 || !activeHeroAutoplay) return undefined;
    const timer = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % activeHeroCount);
    }, 4500);
    return () => clearInterval(timer);
  }, [isPaused, activeHeroCount, activeHeroAutoplay]);

  const goToPrevSlide = () => {
    setActiveSlide((prev) => (prev - 1 + activeHeroCount) % activeHeroCount);
  };

  const goToNextSlide = () => {
    setActiveSlide((prev) => (prev + 1) % activeHeroCount);
  };

  const handleTouchStart = (e) => {
    touchStartX.current = e.touches?.[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e) => {
    if (touchStartX.current === null) return;
    const endX = e.changedTouches?.[0]?.clientX ?? touchStartX.current;
    const diff = touchStartX.current - endX;
    if (diff > 40) {
      goToNextSlide();
    } else if (diff < -40) {
      goToPrevSlide();
    }
    touchStartX.current = null;
  };

  const [retryCount, setRetryCount] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setFetchError('');
    api
      .get('/products', { params: { homepage: 'true' } })
      .then(({ data }) => {
        if (!active) return;
        const list = Array.isArray(data) ? data : data?.products || [];
        setFeatured(list);
      })
      .catch((err) => {
        if (!active) return;
        setFeatured([]);
        setFetchError(getErrorMessage(err, 'Unable to load products right now.'));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [retryCount]);

  useEffect(() => {
    let active = true;
    setReelsLoading(true);
    Promise.all([
      api.get('/reels', { params: { limit: 8 } }).catch(() => null),
      api.get('/orders/config').catch(() => null),
      api.get('/products/categories', { params: { onlyWithProducts: 'true' } }).catch(() => null),
      api.get('/hero-banners').catch(() => null),
    ])
      .then(([reelsRes, cfgRes, catsRes, heroRes]) => {
        if (!active) return;
        setReels(Array.isArray(reelsRes?.data?.reels) ? reelsRes.data.reels : []);
        if (cfgRes?.data?.homepageSections) {
          setSectionsConfig({
            ...DEFAULT_HOMEPAGE_SECTIONS,
            ...cfgRes.data.homepageSections,
          });
        }
        if (Array.isArray(catsRes?.data?.categories) && catsRes.data.categories.length > 0) {
          setDynamicCategories(catsRes.data.categories);
        }
        if (Array.isArray(heroRes?.data?.banners) && heroRes.data.banners.length > 0) {
          setHeroBanners(heroRes.data.banners);
          setActiveSlide(0);
        }
      })
      .finally(() => {
        if (active) setReelsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div>
      <section
        onMouseEnter={() => setIsPaused(true)}
        onMouseLeave={() => setIsPaused(false)}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="relative overflow-hidden bg-gradient-to-br from-[#5E1128] via-[#8B1E3F] to-[#4A0E20] text-white"
      >
        <div
          className="flex transition-transform duration-700 ease-in-out"
          style={{ transform: `translateX(-${activeSlide * 100}%)` }}
        >
          {heroBanners.length > 0
            ? heroBanners.map((banner, idx) => {
                const deskImg = resolveImageUrl(banner.desktopImage);
                const mobImg = resolveImageUrl(banner.mobileImage || banner.desktopImage);
                const alignCls =
                  banner.textAlign === 'center'
                    ? 'text-center items-center mx-auto'
                    : banner.textAlign === 'right'
                    ? 'text-right items-end ml-auto'
                    : 'text-left items-start';
                const vCls =
                  banner.verticalPosition === 'top'
                    ? 'justify-start pt-12 pb-16'
                    : banner.verticalPosition === 'bottom'
                    ? 'justify-end pt-16 pb-16'
                    : 'justify-center py-16';
                return (
                  <div key={banner._id || idx} className="w-full shrink-0 relative min-h-[500px] sm:min-h-[540px] flex">
                    {deskImg && (
                      <img
                        src={deskImg}
                        alt={banner.title}
                        loading={idx === 0 ? 'eager' : 'lazy'}
                        className="hidden md:block absolute inset-0 w-full h-full object-cover"
                      />
                    )}
                    {mobImg && (
                      <img
                        src={mobImg}
                        alt={banner.title}
                        loading={idx === 0 ? 'eager' : 'lazy'}
                        className="block md:hidden absolute inset-0 w-full h-full object-cover"
                      />
                    )}
                    <div
                      className="absolute inset-0"
                      style={{
                        backgroundColor: banner.overlayColor || '#4A0E20',
                        opacity: banner.overlayOpacity ?? 0.65,
                      }}
                    />
                    <div className={`relative z-10 max-w-7xl w-full mx-auto px-5 sm:px-10 lg:px-14 flex flex-col ${vCls}`}>
                      <div className={`max-w-2xl flex flex-col ${alignCls} space-y-4 sm:space-y-5`}>
                        {banner.subtitle && (
                          <div
                            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-400/20 border border-amber-300/40 text-xs font-semibold tracking-wide"
                            style={{ color: banner.subtitleColor || '#FDE68A' }}
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                            {banner.subtitle}
                          </div>
                        )}
                        <h1
                          className="font-display text-3xl sm:text-5xl lg:text-6xl font-bold leading-tight"
                          style={{ color: banner.headingColor || '#FFFBEB' }}
                        >
                          {banner.title}
                        </h1>
                        {banner.description && (
                          <p
                            className="text-sm sm:text-lg leading-relaxed"
                            style={{ color: banner.descriptionColor || '#FEF3C7' }}
                          >
                            {banner.description}
                          </p>
                        )}
                        <div className="flex flex-wrap gap-3 pt-1">
                          {banner.buttonText && (
                            banner.buttonUrl?.startsWith('http') ? (
                              <a
                                href={banner.buttonUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-[#D97706] hover:bg-amber-500 text-white font-semibold text-sm shadow-lg transition-all"
                              >
                                {banner.buttonText}
                                <ArrowRight className="w-4 h-4" />
                              </a>
                            ) : (
                              <Link
                                to={banner.buttonUrl || '/shop'}
                                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-[#D97706] hover:bg-amber-500 text-white font-semibold text-sm shadow-lg transition-all"
                              >
                                {banner.buttonText}
                                <ArrowRight className="w-4 h-4" />
                              </Link>
                            )
                          )}
                          {banner.secondaryButtonText && (
                            banner.secondaryButtonUrl?.startsWith('http') ? (
                              <a
                                href={banner.secondaryButtonUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-white/10 hover:bg-white/20 border border-amber-200/40 text-amber-50 font-semibold text-sm transition-all"
                              >
                                {banner.secondaryButtonText}
                              </a>
                            ) : (
                              <Link
                                to={banner.secondaryButtonUrl || '/shop'}
                                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-white/10 hover:bg-white/20 border border-amber-200/40 text-amber-50 font-semibold text-sm transition-all"
                              >
                                {banner.secondaryButtonText}
                              </Link>
                            )
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })
            : HERO_SLIDES.map((slide, idx) => (
            <div key={idx} className="w-full shrink-0">
              <div className="max-w-7xl mx-auto px-5 sm:px-10 lg:px-14 pt-12 pb-16 sm:py-20 min-h-[520px] sm:min-h-[500px] grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
                <div className="lg:col-span-7 space-y-5 sm:space-y-6">
                  <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-amber-400/20 border border-amber-300/40 text-amber-200 text-xs font-semibold tracking-wide">
                    <Sparkles className="w-3.5 h-3.5" />
                    {slide.badge}
                  </div>

                  <h1 className="font-display text-3xl sm:text-5xl lg:text-6xl font-bold leading-tight text-amber-50">
                    {slide.titleStart}{' '}
                    <span className="text-amber-300">{slide.titleHighlight}</span>
                  </h1>

                  <p className="text-sm sm:text-lg text-amber-100/90 max-w-xl leading-relaxed">
                    {slide.subtext}
                  </p>

                  <div className="flex flex-wrap gap-3 pt-1">
                    <Link
                      to={slide.primaryCta.to}
                      className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-[#D97706] hover:bg-amber-500 text-white font-semibold text-sm shadow-lg transition-all"
                    >
                      {slide.primaryCta.label}
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                    {slide.secondaryCta.href ? (
                      <a
                        href={slide.secondaryCta.href}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-white/10 hover:bg-white/20 border border-amber-200/40 text-amber-50 font-semibold text-sm transition-all"
                      >
                        {slide.secondaryCta.label}
                      </a>
                    ) : (
                      <Link
                        to={slide.secondaryCta.to}
                        className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-white/10 hover:bg-white/20 border border-amber-200/40 text-amber-50 font-semibold text-sm transition-all"
                      >
                        {slide.secondaryCta.label}
                      </Link>
                    )}
                  </div>
                </div>

                <div className="lg:col-span-5 grid grid-cols-12 gap-3 sm:gap-4 items-stretch">
                  <div className="col-span-7 relative rounded-2xl overflow-hidden border-2 border-amber-300/50 shadow-2xl aspect-[4/5] bg-[#4A0E20]">
                    <img
                      src={resolveImageUrl(
                        featured?.[idx]?.images?.[0]?.url ||
                          '/uploads/samples/coord-magenta-1.jpg'
                      )}
                      alt={slide.titleHighlight}
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/80 to-transparent">
                      <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#D97706] text-white text-[10px] font-bold uppercase tracking-wider">
                        {slide.promise.eyebrow}
                      </span>
                      <p className="font-display text-xs sm:text-sm font-bold text-amber-50 mt-1 line-clamp-1">
                        {slide.promise.title}
                      </p>
                    </div>
                  </div>
                  <div className="col-span-5 flex flex-col gap-3">
                    {slide.cards.map((card) => (
                      <div
                        key={card.eyebrow}
                        className="flex-1 bg-white/10 backdrop-blur-sm border border-amber-200/25 rounded-2xl p-3.5 flex flex-col justify-center space-y-1"
                      >
                        <p className="text-[10px] uppercase tracking-wider text-amber-300 font-semibold">
                          {card.eyebrow}
                        </p>
                        <p className="font-display text-base sm:text-lg font-bold leading-snug">
                          {card.title}
                        </p>
                        <p className="text-[11px] text-amber-100/80 line-clamp-3">
                          {card.body}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        {activeHeroCount > 1 && (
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
              {Array.from({ length: activeHeroCount }).map((_, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActiveSlide(idx)}
                  aria-label={`Go to slide ${idx + 1}`}
                  className={`h-2.5 rounded-full transition-all ${
                    activeSlide === idx
                      ? 'w-7 bg-[#D97706] ring-2 ring-amber-200/60'
                      : 'w-2.5 bg-amber-200/40 hover:bg-amber-200/70'
                  }`}
                />
              ))}
            </div>
          </>
        )}
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="flex items-end justify-between mb-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-[#D97706]">
              Quick Size Finder
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-stone-900 mt-1">
              Shop by Age Group
            </h2>
          </div>
          <Link
            to="/shop"
            className="text-sm font-semibold text-[#8B1E3F] hover:underline inline-flex items-center gap-1"
          >
            View All Sizes <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
          {QUICK_AGE_GROUPS.map((age) => (
            <Link
              key={age.label}
              to={`/shop?ageGroup=${encodeURIComponent(age.label)}`}
              className="group bg-white rounded-2xl p-4 sm:p-5 border border-amber-200/80 hover:border-[#8B1E3F] hover:shadow-md transition-all text-center"
            >
              <span className="inline-block px-2.5 py-0.5 rounded-full bg-amber-50 text-[#D97706] text-[11px] font-semibold border border-amber-200 mb-2">
                {age.badge}
              </span>
              <h3 className="font-display text-xl font-bold text-[#8B1E3F] group-hover:scale-105 transition-transform">
                {age.label}
              </h3>
              <p className="text-xs text-stone-500 mt-1">{age.sub}</p>
            </Link>
          ))}
        </div>
      </section>

      {dynamicCategories.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="mb-6">
            <p className="text-xs font-bold uppercase tracking-widest text-[#D97706]">
              Curated Ethnic Styles
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-stone-900 mt-1">
              Shop by Occasion &amp; Craft
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {(() => {
              const occAndCraft = dynamicCategories.filter(
                (c) => c.type === 'occasion' || c.type === 'craft'
              );
              const list = occAndCraft.length > 0 ? occAndCraft : dynamicCategories;
              return list.map((cat, idx) => {
                const bg = OCCASION_CARDS[idx % OCCASION_CARDS.length].bg;
                const toUrl =
                  cat.type === 'occasion'
                    ? `/shop?occasion=${encodeURIComponent(cat.name)}`
                    : cat.type === 'craft'
                    ? `/shop?craft=${encodeURIComponent(cat.name)}`
                    : `/shop?category=${encodeURIComponent(cat.name)}`;
                return (
                  <Link
                    key={cat._id || cat.name}
                    to={toUrl}
                    className={`relative overflow-hidden rounded-2xl p-5 bg-gradient-to-br ${bg} text-white shadow-sm hover:shadow-lg hover:-translate-y-0.5 transition-all flex flex-col justify-between min-h-[150px]`}
                  >
                    {cat.image && (
                      <img
                        src={resolveImageUrl(cat.image)}
                        alt={cat.name}
                        loading="lazy"
                        className="absolute inset-0 w-full h-full object-cover opacity-25 pointer-events-none"
                      />
                    )}
                    <div className="relative z-10">
                      <span className="inline-block px-2 py-0.5 rounded-full bg-white/15 text-[10px] font-bold text-amber-200 mb-2">
                        {cat.productCount} {cat.productCount === 1 ? 'Outfit' : 'Outfits'}
                      </span>
                      <h3 className="font-display text-lg font-bold text-amber-100">{cat.name}</h3>
                      <p className="text-xs text-white/85 mt-1 leading-relaxed line-clamp-2">
                        {cat.description || 'Handcrafted girls festive ethnic wear'}
                      </p>
                    </div>
                    <span className="relative z-10 inline-flex items-center gap-1 text-xs font-semibold text-amber-300 mt-4">
                      Explore <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </Link>
                );
              });
            })()}
          </div>
        </section>
      )}

      {/* NEW — Trending Festive Looks (Immediately BEFORE Featured Festive Collection) */}
      {sectionsConfig.trendingLooks?.enabled !== false && (
        <section className="bg-gradient-to-br from-[#FAF8F5] via-rose-50/40 to-amber-50/40 border-y border-amber-200/70 py-12 mt-6">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-7">
              <div>
                <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-[#D97706]">
                  <Sparkles className="w-3.5 h-3.5" />
                  FESTIVE SPOTLIGHT
                </p>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#8B1E3F] mt-1">
                  {sectionsConfig.trendingLooks.title}
                </h2>
                <p className="text-sm text-stone-600 mt-1">
                  {sectionsConfig.trendingLooks.subtitle}
                </p>
              </div>
              <Link
                to="/shop"
                className="text-sm font-semibold text-[#8B1E3F] hover:underline inline-flex items-center gap-1 self-start sm:self-auto"
              >
                Explore All Looks <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {(sectionsConfig.trendingLooks.cards || []).map((card, idx) => {
              const matchedProd = card.matchKeyword
                ? featured.find((p) =>
                    `${p.name} ${p.category} ${p.occasion}`.toLowerCase().includes(card.matchKeyword)
                  )
                : null;
              const imgSrc = resolveImageUrl(
                matchedProd?.images?.[0]?.url || card.image
              );
              return (
                <Link
                  key={card.id || idx}
                  to={card.link || '/shop'}
                  className="group relative aspect-[4/5] rounded-3xl overflow-hidden bg-stone-100 border border-amber-200/80 shadow-sm hover:shadow-xl transition-all"
                >
                  <img
                    src={imgSrc}
                    alt={card.title}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-700"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#4A0E20]/90 via-black/25 to-transparent flex flex-col justify-end p-6 text-white">
                    <h3 className="font-display text-xl sm:text-2xl font-bold text-amber-50">
                      {card.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-amber-100/90 mt-1">
                      {card.description}
                    </p>
                    <span className="mt-4 inline-flex items-center gap-1.5 self-start px-4 py-2 rounded-full bg-[#D97706] group-hover:bg-amber-500 text-white text-xs font-semibold shadow transition-colors">
                      {card.buttonText || 'Shop Now'}
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </Link>
              );
            })}
            </div>
          </div>
        </section>
      )}

      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="flex items-end justify-between mb-6">
          <div>
            <p className="text-xs font-bold uppercase tracking-widest text-[#D97706]">
              Bestsellers & New Arrivals
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-stone-900 mt-1">
              Featured Festive Collection
            </h2>
          </div>
          <Link
            to="/shop"
            className="text-sm font-semibold text-[#8B1E3F] hover:underline inline-flex items-center gap-1"
          >
            Shop All <ArrowRight className="w-4 h-4" />
          </Link>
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
        ) : fetchError ? (
          <div className="bg-white rounded-2xl p-10 text-center border border-red-200 space-y-3">
            <p className="text-red-600 text-sm font-medium">{fetchError}</p>
            <button
              type="button"
              onClick={() => setRetryCount((c) => c + 1)}
              className="px-5 py-2 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] text-white text-xs font-semibold transition-colors"
            >
              Retry
            </button>
          </div>
        ) : featured.length === 0 ? (
          <div className="bg-white rounded-2xl p-10 text-center border border-stone-200">
            <p className="text-stone-600">No featured products available yet.</p>
            <Link
              to="/shop"
              className="inline-block mt-3 text-sm font-semibold text-[#8B1E3F] underline"
            >
              Browse Full Catalog
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {featured.map((product) => (
              <ProductCard key={product._id} product={product} />
            ))}
          </div>
        )}
      </section>

      <LookbookSection products={featured} />

      {/* NEW — Little Looks, Big Happiness (After Our Little Festive Stars, Before Reels & Reviews) */}
      {sectionsConfig.littleLooks?.enabled !== false && (
        <section className="bg-[#FAF8F5] border-y border-amber-200/80 py-12">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="text-center max-w-2xl mx-auto mb-8">
              <p className="text-xs font-bold uppercase tracking-widest text-[#D97706]">
                PARENT GUIDE
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#8B1E3F] mt-1">
                {sectionsConfig.littleLooks.title}
              </h2>
              <p className="text-sm text-stone-600 mt-1">
                {sectionsConfig.littleLooks.subtitle}
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              {(sectionsConfig.littleLooks.cards || []).map((card, idx) => (
                <div
                  key={card.id || idx}
                  className="bg-white rounded-3xl overflow-hidden border border-amber-200/90 shadow-sm hover:shadow-md transition-all flex flex-col"
                >
                  <div className="aspect-[16/10] bg-amber-50 overflow-hidden">
                    <img
                      src={resolveImageUrl(card.image)}
                      alt={card.title}
                      loading="lazy"
                      className="w-full h-full object-cover hover:scale-105 transition-transform duration-500"
                    />
                  </div>
                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div>
                      <h3 className="font-display text-lg font-bold text-[#8B1E3F]">
                        {card.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-stone-600 mt-1.5 leading-relaxed">
                        {card.description}
                      </p>
                    </div>

                    {card.action === 'size-guide' ? (
                      <button
                        type="button"
                        onClick={() => setSizeGuideOpen(true)}
                        className="inline-flex items-center gap-1.5 self-start px-4 py-2 rounded-full border-2 border-[#8B1E3F] text-[#8B1E3F] hover:bg-[#8B1E3F] hover:text-white text-xs font-semibold transition-colors"
                      >
                        {card.buttonText || 'Size Guide'}
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    ) : card.action === 'fabric-care' ? (
                      <button
                        type="button"
                        onClick={() => setFabricCareOpen(true)}
                        className="inline-flex items-center gap-1.5 self-start px-4 py-2 rounded-full border-2 border-[#8B1E3F] text-[#8B1E3F] hover:bg-[#8B1E3F] hover:text-white text-xs font-semibold transition-colors"
                      >
                        {card.buttonText || 'Read More'}
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    ) : (
                      <Link
                        to={card.link || '/shop'}
                        className="inline-flex items-center gap-1.5 self-start px-4 py-2 rounded-full border-2 border-[#8B1E3F] text-[#8B1E3F] hover:bg-[#8B1E3F] hover:text-white text-xs font-semibold transition-colors"
                      >
                        {card.buttonText || 'Explore Styles'}
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {(reelsLoading || reels.length > 0) && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <div className="flex flex-wrap items-end justify-between gap-3 mb-6">
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-[#D97706]">
                WATCH &amp; SHOP
              </p>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#8B1E3F] mt-1">
                Swara Ethnics Reels
              </h2>
            </div>
            <Link
              to="/reels"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#8B1E3F] hover:text-[#D97706] transition-colors"
            >
              View All Reels <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          {reelsLoading ? (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="aspect-[9/16] rounded-2xl bg-white border border-stone-200 animate-pulse"
                />
              ))}
            </div>
          ) : (
            <div className="flex gap-4 overflow-x-auto pb-3 snap-x snap-mandatory">
              {reels.map((reel) => (
                <div
                  key={reel._id}
                  className="w-[220px] sm:w-[250px] shrink-0 snap-start"
                >
                  <ShoppableReelCard reel={reel} />
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      <CustomerReviewsSection products={featured} />

      <section className="bg-white border-y border-amber-200/70 py-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="flex items-start gap-3.5">
            <div className="p-2.5 rounded-xl bg-amber-50 text-[#D97706]">
              <Ruler className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-semibold text-stone-900">Exact Age &amp; Inch Sizing</h3>
              <p className="text-xs sm:text-sm text-stone-600 mt-1">
                Every outfit lists exact lehenga length in inches so parents never guess.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3.5">
            <div className="p-2.5 rounded-xl bg-amber-50 text-[#8B1E3F]">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-semibold text-stone-900">Kid-Safe Craftsmanship</h3>
              <p className="text-xs sm:text-sm text-stone-600 mt-1">
                Soft cotton linings &amp; securely stitched shisha mirrors with zero sharp edges.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3.5">
            <div className="p-2.5 rounded-xl bg-amber-50 text-emerald-700">
              <Truck className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-semibold text-stone-900">Pan-India COD &amp; Dispatch</h3>
              <p className="text-xs sm:text-sm text-stone-600 mt-1">
                Fast dispatch from Gujarat with Cash on Delivery and live order tracking.
              </p>
            </div>
          </div>
        </div>
      </section>
      <SizeChartModal
        isOpen={sizeGuideOpen}
        onClose={() => setSizeGuideOpen(false)}
      />

      {fabricCareOpen && (
        <div
          onClick={() => setFabricCareOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl border border-amber-200"
          >
            <div className="bg-[#8B1E3F] text-white px-6 py-4 flex items-center justify-between">
              <h3 className="font-display text-lg font-bold">
                Fabric &amp; Care Guide
              </h3>
              <button
                type="button"
                onClick={() => setFabricCareOpen(false)}
                className="p-1 rounded-full hover:bg-white/15"
                aria-label="Close Fabric Care Guide"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6 space-y-3 text-xs sm:text-sm text-stone-700 leading-relaxed">
              <div>
                <p className="font-bold text-[#8B1E3F]">1. Gentle Washing</p>
                <p>Hand wash separately in cold water using a mild detergent. Avoid harsh soaking or wringing.</p>
              </div>
              <div>
                <p className="font-bold text-[#8B1E3F]">2. Shade Drying</p>
                <p>Dry in shade away from direct harsh sunlight to help preserve vibrant colors and embroidery.</p>
              </div>
              <div>
                <p className="font-bold text-[#8B1E3F]">3. Low-Heat Ironing</p>
                <p>Steam or iron on low heat from the reverse side, avoiding direct contact with mirror work or zari.</p>
              </div>
              <div>
                <p className="font-bold text-[#8B1E3F]">4. Breathable Storage</p>
                <p>Fold neatly and store in a breathable cotton bag in a cool, dry wardrobe.</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
