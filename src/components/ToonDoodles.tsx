import { StickerKind } from '../types';

export function DoodleStar({ className = 'w-6 h-6', fill = '#FFD966' }: { className?: string; fill?: string }) {
  return (
    <svg viewBox="0 0 36 36" className={className} aria-hidden="true">
      <path
        d="M18 3 L22 13 L33 15 L24 22 L26 33 L18 27 L10 33 L12 22 L3 15 L14 13 Z"
        fill={fill}
        stroke="#2B2118"
        strokeWidth="2.8"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function DoodleSparkle({ className = 'w-5 h-5', fill = '#8AD8F5' }: { className?: string; fill?: string }) {
  return (
    <svg viewBox="0 0 28 28" className={className} aria-hidden="true">
      <path
        d="M14 2 C15 10 18 13 26 14 C18 15 15 18 14 26 C13 18 10 15 2 14 C10 13 13 10 14 2 Z"
        fill={fill}
        stroke="#2B2118"
        strokeWidth="2.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function DoodleFork({ className = 'w-6 h-6' }: { className?: string }) {
  return (
    <svg viewBox="0 0 36 36" className={className} aria-hidden="true" fill="none">
      <path
        d="M12 5 V15 C12 18.5 14.7 21 18 21 C21.3 21 24 18.5 24 15 V5 M18 5 V31"
        stroke="#2B2118"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function FriendStickerAvatar({
  sticker,
  color,
  size = 44,
}: {
  sticker: StickerKind;
  color: string;
  size?: number;
}) {
  return (
    <div
      style={{ width: size, height: size, backgroundColor: color }}
      className="toon-wiggle shrink-0 rounded-full border-[2.5px] border-[#2B2118] flex items-center justify-center shadow-[0_2px_0_#2B2118]"
      aria-hidden="true"
    >
      <svg viewBox="0 0 36 36" className="w-[74%] h-[74%]">
        {sticker === 'onigiri' && (
          <>
            <path
              d="M18 6 C23 6 30 22 29 27 C28 30 8 30 7 27 C6 22 13 6 18 6 Z"
              fill="#FFFFFF"
              stroke="#2B2118"
              strokeWidth="2.4"
              strokeLinejoin="round"
            />
            <rect x="13" y="21" width="10" height="8" rx="1.5" fill="#2B2118" />
            <circle cx="14" cy="16" r="1.7" fill="#2B2118" />
            <circle cx="22" cy="16" r="1.7" fill="#2B2118" />
            <path d="M16 18.5 Q18 20.2 20 18.5" stroke="#2B2118" strokeWidth="1.8" fill="none" strokeLinecap="round" />
          </>
        )}
        {sticker === 'cat' && (
          <>
            <path
              d="M8 25 L9 11 L15 15 Q18 14 21 15 L27 11 L28 25 C28 29 8 29 8 25 Z"
              fill="#FFFCF4"
              stroke="#2B2118"
              strokeWidth="2.3"
              strokeLinejoin="round"
            />
            <circle cx="14.5" cy="20" r="1.7" fill="#2B2118" />
            <circle cx="21.5" cy="20" r="1.7" fill="#2B2118" />
            <ellipse cx="11.5" cy="22.5" rx="2.2" ry="1.3" fill="#FF9E8A" />
            <ellipse cx="24.5" cy="22.5" rx="2.2" ry="1.3" fill="#FF9E8A" />
            <path d="M16 23 Q18 24.5 20 23" stroke="#2B2118" strokeWidth="1.6" fill="none" strokeLinecap="round" />
          </>
        )}
        {sticker === 'star' && (
          <>
            <path
              d="M18 5 L21.8 13 L30.5 14.3 L24.2 20.4 L25.7 29 L18 24.9 L10.3 29 L11.8 20.4 L5.5 14.3 L14.2 13 Z"
              fill="#FFFCF4"
              stroke="#2B2118"
              strokeWidth="2.3"
              strokeLinejoin="round"
            />
            <circle cx="15" cy="18" r="1.5" fill="#2B2118" />
            <circle cx="21" cy="18" r="1.5" fill="#2B2118" />
            <path d="M16 21 Q18 22.8 20 21" stroke="#2B2118" strokeWidth="1.7" fill="none" strokeLinecap="round" />
          </>
        )}
        {sticker === 'cup' && (
          <>
            <path d="M25 14 H28 C31 14 31 22 27 22 H24" fill="none" stroke="#2B2118" strokeWidth="2.3" strokeLinecap="round" />
            <path
              d="M8 12 H26 V22 C26 27 22 29 17 29 C12 29 8 27 8 22 Z"
              fill="#FFFCF4"
              stroke="#2B2118"
              strokeWidth="2.3"
              strokeLinejoin="round"
            />
            <circle cx="14" cy="19.5" r="1.6" fill="#2B2118" />
            <circle cx="20" cy="19.5" r="1.6" fill="#2B2118" />
            <path d="M15.5 22.5 Q17 24 18.5 22.5" stroke="#2B2118" strokeWidth="1.7" fill="none" strokeLinecap="round" />
            <path d="M13 8 Q14.5 6 13 4 M20 8 Q21.5 6 20 4" stroke="#2B2118" strokeWidth="2" fill="none" strokeLinecap="round" />
          </>
        )}
        {sticker === 'bear' && (
          <>
            <circle cx="11" cy="12" r="4.2" fill="#FFFCF4" stroke="#2B2118" strokeWidth="2.2" />
            <circle cx="25" cy="12" r="4.2" fill="#FFFCF4" stroke="#2B2118" strokeWidth="2.2" />
            <circle cx="18" cy="20" r="9.5" fill="#FFFCF4" stroke="#2B2118" strokeWidth="2.3" />
            <circle cx="14.5" cy="19" r="1.6" fill="#2B2118" />
            <circle cx="21.5" cy="19" r="1.6" fill="#2B2118" />
            <ellipse cx="18" cy="22.5" rx="3.2" ry="2.2" fill="#F5C6A5" />
            <circle cx="18" cy="21.8" r="1.3" fill="#2B2118" />
          </>
        )}
        {sticker === 'bunny' && (
          <>
            <ellipse cx="14" cy="11" rx="3" ry="6.5" fill="#FFFCF4" stroke="#2B2118" strokeWidth="2.2" />
            <ellipse cx="22" cy="11" rx="3" ry="6.5" fill="#FFFCF4" stroke="#2B2118" strokeWidth="2.2" />
            <circle cx="18" cy="22" r="8.8" fill="#FFFCF4" stroke="#2B2118" strokeWidth="2.3" />
            <circle cx="15" cy="21" r="1.6" fill="#2B2118" />
            <circle cx="21" cy="21" r="1.6" fill="#2B2118" />
            <ellipse cx="12.2" cy="23.5" rx="2" ry="1.2" fill="#FF9E8A" />
            <ellipse cx="23.8" cy="23.5" rx="2" ry="1.2" fill="#FF9E8A" />
            <path d="M16.5 24 Q18 25.5 19.5 24" stroke="#2B2118" strokeWidth="1.6" fill="none" strokeLinecap="round" />
          </>
        )}
      </svg>
    </div>
  );
}

export function CartoonStickerFrame({
  src,
  alt,
  className = '',
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  return (
    <div className={`relative overflow-hidden rounded-[26px] border-[3px] border-[#2B2118] bg-[#FFF8E7] shadow-[0_5px_0_#2B2118] ${className}`}>
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        className="w-full h-full object-cover"
      />
    </div>
  );
}
