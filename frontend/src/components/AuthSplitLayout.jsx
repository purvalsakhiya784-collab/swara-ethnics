import { Sparkles, ShieldCheck, Gem, HeartHandshake } from 'lucide-react';
import { resolveImageUrl } from '../utils/formatters';

const BENEFITS = [
  {
    icon: Sparkles,
    title: 'Beautiful Ethnic Collections',
    desc: 'Discover elegant festive outfits for little girls.',
  },
  {
    icon: Gem,
    title: 'Premium Quality',
    desc: 'Explore carefully selected fabrics and traditional craftsmanship.',
  },
  {
    icon: ShieldCheck,
    title: 'Secure Shopping',
    desc: 'Shop confidently with secure customer accounts.',
  },
];

export default function AuthSplitLayout({ children }) {
  const heroSampleSrc = resolveImageUrl('/uploads/samples/coord-magenta-1.jpg');

  return (
    <div className="min-h-[calc(100vh-80px)] bg-gradient-to-br from-[#230912] via-[#3A0C1D] to-[#140F12] text-white py-8 sm:py-12 px-4 sm:px-6 lg:px-8 relative overflow-x-hidden">
      {/* Subtle decorative Indian floral & mandala accents */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -left-24 w-80 h-80 rounded-full bg-[#D97706]/10 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -right-24 w-96 h-96 rounded-full bg-[#EFA4BC]/10 blur-3xl"
      />

      <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center relative z-10">
        {/* Left Section: Brand Introduction */}
        <div className="lg:col-span-6 space-y-6">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#8B1E3F] to-[#D97706] border border-[#FBBF24]/40 flex items-center justify-center shadow-lg shrink-0">
              <Sparkles className="w-6 h-6 text-[#FCE4EC]" />
            </div>
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-wide text-white">
                Swara Ethnics
              </h2>
              <p className="text-xs sm:text-sm text-[#FBBF24] font-medium tracking-wide">
                Traditional Elegance for Little Stars
              </p>
            </div>
          </div>

          {/* Compact mobile/desktop ethnic fashion showcase card */}
          <div className="hidden sm:flex items-center gap-4 rounded-2xl bg-white/5 border border-[#EFA4BC]/20 p-3.5 backdrop-blur-xs">
            <img
              src={heroSampleSrc}
              alt="Swara Ethnics girls traditional chaniya choli"
              className="w-20 h-24 rounded-xl object-cover border border-[#FBBF24]/40 shrink-0"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
            <div className="space-y-1">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#8B1E3F]/80 border border-[#FBBF24]/30 text-[10px] font-bold uppercase tracking-wider text-[#FCE4EC]">
                <HeartHandshake className="w-3 h-3 text-[#FBBF24]" />
                Ages 1–12 Years
              </span>
              <p className="text-sm font-semibold text-white">
                Handcrafted Chaniya Cholis &amp; Festive Kidswear
              </p>
              <p className="text-xs text-stone-300 leading-relaxed">
                Soft cotton linings, kid-safe mirror work, and exact age-wise sizing crafted for joyful celebrations.
              </p>
            </div>
          </div>

          {/* Three Brand Benefits */}
          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-3.5">
            {BENEFITS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="flex items-start gap-3 rounded-2xl bg-white/[0.04] border border-white/10 p-3.5"
                >
                  <div className="w-9 h-9 rounded-xl bg-[#8B1E3F]/70 border border-[#FBBF24]/30 text-[#FBBF24] flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-white">
                      {item.title}
                    </h3>
                    <p className="text-xs text-stone-300 leading-relaxed mt-0.5">
                      {item.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Section: Dark Charcoal Authentication Card */}
        <div className="lg:col-span-6 w-full">
          <div className="bg-[#181417] text-stone-100 rounded-3xl p-6 sm:p-8 border border-[#FBBF24]/25 shadow-2xl w-full max-w-lg mx-auto">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
