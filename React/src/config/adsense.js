const publisherId = import.meta.env.VITE_ADSENSE_PUBLISHER_ID?.trim() || '';
const validPublisherId = /^ca-pub-\d{16}$/.test(publisherId);
const getSlotId = (value) => (value && /^\d+$/.test(value) ? value : '');

const placements = {
  homeAfterHero: {
    enabled: import.meta.env.VITE_ADSENSE_HOME_AFTER_HERO === 'true',
    slotId: getSlotId(import.meta.env.VITE_ADSENSE_SLOT_HOME_AFTER_HERO),
  },
  afterComparison: {
    enabled: import.meta.env.VITE_ADSENSE_AFTER_COMPARISON === 'true',
    slotId: getSlotId(import.meta.env.VITE_ADSENSE_SLOT_AFTER_COMPARISON),
  },
};

export const adSenseConfig = Object.freeze({
  enabled: import.meta.env.PROD
    && import.meta.env.VITE_ADSENSE_ENABLED === 'true'
    && validPublisherId,
  publisherId: validPublisherId ? publisherId : '',
  autoAds: import.meta.env.VITE_ADSENSE_AUTO_ADS === 'true',
  requireConsent: import.meta.env.VITE_ADSENSE_REQUIRE_CONSENT !== 'false',
  placements: Object.freeze(placements),
});

export function hasEnabledAdSensePlacement(placement) {
  return Boolean(placement?.enabled && placement.slotId);
}
