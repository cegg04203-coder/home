import type { Vec2 } from '../types';

export interface GymBoxOut {
  x: number;
  y: number;
  w: number;
  h: number;
  footY: number;
}

function drawHighlightHalo(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, timeSec: number): void {
  const pulse = 0.62 + Math.sin(timeSec * 5.2) * 0.25;
  ctx.save();
  ctx.strokeStyle = `rgba(116, 232, 255, ${pulse})`;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/**
 * 1. 黑色深蹲架（含杠铃杆与彩色杠铃片）
 */
export function drawGymSquatRack(
  ctx: CanvasRenderingContext2D,
  iso: Vec2,
  highlighted: boolean,
  timeSec: number
): GymBoxOut {
  const cx = Math.round(iso.x);
  const cy = Math.round(iso.y);
  ctx.save();

  // Floor shadow & lifting platform mat
  ctx.fillStyle = 'rgba(12, 16, 22, 0.38)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 4, 42, 20, 0, 0, Math.PI * 2);
  ctx.fill();

  if (highlighted) drawHighlightHalo(ctx, cx, cy + 2, 44, 22, timeSec);

  // Base steel rails (isometric frame)
  ctx.strokeStyle = '#1b1f26';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(cx - 32, cy + 4);
  ctx.lineTo(cx - 8, cy - 10);
  ctx.lineTo(cx + 32, cy + 8);
  ctx.moveTo(cx - 32, cy + 4);
  ctx.lineTo(cx + 8, cy + 18);
  ctx.lineTo(cx + 32, cy + 8);
  ctx.stroke();

  // 4 matte-black vertical uprights
  const posts: Array<[number, number, number]> = [
    [cx - 28, cy + 2, 74],
    [cx - 6, cy - 10, 74],
    [cx + 8, cy + 16, 74],
    [cx + 30, cy + 6, 74],
  ];
  for (const [px, py, ph] of posts) {
    ctx.fillStyle = '#1d2229';
    ctx.fillRect(px - 3, py - ph, 6, ph);
    ctx.fillStyle = '#38404c';
    ctx.fillRect(px - 2, py - ph, 2, ph);
    // Adjustment holes along upright
    ctx.fillStyle = '#0e1116';
    for (let h = 10; h < ph - 10; h += 8) {
      ctx.fillRect(px, py - h, 1.5, 2.5);
    }
  }

  // Top crossbars + pull-up chin bar
  ctx.strokeStyle = '#242a33';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(cx - 28, cy - 72);
  ctx.lineTo(cx - 6, cy - 84);
  ctx.lineTo(cx + 30, cy - 68);
  ctx.lineTo(cx + 8, cy - 58);
  ctx.closePath();
  ctx.stroke();

  // Safety spotter arms
  ctx.strokeStyle = '#475161';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - 28, cy - 28);
  ctx.lineTo(cx + 8, cy - 14);
  ctx.moveTo(cx - 6, cy - 40);
  ctx.lineTo(cx + 30, cy - 24);
  ctx.stroke();

  // Olympic chrome barbell resting on J-cups
  const barY1 = cy - 44;
  const barY2 = cy - 56;
  ctx.strokeStyle = '#d4dde8';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(cx - 38, barY1 + 5);
  ctx.lineTo(cx + 12, barY2 - 7);
  ctx.stroke();

  // Bumper weight plates (red 25kg + blue 20kg + dark 10kg) on both sleeves
  const drawPlateSet = (px: number, py: number) => {
    const plates = [
      { dx: 0, dy: 0, r: 10.5, col: '#d94848', rim: '#8f2525' },
      { dx: -3.5, dy: 1.8, r: 9.2, col: '#3b82c4', rim: '#1f4f7d' },
      { dx: -6.5, dy: 3.3, r: 7.4, col: '#2d333d', rim: '#15181e' },
    ];
    for (const pl of plates) {
      ctx.fillStyle = pl.rim;
      ctx.beginPath();
      ctx.ellipse(px + pl.dx, py + pl.dy, pl.r * 0.56, pl.r, -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = pl.col;
      ctx.beginPath();
      ctx.ellipse(px + pl.dx - 1, py + pl.dy, pl.r * 0.45, pl.r * 0.85, -0.25, 0, Math.PI * 2);
      ctx.fill();
    }
  };
  drawPlateSet(cx - 33, barY1 + 3);
  drawPlateSet(cx + 8, barY2 - 5);

  // Storage plate pegs on back-right upright
  ctx.fillStyle = '#e0b83b';
  ctx.beginPath();
  ctx.ellipse(cx + 33, cy - 16, 4.5, 7.5, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#3b82c4';
  ctx.beginPath();
  ctx.ellipse(cx + 33, cy - 30, 4, 6.5, -0.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
  return { x: cx - 42, y: cy - 88, w: 84, h: 108, footY: cy };
}

/**
 * 2. 双层哑铃架
 */
export function drawGymDumbbellRack(
  ctx: CanvasRenderingContext2D,
  iso: Vec2,
  highlighted: boolean,
  timeSec: number
): GymBoxOut {
  const cx = Math.round(iso.x);
  const cy = Math.round(iso.y);
  ctx.save();

  ctx.fillStyle = 'rgba(12, 16, 22, 0.34)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 4, 34, 15, 0, 0, Math.PI * 2);
  ctx.fill();

  if (highlighted) drawHighlightHalo(ctx, cx, cy + 2, 36, 17, timeSec);

  // Side A-frame legs (matte black)
  ctx.strokeStyle = '#1f242c';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx - 26, cy - 4);
  ctx.lineTo(cx - 22, cy - 34);
  ctx.lineTo(cx - 14, cy - 2);
  ctx.moveTo(cx + 16, cy + 12);
  ctx.lineTo(cx + 20, cy - 18);
  ctx.lineTo(cx + 28, cy + 8);
  ctx.stroke();

  // Two angled steel trays
  const drawTier = (yOff: number, weightScale: number) => {
    ctx.strokeStyle = '#2d3440';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(cx - 24, cy - 14 + yOff);
    ctx.lineTo(cx + 22, cy + 6 + yOff);
    ctx.stroke();

    // 5 pairs of hex dumbbells along the tray
    for (let i = 0; i < 5; i++) {
      const t = (i + 0.5) / 5;
      const dx = cx - 22 + t * 42;
      const dy = cy - 14 + yOff + t * 19;
      const sz = (3.4 + i * 0.45) * weightScale;
      // Chrome handle
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(dx - 3, dy - 4);
      ctx.lineTo(dx + 3, dy + 2);
      ctx.stroke();
      // Left & right rubber hex heads
      ctx.fillStyle = '#181c22';
      ctx.beginPath();
      ctx.arc(dx - 3.5, dy - 4.5, sz, 0, Math.PI * 2);
      ctx.arc(dx + 3.5, dy + 2.5, sz, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#475569';
      ctx.fillRect(Math.round(dx - 4.5), Math.round(dy - 5.5), 2, 2);
      ctx.fillRect(Math.round(dx + 2.5), Math.round(dy + 1.5), 2, 2);
    }
  };

  drawTier(6, 1.05); // lower heavier tier
  drawTier(-12, 0.85); // upper lighter tier

  ctx.restore();
  return { x: cx - 32, y: cy - 38, w: 64, h: 52, footY: cy };
}

/**
 * 3. 引体向上单杠 / 综合训练架
 */
export function drawGymPullupBar(
  ctx: CanvasRenderingContext2D,
  iso: Vec2,
  highlighted: boolean,
  timeSec: number
): GymBoxOut {
  const cx = Math.round(iso.x);
  const cy = Math.round(iso.y);
  ctx.save();

  ctx.fillStyle = 'rgba(12, 16, 22, 0.34)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 4, 28, 13, 0, 0, Math.PI * 2);
  ctx.fill();

  if (highlighted) drawHighlightHalo(ctx, cx, cy + 2, 30, 15, timeSec);

  // H-shaped floor base
  ctx.strokeStyle = '#1d2229';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(cx - 22, cy - 2);
  ctx.lineTo(cx + 8, cy + 12);
  ctx.moveTo(cx - 8, cy - 10);
  ctx.lineTo(cx + 22, cy + 4);
  ctx.moveTo(cx - 14, cy + 1);
  ctx.lineTo(cx + 12, cy - 4);
  ctx.stroke();

  // Two tall main steel columns
  ctx.fillStyle = '#202630';
  ctx.fillRect(cx - 16, cy - 78, 5, 78);
  ctx.fillRect(cx + 10, cy - 72, 5, 76);
  ctx.fillStyle = '#3b4454';
  ctx.fillRect(cx - 15, cy - 78, 1.5, 78);
  ctx.fillRect(cx + 11, cy - 72, 1.5, 76);

  // Mid dip armrests (padded dark charcoal + teal trim)
  ctx.strokeStyle = '#2c3440';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx - 14, cy - 38);
  ctx.lineTo(cx - 24, cy - 32);
  ctx.moveTo(cx + 12, cy - 32);
  ctx.lineTo(cx + 2, cy - 26);
  ctx.stroke();

  // Backrest cushion
  ctx.fillStyle = '#2d3748';
  ctx.fillRect(cx - 10, cy - 52, 18, 16);
  ctx.strokeStyle = '#4fd1c5';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(cx - 10, cy - 52, 18, 16);

  // Top wide-grip pull-up bar with red/cyan foam grips
  ctx.strokeStyle = '#181c22';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(cx - 24, cy - 82);
  ctx.lineTo(cx + 22, cy - 70);
  ctx.stroke();

  // Foam grips
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 5.5;
  ctx.beginPath();
  ctx.moveTo(cx - 22, cy - 81.5);
  ctx.lineTo(cx - 12, cy - 78.8);
  ctx.moveTo(cx + 10, cy - 73);
  ctx.lineTo(cx + 20, cy - 70.5);
  ctx.stroke();

  ctx.restore();
  return { x: cx - 28, y: cy - 86, w: 56, h: 98, footY: cy };
}

/**
 * 4. 现代智能跑步机（带发光青蓝 LED 面板与动态跑带）
 */
export function drawGymTreadmill(
  ctx: CanvasRenderingContext2D,
  iso: Vec2,
  highlighted: boolean,
  timeSec: number
): GymBoxOut {
  const cx = Math.round(iso.x);
  const cy = Math.round(iso.y);
  ctx.save();

  ctx.fillStyle = 'rgba(10, 14, 20, 0.38)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 6, 38, 18, 0, 0, Math.PI * 2);
  ctx.fill();

  if (highlighted) drawHighlightHalo(ctx, cx, cy + 4, 40, 20, timeSec);

  // Running deck outer chassis (matte graphite)
  ctx.fillStyle = '#2b313c';
  ctx.beginPath();
  ctx.moveTo(cx - 32, cy - 4);
  ctx.lineTo(cx - 8, cy - 16);
  ctx.lineTo(cx + 34, cy + 5);
  ctx.lineTo(cx + 10, cy + 17);
  ctx.closePath();
  ctx.fill();

  // Deck side thickness
  ctx.fillStyle = '#191d24';
  ctx.beginPath();
  ctx.moveTo(cx - 32, cy - 4);
  ctx.lineTo(cx + 10, cy + 17);
  ctx.lineTo(cx + 10, cy + 23);
  ctx.lineTo(cx - 32, cy + 2);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#222730';
  ctx.beginPath();
  ctx.moveTo(cx + 10, cy + 17);
  ctx.lineTo(cx + 34, cy + 5);
  ctx.lineTo(cx + 34, cy + 11);
  ctx.lineTo(cx + 10, cy + 23);
  ctx.closePath();
  ctx.fill();

  // Inner dark running belt
  ctx.fillStyle = '#14171c';
  ctx.beginPath();
  ctx.moveTo(cx - 24, cy - 4);
  ctx.lineTo(cx - 8, cy - 12);
  ctx.lineTo(cx + 26, cy + 5);
  ctx.lineTo(cx + 10, cy + 13);
  ctx.closePath();
  ctx.fill();

  // Subtle animated belt tread lines
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
  ctx.lineWidth = 1.4;
  const beltShift = (timeSec * 1.6) % 1;
  for (let i = 0; i < 4; i++) {
    const t = (i + beltShift) / 4;
    const lx = cx - 22 + t * 32;
    const ly = cy - 4 + t * 16;
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.lineTo(lx + 14, ly - 7);
    ctx.stroke();
  }

  // Front motor hood (NW end)
  ctx.fillStyle = '#363e4c';
  ctx.beginPath();
  ctx.moveTo(cx - 32, cy - 4);
  ctx.lineTo(cx - 8, cy - 16);
  ctx.lineTo(cx - 1, cy - 12);
  ctx.lineTo(cx - 25, cy);
  ctx.closePath();
  ctx.fill();

  // Two angled console uprights
  ctx.strokeStyle = '#242a34';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(cx - 26, cy - 4);
  ctx.lineTo(cx - 20, cy - 46);
  ctx.moveTo(cx - 10, cy - 12);
  ctx.lineTo(cx - 4, cy - 54);
  ctx.stroke();

  // Side handrails
  ctx.strokeStyle = '#3f4857';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - 20, cy - 38);
  ctx.lineTo(cx - 4, cy - 30);
  ctx.moveTo(cx - 4, cy - 46);
  ctx.lineTo(cx + 12, cy - 38);
  ctx.stroke();

  // Sleek LED console screen
  ctx.fillStyle = '#1b2028';
  ctx.beginPath();
  ctx.moveTo(cx - 26, cy - 44);
  ctx.lineTo(cx - 2, cy - 56);
  ctx.lineTo(cx + 6, cy - 48);
  ctx.lineTo(cx - 18, cy - 36);
  ctx.closePath();
  ctx.fill();

  // Glowing cyan digital display & heartbeat pulse dot
  ctx.fillStyle = '#0f293a';
  ctx.beginPath();
  ctx.moveTo(cx - 22, cy - 44);
  ctx.lineTo(cx - 4, cy - 53);
  ctx.lineTo(cx + 1, cy - 48);
  ctx.lineTo(cx - 17, cy - 39);
  ctx.closePath();
  ctx.fill();

  const ledPulse = 0.72 + Math.sin(timeSec * 4) * 0.28;
  ctx.strokeStyle = `rgba(56, 232, 255, ${ledPulse})`;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(cx - 18, cy - 44);
  ctx.lineTo(cx - 13, cy - 46.5);
  ctx.lineTo(cx - 10, cy - 49.5);
  ctx.lineTo(cx - 7, cy - 46.5);
  ctx.lineTo(cx - 3, cy - 49);
  ctx.stroke();

  ctx.restore();
  return { x: cx - 36, y: cy - 58, w: 74, h: 82, footY: cy };
}

/**
 * 5. 壶铃组合区（防滑橡胶托盘 + 3 枚彩色铸铁壶铃）
 */
export function drawGymKettlebells(
  ctx: CanvasRenderingContext2D,
  iso: Vec2,
  highlighted: boolean,
  timeSec: number
): GymBoxOut {
  const cx = Math.round(iso.x);
  const cy = Math.round(iso.y);
  ctx.save();

  // Low rubber tray
  ctx.fillStyle = '#1d222a';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 2, 24, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#384150';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  if (highlighted) drawHighlightHalo(ctx, cx, cy + 2, 27, 13, timeSec);

  const bells = [
    { dx: -11, dy: -2, r: 6.5, body: '#232830', accent: '#ef4444' },
    { dx: 1, dy: -6, r: 7.2, body: '#1e3a4c', accent: '#38bdf8' },
    { dx: 11, dy: 0, r: 5.8, body: '#2b2438', accent: '#f59e0b' },
  ];

  for (const kb of bells) {
    const bx = cx + kb.dx;
    const by = cy + kb.dy;
    // Handle loop
    ctx.strokeStyle = kb.body;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(bx, by - kb.r - 1.5, kb.r * 0.55, Math.PI, 0);
    ctx.stroke();
    // Cast-iron sphere body
    ctx.fillStyle = kb.body;
    ctx.beginPath();
    ctx.arc(bx, by - 2, kb.r, 0, Math.PI * 2);
    ctx.fill();
    // Weight band stripe
    ctx.fillStyle = kb.accent;
    ctx.fillRect(Math.round(bx - kb.r * 0.6), Math.round(by - 4), Math.round(kb.r * 1.2), 2.5);
    // Specular highlight
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(Math.round(bx - kb.r * 0.45), Math.round(by - kb.r * 0.55), 2, 2);
  }

  ctx.restore();
  return { x: cx - 24, y: cy - 22, w: 48, h: 34, footY: cy };
}

/**
 * 6. 瑜伽垫 + 泡沫轴 + 瑜伽砖（可交互伸展）
 */
export function drawGymYogaMat(
  ctx: CanvasRenderingContext2D,
  iso: Vec2,
  highlighted: boolean,
  timeSec: number
): GymBoxOut {
  const cx = Math.round(iso.x);
  const cy = Math.round(iso.y);
  ctx.save();

  if (highlighted) drawHighlightHalo(ctx, cx, cy, 42, 20, timeSec);

  // Soft shadow under mat
  ctx.fillStyle = 'rgba(10, 14, 20, 0.28)';
  ctx.beginPath();
  ctx.moveTo(cx - 34, cy - 2);
  ctx.lineTo(cx - 8, cy - 15);
  ctx.lineTo(cx + 36, cy + 7);
  ctx.lineTo(cx + 10, cy + 20);
  ctx.closePath();
  ctx.fill();

  // Rolled-out sage-teal TPE yoga mat
  ctx.fillStyle = '#4e9a92';
  ctx.beginPath();
  ctx.moveTo(cx - 34, cy - 4);
  ctx.lineTo(cx - 8, cy - 17);
  ctx.lineTo(cx + 36, cy + 5);
  ctx.lineTo(cx + 10, cy + 18);
  ctx.closePath();
  ctx.fill();

  // Subtle center alignment line & border
  ctx.strokeStyle = 'rgba(225, 252, 248, 0.42)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(cx - 20, cy - 10);
  ctx.lineTo(cx + 22, cy + 11);
  ctx.stroke();

  // Foam roller resting at NW edge of mat
  ctx.fillStyle = '#334155';
  ctx.beginPath();
  ctx.moveTo(cx - 32, cy - 9);
  ctx.lineTo(cx - 12, cy - 19);
  ctx.lineTo(cx - 8, cy - 14);
  ctx.lineTo(cx - 28, cy - 4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#64748b';
  ctx.beginPath();
  ctx.ellipse(cx - 30, cy - 6.5, 3, 4.5, 0.3, 0, Math.PI * 2);
  ctx.fill();

  // Coral yoga block beside the mat
  ctx.fillStyle = '#e07a5f';
  ctx.fillRect(cx + 22, cy - 10, 12, 8);
  ctx.fillStyle = '#f29e86';
  ctx.fillRect(cx + 22, cy - 12, 12, 3);

  ctx.restore();
  return { x: cx - 36, y: cy - 20, w: 74, h: 40, footY: cy - 12 };
}

/**
 * 7. 健身房小边柜（放运动水壶、叠放白毛巾与虎皮兰小盆栽）
 */
export function drawGymSideCabinet(
  ctx: CanvasRenderingContext2D,
  iso: Vec2,
  highlighted: boolean,
  timeSec: number
): GymBoxOut {
  const cx = Math.round(iso.x);
  const cy = Math.round(iso.y);
  ctx.save();

  ctx.fillStyle = 'rgba(10, 14, 20, 0.32)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 4, 28, 13, 0, 0, Math.PI * 2);
  ctx.fill();

  if (highlighted) drawHighlightHalo(ctx, cx, cy + 2, 30, 15, timeSec);

  // Matte-black metal frame + warm oak cabinet body
  ctx.fillStyle = '#242933';
  ctx.fillRect(cx - 22, cy - 30, 44, 30);
  ctx.fillStyle = '#b98b5b';
  ctx.fillRect(cx - 19, cy - 27, 18, 22);
  ctx.fillRect(cx + 1, cy - 27, 18, 22);
  // Minimalist handles
  ctx.fillStyle = '#181c22';
  ctx.fillRect(cx - 4, cy - 18, 2, 6);
  ctx.fillRect(cx + 2, cy - 18, 2, 6);

  // Top light-concrete counter surface
  ctx.fillStyle = '#dce2ea';
  ctx.beginPath();
  ctx.moveTo(cx - 24, cy - 30);
  ctx.lineTo(cx, cy - 41);
  ctx.lineTo(cx + 24, cy - 30);
  ctx.lineTo(cx, cy - 19);
  ctx.closePath();
  ctx.fill();

  // Stacked rolled white gym towels (left)
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(cx - 16, cy - 38, 13, 5);
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(cx - 16, cy - 33, 13, 4);
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(cx - 16, cy - 34, 13, 1);

  // Sports water bottles / shaker cups (center-right)
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(cx + 2, cy - 43, 6, 12);
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(cx + 2, cy - 46, 6, 3);
  ctx.fillStyle = '#f97316';
  ctx.fillRect(cx + 10, cy - 40, 5, 10);
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(cx + 10, cy - 42, 5, 2);

  ctx.restore();
  return { x: cx - 26, y: cy - 48, w: 52, h: 54, footY: cy };
}

/**
 * 8. 现代黑框长虹磨砂玻璃隔断屏风
 */
export function drawGymScreen(
  ctx: CanvasRenderingContext2D,
  iso: Vec2
): GymBoxOut {
  const cx = Math.round(iso.x);
  const cy = Math.round(iso.y);
  ctx.save();

  ctx.fillStyle = 'rgba(10, 14, 20, 0.24)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 4, 26, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  // Isometric angled screen panel
  const h = 76;
  ctx.fillStyle = 'rgba(218, 236, 246, 0.56)';
  ctx.beginPath();
  ctx.moveTo(cx - 22, cy - 8);
  ctx.lineTo(cx + 22, cy + 14);
  ctx.lineTo(cx + 22, cy + 14 - h);
  ctx.lineTo(cx - 22, cy - 8 - h);
  ctx.closePath();
  ctx.fill();

  // Fluted vertical glass ribs
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
  ctx.lineWidth = 1.5;
  for (let i = 1; i < 8; i++) {
    const t = i / 8;
    const rx = cx - 22 + t * 44;
    const ry = cy - 8 + t * 22;
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx, ry - h);
    ctx.stroke();
  }

  // Matte-black slim aluminum frame
  ctx.strokeStyle = '#1f242c';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(cx - 22, cy - 8);
  ctx.lineTo(cx + 22, cy + 14);
  ctx.lineTo(cx + 22, cy + 14 - h);
  ctx.lineTo(cx - 22, cy - 8 - h);
  ctx.closePath();
  ctx.stroke();

  ctx.restore();
  return { x: cx - 24, y: cy - 86, w: 48, h: 102, footY: cy };
}

// =========================================================================
// B1 地下室（复古红砖酒窖 / 秘密工坊）专属家具
// =========================================================================

/**
 * B1 橡木酒桶（双桶叠放 + 锻铁箍 + 黄铜酒嘴）
 */
export function drawWineBarrel(
  ctx: CanvasRenderingContext2D,
  iso: Vec2,
  flipX: boolean
): GymBoxOut {
  const cx = Math.round(iso.x);
  const cy = Math.round(iso.y);
  ctx.save();
  if (flipX) {
    ctx.translate(cx, cy);
    ctx.scale(-1, 1);
    ctx.translate(-cx, -cy);
  }

  // Shadow
  ctx.fillStyle = 'rgba(18, 10, 6, 0.42)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 5, 26, 12, 0, 0, Math.PI * 2);
  ctx.fill();

  const drawSingleBarrel = (bx: number, by: number, scale: number) => {
    const w = 18 * scale;
    const h = 34 * scale;
    // Oak stave belly
    ctx.fillStyle = '#6f4226';
    ctx.beginPath();
    ctx.ellipse(bx, by - h * 0.5, w, h * 0.54, 0, 0, Math.PI * 2);
    ctx.fill();

    // Lighter wood staves
    ctx.fillStyle = '#855231';
    ctx.fillRect(bx - w * 0.55, by - h + 4, w * 0.45, h - 8);
    ctx.fillStyle = '#5a341c';
    ctx.fillRect(bx + w * 0.25, by - h + 4, w * 0.4, h - 8);

    // Top lid ellipse
    ctx.fillStyle = '#925d39';
    ctx.beginPath();
    ctx.ellipse(bx, by - h + 3, w * 0.84, w * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#3c2112';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Dark forged iron hoops
    ctx.strokeStyle = '#25262b';
    ctx.lineWidth = 3;
    for (const frac of [0.22, 0.52, 0.82]) {
      const hy = by - h * frac;
      const hw = w * (frac === 0.52 ? 0.98 : 0.88);
      ctx.beginPath();
      ctx.ellipse(bx, hy, hw, hw * 0.32, 0, 0.1, Math.PI - 0.1);
      ctx.stroke();
    }

    // Small brass wine tap
    ctx.fillStyle = '#d4a24c';
    ctx.fillRect(bx + 2, by - h * 0.34, 6, 3);
    ctx.fillRect(bx + 6, by - h * 0.34, 2, 5);
  };

  drawSingleBarrel(cx - 10, cy + 2, 1.0);
  drawSingleBarrel(cx + 12, cy + 6, 0.86);

  ctx.restore();
  return { x: cx - 30, y: cy - 38, w: 60, h: 48, footY: cy };
}

/**
 * B1 复古木工坊工具台（实木台面 + 挂墙工具板 + 暖黄台灯 + 工具箱）
 */
export function drawCellarWorkbench(
  ctx: CanvasRenderingContext2D,
  iso: Vec2
): GymBoxOut {
  const cx = Math.round(iso.x);
  const cy = Math.round(iso.y);
  ctx.save();

  ctx.fillStyle = 'rgba(18, 10, 6, 0.38)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 5, 36, 16, 0, 0, Math.PI * 2);
  ctx.fill();

  // Heavy iron legs & lower shelf
  ctx.fillStyle = '#2b2d33';
  ctx.fillRect(cx - 28, cy - 26, 4, 28);
  ctx.fillRect(cx + 24, cy - 26, 4, 28);
  ctx.fillStyle = '#5c3a22';
  ctx.fillRect(cx - 26, cy - 12, 52, 6);

  // Red metal toolbox on lower shelf
  ctx.fillStyle = '#a8342a';
  ctx.fillRect(cx - 16, cy - 20, 18, 10);
  ctx.fillStyle = '#d9b25f';
  ctx.fillRect(cx - 9, cy - 16, 4, 2);

  // Thick butcher-block timber desktop
  ctx.fillStyle = '#8b5732';
  ctx.beginPath();
  ctx.moveTo(cx - 32, cy - 26);
  ctx.lineTo(cx, cy - 40);
  ctx.lineTo(cx + 32, cy - 26);
  ctx.lineTo(cx, cy - 12);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#472a15';
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Rear pegboard with hanging wrench, saw & hammer
  ctx.fillStyle = '#4d3221';
  ctx.fillRect(cx - 24, cy - 64, 48, 28);
  ctx.strokeStyle = '#2e1d12';
  ctx.lineWidth = 2;
  ctx.strokeRect(cx - 24, cy - 64, 48, 28);

  // Hanging tools silhouettes
  ctx.fillStyle = '#9aa3b0';
  ctx.fillRect(cx - 16, cy - 58, 3, 14); // wrench
  ctx.fillRect(cx - 6, cy - 56, 8, 4); // hammer head
  ctx.fillStyle = '#b57b42';
  ctx.fillRect(cx - 3, cy - 52, 3, 10); // hammer handle
  ctx.fillStyle = '#c4ccd6';
  ctx.fillRect(cx + 8, cy - 58, 10, 6); // hand saw blade

  // Warm brass workshop lamp on right corner
  ctx.strokeStyle = '#383a40';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx + 18, cy - 26);
  ctx.lineTo(cx + 22, cy - 42);
  ctx.lineTo(cx + 14, cy - 46);
  ctx.stroke();
  ctx.fillStyle = '#d6a44b';
  ctx.beginPath();
  ctx.arc(cx + 13, cy - 45, 5, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = 'rgba(255, 224, 138, 0.55)';
  ctx.beginPath();
  ctx.arc(cx + 13, cy - 41, 10, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
  return { x: cx - 34, y: cy - 66, w: 68, h: 74, footY: cy };
}

// =========================================================================
// 2F 主卧 & 书房（森系胡桃木 · 静谧栖居）专属家具
// =========================================================================

/**
 * 2F 书房复古深绿书架（祖母绿漆木书柜 + 黄铜拉手 + 精装典籍）
 */
export function drawVintageGreenBookshelf(
  ctx: CanvasRenderingContext2D,
  iso: Vec2,
  highlighted: boolean,
  timeSec: number
): GymBoxOut {
  const cx = Math.round(iso.x);
  const cy = Math.round(iso.y);
  ctx.save();

  ctx.fillStyle = 'rgba(20, 26, 22, 0.34)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 4, 30, 14, 0, 0, Math.PI * 2);
  ctx.fill();

  if (highlighted) drawHighlightHalo(ctx, cx, cy + 2, 32, 16, timeSec);

  // Deep forest-emerald painted wood cabinet body
  ctx.fillStyle = '#254238';
  ctx.fillRect(cx - 24, cy - 72, 48, 72);
  // Crown molding & base plinth
  ctx.fillStyle = '#1b3129';
  ctx.fillRect(cx - 27, cy - 76, 54, 6);
  ctx.fillRect(cx - 26, cy - 6, 52, 6);
  // Warm walnut top cap
  ctx.fillStyle = '#6e4a31';
  ctx.fillRect(cx - 26, cy - 78, 52, 3);

  // 3 recessed book shelves
  const bookColors = ['#c95b48', '#d9a452', '#f2e6cf', '#4b7365', '#8c5347', '#6c7c96'];
  for (let row = 0; row < 3; row++) {
    const sy = cy - 66 + row * 18;
    ctx.fillStyle = '#172922';
    ctx.fillRect(cx - 20, sy, 40, 14);
    for (let b = 0; b < 7; b++) {
      const bw = 4 + ((b + row) % 2);
      const bh = 10 + ((b * 3 + row) % 4);
      ctx.fillStyle = bookColors[(b + row * 2) % bookColors.length];
      ctx.fillRect(cx - 19 + b * 5.5, sy + (14 - bh), bw, bh);
    }
  }

  // Lower double cupboard doors with brass knobs
  ctx.fillStyle = '#2c4e42';
  ctx.fillRect(cx - 20, cy - 14, 18, 9);
  ctx.fillRect(cx + 2, cy - 14, 18, 9);
  ctx.fillStyle = '#d9b25f';
  ctx.fillRect(cx - 5, cy - 11, 2, 2);
  ctx.fillRect(cx + 3, cy - 11, 2, 2);

  ctx.restore();
  return { x: cx - 28, y: cy - 80, w: 56, h: 86, footY: cy };
}

/**
 * 2F 书房复古绿罩银行家阅读台灯（胡桃木小边桌 + 祖母绿玻璃灯罩）
 */
export function drawStudyReadingLamp(
  ctx: CanvasRenderingContext2D,
  iso: Vec2,
  timeSec: number
): GymBoxOut {
  const cx = Math.round(iso.x);
  const cy = Math.round(iso.y);
  ctx.save();

  ctx.fillStyle = 'rgba(20, 18, 14, 0.3)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + 4, 16, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  // Small dark-walnut side pedestal
  ctx.fillStyle = '#5a3a24';
  ctx.fillRect(cx - 10, cy - 26, 20, 26);
  ctx.fillStyle = '#734c30';
  ctx.beginPath();
  ctx.ellipse(cx, cy - 26, 12, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Brass banker's lamp stem & base
  ctx.fillStyle = '#d4a64a';
  ctx.fillRect(cx - 5, cy - 29, 10, 3);
  ctx.fillRect(cx - 1.5, cy - 44, 3, 15);

  // Iconic emerald-green glass shade
  ctx.fillStyle = '#2d7a58';
  ctx.beginPath();
  ctx.moveTo(cx - 11, cy - 42);
  ctx.lineTo(cx - 8, cy - 50);
  ctx.lineTo(cx + 8, cy - 50);
  ctx.lineTo(cx + 11, cy - 42);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#52b788';
  ctx.fillRect(cx - 6, cy - 48, 5, 2);

  // Warm golden reading glow pool
  const glow = 0.72 + Math.sin(timeSec * 3.1) * 0.1;
  const g = ctx.createRadialGradient(cx, cy - 38, 2, cx, cy - 38, 28);
  g.addColorStop(0, `rgba(255, 232, 160, ${0.42 * glow})`);
  g.addColorStop(1, 'rgba(255, 210, 110, 0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(cx, cy - 38, 28, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
  return { x: cx - 16, y: cy - 54, w: 32, h: 60, footY: cy };
}
