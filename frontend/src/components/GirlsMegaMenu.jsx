import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronDown, Sparkles, ArrowRight } from 'lucide-react';
import api from '../utils/api';

export const GIRLS_MENU_COLUMNS = [
  {
    title: 'Shop by Style',
    items: [
      { label: 'Chaniya Choli', to: '/shop?style=Chaniya+Choli' },
      { label: 'Lehenga Choli', to: '/shop?style=Lehenga+Choli' },
      { label: 'Girls Co-ord Sets', to: '/shop?style=Girls+Co-ord+Sets' },
      { label: 'Dresses & Frocks', to: '/shop?style=Dresses+%26+Frocks' },
      { label: 'Salwar Suit Sets', to: '/shop?style=Salwar+Suit+Sets' },
      { label: 'Indo Western Sets', to: '/shop?style=Indo+Western+Sets' },
      { label: 'Party Wear', to: '/shop?style=Party+Wear' },
      { label: 'Casual Wear', to: '/shop?style=Casual+Wear' },
      { label: 'Girls Jhabla', to: '/shop?style=Girls+Jhabla' },
      { label: 'Tops & Bottoms', to: '/shop?style=Tops+%26+Bottoms' },
    ],
  },
  {
    title: 'Shop by Age',
    items: [
      { label: '1–2 Years', to: '/shop?ageGroup=1-2+Yrs' },
      { label: '3–4 Years', to: '/shop?ageGroup=3-4+Yrs' },
      { label: '5–6 Years', to: '/shop?ageGroup=5-6+Yrs' },
      { label: '7–8 Years', to: '/shop?ageGroup=7-8+Yrs' },
      { label: '9–10 Years', to: '/shop?ageGroup=9-10+Yrs' },
      { label: '11–12 Years', to: '/shop?ageGroup=11-12+Yrs' },
      { label: '13+ Years', to: '/shop?ageGroup=13%2B+Yrs' },
    ],
  },
  {
    title: 'Shop by Occasion',
    items: [
      { label: 'Navratri Special', to: '/shop?category=Navratri+Special' },
      { label: 'Wedding & Festive', to: '/shop?category=Wedding+%26+Festive' },
      { label: 'Birthday Party', to: '/shop?occasion=Birthday+Party' },
      { label: 'Traditional Wear', to: '/shop?occasion=Traditional' },
      { label: 'Daily Wear', to: '/shop?occasion=Daily' },
      { label: 'Party Wear', to: '/shop?occasion=Party+Wear' },
    ],
  },
];

export const GIRLS_FEATURED_COLLECTIONS = [
  { label: 'New Arrivals', to: '/shop?newArrival=true' },
  { label: 'Bestsellers', to: '/shop?featured=true' },
  { label: 'Trending Collection', to: '/shop?newArrival=true&featured=true' },
  { label: 'Sale', to: '/shop?onSale=true' },
  { label: 'Featured Products', to: '/shop?featured=true' },
];

export function GirlsDesktopMegaMenu({ transparent = false }) {
  const [open, setOpen] = useState(false);
  const [dynamicCategories, setDynamicCategories] = useState([]);
  const closeTimerRef = useRef(null);
  const containerRef = useRef(null);

  useEffect(() => {
    api
      .get('/products/categories')
      .then(({ data }) => {
        if (Array.isArray(data?.categories)) {
          setDynamicCategories(data.categories);
        }
      })
      .catch(() => {});
  }, []);

  const columns = useMemo(() => {
    if (dynamicCategories.length === 0) return GIRLS_MENU_COLUMNS;
    const baseOccasions = GIRLS_MENU_COLUMNS[2].items;
    const existingLabels = new Set(baseOccasions.map((i) => i.label.toLowerCase()));
    const extraCats = dynamicCategories
      .filter((c) => !existingLabels.has(c.name.toLowerCase()))
      .map((c) => ({
        label: c.name,
        to: `/shop?category=${encodeURIComponent(c.name)}`,
      }));
    return [
      GIRLS_MENU_COLUMNS[0],
      GIRLS_MENU_COLUMNS[1],
      {
        ...GIRLS_MENU_COLUMNS[2],
        items: [...baseOccasions, ...extraCats],
      },
    ];
  }, [dynamicCategories]);

  const openMenu = () => {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    setOpen(true);
  };

  const scheduleClose = () => {
    if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = setTimeout(() => {
      setOpen(false);
    }, 150);
  };

  useEffect(() => {
    const handleOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="relative"
      onMouseEnter={openMenu}
      onMouseLeave={scheduleClose}
    >
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        className={`inline-flex items-center gap-1 text-sm font-medium transition-colors py-2 ${
          transparent
            ? open
              ? 'text-amber-300 font-semibold drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]'
              : 'text-white/95 hover:text-amber-200 drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]'
            : open
            ? 'text-[#8B1E3F] font-semibold'
            : 'text-stone-700 hover:text-[#8B1E3F]'
        }`}
      >
        <span>Girls</span>
        <ChevronDown
          className={`w-3.5 h-3.5 transition-transform duration-200 ${
            open ? 'rotate-180 text-[#D97706]' : ''
          }`}
        />
      </button>

      {open && (
        <div className="absolute left-1/2 -translate-x-1/2 top-full pt-2 z-50 w-[760px] xl:w-[820px]">
          <div className="bg-white rounded-2xl shadow-2xl border border-amber-200/80 border-t-2 border-t-[#D97706] overflow-hidden">
            <div className="grid grid-cols-3 gap-6 p-6">
              {columns.map((col) => (
                <div key={col.title}>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-[#8B1E3F] pb-2 mb-2.5 border-b border-amber-200/80">
                    {col.title}
                  </h3>
                  <ul className="space-y-1.5">
                    {col.items.map((item) => (
                      <li key={item.label}>
                        <Link
                          to={item.to}
                          onClick={() => setOpen(false)}
                          className="block py-1 text-sm text-stone-700 hover:text-[#8B1E3F] hover:translate-x-1 transition-all duration-150"
                        >
                          {item.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>

            <div className="bg-[#FAF8F5] border-t border-amber-200/80 px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-[#8B1E3F] mr-1">
                  <Sparkles className="w-3.5 h-3.5 text-[#D97706]" />
                  Featured:
                </span>
                {GIRLS_FEATURED_COLLECTIONS.map((col) => (
                  <Link
                    key={col.label}
                    to={col.to}
                    onClick={() => setOpen(false)}
                    className={`px-3 py-1 rounded-full text-xs font-semibold border transition-colors ${
                      col.label === 'Sale'
                        ? 'bg-[#8B1E3F] text-amber-100 border-[#8B1E3F] hover:bg-[#6E1631]'
                        : 'bg-white text-stone-700 border-amber-200 hover:border-[#D97706] hover:text-[#8B1E3F]'
                    }`}
                  >
                    {col.label}
                  </Link>
                ))}
              </div>

              <Link
                to="/shop"
                onClick={() => setOpen(false)}
                className="inline-flex items-center gap-1 text-xs font-bold text-[#8B1E3F] hover:text-[#D97706] transition-colors"
              >
                View All Girls Wear
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export function GirlsMobileAccordion({ onNavigate }) {
  const [expanded, setExpanded] = useState(false);
  const [openSection, setOpenSection] = useState('Shop by Style');

  return (
    <div className="rounded-xl border border-amber-200/80 bg-[#FAF8F5] overflow-hidden">
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        className="w-full flex items-center justify-between px-3.5 py-2.5 text-sm font-semibold text-[#8B1E3F]"
        aria-expanded={expanded}
      >
        <span className="inline-flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-[#D97706]" />
          Girls Collection
        </span>
        <ChevronDown
          className={`w-4 h-4 transition-transform duration-200 ${
            expanded ? 'rotate-180' : ''
          }`}
        />
      </button>

      {expanded && (
        <div className="border-t border-amber-200/70 bg-white px-3 py-2 space-y-2">
          {GIRLS_MENU_COLUMNS.map((col) => {
            const isSectionOpen = openSection === col.title;
            return (
              <div key={col.title} className="border-b border-stone-100 last:border-b-0 pb-1.5">
                <button
                  type="button"
                  onClick={() => setOpenSection(isSectionOpen ? '' : col.title)}
                  className="w-full flex items-center justify-between py-1.5 text-xs font-bold uppercase tracking-wider text-[#8B1E3F]"
                >
                  <span>{col.title}</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${
                      isSectionOpen ? 'rotate-180 text-[#D97706]' : ''
                    }`}
                  />
                </button>
                {isSectionOpen && (
                  <div className="grid grid-cols-2 gap-1 pt-1 pb-2">
                    {col.items.map((item) => (
                      <Link
                        key={item.label}
                        to={item.to}
                        onClick={onNavigate}
                        className="px-2 py-1.5 rounded-lg text-xs text-stone-700 hover:bg-amber-50 hover:text-[#8B1E3F]"
                      >
                        {item.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            );
          })}

          <div className="pt-1 pb-1.5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#8B1E3F] mb-1.5">
              Featured Collections
            </p>
            <div className="flex flex-wrap gap-1.5">
              {GIRLS_FEATURED_COLLECTIONS.map((item) => (
                <Link
                  key={item.label}
                  to={item.to}
                  onClick={onNavigate}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${
                    item.label === 'Sale'
                      ? 'bg-[#8B1E3F] text-amber-100 border-[#8B1E3F]'
                      : 'bg-[#FAF8F5] text-stone-700 border-amber-200'
                  }`}
                >
                  {item.label}
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
