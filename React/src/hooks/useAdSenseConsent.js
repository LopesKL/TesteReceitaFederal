import { useEffect, useState } from 'react';
import { getAdSenseConsent, subscribeToAdSenseConsent } from '@services/adsense';

export default function useAdSenseConsent() {
  const [consent, setConsent] = useState(getAdSenseConsent);

  useEffect(() => subscribeToAdSenseConsent(() => setConsent(getAdSenseConsent())), []);

  return consent;
}
