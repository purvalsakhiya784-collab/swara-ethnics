import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { X, FileText, ShieldCheck, CheckCircle2, ExternalLink } from 'lucide-react';
import api, { getErrorMessage } from '../utils/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { formatDateDDMMYYYY } from '../utils/formatters';

export const GUEST_TERMS_STORAGE_KEY = 'swara_terms_acceptance';

export default function TermsPopupModal({ isOpen, policy, onClose }) {
  const { isAuthenticated, syncUserProfile } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();
  const [accepting, setAccepting] = useState(false);

  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !policy) return null;

  const handleAccept = async () => {
    setAccepting(true);
    try {
      if (isAuthenticated) {
        const { data } = await api.post('/terms/accept');
        if (data?.termsAcceptance) {
          syncUserProfile({ termsAcceptance: data.termsAcceptance });
        }
      } else {
        const guestRecord = {
          accepted: true,
          version: policy.version,
          policyId: policy._id,
          acceptedAt: new Date().toISOString(),
        };
        try {
          localStorage.setItem(GUEST_TERMS_STORAGE_KEY, JSON.stringify(guestRecord));
        } catch {
          // ignore storage errors
        }
      }

      showToast(`Terms & Conditions v${policy.version} accepted`);
      onClose();
    } catch (err) {
      showToast(getErrorMessage(err, 'Unable to record Terms acceptance'), 'error');
    } finally {
      setAccepting(false);
    }
  };

  const handleReadFull = () => {
    onClose();
    navigate('/terms-and-conditions');
  };

  const sections = policy.sections || [];

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative bg-[#FAF8F5] rounded-3xl max-w-lg w-full border border-amber-200 shadow-2xl overflow-hidden flex flex-col max-h-[85vh]"
      >
        <div className="bg-gradient-to-r from-[#5E1128] via-[#8B1E3F] to-[#5E1128] text-white px-6 py-5 flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-200 uppercase tracking-wider">
              <ShieldCheck className="w-3.5 h-3.5 text-amber-300" />
              Policy v{policy.version} • Updated{' '}
              {formatDateDDMMYYYY(policy.lastUpdated || policy.updatedAt)}
            </div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-amber-50 flex items-center gap-2">
              <FileText className="w-5 h-5 text-amber-300 shrink-0" />
              {policy.title || 'Terms & Conditions'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Terms & Conditions popup"
            className="p-1.5 rounded-full text-amber-100 hover:bg-white/15 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 sm:p-6 overflow-y-auto space-y-3 bg-white flex-1">
          <p className="text-xs text-stone-600 leading-relaxed">
            Please review a quick summary of our store policies before continuing. By shopping
            with Swara Ethnics, you agree to these terms:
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
              Showing 6 of {sections.length} sections. Click &ldquo;Read Full Terms&rdquo; to
              view all sections including our No Return &amp; No Exchange policy and statutory
              exceptions.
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
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-full border border-stone-300 bg-white text-stone-700 hover:bg-stone-50 text-xs font-semibold transition-colors"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handleAccept}
              disabled={accepting}
              className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[#8B1E3F] hover:bg-[#6E1631] disabled:bg-stone-400 text-white text-xs font-semibold shadow-sm transition-colors"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {accepting ? 'Saving...' : 'Accept'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
