import type { CharacterId, TimeOfDay, WeatherType } from '../types';

export type FishRarity = 1 | 2 | 3;
export type FishRarityTier = 'E' | 'D' | 'C' | 'B' | 'A' | 'S' | 'SR' | 'SSR';

export const FISH_RARITY_TIERS: readonly FishRarityTier[] = [
  'E',
  'D',
  'C',
  'B',
  'A',
  'S',
  'SR',
  'SSR',
] as const;

export interface FishTierMeta {
  tier: FishRarityTier;
  label: string;
  labelId: string;
  color: string;
  bg: string;
  border: string;
  numericRank: FishRarity;
  dropLabel: string;
}

export const FISH_TIER_WEIGHTS: Record<FishRarityTier, number> = {
  E: 12,
  D: 16,
  C: 16,
  B: 16,
  A: 14,
  S: 11,
  SR: 9,
  SSR: 6,
};

export const FISH_PITY_THRESHOLD = 8;

export const CUTE_UP_FISH_IDS: ReadonlySet<string> = new Set([
  'hermit_crab',
  'chubby_puffer',
  'pink_sea_bunny',
  'chubby_starfish',
  'baby_turtle',
  'spotted_eel',
  'pearl_clam',
  'sunny_clownfish',
  'lucky_gold_crab',
  'rainbow_seahorse',
  'glow_jelly',
  'round_octopus',
  'starry_baby_whale',
  'crowned_hermit',
  'twin_coral_seahorse',
  'moon_jelly_queen',
  'glazed_sea_dragon',
]);

export const FISH_RARITY_META: Record<FishRarityTier, FishTierMeta> = {
  E: {
    tier: 'E',
    label: 'E · 常见小鱼',
    labelId: 'E · Umum',
    color: '#5c677d',
    bg: '#eef1f6',
    border: '#b8c2d1',
    numericRank: 1,
    dropLabel: '12%',
  },
  D: {
    tier: 'D',
    label: 'D · 浅水常客',
    labelId: 'D · Dangkal',
    color: '#2d6a4f',
    bg: '#e5f7ee',
    border: '#74c69d',
    numericRank: 1,
    dropLabel: '16%',
  },
  C: {
    tier: 'C',
    label: 'C · 溪畔良鱼',
    labelId: 'C · Bagus',
    color: '#1d5fa7',
    bg: '#e3f1ff',
    border: '#6ea8fe',
    numericRank: 1,
    dropLabel: '16%',
  },
  B: {
    tier: 'B',
    label: 'B · 珍稀渔获',
    labelId: 'B · Langka',
    color: '#6b3fa0',
    bg: '#f2e8ff',
    border: '#b185db',
    numericRank: 2,
    dropLabel: '16%',
  },
  A: {
    tier: 'A',
    label: 'A · 精致名鱼',
    labelId: 'A · Istimewa',
    color: '#b51763',
    bg: '#ffe8f3',
    border: '#f075ab',
    numericRank: 2,
    dropLabel: '14%',
  },
  S: {
    tier: 'S',
    label: 'S · 湖畔秘宝',
    labelId: 'S · Super',
    color: '#b8620a',
    bg: '#fff3d6',
    border: '#f4a261',
    numericRank: 2,
    dropLabel: '11%',
  },
  SR: {
    tier: 'SR',
    label: 'SR · 史诗巨物',
    labelId: 'SR · Epik',
    color: '#c1292e',
    bg: '#ffe5dc',
    border: '#ff6b4a',
    numericRank: 3,
    dropLabel: '9%',
  },
  SSR: {
    tier: 'SSR',
    label: 'SSR · 传说幻鱼',
    labelId: 'SSR · Legenda',
    color: '#8a5200',
    bg: '#fff4bd',
    border: '#ffd000',
    numericRank: 3,
    dropLabel: '6%',
  },
};

export type PixelFishShape =
  | 'classic'
  | 'slender'
  | 'round'
  | 'koi'
  | 'puffer'
  | 'shrimp'
  | 'crab'
  | 'jelly'
  | 'shark'
  | 'dragon'
  | 'mola'
  | 'seahorse'
  | 'hermit'
  | 'seabunny'
  | 'starfish'
  | 'turtle'
  | 'eel'
  | 'shell'
  | 'octopus'
  | 'whale'
  | 'crowned_hermit'
  | 'twin_seahorse'
  | 'jelly_queen'
  | 'seadragon';

export interface FishSpecies {
  id: string;
  icon: string;
  name: string;
  /** Bahasa Indonesia fun name */
  nameId: string;
  tier: FishRarityTier;
  /** Legacy 1|2|3 numeric rank for multiplayer packet compatibility */
  rarity: FishRarity;
  basePrice: number;
  minCm: number;
  maxCm: number;
  desc: string;
  conditionHint: string;
  weight: number;
  shape: PixelFishShape;
  /** [bodyMain, accent/stripe, fin/tail] */
  colors: [string, string, string];
  timePref?: TimeOfDay[];
  weatherPref?: WeatherType[];
}

export const FISH_SPECIES: FishSpecies[] = [
  // ==================== E 级 · 常见小鱼 (5) ====================
  {
    id: 'crucian',
    icon: '🐠',
    name: '银鳞小鲫鱼',
    nameId: 'Ikan Mujair Kecil',
    tier: 'E',
    rarity: 1,
    basePrice: 10,
    minCm: 12,
    maxCm: 25,
    desc: '圆滚滚的湖边常客，吐了一串晶莹小泡泡～',
    conditionHint: '全时段 · 轻松常见',
    weight: 64,
    shape: 'classic',
    colors: ['#c0cbd6', '#eef4fa', '#8d9fb0'],
  },
  {
    id: 'minnow',
    icon: '🐟',
    name: '溪流小鲦鱼',
    nameId: 'Ikan Wader',
    tier: 'E',
    rarity: 1,
    basePrice: 10,
    minCm: 8,
    maxCm: 16,
    desc: '成群游在木栈桥桩影下，游动时像一道银色闪电。',
    conditionHint: '全时段 · 浅水常见',
    weight: 62,
    shape: 'slender',
    colors: ['#9fb6c8', '#dce9f2', '#6d8aa0'],
  },
  {
    id: 'shrimp',
    icon: '🦐',
    name: '晶莹河虾',
    nameId: 'Udang Sungai',
    tier: 'E',
    rarity: 1,
    basePrice: 12,
    minCm: 6,
    maxCm: 13,
    desc: '半透明的小河虾，举着两根长须好奇地打量你。',
    conditionHint: '全时段 · 水草边',
    weight: 60,
    shape: 'shrimp',
    colors: ['#f4978e', '#ffdab9', '#e56b6f'],
  },
  {
    id: 'loach',
    icon: '🐍',
    name: '软萌泥鳅',
    nameId: 'Ikan Uceng',
    tier: 'E',
    rarity: 1,
    basePrice: 14,
    minCm: 11,
    maxCm: 22,
    desc: '滑溜溜的小家伙，一上岸就扭成波浪形。',
    conditionHint: '全时段 · 雨天更活跃',
    weight: 56,
    shape: 'slender',
    colors: ['#9c8468', '#d4be9e', '#6f5a44'],
    weatherPref: ['rain'],
  },
  {
    id: 'pond_guppy',
    icon: '🐠',
    name: '彩虹孔雀鱼',
    nameId: 'Ikan Guppy Mini',
    tier: 'E',
    rarity: 1,
    basePrice: 15,
    minCm: 4,
    maxCm: 8,
    desc: '扇子一样的小尾巴闪着蓝橘光彩，迷你又治愈！',
    conditionHint: '白天 · 栈桥边常见',
    weight: 58,
    shape: 'round',
    colors: ['#72b5e8', '#ff9f68', '#f9c74f'],
    timePref: ['day'],
  },

  // ==================== D 级 · 浅水常客 (5) ====================
  {
    id: 'perch',
    icon: '🐟',
    name: '湖畔小鲈鱼',
    nameId: 'Ikan Kakap Danau',
    tier: 'D',
    rarity: 1,
    basePrice: 22,
    minCm: 18,
    maxCm: 34,
    desc: '背鳍带着漂亮条纹，力气比想象中要大一点点。',
    conditionHint: '白天 / 黄昏常见',
    weight: 48,
    shape: 'classic',
    colors: ['#6b9e78', '#cde3be', '#476e52'],
    timePref: ['day', 'dusk'],
  },
  {
    id: 'catfish',
    icon: '🐟',
    name: '胡须小鲶鱼',
    nameId: 'Ikan Lele Santai',
    tier: 'D',
    rarity: 1,
    basePrice: 24,
    minCm: 22,
    maxCm: 42,
    desc: '慢悠悠躲在木栈桥阴影下的贪吃小家伙。',
    conditionHint: '黄昏 / 夜晚常见',
    weight: 46,
    shape: 'slender',
    colors: ['#636c7a', '#9ea7b8', '#434a54'],
    timePref: ['dusk', 'night'],
  },
  {
    id: 'betta_cupang',
    icon: '🐠',
    name: '绸尾小斗鱼',
    nameId: 'Ikan Cupang',
    tier: 'D',
    rarity: 1,
    basePrice: 28,
    minCm: 5,
    maxCm: 10,
    desc: '尾鳍如绸缎般华丽飘逸的印尼人气小斗鱼！',
    conditionHint: '全时段 · 浅水活跃',
    weight: 46,
    shape: 'round',
    colors: ['#4361ee', '#f72585', '#7209b7'],
  },
  {
    id: 'clownfish_badut',
    icon: '🐠',
    name: '活泼小丑鱼',
    nameId: 'Ikan Badut',
    tier: 'D',
    rarity: 1,
    basePrice: 26,
    minCm: 7,
    maxCm: 14,
    desc: '橙白条纹相间的活泼小可爱，总爱在水草间探头。',
    conditionHint: '白天 / 黄昏活跃',
    weight: 45,
    shape: 'classic',
    colors: ['#ff7b00', '#ffffff', '#2b2d42'],
    timePref: ['day', 'dusk'],
  },
  {
    id: 'mud_crab',
    icon: '🦀',
    name: '椰岸青蟹',
    nameId: 'Kepiting Bakau',
    tier: 'D',
    rarity: 1,
    basePrice: 30,
    minCm: 10,
    maxCm: 20,
    desc: '横着走的小钳子大将，夹住鱼饵就不肯松手！',
    conditionHint: '全时段 · 岸边岩缝',
    weight: 44,
    shape: 'crab',
    colors: ['#d64933', '#f7b267', '#9e2a2b'],
  },
  {
    id: 'hermit_crab',
    icon: '🐚',
    name: '小寄居蟹',
    nameId: 'Kelomang Mini',
    tier: 'D',
    rarity: 1,
    basePrice: 32,
    minCm: 5,
    maxCm: 11,
    desc: '背着螺旋小贝壳害羞地探出两只豆豆眼，轻轻一碰就缩回小房子～',
    conditionHint: '全时段 · 浅滩贝壳堆',
    weight: 45,
    shape: 'hermit',
    colors: ['#e9a87c', '#fff0d6', '#d95d39'],
  },
  {
    id: 'chubby_puffer',
    icon: '🐡',
    name: '气鼓鼓小河豚',
    nameId: 'Buntal Gembul',
    tier: 'D',
    rarity: 1,
    basePrice: 34,
    minCm: 9,
    maxCm: 18,
    desc: '腮帮子圆溜溜的迷你小河豚，上钩后会噗噗吐出小气泡表达抗议！',
    conditionHint: '白天 / 黄昏 · 浅水嬉戏',
    weight: 44,
    shape: 'puffer',
    colors: ['#a8dadc', '#fff8e7', '#f4a261'],
    timePref: ['day', 'dusk'],
  },

  // ==================== C 级 · 溪畔良鱼 (5) ====================
  {
    id: 'puffer',
    icon: '🐡',
    name: '呆萌气球河豚',
    nameId: 'Ikan Buntal',
    tier: 'C',
    rarity: 1,
    basePrice: 45,
    minCm: 14,
    maxCm: 28,
    desc: '一提竿就气鼓鼓地胀成小圆球，太可爱了！',
    conditionHint: '全时段 · 湖面常客',
    weight: 33,
    shape: 'puffer',
    colors: ['#f4c95d', '#fff3c4', '#b88628'],
  },
  {
    id: 'goldfish',
    icon: '🐠',
    name: '红白琉金鱼',
    nameId: 'Ikan Mas Koki',
    tier: 'C',
    rarity: 1,
    basePrice: 48,
    minCm: 15,
    maxCm: 29,
    desc: '飘逸的尾鳍像湖面上落下的晚霞，格外讨喜。',
    conditionHint: '晴天 / 黄昏概率提升',
    weight: 32,
    shape: 'round',
    colors: ['#e63946', '#fff8f0', '#ff9f1c'],
    timePref: ['day', 'dusk'],
  },
  {
    id: 'milkfish_bandeng',
    icon: '🐟',
    name: '银光虱目鱼',
    nameId: 'Ikan Bandeng',
    tier: 'C',
    rarity: 1,
    basePrice: 46,
    minCm: 26,
    maxCm: 50,
    desc: '印尼家常餐桌的鲜香代表，鱼鳞像镜面般闪亮！',
    conditionHint: '白天 · 晴天常见',
    weight: 31,
    shape: 'slender',
    colors: ['#90c2e7', '#f0f8ff', '#457b9d'],
    timePref: ['day'],
  },
  {
    id: 'gourami_gurame',
    icon: '🐟',
    name: '丝足飞船鱼',
    nameId: 'Ikan Gurame',
    tier: 'C',
    rarity: 1,
    basePrice: 52,
    minCm: 24,
    maxCm: 46,
    desc: '慢悠悠摇着长须的印尼招牌淡水大鱼，憨厚又优雅。',
    conditionHint: '全时段 · 温暖湖域',
    weight: 30,
    shape: 'classic',
    colors: ['#a8763e', '#e6ccb2', '#6f4518'],
  },
  {
    id: 'coral_seahorse',
    icon: '🦄',
    name: '珊瑚小海马',
    nameId: 'Kuda Laut Karang',
    tier: 'C',
    rarity: 1,
    basePrice: 55,
    minCm: 8,
    maxCm: 17,
    desc: '卷着小尾巴晃晃悠悠浮上水面，像童话里的小精灵。',
    conditionHint: '晴天 · 白天/黄昏',
    weight: 28,
    shape: 'seahorse',
    colors: ['#ff8fab', '#ffe5ec', '#fb6f92'],
    weatherPref: ['clear'],
  },
  {
    id: 'pink_sea_bunny',
    icon: '🐰',
    name: '粉红海兔',
    nameId: 'Kelinci Laut Pink',
    tier: 'C',
    rarity: 1,
    basePrice: 58,
    minCm: 4,
    maxCm: 9,
    desc: '毛茸茸似棉花糖的粉红小海兔，头顶一对软软兔耳超级治愈！',
    conditionHint: '全时段 · 水草柔波间',
    weight: 30,
    shape: 'seabunny',
    colors: ['#ffb3c6', '#fff0f5', '#ff5d8f'],
  },
  {
    id: 'chubby_starfish',
    icon: '⭐',
    name: '胖胖小海星',
    nameId: 'Bintang Laut Gendut',
    tier: 'C',
    rarity: 1,
    basePrice: 56,
    minCm: 8,
    maxCm: 16,
    desc: '五个小角圆鼓鼓的暖橘色海星，趴在栈桥木桩上晒太阳打盹～',
    conditionHint: '晴天 / 白天概率提升',
    weight: 30,
    shape: 'starfish',
    colors: ['#ff9f68', '#ffe0b5', '#e76f51'],
    timePref: ['day'],
  },

  // ==================== B 级 · 珍稀渔获 (5) ====================
  {
    id: 'koi',
    icon: '🐟',
    name: '湖畔花锦鲤',
    nameId: 'Ikan Koi Taman',
    tier: 'B',
    rarity: 2,
    basePrice: 82,
    minCm: 30,
    maxCm: 58,
    desc: '鳞片在湖光里泛着暖橙金光，幸运值满满！',
    conditionHint: '雨天概率提升',
    weight: 23,
    shape: 'koi',
    colors: ['#f77f00', '#ffffff', '#d62828'],
    weatherPref: ['rain'],
  },
  {
    id: 'rainbow_trout',
    icon: '🐟',
    name: '彩虹鳟鱼',
    nameId: 'Ikan Trout Pelangi',
    tier: 'B',
    rarity: 2,
    basePrice: 86,
    minCm: 28,
    maxCm: 52,
    desc: '鱼身侧面闪耀着淡淡的粉紫虹彩，喜欢清凉湖水。',
    conditionHint: '白天 / 黄昏',
    weight: 22,
    shape: 'slender',
    colors: ['#74a4bc', '#ff9ebb', '#52796f'],
    timePref: ['day', 'dusk'],
  },
  {
    id: 'cherry_salmon',
    icon: '🍣',
    name: '樱花鲑鱼',
    nameId: 'Salmon Sakura',
    tier: 'B',
    rarity: 2,
    basePrice: 90,
    minCm: 32,
    maxCm: 60,
    desc: '带着樱粉光泽的洄游鱼，黄昏时分最容易咬钩。',
    conditionHint: '黄昏概率提升',
    weight: 21,
    shape: 'classic',
    colors: ['#f28482', '#ffd6e0', '#b56576'],
    timePref: ['dusk'],
  },
  {
    id: 'lantern_fish',
    icon: '🏮',
    name: '提灯小鱼',
    nameId: 'Ikan Lentera',
    tier: 'B',
    rarity: 2,
    basePrice: 92,
    minCm: 14,
    maxCm: 26,
    desc: '头顶微微发光的小鱼，像湖底漂浮的小提灯。',
    conditionHint: '夜晚概率大幅提升',
    weight: 21,
    shape: 'round',
    colors: ['#3a506b', '#ffe66d', '#5bc0be'],
    timePref: ['night'],
  },
  {
    id: 'blue_angel',
    icon: '🐠',
    name: '蓝面神仙鱼',
    nameId: 'Ikan Angel Biru',
    tier: 'B',
    rarity: 2,
    basePrice: 95,
    minCm: 18,
    maxCm: 35,
    desc: '宝蓝与金黄交织的热带精灵，游姿优雅灵动。',
    conditionHint: '白天 / 晴天概率提升',
    weight: 20,
    shape: 'round',
    colors: ['#1d4ed8', '#ffd166', '#60a5fa'],
    timePref: ['day'],
    weatherPref: ['clear'],
  },
  {
    id: 'baby_turtle',
    icon: '🐢',
    name: '小海龟',
    nameId: 'Penyu Kecil',
    tier: 'B',
    rarity: 2,
    basePrice: 98,
    minCm: 14,
    maxCm: 28,
    desc: '划着圆圆小脚蹼慢吞吞游来的软萌小海龟，背壳泛着青翠光泽！',
    conditionHint: '晴天 · 白天/黄昏常见',
    weight: 21,
    shape: 'turtle',
    colors: ['#52b788', '#d8f3dc', '#2d6a4f'],
    weatherPref: ['clear'],
  },
  {
    id: 'spotted_eel',
    icon: '🐍',
    name: '斑点花园鳗',
    nameId: 'Belut Taman Polkadot',
    tier: 'B',
    rarity: 2,
    basePrice: 102,
    minCm: 22,
    maxCm: 40,
    desc: '平时爱从沙底探出半截身子左顾右盼，像一根随水摇摆的波点小芽！',
    conditionHint: '全时段 · 细沙湖底',
    weight: 21,
    shape: 'eel',
    colors: ['#fff1d0', '#4a4e69', '#f4a261'],
  },

  // ==================== A 级 · 精致名鱼 (5) ====================
  {
    id: 'datz_tiger',
    icon: '🐟',
    name: '印尼虎鱼',
    nameId: 'Ikan Datz Kalimantan',
    tier: 'A',
    rarity: 2,
    basePrice: 155,
    minCm: 25,
    maxCm: 48,
    desc: '金黄鱼身配粗黑虎纹，加里曼丹极具代表性的观赏霸主！',
    conditionHint: '全时段 · 珍稀名鱼',
    weight: 16,
    shape: 'classic',
    colors: ['#f4b942', '#222222', '#e09f3e'],
  },
  {
    id: 'lionfish_lepu',
    icon: '🐡',
    name: '羽鳍狮子鱼',
    nameId: 'Ikan Lepu Ayam',
    tier: 'A',
    rarity: 2,
    basePrice: 165,
    minCm: 20,
    maxCm: 38,
    desc: '张开华丽羽状鳍条的热带王者，气场全开！',
    conditionHint: '黄昏 / 夜晚活跃',
    weight: 15,
    shape: 'puffer',
    colors: ['#c1121f', '#fdf0d5', '#780000'],
    timePref: ['dusk', 'night'],
  },
  {
    id: 'grouper_kerapu',
    icon: '🐟',
    name: '海岛石斑鱼',
    nameId: 'Ikan Kerapu Karang',
    tier: 'A',
    rarity: 2,
    basePrice: 170,
    minCm: 35,
    maxCm: 75,
    desc: '印尼海岛餐桌的顶级美味，沉稳厚重、体态饱满！',
    conditionHint: '全时段 · 深水名鱼',
    weight: 15,
    shape: 'classic',
    colors: ['#9e4736', '#f4d3b8', '#6b2d23'],
  },
  {
    id: 'discus_royal',
    icon: '🐠',
    name: '七彩神仙鱼',
    nameId: 'Ikan Diskus Pelangi',
    tier: 'A',
    rarity: 2,
    basePrice: 175,
    minCm: 15,
    maxCm: 28,
    desc: '像一枚会游泳的彩绘圆盘，在水中折射宝石光芒。',
    conditionHint: '白天 · 晴天概率提升',
    weight: 14,
    shape: 'round',
    colors: ['#00b4d8', '#ff6b6b', '#ffd166'],
    timePref: ['day'],
  },
  {
    id: 'mandarin_fish',
    icon: '🐠',
    name: '五彩麒麟鱼',
    nameId: 'Ikan Mandarin',
    tier: 'A',
    rarity: 2,
    basePrice: 185,
    minCm: 8,
    maxCm: 15,
    desc: '青蓝与赤橙交织出迷幻花纹，堪称水下艺术品！',
    conditionHint: '黄昏 · 精致稀有',
    weight: 14,
    shape: 'classic',
    colors: ['#0077b6', '#ff8500', '#06d6a0'],
    timePref: ['dusk'],
  },
  {
    id: 'pearl_clam',
    icon: '🦪',
    name: '珍珠小贝壳',
    nameId: 'Kerang Mutiara',
    tier: 'A',
    rarity: 2,
    basePrice: 190,
    minCm: 9,
    maxCm: 16,
    desc: '轻轻张开粉紫扇贝壳，怀里抱着一颗亮晶晶的温润小珍珠！',
    conditionHint: '夜晚 / 晴天概率提升',
    weight: 15,
    shape: 'shell',
    colors: ['#cdb4db', '#fff8fb', '#ffafcc'],
    timePref: ['night'],
  },
  {
    id: 'sunny_clownfish',
    icon: '🐠',
    name: '小丑鱼',
    nameId: 'Ikan Badut Karang',
    tier: 'A',
    rarity: 2,
    basePrice: 188,
    minCm: 8,
    maxCm: 14,
    desc: '圆嘟嘟的珊瑚海葵好朋友，橙白条纹在阳光下闪着甜橘光泽！',
    conditionHint: '白天 · 珊瑚暖流',
    weight: 15,
    shape: 'round',
    colors: ['#ff6d00', '#ffffff', '#ff9e00'],
    timePref: ['day'],
  },

  // ==================== S 级 · 湖畔秘宝 (5) ====================
  {
    id: 'moon_jelly',
    icon: '🪼',
    name: '月光水母',
    nameId: 'Ubur-ubur Bulan',
    tier: 'S',
    rarity: 2,
    basePrice: 310,
    minCm: 20,
    maxCm: 46,
    desc: '在深夜湖心缓缓律动的半透明水母，散发温柔月辉。',
    conditionHint: '夜晚概率大幅提升',
    weight: 10.5,
    shape: 'jelly',
    colors: ['#b8c0ff', '#e7c6ff', '#80ffdb'],
    timePref: ['night'],
  },
  {
    id: 'napoleon_wrasse',
    icon: '🐟',
    name: '苏眉王鱼',
    nameId: 'Ikan Napoleon',
    tier: 'S',
    rarity: 2,
    basePrice: 330,
    minCm: 70,
    maxCm: 145,
    desc: '额头圆润饱满的翡翠蓝大鱼，自带温柔的微笑弧度！',
    conditionHint: '白天 / 晴天秘宝',
    weight: 10,
    shape: 'classic',
    colors: ['#2a9d8f', '#a8f0d8', '#264653'],
  },
  {
    id: 'giant_trevally',
    icon: '🐟',
    name: '银甲巨鲹',
    nameId: 'Ikan Kuwe Gerong',
    tier: 'S',
    rarity: 2,
    basePrice: 340,
    minCm: 65,
    maxCm: 135,
    desc: '热带群岛垂钓者的梦想猎物，银甲熠熠生辉！',
    conditionHint: '全时段 · 秘宝级',
    weight: 9.8,
    shape: 'shark',
    colors: ['#b5c4d4', '#f8fafc', '#5c738a'],
  },
  {
    id: 'frost_sturgeon',
    icon: '❄️',
    name: '霜雪鲟鱼',
    nameId: 'Ikan Sturgeon Salju',
    tier: 'S',
    rarity: 3,
    basePrice: 360,
    minCm: 70,
    maxCm: 126,
    desc: '微凉雪夜浮出深水区的古老大鱼，自带冰晶光泽。',
    conditionHint: '雪天 / 夜晚概率提升',
    weight: 9.5,
    shape: 'slender',
    colors: ['#90e0ef', '#ffffff', '#0096c7'],
    weatherPref: ['snow'],
    timePref: ['night'],
  },
  {
    id: 'yellowfin_tuna',
    icon: '🐟',
    name: '黄鳍金枪鱼',
    nameId: 'Tuna Sirip Kuning',
    tier: 'S',
    rarity: 3,
    basePrice: 380,
    minCm: 95,
    maxCm: 180,
    desc: '流线型金色鱼鳍宛如水下鱼雷，闪耀深海豪光！',
    conditionHint: '全时段 · 湖心秘宝',
    weight: 9.5,
    shape: 'shark',
    colors: ['#2b59c3', '#ffd60a', '#1b2845'],
  },
  {
    id: 'lucky_gold_crab',
    icon: '🦀',
    name: '招财金螃蟹',
    nameId: 'Kepiting Emas Hoki',
    tier: 'S',
    rarity: 2,
    basePrice: 390,
    minCm: 12,
    maxCm: 22,
    desc: '通体金灿灿的福气小螃蟹，挥舞大钳子仿佛在为你招来滚滚好运！',
    conditionHint: '全时段 · 幸运秘宝',
    weight: 10,
    shape: 'crab',
    colors: ['#ffb703', '#fff3b0', '#e63946'],
  },
  {
    id: 'rainbow_seahorse',
    icon: '🦄',
    name: '彩虹海马',
    nameId: 'Kuda Laut Pelangi',
    tier: 'S',
    rarity: 2,
    basePrice: 395,
    minCm: 10,
    maxCm: 19,
    desc: '披着七彩柔光的梦幻小海马，每一次摆尾都会洒下细碎虹光～',
    conditionHint: '雨后 / 晴天概率提升',
    weight: 10,
    shape: 'seahorse',
    colors: ['#ff70a6', '#70d6ff', '#ffd670'],
    weatherPref: ['clear', 'rain'],
  },
  {
    id: 'glow_jelly',
    icon: '🪼',
    name: '萤光水母',
    nameId: 'Ubur-ubur Neon',
    tier: 'S',
    rarity: 2,
    basePrice: 385,
    minCm: 16,
    maxCm: 34,
    desc: '像一盏会呼吸的霓虹小灯笼，在涟漪间漂浮着梦幻萤光！',
    conditionHint: '黄昏 / 夜晚概率提升',
    weight: 10,
    shape: 'jelly',
    colors: ['#4cc9f0', '#f72585', '#72efdd'],
    timePref: ['dusk', 'night'],
  },
  {
    id: 'round_octopus',
    icon: '🐙',
    name: '圆滚滚小章鱼',
    nameId: 'Gurita Bulat Imut',
    tier: 'S',
    rarity: 2,
    basePrice: 375,
    minCm: 12,
    maxCm: 24,
    desc: '像一颗软糯糯的草莓大福，八只小触手卷呀卷，可爱到犯规！',
    conditionHint: '全时段 · 萌系秘宝',
    weight: 10,
    shape: 'octopus',
    colors: ['#ff758f', '#ffe5ec', '#c9184a'],
  },

  // ==================== SR 级 · 史诗巨物 (5) ====================
  {
    id: 'golden_arowana',
    icon: '🐉',
    name: '黄金龙鱼',
    nameId: 'Arwana Emas',
    tier: 'SR',
    rarity: 3,
    basePrice: 660,
    minCm: 65,
    maxCm: 112,
    desc: '通体金鳞熠熠生辉的湖中霸主，上钩时金光漫天！',
    conditionHint: '全时段 · 史诗巨物',
    weight: 6.4,
    shape: 'dragon',
    colors: ['#f4a261', '#ffe66d', '#e76f51'],
  },
  {
    id: 'bali_mola',
    icon: '🐟',
    name: '巴厘翻车鱼',
    nameId: 'Ikan Mola-mola Bali',
    tier: 'SR',
    rarity: 3,
    basePrice: 700,
    minCm: 120,
    maxCm: 240,
    desc: '巴厘岛努沙佩尼达海域的梦幻巨星，圆润呆萌！',
    conditionHint: '晴天概率提升',
    weight: 6.0,
    shape: 'mola',
    colors: ['#8ecae6', '#f1faee', '#219ebc'],
    weatherPref: ['clear'],
  },
  {
    id: 'arapaima',
    icon: '🐊',
    name: '远古巨骨舌鱼',
    nameId: 'Arapaima Raksasa',
    tier: 'SR',
    rarity: 3,
    basePrice: 720,
    minCm: 130,
    maxCm: 230,
    desc: '史前巨兽般的淡水巨无霸，赤红尾鳞震撼全场！',
    conditionHint: '雨天 / 黄昏概率提升',
    weight: 5.8,
    shape: 'dragon',
    colors: ['#52796f', '#e63946', '#2f3e46'],
    weatherPref: ['rain'],
  },
  {
    id: 'blacktip_shark',
    icon: '🦈',
    name: '黑鳍礁鲨',
    nameId: 'Hiu Karang Sirip Hitam',
    tier: 'SR',
    rarity: 3,
    basePrice: 750,
    minCm: 100,
    maxCm: 175,
    desc: '背鳍缀着酷炫黑尖的珊瑚礁巡游者，帅气满分！',
    conditionHint: '黄昏 / 夜晚概率提升',
    weight: 5.8,
    shape: 'shark',
    colors: ['#7f8c99', '#e5ecf2', '#1f2429'],
    timePref: ['dusk', 'night'],
  },
  {
    id: 'oarfish_ribbon',
    icon: '🐲',
    name: '皇带深海龙',
    nameId: 'Ikan Dayung Naga',
    tier: 'SR',
    rarity: 3,
    basePrice: 790,
    minCm: 180,
    maxCm: 360,
    desc: '飘逸如银色绸带并顶着赤红羽冠的神秘深海游龙！',
    conditionHint: '夜晚 · 史诗稀客',
    weight: 5.4,
    shape: 'dragon',
    colors: ['#dbe7f0', '#ef233c', '#8d99ae'],
    timePref: ['night'],
  },
  {
    id: 'starry_baby_whale',
    icon: '🐳',
    name: '星空鲸鱼宝宝',
    nameId: 'Bayi Paus Bintang',
    tier: 'SR',
    rarity: 3,
    basePrice: 820,
    minCm: 45,
    maxCm: 88,
    desc: '背上落满银河细星的圆润小鲸鱼，喷出的小水柱都带着星屑光芒！',
    conditionHint: '夜晚概率提升 · 史诗萌物',
    weight: 6.0,
    shape: 'whale',
    colors: ['#4361ee', '#bde0fe', '#7209b7'],
    timePref: ['night'],
  },
  {
    id: 'crowned_hermit',
    icon: '👑',
    name: '戴王冠的寄居蟹',
    nameId: 'Kelomang Mahkota',
    tier: 'SR',
    rarity: 3,
    basePrice: 840,
    minCm: 10,
    maxCm: 19,
    desc: '把精致迷你金王冠戴在螺壳顶上的小贵族，走起路来神气极了！',
    conditionHint: '全时段 · 史诗萌物',
    weight: 6.0,
    shape: 'crowned_hermit',
    colors: ['#f4a261', '#ffe8d6', '#e63946'],
  },
  {
    id: 'twin_coral_seahorse',
    icon: '💕',
    name: '双生珊瑚海马',
    nameId: 'Kuda Laut Kembar',
    tier: 'SR',
    rarity: 3,
    basePrice: 860,
    minCm: 11,
    maxCm: 20,
    desc: '尾巴轻轻勾在一起的粉蓝双生小海马，贴近时会拼出甜甜的爱心！',
    conditionHint: '黄昏 / 晴天 · 史诗萌物',
    weight: 6.0,
    shape: 'twin_seahorse',
    colors: ['#ff85a1', '#72efdd', '#ffccd5'],
    timePref: ['dusk'],
  },

  // ==================== SSR 级 · 传说幻鱼 (5) ====================
  {
    id: 'super_red_arowana',
    icon: '🐉',
    name: '超级红龙鱼',
    nameId: 'Arwana Super Red',
    tier: 'SSR',
    rarity: 3,
    basePrice: 1450,
    minCm: 58,
    maxCm: 98,
    desc: '源自西加里曼丹卡普阿斯河的稀世赤红龙鱼，通体如烈焰流光！',
    conditionHint: '全时段 · 传说幻鱼',
    weight: 3.4,
    shape: 'dragon',
    colors: ['#d90429', '#ffb703', '#8d0801'],
  },
  {
    id: 'starlight_koi',
    icon: '✨',
    name: '星辉锦鲤王',
    nameId: 'Raja Koi Bintang',
    tier: 'SSR',
    rarity: 3,
    basePrice: 1550,
    minCm: 55,
    maxCm: 96,
    desc: '仿佛把整片湖畔星河都披在身上的传说锦鲤！',
    conditionHint: '夜晚概率提升 · 传说幻鱼',
    weight: 3.2,
    shape: 'koi',
    colors: ['#ffd166', '#9b5de5', '#00bbf9'],
    timePref: ['night'],
  },
  {
    id: 'whale_shark',
    icon: '🐋',
    name: '星空斑点鲸鲨',
    nameId: 'Hiu Paus Bintang',
    tier: 'SSR',
    rarity: 3,
    basePrice: 1680,
    minCm: 260,
    maxCm: 480,
    desc: '温柔如宇宙星图的海洋巨星，背上撒满银河白点！',
    conditionHint: '晴天 / 夜晚 · 传说幻鱼',
    weight: 2.9,
    shape: 'shark',
    colors: ['#2b4c7e', '#fff4cc', '#16294a'],
  },
  {
    id: 'celestial_koi',
    icon: '🌌',
    name: '月桂极光锦鲤',
    nameId: 'Koi Aurora Bulan',
    tier: 'SSR',
    rarity: 3,
    basePrice: 1760,
    minCm: 62,
    maxCm: 108,
    desc: '游过湖面时会留下青金极光波纹的梦境神鱼！',
    conditionHint: '全时段 · 极稀传说',
    weight: 2.8,
    shape: 'koi',
    colors: ['#06d6a0', '#ffd166', '#118ab2'],
  },
  {
    id: 'golden_coelacanth',
    icon: '👑',
    name: '苏拉威西金腔棘鱼',
    nameId: 'Ikan Raja Laut Emas',
    tier: 'SSR',
    rarity: 3,
    basePrice: 2000,
    minCm: 110,
    maxCm: 195,
    desc: '印尼美娜多深海活化石的金色变种，亿万年时光的璀璨奇迹！',
    conditionHint: '雨夜概率提升 · 终极传说',
    weight: 2.6,
    shape: 'mola',
    colors: ['#f5b700', '#fff3b0', '#9e5a00'],
  },
  {
    id: 'moon_jelly_queen',
    icon: '👸',
    name: '月光水母女王',
    nameId: 'Ratu Ubur-ubur Bulan',
    tier: 'SSR',
    rarity: 3,
    basePrice: 2150,
    minCm: 36,
    maxCm: 72,
    desc: '头戴月桂星冠的梦幻水母女王，飘带般的光丝在夜湖中织出星河！',
    conditionHint: '夜晚概率提升 · 传说幻鱼',
    weight: 3.0,
    shape: 'jelly_queen',
    colors: ['#c8b6ff', '#ffd6ff', '#80ffdb'],
    timePref: ['night'],
  },
  {
    id: 'glazed_sea_dragon',
    icon: '🐉',
    name: '琉璃小海龙',
    nameId: 'Naga Laut Kaca',
    tier: 'SSR',
    rarity: 3,
    basePrice: 2200,
    minCm: 28,
    maxCm: 56,
    desc: '宛如剔透青玉与金箔雕琢而成的萌系小海龙，周身萦绕温柔流光！',
    conditionHint: '全时段 · 传说幻鱼',
    weight: 3.0,
    shape: 'seadragon',
    colors: ['#48cae4', '#b5f8fe', '#ffd166'],
  },
];

export const FISH_BY_ID: Record<string, FishSpecies> = Object.fromEntries(
  FISH_SPECIES.map((s) => [s.id, s])
);

export function formatFishRarity(rarity: FishRarity | FishRarityTier): string {
  if (typeof rarity === 'string' && rarity in FISH_RARITY_META) {
    return FISH_RARITY_META[rarity as FishRarityTier].label;
  }
  return rarity === 3 ? 'SSR · 传说' : rarity === 2 ? 'B · 稀有' : 'E · 常见';
}

export function getFishTierMeta(tier: FishRarityTier): FishTierMeta {
  return FISH_RARITY_META[tier];
}

// === Crisp Procedural 16x12 Pixel Fish SVG Renderer ===

const PIXEL_GRIDS: Record<PixelFishShape, string[]> = {
  classic: [
    '......222.......',
    '....1111111.....',
    '..1111211111..3.',
    '.11E11211111133.',
    '111111211111333.',
    '111111211111333.',
    '.11111211111133.',
    '..1111211111..3.',
    '....1111111.....',
    '......33........',
  ],
  slender: [
    '................',
    '.....2222.......',
    '..1111111111..3.',
    '.11E11221111133.',
    '111111221111333.',
    '.11111111111133.',
    '...11111111...3.',
    '......333.......',
    '................',
    '................',
  ],
  round: [
    '.....333........',
    '...1111111..33..',
    '..111221111.333.',
    '.11E12211113333.',
    '.11112211113333.',
    '.11112211113333.',
    '..111221111.333.',
    '...1111111..33..',
    '.....333........',
    '................',
  ],
  koi: [
    '.....2222.......',
    '...11221111...3.',
    '..1112211211.33.',
    '.11E11112211333.',
    '111112211111333.',
    '.11112211211333.',
    '..1111112211.33.',
    '...11111111...3.',
    '.....333........',
    '................',
  ],
  puffer: [
    '....3..3..3.....',
    '...11111111.....',
    '..1112221111.3..',
    '.11E1222111133..',
    '31111222111133..',
    '.1111222111133..',
    '..1111111111.3..',
    '...11111111.....',
    '....3..3..3.....',
    '................',
  ],
  shrimp: [
    '..3.............',
    '...3..1111......',
    '....31121111....',
    '...11E1211121...',
    '..111111111211..',
    '...3.3.3..1111..',
    '...........1133.',
    '..........333...',
    '................',
    '................',
  ],
  crab: [
    '..33........33..',
    '.333........333.',
    '..3..111111..3..',
    '....11E11E11....',
    '...1112222111...',
    '..311122221113..',
    '.3..11111111..3.',
    '..3..3....3..3..',
    '................',
    '................',
  ],
  jelly: [
    '.....11111......',
    '...112222211....',
    '..11221112211...',
    '..11111111111...',
    '..11211211211...',
    '...3.3.3.3.3....',
    '..3..3.3.3..3...',
    '...3.3..3..3....',
    '..3...3..3......',
    '................',
  ],
  shark: [
    '.......33.......',
    '......333.......',
    '....1111111...3.',
    '..1111111111.33.',
    '.11E11111111333.',
    '111122222221133.',
    '..222222221...3.',
    '.....33.........',
    '................',
    '................',
  ],
  dragon: [
    '..2..3..3..3....',
    '.11111211111..3.',
    '11E111211111133.',
    '.11221112211333.',
    '..1111111111133.',
    '...22111221...3.',
    '....3..3........',
    '................',
    '................',
    '................',
  ],
  mola: [
    '......333.......',
    '......333.......',
    '....1111111.....',
    '...11E121113....',
    '..11111211133...',
    '..11111211133...',
    '...111121113....',
    '....1111111.....',
    '......333.......',
    '......333.......',
  ],
  seahorse: [
    '......111.......',
    '.....11E113.....',
    '....111113......',
    '......11213.....',
    '.....112213.....',
    '.....11221......',
    '......111.......',
    '.......111......',
    '......11.1......',
    '.......11.......',
  ],
  hermit: [
    '.......1111.....',
    '......122211....',
    '.....12112211...',
    '....1121211211..',
    '...3112221111...',
    '..3E31111111....',
    '.33.3311111.....',
    '..3..3.3.3......',
    '................',
    '................',
  ],
  seabunny: [
    '....3....3......',
    '....3....3......',
    '...11111111.....',
    '..11E1111E11....',
    '.112111111211...',
    '.1111111111113..',
    '..111111111133..',
    '...11111111.....',
    '................',
    '................',
  ],
  starfish: [
    '.......11.......',
    '......1111......',
    '..111112211111..',
    '...111E22E111...',
    '....11122111....',
    '....11111111....',
    '...1111..1111...',
    '..111......111..',
    '................',
    '................',
  ],
  turtle: [
    '.....111111.....',
    '....13122131....',
    '.11.11233211.3..',
    '1E111312213113..',
    '.11111111111....',
    '...3311111133...',
    '..33........33..',
    '................',
    '................',
    '................',
  ],
  eel: [
    '......1111......',
    '.....1E1111.....',
    '.....111211.....',
    '......1111......',
    '.......1211.....',
    '.......1111.....',
    '......1121......',
    '......1111......',
    '....33333333....',
    '................',
  ],
  shell: [
    '....11111111....',
    '...1131113111...',
    '..1122WWWW2211..',
    '..122WWWWW2211..',
    '..112WWWWW2111..',
    '..1111E22E1111..',
    '...1131113111...',
    '....11111111....',
    '................',
    '................',
  ],
  octopus: [
    '.....111111.....',
    '....11122111....',
    '...1111111111...',
    '...11E1111E11...',
    '...1121111211...',
    '....11111111....',
    '..3.1.3..3.1.3..',
    '.3..3.1..1.3..3.',
    '................',
    '................',
  ],
  whale: [
    '......W.W.......',
    '.......W........',
    '...111111111....',
    '..11W111W1111.3.',
    '.11E11111111133.',
    '.11111111111133.',
    '..2222222221..3.',
    '....222222......',
    '................',
    '................',
  ],
  crowned_hermit: [
    '.......G.G......',
    '.......GGG......',
    '......122211....',
    '.....12112211...',
    '....1121211211..',
    '...3112221111...',
    '..3E31111111....',
    '.33.3311111.....',
    '..3..3.3.3......',
    '................',
  ],
  twin_seahorse: [
    '...111....222...',
    '..11E13..32E22..',
    '...1113..3222...',
    '..3111....2223..',
    '..3111....2223..',
    '...111....222...',
    '....11....22....',
    '.....11..22.....',
    '......1122......',
    '.......12.......',
  ],
  jelly_queen: [
    '......G.G.G.....',
    '......GGGGG.....',
    '....111222111...',
    '...1122WWW2211..',
    '...11111111111..',
    '...11211211211..',
    '..3.3.3.3.3.3...',
    '.3..3..3..3..3..',
    '..3..3..3..3....',
    '...3...3...3....',
  ],
  seadragon: [
    '..3..G..3..G....',
    '.11111211111..3.',
    '11E11W211W11133.',
    '.11221112211333.',
    '..1113111311133.',
    '...3.2211122..3.',
    '.....3..3.......',
    '................',
    '................',
    '................',
  ],
};

export function renderPixelFishSvg(species: FishSpecies, locked = false, size = 44): string {
  const grid = PIXEL_GRIDS[species.shape] ?? PIXEL_GRIDS.classic;
  const [c1, c2, c3] = species.colors;
  const rects: string[] = [];
  for (let y = 0; y < grid.length; y++) {
    const row = grid[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '.') continue;
      let fill = locked ? '#3b2e28' : c1;
      if (!locked) {
        if (ch === '2') fill = c2;
        else if (ch === '3') fill = c3;
        else if (ch === 'W') fill = '#ffffff';
        else if (ch === 'G') fill = '#ffd000';
        else if (ch === 'E') fill = '#1a1210';
      } else if (ch === 'E') {
        fill = '#59473e';
      }
      rects.push(`<rect x="${x}" y="${y}" width="1" height="1" fill="${fill}"/>`);
    }
  }
  const h = Math.round((size * 10) / 16);
  return `<svg class="pixel-fish-svg${locked ? ' locked' : ''}" viewBox="0 0 16 10" width="${size}" height="${h}" shape-rendering="crispEdges" aria-hidden="true">${rects.join('')}</svg>`;
}

// === Dedicated localStorage Encyclopedia Mirror & Soft-Pity Counter ===

const FISH_DEX_LOCAL_KEY = 'villia_fish_dex_v2';
const FISH_PITY_LOCAL_KEY = 'villia_fish_pity_v1';

export function loadFishPityCount(): number {
  try {
    const raw = window.localStorage.getItem(FISH_PITY_LOCAL_KEY);
    const n = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(n) && n > 0 ? Math.min(n, FISH_PITY_THRESHOLD) : 0;
  } catch {
    return 0;
  }
}

export function saveFishPityCount(count: number): void {
  try {
    const clamped = Math.max(0, Math.min(FISH_PITY_THRESHOLD, Math.floor(count)));
    window.localStorage.setItem(FISH_PITY_LOCAL_KEY, String(clamped));
  } catch {
    // ignore storage errors
  }
}

export function loadLocalFishDex(): Record<string, { count: number; maxCm: number }> {
  try {
    const raw = window.localStorage.getItem(FISH_DEX_LOCAL_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, { count?: number; maxCm?: number }>;
    const out: Record<string, { count: number; maxCm: number }> = {};
    if (parsed && typeof parsed === 'object') {
      for (const [k, v] of Object.entries(parsed)) {
        if (!v || typeof v !== 'object') continue;
        const count = typeof v.count === 'number' && Number.isFinite(v.count) && v.count > 0 ? Math.floor(v.count) : 0;
        const maxCm = typeof v.maxCm === 'number' && Number.isFinite(v.maxCm) && v.maxCm > 0 ? Math.round(v.maxCm * 10) / 10 : 0;
        if (count > 0 || maxCm > 0) out[k] = { count, maxCm };
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function saveLocalFishDex(records: Record<string, { count: number; maxCm: number }>): void {
  try {
    window.localStorage.setItem(FISH_DEX_LOCAL_KEY, JSON.stringify(records));
  } catch {
    // ignore storage errors
  }
}

export function mergeFishRecords(
  primary: Record<string, { count: number; maxCm: number }>,
  secondary: Record<string, { count: number; maxCm: number }>
): Record<string, { count: number; maxCm: number }> {
  const merged: Record<string, { count: number; maxCm: number }> = { ...secondary };
  for (const [k, rec] of Object.entries(primary)) {
    const prev = merged[k];
    if (!prev) {
      merged[k] = { count: rec.count, maxCm: rec.maxCm };
    } else {
      merged[k] = {
        count: Math.max(prev.count, rec.count),
        maxCm: Math.max(prev.maxCm, rec.maxCm),
      };
    }
  }
  return merged;
}

export type FishingHairStyle = 'short' | 'long';

export function getFishingHairStyle(character?: CharacterId): FishingHairStyle {
  return character === 'lin' ? 'long' : 'short';
}

export interface FishRollOptions {
  unlockedRecords?: Record<string, { count: number; maxCm: number }>;
  pityCount?: number;
  character?: CharacterId;
  hairStyle?: FishingHairStyle;
}

export type FishRollResult =
  | { isBottle: true; nextPityCount: number }
  | {
      isBottle: false;
      species: FishSpecies;
      sizeCm: number;
      pityTriggered: boolean;
      nextPityCount: number;
    };

function pickWeighted<T>(items: Array<{ item: T; w: number }>): T {
  const safeItems = items.map((x) => ({ item: x.item, w: Math.max(0, Number.isFinite(x.w) ? x.w : 0) }));
  const totalW = safeItems.reduce((acc, x) => acc + x.w, 0);
  if (totalW <= 0) return safeItems[safeItems.length - 1].item;
  let r = Math.random() * totalW;
  for (const entry of safeItems) {
    r -= entry.w;
    if (r <= 0) return entry.item;
  }
  return safeItems[safeItems.length - 1].item;
}

const TIER_LUCK_BOOST_INDEX: Record<FishRarityTier, number> = {
  E: 0,
  D: 0,
  C: 0.1,
  B: 0.22,
  A: 0.36,
  S: 0.52,
  SR: 0.72,
  SSR: 0.95,
};

/**
 * Computes strictly normalized rarity tier probabilities (sum === 1, all >= 0).
 * When hairStyle === 'long', directly adds +2% (+0.02) to SSR probability
 * and proportionally rescales remaining tiers to stay normalized with no overflow.
 */
export function computeNormalizedFishTierWeights(
  luckBoost: number,
  hairStyle?: FishingHairStyle,
  tiers: readonly FishRarityTier[] = FISH_RARITY_TIERS
): Array<{ item: FishRarityTier; w: number }> {
  const safeLuck = Math.max(0, luckBoost);
  const raw = tiers.map((tier) => ({
    item: tier,
    w: Math.max(0, FISH_TIER_WEIGHTS[tier] * (1 + safeLuck * TIER_LUCK_BOOST_INDEX[tier])),
  }));
  const rawSum = raw.reduce((acc, x) => acc + x.w, 0);
  const normalized = raw.map((x) => ({
    item: x.item,
    w: rawSum > 0 ? x.w / rawSum : 1 / Math.max(1, raw.length),
  }));

  if (hairStyle === 'long') {
    const ssrEntry = normalized.find((x) => x.item === 'SSR');
    if (ssrEntry && normalized.length > 1) {
      const prevSsr = ssrEntry.w;
      const otherSum = Math.max(0, 1 - prevSsr);
      const nextSsr = Math.min(0.95, prevSsr + 0.02);
      const nextOtherSum = Math.max(0, 1 - nextSsr);
      const scale = otherSum > 1e-9 ? nextOtherSum / otherSum : 0;
      for (const entry of normalized) {
        if (entry.item === 'SSR') {
          entry.w = nextSsr;
        } else {
          entry.w = Math.max(0, entry.w * scale);
        }
      }
    }
  }

  // Final defensive normalization pass so total is guaranteed 1.0 and non-negative
  const finalSum = normalized.reduce((acc, x) => acc + Math.max(0, x.w), 0);
  return normalized.map((x) => ({
    item: x.item,
    w: finalSum > 0 ? Math.max(0, x.w) / finalSum : 1 / Math.max(1, normalized.length),
  }));
}

export const FISH_DYNAMIC_WEIGHT_MUL = {
  /** 未钓到过的鱼（任意品质）权重倍率 */
  uncaught: 3.0,
  /** 已钓到过的 SR 权重倍率 */
  caughtSR: 0.35,
  /** 已钓到过的 SSR 权重倍率 */
  caughtSSR: 0.2,
  /** 已钓到过的普通 / R（E~S）鱼权重倍率 */
  caughtCommon: 1.0,
} as const;

export function getFishDynamicWeightMultiplier(
  species: FishSpecies,
  unlockedRecords: Record<string, { count: number; maxCm: number }>
): number {
  const caught = (unlockedRecords[species.id]?.count ?? 0) > 0;
  if (!caught) return FISH_DYNAMIC_WEIGHT_MUL.uncaught;
  if (species.tier === 'SR') return FISH_DYNAMIC_WEIGHT_MUL.caughtSR;
  if (species.tier === 'SSR') return FISH_DYNAMIC_WEIGHT_MUL.caughtSSR;
  return FISH_DYNAMIC_WEIGHT_MUL.caughtCommon;
}

/**
 * Computes strictly normalized per-species catch probabilities (sum === 1, all > 0)
 * by multiplying each species' baseline probability by the dynamic encyclopedia multiplier:
 * - Uncaught (any tier): × 3.0
 * - Caught SR: × 0.35
 * - Caught SSR: × 0.2
 * - Caught E~S (normal / R): × 1.0
 */
export function computeNormalizedFishSpeciesWeights(
  tod: TimeOfDay,
  weather: WeatherType,
  luckBoost: number,
  options?: Pick<FishRollOptions, 'unlockedRecords' | 'character' | 'hairStyle'>,
  allowedTiers: readonly FishRarityTier[] = FISH_RARITY_TIERS
): Array<{ item: FishSpecies; w: number; baseW: number; dynamicMul: number }> {
  const unlockedRecords = options?.unlockedRecords ?? loadLocalFishDex();
  const hairStyle: FishingHairStyle | undefined =
    options?.hairStyle ?? (options?.character ? getFishingHairStyle(options.character) : undefined);

  const tierWeights = computeNormalizedFishTierWeights(luckBoost, hairStyle, allowedTiers);
  const tierProbMap = new Map<FishRarityTier, number>();
  for (const entry of tierWeights) {
    tierProbMap.set(entry.item, entry.w);
  }

  const calcSpeciesBaseIntraWeight = (sp: FishSpecies) => {
    let w = 10;
    if (CUTE_UP_FISH_IDS.has(sp.id)) w *= 3;
    if (sp.timePref && sp.timePref.includes(tod)) w *= 1.45;
    if (sp.weatherPref && sp.weatherPref.includes(weather)) w *= 1.55;
    return Math.max(0.2, w);
  };

  const rawEntries: Array<{ item: FishSpecies; baseW: number; dynamicMul: number; rawDynamicW: number }> = [];

  for (const tier of allowedTiers) {
    const tierProb = tierProbMap.get(tier) ?? 0;
    const tierPool = FISH_SPECIES.filter((sp) => sp.tier === tier);
    if (tierPool.length === 0) continue;

    const intra = tierPool.map((sp) => ({
      sp,
      w: calcSpeciesBaseIntraWeight(sp),
    }));
    const intraSum = intra.reduce((acc, x) => acc + x.w, 0);

    for (const { sp, w: intraW } of intra) {
      const baseW = intraSum > 0 ? tierProb * (intraW / intraSum) : tierProb / tierPool.length;
      const dynamicMul = getFishDynamicWeightMultiplier(sp, unlockedRecords);
      // Defensive floor > 0 so every species always remains selectable (even at 100% dex completion)
      const rawDynamicW = Math.max(1e-6, baseW * dynamicMul);
      rawEntries.push({ item: sp, baseW, dynamicMul, rawDynamicW });
    }
  }

  const totalDynamicW = rawEntries.reduce((acc, x) => acc + x.rawDynamicW, 0);
  if (totalDynamicW <= 0) {
    const uniform = 1 / Math.max(1, rawEntries.length);
    return rawEntries.map((x) => ({
      item: x.item,
      w: uniform,
      baseW: x.baseW,
      dynamicMul: x.dynamicMul,
    }));
  }

  return rawEntries.map((x) => ({
    item: x.item,
    w: x.rawDynamicW / totalDynamicW,
    baseW: x.baseW,
    dynamicMul: x.dynamicMul,
  }));
}

export function rollFishingCatch(
  _zone: 'shallow' | 'deep',
  tod: TimeOfDay,
  weather: WeatherType,
  luckBoost: number,
  options?: FishRollOptions
): FishRollResult {
  const unlockedRecords = options?.unlockedRecords ?? loadLocalFishDex();
  const currentPity = Math.max(0, options?.pityCount ?? 0);
  const hairStyle: FishingHairStyle | undefined =
    options?.hairStyle ?? (options?.character ? getFishingHairStyle(options.character) : undefined);

  const isUnlocked = (sp: FishSpecies) => (unlockedRecords[sp.id]?.count ?? 0) > 0;

  const isHighTier = (tier: FishRarityTier) =>
    tier === 'S' || tier === 'SR' || tier === 'SSR';

  // Soft-pity trigger: after 8 consecutive casts without a new species or S+,
  // guarantee an S / SR / SSR species with dynamic encyclopedia weights.
  if (currentPity >= FISH_PITY_THRESHOLD) {
    const highTiers: readonly FishRarityTier[] = ['S', 'SR', 'SSR'];
    const weightedHigh = computeNormalizedFishSpeciesWeights(
      tod,
      weather,
      luckBoost,
      { unlockedRecords, hairStyle },
      highTiers
    );
    const chosen = pickWeighted(weightedHigh);
    const rawCm = chosen.minCm + Math.random() * (chosen.maxCm - chosen.minCm);
    const sizeCm = Math.round(rawCm * 10) / 10;
    return {
      isBottle: false,
      species: chosen,
      sizeCm,
      pityTriggered: true,
      nextPityCount: 0,
    };
  }

  // Relaxed drift bottle chance (slightly higher at night)
  const bottleChance = tod === 'night' ? 0.12 : 0.085;
  if (Math.random() < bottleChance) {
    return { isBottle: true, nextPityCount: currentPity };
  }

  // Dynamic weighted species roll across all tiers:
  // - Baseline probability comes from normalized tier weights (+2% SSR for long hair)
  //   and intra-tier cute-UP (×3) + time/weather preferences.
  // - Multiplied by dynamic encyclopedia weight (uncaught ×3.0, caught SR ×0.35,
  //   caught SSR ×0.2, caught E~S ×1.0) and strictly normalized with all weights > 0.
  const weightedSpecies = computeNormalizedFishSpeciesWeights(
    tod,
    weather,
    luckBoost,
    { unlockedRecords, hairStyle }
  );

  const chosen = pickWeighted(weightedSpecies);
  const rawCm = chosen.minCm + Math.random() * (chosen.maxCm - chosen.minCm);
  const sizeCm = Math.round(rawCm * 10) / 10;
  const isNewSpecies = !isUnlocked(chosen);
  const nextPityCount =
    isNewSpecies || isHighTier(chosen.tier) ? 0 : currentPity + 1;

  return {
    isBottle: false,
    species: chosen,
    sizeCm,
    pityTriggered: false,
    nextPityCount,
  };
}
