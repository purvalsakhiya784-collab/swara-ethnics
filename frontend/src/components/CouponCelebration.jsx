import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Sparkles } from 'lucide-react';
import { formatINR } from '../utils/formatters';
import './CouponCelebration.css';

const LID_OPEN_DELAY_MS = 1000;
const PARTICLE_BURST_DELAY_MS = 1750;
const COUNT_UP_DELAY_MS = 2400;
const COMPACT_TRANSITION_MS = 5800;

const CONFETTI_PALETTE = [
  '#FDE68A',
  '#D6A33A',
  '#F9A8D4',
  '#FFF8ED',
  '#F59E0B',
  '#F472B6',
];

export default function CouponCelebration({
  active,
  celebrationKey = 0,
  coupon,
}) {
  const [phase, setPhase] = useState('celebrating');
  const [lidOpen, setLidOpen] = useState(false);
  const [burstActive, setBurstActive] = useState(false);
  const [animatedSavings, setAnimatedSavings] = useState(0);

  const discountAmount = Math.max(0, Number(coupon?.discountAmount) || 0);
  const discountLabel = useMemo(() => {
    if (!coupon) return '';
    if (coupon.discountType === 'percentage' && Number(coupon.discountValue) > 0) {
      return `${coupon.discountValue}% OFF`;
    }
    return `${formatINR(discountAmount)} OFF`;
  }, [coupon, discountAmount]);

  const particles = useMemo(() => {
    return Array.from({ length: 18 }, (_, i) => {
      const angle = (i / 18) * Math.PI * 2;
      const distance = 52 + ((i * 23) % 58);
      const tx = Math.round(Math.cos(angle) * distance);
      const ty = Math.round(Math.sin(angle) * distance - 10);
      return {
        id: i,
        tx: `${tx}px`,
        ty: `${ty}px`,
        rot: `${(i % 2 === 0 ? 1 : -1) * (120 + ((i * 19) % 160))}deg`,
        delay: `${(i % 5) * 0.05}s`,
        dur: `${1.1 + (i % 4) * 0.18}s`,
        color: CONFETTI_PALETTE[i % CONFETTI_PALETTE.length],
        isStar: i % 3 === 0,
        size: i % 4 === 0 ? 7 : 5,
      };
    });
  }, []);

  useEffect(() => {
    if (!active || !coupon || discountAmount <= 0) {
      setPhase('celebrating');
      setLidOpen(false);
      setBurstActive(false);
      setAnimatedSavings(0);
      return undefined;
    }

    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (reducedMotion) {
      setPhase('compact');
      setLidOpen(true);
      setBurstActive(false);
      setAnimatedSavings(discountAmount);
      return undefined;
    }

    setPhase('celebrating');
    setLidOpen(false);
    setBurstActive(false);
    setAnimatedSavings(0);

    let rafId = 0;
    const lidTimer = window.setTimeout(() => setLidOpen(true), LID_OPEN_DELAY_MS);
    const burstTimer = window.setTimeout(() => setBurstActive(true), PARTICLE_BURST_DELAY_MS);
    const countTimer = window.setTimeout(() => {
      const start = performance.now();
      const duration = 900;
      const tick = (now) => {
        const progress = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - progress, 3);
        setAnimatedSavings(Math.round(discountAmount * eased));
        if (progress < 1) {
          rafId = window.requestAnimationFrame(tick);
        }
      };
      rafId = window.requestAnimationFrame(tick);
    }, COUNT_UP_DELAY_MS);

    const compactTimer = window.setTimeout(() => {
      setAnimatedSavings(discountAmount);
      setPhase('compact');
    }, COMPACT_TRANSITION_MS);

    return () => {
      window.clearTimeout(lidTimer);
      window.clearTimeout(burstTimer);
      window.clearTimeout(countTimer);
      window.clearTimeout(compactTimer);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [active, celebrationKey, coupon, discountAmount]);

  if (!active || !coupon) return null;

  if (phase === 'compact') {
    return (
      <div className="coupon-glass-compact px-3.5 py-3 text-left">
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="coupon-check-pop w-7 h-7 rounded-full bg-[#D6A33A]/20 border border-[#D6A33A]/60 flex items-center justify-center shrink-0">
              <CheckCircle2 className="w-4 h-4 text-[#FDE68A]" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold text-[#FFF8ED] truncate">
                Coupon Applied Successfully
              </p>
              <p className="text-[11px] text-amber-200/90 truncate">
                <span className="font-bold tracking-wide text-[#FDE68A]">{coupon.code}</span>
                {' · '}
                <span>{discountLabel}</span>
              </p>
            </div>
          </div>
          <span className="text-xs font-extrabold text-[#FDE68A] tabular-nums shrink-0">
            You saved {formatINR(discountAmount)}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div
      key={celebrationKey}
      className="coupon-glass-card px-4 py-4 text-center"
      aria-live="polite"
    >
      <div className="pointer-events-none absolute top-3 left-4 text-amber-300/80 coupon-star-twinkle">
        <Sparkles className="w-3.5 h-3.5" />
      </div>
      <div className="pointer-events-none absolute top-3 right-4 text-pink-300/80 coupon-star-twinkle">
        <Sparkles className="w-3.5 h-3.5" />
      </div>

      <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#F3D27A]">
        SWARA ETHNICS
      </p>
      <p className="font-display text-2xl font-extrabold tracking-wider text-transparent bg-clip-text bg-gradient-to-r from-[#FFF3C4] via-[#D6A33A] to-[#F9A8D4] leading-tight">
        2027
      </p>

      <div className="relative my-3 flex items-center justify-center">
        {burstActive && (
          <>
            <span className="coupon-firework-ring" style={{ '--delay': '0s' }} />
            <span
              className="coupon-firework-ring"
              style={{ '--delay': '0.2s', borderColor: 'rgba(249, 168, 212, 0.55)' }}
            />
            {particles.map((p) => (
              <span
                key={p.id}
                className="coupon-particle"
                style={{
                  '--tx': p.tx,
                  '--ty': p.ty,
                  '--rot': p.rot,
                  '--delay': p.delay,
                  '--dur': p.dur,
                  width: `${p.size}px`,
                  height: p.isStar ? `${p.size}px` : `${Math.max(3, p.size - 2)}px`,
                  backgroundColor: p.color,
                  borderRadius: p.isStar ? '9999px' : '2px',
                  boxShadow: `0 0 8px ${p.color}`,
                }}
              />
            ))}
          </>
        )}

        <div className="gift-box-stage">
          <div className={`gift-box-body-wrap ${!lidOpen ? 'gift-box-shaking' : ''}`}>
            {lidOpen && <div className="gift-box-glow-beam" />}
            <div className={`gift-box-lid ${lidOpen ? 'gift-box-lid-open' : ''}`}>
              <div className="gift-box-bow">
                <span className="gift-box-bow-loop" />
                <span className="gift-box-bow-loop gift-box-bow-loop-right" />
              </div>
              <div className="gift-box-lid-ribbon" />
            </div>
            <div className="gift-box-base">
              <div className="gift-box-ribbon-v" />
            </div>
          </div>
        </div>
      </div>

      <p className="font-display text-lg font-bold text-[#FFF8ED]">
        A Little Gift for You!
      </p>

      <div className="mt-2 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 border border-[#D6A33A]/55 text-[11px] font-bold tracking-wider text-[#FDE68A]">
        <span>{coupon.code}</span>
        <span>•</span>
        <span>{discountLabel}</span>
      </div>

      <p className="mt-2 font-display text-xl font-extrabold text-[#FDE68A] tabular-nums">
        You saved {formatINR(animatedSavings)}
      </p>
    </div>
  );
}
