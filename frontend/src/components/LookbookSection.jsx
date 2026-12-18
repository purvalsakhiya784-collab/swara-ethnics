import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Instagram, Star, ArrowRight, X } from 'lucide-react';
import { resolveImageUrl } from '../utils/formatters';

const LOOKBOOK_ENTRIES = [
  {
    handle: '@priya_patel_mom',
    caption: 'Twirling into the weekend in her favourite magenta co-ord set! ✨ #swaraethnics',
    fallbackImage: '/uploads/samples/coord-magenta-1.jpg',
    matchKeyword: 'magenta',
  },
  {
    handle: '@neha_shah_style',
    caption: 'Rich wine maroon tones & all-day comfort for family celebrations. ❤️ #swaraethnics',
    fallbackImage: '/uploads/samples/coord-wine-1.jpg',
    matchKeyword: 'wine',
  },
  {
    handle: '@kavita_joshi',
    caption: 'Summer blooms and endless smiles in the floral palazzo set! 🌸 #swaraethnics',
    fallbackImage: '/uploads/samples/coord-floral-pink-1.jpg',
    matchKeyword: 'ivory',
  },
  {
    handle: '@hetal_desai',
    caption: 'Monochrome hibiscus print for her birthday brunch look! 🖤 #swaraethnics',
    fallbackImage: '/uploads/samples/coord-floral-mono-1.jpg',
    matchKeyword: 'hibiscus',
  },
  {
    handle: '@mansi_mehta',
    caption: 'Little festive star ready for every family milestone and party. ✨ #swaraethnics',
    fallbackImage: '/uploads/samples/coord-magenta-2.jpg',
    matchKeyword: 'magenta',
  },
];

export default function LookbookSection({ products = [] }) {
  const [selectedItem, setSelectedItem] = useState(null);

  const tiles = useMemo(
    () =>
      LOOKBOOK_ENTRIES.map((entry, idx) => {
        const matchedProduct =
          products.find((p) => p.name?.toLowerCase().includes(entry.matchKeyword)) ||
          products[idx % Math.max(1, products.length)] ||
          null;
        const image = resolveImageUrl(
          matchedProduct?.images?.[0]?.url || entry.fallbackImage
        );
        const shopTo = matchedProduct?._id ? `/product/${matchedProduct._id}` : '/shop';
        return {
          ...entry,
          image,
          shopTo,
          productName: matchedProduct?.name || 'SwaraEthnics Collection',
        };
      }),
    [products]
  );

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="text-center max-w-2xl mx-auto mb-8">
        <p className="text-xs font-bold uppercase tracking-widest text-[#D97706]">
          TAG US @SWARAETHNICS
        </p>
        <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#8B1E3F] mt-1">
          Our Little Festive Stars
        </h2>
        <p className="text-sm text-stone-600 mt-1.5">
          Real moments of joy, twirls, and smiles from our SwaraEthnics family
        </p>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
        {tiles.map((tile, idx) => (
          <div
            key={`${tile.handle}-${idx}`}
            onClick={() => setSelectedItem(tile)}
            className="group relative aspect-square rounded-2xl overflow-hidden bg-white border border-amber-200/70 shadow-sm cursor-pointer"
          >
            <img
              src={tile.image}
              alt={tile.productName}
              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
            />

            <span className="absolute top-2.5 right-2.5 w-7 h-7 rounded-full bg-black/35 backdrop-blur-xs text-white flex items-center justify-center">
              <Instagram className="w-3.5 h-3.5" />
            </span>

            <div className="hidden lg:flex flex-col justify-end p-3.5 absolute inset-0 bg-gradient-to-t from-black/85 via-black/55 to-black/25 opacity-0 group-hover:opacity-100 transition-opacity duration-300 text-white">
              <p className="text-xs font-bold text-amber-200 truncate">{tile.handle}</p>
              <div className="flex items-center gap-0.5 my-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <Star key={n} className="w-3 h-3 text-[#D97706] fill-[#D97706]" />
                ))}
              </div>
              <p className="text-[11px] text-white/90 line-clamp-2 leading-snug">
                {tile.caption}
              </p>
              <Link
                to={tile.shopTo}
                onClick={(e) => e.stopPropagation()}
                className="mt-2.5 inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-full bg-[#D97706] hover:bg-amber-500 text-white text-[11px] font-semibold transition-colors self-start"
              >
                Shop This Look
                <ArrowRight className="w-3 h-3" />
              </Link>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-8 text-center">
        <a
          href="https://www.instagram.com/swaraethnics/"
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full border-2 border-[#8B1E3F] text-[#8B1E3F] hover:bg-[#8B1E3F] hover:text-white text-sm font-semibold transition-colors"
        >
          <Instagram className="w-4 h-4" />
          Follow @SwaraEthnics
        </a>
      </div>

      {selectedItem && (
        <div
          onClick={() => setSelectedItem(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border border-amber-200"
          >
            <div className="relative aspect-square bg-[#FAF8F5]">
              <img
                src={selectedItem.image}
                alt={selectedItem.productName}
                className="w-full h-full object-cover"
              />
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="absolute top-3 right-3 p-1.5 rounded-full bg-black/50 text-white hover:bg-black/70"
                aria-label="Close lookbook preview"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-bold text-[#8B1E3F]">{selectedItem.handle}</span>
                <div className="flex items-center gap-0.5">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Star key={n} className="w-3.5 h-3.5 text-[#D97706] fill-[#D97706]" />
                  ))}
                </div>
              </div>
              <p className="text-sm text-stone-700 leading-relaxed">{selectedItem.caption}</p>
              <Link
                to={selectedItem.shopTo}
                onClick={() => setSelectedItem(null)}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#D97706] hover:bg-amber-500 text-white text-xs font-semibold transition-colors"
              >
                Shop This Look
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
