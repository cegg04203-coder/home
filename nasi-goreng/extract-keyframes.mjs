import fs from 'node:fs';
import path from 'node:path';

const htmlPath = path.resolve('mvp.html');
const outDir = path.resolve('keyframes');
fs.mkdirSync(outDir, { recursive: true });

const html = fs.readFileSync(htmlPath, 'utf8');
const match = html.match(/const\s+FRAME_SOURCES\s*=\s*\[([\s\S]*?)\];/);
if (!match) {
  throw new Error('FRAME_SOURCES array not found in mvp.html');
}

const regex = /data:image\/(jpeg|jpg|png|webp);base64,([A-Za-z0-9+/=\s]+)/g;
let m;
let idx = 0;
while ((m = regex.exec(match[1])) !== null) {
  idx++;
  const b64 = m[2].replace(/\s+/g, '');
  const buf = Buffer.from(b64, 'base64');
  const filename = String(idx).padStart(2, '0') + '.jpg';
  const outPath = path.join(outDir, filename);
  fs.writeFileSync(outPath, buf);

  // Parse JPEG SOF0/SOF2 dimensions
  let w = 0, h = 0;
  for (let i = 0; i < buf.length - 9; i++) {
    if (buf[i] === 0xFF && (buf[i + 1] === 0xC0 || buf[i + 1] === 0xC2)) {
      h = (buf[i + 5] << 8) | buf[i + 6];
      w = (buf[i + 7] << 8) | buf[i + 8];
      break;
    }
  }
  console.log(`${filename}: ${buf.length} bytes (${w}x${h})`);
}

if (idx !== 6) {
  throw new Error(`Expected 6 keyframes, extracted ${idx}`);
}

// Also print non-base64 lines between FRAME_SOURCES and COPY
const after = html.slice(html.indexOf('];', match.index) + 2, html.indexOf('docTitle:'));
console.log('--- BETWEEN FRAME_SOURCES AND COPY ---');
console.log(after.trim());
