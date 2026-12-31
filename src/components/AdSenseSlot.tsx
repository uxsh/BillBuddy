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
  const insRef = useRef<HTMLModElement>(null);
  const pushedRef = useRef(false);

  useEffect(() => {
    if (!isAdSenseConfigured() || !slotId || pushedRef.current) return;
    const el = insRef.current;
    if (!el || el.getAttribute('data-adsbygoogle-status')) return;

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
    <aside aria-label="Advertisement" className={`my-4 ${className}`}>
      <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#6C5A4B] text-center mb-1.5 select-none">
        Advertisement
      </p>
      <div className="overflow-hidden rounded-2xl border border-[#2B2118]/15 bg-[#FFFCF4]/60 min-h-[90px]">
        <ins
          ref={insRef}
          className="adsbygoogle block"
          style={{ display: 'block' }}
          data-ad-client={ADSENSE_CLIENT_ID}
          data-ad-slot={slotId}
          data-ad-format={format}
          data-full-width-responsive="true"
        />
      </div>
    </aside>
  );
}
