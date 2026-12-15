import type { Dir8, FurnitureCollision, Vec2 } from '../types';

/**
 * 2:1 Hi-Bit Isometric projection constants.
 * Map dimensions: 24 x 24 tiles -> diamond width = (24 + 24) * 32 = 1536 px,
 * plus 2.5D back walls & garden eaves -> ~1660 x 1240 px spacious 150㎡ villa interior per floor!
 */
export const MAP_COLS = 24;
export const MAP_ROWS = 24;
export const TILE_W = 64;
export const TILE_H = 32;
export const WALL_HEIGHT = 176;

/** Convert world tile coordinates (x, y) to isometric screen coordinates relative to map origin (0, 0). */
export function tileToIso(tx: number, ty: number): Vec2 {
  return {
    x: (tx - ty) * (TILE_W * 0.5),
    y: (tx + ty) * (TILE_H * 0.5),
  };
}

/** Convert isometric world screen coordinates (sx, sy) back to fractional tile coordinates. */
export function isoToTile(sx: number, sy: number): Vec2 {
  const halfW = TILE_W * 0.5;
  const halfH = TILE_H * 0.5;
  const tx = (sx / halfW + sy / halfH) * 0.5;
  const ty = (sy / halfH - sx / halfW) * 0.5;
  return { x: tx, y: ty };
}

/**
 * Convert screen-space directional input (dx right, dy down) into tile-space movement delta
 * so pressing W/Up moves straight up on screen (tile -x, -y), D/Right moves right (+x, -y), etc.
 */
export function screenDirToTileDelta(screenDx: number, screenDy: number): Vec2 {
  // Inverse of tileToIso:
  // sx = (tx - ty) * 32, sy = (tx + ty) * 16
  // Keep uniform perceived walking speed in isometric screen space:
  const len = Math.hypot(screenDx, screenDy);
  if (len < 1e-4) return { x: 0, y: 0 };
  const nx = screenDx / len;
  const ny = screenDy / len;
  const tx = nx + ny;
  const ty = ny - nx;
  const tLen = Math.hypot(tx, ty);
  return { x: tx / tLen, y: ty / tLen };
}

/** Map a screen-space vector (sx, sy) to one of the 8 isometric sprite directions. */
export function screenVecToDir8(sx: number, sy: number, fallback: Dir8 = 'SE'): Dir8 {
  if (Math.hypot(sx, sy) < 0.05) return fallback;
  const angle = Math.atan2(sy, sx); // -PI..PI, 0 = E, PI/2 = S
  const deg = ((angle * 180) / Math.PI + 360) % 360;
  if (deg >= 337.5 || deg < 22.5) return 'E';
  if (deg < 67.5) return 'SE';
  if (deg < 112.5) return 'S';
  if (deg < 157.5) return 'SW';
  if (deg < 202.5) return 'W';
  if (deg < 247.5) return 'NW';
  if (deg < 292.5) return 'N';
  return 'NE';
}

export function tileVecToDir8(dx: number, dy: number, fallback: Dir8 = 'SE'): Dir8 {
  const iso = tileToIso(dx, dy);
  return screenVecToDir8(iso.x, iso.y, fallback);
}

export function pointInColliders(
  x: number,
  y: number,
  radius: number,
  colliders: FurnitureCollision[],
  bounds: { minX: number; maxX: number; minY: number; maxY: number }
): boolean {
  if (x - radius < bounds.minX || x + radius > bounds.maxX || y - radius < bounds.minY || y + radius > bounds.maxY) {
    return true;
  }
  for (const box of colliders) {
    if (
      x + radius > box.x &&
      x - radius < box.x + box.w &&
      y + radius > box.y &&
      y - radius < box.y + box.h
    ) {
      return true;
    }
  }
  return false;
}

/** Axis-separated smooth sliding collision resolver so walking alongside furniture never snags. */
export function resolveSlideMovement(
  curX: number,
  curY: number,
  nextX: number,
  nextY: number,
  radius: number,
  colliders: FurnitureCollision[],
  bounds: { minX: number; maxX: number; minY: number; maxY: number }
): Vec2 {
  let rx = curX;
  let ry = curY;

  if (!pointInColliders(nextX, ry, radius, colliders, bounds)) {
    rx = nextX;
  }
  if (!pointInColliders(rx, nextY, radius, colliders, bounds)) {
    ry = nextY;
  }
  return { x: rx, y: ry };
}
