import { useEffect, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import api from '../utils/api';

const DEFAULT_WHATSAPP_NUMBER = '919925917011';
const WHATSAPP_PREFILL_MESSAGE =
  'Hello Swara Ethnics! I need help with your collection.';

const formatWhatsappDigits = (raw) => {
  const digits = String(raw || DEFAULT_WHATSAPP_NUMBER).replace(/\D/g, '');
  if (!digits) return DEFAULT_WHATSAPP_NUMBER;
  if (digits.length === 10) return `91${digits}`;
  return digits;
};

export default function FloatingActionButtons() {
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [whatsappNumber, setWhatsappNumber] = useState(DEFAULT_WHATSAPP_NUMBER);

  useEffect(() => {
    let active = true;
    api
      .get('/orders/config')
      .then(({ data }) => {
        if (active && data?.storeWhatsappNumber) {
          setWhatsappNumber(data.storeWhatsappNumber);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const updateScrollState = () => {
      const scrollTop = window.scrollY || document.documentElement.scrollTop || 0;
      const docHeight =
        document.documentElement.scrollHeight - document.documentElement.clientHeight;
      const progress =
        docHeight > 0 ? Math.min(100, Math.max(0, (scrollTop / docHeight) * 100)) : 0;
      setShowScrollTop(scrollTop > 200);
      setScrollProgress(progress);
    };

    updateScrollState();
    window.addEventListener('scroll', updateScrollState, { passive: true });
    window.addEventListener('resize', updateScrollState, { passive: true });
    return () => {
      window.removeEventListener('scroll', updateScrollState);
      window.removeEventListener('resize', updateScrollState);
    };
  }, []);

  const handleScrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const whatsappUrl = `https://wa.me/${formatWhatsappDigits(
    whatsappNumber
  )}?text=${encodeURIComponent(WHATSAPP_PREFILL_MESSAGE)}`;

  // SVG circular scroll progress border math (48px viewBox, r=21)
  const radius = 21;
  const circumference = 2 * Math.PI * radius;
  const strokeDashoffset = circumference - (scrollProgress / 100) * circumference;

  return (
    <div className="fixed bottom-5 right-4 sm:bottom-6 sm:right-6 z-40 flex flex-col items-center gap-3 no-print">
      {/* 1. Round Up Arrow Button (Top) */}
      <button
        type="button"
        onClick={handleScrollToTop}
        aria-label="Scroll back to top"
        title="Back to top"
        className={`relative w-12 h-12 sm:w-[52px] sm:h-[52px] rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] text-amber-200 hover:text-white shadow-lg hover:shadow-xl flex items-center justify-center transition-all duration-300 hover:-translate-y-1 focus:outline-none focus:ring-2 focus:ring-[#D97706] ${
          showScrollTop
            ? 'opacity-100 translate-y-0 pointer-events-auto'
            : 'opacity-0 translate-y-3 pointer-events-none'
        }`}
      >
        <svg
          className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none"
          viewBox="0 0 48 48"
          aria-hidden="true"
        >
          <circle
            cx="24"
            cy="24"
            r={radius}
            fill="none"
            stroke="rgba(251, 191, 36, 0.25)"
            strokeWidth="2.5"
          />
          <circle
            cx="24"
            cy="24"
            r={radius}
            fill="none"
            stroke="#F59E0B"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            className="transition-[stroke-dashoffset] duration-100"
          />
        </svg>
        <ArrowUp className="w-5 h-5 relative z-10" strokeWidth={2.5} />
      </button>

      {/* 2. Blinking WhatsApp Floating Icon (Below Up Arrow) */}
      <div className="relative group flex items-center">
        <span
          role="tooltip"
          className="pointer-events-none absolute right-full mr-3 whitespace-nowrap rounded-full bg-[#5E1128] text-amber-50 text-xs font-semibold px-3 py-1.5 shadow-md border border-amber-300/40 opacity-0 translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 group-focus-within:opacity-100 group-focus-within:translate-x-0 transition-all duration-200 hidden sm:inline-block"
        >
          Chat with Us
        </span>

        <span
          aria-hidden="true"
          className="absolute inset-0 rounded-full bg-[#25D366] animate-whatsapp-pulse pointer-events-none"
        />

        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Chat with Us on WhatsApp"
          title="Chat with Us"
          className="relative w-12 h-12 sm:w-[52px] sm:h-[52px] rounded-full bg-[#25D366] hover:bg-[#20BA5A] text-white shadow-lg hover:shadow-xl flex items-center justify-center transition-transform duration-200 hover:scale-105 focus:outline-none focus:ring-2 focus:ring-emerald-300"
        >
          <svg
            viewBox="0 0 32 32"
            fill="currentColor"
            className="w-6 h-6 sm:w-7 sm:h-7"
            aria-hidden="true"
          >
            <path d="M16.04 2.67c-7.35 0-13.33 5.98-13.33 13.33 0 2.35.62 4.65 1.79 6.67L2.6 29.33l6.83-1.79a13.28 13.28 0 0 0 6.61 1.76h.01c7.35 0 13.33-5.98 13.33-13.33 0-3.56-1.39-6.91-3.91-9.43a13.24 13.24 0 0 0-9.43-3.87Zm0 24.42h-.01a11.04 11.04 0 0 1-5.63-1.54l-.4-.24-4.05 1.06 1.08-3.95-.26-.41a11.03 11.03 0 0 1-1.69-5.88c0-6.11 4.97-11.08 11.09-11.08 2.96 0 5.74 1.15 7.83 3.25a11.01 11.01 0 0 1 3.25 7.84c0 6.11-4.97 11.08-11.09 11.08Zm6.08-8.3c-.33-.17-1.97-.97-2.28-1.08-.31-.11-.53-.17-.75.17-.22.33-.86 1.08-1.05 1.3-.19.22-.39.25-.72.08-.33-.17-1.4-.52-2.67-1.65-.99-.88-1.65-1.97-1.85-2.3-.19-.33-.02-.51.15-.68.15-.15.33-.39.5-.58.17-.19.22-.33.33-.56.11-.22.06-.42-.03-.58-.08-.17-.75-1.8-1.03-2.47-.27-.65-.55-.56-.75-.57h-.64c-.22 0-.58.08-.89.42-.31.33-1.17 1.14-1.17 2.78 0 1.64 1.2 3.22 1.36 3.44.17.22 2.35 3.59 5.7 5.03.8.34 1.42.55 1.91.7.8.25 1.53.22 2.1.13.64-.1 1.97-.81 2.25-1.59.28-.78.28-1.44.19-1.59-.08-.14-.3-.22-.64-.39Z" />
          </svg>
        </a>
      </div>
    </div>
  );
}
