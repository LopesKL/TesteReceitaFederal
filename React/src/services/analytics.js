import { adSenseConfig } from '@/config/adsense';
import { getAdSenseConsent } from '@services/adsense';

const consentStorageKey = 'cashback-radar:analytics-consent';
const measurementId = import.meta.env.VITE_GA_MEASUREMENT_ID || '';
const measurementIdPattern = /^G-[A-Z0-9]+$/;
const analyticsConfigured = measurementIdPattern.test(measurementId);

function getGoogleConsentState(analyticsAllowed) {
  const adsConsent = adSenseConfig.enabled
    ? getAdSenseConsent()
    : { adsAllowed: false, personalizedAds: false };

  return {
    analytics_storage: analyticsAllowed ? 'granted' : 'denied',
    ad_storage: adsConsent.adsAllowed ? 'granted' : 'denied',
    ad_user_data: adsConsent.personalizedAds ? 'granted' : 'denied',
    ad_personalization: adsConsent.personalizedAds ? 'granted' : 'denied',
  };
}

let analyticsLoaded = false;
let analyticsEnabled = false;
let analyticsLoadingPromise = null;
let lastPagePath = null;
let consentInMemory = null;

function safeCampaignValue(value) {
  const normalized = String(value || '').trim();
  return /^[a-zA-Z0-9_.-]{1,100}$/.test(normalized) ? normalized : undefined;
}

function readCampaignParameters() {
  if (typeof window === 'undefined') return {};

  const params = new URLSearchParams(window.location.search);
  return {
    campaign_source: safeCampaignValue(params.get('utm_source')),
    campaign_medium: safeCampaignValue(params.get('utm_medium')),
    campaign_name: safeCampaignValue(params.get('utm_campaign')),
  };
}

const initialCampaignParameters = readCampaignParameters();

function getGtag() {
  if (typeof window === 'undefined') return null;
  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function gtag() { window.dataLayer.push(arguments); };
  return window.gtag;
}

function safeText(value, maxLength = 100) {
  if (typeof value !== 'string' && typeof value !== 'number') return undefined;
  const normalized = Array.from(String(value))
    .filter((character) => {
      const code = character.charCodeAt(0);
      return code >= 32 && code !== 127;
    })
    .join('')
    .trim();
  return normalized ? normalized.slice(0, maxLength) : undefined;
}

function storeParameters(store) {
  return {
    store_id: safeText(store?.id),
    store_name: safeText(store?.name),
    store_category: safeText(store?.categoryGroup || store?.category),
  };
}

function cleanParameters(parameters) {
  return Object.fromEntries(Object.entries(parameters).filter(([, value]) => (
    (typeof value === 'string' && value.length > 0)
    || (typeof value === 'number' && Number.isFinite(value))
    || typeof value === 'boolean'
  )));
}

function sendEvent(eventName, parameters = {}) {
  const gtag = getGtag();
  if (!analyticsEnabled || !gtag) return;
  gtag('event', eventName, cleanParameters(parameters));
}

function safePath(pathname) {
  if (typeof pathname !== 'string' || !pathname.startsWith('/')) return '/';
  return pathname.split(/[?#]/, 1)[0].slice(0, 300) || '/';
}

function safeReferrer(previousPath) {
  if (typeof window === 'undefined') return undefined;
  if (previousPath) return `${window.location.origin}${previousPath}`;
  if (!document.referrer) return undefined;

  try {
    const referrer = new URL(document.referrer);
    return referrer.origin === window.location.origin
      ? `${referrer.origin}${safePath(referrer.pathname)}`
      : `${referrer.origin}/`;
  } catch {
    return undefined;
  }
}

function getPageLocation(pathname) {
  return `${window.location.origin}${safePath(pathname)}`;
}

export function isAnalyticsConfigured() {
  return analyticsConfigured;
}

export function getAnalyticsConsent() {
  if (typeof window === 'undefined') return null;
  try {
    const consent = window.localStorage.getItem(consentStorageKey);
    if (consent === 'granted' || consent === 'denied') {
      consentInMemory = consent;
      return consent;
    }
    return consentInMemory;
  } catch {
    return consentInMemory;
  }
}

export function initializeAnalytics() {
  if (!analyticsConfigured || typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(false);
  }

  const gtag = getGtag();
  if (!gtag) return Promise.resolve(false);
  gtag('consent', 'update', getGoogleConsentState(true));

  if (analyticsLoaded) {
    if (!analyticsEnabled) {
      analyticsEnabled = true;
      lastPagePath = null;
      trackPageView(window.location.pathname);
    }
    return Promise.resolve(true);
  }
  if (analyticsLoadingPromise) return analyticsLoadingPromise;

  gtag('js', new Date());
  gtag('config', measurementId, {
    send_page_view: false,
    allow_google_signals: false,
    allow_ad_personalization_signals: false,
    debug_mode: import.meta.env.DEV,
    ...cleanParameters(initialCampaignParameters),
  });

  analyticsLoadingPromise = new Promise((resolve) => {
    const script = document.createElement('script');
    script.async = true;
    script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(measurementId)}`;
    script.dataset.ga4 = measurementId;
    script.onload = () => {
      analyticsLoaded = true;
      analyticsEnabled = getAnalyticsConsent() === 'granted';
      if (analyticsEnabled) {
        lastPagePath = null;
        trackPageView(window.location.pathname);
      }
      resolve(analyticsEnabled);
    };
    script.onerror = () => {
      analyticsEnabled = false;
      script.remove();
      analyticsLoadingPromise = null;
      resolve(false);
    };
    document.head.appendChild(script);
  });

  return analyticsLoadingPromise;
}

export function setAnalyticsConsent(consent) {
  const nextConsent = consent === 'granted' ? 'granted' : 'denied';
  consentInMemory = nextConsent;
  try {
    window.localStorage.setItem(consentStorageKey, nextConsent);
  } catch {
    // Analytics follows this choice for the current page even when storage is unavailable.
  }

  const gtag = getGtag();
  if (nextConsent === 'granted') {
    return initializeAnalytics();
  }

  analyticsEnabled = false;
  lastPagePath = null;
  if (gtag && (analyticsLoaded || analyticsLoadingPromise)) {
    gtag('consent', 'update', getGoogleConsentState(false));
  }
  return Promise.resolve(false);
}

export function trackPageView(pathname) {
  if (!analyticsEnabled || typeof window === 'undefined') return;
  const path = safePath(pathname);
  if (path === lastPagePath) return;

  const pageLocation = getPageLocation(path);
  sendEvent('page_view', {
    page_title: safeText(document.title),
    page_location: pageLocation,
    page_referrer: safeReferrer(lastPagePath),
  });
  lastPagePath = path;
}

export function trackStoreSearch(store, { method = 'submit', matchStatus = 'matched' } = {}) {
  sendEvent('search_store', {
    ...storeParameters(store),
    search_method: method,
    match_status: matchStatus,
  });
}

export function trackStoreView(store, viewType = 'comparison_modal') {
  sendEvent('view_store', {
    ...storeParameters(store),
    view_type: safeText(viewType),
  });
}

export function trackCashbackComparison({ store, offerCount, bestPlatform, bestCashbackPercent }) {
  sendEvent('compare_cashback', {
    ...storeParameters(store),
    offer_count: offerCount,
    best_platform: safeText(bestPlatform?.id),
    best_cashback_percent: bestCashbackPercent,
  });
}

export function trackStoreFilter({ filterType, filterValue, resultsCount }) {
  sendEvent('filter_stores', {
    filter_type: safeText(filterType),
    filter_value: safeText(filterValue),
    results_count: resultsCount,
  });
}

export function trackStoreSort(sortBy) {
  sendEvent('sort_stores', { sort_by: safeText(sortBy) });
}

export function trackCashbackClick({ store, platform, rate, record, placement }) {
  const cashbackAmount = Number(record?.cashbackAmount);
  const offerType = Number.isFinite(rate) && rate > 0
    ? 'percentage'
    : Number.isFinite(cashbackAmount) && cashbackAmount > 0
      ? 'fixed_amount'
      : record?.rateStatus === 'app-only'
        ? 'app_only'
        : 'unspecified';

  sendEvent('click_cashback', {
    ...storeParameters(store),
    platform_id: safeText(platform?.id),
    platform_name: safeText(platform?.name),
    cashback_percent: Number.isFinite(rate) && rate > 0 ? rate : undefined,
    cashback_amount: Number.isFinite(cashbackAmount) && cashbackAmount > 0 ? cashbackAmount : undefined,
    offer_type: offerType,
    offer_status: safeText(record?.rateStatus),
    placement: safeText(placement),
  });
}
