import { useEffect, useState } from 'react';
import { Button } from 'antd';
import { adSenseConfig } from '@/config/adsense';
import {
  getAnalyticsConsent,
  initializeAnalytics,
  isAnalyticsConfigured,
  setAnalyticsConsent,
} from '@services/analytics';
import { getAdSenseConsent, setAdSenseConsent } from '@services/adsense';

function AnalyticsConsent() {
  const analyticsConfigured = isAnalyticsConfigured();
  const adConsentConfigured = adSenseConfig.enabled;
  const adConsentRequired = adConsentConfigured && adSenseConfig.requireConsent;
  const [consent, setConsent] = useState(getAnalyticsConsent);
  const [adConsent, setAdConsent] = useState(getAdSenseConsent);
  const [open, setOpen] = useState(() => (
    (analyticsConfigured && getAnalyticsConsent() === null)
    || (adConsentRequired && getAdSenseConsent().status === null)
  ));

  useEffect(() => {
    if (consent === 'granted') initializeAnalytics();
  }, [consent]);

  if (!analyticsConfigured && !adConsentConfigured) return null;

  const chooseConsent = (nextConsent) => {
    setConsent(nextConsent);
    setAnalyticsConsent(nextConsent);
    setOpen((adConsentRequired && adConsent.status === null));
  };

  const chooseAdConsent = (adsAllowed, personalizedAds = false) => {
    setAdSenseConsent({ adsAllowed, personalizedAds });
    const nextAdConsent = getAdSenseConsent();
    setAdConsent(nextAdConsent);
    setOpen(analyticsConfigured && consent === null);
  };

  return (
    <>
      {open && (
        <section className="analytics-consent-banner" role="dialog" aria-labelledby="analytics-consent-title">
          <div className="analytics-consent-copy">
            <h2 id="analytics-consent-title">Privacidade e medição</h2>
            {analyticsConfigured && (
              <p>
                O Google Analytics ajuda a entender visitas e uso do comparador. Só carregamos a medição se você aceitar;
                não enviamos termos livres de busca, dados de compra ou URLs das ofertas.
              </p>
            )}
            {adConsentConfigured && (
              <p>
                A publicidade do Google pode usar cookies e identificadores para exibir e medir anúncios. A escolha para anúncios é separada do Analytics; você pode alterá-la aqui.
              </p>
            )}
          </div>
          <div className="analytics-consent-actions">
            {analyticsConfigured && (
              <>
                <Button onClick={() => chooseConsent('denied')}>Recusar Analytics</Button>
                <Button type="primary" onClick={() => chooseConsent('granted')}>Aceitar Analytics</Button>
              </>
            )}
            {adConsentConfigured && (
              <>
                <Button onClick={() => chooseAdConsent(false)}>Recusar anúncios</Button>
                <Button onClick={() => chooseAdConsent(true, false)}>Permitir sem personalização</Button>
                <Button type="primary" onClick={() => chooseAdConsent(true, true)}>Permitir personalizados</Button>
              </>
            )}
          </div>
        </section>
      )}
      <Button
        className="analytics-consent-trigger"
        size="small"
        type="default"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
      >
        Privacidade e cookies
      </Button>
    </>
  );
}

export default AnalyticsConsent;
