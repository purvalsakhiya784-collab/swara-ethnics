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
    <div className="min-h-[calc(100vh-80px)] bg-gradient-to-br from-[#4A0D20] via-[#6B1531] to-[#320815] text-[#FFF8ED] py-6 sm:py-8 px-4 sm:px-6 lg:px-8 relative overflow-x-clip flex items-center">
      {/* Subtle decorative gold & rose ambient accents */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -left-24 w-80 h-80 rounded-full bg-[#D6A33A]/15 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-24 -right-24 w-96 h-96 rounded-full bg-[#922448]/30 blur-3xl"
      />

      <div className="max-w-6xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center relative z-10">
        {/* Left Section: Brand Introduction (shown second on mobile so login card is immediately accessible) */}
        <div className="order-2 lg:order-1 lg:col-span-6 space-y-5 sm:space-y-6">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#922448] to-[#D6A33A] border border-[#D6A33A]/60 flex items-center justify-center shadow-lg shrink-0">
              <Sparkles className="w-6 h-6 text-[#FFF8ED]" />
            </div>
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-wide text-[#FFF8ED]">
                Swara Ethnics
              </h2>
              <p className="text-xs sm:text-sm text-[#F3D078] font-medium tracking-wide">
                Traditional Elegance for Little Stars
              </p>
            </div>
          </div>

          {/* Product showcase card */}
          <div className="flex items-center gap-4 rounded-2xl bg-white/[0.07] border border-[#D6A33A]/30 p-3.5 sm:p-4 backdrop-blur-xs shadow-md">
            <img
              src={heroSampleSrc}
              alt="Swara Ethnics girls traditional chaniya choli"
              className="w-20 h-24 sm:w-22 sm:h-28 rounded-xl object-cover border border-[#D6A33A]/50 shrink-0"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
            />
            <div className="space-y-1.5 min-w-0">
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#922448]/85 border border-[#D6A33A]/40 text-[10px] font-bold uppercase tracking-wider text-[#FFF8ED]">
                <HeartHandshake className="w-3 h-3 text-[#F3D078]" />
                Ages 8–12 Years
              </span>
              <p className="text-sm font-semibold text-[#FFF8ED]">
                Handcrafted Chaniya Cholis &amp; Festive Kidswear
              </p>
              <p className="text-xs text-amber-100/80 leading-relaxed">
                Soft cotton linings, kid-safe mirror work, and exact age-wise sizing crafted for joyful celebrations.
              </p>
            </div>
          </div>

          {/* Three Brand Benefits */}
          <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-3">
            {BENEFITS.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="flex items-start gap-3.5 rounded-2xl bg-white/[0.06] hover:bg-white/[0.10] border border-white/15 hover:border-[#D6A33A]/45 p-3.5 transition-all duration-200"
                >
                  <div className="w-9 h-9 rounded-xl bg-[#922448]/80 border border-[#D6A33A]/45 text-[#F3D078] flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-[#FFF8ED]">
                      {item.title}
                    </h3>
                    <p className="text-xs text-amber-100/75 leading-relaxed mt-0.5">
                      {item.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Section: Compact Medium Warm Ivory Authentication Card */}
        <div className="order-1 lg:order-2 lg:col-span-6 w-full">
          <div className="bg-[#FFF8ED] text-[#32121D] rounded-3xl p-5 sm:p-6 border border-[#D6A33A]/50 shadow-[0_24px_60px_-15px_rgba(0,0,0,0.45)] w-full max-w-[420px] mx-auto">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
