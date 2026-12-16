import type { PigletState, Vec2 } from '../types';

export interface PigBox {
  x: number;
  y: number;
  w: number;
  h: number;
  footY: number;
}

/**
 * Cozy 2.5D warm-wood fenced Piglet Pen + cream hay cushion + glazed ceramic bowl for 1F living corner.
 */
export function drawPigPen(
  ctx: CanvasRenderingContext2D,
  iso: Vec2,
  highlighted: boolean,
  timeSec: number
): PigBox {
  const cx = Math.round(iso.x);
  const cy = Math.round(iso.y);

  ctx.fillStyle = 'rgba(42, 24, 12, 0.22)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 2, 46, 20, 0, 0, Math.PI * 2);
  ctx.fill();

  if (highlighted) {
    const pulse = 0.55 + 0.35 * Math.sin(timeSec * 5);
    ctx.strokeStyle = `rgba(255, 224, 130, ${pulse})`;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(cx, cy + 2, 50, 23, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Soft cream & straw isometric floor mat
  ctx.fillStyle = '#3a241b';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 22);
  ctx.lineTo(cx + 42, cy - 1);
  ctx.lineTo(cx, cy + 20);
  ctx.lineTo(cx - 42, cy - 1);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#f2dec0';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 20);
  ctx.lineTo(cx + 39, cy - 1);
  ctx.lineTo(cx, cy + 18);
  ctx.lineTo(cx - 39, cy - 1);
  ctx.closePath();
  ctx.fill();

  // Warm cozy straw bedding cushion in center
  ctx.fillStyle = '#e6c585';
  ctx.beginPath();
  ctx.ellipse(cx - 4, cy - 2, 22, 10, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f5dfb0';
  ctx.beginPath();
  ctx.ellipse(cx - 4, cy - 3, 17, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  // Back warm-wood low pen fence rails (along top-left and top-right edges)
  const drawPost = (px: number, py: number) => {
    ctx.fillStyle = '#3a241b';
    ctx.fillRect(px - 3, py - 18, 6, 18);
    ctx.fillStyle = '#a87243';
    ctx.fillRect(px - 2, py - 17, 4, 16);
    ctx.fillStyle = '#d49d6a';
    ctx.fillRect(px - 2, py - 17, 4, 2);
  };
  ctx.strokeStyle = '#8b5b34';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - 38, cy - 10);
  ctx.lineTo(cx, cy - 29);
  ctx.lineTo(cx + 38, cy - 10);
  ctx.stroke();

  drawPost(cx - 38, cy - 1);
  drawPost(cx - 19, cy - 11);
  drawPost(cx, cy - 20);
  drawPost(cx + 19, cy - 11);
  drawPost(cx + 38, cy - 1);

  // Cute glazed sky-blue ceramic food bowl at front-right corner of pen
  const bx = cx + 18;
  const by = cy + 6;
  ctx.fillStyle = '#3a241b';
  ctx.beginPath();
  ctx.ellipse(bx, by, 9, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#73b2cc';
  ctx.beginPath();
  ctx.ellipse(bx, by - 1, 7.5, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f28c4b'; // tiny carrot bits inside bowl
  ctx.fillRect(bx - 3, by - 2, 3, 2);
  ctx.fillStyle = '#75b568';
  ctx.fillRect(bx + 1, by - 2, 2, 2);

  return { x: cx - 46, y: cy - 34, w: 92, h: 58, footY: cy - 2 };
}

/**
 * Outdoor pulsing soil mound with sniff alert badge when the piglet spots truffles/treasures!
 */
export function drawPigSniffMound(
  ctx: CanvasRenderingContext2D,
  iso: Vec2,
  timeSec: number
): void {
  const cx = Math.round(iso.x);
  const cy = Math.round(iso.y);
  const pulse = 0.55 + 0.45 * Math.sin(timeSec * 6);

  ctx.strokeStyle = `rgba(255, 224, 110, ${pulse})`;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.ellipse(cx, cy, 20, 9, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#4a2e1b';
  ctx.beginPath();
  ctx.ellipse(cx, cy, 14, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#784c2b';
  ctx.beginPath();
  ctx.ellipse(cx, cy - 2, 11, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Floating sniff alert icon
  const bob = Math.sin(timeSec * 5) * 3;
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('👃❗', cx, cy - 14 + bob);
}

/**
 * Adorable 2.5D Hi-Bit Pixel Mini Piglet with flapping ears, curly tail, accessories & animations!
 */
export function drawMiniPiglet(
  ctx: CanvasRenderingContext2D,
  pig: PigletState,
  iso: Vec2,
  highlighted: boolean,
  timeSec: number
): PigBox {
  const cx = Math.round(iso.x);
  const cy = Math.round(iso.y);
  const flip = pig.dir === 'right' ? -1 : 1;

  // Ground shadow
  ctx.fillStyle = 'rgba(42, 24, 12, 0.26)';
  ctx.beginPath();
  ctx.ellipse(cx, cy, 15, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  if (highlighted) {
    const pulse = 0.55 + 0.35 * Math.sin(timeSec * 5);
    ctx.strokeStyle = `rgba(255, 224, 130, ${pulse})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 19, 9, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(flip, 1);

  const isWalking = pig.pose === 'walk';
  const isSleeping = pig.pose === 'sleep';
  const isRolling = pig.pose === 'roll';
  const isEating = pig.pose === 'eat';
  const isSniffing = pig.pose === 'sniff';
  const isBathing = pig.pose === 'bath';

  const walkBob = isWalking ? Math.abs(Math.sin(timeSec * 11)) * 2.5 : Math.sin(timeSec * 3.2) * 0.6;
  const earFlap = Math.round(Math.sin(timeSec * (isWalking || isSniffing ? 12 : 4)) * 1.4);

  if (isRolling) {
    // Belly-up happy rolling wiggle!
    const wiggle = Math.sin(timeSec * 14) * 0.25;
    ctx.translate(0, -10);
    ctx.rotate(wiggle);
    // Round pink belly up
    ctx.fillStyle = '#3a241b';
    ctx.fillRect(-13, -8, 26, 15);
    ctx.fillStyle = '#f7b2bf';
    ctx.fillRect(-12, -7, 24, 13);
    ctx.fillStyle = '#ffd6df';
    ctx.fillRect(-8, -5, 16, 7);
    // Four little hooves kicking up in the air
    const kick = Math.round(Math.sin(timeSec * 18) * 2);
    ctx.fillStyle = '#3a241b';
    ctx.fillRect(-9, -12 + kick, 3, 5);
    ctx.fillRect(-3, -12 - kick, 3, 5);
    ctx.fillRect(3, -12 + kick, 3, 5);
    ctx.fillRect(8, -12 - kick, 3, 5);
    // Happy curved eyes & rosy cheeks
    ctx.fillStyle = '#3a241b';
    ctx.fillRect(-7, -1, 3, 1.5);
    ctx.fillRect(-2, -1, 3, 1.5);
    ctx.fillStyle = '#f07892';
    ctx.fillRect(-8, 1, 2, 2);
    ctx.fillRect(0, 1, 2, 2);
  } else if (isSleeping) {
    // Curled-up sleeping piglet
    ctx.fillStyle = '#3a241b';
    ctx.fillRect(-13, -13, 26, 13);
    ctx.fillStyle = '#f7b2bf';
    ctx.fillRect(-12, -12, 24, 11);
    ctx.fillStyle = '#f092a6';
    ctx.fillRect(-12, -5, 24, 4);
    // Closed peaceful eye + snout
    ctx.fillStyle = '#3a241b';
    ctx.fillRect(-8, -8, 3, 1.5);
    ctx.fillStyle = '#f2859d';
    ctx.fillRect(-13, -7, 4, 4);
    // Drooping floppy ear
    ctx.fillStyle = '#eb899e';
    ctx.fillRect(-6, -13, 5, 4);

    // Animated translucent nasal snot bubble!
    const snotR = 2.4 + Math.sin(timeSec * 2.5) * 1.4;
    ctx.fillStyle = 'rgba(210, 242, 255, 0.78)';
    ctx.strokeStyle = 'rgba(130, 185, 220, 0.9)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(-14, -6, snotR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    const headDrop = isEating || isSniffing ? Math.round(Math.abs(Math.sin(timeSec * 9)) * 3) : 0;
    const by = -walkBob;

    // Curly little pixel tail on right back
    const tailWag = Math.round(Math.sin(timeSec * 8) * 1.2);
    ctx.fillStyle = '#f089a0';
    ctx.fillRect(11, -13 + by + tailWag, 3, 2);
    ctx.fillRect(13, -15 + by + tailWag, 2, 3);

    // 4 trotting legs
    const legSwing = isWalking ? Math.round(Math.sin(timeSec * 12) * 2.2) : 0;
    ctx.fillStyle = '#3a241b';
    ctx.fillRect(-9 + legSwing, -6 + by, 4, 6);
    ctx.fillRect(-2 - legSwing, -6 + by, 4, 6);
    ctx.fillRect(4 + legSwing, -6 + by, 4, 6);
    ctx.fillRect(8 - legSwing, -6 + by, 4, 6);
    ctx.fillStyle = '#eb93a6';
    ctx.fillRect(-8 + legSwing, -6 + by, 2, 4);
    ctx.fillRect(-1 - legSwing, -6 + by, 2, 4);
    ctx.fillRect(5 + legSwing, -6 + by, 2, 4);
    ctx.fillRect(9 - legSwing, -6 + by, 2, 4);

    // Chubby round body
    ctx.fillStyle = '#3a241b';
    ctx.fillRect(-12, -19 + by, 24, 14);
    ctx.fillStyle = '#f7b2bf';
    ctx.fillRect(-11, -18 + by, 22, 12);
    ctx.fillStyle = '#ffd1da'; // soft top highlight
    ctx.fillRect(-9, -17 + by, 18, 4);

    // Muddy spots if dirty!
    if (pig.dirty) {
      ctx.fillStyle = '#7c5334';
      ctx.fillRect(-4, -15 + by, 5, 4);
      ctx.fillRect(4, -13 + by, 4, 4);
      ctx.fillRect(-9, -11 + by, 3, 3);
    }

    // Round head + snout
    ctx.fillStyle = '#3a241b';
    ctx.fillRect(-14, -22 + by + headDrop, 14, 13);
    ctx.fillStyle = '#f9bdca';
    ctx.fillRect(-13, -21 + by + headDrop, 12, 11);

    // Flapping ears
    ctx.fillStyle = '#3a241b';
    ctx.fillRect(-10, -25 + by + headDrop + earFlap, 5, 4);
    ctx.fillRect(-4, -25 + by + headDrop - earFlap, 5, 4);
    ctx.fillStyle = '#eb899e';
    ctx.fillRect(-9, -24 + by + headDrop + earFlap, 3, 3);
    ctx.fillRect(-3, -24 + by + headDrop - earFlap, 3, 3);

    // Cute snout & nostrils
    ctx.fillStyle = '#3a241b';
    ctx.fillRect(-17, -17 + by + headDrop, 5, 6);
    ctx.fillStyle = '#f08199';
    ctx.fillRect(-16, -16 + by + headDrop, 4, 4);
    ctx.fillStyle = '#5c2633';
    ctx.fillRect(-16, -15 + by + headDrop, 1, 2);
    ctx.fillRect(-14, -15 + by + headDrop, 1, 2);

    // Bright eyes & rosy cheek
    ctx.fillStyle = '#2c1a14';
    ctx.fillRect(-11, -18 + by + headDrop, 2, 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-11, -18 + by + headDrop, 1, 1);
    ctx.fillStyle = '#f07892';
    ctx.fillRect(-8, -15 + by + headDrop, 3, 2);

    // Accessories!
    if (pig.accessory === 'bowtie') {
      ctx.fillStyle = '#c93e44';
      ctx.fillRect(-7, -11 + by + headDrop, 5, 3);
      ctx.fillStyle = '#f5cb66';
      ctx.fillRect(-5, -10 + by + headDrop, 2, 2);
    } else if (pig.accessory === 'xmas_scarf') {
      ctx.fillStyle = '#c93e44';
      ctx.fillRect(-9, -12 + by + headDrop, 8, 3);
      ctx.fillStyle = '#fcf4e3';
      ctx.fillRect(-4, -12 + by + headDrop, 2, 3);
      ctx.fillStyle = '#c93e44';
      ctx.fillRect(-4, -9 + by + headDrop, 3, 4);
    } else if (pig.accessory === 'flower') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-7, -25 + by + headDrop, 4, 4);
      ctx.fillStyle = '#ffd54f';
      ctx.fillRect(-6, -24 + by + headDrop, 2, 2);
    }
  }

  ctx.restore();

  // Bathing white soap bubbles
  if (isBathing) {
    for (let i = 0; i < 6; i++) {
      const bx = cx + Math.sin(timeSec * 4 + i * 1.4) * 14;
      const by = cy - 10 - ((timeSec * 18 + i * 7) % 24);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
      ctx.strokeStyle = 'rgba(138, 210, 240, 0.9)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(bx, by, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  // Sniffing alert icon
  if (isSniffing) {
    const bob = Math.sin(timeSec * 6) * 2.5;
    ctx.font = 'bold 12px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('👃❗', cx, cy - 32 + bob);
  }

  // Sleeping Zzz
  if (isSleeping) {
    const zOff = (timeSec * 12) % 14;
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff5d6';
    ctx.strokeStyle = '#3a241b';
    ctx.lineWidth = 2.5;
    ctx.strokeText('Zzz', cx + 10, cy - 22 - zOff);
    ctx.fillText('Zzz', cx + 10, cy - 22 - zOff);
  }

  // Nameplate + speech bubble
  const now = Date.now();
  ctx.font = 'bold 9.5px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  const tag = `${pig.dirty ? '💩 ' : '🐷 '}${pig.name}`;
  const tw = ctx.measureText(tag).width;
  const pw = tw + 10;
  ctx.fillStyle = 'rgba(92, 54, 42, 0.82)';
  ctx.fillRect(Math.round(cx - pw * 0.5), cy - 36, Math.round(pw), 14);
  ctx.fillStyle = '#ffeef2';
  ctx.fillText(tag, cx, cy - 25.5);

  if (pig.bubbleText && now < pig.bubbleUntil) {
    const text = pig.bubbleText.length > 22 ? `${pig.bubbleText.slice(0, 22)}…` : pig.bubbleText;
    ctx.font = '10.5px "PingFang SC", "Microsoft YaHei", sans-serif';
    const bw = Math.max(36, ctx.measureText(text).width + 14);
    const bx = Math.round(cx - bw * 0.5);
    const by = cy - 60;
    ctx.fillStyle = 'rgba(255, 251, 242, 0.96)';
    ctx.strokeStyle = '#6f4828';
    ctx.lineWidth = 1.4;
    ctx.fillRect(bx, by, Math.round(bw), 20);
    ctx.strokeRect(bx, by, Math.round(bw), 20);
    ctx.fillStyle = '#3f2818';
    ctx.fillText(text, cx, by + 13.5);
  }

  return { x: cx - 18, y: cy - 32, w: 36, h: 36, footY: cy };
}
