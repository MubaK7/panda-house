import QRCode from 'qrcode';

export interface BrandedQrCardOptions {
  url: string;
  tableLabel: string;
  restaurantName?: string;
  subtitle?: string;
  ctaText?: string;
  taglineFooter?: string;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/**
 * Render a branded Panda House tabletop QR poster card as a high-res PNG Data URL (900x1480).
 */
export async function generateBrandedQrCardPng({
  url,
  tableLabel,
  restaurantName = 'Panda House',
  subtitle = 'ፓንዳ ሃውስ • Home of Juicy Burgers',
  ctaText = 'SCAN ME TO ORDER',
  taglineFooter = 'FRESH • JUICY • QUALITY',
}: BrandedQrCardOptions): Promise<string> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const width = 900;
  const height = 1480;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return QRCode.toDataURL(url, { width: 512, margin: 2, errorCorrectionLevel: 'H' });
  }

  // Transparent outer corners with rounded dark card body
  ctx.clearRect(0, 0, width, height);
  drawRoundedRect(ctx, 0, 0, width, height, 68);
  ctx.save();
  ctx.clip();

  // Rich charcoal-espresso gradient background
  const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
  bgGrad.addColorStop(0, '#1D2922');
  bgGrad.addColorStop(0.55, '#17211B');
  bgGrad.addColorStop(1, '#121914');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Subtle top warm radial glow
  const glow = ctx.createRadialGradient(width / 2, 160, 20, width / 2, 160, 460);
  glow.addColorStop(0, 'rgba(229, 160, 36, 0.14)');
  glow.addColorStop(1, 'rgba(229, 160, 36, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, 640);

  // Load Panda-with-burger logo SVG
  const logoImg = await loadImage('/favicon.svg');

  // Top circular emblem badge
  const badgeCx = width / 2;
  const badgeCy = 152;
  const badgeR = 82;

  ctx.beginPath();
  ctx.arc(badgeCx, badgeCy, badgeR + 6, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(badgeCx, badgeCy, badgeR, 0, Math.PI * 2);
  ctx.fillStyle = '#171717';
  ctx.fill();

  if (logoImg) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(badgeCx, badgeCy, badgeR - 6, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(logoImg, badgeCx - 70, badgeCy - 70, 140, 140);
    ctx.restore();
  }

  // Subtle gold accent dot on badge rim
  ctx.beginPath();
  ctx.arc(badgeCx + 58, badgeCy - 56, 11, 0, Math.PI * 2);
  ctx.fillStyle = '#E5A024';
  ctx.fill();

  // Brand Title
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 66px "Space Grotesk", "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(restaurantName, width / 2, 296);

  // Subtitle / Amharic line
  ctx.fillStyle = '#E5A024';
  ctx.font = '700 32px "Noto Sans Ethiopic", "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(subtitle, width / 2, 356);

  // Generate high error-correction QR canvas
  const qrCanvas = document.createElement('canvas');
  await QRCode.toCanvas(qrCanvas, url, {
    width: 492,
    margin: 2,
    errorCorrectionLevel: 'H',
    color: {
      dark: '#17211B',
      light: '#FFFFFF',
    },
  });

  // White rounded QR frame with gold border
  const boxSize = 576;
  const boxX = (width - boxSize) / 2;
  const boxY = 436;

  drawRoundedRect(ctx, boxX - 6, boxY - 6, boxSize + 12, boxSize + 12, 46);
  ctx.fillStyle = '#E5A024';
  ctx.fill();

  drawRoundedRect(ctx, boxX, boxY, boxSize, boxSize, 40);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  const qrDrawX = (width - qrCanvas.width) / 2;
  const qrDrawY = boxY + (boxSize - qrCanvas.height) / 2;
  ctx.drawImage(qrCanvas, qrDrawX, qrDrawY);

  // Small centered Panda badge inside QR (safe under errorCorrectionLevel: 'H')
  const centerR = 46;
  const qrCx = width / 2;
  const qrCy = boxY + boxSize / 2;

  ctx.beginPath();
  ctx.arc(qrCx, qrCy, centerR + 8, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();

  ctx.beginPath();
  ctx.arc(qrCx, qrCy, centerR, 0, Math.PI * 2);
  ctx.fillStyle = '#171717';
  ctx.fill();

  if (logoImg) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(qrCx, qrCy, centerR - 4, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(logoImg, qrCx - 38, qrCy - 38, 76, 76);
    ctx.restore();
  }

  // Pill CTA banner ("SCAN ME TO ORDER")
  const pillW = 680;
  const pillH = 104;
  const pillX = (width - pillW) / 2;
  const pillY = 1084;

  drawRoundedRect(ctx, pillX, pillY, pillW, pillH, pillH / 2);
  const pillGrad = ctx.createLinearGradient(pillX, pillY, pillX + pillW, pillY);
  pillGrad.addColorStop(0, '#E8A225');
  pillGrad.addColorStop(1, '#DFA028');
  ctx.fillStyle = pillGrad;
  ctx.fill();

  ctx.fillStyle = '#17211B';
  ctx.font = '800 38px "Space Grotesk", "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(ctaText.toUpperCase(), width / 2, pillY + pillH / 2 + 2);

  // Footer tagline ("FRESH • JUICY • QUALITY")
  ctx.fillStyle = '#FAF7F2';
  ctx.font = 'italic 700 32px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(taglineFooter, width / 2, 1266);

  // Bottom table badge
  ctx.fillStyle = '#E5A024';
  ctx.font = '800 44px "Space Grotesk", "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(`${tableLabel} • Dine-In`, width / 2, 1348);

  // Subtle URL hint at very bottom
  ctx.fillStyle = 'rgba(250, 247, 242, 0.52)';
  ctx.font = '600 20px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('No app needed — scan with your phone camera', width / 2, 1412);

  ctx.restore();
  return canvas.toDataURL('image/png');
}
