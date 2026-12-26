import { PARTY_TEXT } from '../i18n';
import type { ScooterLiveryId, TimeOfDay, Vec2, WeatherType } from '../types';
import { MAP_COLS, MAP_ROWS, tileToIso } from './iso';

export interface RoadBox {
  x: number;
  y: number;
  w: number;
  h: number;
  footY: number;
}

export interface ScooterLiveryDef {
  id: ScooterLiveryId;
  name: () => string;
  body: string;
  shade: string;
  accent: string;
  seat: string;
  swatch: string;
}

export const SCOOTER_LIVERIES: Record<ScooterLiveryId, ScooterLiveryDef> = {
  cream: {
    id: 'cream',
    name: () => PARTY_TEXT.scooterLiveryCream(),
    body: '#f7f0df',
    shade: '#d9cbb0',
    accent: '#c9934b',
    seat: '#7b4c2d',
    swatch: '#f5ecd6',
  },
  mint: {
    id: 'mint',
    name: () => PARTY_TEXT.scooterLiveryMint(),
    body: '#7dd8be',
    shade: '#4fb096',
    accent: '#fff6e0',
    seat: '#8c5a37',
    swatch: '#7dd8be',
  },
  retro_red: {
    id: 'retro_red',
    name: () => PARTY_TEXT.scooterLiveryRed(),
    body: '#dc4b4b',
    shade: '#a32e2e',
    accent: '#f7dc88',
    seat: '#4b2d1f',
    swatch: '#dc4b4b',
  },
  vivid_yellow: {
    id: 'vivid_yellow',
    name: () => PARTY_TEXT.scooterLiveryYellow(),
    body: '#f7c944',
    shade: '#d49d20',
    accent: '#35271f',
    seat: '#3a2b22',
    swatch: '#f7c944',
  },
  ocean_blue: {
    id: 'ocean_blue',
    name: () => PARTY_TEXT.scooterLiveryBlue(),
    body: '#4ea7df',
    shade: '#2f7ab0',
    accent: '#fdf5e2',
    seat: '#6e472b',
    swatch: '#4ea7df',
  },
};

export const SCOOTER_LIVERY_LIST: ScooterLiveryId[] = [
  'cream',
  'mint',
  'retro_red',
  'vivid_yellow',
  'ocean_blue',
];

function drawIsoDiamond(
  ctx: CanvasRenderingContext2D,
  tx: number,
  ty: number,
  w: number,
  h: number,
  fill: string,
  stroke?: string
): void {
  const p0 = tileToIso(tx, ty);
  const p1 = tileToIso(tx + w, ty);
  const p2 = tileToIso(tx + w, ty + h);
  const p3 = tileToIso(tx, ty + h);
  ctx.beginPath();
  ctx.moveTo(p0.x, p0.y);
  ctx.lineTo(p1.x, p1.y);
  ctx.lineTo(p2.x, p2.y);
  ctx.lineTo(p3.x, p3.y);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

/**
 * Static coastal palm boulevard + warm-wood garage shell rendered into offscreen cache.
 */
export function drawRoadStaticShell(
  ctx: CanvasRenderingContext2D,
  tod: TimeOfDay,
  weather: WeatherType,
  _xmasOn: boolean
): void {
  const isSnow = weather === 'snow';

  // 1. Coastal Tropical Ocean Strip (ty: 0..4.6)
  const oceanColor =
    tod === 'night'
      ? '#152b47'
      : tod === 'dusk'
        ? '#485b7c'
        : '#359ec4';
  drawIsoDiamond(ctx, 0, 0, MAP_COLS, 4.6, oceanColor);

  // Shallow turquoise surf strip near beach
  const shallowColor =
    tod === 'night'
      ? '#214563'
      : tod === 'dusk'
        ? '#8c6978'
        : '#60c6d6';
  drawIsoDiamond(ctx, 0, 3.5, MAP_COLS, 1.3, shallowColor);

  // 2. Golden Tropical Sandy Beach & Palm Promenade (ty: 4.6..7.2)
  const sandA = isSnow
    ? '#dbe6ee'
    : tod === 'night'
      ? '#6e624d'
      : tod === 'dusk'
        ? '#c79a6b'
        : '#ebd19c';
  const sandB = isSnow
    ? '#cedbe5'
    : tod === 'night'
      ? '#635845'
      : tod === 'dusk'
        ? '#b88c5e'
        : '#e1c58d';
  for (let ty = 4.6; ty < 7.2; ty += 1.3) {
    for (let tx = 0; tx < MAP_COLS; tx++) {
      drawIsoDiamond(ctx, tx, ty, 1, 1.3, (tx + Math.floor(ty)) % 2 === 0 ? sandA : sandB);
    }
  }

  // Coastal seawall curb between beach and boulevard
  drawIsoDiamond(
    ctx,
    0,
    7.0,
    MAP_COLS,
    0.55,
    tod === 'night' ? '#706861' : '#d6cab7',
    'rgba(58, 36, 27, 0.25)'
  );

  // 3. 3-Lane Coastal Asphalt Boulevard (ty: 7.55..15.65)
  const asphaltBase =
    tod === 'night' ? '#2c313b' : tod === 'dusk' ? '#46454f' : '#4a5059';
  const asphaltEdge =
    tod === 'night' ? '#3a3f4a' : tod === 'dusk' ? '#585661' : '#5d636e';
  drawIsoDiamond(ctx, 0, 7.55, MAP_COLS, 8.1, asphaltBase);
  drawIsoDiamond(ctx, 0, 7.55, MAP_COLS, 0.26, '#e5b84b'); // North shoulder yellow line
  drawIsoDiamond(ctx, 0, 15.38, MAP_COLS, 0.26, '#e5b84b'); // South shoulder yellow line

  // Subtle asphalt texture patches
  for (let tx = 0; tx < MAP_COLS; tx += 2) {
    drawIsoDiamond(ctx, tx, 10.1, 1.1, 0.4, asphaltEdge);
    drawIsoDiamond(ctx, tx + 0.5, 13.0, 1.1, 0.4, asphaltEdge);
  }

  // Crisp White Dashed Lane Dividers (separating 3 lanes: 7.8..10.3 | 10.3..12.9 | 12.9..15.4)
  const laneMarkColor = tod === 'night' ? '#cfd8e3' : '#fff7e2';
  for (let tx = 0.5; tx < MAP_COLS - 0.5; tx += 2.2) {
    drawIsoDiamond(ctx, tx, 10.18, 1.25, 0.16, laneMarkColor);
    drawIsoDiamond(ctx, tx, 12.88, 1.25, 0.16, laneMarkColor);
  }

  // Checkered Race Starting Line across all 3 lanes at tx = 13.0
  for (let row = 0; row < 10; row++) {
    const ty = 7.82 + row * 0.75;
    drawIsoDiamond(ctx, 13.0, ty, 0.42, 0.75, row % 2 === 0 ? '#fffaf0' : '#262322');
    drawIsoDiamond(ctx, 13.42, ty, 0.42, 0.75, row % 2 === 1 ? '#fffaf0' : '#262322');
  }

  // 4. Villa-Side Tropical Sidewalk & Warm-Wood Garage Courtyard (ty: 15.65..24)
  const walkA =
    tod === 'night' ? '#585149' : tod === 'dusk' ? '#b39a81' : '#d8c5a8';
  const walkB =
    tod === 'night' ? '#4f4841' : tod === 'dusk' ? '#a68d75' : '#cdb89a';
  for (let ty = 16; ty < MAP_ROWS; ty++) {
    for (let tx = 0; tx < MAP_COLS; tx++) {
      const inGrass = ty >= 18 && tx >= 12 && tx <= 21;
      const fill = inGrass
        ? tod === 'night'
          ? '#33523a'
          : tod === 'dusk'
            ? '#5c7844'
            : '#6ca156'
        : (tx + ty) % 2 === 0
          ? walkA
          : walkB;
      drawIsoDiamond(ctx, tx, ty, 1, 1, fill);
    }
  }
  drawIsoDiamond(ctx, 0, 15.65, MAP_COLS, 0.42, tod === 'night' ? '#6d655d' : '#c9b79c');

  // 5. Warm-Wood Garage Concrete & Plank Apron (tx: 2.2..10.2, ty: 17.4..22.8)
  drawIsoDiamond(
    ctx,
    2.2,
    17.4,
    8.2,
    5.4,
    tod === 'night' ? '#684c35' : '#b88557',
    '#4d2f1a'
  );
  // Parking bay painted white brackets
  drawIsoDiamond(ctx, 3.0, 18.2, 3.0, 3.6, 'rgba(255, 245, 224, 0.14)', 'rgba(255, 245, 224, 0.55)');
  drawIsoDiamond(ctx, 6.6, 18.2, 3.0, 3.6, 'rgba(255, 245, 224, 0.14)', 'rgba(255, 245, 224, 0.55)');

  // 6. Sunset / Sky Glow Wash on Far Horizon
  if (tod === 'dusk') {
    const pTop = tileToIso(12, 1.5);
    const sunGlow = ctx.createRadialGradient(pTop.x, pTop.y - 40, 12, pTop.x, pTop.y, 440);
    sunGlow.addColorStop(0, 'rgba(255, 166, 112, 0.44)');
    sunGlow.addColorStop(0.5, 'rgba(255, 116, 132, 0.18)');
    sunGlow.addColorStop(1, 'rgba(255, 116, 132, 0)');
    ctx.fillStyle = sunGlow;
    ctx.fillRect(pTop.x - 520, pTop.y - 260, 1040, 420);
  }
}

/**
 * Animated sparkling ocean waves, sunset shimmer & road headlights/streetlamps aura
 */
export function drawRoadDynamicOcean(
  ctx: CanvasRenderingContext2D,
  tod: TimeOfDay,
  _weather: WeatherType,
  timeSec: number
): void {
  ctx.save();
  // Shimmering white wave crests along coastal water (ty: 0.6..4.4)
  for (let i = 0; i < 20; i++) {
    const tx = ((i * 2.15 + timeSec * 0.35) % (MAP_COLS - 1.5)) + 0.5;
    const ty = 0.8 + (i % 4) * 0.92 + Math.sin(timeSec * 1.8 + i) * 0.14;
    const iso = tileToIso(tx, ty);
    ctx.fillStyle =
      tod === 'dusk'
        ? 'rgba(255, 212, 160, 0.52)'
        : tod === 'night'
          ? 'rgba(176, 215, 255, 0.36)'
          : 'rgba(255, 255, 255, 0.62)';
    const w = 14 + Math.sin(timeSec * 2.5 + i) * 5;
    ctx.fillRect(Math.round(iso.x - w * 0.5), Math.round(iso.y), Math.round(w), 2);
  }

  // Gentle shoreline foam pulse at ty ~ 4.45
  for (let tx = 0.8; tx < MAP_COLS - 0.8; tx += 1.6) {
    const waveOffset = Math.sin(timeSec * 2.2 + tx * 0.6) * 0.15;
    const iso = tileToIso(tx, 4.45 + waveOffset);
    ctx.fillStyle = tod === 'night' ? 'rgba(200, 228, 250, 0.32)' : 'rgba(255, 252, 240, 0.66)';
    ctx.beginPath();
    ctx.ellipse(iso.x, iso.y, 18, 4.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Pixel Scooter rendered in 2.5D isometric view (with livery color + auto night headlight!)
 */
export function drawPixelScooter(
  ctx: CanvasRenderingContext2D,
  iso: Vec2,
  liveryId: ScooterLiveryId,
  isHighlighted: boolean,
  timeSec: number,
  tod: TimeOfDay,
  facingRight = true,
  badgeText?: string
): RoadBox {
  const liv = SCOOTER_LIVERIES[liveryId] ?? SCOOTER_LIVERIES.cream;
  const x = Math.round(iso.x);
  const y = Math.round(iso.y);
  const dir = facingRight ? 1 : -1;
  const bob = Math.sin(timeSec * 3.2) * 0.8;

  ctx.save();

  // Warm headlight cone automatically turned on at night / dusk!
  if (tod === 'night' || tod === 'dusk') {
    const beamAlpha = tod === 'night' ? 0.34 : 0.16;
    const hx = x + dir * 24;
    const hy = y - 22;
    const grad = ctx.createRadialGradient(hx + dir * 32, hy + 8, 4, hx + dir * 32, hy + 8, 66);
    grad.addColorStop(0, `rgba(255, 242, 178, ${beamAlpha})`);
    grad.addColorStop(1, 'rgba(255, 232, 145, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(hx, hy);
    ctx.lineTo(hx + dir * 74, hy - 18);
    ctx.lineTo(hx + dir * 74, hy + 28);
    ctx.closePath();
    ctx.fill();
  }

  // Ground shadow
  ctx.fillStyle = 'rgba(28, 18, 12, 0.32)';
  ctx.beginPath();
  ctx.ellipse(x, y + 3, 25, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  if (isHighlighted) {
    ctx.strokeStyle = 'rgba(255, 235, 140, 0.92)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.ellipse(x, y + 2, 30, 13, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.translate(x, y + bob);
  ctx.scale(dir, 1);

  // Rear & Front Tires
  ctx.fillStyle = '#252120';
  ctx.beginPath();
  ctx.arc(-14, -4, 7.5, 0, Math.PI * 2);
  ctx.arc(15, -4, 7.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#d4cdc2';
  ctx.beginPath();
  ctx.arc(-14, -4, 3.2, 0, Math.PI * 2);
  ctx.arc(15, -4, 3.2, 0, Math.PI * 2);
  ctx.fill();

  // Floorboard & Lower Chassis
  ctx.fillStyle = '#3c342f';
  ctx.fillRect(-13, -10, 26, 5);

  // Rear Vespa-style rounded cowl
  ctx.fillStyle = liv.shade;
  ctx.beginPath();
  ctx.roundRect(-21, -21, 20, 14, 7);
  ctx.fill();
  ctx.fillStyle = liv.body;
  ctx.beginPath();
  ctx.roundRect(-20, -23, 18, 12, 6);
  ctx.fill();
  // Accent stripe
  ctx.fillStyle = liv.accent;
  ctx.fillRect(-18, -16, 13, 2.5);

  // Leather Seat
  ctx.fillStyle = liv.seat;
  ctx.beginPath();
  ctx.roundRect(-16, -27, 17, 6, 3);
  ctx.fill();

  // Front Shield / Apron
  ctx.fillStyle = liv.body;
  ctx.beginPath();
  ctx.roundRect(7, -27, 12, 20, 5);
  ctx.fill();
  ctx.fillStyle = liv.accent;
  ctx.fillRect(12, -24, 3, 12);

  // Handlebar & Chrome Mirror
  ctx.fillStyle = liv.shade;
  ctx.fillRect(9, -32, 9, 6);
  ctx.fillStyle = '#473d38';
  ctx.fillRect(6, -33, 6, 3);
  ctx.strokeStyle = '#d9d4cb';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(12, -32);
  ctx.lineTo(9, -39);
  ctx.stroke();
  ctx.fillStyle = '#e5f2fa';
  ctx.beginPath();
  ctx.arc(9, -40, 2.6, 0, Math.PI * 2);
  ctx.fill();

  // Round Retro Headlight
  ctx.fillStyle = tod === 'night' || tod === 'dusk' ? '#fff7b2' : '#eef5f7';
  ctx.beginPath();
  ctx.arc(19, -29, 3.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#6c584c';
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Rear Taillight
  ctx.fillStyle = '#e0423f';
  ctx.fillRect(-22, -21, 3, 5);

  ctx.restore();

  if (badgeText) {
    ctx.save();
    ctx.font = '700 10.5px "PingFang SC", "Microsoft YaHei", sans-serif';
    const tw = ctx.measureText(badgeText).width + 14;
    ctx.fillStyle = 'rgba(38, 24, 15, 0.78)';
    ctx.beginPath();
    ctx.roundRect(x - tw * 0.5, y - 55, tw, 18, 9);
    ctx.fill();
    ctx.fillStyle = '#ffe9bd';
    ctx.textAlign = 'center';
    ctx.fillText(badgeText, x, y - 42.5);
    ctx.restore();
  }

  return { x: x - 28, y: y - 44, w: 56, h: 52, footY: y };
}

/**
 * Warm-Wood Tropical Carport / Garage Canopy
 */
export function drawRoadGarage(
  ctx: CanvasRenderingContext2D,
  iso: Vec2,
  isHighlighted: boolean,
  timeSec: number,
  tod: TimeOfDay
): RoadBox {
  const x = Math.round(iso.x);
  const y = Math.round(iso.y);
  ctx.save();

  // Wooden support pillars
  ctx.fillStyle = '#693f22';
  ctx.fillRect(x - 66, y - 78, 9, 76);
  ctx.fillRect(x + 56, y - 78, 9, 76);
  ctx.fillRect(x - 6, y - 92, 9, 54);

  // Back toolboard wall
  ctx.fillStyle = '#8b5732';
  ctx.fillRect(x - 62, y - 78, 124, 42);
  ctx.strokeStyle = '#4a2b16';
  ctx.lineWidth = 2;
  ctx.strokeRect(x - 62, y - 78, 124, 42);

  // Paint cans & wrench rack on wall
  const swatches = ['#f7f0df', '#7dd8be', '#dc4b4b', '#f7c944', '#4ea7df'];
  swatches.forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.fillRect(x - 46 + i * 16, y - 52, 10, 12);
    ctx.fillStyle = '#3a241b';
    ctx.fillRect(x - 46 + i * 16, y - 54, 10, 2.5);
  });

  // Spare tire hanging on right
  ctx.fillStyle = '#292524';
  ctx.beginPath();
  ctx.arc(x + 40, y - 56, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#c9c2b8';
  ctx.beginPath();
  ctx.arc(x + 40, y - 56, 5, 0, Math.PI * 2);
  ctx.fill();

  // Sloped Terracotta & Timber Garage Roof
  ctx.fillStyle = '#a84b36';
  ctx.beginPath();
  ctx.moveTo(x - 80, y - 78);
  ctx.lineTo(x, y - 114);
  ctx.lineTo(x + 80, y - 78);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#57281d';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Warm Garage Signboard
  ctx.fillStyle = '#472a19';
  ctx.beginPath();
  ctx.roundRect(x - 46, y - 94, 92, 20, 6);
  ctx.fill();
  ctx.strokeStyle = '#e5b85c';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#fff3d6';
  ctx.font = 'bold 11px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('🎨 GARASI SCOOTER', x, y - 80);

  // Hanging warm bulb under roof at dusk/night
  if (tod === 'night' || tod === 'dusk') {
    const glow = ctx.createRadialGradient(x, y - 64, 4, x, y - 40, 82);
    glow.addColorStop(0, 'rgba(255, 224, 138, 0.45)');
    glow.addColorStop(1, 'rgba(255, 200, 100, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - 86, y - 90, 172, 110);
  }

  if (isHighlighted) {
    ctx.strokeStyle = `rgba(255, 232, 130, ${0.7 + 0.3 * Math.sin(timeSec * 5)})`;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(x - 72, y - 104, 144, 106);
  }

  ctx.restore();
  return { x: x - 76, y: y - 114, w: 152, h: 120, footY: y };
}

/**
 * Indonesian Tropical Palm Tree swaying gently in the sea breeze
 */
export function drawRoadPalmTree(
  ctx: CanvasRenderingContext2D,
  iso: Vec2,
  timeSec: number,
  seedOffset = 0
): RoadBox {
  const x = Math.round(iso.x);
  const y = Math.round(iso.y);
  const sway = Math.sin(timeSec * 1.6 + seedOffset) * 4;

  ctx.save();
  // Ground shadow
  ctx.fillStyle = 'rgba(25, 20, 14, 0.25)';
  ctx.beginPath();
  ctx.ellipse(x + 6, y + 3, 24, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  // Gently curved segmented palm trunk
  const crownX = x + 6 + sway;
  const crownY = y - 84;
  ctx.strokeStyle = '#7c5333';
  ctx.lineWidth = 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x - 6, y - 42, crownX, crownY);
  ctx.stroke();

  ctx.strokeStyle = '#9c6d45';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x - 5, y - 42, crownX, crownY);
  ctx.stroke();

  // Coconuts cluster under fronds
  ctx.fillStyle = '#5c3b20';
  ctx.beginPath();
  ctx.arc(crownX - 4, crownY + 5, 4.5, 0, Math.PI * 2);
  ctx.arc(crownX + 5, crownY + 6, 4.5, 0, Math.PI * 2);
  ctx.arc(crownX, crownY + 9, 4.2, 0, Math.PI * 2);
  ctx.fill();

  // 6 Lush Palm Fronds
  const frondAngles = [-2.55, -1.95, -1.2, -0.5, 0.15, 0.72];
  frondAngles.forEach((ang, idx) => {
    const len = idx % 2 === 0 ? 44 : 38;
    const ex = crownX + Math.cos(ang) * len;
    const ey = crownY + Math.sin(ang) * len + 12;
    ctx.strokeStyle = idx % 2 === 0 ? '#3f8a4b' : '#52a358';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(crownX, crownY);
    ctx.quadraticCurveTo(
      (crownX + ex) * 0.5,
      Math.min(crownY, ey) - 10,
      ex,
      ey
    );
    ctx.stroke();
  });

  ctx.restore();
  return { x: x - 42, y: y - 108, w: 92, h: 112, footY: y };
}

/**
 * Tropical Flower Box (Hibiscus / Bougainvillea)
 */
export function drawRoadFlowerBox(ctx: CanvasRenderingContext2D, iso: Vec2, timeSec: number): RoadBox {
  const x = Math.round(iso.x);
  const y = Math.round(iso.y);
  ctx.save();
  ctx.fillStyle = '#7b4827';
  ctx.beginPath();
  ctx.roundRect(x - 24, y - 14, 48, 16, 4);
  ctx.fill();
  ctx.fillStyle = '#9c6036';
  ctx.fillRect(x - 22, y - 16, 44, 5);

  // Foliage bush
  ctx.fillStyle = '#3d8247';
  ctx.beginPath();
  ctx.ellipse(x, y - 20, 22, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  // Bright tropical blooms
  const blooms = [
    [-12, -23, '#ff6584'],
    [-2, -26, '#ffd24c'],
    [10, -22, '#ff6584'],
    [3, -17, '#ff9153'],
    [-7, -17, '#ffe074'],
  ] as const;
  const sway = Math.sin(timeSec * 2.4 + x) * 1;
  for (const [bx, by, col] of blooms) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(x + bx + sway, y + by, 4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  return { x: x - 26, y: y - 34, w: 52, h: 38, footY: y };
}

/**
 * Indonesian Roadside Sate Warung Stall with Warm String Lights
 */
export function drawRoadSateWarung(
  ctx: CanvasRenderingContext2D,
  iso: Vec2,
  isHighlighted: boolean,
  timeSec: number,
  tod: TimeOfDay
): RoadBox {
  const x = Math.round(iso.x);
  const y = Math.round(iso.y);
  ctx.save();

  // Shadow
  ctx.fillStyle = 'rgba(26, 18, 12, 0.3)';
  ctx.beginPath();
  ctx.ellipse(x, y + 4, 48, 18, 0, 0, Math.PI * 2);
  ctx.fill();

  // Warm wooden counter & cart wheels
  ctx.fillStyle = '#7d4a26';
  ctx.fillRect(x - 38, y - 30, 76, 30);
  ctx.fillStyle = '#b47442';
  ctx.fillRect(x - 42, y - 34, 84, 7);

  // Glowing charcoal grill & skewers on counter
  ctx.fillStyle = '#2c2524';
  ctx.fillRect(x - 24, y - 42, 34, 9);
  ctx.fillStyle = '#ff6b35';
  ctx.fillRect(x - 21, y - 41, 28, 4);

  // Rising fragrant sate grill steam
  for (let i = 0; i < 3; i++) {
    const sy = y - 46 - ((timeSec * 18 + i * 11) % 28);
    const sx = x - 12 + i * 8 + Math.sin(timeSec * 3 + i) * 3;
    ctx.fillStyle = 'rgba(255, 245, 230, 0.38)';
    ctx.beginPath();
    ctx.arc(sx, sy, 4 + i, 0, Math.PI * 2);
    ctx.fill();
  }

  // Bamboo canopy poles & warm striped awning
  ctx.fillStyle = '#633c1e';
  ctx.fillRect(x - 36, y - 76, 5, 44);
  ctx.fillRect(x + 31, y - 76, 5, 44);

  ctx.fillStyle = '#d45a3a';
  ctx.beginPath();
  ctx.moveTo(x - 46, y - 70);
  ctx.lineTo(x - 38, y - 88);
  ctx.lineTo(x + 38, y - 88);
  ctx.lineTo(x + 46, y - 70);
  ctx.closePath();
  ctx.fill();

  // Sign: WARUNG SATE
  ctx.fillStyle = '#fff5dc';
  ctx.beginPath();
  ctx.roundRect(x - 30, y - 85, 60, 14, 4);
  ctx.fill();
  ctx.fillStyle = '#702b18';
  ctx.font = 'bold 9.5px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('🔥 WARUNG SATE', x, y - 75);

  // Warm hanging string lights across stall roof (bright glow at dusk/night!)
  const glowR = tod === 'night' ? 88 : tod === 'dusk' ? 62 : 24;
  if (tod === 'night' || tod === 'dusk') {
    const g = ctx.createRadialGradient(x, y - 58, 6, x, y - 44, glowR);
    g.addColorStop(0, 'rgba(255, 212, 120, 0.46)');
    g.addColorStop(1, 'rgba(255, 180, 90, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - glowR, y - 100, glowR * 2, glowR * 2);
  }
  for (let i = 0; i < 6; i++) {
    const lx = x - 34 + i * 13.6;
    const ly = y - 68 + Math.sin(i * 1.1) * 3;
    ctx.fillStyle = i % 2 === 0 ? '#ffe484' : '#ffb86b';
    ctx.beginPath();
    ctx.arc(lx, ly, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  if (isHighlighted) {
    ctx.strokeStyle = `rgba(255, 232, 130, ${0.7 + 0.3 * Math.sin(timeSec * 5)})`;
    ctx.lineWidth = 2.5;
    ctx.strokeRect(x - 48, y - 92, 96, 98);
  }

  ctx.restore();
  return { x: x - 48, y: y - 92, w: 96, h: 98, footY: y };
}

/**
 * Coastal Boulevard Street Lamp (auto lights up warm yellow at dusk & night)
 */
export function drawRoadStreetLamp(
  ctx: CanvasRenderingContext2D,
  iso: Vec2,
  tod: TimeOfDay,
  timeSec: number
): RoadBox {
  const x = Math.round(iso.x);
  const y = Math.round(iso.y);
  ctx.save();

  // Pole
  ctx.fillStyle = '#3b424d';
  ctx.fillRect(x - 3, y - 78, 6, 78);
  ctx.fillRect(x - 3, y - 78, 22, 4);
  ctx.fillStyle = '#272c33';
  ctx.fillRect(x - 7, y - 5, 14, 6);

  // Lamp head
  const isLit = tod === 'night' || tod === 'dusk';
  ctx.fillStyle = isLit ? '#fff0a6' : '#c9d4de';
  ctx.beginPath();
  ctx.ellipse(x + 17, y - 73, 7, 4, 0, 0, Math.PI * 2);
  ctx.fill();

  if (isLit) {
    const pulse = 0.92 + 0.08 * Math.sin(timeSec * 3 + x);
    const alpha = (tod === 'night' ? 0.36 : 0.18) * pulse;
    const grad = ctx.createRadialGradient(x + 17, y - 70, 4, x + 17, y - 20, 74);
    grad.addColorStop(0, `rgba(255, 228, 138, ${alpha * 1.4})`);
    grad.addColorStop(1, 'rgba(255, 208, 108, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(x + 17, y - 40, 72, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
  return { x: x - 10, y: y - 82, w: 36, h: 86, footY: y };
}

/**
 * Race Starting Line Banner Post
 */
export function drawRoadStartPost(
  ctx: CanvasRenderingContext2D,
  iso: Vec2,
  isHighlighted: boolean,
  timeSec: number
): RoadBox {
  const x = Math.round(iso.x);
  const y = Math.round(iso.y);
  ctx.save();

  ctx.fillStyle = '#d94848';
  ctx.fillRect(x - 4, y - 72, 8, 72);
  ctx.fillStyle = '#fff9eb';
  ctx.fillRect(x - 4, y - 56, 8, 12);
  ctx.fillRect(x - 4, y - 32, 8, 12);

  // Fluttering checkered race flag
  const wave = Math.sin(timeSec * 5) * 3;
  ctx.fillStyle = '#242120';
  ctx.beginPath();
  ctx.moveTo(x + 4, y - 72);
  ctx.lineTo(x + 42, y - 68 + wave);
  ctx.lineTo(x + 42, y - 46 + wave);
  ctx.lineTo(x + 4, y - 48);
  ctx.closePath();
  ctx.fill();

  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 4; c++) {
      if ((r + c) % 2 === 0) {
        ctx.fillStyle = '#fffaf0';
        ctx.fillRect(x + 6 + c * 8.5, y - 70 + r * 10 + (c * wave) / 4, 8, 9);
      }
    }
  }

  // Label pill
  ctx.fillStyle = isHighlighted ? '#e85d3f' : 'rgba(38, 24, 15, 0.85)';
  ctx.beginPath();
  ctx.roundRect(x - 48, y - 96, 108, 21, 10);
  ctx.fill();
  ctx.strokeStyle = '#ffd873';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#fff8e2';
  ctx.font = 'bold 11px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('🏁 500m 小摩托冲刺', x + 6, y - 82);

  ctx.restore();
  return { x: x - 48, y: y - 96, w: 108, h: 100, footY: y };
}
