let initializedClientId = null;
let activeCredentialHandler = null;
let scriptLoadPromise = null;

export const setActiveGoogleCredentialHandler = (handler) => {
  activeCredentialHandler = typeof handler === 'function' ? handler : null;
};

export const ensureGoogleIdentityScript = () => {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Window is unavailable'));
  }
  if (window.google?.accounts?.id) {
    return Promise.resolve(window.google.accounts.id);
  }
  if (scriptLoadPromise) {
    return scriptLoadPromise;
  }

  scriptLoadPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(
      'script[src="https://accounts.google.com/gsi/client"]'
    );
    if (existing) {
      const checkInterval = setInterval(() => {
        if (window.google?.accounts?.id) {
          clearInterval(checkInterval);
          resolve(window.google.accounts.id);
        }
      }, 50);
      setTimeout(() => {
        clearInterval(checkInterval);
        if (window.google?.accounts?.id) {
          resolve(window.google.accounts.id);
        } else {
          reject(new Error('Google Identity Services failed to initialize'));
        }
      }, 8000);
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => {
      if (window.google?.accounts?.id) {
        resolve(window.google.accounts.id);
      } else {
        reject(new Error('Google Identity Services unavailable after load'));
      }
    };
    script.onerror = () => {
      scriptLoadPromise = null;
      reject(new Error('Failed to load Google Identity Services'));
    };
    document.head.appendChild(script);
  });

  return scriptLoadPromise;
};

export const ensureGoogleInitialized = async (clientId) => {
  if (!clientId) return null;
  const gsi = await ensureGoogleIdentityScript();
  if (initializedClientId !== clientId) {
    console.info('[GoogleAuth] Initializing GIS:', {
      origin: typeof window !== 'undefined' ? window.location.origin : 'ssr',
      runtimeClientId: String(clientId),
      matchesExpectedLength: String(clientId).length === 72,
      source: 'googleIdentity.js',
    });
    gsi.initialize({
      client_id: clientId,
      callback: (response) => {
        activeCredentialHandler?.(response);
      },
      auto_select: false,
      ux_mode: 'popup',
      use_fedcm_for_prompt: false,
    });
    initializedClientId = clientId;
  }
  return gsi;
};
