import { getAppLang as getLang } from '../i18n';
import type { FloorId, PolaroidPhoto } from '../types';

export const MAX_POLAROID_PHOTOS = 24;
/** Strict cap per compressed JPEG DataURL string (~35KB) for MQTT & localStorage safety */
export const MAX_POLAROID_BYTES = 35 * 1024;

export function formatPolaroidDate(ts: number = Date.now()): string {
  const d = new Date(ts);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}.${m}.${day}`;
}

export function detectPolaroidSceneName(
  floor: FloorId,
  windowScene?: 'yard' | 'lake' | null
): string {
  const isId = getLang() === 'id';
  if (windowScene === 'yard') {
    return isId ? 'Jendela Taman' : '庭院窗景';
  }
  if (windowScene === 'lake') {
    return isId ? 'Jendela Danau' : '湖畔窗景';
  }
  switch (floor) {
    case 0:
      return isId ? 'B1 Gudang Anggur & Bengkel' : 'B1 · 复古红砖酒窖';
    case 1:
      return isId ? '1F Ruang Tamu' : '1F · 暖木客厅';
    case 2:
      return isId ? '2F Kamar & Ruang Baca' : '2F · 森系主卧书房';
    case 3:
      return isId ? '3F Loteng Seni Bintang' : '3F · 星空艺术阁楼';
    case 4:
      return isId ? '4F Gym & Kolam Balkon' : '4F · 健身房与阳台泳池';
    case 'yard':
      return isId ? 'Halaman Villa' : '户外庭院';
    case 'lake':
      return isId ? 'Dermaga Danau' : '湖畔栈桥';
    case 'road':
      return isId ? 'Jalan Pantai' : '椰林海滨大道';
    case 'gameroom':
      return isId ? 'Ruang Game Arkade' : '🎮 像素游戏室';
    default:
      return isId ? 'Villa Hangat' : '暖木别墅';
  }
}

function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx < 0) return dataUrl.length;
  const b64Len = dataUrl.length - commaIdx - 1;
  return Math.ceil((b64Len * 3) / 4);
}

/**
 * Scales down & compresses a game canvas capture into a lightweight JPEG DataURL
 * strictly <= 35KB (35840 bytes) so it fits safely in MQTT QoS 1 packets and localStorage.
 */
export function compressCanvasToPolaroidJpeg(sourceCanvas: HTMLCanvasElement): string {
  const sw = Math.max(1, sourceCanvas.width);
  const sh = Math.max(1, sourceCanvas.height);

  // Target 4:3 center-cropped polaroid frame ratio
  const targetRatio = 4 / 3;
  let sx = 0;
  let sy = 0;
  let cw = sw;
  let ch = sh;
  const srcRatio = sw / sh;
  if (srcRatio > targetRatio) {
    cw = Math.round(sh * targetRatio);
    sx = Math.round((sw - cw) * 0.5);
  } else {
    ch = Math.round(sw / targetRatio);
    sy = Math.round((sh - ch) * 0.5);
  }

  const off = document.createElement('canvas');
  const ctx = off.getContext('2d')!;

  const widthSteps = [440, 384, 320, 272];
  const qualitySteps = [0.78, 0.66, 0.55, 0.44, 0.36];

  let bestUrl = '';
  for (const tw of widthSteps) {
    const th = Math.round(tw / targetRatio);
    off.width = tw;
    off.height = th;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#241812';
    ctx.fillRect(0, 0, tw, th);
    ctx.drawImage(sourceCanvas, sx, sy, cw, ch, 0, 0, tw, th);

    for (const q of qualitySteps) {
      const url = off.toDataURL('image/jpeg', q);
      bestUrl = url;
      if (estimateDataUrlBytes(url) <= MAX_POLAROID_BYTES) {
        return url;
      }
    }
  }
  return bestUrl;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = (e) => reject(e);
    img.src = src;
  });
}

/**
 * Composites a full high-resolution Polaroid PNG card (cream border + date + location + note)
 * on an offscreen canvas and triggers a browser file download.
 */
export async function downloadPolaroidPng(photo: PolaroidPhoto): Promise<void> {
  const img = await loadImage(photo.imageDataUrl);
  const W = 900;
  const H = 1090;
  const padX = 56;
  const padTop = 58;
  const photoW = W - padX * 2;
  const photoH = Math.round(photoW * 0.78);

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d')!;

  // Soft outer cream paper background
  ctx.fillStyle = '#faf3e4';
  ctx.fillRect(0, 0, W, H);

  // Subtle paper vignette / border
  ctx.strokeStyle = 'rgba(130, 96, 62, 0.22)';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, W - 4, H - 4);

  // Subtle warm top highlight strip
  ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.fillRect(0, 0, W, 14);

  // Dark recess around photo window
  ctx.fillStyle = '#332419';
  ctx.fillRect(padX - 4, padTop - 4, photoW + 8, photoH + 8);

  // Cover-fit draw photo
  const srcRatio = img.width / Math.max(1, img.height);
  const dstRatio = photoW / photoH;
  let sx = 0;
  let sy = 0;
  let sw = img.width;
  let sh = img.height;
  if (srcRatio > dstRatio) {
    sw = Math.round(img.height * dstRatio);
    sx = Math.round((img.width - sw) * 0.5);
  } else {
    sh = Math.round(img.width / dstRatio);
    sy = Math.round((img.height - sh) * 0.5);
  }
  ctx.drawImage(img, sx, sy, sw, sh, padX, padTop, photoW, photoH);

  // Inner warm film tint border
  ctx.strokeStyle = 'rgba(255, 248, 228, 0.22)';
  ctx.lineWidth = 2;
  ctx.strokeRect(padX, padTop, photoW, photoH);

  // Bottom caption area
  const baseY = padTop + photoH + 62;
  ctx.fillStyle = '#4a3121';
  ctx.font = 'bold 38px "Georgia", "Kaiti SC", "STKaiti", serif';
  ctx.textAlign = 'left';
  ctx.fillText(photo.dateStr || formatPolaroidDate(photo.createdAt), padX + 4, baseY);

  ctx.fillStyle = '#8a6242';
  ctx.font = '600 28px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText(`📍 ${photo.location}`, W - padX - 4, baseY - 2);

  // Note / caption
  const noteText = (photo.note || '').trim();
  ctx.fillStyle = '#5a3d2a';
  ctx.font = 'italic 30px "Kaiti SC", "STKaiti", "Georgia", serif';
  ctx.textAlign = 'center';
  const displayNote = noteText || (getLang() === 'id' ? 'Momen hangat di villa bersama' : '暖木别墅里的温柔瞬间');
  ctx.fillText(displayNote.slice(0, 42), W / 2, baseY + 78);

  // Tiny footer author credit
  ctx.fillStyle = '#a07e5d';
  ctx.font = '22px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`📷 by ${photo.author}`, W / 2, H - 36);

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png')
  );
  if (!blob) return;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `villa-polaroid-${(photo.dateStr || 'photo').replace(/\./g, '')}-${photo.id.slice(-4)}.png`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}
