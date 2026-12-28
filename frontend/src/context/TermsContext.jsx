import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import api from '../utils/api';
import { useAuth } from './AuthContext';
import { useToast } from './ToastContext';

const TermsContext = createContext(null);

export const GUEST_ID_STORAGE_KEY = 'swara_guest_id';
export const GUEST_TERMS_STORAGE_KEY = 'swara_terms_acceptance';
export const PENDING_CART_STORAGE_KEY = 'swara_pending_cart_action';

const readPendingCartAction = () => {
  try {
    const raw = sessionStorage.getItem(PENDING_CART_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const getOrCreateGuestId = () => {
  try {
    const existing = localStorage.getItem(GUEST_ID_STORAGE_KEY);
    if (existing && existing.length >= 8) return existing;
    const generated =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `guest-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(GUEST_ID_STORAGE_KEY, generated);
    return generated;
  } catch {
    return `guest-${Date.now()}`;
  }
};

const readGuestAcceptance = () => {
  try {
    const raw = localStorage.getItem(GUEST_TERMS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export function TermsProvider({ children }) {
  const { user, isAuthenticated, isAdmin, syncUserProfile } = useAuth();
  const { showToast } = useToast();

  const [guestId] = useState(getOrCreateGuestId);
  const [publishedPolicy, setPublishedPolicy] = useState(null);
  const [policyLoaded, setPolicyLoaded] = useState(false);
  const [guestAcceptance, setGuestAcceptance] = useState(readGuestAcceptance);
  const [termsModalOpen, setTermsModalOpen] = useState(false);
  const [accepting, setAccepting] = useState(false);
  const [pendingCartAction, setPendingCartActionState] = useState(readPendingCartAction);

  const setPendingCartAction = useCallback((payload) => {
    setPendingCartActionState(payload || null);
    try {
      if (payload) {
        sessionStorage.setItem(PENDING_CART_STORAGE_KEY, JSON.stringify(payload));
      } else {
        sessionStorage.removeItem(PENDING_CART_STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const clearPendingCartAction = useCallback(() => {
    setPendingCartActionState(null);
    try {
      sessionStorage.removeItem(PENDING_CART_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated) {
      clearPendingCartAction();
    }
  }, [isAuthenticated, clearPendingCartAction]);

  const loadPublishedPolicy = useCallback(async () => {
    try {
      const { data } = await api.get('/terms/published');
      if (data?.policy) {
        setPublishedPolicy(data.policy);
        return data.policy;
      }
    } catch {
      // ignore non-blocking fetch error
    } finally {
      setPolicyLoaded(true);
    }
    return null;
  }, []);

  useEffect(() => {
    loadPublishedPolicy();
  }, [loadPublishedPolicy]);

  // Listen for backend 403 TERMS_REQUIRED responses
  useEffect(() => {
    const handleTermsRequired = () => {
      loadPublishedPolicy();
      setTermsModalOpen(true);
    };
    window.addEventListener('swara:terms-required', handleTermsRequired);
    return () => window.removeEventListener('swara:terms-required', handleTermsRequired);
  }, [loadPublishedPolicy]);

  // Carry over guest acceptance when a guest logs in or registers
  useEffect(() => {
    if (!isAuthenticated || isAdmin || !publishedPolicy?.version) return;
    const alreadyAcceptedLatest =
      user?.termsAcceptance?.accepted &&
      user?.termsAcceptance?.version === publishedPolicy.version;
    if (alreadyAcceptedLatest) return;

    if (
      guestAcceptance?.accepted &&
      guestAcceptance?.version === publishedPolicy.version
    ) {
      api
        .post('/terms/sync-guest', { guestId })
        .then(({ data }) => {
          if (data?.synced && data?.termsAcceptance) {
            syncUserProfile({ termsAcceptance: data.termsAcceptance });
          }
        })
        .catch(() => {});
    }
  }, [
    isAuthenticated,
    isAdmin,
    publishedPolicy?.version,
    user?.termsAcceptance?.accepted,
    user?.termsAcceptance?.version,
    guestAcceptance?.accepted,
    guestAcceptance?.version,
    guestId,
    syncUserProfile,
  ]);

  const isBlocked = Boolean(
    isAuthenticated && !isAdmin && user?.termsAccessStatus === 'blocked'
  );

  const hasAcceptedLatest = useMemo(() => {
    if (isAdmin) return true;
    if (isBlocked) return false;
    if (!publishedPolicy?.version) return false;

    if (isAuthenticated) {
      if (user?.termsAccessStatus === 'allowed') return true;
      const acceptedFlag = Boolean(
        user?.termsAccepted || user?.termsAcceptance?.accepted
      );
      const acceptedVersion =
        user?.termsVersion || user?.termsAcceptance?.version || '';
      return acceptedFlag && acceptedVersion === publishedPolicy.version;
    }

    return Boolean(
      guestAcceptance?.accepted &&
        guestAcceptance?.version === publishedPolicy.version
    );
  }, [
    isAdmin,
    isBlocked,
    publishedPolicy?.version,
    isAuthenticated,
    user?.termsAccessStatus,
    user?.termsAccepted,
    user?.termsVersion,
    user?.termsAcceptance?.accepted,
    user?.termsAcceptance?.version,
    guestAcceptance?.accepted,
    guestAcceptance?.version,
  ]);

  const openTermsModal = useCallback(async () => {
    if (!publishedPolicy) {
      await loadPublishedPolicy();
    }
    setTermsModalOpen(true);
  }, [publishedPolicy, loadPublishedPolicy]);

  const closeTermsModal = useCallback(() => {
    setTermsModalOpen(false);
  }, []);

  const acceptTerms = useCallback(async () => {
    const policy = publishedPolicy || (await loadPublishedPolicy());
    if (!policy) return false;

    setAccepting(true);
    try {
      const { data } = await api.post('/terms/accept', { guestId });
      if (isAuthenticated && (data?.termsAcceptance || data?.termsAccepted)) {
        syncUserProfile({
          termsAccepted: true,
          termsAcceptedAt: data.termsAcceptedAt || data.termsAcceptance?.acceptedAt,
          termsVersion: data.termsVersion || data.termsAcceptance?.version,
          termsAcceptance: data.termsAcceptance,
        });
      } else {
        const record = data?.guestAcceptance || {
          accepted: true,
          guestId,
          version: policy.version,
          policyId: policy._id,
          acceptedAt: new Date().toISOString(),
        };
        setGuestAcceptance(record);
        try {
          localStorage.setItem(GUEST_TERMS_STORAGE_KEY, JSON.stringify(record));
        } catch {
          // ignore storage errors
        }
      }
      setTermsModalOpen(false);
      showToast(`Terms & Conditions v${policy.version} accepted`);
      return true;
    } catch (err) {
      showToast(
        err?.response?.data?.message || 'Unable to record Terms acceptance',
        'error'
      );
      return false;
    } finally {
      setAccepting(false);
    }
  }, [publishedPolicy, loadPublishedPolicy, guestId, isAuthenticated, syncUserProfile, showToast]);

  const requireTermsOrPrompt = useCallback(
    (actionName = 'continue') => {
      if (isBlocked) {
        showToast(
          'Your account access is restricted by Admin. Please contact support.',
          'error'
        );
        return false;
      }
      if (!hasAcceptedLatest) {
        showToast(
          `Please accept our Terms & Conditions to ${actionName}.`,
          'info'
        );
        openTermsModal();
        return false;
      }
      return true;
    },
    [isBlocked, hasAcceptedLatest, showToast, openTermsModal]
  );

  return (
    <TermsContext.Provider
      value={{
        guestId,
        publishedPolicy,
        policyLoaded,
        hasAcceptedLatest,
        isBlocked,
        termsModalOpen,
        accepting,
        pendingCartAction,
        setPendingCartAction,
        clearPendingCartAction,
        openTermsModal,
        closeTermsModal,
        acceptTerms,
        requireTermsOrPrompt,
        reloadPolicy: loadPublishedPolicy,
      }}
    >
      {children}
    </TermsContext.Provider>
  );
}

export function useTerms() {
  const ctx = useContext(TermsContext);
  if (!ctx) throw new Error('useTerms must be used within TermsProvider');
  return ctx;
}
