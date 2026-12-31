export const DEFAULT_ADSENSE_CLIENT_ID = 'ca-pub-9104097874222701';

export const ADSENSE_CLIENT_ID =
  (import.meta.env.VITE_ADSENSE_CLIENT_ID as string | undefined)?.trim() ||
  DEFAULT_ADSENSE_CLIENT_ID;

export const ADSENSE_BANNER_SLOT_ID =
  (import.meta.env.VITE_ADSENSE_BANNER_SLOT_ID as string | undefined)?.trim() || '';

let scriptInjected = false;

export function isAdSenseConfigured(): boolean {
  return Boolean(ADSENSE_CLIENT_ID && ADSENSE_CLIENT_ID.startsWith('ca-pub-'));
}

/**
 * Ensures the Google AdSense script is present once on the client.
 * Recognizes the static tag in index.html so it never double-loads adsbygoogle.js.
 */
export function ensureAdSenseScriptLoaded(): boolean {
  if (!isAdSenseConfigured() || typeof document === 'undefined') {
    return false;
  }

  if (
    scriptInjected ||
    document.querySelector('script[src*="pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"]') ||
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
