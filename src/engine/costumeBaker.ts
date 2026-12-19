import type { CharacterId, CostumeId } from '../types';

export interface CostumeDef {
  id: CostumeId;
  name: string;
  tag: string;
  desc: string;
  swatch: [string, string, string];
  top: [number, number, number];
  inner: [number, number, number];
  bottom: [number, number, number];
  shoes: [number, number, number];
  accent: [number, number, number];
  pattern: 'hoodie' | 'knit' | 'academy' | 'pajama' | 'coat' | 'xmas_knit' | 'xmas_cape' | 'bathrobe';
}

export const COSTUME_CATALOG: CostumeDef[] = [
  {
    id: 'casual_hoodie',
    name: '焦糖休闲卫衣',
    tag: '日常',
    desc: '松软焦糖暖橘连帽卫衣 + 丹宁牛仔裤 + 奶油板鞋',
    swatch: ['#e08952', '#4c6788', '#f2e6d5'],
    top: [224, 134, 78],
    inner: [248, 236, 214],
    bottom: [76, 104, 140],
    shoes: [242, 230, 212],
    accent: [252, 240, 218],
    pattern: 'hoodie',
  },
  {
    id: 'knit_cardigan',
    name: '鼠尾草针织开衫',
    tag: '治愈',
    desc: '温柔鼠尾草绿针织开衫 + 奶油内搭 + 暖杏下装',
    swatch: ['#7b9e76', '#f4ead7', '#cfa87a'],
    top: [122, 160, 118],
    inner: [246, 236, 214],
    bottom: [208, 170, 124],
    shoes: [128, 86, 62],
    accent: [238, 224, 196],
    pattern: 'knit',
  },
  {
    id: 'preppy_academy',
    name: '英伦学院风',
    tag: '学院',
    desc: '深藏青小西装 + 暖白衬衫酒红领结 + 暖灰格纹下装',
    swatch: ['#3c4f76', '#b8464c', '#8b8378'],
    top: [62, 82, 122],
    inner: [248, 244, 236],
    bottom: [132, 124, 116],
    shoes: [76, 52, 42],
    accent: [188, 66, 74],
    pattern: 'academy',
  },
  {
    id: 'cozy_pajamas',
    name: '云朵舒适睡衣',
    tag: '居家',
    desc: '云朵浅蓝细条纹居家睡衣套装 + 奶黄毛绒拖鞋',
    swatch: ['#8fbce0', '#dceefb', '#f6d57c'],
    top: [138, 184, 222],
    inner: [228, 242, 252],
    bottom: [124, 170, 210],
    shoes: [244, 212, 124],
    accent: [244, 249, 255],
    pattern: 'pajama',
  },
  {
    id: 'holiday_coat',
    name: '假日酒红大衣',
    tag: '假日',
    desc: '勃艮第酒红毛呢大衣 + 奶油暖围巾 + 焦糖短靴',
    swatch: ['#a8464d', '#f5e6cc', '#574e4a'],
    top: [168, 68, 76],
    inner: [246, 232, 206],
    bottom: [88, 80, 76],
    shoes: [148, 92, 54],
    accent: [245, 228, 194],
    pattern: 'coat',
  },
  {
    id: 'xmas_knit',
    name: '圣诞雪花红毛衣',
    tag: '圣诞限定',
    desc: '复古圣诞深红雪花提花毛衣 + 森林绿下装 + 暖棕雪地靴',
    swatch: ['#c43f46', '#faf0db', '#3d6b4c'],
    top: [194, 60, 68],
    inner: [250, 240, 218],
    bottom: [62, 106, 76],
    shoes: [142, 92, 56],
    accent: [250, 240, 218],
    pattern: 'xmas_knit',
  },
  {
    id: 'xmas_cape',
    name: '雪夜绒边斗篷装',
    tag: '圣诞限定',
    desc: '奶油绒毛领边圣诞斗篷 + 松绿金铃结 + 暖棕格纹裤',
    swatch: ['#b83c44', '#4a7a56', '#f7e9cc'],
    top: [184, 58, 66],
    inner: [72, 122, 84],
    bottom: [116, 86, 66],
    shoes: [122, 62, 50],
    accent: [252, 244, 226],
    pattern: 'xmas_cape',
  },
  {
    id: 'white_bathrobe',
    name: '云朵白色浴袍',
    tag: '4F 汤屋',
    desc: '松软纯白棉质浴袍 + 浅米色腰带 + 奶油居家拖鞋',
    swatch: ['#faf7f2', '#e4d5be', '#f0e6d2'],
    top: [248, 245, 238],
    inner: [232, 222, 206],
    bottom: [244, 240, 232],
    shoes: [228, 212, 186],
    accent: [216, 198, 170],
    pattern: 'bathrobe',
  },
];

export function getCostumeDef(id: CostumeId): CostumeDef {
  return COSTUME_CATALOG.find((c) => c.id === id) ?? COSTUME_CATALOG[0];
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

/**
 * Tint a source pixel cleanly onto a target RGB color while preserving its original pixel-art shading/value.
 */
function applyShadedColor(
  srcLum: number,
  refLum: number,
  target: [number, number, number]
): [number, number, number] {
  // Ratio keeps original highlight & shadow creases razor crisp!
  const ratio = Math.max(0.55, Math.min(1.28, srcLum / Math.max(40, refLum)));
  return [
    clampByte(target[0] * ratio),
    clampByte(target[1] * ratio),
    clampByte(target[2] * ratio),
  ];
}

function isDarkOutline(r: number, g: number, b: number): boolean {
  const lum = 0.299 * r + 0.587 * g + 0.114 * b;
  return lum < 86;
}

function isSkinPixel(r: number, g: number, b: number): boolean {
  return r > 225 && g > 165 && g < 220 && b > 125 && b < 185 && r - b > 68;
}

export class CostumeSpriteBaker {
  private cache = new Map<string, HTMLCanvasElement>();

  public getSheet(
    character: CharacterId,
    costume: CostumeId,
    kind: 'walk' | 'poses',
    sourceImg: HTMLImageElement
  ): HTMLCanvasElement {
    const key = `${character}:${costume}:${kind}`;
    const existing = this.cache.get(key);
    if (existing) return existing;

    const canvas = document.createElement('canvas');
    canvas.width = sourceImg.naturalWidth || sourceImg.width;
    canvas.height = sourceImg.naturalHeight || sourceImg.height;
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sourceImg, 0, 0);

    const def = getCostumeDef(costume);
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const data = imgData.data;

    const cellW = kind === 'walk' ? 64 : 80;
    const cellH = 80;
    const cols = Math.floor(canvas.width / cellW);
    const rows = Math.floor(canvas.height / cellH);

    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const isSleepCell = kind === 'poses' && col === 5;
        const isSitCell = kind === 'poses' && col < 5;

        for (let ly = 0; ly < cellH; ly++) {
          for (let lx = 0; lx < cellW; lx++) {
            const gx = col * cellW + lx;
            const gy = row * cellH + ly;
            const idx = (gy * canvas.width + gx) * 4;
            if (data[idx + 3] < 128) continue;

            const r = data[idx];
            const g = data[idx + 1];
            const b = data[idx + 2];

            // Always preserve dark crisp pixel outlines (#3a241b)
            if (isDarkOutline(r, g, b)) continue;

            // Determine anatomical garment zone (head/hair stays 100% untouched!)
            let zone: 'head' | 'top' | 'inner' | 'bottom' | 'shoes' = 'head';

            if (isSleepCell) {
              // Diagonal sleeping pose: head upper-left (lx + ly < 70), torso (70..89), legs (89..106), feet (>=106)
              const diag = lx + ly;
              if (diag < 70) zone = 'head';
              else if (diag < 89) zone = 'top';
              else if (diag < 105) zone = 'bottom';
              else zone = 'shoes';
            } else {
              const neckY = isSitCell ? 46 : 41;
              const waistY = isSitCell ? 61 : character === 'lin' ? 57 : 60;
              const shoeY = isSitCell ? 71 : 70;

              if (ly < neckY) {
                zone = 'head';
              } else if (ly < waistY) {
                // Keep outer hand skin pixels peach!
                if ((lx < 23 || lx > cellW - 23) && isSkinPixel(r, g, b)) {
                  zone = 'head';
                } else if (
                  character === 'lin' &&
                  r > 215 &&
                  g > 200 &&
                  b > 165 &&
                  Math.abs(lx - cellW * 0.5) < 7
                ) {
                  zone = 'inner';
                } else if (
                  character === 'milo' &&
                  ly <= neckY + 4 &&
                  Math.abs(lx - cellW * 0.5) < 5
                ) {
                  zone = 'inner';
                } else {
                  zone = 'top';
                }
              } else if (ly < shoeY) {
                zone = 'bottom';
              } else {
                zone = 'shoes';
              }
            }

            if (zone === 'head') continue;

            const lum = 0.299 * r + 0.587 * g + 0.114 * b;
            const refLum =
              zone === 'top'
                ? character === 'lin'
                  ? 142
                  : 214
                : zone === 'inner'
                  ? 226
                  : zone === 'bottom'
                    ? character === 'lin'
                      ? 192
                      : 136
                    : 185;

            let target = def.top;
            if (zone === 'inner') target = def.inner;
            else if (zone === 'bottom') target = def.bottom;
            else if (zone === 'shoes') target = def.shoes;

            // Signature crisp pixel details per outfit!
            const cx = Math.abs(lx - cellW * 0.5);
            if (!isSleepCell) {
              const neckY = isSitCell ? 46 : 41;
              if (def.pattern === 'pajama' && (zone === 'top' || zone === 'bottom')) {
                // Soft vertical cloud stripes
                if (lx % 4 === 0) target = def.accent;
              } else if (def.pattern === 'academy') {
                if (zone === 'top' && ly <= neckY + 5 && cx <= 3) {
                  // Crisp burgundy necktie / bow accent at collar
                  target = def.accent;
                } else if (zone === 'top' && ly <= neckY + 8 && cx <= 5) {
                  target = def.inner;
                } else if (zone === 'bottom' && (lx % 5 === 0 || ly % 4 === 0)) {
                  // Subtle academic plaid weave
                  target = [96, 90, 86];
                }
              } else if (def.pattern === 'coat') {
                if (zone === 'top' && ly <= neckY + 4 && cx <= 9) {
                  // Cozy cream holiday scarf wrapped at neckline!
                  target = def.accent;
                } else if (zone === 'top' && cx <= 1 && ly > neckY + 5 && (ly - neckY) % 4 === 0) {
                  // Warm gold coat buttons
                  target = [238, 198, 108];
                }
              } else if (def.pattern === 'hoodie') {
                if (zone === 'top' && ly >= neckY + 1 && ly <= neckY + 6 && (cx === 3 || cx === 4)) {
                  // Cream hoodie drawstrings
                  target = def.accent;
                }
              } else if (def.pattern === 'knit') {
                if (zone === 'top' && cx <= 3 && ly > neckY + 1) {
                  // Open cardigan cream inner placket
                  target = def.inner;
                }
              } else if (def.pattern === 'xmas_knit') {
                if (zone === 'top' && ly <= neckY + 3 && cx <= 8) {
                  // Cozy cream fleece collar trim
                  target = def.accent;
                } else if (
                  zone === 'top' &&
                  ly >= neckY + 6 &&
                  ly <= neckY + 10 &&
                  (lx + ly) % 3 === 0
                ) {
                  // Crisp Nordic snowflake knit jacquard band!
                  target = def.accent;
                }
              } else if (def.pattern === 'xmas_cape') {
                if (zone === 'top' && (ly <= neckY + 3 || ly >= neckY + 13)) {
                  // Fluffy snow-white cape fur trim top & bottom hem!
                  target = def.accent;
                } else if (zone === 'top' && ly <= neckY + 7 && cx <= 3) {
                  // Pine-green ribbon bow with tiny gold bell at center
                  target = ly === neckY + 5 && cx <= 1 ? [246, 206, 98] : def.inner;
                }
              } else if (def.pattern === 'bathrobe') {
                if (zone === 'top' && ly >= neckY && ly <= neckY + 6 && cx <= 3) {
                  // Fluffy V-neck spa bathrobe lapel collar
                  target = def.inner;
                } else if (zone === 'top' && ly >= neckY + 11 && ly <= neckY + 13) {
                  // Soft oatmeal waist sash belt
                  target = def.accent;
                } else if (zone === 'bottom' && cx <= 1 && ly % 2 === 0) {
                  // Subtle vertical robe fold seam
                  target = def.inner;
                }
              }
            } else if (def.pattern === 'pajama' && (zone === 'top' || zone === 'bottom')) {
              if ((lx - ly + 120) % 4 === 0) target = def.accent;
            }

            const [nr, ng, nb] = applyShadedColor(lum, refLum, target);
            data[idx] = nr;
            data[idx + 1] = ng;
            data[idx + 2] = nb;
          }
        }
      }
    }

    ctx.putImageData(imgData, 0, 0);
    this.cache.set(key, canvas);
    return canvas;
  }
}
