import { adSenseConfig } from '@/config/adsense';

export const ADSENSE_CONSENT_EVENT = 'cashback-radar:ads-consent-change';

let adSenseScriptPromise;
let consentInMemory = null;
const consentStorageKey = 'cashback-radar:ads-consent';
const requestedAdSlots = new WeakSet();

function readStoredConsent() {
  if (typeof window === 'undefined') return consentInMemory;
  try {
    const savedConsent = window.localStorage.getItem(consentStorageKey);
    if (['denied', 'non-personalized', 'personalized'].includes(savedConsent)) {
      consentInMemory = savedConsent;
      return savedConsent;
    }
    return consentInMemory;
  } catch {
    return consentInMemory;
  }
}

export function getAdSenseConsent() {
  const savedConsent = readStoredConsent();
  if (!adSenseConfig.enabled) {
    return { adsAllowed: false, personalizedAds: false, status: savedConsent };
  }
  if (adSenseConfig.requireConsent && !savedConsent) {
    return { adsAllowed: false, personalizedAds: false, status: null };
  }

  if (savedConsent === 'denied') {
    return { adsAllowed: false, personalizedAds: false, status: 'denied' };
  }
  if (savedConsent === 'non-personalized') {
    return { adsAllowed: true, personalizedAds: false, status: savedConsent };
  }

  return {
    adsAllowed: true,
    personalizedAds: true,
    status: savedConsent || null,
  };
}

export function subscribeToAdSenseConsent(onChange) {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(ADSENSE_CONSENT_EVENT, onChange);
  return () => window.removeEventListener(ADSENSE_CONSENT_EVENT, onChange);
}

export function setAdSenseConsent({ adsAllowed, personalizedAds = false }) {
  if (typeof window === 'undefined') return;
  const consent = adsAllowed === true
    ? (personalizedAds === true ? 'personalized' : 'non-personalized')
    : 'denied';
  consentInMemory = consent;
  try {
    window.localStorage.setItem(consentStorageKey, consent);
  } catch {
    // A escolha continua valendo durante esta sessão se o armazenamento estiver indisponível.
  }
  window.dispatchEvent(new Event(ADSENSE_CONSENT_EVENT));
}

export function applyAdSenseConsent(consent) {
  if (typeof window === 'undefined') return;
  window.adsbygoogle = window.adsbygoogle || [];
  try {
    window.adsbygoogle.pauseAdRequests = consent.adsAllowed ? 0 : 1;
    window.adsbygoogle.requestNonPersonalizedAds = consent.personalizedAds ? 0 : 1;
    if (typeof window.gtag === 'function') {
      window.gtag('consent', 'update', {
        ad_storage: consent.adsAllowed ? 'granted' : 'denied',
        ad_user_data: consent.personalizedAds ? 'granted' : 'denied',
        ad_personalization: consent.personalizedAds ? 'granted' : 'denied',
      });
    }
  } catch {
    // AdSense may be blocked by a browser extension or unavailable in this session.
  }
}

export function loadAdSenseScript(publisherId) {
  if (typeof window === 'undefined' || typeof document === 'undefined' || !publisherId) {
    return Promise.resolve(false);
  }
  if (adSenseScriptPromise) return adSenseScriptPromise;

  const existingScript = document.querySelector('script[src*="pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"]');
  if (existingScript) {
    adSenseScriptPromise = Promise.resolve(true);
    return adSenseScriptPromise;
  }

  window.adsbygoogle = window.adsbygoogle || [];
  const script = document.createElement('script');
  script.async = true;
  script.crossOrigin = 'anonymous';
  script.dataset.cashbackRadarAdsense = 'true';
  script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(publisherId)}`;

  let scriptPromise;
  scriptPromise = new Promise((resolve) => {
    script.addEventListener('load', () => resolve(true), { once: true });
    script.addEventListener('error', () => {
      script.remove();
      if (adSenseScriptPromise === scriptPromise) adSenseScriptPromise = null;
      resolve(false);
    }, { once: true });
    document.head.appendChild(script);
  });

  adSenseScriptPromise = scriptPromise;
  return scriptPromise;
}

export function requestAdSenseSlot(element) {
  if (!element || requestedAdSlots.has(element) || typeof window === 'undefined') return;
  requestedAdSlots.add(element);
  try {
    window.adsbygoogle = window.adsbygoogle || [];
    window.adsbygoogle.push({});
  } catch {
    // A failed ad request does not interrupt the comparison UI.
  }
}
