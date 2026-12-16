import type { TimeOfDay, WeatherType } from '../types';

export type FishRarity = 1 | 2 | 3;

export interface FishSpecies {
  id: string;
  icon: string;
  name: string;
  rarity: FishRarity;
  minCm: number;
  maxCm: number;
  desc: string;
  conditionHint: string;
  weight: number;
  speed: number;
  zonePref?: 'shallow' | 'deep';
  timePref?: TimeOfDay[];
  weatherPref?: WeatherType[];
}

export const FISH_SPECIES: FishSpecies[] = [
  // ★ 普通 (6)
  {
    id: 'crucian',
    icon: '🐠',
    name: '银鳞小鲫鱼',
    rarity: 1,
    minCm: 12,
    maxCm: 25,
    desc: '圆滚滚的湖边常客，吐了一串晶莹小泡泡～',
    conditionHint: '全时段 · 近岸浅水常见',
    weight: 26,
    speed: 0.72,
    zonePref: 'shallow',
  },
  {
    id: 'minnow',
    icon: '🐟',
    name: '溪流小鲦鱼',
    rarity: 1,
    minCm: 8,
    maxCm: 16,
    desc: '成群游在木栈桥桩影下，游动时像一道银色闪电。',
    conditionHint: '全时段 · 近岸浅水常见',
    weight: 24,
    speed: 0.8,
    zonePref: 'shallow',
  },
  {
    id: 'shrimp',
    icon: '🦐',
    name: '晶莹河虾',
    rarity: 1,
    minCm: 6,
    maxCm: 13,
    desc: '半透明的小河虾，举着两根长须好奇地打量你。',
    conditionHint: '全时段 · 浅水草丛',
    weight: 20,
    speed: 0.65,
    zonePref: 'shallow',
  },
  {
    id: 'loach',
    icon: '🐍',
    name: '软萌泥鳅',
    rarity: 1,
    minCm: 11,
    maxCm: 22,
    desc: '滑溜溜的小家伙，一上岸就扭成波浪形。',
    conditionHint: '全时段 · 雨天更活跃',
    weight: 18,
    speed: 0.78,
    weatherPref: ['rain'],
  },
  {
    id: 'perch',
    icon: '🐟',
    name: '湖畔小鲈鱼',
    rarity: 1,
    minCm: 18,
    maxCm: 34,
    desc: '背鳍带着漂亮条纹，力气比想象中要大一点点。',
    conditionHint: '白天 / 黄昏常见',
    weight: 19,
    speed: 0.85,
    timePref: ['day', 'dusk'],
  },
  {
    id: 'catfish',
    icon: '🐟',
    name: '胡须小鲶鱼',
    rarity: 1,
    minCm: 22,
    maxCm: 42,
    desc: '慢悠悠躲在木栈桥阴影下的贪吃小家伙。',
    conditionHint: '黄昏 / 夜晚常见',
    weight: 18,
    speed: 0.82,
    timePref: ['dusk', 'night'],
  },

  // ★★ 稀有 (6)
  {
    id: 'puffer',
    icon: '🐡',
    name: '呆萌河豚',
    rarity: 2,
    minCm: 14,
    maxCm: 28,
    desc: '一拉上来就气鼓鼓地胀成小圆球，太可爱了！',
    conditionHint: '全时段 · 浅水/深水均有',
    weight: 12,
    speed: 0.92,
  },
  {
    id: 'goldfish',
    icon: '🐠',
    name: '红白琉金鱼',
    rarity: 2,
    minCm: 15,
    maxCm: 29,
    desc: '飘逸的尾鳍像湖面上落下的晚霞，格外讨喜。',
    conditionHint: '晴天 / 黄昏概率提升',
    weight: 11,
    speed: 0.9,
    timePref: ['day', 'dusk'],
  },
  {
    id: 'koi',
    icon: '🐟',
    name: '湖畔花锦鲤',
    rarity: 2,
    minCm: 30,
    maxCm: 58,
    desc: '鳞片在湖光里泛着暖橙金光，幸运值满满！',
    conditionHint: '雨天概率大幅提升',
    weight: 10,
    speed: 1.0,
    weatherPref: ['rain'],
  },
  {
    id: 'rainbow_trout',
    icon: '🐟',
    name: '彩虹鳟鱼',
    rarity: 2,
    minCm: 28,
    maxCm: 52,
    desc: '鱼身侧面闪耀着淡淡的粉紫虹彩，喜欢清凉深水。',
    conditionHint: '湖心深水 · 白天/黄昏',
    weight: 9,
    speed: 1.08,
    zonePref: 'deep',
    timePref: ['day', 'dusk'],
  },
  {
    id: 'cherry_salmon',
    icon: '🍣',
    name: '樱花鲑鱼',
    rarity: 2,
    minCm: 32,
    maxCm: 60,
    desc: '带着樱粉光泽的洄游鱼，黄昏时分最容易咬钩。',
    conditionHint: '黄昏 · 湖心深水',
    weight: 8,
    speed: 1.1,
    zonePref: 'deep',
    timePref: ['dusk'],
  },
  {
    id: 'lantern_fish',
    icon: '🏮',
    name: '灯笼小鱼',
    rarity: 2,
    minCm: 14,
    maxCm: 26,
    desc: '头顶微微发光的小鱼，像湖底漂浮的小提灯。',
    conditionHint: '夜晚概率大幅提升',
    weight: 9,
    speed: 0.98,
    timePref: ['night'],
  },

  // ★★★ 传说鱼王 (4)
  {
    id: 'moon_jelly',
    icon: '🪼',
    name: '月光水母',
    rarity: 3,
    minCm: 20,
    maxCm: 46,
    desc: '在深夜湖心缓缓律动的半透明水母，散发温柔月辉。',
    conditionHint: '夜晚 · 湖心深水限定',
    weight: 4,
    speed: 1.15,
    zonePref: 'deep',
    timePref: ['night'],
  },
  {
    id: 'golden_arowana',
    icon: '🐉',
    name: '黄金龙鱼',
    rarity: 3,
    minCm: 65,
    maxCm: 112,
    desc: '通体金鳞熠熠生辉的湖中霸主，上钩时水花四溅！',
    conditionHint: '湖心深水 · 传说级稀客',
    weight: 3.5,
    speed: 1.25,
    zonePref: 'deep',
  },
  {
    id: 'frost_sturgeon',
    icon: '❄️',
    name: '霜雪鲟鱼',
    rarity: 3,
    minCm: 70,
    maxCm: 126,
    desc: '只在微凉雪夜浮出深水区的古老大鱼，自带冰晶光泽。',
    conditionHint: '雪天 / 夜晚 · 湖心深水',
    weight: 3.5,
    speed: 1.28,
    zonePref: 'deep',
    weatherPref: ['snow'],
    timePref: ['night'],
  },
  {
    id: 'starlight_koi',
    icon: '✨',
    name: '星辉锦鲤王',
    rarity: 3,
    minCm: 55,
    maxCm: 96,
    desc: '仿佛把整片湖畔星河都披在身上的传说锦鲤！',
    conditionHint: '晴朗夜晚 · 湖心深水传说',
    weight: 3,
    speed: 1.22,
    zonePref: 'deep',
    timePref: ['night'],
    weatherPref: ['clear'],
  },
];

export function formatFishRarity(rarity: FishRarity): string {
  return rarity === 3 ? '★★★ 传说' : rarity === 2 ? '★★ 稀有' : '★ 普通';
}

export function rollFishingCatch(
  zone: 'shallow' | 'deep',
  tod: TimeOfDay,
  weather: WeatherType,
  luckBoost: number
): { isBottle: true } | { isBottle: false; species: FishSpecies; sizeCm: number } {
  // Drift bottle chance (higher in deep water or night)
  const bottleChance = (zone === 'deep' ? 0.2 : 0.12) + (tod === 'night' ? 0.05 : 0);
  if (Math.random() < bottleChance) {
    return { isBottle: true };
  }

  const weighted = FISH_SPECIES.map((sp) => {
    let w = sp.weight;
    if (sp.zonePref && sp.zonePref === zone) w *= 1.65;
    else if (sp.zonePref === 'deep' && zone === 'shallow') w *= 0.25;

    if (sp.timePref) {
      if (sp.timePref.includes(tod)) w *= 1.85;
      else if (sp.rarity === 3) w *= 0.18;
      else w *= 0.65;
    }

    if (sp.weatherPref) {
      if (sp.weatherPref.includes(weather)) w *= 2.1;
      else w *= 0.7;
    }

    if (luckBoost > 0 && sp.rarity >= 2) {
      w *= 1 + luckBoost * (sp.rarity === 3 ? 0.85 : 0.45);
    }

    return { sp, w: Math.max(0.2, w) };
  });

  const totalW = weighted.reduce((acc, x) => acc + x.w, 0);
  let r = Math.random() * totalW;
  let chosen = weighted[0].sp;
  for (const item of weighted) {
    r -= item.w;
    if (r <= 0) {
      chosen = item.sp;
      break;
    }
  }

  const rawCm = chosen.minCm + Math.random() * (chosen.maxCm - chosen.minCm);
  const sizeCm = Math.round(rawCm * 10) / 10;
  return { isBottle: false, species: chosen, sizeCm };
}
