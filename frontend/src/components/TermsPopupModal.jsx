import { useNavigate } from 'react-router-dom';
import { FileText, ShieldCheck, CheckCircle2, ExternalLink } from 'lucide-react';
import { useTerms } from '../context/TermsContext';
import { formatDateDDMMYYYY } from '../utils/formatters';

export default function TermsPopupModal({ isOpen, policy }) {
  const { acceptTerms, accepting, closeTermsModal } = useTerms();
  const navigate = useNavigate();

  if (!isOpen || !policy) return null;

  const handleReadFull = () => {
    closeTermsModal();
    navigate('/terms-and-conditions');
  };

  const sections = policy.sections || [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mandatory-terms-title"
    >
      <div className="relative bg-[#FAF8F5] rounded-3xl max-w-lg w-full border border-amber-200 shadow-2xl overflow-hidden flex flex-col max-h-[86vh]">
        <div className="bg-gradient-to-r from-[#5E1128] via-[#8B1E3F] to-[#5E1128] text-white px-6 py-5">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-200 uppercase tracking-wider">
              <ShieldCheck className="w-3.5 h-3.5 text-amber-300" />
              Mandatory Policy • v{policy.version} • Updated{' '}
              {formatDateDDMMYYYY(policy.lastUpdated || policy.updatedAt)}
            </div>
            <h2
              id="mandatory-terms-title"
              className="font-display text-xl sm:text-2xl font-bold text-amber-50 flex items-center gap-2"
            >
              <FileText className="w-5 h-5 text-amber-300 shrink-0" />
              {policy.title || 'Terms & Conditions'}
            </h2>
          </div>
        </div>

        <div className="p-5 sm:p-6 overflow-y-auto space-y-3 bg-white flex-1">
          <p className="text-xs text-stone-700 leading-relaxed bg-amber-50/80 border border-amber-200 rounded-xl p-3">
            You are welcome to browse our collection freely. To add items to cart, save
            to wishlist, write reviews, or place an order, please review and accept our
            latest Terms &amp; Conditions (v{policy.version}).
          </p>

          <div className="space-y-2.5">
            {sections.slice(0, 6).map((sec) => (
              <div
                key={`${sec.sectionNumber}-${sec.slug}`}
                className="rounded-xl bg-[#FAF8F5] border border-amber-200/70 p-3 space-y-1"
              >
                <p className="text-xs font-bold text-[#8B1E3F]">
                  {sec.sectionNumber}. {sec.title}
                </p>
                <p className="text-xs text-stone-600 leading-relaxed line-clamp-3">
                  {sec.content}
                </p>
              </div>
            ))}
          </div>

          {sections.length > 6 && (
            <p className="text-[11px] text-stone-500 text-center pt-1">
              Showing 6 of {sections.length} sections. Use &ldquo;Read Full Terms&rdquo; to
              view all 20 sections, including our No Return &amp; No Exchange policy with
              statutory consumer protection exceptions.
            </p>
          )}
        </div>

        <div className="p-4 sm:px-6 bg-[#FAF8F5] border-t border-amber-200/80 flex flex-wrap items-center justify-between gap-2.5">
          <button
            type="button"
            onClick={handleReadFull}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-[#8B1E3F] text-[#8B1E3F] hover:bg-amber-50 text-xs font-semibold transition-colors"
          >
            <ExternalLink className="w-3.5 h-3.5" />
            Read Full Terms
          </button>
          <button
            type="button"
            onClick={acceptTerms}
            disabled={accepting}
            className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] disabled:bg-stone-400 text-white text-xs sm:text-sm font-semibold shadow-sm transition-colors ml-auto"
          >
            <CheckCircle2 className="w-4 h-4" />
            {accepting ? 'Recording Acceptance...' : 'Accept Terms & Continue'}
          </button>
        </div>
      </div>
    </div>
  );
}
