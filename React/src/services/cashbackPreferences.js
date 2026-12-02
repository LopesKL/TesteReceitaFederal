export const FAVORITES_STORAGE_KEY = 'cashback-radar:favorites';
export const RATE_HISTORY_STORAGE_KEY = 'cashback-radar:rate-history';

export function getStoredFavorites() {
  try {
    const stored = JSON.parse(window.localStorage.getItem(FAVORITES_STORAGE_KEY) || '[]');
    return Array.isArray(stored) ? stored : [];
  } catch {
    return [];
  }
}

export function getStoredRateHistory() {
  try {
    const stored = JSON.parse(window.localStorage.getItem(RATE_HISTORY_STORAGE_KEY) || '[]');
    return Array.isArray(stored) ? stored.filter((entry) => entry?.storeKey && entry?.platformId) : [];
  } catch {
    return [];
  }
}
