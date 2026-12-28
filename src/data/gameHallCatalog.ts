import { tx } from '../i18n';
import type { CharacterId, CostumeId, HatId } from '../types';
import type { PartyGameId } from '../systems/partyGames/types';

export type GameHallLaunchId =
  | PartyGameId
  | 'gomoku'
  | 'pictionary'
  | 'memory'
  | 'hideseek'
  | 'wordsync'
  | 'mastermind'
  | 'fishing';

export type GameHallCategory = 'story' | 'action' | 'word' | 'board';

export type GameNpcPropKind =
  | 'lantern'
  | 'lantern_walk'
  | 'pillow'
  | 'rope'
  | 'magnifier'
  | 'crystal'
  | 'helmet'
  | 'skewer'
  | 'palette'
  | 'choice_cards'
  | 'scroll'
  | 'energy'
  | 'bomb'
  | 'memory_cards'
  | 'code_pegs'
  | 'fishing_rod'
  | 'dice'
  | 'gobblet'
  | 'gomoku';

export interface GameHallEntry {
  id: GameHallLaunchId;
  icon: string;
  name: () => string;
  category: GameHallCategory;
  categoryBadge: () => string;
  categoryColor: string;
  pedestalAccent: string;
  npcChar: CharacterId;
  npcCostume: CostumeId;
  npcHat: HatId;
  propKind: GameNpcPropKind;
  /** World tile coordinates in the 24x24 Game Room (Hypixel arc layout) */
  tx: number;
  ty: number;
  /** Subtle spotlight flag for hero center games */
  featured?: boolean;
}

/**
 * Canonical catalog of all 17 villa minigames automatically displayed as
 * Hypixel-style clickable NPCs inside the 🎮 Game Room.
 *
 * Isometric coordinate note:
 *   sx = (tx - ty) * 32,  sy = (tx + ty) * 16
 *   u = tx + ty (screen Y row),  v = tx - ty (screen X col)
 * Three spacious arcs flanking the grand central red carpet ensure
 * >= 138px horizontal and >= 134px vertical spacing with zero signboard overlap.
 */
export const GAME_HALL_CATALOG: readonly GameHallEntry[] = [
  // === Row 1: Hero Spotlight Grand Arc — 5 Core Recommended Games ===
  {
    id: 'mastermind',
    icon: '🔐',
    name: () => tx('颜色密码', 'Kode Warna'),
    category: 'board',
    categoryBadge: () => tx('经典推理', '1A2B'),
    categoryColor: '#d98a3c',
    pedestalAccent: '#f5b851',
    npcChar: 'lin',
    npcCostume: 'detective_trench',
    npcHat: 'beret',
    propKind: 'code_pegs',
    tx: 2.8,
    ty: 12.6,
    featured: true,
  },
  {
    id: 'memory',
    icon: '🃏',
    name: () => tx('记忆卡片', 'Kartu Memori'),
    category: 'board',
    categoryBadge: () => tx('连击翻牌', 'Kartu'),
    categoryColor: '#d978c4',
    pedestalAccent: '#f59ee0',
    npcChar: 'lin',
    npcCostume: 'cozy_pajamas',
    npcHat: 'none',
    propKind: 'memory_cards',
    tx: 4.7,
    ty: 9.7,
    featured: true,
  },
  {
    id: 'pillowduel',
    icon: '🥊',
    name: () => tx('枕头大乱斗', 'Perang Bantal'),
    category: 'action',
    categoryBadge: () => tx('1v1 格斗', 'Duel 1v1'),
    categoryColor: '#e86f88',
    pedestalAccent: '#ff90a8',
    npcChar: 'milo',
    npcCostume: 'kigurumi_pajama',
    npcHat: 'bear_hood',
    propKind: 'pillow',
    tx: 6.9,
    ty: 6.9,
    featured: true,
  },
  {
    id: 'fishing',
    icon: '🎣',
    name: () => tx('轻松钓鱼', 'Mancing Santai'),
    category: 'action',
    categoryBadge: () => tx('8级图鉴', '40 Ikan'),
    categoryColor: '#48b8d0',
    pedestalAccent: '#70e0f5',
    npcChar: 'lin',
    npcCostume: 'island_resort',
    npcHat: 'straw_hat',
    propKind: 'fishing_rod',
    tx: 9.7,
    ty: 4.7,
    featured: true,
  },
  {
    id: 'bombgrid',
    icon: '💣',
    name: () => tx('双棋盘埋雷', 'Tebak Bom'),
    category: 'board',
    categoryBadge: () => tx('互埋3雷', '2×3×3'),
    categoryColor: '#e85d5d',
    pedestalAccent: '#ff7878',
    npcChar: 'milo',
    npcCostume: 'holiday_coat',
    npcHat: 'beanie',
    propKind: 'bomb',
    tx: 12.6,
    ty: 2.8,
    featured: true,
  },

  // === Row 2: Mid Wing Arc ===
  {
    id: 'lantern',
    icon: '🕯️',
    name: () => tx('雨夜守灯', 'Penjaga Lentera'),
    category: 'story',
    categoryBadge: () => tx('微恐解谜', 'Misteri'),
    categoryColor: '#d98a3c',
    pedestalAccent: '#f5b851',
    npcChar: 'lin',
    npcCostume: 'detective_trench',
    npcHat: 'beret',
    propKind: 'lantern',
    tx: 3.1,
    ty: 20.6,
  },
  {
    id: 'wordsync',
    icon: '🧠',
    name: () => tx('心电感应', 'Sinkron Kata'),
    category: 'action',
    categoryBadge: () => tx('同频默契', 'Telepati'),
    categoryColor: '#69a7f5',
    pedestalAccent: '#82c4ff',
    npcChar: 'lin',
    npcCostume: 'preppy_academy',
    npcHat: 'beret',
    propKind: 'crystal',
    tx: 5.0,
    ty: 18.4,
  },
  {
    id: 'scooter',
    icon: '🛵',
    name: () => tx('小摩托冲刺', 'Balap Motor'),
    category: 'action',
    categoryBadge: () => tx('海滨竞速', 'Balapan'),
    categoryColor: '#48b8d0',
    pedestalAccent: '#63daf2',
    npcChar: 'milo',
    npcCostume: 'island_resort',
    npcHat: 'baseball_cap',
    propKind: 'helmet',
    tx: 7.2,
    ty: 16.0,
  },
  {
    id: 'sate',
    icon: '🔥',
    name: () => tx('烤沙爹节奏', 'Bakar Sate'),
    category: 'action',
    categoryBadge: () => tx('节奏炭烤', 'Ritme'),
    categoryColor: '#e87c45',
    pedestalAccent: '#ff9d5c',
    npcChar: 'lin',
    npcCostume: 'batik_shirt',
    npcHat: 'straw_hat',
    propKind: 'skewer',
    tx: 9.4,
    ty: 13.6,
  },
  {
    id: 'pictionary',
    icon: '🎨',
    name: () => tx('你画我猜', 'Gambar Tebak'),
    category: 'action',
    categoryBadge: () => tx('像素画板', 'Gambar'),
    categoryColor: '#f082b4',
    pedestalAccent: '#ffa6cf',
    npcChar: 'lin',
    npcCostume: 'knit_cardigan',
    npcHat: 'beret',
    propKind: 'palette',
    tx: 13.6,
    ty: 9.4,
  },
  {
    id: 'wyr',
    icon: '⚡',
    name: () => tx('默契二选一', 'Pilih Mana'),
    category: 'word',
    categoryBadge: () => tx('文字默契', 'Pilihan'),
    categoryColor: '#f0b840',
    pedestalAccent: '#ffd966',
    npcChar: 'milo',
    npcCostume: 'retro_college',
    npcHat: 'beanie',
    propKind: 'choice_cards',
    tx: 16.0,
    ty: 7.2,
  },
  {
    id: 'wordchain',
    icon: '🔤',
    name: () => tx('尾字接龙', 'Sambung Kata'),
    category: 'word',
    categoryBadge: () => tx('双语接龙', 'Kata'),
    categoryColor: '#66bb6a',
    pedestalAccent: '#8ae08e',
    npcChar: 'lin',
    npcCostume: 'neo_chinese',
    npcHat: 'none',
    propKind: 'scroll',
    tx: 18.4,
    ty: 5.0,
  },
  {
    id: 'lanternWalk',
    icon: '🏮',
    name: () => tx('守灯·漫步版', 'Lentera · Jalan'),
    category: 'story',
    categoryBadge: () => tx('提灯探索', 'Eksplor'),
    categoryColor: '#e09848',
    pedestalAccent: '#ffd166',
    npcChar: 'milo',
    npcCostume: 'yellow_raincoat',
    npcHat: 'bucket_hat',
    propKind: 'lantern_walk',
    tx: 20.6,
    ty: 3.1,
  },

  // === Row 3: Front Wing Arc ===
  {
    id: 'energyclash',
    icon: '⚡',
    name: () => tx('蓄力对波', 'Adu Energi'),
    category: 'board',
    categoryBadge: () => tx('心理博弈', 'Energi'),
    categoryColor: '#36c9e8',
    pedestalAccent: '#5ef2ff',
    npcChar: 'milo',
    npcCostume: 'gym_sport',
    npcHat: 'sport_headband',
    propKind: 'energy',
    tx: 10.0,
    ty: 21.2,
  },
  {
    id: 'tongxin',
    icon: '🪢',
    name: () => tx('同心闯关', 'Tali Kompak'),
    category: 'action',
    categoryBadge: () => tx('绳索合作', 'Ko-op'),
    categoryColor: '#56c2a8',
    pedestalAccent: '#6ee7c8',
    npcChar: 'lin',
    npcCostume: 'gym_sport',
    npcHat: 'sport_headband',
    propKind: 'rope',
    tx: 12.2,
    ty: 19.0,
  },
  {
    id: 'hideseek',
    icon: '🙈',
    name: () => tx('别墅捉迷藏', 'Petak Umpet'),
    category: 'action',
    categoryBadge: () => tx('家具伪装', 'Prop Hunt'),
    categoryColor: '#9c7ce8',
    pedestalAccent: '#b798ff',
    npcChar: 'milo',
    npcCostume: 'casual_hoodie',
    npcHat: 'dino_hood',
    propKind: 'magnifier',
    tx: 14.4,
    ty: 16.8,
  },
  {
    id: 'snakes',
    icon: '🎲',
    name: () => tx('蛇梯棋', 'Ular Tangga'),
    category: 'board',
    categoryBadge: () => tx('掷骰攀梯', 'Dadu'),
    categoryColor: '#5cb874',
    pedestalAccent: '#7ee098',
    npcChar: 'milo',
    npcCostume: 'preppy_academy',
    npcHat: 'baseball_cap',
    propKind: 'dice',
    tx: 16.8,
    ty: 14.4,
  },
  {
    id: 'gobblet',
    icon: '⭕',
    name: () => tx('套娃井字棋', 'Gobblet'),
    category: 'board',
    categoryBadge: () => tx('大吃小', '3×3'),
    categoryColor: '#f0944d',
    pedestalAccent: '#ffb36b',
    npcChar: 'lin',
    npcCostume: 'retro_college',
    npcHat: 'bucket_hat',
    propKind: 'gobblet',
    tx: 19.0,
    ty: 12.2,
  },
  {
    id: 'gomoku',
    icon: '⚫',
    name: () => tx('五子棋', 'Gomoku'),
    category: 'board',
    categoryBadge: () => tx('黑白对弈', '15×15'),
    categoryColor: '#98a6b8',
    pedestalAccent: '#dce6f2',
    npcChar: 'milo',
    npcCostume: 'neo_chinese',
    npcHat: 'none',
    propKind: 'gomoku',
    tx: 21.2,
    ty: 10.0,
  },
];

export const GAME_HALL_BY_ID: Record<GameHallLaunchId, GameHallEntry> = Object.fromEntries(
  GAME_HALL_CATALOG.map((e) => [e.id, e])
) as Record<GameHallLaunchId, GameHallEntry>;
