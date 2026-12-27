import { DEVELOPER_INFO, PalmReadingResult } from '../types';

export interface CompressedImage {
  dataUrl: string;
  base64: string;
  mimeType: 'image/jpeg';
  width: number;
  height: number;
  brightnessWarning: string | null;
}

export async function compressPalmImage(source: File | string): Promise<CompressedImage> {
  const img = new Image();
  img.crossOrigin = 'anonymous';

  const loaded = new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('تعذر قراءة ملف الصورة.'));
  });

  if (typeof source === 'string') {
    img.src = source;
  } else {
    const reader = new FileReader();
    const readDone = new Promise<string>((resolve, reject) => {
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('فشل تحميل الصورة من الجهاز.'));
    });
    reader.readAsDataURL(source);
    img.src = await readDone;
  }

  await loaded;

  const maxDim = 1280;
  let { width, height } = img;
  if (width > maxDim || height > maxDim) {
    const ratio = Math.min(maxDim / width, maxDim / height);
    width = Math.round(width * ratio);
    height = Math.round(height * ratio);
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('المتصفح لا يدعم معالجة الصور.');

  ctx.drawImage(img, 0, 0, width, height);

  // Measure average brightness in the center region to warn about dark photos
  let brightnessWarning: string | null = null;
  try {
    const sx = Math.round(width * 0.25);
    const sy = Math.round(height * 0.25);
    const sw = Math.max(10, Math.round(width * 0.5));
    const sh = Math.max(10, Math.round(height * 0.5));
    const sample = ctx.getImageData(sx, sy, sw, sh).data;
    let sum = 0;
    const step = 16;
    let count = 0;
    for (let i = 0; i < sample.length; i += 4 * step) {
      sum += 0.299 * sample[i] + 0.587 * sample[i + 1] + 0.114 * sample[i + 2];
      count++;
    }
    const avg = count > 0 ? sum / count : 120;
    if (avg < 58) {
      brightnessWarning = 'الإضاءة منخفضة قليلاً؛ للحصول على أدق قراءة يُفضّل تصوير الكف في ضوء أوضح.';
    } else if (avg > 235) {
      brightnessWarning = 'الإضاءة ساطعة جداً وقد تخفي تفاصيل الخطوط الرفيعة.';
    }
  } catch {
    brightnessWarning = null;
  }

  const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
  const base64 = dataUrl.split(',')[1] || '';

  return { dataUrl, base64, mimeType: 'image/jpeg', width, height, brightnessWarning };
}

function wrapArabicLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export async function exportReadingCardPng(reading: PalmReadingResult): Promise<void> {
  const w = 1080;
  const h = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.direction = 'rtl';
  ctx.textAlign = 'right';

  // Background
  ctx.fillStyle = '#0D0C0A';
  ctx.fillRect(0, 0, w, h);

  // Subtle inner gold border
  ctx.strokeStyle = '#3A3122';
  ctx.lineWidth = 2;
  ctx.strokeRect(48, 48, w - 96, h - 96);

  ctx.strokeStyle = '#D4A853';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(64, 64, w - 128, h - 128);

  // Header
  ctx.fillStyle = '#D4A853';
  ctx.font = 'bold 54px Amiri, Tajawal, serif';
  ctx.fillText('بصيرة الكف', w - 110, 160);

  ctx.fillStyle = '#A39A8A';
  ctx.font = '26px Tajawal, sans-serif';
  const handText = reading.handSide === 'right' ? 'اليد اليمنى' : 'اليد اليسرى';
  ctx.fillText(`${reading.label} · ${handText} · ${reading.elementType}`, w - 110, 212);

  // Hairline divider
  ctx.strokeStyle = '#2A251D';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(110, 250);
  ctx.lineTo(w - 110, 250);
  ctx.stroke();

  // Headline
  ctx.fillStyle = '#F3EFE6';
  ctx.font = 'bold 42px Amiri, Tajawal, serif';
  const headlineLines = wrapArabicLines(ctx, reading.personalityHeadline, w - 220).slice(0, 2);
  let y = 325;
  for (const line of headlineLines) {
    ctx.fillText(line, w - 110, y);
    y += 58;
  }

  // Overall Summary
  ctx.fillStyle = '#D7D0C2';
  ctx.font = '28px Tajawal, sans-serif';
  const summaryLines = wrapArabicLines(ctx, reading.overallSummary, w - 220).slice(0, 6);
  y += 26;
  for (const line of summaryLines) {
    ctx.fillText(line, w - 110, y);
    y += 46;
  }

  // Main lines highlights
  y += 42;
  ctx.fillStyle = '#D4A853';
  ctx.font = 'bold 30px Tajawal, sans-serif';
  ctx.fillText('الخطوط الرئيسية', w - 110, y);
  y += 48;

  for (const lineItem of reading.lines.slice(0, 4)) {
    ctx.fillStyle = '#F3EFE6';
    ctx.font = 'bold 26px Tajawal, sans-serif';
    ctx.fillText(`${lineItem.nameAr} — ${lineItem.clarity}`, w - 110, y);
    y += 38;
    ctx.fillStyle = '#A39A8A';
    ctx.font = '23px Tajawal, sans-serif';
    const subLines = wrapArabicLines(ctx, lineItem.summary, w - 240).slice(0, 2);
    for (const s of subLines) {
      ctx.fillText(s, w - 110, y);
      y += 34;
    }
    y += 18;
  }

  // Footer
  ctx.strokeStyle = '#2A251D';
  ctx.beginPath();
  ctx.moveTo(110, h - 160);
  ctx.lineTo(w - 110, h - 160);
  ctx.stroke();

  ctx.fillStyle = '#D4A853';
  ctx.font = 'bold 26px Tajawal, sans-serif';
  ctx.fillText(`تطوير ${DEVELOPER_INFO.name}`, w - 110, h - 108);

  ctx.textAlign = 'left';
  ctx.fillStyle = '#A39A8A';
  ctx.font = '24px "IBM Plex Mono", monospace';
  ctx.fillText(DEVELOPER_INFO.phoneDisplay, 110, h - 108);

  const link = document.createElement('a');
  link.download = `baseera-palm-${reading.id}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
