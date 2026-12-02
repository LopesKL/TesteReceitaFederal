import { useEffect, useMemo, useRef } from 'react';
import { adSenseConfig } from '@/config/adsense';
import { applyAdSenseConsent, loadAdSenseScript, requestAdSenseSlot } from '@services/adsense';
import useAdSenseConsent from '@hooks/useAdSenseConsent';

function cssDimension(value) {
  if (typeof value === 'number') return `${value}px`;
  return value;
}

function AdBanner({
  placement,
  slotId,
  format = 'auto',
  responsive = true,
  width,
  height,
  reservedHeight = 90,
  className = '',
  style,
  enabled = true,
}) {
  const adRef = useRef(null);
  const consent = useAdSenseConsent();
  const placementConfig = placement ? adSenseConfig.placements[placement] : null;
  const resolvedSlotId = slotId || placementConfig?.slotId || '';
  const canRender = adSenseConfig.enabled
    && enabled
    && (!placementConfig || placementConfig.enabled)
    && consent.adsAllowed
    && Boolean(resolvedSlotId && /^\d+$/.test(resolvedSlotId));
  const adStyle = useMemo(() => ({
    display: 'block',
    width: cssDimension(width) || '100%',
    ...(height ? { height: cssDimension(height) } : {}),
    ...(!height && reservedHeight ? { minHeight: cssDimension(reservedHeight) } : {}),
  }), [height, reservedHeight, width]);

  useEffect(() => {
    const adElement = adRef.current;
    if (!canRender || !adElement) return;

    applyAdSenseConsent(consent);
    loadAdSenseScript(adSenseConfig.publisherId);
    requestAdSenseSlot(adElement);
  }, [canRender, consent, resolvedSlotId]);

  if (!canRender) return null;

  return (
    <aside
      className={`ad-banner${placement ? ` ad-banner-${placement}` : ''}${className ? ` ${className}` : ''}`}
      style={style}
      aria-label="Publicidade"
    >
      <ins
        ref={adRef}
        className="adsbygoogle"
        style={adStyle}
        data-ad-client={adSenseConfig.publisherId}
        data-ad-slot={resolvedSlotId}
        data-ad-format={format}
        data-full-width-responsive={responsive ? 'true' : undefined}
      />
    </aside>
  );
}

export default AdBanner;
