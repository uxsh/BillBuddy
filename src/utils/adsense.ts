export const ADSENSE_CLIENT_ID =
  (import.meta.env.VITE_ADSENSE_CLIENT_ID as string | undefined)?.trim() || '';

export const ADSENSE_UNLOCK_SLOT_ID =
  (import.meta.env.VITE_ADSENSE_SLOT_ID as string | undefined)?.trim() || '';

export const ADSENSE_BANNER_SLOT_ID =
  (import.meta.env.VITE_ADSENSE_BANNER_SLOT_ID as string | undefined)?.trim() || '';

let scriptInjected = false;

export function isAdSenseConfigured(): boolean {
  return Boolean(ADSENSE_CLIENT_ID && ADSENSE_CLIENT_ID.startsWith('ca-pub-'));
}

/**
 * Loads Google AdSense asynchronously once on the client when VITE_ADSENSE_CLIENT_ID is set.
 * Never blocks first paint or crashes if an ad-blocker is active.
 */
export function ensureAdSenseScriptLoaded(): boolean {
  if (!isAdSenseConfigured() || typeof document === 'undefined') {
    return false;
  }

  if (
    scriptInjected ||
    document.querySelector('script[data-billbuddy-adsense="true"]')
  ) {
    scriptInjected = true;
    return true;
  }

  try {
    const script = document.createElement('script');
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.dataset.billbuddyAdsense = 'true';
    script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(
      ADSENSE_CLIENT_ID
    )}`;
    document.head.appendChild(script);
    scriptInjected = true;
    return true;
  } catch {
    return false;
  }
}
