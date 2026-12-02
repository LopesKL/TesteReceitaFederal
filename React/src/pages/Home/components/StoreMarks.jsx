import { useState } from 'react';

export function PlatformMark({ platform, small = false }) {
  const [failedLogoUrl, setFailedLogoUrl] = useState(null);
  const hasLogo = Boolean(platform.logoUrl) && platform.logoUrl !== failedLogoUrl;

  return (
    <span className={`platform-mark ${platform.className}${small ? ' platform-mark-small' : ''}${hasLogo ? ' has-logo' : ''}`} aria-hidden="true">
      {hasLogo ? (
        <img
          className="platform-mark-logo"
          src={platform.logoUrl}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailedLogoUrl(platform.logoUrl)}
        />
      ) : platform.mark}
    </span>
  );
}

export function StoreMark({ store, small = false }) {
  const [failedLogoUrl, setFailedLogoUrl] = useState(null);
  const hasLogo = Boolean(store.logoUrl) && store.logoUrl !== failedLogoUrl;

  return (
    <span className={`store-mark ${store.tone}${small ? ' store-mark-small' : ''}${hasLogo ? ' has-logo' : ''}`} aria-hidden="true">
      {hasLogo ? (
        <img
          className="store-mark-logo"
          src={store.logoUrl}
          alt=""
          loading="lazy"
          onError={() => setFailedLogoUrl(store.logoUrl)}
        />
      ) : store.monogram}
    </span>
  );
}
