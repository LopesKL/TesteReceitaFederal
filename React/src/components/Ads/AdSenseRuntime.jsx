import { useEffect } from 'react';
import { adSenseConfig, hasEnabledAdSensePlacement } from '@/config/adsense';
import { applyAdSenseConsent, loadAdSenseScript } from '@services/adsense';
import useAdSenseConsent from '@hooks/useAdSenseConsent';

function AdSenseRuntime() {
  const consent = useAdSenseConsent();
  const hasManualPlacement = Object.values(adSenseConfig.placements).some(hasEnabledAdSensePlacement);

  useEffect(() => {
    if (!adSenseConfig.enabled || (!adSenseConfig.autoAds && !hasManualPlacement)) return;

    applyAdSenseConsent(consent);
    if (!consent.adsAllowed) return;

    loadAdSenseScript(adSenseConfig.publisherId);
  }, [consent, hasManualPlacement]);

  return null;
}

export default AdSenseRuntime;
