import fs from 'node:fs';
import path from 'node:path';
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';

const ROOT = process.cwd();
const RAW_DIR = path.join(ROOT, 'raw_assets');
const OUT_DIR = path.join(ROOT, 'public', 'sprites');
const FURN_DIR = path.join(OUT_DIR, 'furniture');

fs.mkdirSync(FURN_DIR, { recursive: true });

function loadImage(filePath) {
  const buf = fs.readFileSync(filePath);
  if (filePath.toLowerCase().endsWith('.png')) {
    const p = PNG.sync.read(buf);
    return { width: p.width, height: p.height, data: new Uint8Array(p.data) };
  }
  const decoded = jpeg.decode(buf, { useTArray: true, maxMemoryUsageInMB: 512 });
  return { width: decoded.width, height: decoded.height, data: new Uint8Array(decoded.data) };
}

function savePng(filePath, width, height, data) {
  const png = new PNG({ width, height });
  png.data = Buffer.from(data);
  fs.writeFileSync(filePath, PNG.sync.write(png));
}

function isStrongMagenta(r, g, b) {
  const minRB = Math.min(r, b);
  const excess = minRB - g;
  return excess > 48 && Math.abs(r - b) < 88 && r > 110 && b > 110;
}

function isSoftMagentaFringe(r, g, b) {
  const minRB = Math.min(r, b);
  const excess = minRB - g;
  return excess > 22 && Math.abs(r - b) < 95 && minRB > 95;
}

/**
 * Chroma-key cutout + interior hole punch + 2-pass magenta fringe cleanup & despill.
 */
function chromaKeyCutout(img) {
  const { width, height } = img;
  const out = new Uint8Array(img.data);
  const total = width * height;
  const mask = new Uint8Array(total); // 1 = transparent background

  // 1. Seed flood fill from all image borders + strong interior magenta holes
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const tryPush = (idx) => {
    if (mask[idx]) return;
    const o = idx * 4;
    if (isStrongMagenta(out[o], out[o + 1], out[o + 2])) {
      mask[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < width; x++) {
    tryPush(x);
    tryPush((height - 1) * width + x);
  }
  for (let y = 0; y < height; y++) {
    tryPush(y * width);
    tryPush(y * width + (width - 1));
  }

  // Also seed pure interior magenta holes (e.g., between legs, chair gaps, stair railings)
  for (let i = 0; i < total; i++) {
    if (mask[i]) continue;
    const o = i * 4;
    const r = out[o], g = out[o + 1], b = out[o + 2];
    if (Math.min(r, b) - g > 85 && Math.abs(r - b) < 60 && r > 160 && b > 160 && g < 95) {
      mask[i] = 1;
      queue[tail++] = i;
    }
  }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % width;
    const y = (idx - x) / width;
    if (x > 0) tryPush(idx - 1);
    if (x < width - 1) tryPush(idx + 1);
    if (y > 0) tryPush(idx - width);
    if (y < height - 1) tryPush(idx + width);
  }

  // Apply initial transparency
  for (let i = 0; i < total; i++) {
    if (mask[i]) out[i * 4 + 3] = 0;
  }

  // 2. Two erosion/despill passes for JPEG magenta halo pixels adjacent to transparency
  for (let pass = 0; pass < 2; pass++) {
    const toZero = [];
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const idx = y * width + x;
        const o = idx * 4;
        if (out[o + 3] === 0) continue;
        const nearBg =
          out[(idx - 1) * 4 + 3] === 0 ||
          out[(idx + 1) * 4 + 3] === 0 ||
          out[(idx - width) * 4 + 3] === 0 ||
          out[(idx + width) * 4 + 3] === 0;
        if (!nearBg) continue;

        const r = out[o], g = out[o + 1], b = out[o + 2];
        if (isSoftMagentaFringe(r, g, b)) {
          // Bright pink/lavender bleed -> drop completely
          if (Math.min(r, b) > 125 && g < 115) {
            toZero.push(idx);
          } else {
            // Dark warm-brown outline tinted slightly purple -> despill toward warm outline
            const avg = Math.round((r + b) * 0.25 + g * 0.5);
            out[o] = Math.min(r, avg + 18);
            out[o + 1] = Math.max(g, avg - 4);
            out[o + 2] = Math.min(b, avg);
          }
        }
      }
    }
    for (const idx of toZero) {
      out[idx * 4 + 3] = 0;
    }
  }

  // 3. Remove tiny isolated floating specks (< 24 px)
  const visited = new Uint8Array(total);
  const compBuf = [];
  for (let i = 0; i < total; i++) {
    if (visited[i] || out[i * 4 + 3] === 0) continue;
    compBuf.length = 0;
    let qh = 0;
    compBuf.push(i);
    visited[i] = 1;
    while (qh < compBuf.length) {
      const cur = compBuf[qh++];
      const cx = cur % width;
      const cy = (cur - cx) / width;
      if (cx > 0 && !visited[cur - 1] && out[(cur - 1) * 4 + 3] > 0) {
        visited[cur - 1] = 1;
        compBuf.push(cur - 1);
      }
      if (cx < width - 1 && !visited[cur + 1] && out[(cur + 1) * 4 + 3] > 0) {
        visited[cur + 1] = 1;
        compBuf.push(cur + 1);
      }
      if (cy > 0 && !visited[cur - width] && out[(cur - width) * 4 + 3] > 0) {
        visited[cur - width] = 1;
        compBuf.push(cur - width);
      }
      if (cy < height - 1 && !visited[cur + width] && out[(cur + width) * 4 + 3] > 0) {
        visited[cur + width] = 1;
        compBuf.push(cur + width);
      }
    }
    if (compBuf.length < 36) {
      for (const idx of compBuf) out[idx * 4 + 3] = 0;
    }
  }

  return { width, height, data: out };
}

/**
 * Find exact low-density gutter split coordinates near nominal uniform grid splits
 * so sprites shifted slightly off grid never get clipped!
 */
function findGridSplits(img, count, axis) {
  const size = axis === 'x' ? img.width : img.height;
  const other = axis === 'x' ? img.height : img.width;
  const density = new Int32Array(size);

  for (let a = 0; a < size; a++) {
    let cnt = 0;
    for (let b = 0; b < other; b++) {
      const idx = axis === 'x' ? b * img.width + a : a * img.width + b;
      if (img.data[idx * 4 + 3] > 128) cnt++;
    }
    density[a] = cnt;
  }

  const splits = [0];
  const step = size / count;
  const searchRadius = Math.floor(step * 0.16);

  for (let i = 1; i < count; i++) {
    const nominal = Math.round(step * i);
    const lo = Math.max(splits[i - 1] + 10, nominal - searchRadius);
    const hi = Math.min(size - 10, nominal + searchRadius);
    let bestPos = nominal;
    let bestScore = Infinity;
    for (let p = lo; p <= hi; p++) {
      // Favor 0 density and proximity to nominal
      const score = density[p] * 100 + Math.abs(p - nominal) * 0.5;
      if (score < bestScore) {
        bestScore = score;
        bestPos = p;
      }
    }
    splits.push(bestPos);
  }
  splits.push(size);
  return splits;
}

function cropTight(img, x0, y0, x1, y1, filterSmallComponents = false) {
  const cw = x1 - x0;
  const ch = y1 - y0;
  let cellData = null;

  if (filterSmallComponents) {
    // Strip tiny neighbor edge bleeds (< 2% of largest component in this cell)
    const total = cw * ch;
    const mask = new Uint8Array(total);
    for (let y = 0; y < ch; y++) {
      for (let x = 0; x < cw; x++) {
        if (img.data[((y0 + y) * img.width + (x0 + x)) * 4 + 3] > 128) mask[y * cw + x] = 1;
      }
    }
    const visited = new Uint8Array(total);
    const comps = [];
    for (let i = 0; i < total; i++) {
      if (!mask[i] || visited[i]) continue;
      const comp = [i];
      visited[i] = 1;
      let qh = 0;
      while (qh < comp.length) {
        const cur = comp[qh++];
        const cx = cur % cw;
        const cy = (cur - cx) / cw;
        if (cx > 0 && mask[cur - 1] && !visited[cur - 1]) { visited[cur - 1] = 1; comp.push(cur - 1); }
        if (cx < cw - 1 && mask[cur + 1] && !visited[cur + 1]) { visited[cur + 1] = 1; comp.push(cur + 1); }
        if (cy > 0 && mask[cur - cw] && !visited[cur - cw]) { visited[cur - cw] = 1; comp.push(cur - cw); }
        if (cy < ch - 1 && mask[cur + cw] && !visited[cur + cw]) { visited[cur + cw] = 1; comp.push(cur + cw); }
      }
      comps.push(comp);
    }
    let maxLen = 0;
    for (const c of comps) if (c.length > maxLen) maxLen = c.length;
    const keepMask = new Uint8Array(total);
    for (const c of comps) {
      if (c.length >= Math.max(40, maxLen * 0.02)) {
        for (const idx of c) keepMask[idx] = 1;
      }
    }
    cellData = keepMask;
  }

  let minX = x1, minY = y1, maxX = x0 - 1, maxY = y0 - 1;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const ok = cellData
        ? cellData[(y - y0) * cw + (x - x0)] === 1
        : img.data[(y * img.width + x) * 4 + 3] > 128;
      if (ok) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) {
    return { width: 1, height: 1, data: new Uint8Array(4) };
  }
  const w = maxX - minX + 1;
  const h = maxY - minY + 1;
  const data = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const srcX = minX + x;
      const srcY = minY + y;
      if (cellData && !cellData[(srcY - y0) * cw + (srcX - x0)]) continue;
      const src = (srcY * img.width + srcX) * 4;
      const dst = (y * w + x) * 4;
      data[dst] = img.data[src];
      data[dst + 1] = img.data[src + 1];
      data[dst + 2] = img.data[src + 2];
      data[dst + 3] = img.data[src + 3];
    }
  }
  return { width: w, height: h, data };
}

/**
 * Crisp pixel-art area-averaging downscale with alpha threshold so silhouettes remain razor sharp
 * (no blurry semi-transparent edges) while preserving smooth pixel shading!
 */
function resizeCrisp(sprite, targetW, targetH) {
  const out = new Uint8Array(targetW * targetH * 4);
  const scaleX = sprite.width / targetW;
  const scaleY = sprite.height / targetH;

  for (let ty = 0; ty < targetH; ty++) {
    const sy0 = Math.floor(ty * scaleY);
    const sy1 = Math.max(sy0 + 1, Math.floor((ty + 1) * scaleY));
    for (let tx = 0; tx < targetW; tx++) {
      const sx0 = Math.floor(tx * scaleX);
      const sx1 = Math.max(sx0 + 1, Math.floor((tx + 1) * scaleX));

      let rSum = 0, gSum = 0, bSum = 0, opaqueCount = 0, totalCount = 0;
      for (let sy = sy0; sy < sy1 && sy < sprite.height; sy++) {
        for (let sx = sx0; sx < sx1 && sx < sprite.width; sx++) {
          totalCount++;
          const o = (sy * sprite.width + sx) * 4;
          if (sprite.data[o + 3] > 128) {
            rSum += sprite.data[o];
            gSum += sprite.data[o + 1];
            bSum += sprite.data[o + 2];
            opaqueCount++;
          }
        }
      }

      const dst = (ty * targetW + tx) * 4;
      if (opaqueCount > 0 && opaqueCount >= totalCount * 0.42) {
        out[dst] = Math.round(rSum / opaqueCount);
        out[dst + 1] = Math.round(gSum / opaqueCount);
        out[dst + 2] = Math.round(bSum / opaqueCount);
        out[dst + 3] = 255;
      } else {
        out[dst + 3] = 0;
      }
    }
  }
  return { width: targetW, height: targetH, data: out };
}

function flipHorizontal(sprite) {
  const out = new Uint8Array(sprite.width * sprite.height * 4);
  for (let y = 0; y < sprite.height; y++) {
    for (let x = 0; x < sprite.width; x++) {
      const src = (y * sprite.width + (sprite.width - 1 - x)) * 4;
      const dst = (y * sprite.width + x) * 4;
      out[dst] = sprite.data[src];
      out[dst + 1] = sprite.data[src + 1];
      out[dst + 2] = sprite.data[src + 2];
      out[dst + 3] = sprite.data[src + 3];
    }
  }
  return { width: sprite.width, height: sprite.height, data: out };
}

function blit(dstBuf, dstW, dstH, sprite, destX, destY) {
  for (let y = 0; y < sprite.height; y++) {
    const dy = destY + y;
    if (dy < 0 || dy >= dstH) continue;
    for (let x = 0; x < sprite.width; x++) {
      const dx = destX + x;
      if (dx < 0 || dx >= dstW) continue;
      const s = (y * sprite.width + x) * 4;
      if (sprite.data[s + 3] === 0) continue;
      const d = (dy * dstW + dx) * 4;
      dstBuf[d] = sprite.data[s];
      dstBuf[d + 1] = sprite.data[s + 1];
      dstBuf[d + 2] = sprite.data[s + 2];
      dstBuf[d + 3] = sprite.data[s + 3];
    }
  }
}

function processCharacter(name, walkPath, posesPath) {
  console.log(`Processing character: ${name}...`);
  const walkRaw = chromaKeyCutout(loadImage(walkPath));
  const xSplits = findGridSplits(walkRaw, 4, 'x');
  const ySplits = findGridSplits(walkRaw, 5, 'y');

  // 5 canonical rows: S (0), SE (1), E (2), NE (3), N (4)
  const canonicalRows = [];
  let maxRawH = 1;
  for (let r = 0; r < 5; r++) {
    const row = [];
    for (let c = 0; c < 4; c++) {
      const cell = cropTight(walkRaw, xSplits[c], ySplits[r], xSplits[c + 1], ySplits[r + 1]);
      if (cell.height > maxRawH) maxRawH = cell.height;
      row.push(cell);
    }
    canonicalRows.push(row);
  }

  // Target cell: 64x80 with consistent standing height (~66px) and bottom-center footY anchor at y=76
  const CELL_W = 64;
  const CELL_H = 80;
  const TARGET_STAND_H = 66;
  const FOOT_Y = 76;

  // Build full 8-direction sheet: S, SW, W, NW, N, NE, E, SE (8 rows x 4 cols)
  // Note: audited raw sheets have canonicalRows[1..3] facing viewer-left (SW, W, NW),
  // so flipping produces crisp viewer-right directions (SE, E, NE)!
  const dirRows = [
    canonicalRows[0],                                 // S
    canonicalRows[1],                                 // SW
    canonicalRows[2],                                 // W
    canonicalRows[3],                                 // NW
    canonicalRows[4],                                 // N
    canonicalRows[3].map(flipHorizontal),             // NE (mirror NW)
    canonicalRows[2].map(flipHorizontal),             // E  (mirror W)
    canonicalRows[1].map(flipHorizontal),             // SE (mirror SW)
  ];

  const sheetW = CELL_W * 4;
  const sheetH = CELL_H * 8;
  const sheetBuf = new Uint8Array(sheetW * sheetH * 4);

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 4; c++) {
      const raw = dirRows[r][c];
      const scale = TARGET_STAND_H / maxRawH;
      const tw = Math.max(12, Math.min(CELL_W - 2, Math.round(raw.width * scale)));
      const th = Math.max(16, Math.min(CELL_H - 4, Math.round(raw.height * scale)));
      const resized = resizeCrisp(raw, tw, th);
      const dx = c * CELL_W + Math.floor((CELL_W - tw) / 2);
      const dy = r * CELL_H + (FOOT_Y - th);
      blit(sheetBuf, sheetW, sheetH, resized, dx, dy);
    }
  }
  savePng(path.join(OUT_DIR, `char_${name}_walk.png`), sheetW, sheetH, sheetBuf);

  // Process 2x2 Poses sheet -> [sit_SE, sit_SW, sit_S, sit_NE, sit_NW, sleep] (6 cols x 1 row of 72x80)
  const poseRaw = chromaKeyCutout(loadImage(posesPath));
  const pxSplits = findGridSplits(poseRaw, 2, 'x');
  const pySplits = findGridSplits(poseRaw, 2, 'y');

  const sitSE = cropTight(poseRaw, pxSplits[0], pySplits[0], pxSplits[1], pySplits[1]);
  const sitS = cropTight(poseRaw, pxSplits[1], pySplits[0], pxSplits[2], pySplits[1]);
  const sitNE = cropTight(poseRaw, pxSplits[0], pySplits[1], pxSplits[1], pySplits[2]);
  const sleep = cropTight(poseRaw, pxSplits[1], pySplits[1], pxSplits[2], pySplits[2]);

  const POSE_CELL_W = 80;
  const POSE_CELL_H = 80;
  const sitRefH = Math.max(sitSE.height, sitS.height, sitNE.height);
  const sitScale = 58 / sitRefH; // sitting height is ~88% of standing height
  const sleepScale = 56 / Math.max(sleep.width, sleep.height);

  const poseSprites = [
    { sp: sitSE, scale: sitScale, mode: 'sit' },
    { sp: flipHorizontal(sitSE), scale: sitScale, mode: 'sit' },
    { sp: sitS, scale: sitScale, mode: 'sit' },
    { sp: sitNE, scale: sitScale, mode: 'sit' },
    { sp: flipHorizontal(sitNE), scale: sitScale, mode: 'sit' },
    { sp: sleep, scale: sleepScale, mode: 'sleep' },
  ];

  const poseSheetW = POSE_CELL_W * poseSprites.length;
  const poseSheetH = POSE_CELL_H;
  const poseBuf = new Uint8Array(poseSheetW * poseSheetH * 4);

  poseSprites.forEach((entry, idx) => {
    const tw = Math.max(16, Math.min(POSE_CELL_W - 4, Math.round(entry.sp.width * entry.scale)));
    const th = Math.max(16, Math.min(POSE_CELL_H - 4, Math.round(entry.sp.height * entry.scale)));
    const resized = resizeCrisp(entry.sp, tw, th);
    const dx = idx * POSE_CELL_W + Math.floor((POSE_CELL_W - tw) / 2);
    const dy =
      entry.mode === 'sleep'
        ? Math.floor((POSE_CELL_H - th) / 2)
        : FOOT_Y - th;
    blit(poseBuf, poseSheetW, poseSheetH, resized, dx, dy);
  });
  savePng(path.join(OUT_DIR, `char_${name}_poses.png`), poseSheetW, poseSheetH, poseBuf);

  return {
    walkFile: `sprites/char_${name}_walk.png`,
    posesFile: `sprites/char_${name}_poses.png`,
    cellW: CELL_W,
    cellH: CELL_H,
    poseCellW: POSE_CELL_W,
    poseCellH: POSE_CELL_H,
    footY: FOOT_Y,
  };
}

function processFurniturePack(filePath, gridSpec) {
  console.log(`Processing furniture pack: ${path.basename(filePath)}...`);
  const cut = chromaKeyCutout(loadImage(filePath));
  const xSplits = findGridSplits(cut, 3, 'x');
  const ySplits = findGridSplits(cut, 2, 'y');
  const results = {};

  for (const item of gridSpec) {
    const cell = cropTight(cut, xSplits[item.col], ySplits[item.row], xSplits[item.col + 1], ySplits[item.row + 1], true);
    const scale = item.targetH / cell.height;
    const tw = Math.max(16, Math.round(cell.width * scale));
    const th = item.targetH;
    const resized = resizeCrisp(cell, tw, th);

    // Pad 2px clean border
    const outW = tw + 4;
    const outH = th + 4;
    const outBuf = new Uint8Array(outW * outH * 4);
    blit(outBuf, outW, outH, resized, 2, 2);

    const relPath = `sprites/furniture/${item.key}.png`;
    savePng(path.join(OUT_DIR, 'furniture', `${item.key}.png`), outW, outH, outBuf);
    results[item.key] = {
      file: relPath,
      width: outW,
      height: outH,
      anchorX: Math.round(outW * (item.anchorXRatio ?? 0.5)),
      anchorY: Math.round(outH * (item.anchorYRatio ?? 0.88)),
    };
  }
  return results;
}

function main() {
  const manifest = {
    characters: {},
    furniture: {},
  };

  manifest.characters.milo = processCharacter(
    'milo',
    path.join(RAW_DIR, 'milo_walk.jpg'),
    path.join(RAW_DIR, 'milo_poses.jpg')
  );
  manifest.characters.lin = processCharacter(
    'lin',
    path.join(RAW_DIR, 'lin_walk.jpg'),
    path.join(RAW_DIR, 'lin_poses.jpg')
  );

  Object.assign(
    manifest.furniture,
    processFurniturePack(path.join(RAW_DIR, 'furn_living.jpg'), [
      { key: 'sofa', row: 0, col: 0, targetH: 112, anchorYRatio: 0.80 },
      { key: 'coffee_table', row: 0, col: 1, targetH: 66, anchorYRatio: 0.78 },
      { key: 'bookshelf', row: 0, col: 2, targetH: 148, anchorYRatio: 0.88 },
      { key: 'radio', row: 1, col: 0, targetH: 92, anchorYRatio: 0.85 },
      { key: 'plant_monstera', row: 1, col: 1, targetH: 102, anchorYRatio: 0.88 },
      { key: 'floor_lamp', row: 1, col: 2, targetH: 132, anchorYRatio: 0.90 },
    ]),
    processFurniturePack(path.join(RAW_DIR, 'furn_kitchen_pet.jpg'), [
      { key: 'fridge', row: 0, col: 0, targetH: 142, anchorYRatio: 0.87 },
      { key: 'kitchen_counter', row: 0, col: 1, targetH: 108, anchorYRatio: 0.82 },
      { key: 'dining_table', row: 0, col: 2, targetH: 94, anchorYRatio: 0.78 },
      { key: 'chair', row: 1, col: 0, targetH: 74, anchorYRatio: 0.84 },
      { key: 'cat', row: 1, col: 1, targetH: 58, anchorYRatio: 0.82 },
      { key: 'stairs', row: 1, col: 2, targetH: 162, anchorYRatio: 0.86 },
    ]),
    processFurniturePack(path.join(RAW_DIR, 'furn_bedroom_balcony.jpg'), [
      { key: 'bed_base', row: 0, col: 0, targetH: 146, anchorYRatio: 0.78 },
      { key: 'bed_blanket', row: 0, col: 1, targetH: 98, anchorYRatio: 0.72 },
      { key: 'nightstand_lamp', row: 0, col: 2, targetH: 82, anchorYRatio: 0.85 },
      { key: 'easel', row: 1, col: 0, targetH: 122, anchorYRatio: 0.88 },
      { key: 'rattan_chair', row: 1, col: 1, targetH: 92, anchorYRatio: 0.84 },
      { key: 'fireplace', row: 1, col: 2, targetH: 148, anchorYRatio: 0.88 },
    ])
  );

  fs.writeFileSync(path.join(OUT_DIR, 'manifest.json'), JSON.stringify(manifest, null, 2));
  console.log('Done! Generated manifest.json with', Object.keys(manifest.furniture).length, 'furniture sprites and 2 characters.');
}

main();
