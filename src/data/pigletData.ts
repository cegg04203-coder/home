import type { PigAccessory, PigletState } from '../types';
import { PIG_DREAM_LINES_ID, getAppLang } from '../i18n';

export interface PigFeedOption {
  id: 'carrot' | 'apple' | 'cake' | 'sweet_potato';
  icon: string;
  name: string;
  hungerGain: number;
  affectionGain: number;
  reaction: string;
}

export const PIG_FEED_OPTIONS: PigFeedOption[] = [
  {
    id: 'carrot',
    icon: '🥕',
    name: '脆嫩胡萝卜',
    hungerGain: 22,
    affectionGain: 8,
    reaction: '咔嚓咔嚓！最喜欢脆萝卜啦 🥕🐷',
  },
  {
    id: 'apple',
    icon: '🍎',
    name: '甜甜红苹果',
    hungerGain: 26,
    affectionGain: 12,
    reaction: '哼唧~ 果汁甜甜的好满足 🍎✨',
  },
  {
    id: 'cake',
    icon: '🍰',
    name: '草莓奶油蛋糕',
    hungerGain: 34,
    affectionGain: 18,
    reaction: '幸福到原地转圈圈啦 🍰💕',
  },
  {
    id: 'sweet_potato',
    icon: '🍠',
    name: '庭院烤红薯',
    hungerGain: 38,
    affectionGain: 20,
    reaction: '暖呼呼的流蜜红薯太香了 🍠🔥',
  },
];

export const PIG_ACCESSORIES: Array<{ id: PigAccessory; icon: string; name: string }> = [
  { id: 'none', icon: '✨', name: '原生态粉猪' },
  { id: 'bowtie', icon: '🎀', name: '绅士小领结' },
  { id: 'xmas_scarf', icon: '🧣', name: '圣诞红围巾' },
  { id: 'flower', icon: '🌼', name: '头顶小雏菊' },
];

export interface PigTreasureDef {
  id: string;
  icon: string;
  name: string;
  rarity: string;
  desc: string;
}

export const PIG_TREASURES: PigTreasureDef[] = [
  {
    id: 'black_truffle',
    icon: '🍄',
    name: '珍稀黑松露',
    rarity: '超稀有',
    desc: '小香猪最擅长的绝活！从林地老树根旁拱出的顶级美味。',
  },
  {
    id: 'four_leaf',
    icon: '🍀',
    name: '幸运四叶草',
    rarity: '幸运',
    desc: '藏在庭院三叶草丛里的四瓣嫩芽，带来一整天的温柔好运。',
  },
  {
    id: 'glow_pebble',
    icon: '🪨',
    name: '荧光鹅卵石',
    rarity: '罕见',
    desc: '吸饱了夜晚萤火虫微光的小石头，放在猪窝旁会悄悄发亮。',
  },
  {
    id: 'golden_acorn',
    icon: '🌰',
    name: '金色橡果',
    rarity: '限定',
    desc: '松鼠忘在树下的饱满金橡果，被小猪当成宝贝顶了回来。',
  },
  {
    id: 'amber_fossil',
    icon: '🟠',
    name: '松脂小琥珀',
    rarity: '稀有',
    desc: '封存着一小片远古松针的暖橙琥珀，在阳光下晶莹剔透。',
  },
  {
    id: 'star_shell',
    icon: '🐚',
    name: '星光小贝壳',
    rarity: '湖畔',
    desc: '湖畔浅滩退潮后留下的乳白小贝壳，听起来像有微风回响。',
  },
];

export const PIG_DREAM_LINES: string[] = [
  '呼噜… 梦到院子里长出比我还要大的黑松露啦 🍄💤',
  '嗯哼… 草莓奶油蛋糕上的大草莓真甜呀 🍰💤',
  'Zzz… 小橘猫别抢我的暖绒小毛毯… 🧡💤',
  '哼唧… 湖畔栈桥下面的鱼儿都在跟我招手呢 🐟💤',
  '呼呼… 今天又去草地打滚晒太阳啦，好开心 🫧💤',
  '嗯… 圣诞树下好像藏着好多胡萝卜礼盒 🥕🎄',
  'Zzz… 软绵绵的云朵吃起来像棉花糖吗… ☁️💤',
  '哼哼… 我是全别墅嗅觉最厉害的小猪侦探 👃💤',
  '呼噜… 烤红薯冒着热气好香好暖和呀 🍠💤',
  'Zzz… 要一直和大家住在暖木大别墅里… 💕💤',
];

export function pickRandomPigDreamLine(): string {
  const lang = getAppLang();
  const idx = Math.floor(Math.random() * PIG_DREAM_LINES.length);
  if (lang === 'id') return PIG_DREAM_LINES_ID[idx] ?? PIG_DREAM_LINES[idx];
  if (lang === 'bi') return `${PIG_DREAM_LINES[idx]} (${PIG_DREAM_LINES_ID[idx]})`;
  return PIG_DREAM_LINES[idx];
}

export function createDefaultPiglet(): PigletState {
  return {
    name: '小粉团',
    floor: 1,
    x: 18.7,
    y: 17.8,
    dir: 'left',
    pose: 'idle',
    poseUntil: 0,
    hunger: 82,
    affection: 20,
    dirty: false,
    followingPlayer: false,
    isSleeping: false,
    hasBlanket: false,
    sleepTarget: 'pen',
    accessory: 'none',
    bubbleText: '',
    bubbleUntil: 0,
    sniffSpot: null,
    treasures: {},
    lastUpdatedAt: 0,
  };
}

export function getPigAffectionLevel(affection: number): number {
  return Math.max(1, Math.floor(Math.max(0, affection) / 100) + 1);
}
