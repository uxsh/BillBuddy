import { useEffect, useRef } from 'react';
import { ADSENSE_CLIENT_ID, ensureAdSenseScriptLoaded, isAdSenseConfigured } from '../utils/adsense';

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

interface AdSenseSlotProps {
  slotId: string;
  format?: 'auto' | 'rectangle' | 'horizontal';
  className?: string;
}

export function AdSenseSlot({ slotId, format = 'auto', className = '' }: AdSenseSlotProps) {
  const pushedRef = useRef(false);

  useEffect(() => {
    if (!isAdSenseConfigured() || !slotId || pushedRef.current) return;
    ensureAdSenseScriptLoaded();
    try {
      window.adsbygoogle = window.adsbygoogle || [];
      window.adsbygoogle.push({});
      pushedRef.current = true;
    } catch {
      // Ignore quietly if blocked by browser extensions
    }
  }, [slotId]);

  if (!isAdSenseConfigured() || !slotId) {
    return null;
  }

  return (
    <div className={`overflow-hidden ${className}`}>
      <ins
        className="adsbygoogle block"
        style={{ display: 'block' }}
        data-ad-client={ADSENSE_CLIENT_ID}
        data-ad-slot={slotId}
        data-ad-format={format}
        data-full-width-responsive="true"
      />
    </div>
  );
}
