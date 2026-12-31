import { BillData, CardTheme, FriendBreakdown, PaymentRecord } from '../types';
import { formatMoney } from './splitMath';

export type CardFormat = 'square' | 'portrait';

const THEME_PALETTES: Record<
  CardTheme,
  {
    bg: string;
    dots: string;
    cardBg: string;
    banner: string;
    bannerText: string;
    ink: string;
    muted: string;
    statusOpen: string;
    statusSettled: string;
    stars: [string, string, string, string];
  }
> = {
  cream: {
    bg: '#FFF8E7',
    dots: 'rgba(43, 33, 24, 0.055)',
    cardBg: '#FFFCF4',
    banner: '#FFD966',
    bannerText: '#2B2118',
    ink: '#2B2118',
    muted: '#5A4A3B',
    statusOpen: '#FFE79A',
    statusSettled: '#A6E3B8',
    stars: ['#FFD966', '#FF9E8A', '#A6E3B8', '#8AD8F5'],
  },
  sakura: {
    bg: '#FFF0F4',
    dots: 'rgba(130, 56, 78, 0.075)',
    cardBg: '#FFFDFE',
    banner: '#FFB7C5',
    bannerText: '#2B2118',
    ink: '#2B2118',
    muted: '#6C4A54',
    statusOpen: '#FFE1E8',
    statusSettled: '#B9EBD0',
    stars: ['#FFB7C5', '#FFD966', '#B9EBD0', '#D7C4F8'],
  },
  matcha: {
    bg: '#EAF7EC',
    dots: 'rgba(34, 84, 52, 0.07)',
    cardBg: '#FCFFF9',
    banner: '#A6E3B8',
    bannerText: '#1D3525',
    ink: '#223326',
    muted: '#4A6650',
    statusOpen: '#FFF1B8',
    statusSettled: '#B9EBD0',
    stars: ['#A6E3B8', '#FFD966', '#F5C6A5', '#8AD8F5'],
  },
  retro_diner: {
    bg: '#FFE8EC',
    dots: 'rgba(155, 34, 62, 0.075)',
    cardBg: '#FFFCF7',
    banner: '#FF8FA3',
    bannerText: '#2B181E',
    ink: '#2B1E22',
    muted: '#6E4952',
    statusOpen: '#FFE79A',
    statusSettled: '#A9EAD2',
    stars: ['#FF8FA3', '#8AD8F5', '#FFD966', '#A9EAD2'],
  },
  sunset_soda: {
    bg: '#FFEFE0',
    dots: 'rgba(166, 76, 20, 0.075)',
    cardBg: '#FFFDF8',
    banner: '#FFA96B',
    bannerText: '#2B1E14',
    ink: '#2B2018',
    muted: '#6E503B',
    statusOpen: '#FFE2B8',
    statusSettled: '#A6E3B8',
    stars: ['#FFA96B', '#FFD966', '#8AD8F5', '#FF9E8A'],
  },
  lavender: {
    bg: '#F2ECFF',
    dots: 'rgba(78, 56, 130, 0.075)',
    cardBg: '#FDFCFF',
    banner: '#C8B6FF',
    bannerText: '#241B3B',
    ink: '#251E38',
    muted: '#594E78',
    statusOpen: '#FFF0B5',
    statusSettled: '#B7EDD2',
    stars: ['#C8B6FF', '#FFD966', '#FFB7C5', '#8AD8F5'],
  },
  midnight: {
    bg: '#23284A',
    dots: 'rgba(255, 217, 102, 0.1)',
    cardBg: '#FFFCF4',
    banner: '#383F73',
    bannerText: '#FFF8E7',
    ink: '#2B2118',
    muted: '#5A4A3B',
    statusOpen: '#FFE79A',
    statusSettled: '#A6E3B8',
    stars: ['#FFD966', '#8AD8F5', '#FF9E8A', '#A6E3B8'],
  },
};

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawStar(ctx: CanvasRenderingContext2D, cx: number, cy: number, outerR: number, fill: string, ink: string) {
  const innerR = outerR * 0.48;
  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (Math.PI / 4) * i - Math.PI / 2;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = ink;
  ctx.stroke();
  ctx.restore();
}

function drawCuteAvatar(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number, color: string, initial: string) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#2B2118';
  ctx.stroke();

  ctx.fillStyle = '#2B2118';
  ctx.font = `700 ${Math.round(radius * 0.92)}px "Fredoka", "Nunito", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(initial.toUpperCase(), cx, cy + 2);
  ctx.restore();
}

function drawFullCardWatermark(ctx: CanvasRenderingContext2D, width: number, height: number) {
  ctx.save();
  ctx.translate(width / 2, height / 2);
  ctx.rotate(-Math.PI / 6);

  ctx.font = '700 44px "Fredoka", "Nunito", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const stepY = 175;
  const stepX = 560;
  for (let y = -height; y <= height; y += stepY) {
    for (let x = -width; x <= width; x += stepX) {
      const offsetX = (Math.round(y / stepY) % 2) * (stepX / 2);
      ctx.fillStyle = 'rgba(43, 33, 24, 0.14)';
      ctx.fillText('BILL BUDDY · WATCH AD OR GET PASS', x + offsetX, y);
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(255, 248, 231, 0.45)';
      ctx.strokeText('BILL BUDDY · WATCH AD OR GET PASS', x + offsetX, y);
    }
  }
  ctx.restore();
}

export function renderSummaryCardDataUrl(
  bill: BillData,
  breakdowns: FriendBreakdown[],
  payments: Record<string, PaymentRecord>,
  format: CardFormat,
  theme: CardTheme = 'cream',
  options?: { watermark?: boolean }
): string {
  const pal = THEME_PALETTES[theme] || THEME_PALETTES.cream;
  const width = 1080;
  const height = format === 'portrait' ? 1350 : 1080;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Paper backdrop with subtle dots
  ctx.fillStyle = pal.bg;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = pal.dots;
  for (let y = 24; y < height; y += 36) {
    for (let x = 24; x < width; x += 36) {
      ctx.beginPath();
      ctx.arc(x, y, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Decorative doodle stars around outer margin
  drawStar(ctx, 88, 92, 22, pal.stars[0], pal.ink);
  drawStar(ctx, width - 92, 110, 18, pal.stars[1], pal.ink);
  drawStar(ctx, 76, height - 96, 17, pal.stars[2], pal.ink);
  drawStar(ctx, width - 86, height - 88, 22, pal.stars[3], pal.ink);

  // Main chunky ink card
  const padX = 76;
  const padY = format === 'portrait' ? 86 : 70;
  const cardW = width - padX * 2;
  const cardH = height - padY * 2;

  ctx.fillStyle = pal.ink;
  roundRect(ctx, padX + 10, padY + 12, cardW, cardH, 42);
  ctx.fill();

  ctx.fillStyle = pal.cardBg;
  roundRect(ctx, padX, padY, cardW, cardH, 42);
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = pal.ink;
  ctx.stroke();

  // Top playful pastel banner strip inside card
  const bannerH = 170;
  ctx.save();
  roundRect(ctx, padX + 3, padY + 3, cardW - 6, bannerH, 39);
  ctx.clip();
  ctx.fillStyle = pal.banner;
  ctx.fillRect(padX, padY, cardW, bannerH);
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(padX, padY + bannerH);
  ctx.lineTo(padX + cardW, padY + bannerH);
  ctx.lineWidth = 5;
  ctx.strokeStyle = pal.ink;
  ctx.stroke();

  ctx.fillStyle = pal.bannerText;
  ctx.textAlign = 'left';
  ctx.font = '700 28px "Fredoka", "Nunito", sans-serif';
  ctx.fillText('BILL BUDDY', padX + 46, padY + 58);

  const displayTitle = (bill.title || 'Our Bill').slice(0, 28);
  ctx.font = '700 54px "Fredoka", "Nunito", sans-serif';
  ctx.fillText(displayTitle, padX + 46, padY + 122);

  ctx.textAlign = 'right';
  ctx.font = '700 24px "Nunito", sans-serif';
  ctx.fillText(bill.billDate || '', padX + cardW - 46, padY + 56);
  ctx.font = '700 46px "Fredoka", "Nunito", sans-serif';
  ctx.fillText(formatMoney(bill.grandTotalCents, bill.currency), padX + cardW - 46, padY + 118);

  // Who paid line
  const payer = bill.friends.find((f) => f.id === bill.payerFriendId);
  let cursorY = padY + bannerH + 54;
  ctx.textAlign = 'left';
  ctx.font = '700 28px "Nunito", sans-serif';
  ctx.fillStyle = pal.muted;
  const payerText = payer ? `Paid by ${payer.name}` : 'Split with friends';
  const handleSuffix = bill.payerHandle ? `  ·  ${bill.payerHandle}` : '';
  ctx.fillText(`${payerText}${handleSuffix}`.slice(0, 56), padX + 46, cursorY);

  // Remaining balance summary
  const owedFriends = breakdowns.filter((b) => !b.isPayer && b.totalOwedCents > 0);
  const settledTotal = owedFriends
    .filter((b) => payments[b.friend.id]?.status === 'settled')
    .reduce((sum, b) => sum + b.totalOwedCents, 0);
  const totalToCollect = owedFriends.reduce((sum, b) => sum + b.totalOwedCents, 0);
  const remainingCents = Math.max(0, totalToCollect - settledTotal);

  cursorY += 42;
  ctx.fillStyle = remainingCents === 0 && owedFriends.length > 0 ? pal.statusSettled : pal.statusOpen;
  roundRect(ctx, padX + 46, cursorY - 26, cardW - 92, 60, 20);
  ctx.fill();
  ctx.lineWidth = 3.5;
  ctx.strokeStyle = pal.ink;
  ctx.stroke();

  ctx.fillStyle = pal.ink;
  ctx.font = '700 26px "Fredoka", "Nunito", sans-serif';
  ctx.textAlign = 'left';
  const statusMsg =
    remainingCents === 0 && owedFriends.length > 0
      ? 'Everyone is all settled up!'
      : `Still left to collect: ${formatMoney(remainingCents, bill.currency)}`;
  ctx.fillText(statusMsg, padX + 70, cursorY + 13);

  cursorY += 76;
  const maxVisible = format === 'portrait' ? 8 : 5;
  const rowH = format === 'portrait' ? 92 : 84;
  const visible = breakdowns.slice(0, maxVisible);

  visible.forEach((b) => {
    const rec = payments[b.friend.id];
    const st = rec?.status || 'unpaid';

    ctx.beginPath();
    ctx.moveTo(padX + 46, cursorY + rowH - 12);
    ctx.lineTo(padX + cardW - 46, cursorY + rowH - 12);
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = 'rgba(43, 33, 24, 0.14)';
    ctx.stroke();

    drawCuteAvatar(ctx, padX + 80, cursorY + 32, 30, b.friend.color || '#FFD966', b.friend.name.charAt(0) || '?');

    ctx.textAlign = 'left';
    ctx.fillStyle = pal.ink;
    ctx.font = '700 32px "Fredoka", "Nunito", sans-serif';
    ctx.fillText(b.friend.name.slice(0, 18), padX + 128, cursorY + 32);

    ctx.font = '700 21px "Nunito", sans-serif';
    ctx.fillStyle = b.isPayer
      ? '#2E7D55'
      : st === 'settled'
      ? '#2E7D55'
      : st === 'claimed'
      ? '#9A6300'
      : '#6C5A4B';
    const subLabel = b.isPayer
      ? 'Paid the bill'
      : st === 'settled'
      ? 'Paid & confirmed'
      : st === 'claimed'
      ? 'Marked paid — checking'
      : 'Yet to pay';
    ctx.fillText(subLabel, padX + 128, cursorY + 60);

    ctx.textAlign = 'right';
    ctx.fillStyle = pal.ink;
    ctx.font = '700 34px "Fredoka", "Nunito", sans-serif';
    ctx.fillText(formatMoney(b.totalOwedCents, bill.currency), padX + cardW - 46, cursorY + 42);

    cursorY += rowH;
  });

  if (breakdowns.length > maxVisible) {
    ctx.textAlign = 'center';
    ctx.fillStyle = pal.muted;
    ctx.font = '700 24px "Nunito", sans-serif';
    ctx.fillText(`+ ${breakdowns.length - maxVisible} more friends on the link`, width / 2, cursorY + 30);
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = pal.muted;
  ctx.font = '700 22px "Nunito", sans-serif';
  const footerLine = bill.isGuest
    ? 'Made with Bill Buddy · Guest card lasts 24 hrs'
    : 'Made with Bill Buddy · Saved card';
  ctx.fillText(footerLine, width / 2, padY + cardH - 36);

  if (options?.watermark) {
    drawFullCardWatermark(ctx, width, height);
  }

  return canvas.toDataURL('image/png');
}
