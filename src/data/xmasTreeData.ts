import type {
  ChristmasTreeConfig,
  TreeBaseItemId,
  TreeFoliageStyle,
  TreeLightMode,
  TreeOrnamentId,
  TreeTopperStyle,
} from '../types';

export const TREE_FOLIAGE_OPTIONS: Array<{
  id: TreeFoliageStyle;
  name: string;
  swatch: string;
  outline: string;
  dark: string;
  mid: string;
  light: string;
  tip: string;
}> = [
  {
    id: 'classic_green',
    name: '经典森林绿',
    swatch: '#3a704f',
    outline: '#213627',
    dark: '#2c583e',
    mid: '#3e7554',
    light: '#59916d',
    tip: '#7ab58e',
  },
  {
    id: 'snowy_pine',
    name: '落雪白霜松',
    swatch: '#7da89e',
    outline: '#2b3e42',
    dark: '#496e6b',
    mid: '#65918a',
    light: '#b4d6d6',
    tip: '#f2f9fc',
  },
  {
    id: 'dreamy_pink',
    name: '梦幻暖粉树',
    swatch: '#e08fa6',
    outline: '#4f2836',
    dark: '#b35b77',
    mid: '#d67895',
    light: '#f0a8be',
    tip: '#ffe0eb',
  },
  {
    id: 'amber_gold',
    name: '琥珀金松',
    swatch: '#d19843',
    outline: '#472c16',
    dark: '#966224',
    mid: '#bf8333',
    light: '#e0ab4f',
    tip: '#ffdf88',
  },
];

export const TREE_TOPPER_OPTIONS: Array<{ id: TreeTopperStyle; icon: string; name: string }> = [
  { id: 'gold_star', icon: '⭐', name: '金色五角星' },
  { id: 'crystal_snowflake', icon: '❄️', name: '水晶雪花' },
  { id: 'piglet_topper', icon: '🐷', name: '小香猪顶饰' },
  { id: 'cat_topper', icon: '🐱', name: '橘猫顶饰' },
];

export const TREE_LIGHT_OPTIONS: Array<{ id: TreeLightMode; icon: string; name: string }> = [
  { id: 'warm_steady', icon: '💡', name: '暖黄常亮' },
  { id: 'rainbow_twinkle', icon: '🌈', name: '七彩闪烁' },
  { id: 'music_pulse', icon: '🎵', name: '随八音盒律动' },
];

export const TREE_ORNAMENT_OPTIONS: Array<{
  id: TreeOrnamentId;
  icon: string;
  name: string;
}> = [
  { id: 'red_ball', icon: '🔴', name: '红彩球' },
  { id: 'gold_ball', icon: '🟡', name: '金彩球' },
  { id: 'candy_cane', icon: '🍬', name: '拐杖糖' },
  { id: 'gingerbread', icon: '🍪', name: '姜饼人' },
  { id: 'gold_bell', icon: '🔔', name: '金铃铛' },
  { id: 'red_bow', icon: '🎀', name: '红蝴蝶结' },
  { id: 'stocking', icon: '🧦', name: '圣诞袜' },
  { id: 'pinecone', icon: '🌰', name: '松果' },
  { id: 'mini_pig', icon: '🐷', name: '迷你小香猪' },
  { id: 'cat_face', icon: '🐱', name: '橘猫头像' },
  { id: 'strawberry_cake', icon: '🍰', name: '草莓蛋糕' },
  { id: 'firefly_jar', icon: '✨', name: '萤火虫瓶' },
  { id: 'vinyl', icon: '💿', name: '黑胶唱片' },
  { id: 'snowman', icon: '⛄', name: '小雪人' },
];

export const TREE_BASE_ITEM_OPTIONS: Array<{ id: TreeBaseItemId; icon: string; name: string }> = [
  { id: 'cranberry_gift', icon: '🎁', name: '莓果礼盒' },
  { id: 'cream_gift', icon: '🎀', name: '奶油礼盒' },
  { id: 'gold_gift', icon: '✨', name: '金箔礼盒' },
  { id: 'mini_train', icon: '🚂', name: '圣诞小火车' },
];

/** 14 evenly distributed canopy ornament slots relative to tree base (cx, cy) at scale = 1 */
export const TREE_CANOPY_SLOTS: ReadonlyArray<{ x: number; y: number }> = [
  // Top tier (2)
  { x: -6, y: -101 },
  { x: 6, y: -98 },
  // Upper-mid tier (3)
  { x: -13, y: -81 },
  { x: 0, y: -79 },
  { x: 13, y: -77 },
  // Lower-mid tier (4)
  { x: -20, y: -59 },
  { x: -7, y: -56 },
  { x: 7, y: -58 },
  { x: 20, y: -55 },
  // Bottom tier (5)
  { x: -27, y: -35 },
  { x: -13, y: -32 },
  { x: 0, y: -36 },
  { x: 14, y: -31 },
  { x: 27, y: -34 },
];

export function createDefaultTreeConfig(): ChristmasTreeConfig {
  return {
    foliage: 'classic_green',
    topper: 'gold_star',
    lights: 'rainbow_twinkle',
    ornaments: [
      'gold_bell',
      'red_ball',
      'candy_cane',
      'gold_ball',
      'red_bow',
      'stocking',
      'gingerbread',
      'mini_pig',
      'cat_face',
      'red_ball',
      'pinecone',
      'firefly_jar',
      'gold_ball',
      'snowman',
    ],
    baseItems: ['cranberry_gift', 'cream_gift'],
    plaqueText: '暖木小屋圣诞快乐',
  };
}

export function createRandomTreeConfig(): ChristmasTreeConfig {
  const f = TREE_FOLIAGE_OPTIONS[Math.floor(Math.random() * TREE_FOLIAGE_OPTIONS.length)].id;
  const t = TREE_TOPPER_OPTIONS[Math.floor(Math.random() * TREE_TOPPER_OPTIONS.length)].id;
  const l = TREE_LIGHT_OPTIONS[Math.floor(Math.random() * TREE_LIGHT_OPTIONS.length)].id;
  const ornaments: Array<TreeOrnamentId | null> = TREE_CANOPY_SLOTS.map(() =>
    Math.random() < 0.88
      ? TREE_ORNAMENT_OPTIONS[Math.floor(Math.random() * TREE_ORNAMENT_OPTIONS.length)].id
      : null
  );
  const shuffledBase = [...TREE_BASE_ITEM_OPTIONS]
    .sort(() => Math.random() - 0.5)
    .slice(0, 3)
    .map((b) => b.id);
  return {
    foliage: f,
    topper: t,
    lights: l,
    ornaments,
    baseItems: shuffledBase,
    plaqueText: '2026 冬日暖木小家',
  };
}

export function sanitizeTreeConfig(raw: unknown): ChristmasTreeConfig {
  const def = createDefaultTreeConfig();
  if (!raw || typeof raw !== 'object') return def;
  const o = raw as Partial<ChristmasTreeConfig>;
  const validFoliage = TREE_FOLIAGE_OPTIONS.some((x) => x.id === o.foliage)
    ? (o.foliage as TreeFoliageStyle)
    : def.foliage;
  const validTopper = TREE_TOPPER_OPTIONS.some((x) => x.id === o.topper)
    ? (o.topper as TreeTopperStyle)
    : def.topper;
  const validLights = TREE_LIGHT_OPTIONS.some((x) => x.id === o.lights)
    ? (o.lights as TreeLightMode)
    : def.lights;

  const validOrnSet = new Set(TREE_ORNAMENT_OPTIONS.map((x) => x.id));
  const ornaments: Array<TreeOrnamentId | null> = TREE_CANOPY_SLOTS.map((_, idx) => {
    const v = Array.isArray(o.ornaments) ? o.ornaments[idx] : def.ornaments[idx];
    return v && validOrnSet.has(v as TreeOrnamentId) ? (v as TreeOrnamentId) : null;
  });

  const validBaseSet = new Set(TREE_BASE_ITEM_OPTIONS.map((x) => x.id));
  const baseItems: TreeBaseItemId[] = Array.isArray(o.baseItems)
    ? o.baseItems
        .filter((x): x is TreeBaseItemId => validBaseSet.has(x as TreeBaseItemId))
        .slice(0, 3)
    : def.baseItems;

  return {
    foliage: validFoliage,
    topper: validTopper,
    lights: validLights,
    ornaments,
    baseItems,
    plaqueText:
      typeof o.plaqueText === 'string'
        ? o.plaqueText.trim().slice(0, 20)
        : def.plaqueText,
  };
}
