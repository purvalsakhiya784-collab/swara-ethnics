import { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getErrorMessage } from '../utils/api';
import {
  ensureGoogleInitialized,
  setActiveGoogleCredentialHandler,
} from '../utils/googleIdentity';

export default function GoogleAuthButton({ onSuccess, buttonWidth = 280 }) {
  const { googleLogin } = useAuth();
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [buttonReady, setButtonReady] = useState(false);
  const buttonContainerRef = useRef(null);
  const submittingRef = useRef(false);
  const clientId = String(import.meta.env.VITE_GOOGLE_CLIENT_ID || '')
    .trim()
    .replace(/^["']|["']$/g, '');

  const handleCredentialSuccess = async (credentialResponse) => {
    if (submittingRef.current) return;
    setError('');
    if (!credentialResponse?.credential) {
      setError('Google sign-in was cancelled or did not return a credential.');
      return;
    }
    submittingRef.current = true;
    setSubmitting(true);
    try {
      const loggedIn = await googleLogin(credentialResponse.credential);
      if (!loggedIn?.token) {
        setError('Unable to complete Google sign-in. Please try again.');
        return;
      }
      if (onSuccess) onSuccess(loggedIn);
    } catch (err) {
      setError(getErrorMessage(err, 'Google sign-in failed. Please try again.'));
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const latestHandlerRef = useRef(handleCredentialSuccess);
  latestHandlerRef.current = handleCredentialSuccess;

  useEffect(() => {
    if (!clientId) return undefined;
    let active = true;

    setActiveGoogleCredentialHandler((resp) => {
      latestHandlerRef.current?.(resp);
    });

    ensureGoogleInitialized(clientId)
      .then((gsi) => {
        if (!active || !gsi || !buttonContainerRef.current) return;
        try {
          gsi.disableAutoSelect?.();
        } catch {
          // ignore
        }
        buttonContainerRef.current.innerHTML = '';
        gsi.renderButton(buttonContainerRef.current, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          text: 'continue_with',
          shape: 'pill',
          width: buttonWidth,
        });
        setButtonReady(true);
      })
      .catch(() => {
        if (active) setButtonReady(false);
      });

    return () => {
      active = false;
    };
  }, [clientId]);

  return (
    <div className="space-y-3">
      <div className="relative flex items-center justify-center">
        <div className="border-t border-[#D6A33A]/35 w-full" />
        <span className="bg-[#FFF8ED] text-[#6B3A4B] rounded-full px-3 py-0.5 text-[10px] font-bold uppercase tracking-wider shrink-0">
          OR
        </span>
        <div className="border-t border-[#D6A33A]/35 w-full" />
      </div>

      {submitting && (
        <div className="w-full py-2.5 px-4 rounded-full bg-amber-50 border border-amber-200 text-[#8B1E3F] font-semibold text-sm inline-flex items-center justify-center gap-2">
          <Loader2 className="w-4 h-4 animate-spin" />
          Signing in with Google...
        </div>
      )}
      {clientId ? (
        <div
          className={
            submitting
              ? 'hidden'
              : 'flex justify-center w-full overflow-hidden min-h-[42px]'
          }
          onMouseEnter={() => {
            setActiveGoogleCredentialHandler((resp) => {
              latestHandlerRef.current?.(resp);
            });
          }}
        >
          <div ref={buttonContainerRef} />
          {!buttonReady && (
            <span className="text-xs text-stone-400 self-center">
              Loading Google Sign-In...
            </span>
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={() =>
            setError(
              'Google Sign-In is not configured yet. Add VITE_GOOGLE_CLIENT_ID in frontend/.env.'
            )
          }
          className="w-full py-2.5 px-4 rounded-full bg-white hover:bg-amber-50/60 border border-stone-300 text-stone-700 font-semibold text-sm inline-flex items-center justify-center gap-2.5 transition-colors shadow-xs"
        >
          <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
            />
          </svg>
          Continue with Google
        </button>
      )}

      {error && (
        <p className="text-xs text-red-600 text-center bg-red-50 border border-red-200 rounded-xl px-3 py-2">
          {error}
        </p>
      )}
    </div>
  );
}
