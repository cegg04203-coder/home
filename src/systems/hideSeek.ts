import type { FloorId, PlayerState } from '../types';
import { HS_TEXT, tx } from '../i18n';

/**
 * 🙈 别墅捉迷藏（Hide & Seek）双人联机小游戏
 *
 * 权威模型：躲藏方（Hider）客户端是本局唯一知道藏身点的一方，
 * 负责阶段切换（躲藏 → 搜寻 → 结算）、定时线索与搜查判定。
 * 寻找方（Seeker）只收到「阶段 / 准备状态 / 线索文本 / 搜查结果 / 干扰音效」，
 * 永远拿不到藏身点 ID 与实时坐标，直到被找到、机会耗尽或倒计时结束才揭晓。
 */

export type HsZoneId = 'b1' | 'f1' | 'f2' | 'f3' | 'f4' | 'yard' | 'lake';
export type HsPhase = 'idle' | 'hiding' | 'seeking' | 'result';
export type HsSlot = 'host' | 'guest';
export type HsMode = 'classic' | 'prop_hunt';

export type HsPropSize = 'small' | 'large';

export interface HsPropDef {
  id: string;
  label: string;
  labelId: string;
  icon: string;
  size: HsPropSize;
}

export interface HsDecoyProp {
  id: string;
  propType: string;
  floor: FloorId;
  x: number;
  y: number;
  flipX: boolean;
  label: string;
}

export const HS_PROPS: HsPropDef[] = [
  { id: 'floor_lamp', label: '落地灯', labelId: 'Lampu Berdiri', icon: '🪔', size: 'large' },
  { id: 'plant_monstera', label: '龟背竹盆栽', labelId: 'Pot Monstera', icon: '🪴', size: 'large' },
  { id: 'radio', label: '复古收音机', labelId: 'Radio Retro', icon: '📻', size: 'small' },
  { id: 'chair', label: '木餐椅', labelId: 'Kursi Kayu', icon: '🪑', size: 'large' },
  { id: 'rattan_chair', label: '阳台藤椅', labelId: 'Kursi Rotan', icon: '🪑', size: 'large' },
  { id: 'nightstand_lamp', label: '小台灯', labelId: 'Lampu Meja', icon: '💡', size: 'small' },
  { id: 'easel', label: '木头画架', labelId: 'Kuda-kuda Lukis', icon: '🎨', size: 'large' },
  { id: 'prop_barrel', label: '木桶', labelId: 'Tong Kayu', icon: '🛢️', size: 'large' },
  { id: 'prop_boxes', label: '纸箱堆', labelId: 'Tumpukan Kardus', icon: '📦', size: 'large' },
  { id: 'prop_olive_pot', label: '橄榄树小盆栽', labelId: 'Pot Zaitun', icon: '🪴', size: 'small' },
  { id: 'prop_stool', label: '小圆凳', labelId: 'Bangku Bundar', icon: '🪑', size: 'small' },
  { id: 'prop_books', label: '书堆', labelId: 'Tumpukan Buku', icon: '📚', size: 'small' },
  { id: 'prop_flowerpot', label: '小花盆', labelId: 'Pot Bunga', icon: '🌷', size: 'small' },
  { id: 'prop_crate', label: '小木箱', labelId: 'Peti Kayu', icon: '🧰', size: 'large' },
  { id: 'prop_pillow', label: '抱枕', labelId: 'Bantal Sofa', icon: '🛋️', size: 'small' },
  { id: 'prop_bowl', label: '食盆', labelId: 'Mangkuk Hewan', icon: '🥣', size: 'small' },
  { id: 'prop_dumbbell', label: '哑铃', labelId: 'Dumbbell', icon: '🏋️', size: 'small' },
  { id: 'prop_kettlebell', label: '壶铃', labelId: 'Kettlebell', icon: '🔔', size: 'small' },
  { id: 'prop_yoga_mat', label: '瑜伽垫', labelId: 'Matras Yoga', icon: '🧘', size: 'small' },
  { id: 'prop_swim_ring', label: '泳圈', labelId: 'Ban Renang', icon: '🛟', size: 'small' },
  { id: 'prop_shaker', label: '摇摇杯', labelId: 'Botol Shaker', icon: '🥤', size: 'small' },
  { id: 'prop_squat_stand', label: '深蹲架组件', labelId: 'Rak Squat Mini', icon: '🏋️', size: 'large' },
];

export function getHsPropLabel(def: HsPropDef): string {
  return tx(def.label, def.labelId, ' ');
}

export interface HsConfig {
  gameId: string;
  mode?: HsMode;
  hiderSlot: HsSlot;
  blackout: boolean;
  zones: HsZoneId[];
  round: number;
  decoys?: HsDecoyProp[];
}

type HsInviteCfg = Omit<HsConfig, 'gameId'>;

export interface HsRemotePropState {
  propType: string | null;
  propFlip?: boolean;
  locked: boolean;
  floor: FloorId;
  x: number;
  y: number;
}

export type HideSeekMsg =
  | { k: 'invite'; inviteId: string; cfg: HsInviteCfg; fromName: string }
  | { k: 'accept'; inviteId: string }
  | { k: 'decline'; inviteId: string; byName: string }
  | { k: 'start'; cfg: HsConfig; hidingMs: number }
  | { k: 'ready_state'; gameId: string; hidden: boolean }
  | { k: 'seek_start'; gameId: string; seekMs: number }
  /** hideSeekState：阶段同步 / 拉取（req=true 表示请求对端回传其当前阶段）。QoS 1，用于倒计时归零兜底与断线重连后拉取最新阶段 */
  | { k: 'hideSeekState'; gameId: string; phase: HsPhase; remainMs: number; hidden: boolean; req: boolean }
  | { k: 'hint'; gameId: string; n: 1 | 2; text: string }
  | { k: 'check'; gameId: string; spotId: string }
  | { k: 'check_result'; gameId: string; spotId: string; found: boolean }
  | { k: 'prop_state'; gameId: string; propType: string | null; locked: boolean; propFlip?: boolean; floor?: FloorId; x?: number; y?: number }
  | { k: 'prop_check'; gameId: string; hitPlayer: boolean; furnId?: string }
  | { k: 'seeker_hp'; gameId: string; hp: number }
  | { k: 'noise'; gameId: string; sound: 'meow' | 'musicbox'; sameFloor: boolean; spotId?: string }
  | { k: 'taunt'; gameId: string; sound: 'oink' | 'sneeze' | 'dumbbell' | 'whistle' | 'knock'; sameFloor: boolean }
  | {
      k: 'end';
      gameId: string;
      winner: 'seeker' | 'hider';
      endReason?: 'found' | 'timeout' | 'exhausted';
      spotId: string | null;
      seekMs: number;
      checks: number;
      misses: number;
      hiderName: string;
      seekerName: string;
      propType?: string | null;
      propSize?: HsPropSize;
      scoreBonus?: number;
      seekerHp?: number;
    }
  | { k: 'exit'; gameId: string | null; byName: string; phase: HsPhase };

export interface HsSpot {
  id: string;
  zone: HsZoneId;
  floor: FloorId;
  x: number;
  y: number;
  r: number;
  icon: string;
  label: string;
  indoor: boolean;
  hint: string;
}

export const HS_ZONE_LABELS: Record<HsZoneId, string> = {
  b1: '🍷 B1 地下室',
  f1: '🛋️ 1F 客厅与厨房',
  f2: '🛏️ 2F 主卧与书房',
  f3: '🔭 3F 阁楼与露台',
  f4: '🏋️ 4F 健身房与阳台泳池',
  yard: '🌿 庭院花房',
  lake: '🌊 湖畔林地',
};

const ALL_HS_ZONES: HsZoneId[] = ['b1', 'f1', 'f2', 'f3', 'f4', 'yard', 'lake'];

/** 38 个全庄园固定藏身点（覆盖 B1 / 1F / 2F / 3F / 4F / 庭院 / 湖畔，坐标取自 villaMaps 现有家具） */
export const HS_SPOTS: HsSpot[] = [
  // === B1 地下室（5） ===
  { id: 'b1_vinyl_radio', zone: 'b1', floor: 0, x: 2.3, y: 9.8, r: 2.9, icon: '📻', label: 'B1 听音台后', indoor: true, hint: '附近有微凉的地下室空气，隐约能听到轻微的回声与黑胶底噪' },
  { id: 'b1_plant_left', zone: 'b1', floor: 0, x: 2.2, y: 16.4, r: 2.8, icon: '🪴', label: 'B1 绿植阴角', indoor: true, hint: '空气微凉安静，隐约能听到轻微的回声与泥土气息' },
  { id: 'b1_shelf_l', zone: 'b1', floor: 0, x: 14.4, y: 4.2, r: 2.9, icon: '🗄️', label: 'B1 典藏储物架后', indoor: true, hint: '附近有微凉的木桶与旧储物间气息，好像还有轻轻的回声' },
  { id: 'b1_shelf_r', zone: 'b1', floor: 0, x: 21.1, y: 4.6, r: 2.9, icon: '📦', label: 'B1 收纳架阴影', indoor: true, hint: '周围有淡淡的纸箱与旧木架味道，隐约能听到轻微回声' },
  { id: 'b1_secret_sofa', zone: 'b1', floor: 0, x: 16.6, y: 15.2, r: 3.1, icon: '🛋️', label: 'B1 秘密沙发后', indoor: true, hint: '附近有深色木地板的微凉气息，安静得能听到轻轻的回声' },

  // === 1F 客厅 & 厨房（7） ===
  { id: 'f1_radio', zone: 'f1', floor: 1, x: 1.9, y: 5.5, r: 2.7, icon: '📻', label: '玄关收音机旁', indoor: true, hint: '玄关处飘着淡淡的白噪音，好像离大门不远' },
  { id: 'f1_fridge', zone: 'f1', floor: 1, x: 1.9, y: 12.6, r: 2.8, icon: '🧊', label: '1F 冰箱旁', indoor: true, hint: '隐约听到冰箱压缩机「嗡——」的低鸣，还有牛奶和蛋糕的甜香' },
  { id: 'f1_cake_counter', zone: 'f1', floor: 1, x: 2.4, y: 17.0, r: 2.7, icon: '🧁', label: '烘焙料理台下', indoor: true, hint: '附近飘着黄油与烤面包的甜香，好像就在料理台附近' },
  { id: 'f1_dining_table', zone: 'f1', floor: 1, x: 8.8, y: 18.8, r: 2.9, icon: '🍽️', label: '餐桌底下', indoor: true, hint: '附近飘着饭菜香，还有木椅子吱呀的声音' },
  { id: 'f1_sofa', zone: 'f1', floor: 1, x: 13.8, y: 10.3, r: 3.0, icon: '🛋️', label: '壁炉沙发后', indoor: true, hint: '隐约听到壁炉柴火噼啪作响，暖烘烘的' },
  { id: 'f1_fiddle_leaf', zone: 'f1', floor: 1, x: 16.8, y: 7.4, r: 2.9, icon: '🪴', label: '琴叶榕绿植角', indoor: true, hint: '附近有宽大翠绿的叶片清香，还有一盏暖洋洋的落地小灯' },
  { id: 'f1_pig_pen', zone: 'f1', floor: 1, x: 19.8, y: 18.4, r: 3.0, icon: '🐷', label: '小猪窝旁', indoor: true, hint: '附近传来小猪均匀的小呼噜，还有干草的味道' },

  // === 2F 主卧 & 书房（6） ===
  { id: 'f2_double_bed', zone: 'f2', floor: 2, x: 5.0, y: 11.2, r: 3.3, icon: '🛏️', label: '2F 双人床底', indoor: true, hint: '附近有柔软被褥和薰衣草枕头的味道' },
  { id: 'f2_plant_bedroom', zone: 'f2', floor: 2, x: 2.3, y: 16.8, r: 2.8, icon: '🪴', label: '主卧龟背竹后', indoor: true, hint: '附近很安静，能闻到窗帘与盆栽叶子的清香' },
  { id: 'f2_easel', zone: 'f2', floor: 2, x: 15.8, y: 6.4, r: 2.8, icon: '🎨', label: '画室画架后', indoor: true, hint: '空气里有淡淡的颜料和木头画架味道' },
  { id: 'f2_bookshelf', zone: 'f2', floor: 2, x: 13.4, y: 11.4, r: 2.8, icon: '📚', label: '书房书架后', indoor: true, hint: '附近有浓浓的书香，好像还有纸页轻轻翻动' },
  { id: 'f2_study_desk', zone: 'f2', floor: 2, x: 18.6, y: 12.2, r: 2.8, icon: '🖋️', label: '书房书桌下', indoor: true, hint: '附近有墨水与台灯的暖光，密码箱好像在滴答作响' },
  { id: 'f2_rattan_1', zone: 'f2', floor: 2, x: 16.2, y: 18.6, r: 3.0, icon: '🪑', label: '2F 阳台藤椅后', indoor: true, hint: '好像有风吹过阳台纱帘，还能闻到远处的花草气息' },

  // === 3F 阁楼 & 观星台（5） ===
  { id: 'f3_shelf_1', zone: 'f3', floor: 3, x: 2.4, y: 7.4, r: 2.9, icon: '📖', label: '阁楼藏书架后', indoor: true, hint: '附近有高处静谧的空气，还有老木头书架与诗集的味道' },
  { id: 'f3_sofa', zone: 'f3', floor: 3, x: 6.4, y: 11.8, r: 3.1, icon: '🛋️', label: '阁楼阅读沙发后', indoor: true, hint: '隐约有毛毯和壁炉余温的味道，好像在很高的楼层' },
  { id: 'f3_radio', zone: 'f3', floor: 3, x: 2.1, y: 17.4, r: 2.8, icon: '🎶', label: '阁楼黑胶角', indoor: true, hint: '附近有微微的木地板吱呀声和黑胶唱片盒的气息' },
  { id: 'f3_telescope', zone: 'f3', floor: 3, x: 19.6, y: 11.6, r: 2.9, icon: '🔭', label: '天文望远镜旁', indoor: true, hint: '风从很高的地方吹来，隐约有金属支架与夜空的气息' },
  { id: 'f3_rattan_2', zone: 'f3', floor: 3, x: 19.0, y: 17.6, r: 3.0, icon: '🌌', label: '观星露台藤椅后', indoor: true, hint: '耳边有高空微微的风声，抬头仿佛能看见星光' },

  // === 4F 现代健身房 & 悬挑阳台小泳池（5） ===
  { id: 'f4_squat_rack', zone: 'f4', floor: 4, x: 2.6, y: 7.4, r: 3.0, icon: '🏋️', label: '深蹲架后', indoor: true, hint: '隐约听到金属杠铃片碰撞声，脚下是带磨砂质感的深灰橡胶地垫' },
  { id: 'f4_treadmill', zone: 'f4', floor: 4, x: 2.6, y: 14.2, r: 2.9, icon: '🏃', label: '跑步机侧', indoor: true, hint: '附近有跑步机青蓝面板的微光，空气里有清爽的冷白顶灯与运动毛巾味' },
  { id: 'f4_yoga_screen', zone: 'f4', floor: 4, x: 10.6, y: 16.2, r: 2.9, icon: '🧘', label: '瑜伽垫屏风角', indoor: true, hint: '就在长虹磨砂屏风与瑜伽垫附近，回头还能看到全景落地镜的反光' },
  { id: 'f4_pool_corner', zone: 'f4', floor: 4, x: 14.4, y: 15.2, r: 3.0, icon: '🏊', label: '悬挑池边转角', indoor: false, hint: '空气里有微凉的泳池水汽，透明玻璃护栏外就是高空微风与树梢' },
  { id: 'f4_elevator_corner', zone: 'f4', floor: 4, x: 11.2, y: 4.8, r: 2.7, icon: '🛗', label: '4F 健身房入口转角', indoor: true, hint: '就在顶楼现代健身房与悬挑泳池交界附近，隐约传来水波与器械轻响' },

  // === 庭院花房（5） ===
  { id: 'yard_tree_1', zone: 'yard', floor: 'yard', x: 2.3, y: 5.8, r: 2.9, icon: '🌲', label: '庭院松树后', indoor: false, hint: '空气里有清凉的松针香，耳边还有轻微的风声' },
  { id: 'yard_swing', zone: 'yard', floor: 'yard', x: 5.6, y: 12.2, r: 3.2, icon: '🪢', label: '木藤秋千后', indoor: false, hint: '好像听到绳子吱呀吱呀地轻轻摇晃' },
  { id: 'yard_log_bench', zone: 'yard', floor: 'yard', x: 4.6, y: 18.8, r: 2.9, icon: '🔥', label: '篝火木凳旁', indoor: false, hint: '隐约有篝火的烟熏味和烤棉花糖的甜香' },
  { id: 'yard_plot_1', zone: 'yard', floor: 'yard', x: 19.2, y: 6.2, r: 2.9, icon: '🌷', label: '玻璃花房绿植丛', indoor: false, hint: '附近有浓浓的花草气息，玻璃上还凝着小水珠' },
  { id: 'yard_tree_2', zone: 'yard', floor: 'yard', x: 21.6, y: 16.2, r: 2.9, icon: '🌳', label: '花房旁常青树后', indoor: false, hint: '附近有泥土和树叶沙沙作响的声音，离水池不远' },

  // === 湖畔林地（5） ===
  { id: 'lake_tree_hollow', zone: 'lake', floor: 'lake', x: 4.4, y: 4.2, r: 3.1, icon: '🌳', label: '湖畔老树洞', indoor: false, hint: '附近有青苔和树皮的味道，还有啄木鸟笃笃声' },
  { id: 'lake_tree_sw', zone: 'lake', floor: 'lake', x: 2.5, y: 18.8, r: 2.9, icon: '🌲', label: '林间松树阴影', indoor: false, hint: '周围林木安静，空气里飘着松脂与湿润青草香' },
  { id: 'lake_picnic_basket', zone: 'lake', floor: 'lake', x: 7.9, y: 16.7, r: 2.9, icon: '🧺', label: '野餐篮旁', indoor: false, hint: '附近有三明治与果酱的香味，远处还有轻轻的水声' },
  { id: 'lake_reeds', zone: 'lake', floor: 'lake', x: 12.4, y: 14.8, r: 2.8, icon: '🌾', label: '湖畔芦苇丛', indoor: false, hint: '好像在有水声的地方，芦苇沙沙作响' },
  { id: 'lake_lantern_pier', zone: 'lake', floor: 'lake', x: 12.6, y: 9.4, r: 2.8, icon: '🪵', label: '栈桥边灯柱后', indoor: false, hint: '脚下隐约有木板回响和轻轻拍岸的湖水声' },
];

export function getHsSpot(id: string | null | undefined): HsSpot | null {
  if (!id) return null;
  return HS_SPOTS.find((s) => s.id === id) ?? null;
}

const HIDING_MS = 20_000;
const SEEK_MS = 90_000;
const CHECK_COOLDOWN_MS = 3_000;
const PROP_CHECK_COOLDOWN_MS = 2_000;
const PROP_MAX_HP = 100;
const PROP_HP_LOSS = 20;
const PROP_FREE_PROBE_MS = 30_000;
const MAX_SEEK_CHECKS = 6;
const MAX_NOISE_USES = 2;
const TAUNT_COOLDOWN_MS = 12_000;
const FEVER_TIME_MS = 20_000;
const RELOCATE_MS = 4_000;
const RE_DISGUISE_MS = 15_000;
const PROP_GLINT_MS = 720;
const DECOY_SHAKE_MS = 3_200;
/** 闭眼倒计时归零后，若这段时间内仍未收到躲藏方的阶段同步包，则寻找方本地兜底切入搜寻阶段 */
const HIDING_SYNC_FALLBACK_MS = 1_500;

const SPECTATOR_FLOORS: Array<{ id: FloorId; label: string }> = [
  { id: 0, label: 'B1' },
  { id: 1, label: '1F' },
  { id: 2, label: '2F' },
  { id: 3, label: '3F' },
  { id: 4, label: '4F' },
  { id: 'yard', label: '庭院' },
  { id: 'lake', label: '湖畔' },
];

/** 烛光停电模式保留暖光的光源（世界坐标） */
const WARM_GLOWS: Partial<Record<string, { x: number; y: number; r: number }[]>> = {
  '0': [{ x: 6.2, y: 7.4, r: 1.15 }], // B1 砖砌暖炉
  '1': [
    { x: 10.3, y: 9.1, r: 1.25 }, // 壁炉
    { x: 16.8, y: 7.4, r: 1.15 }, // 琴叶榕暖光落地灯
    { x: 19.8, y: 18.4, r: 0.8 }, // 小猪窝夜灯
  ],
  '3': [{ x: 2.2, y: 12.6, r: 1.15 }], // 3F 阁楼壁炉
  '4': [
    { x: 2.6, y: 14.2, r: 0.9 }, // 4F 跑步机控制台微光
    { x: 16.6, y: 9.6, r: 1.25 }, // 4F 悬挑泳池底蓝暖灯（北）
    { x: 19.4, y: 13.0, r: 1.25 }, // 4F 悬挑泳池底蓝暖灯（南）
  ],
  yard: [{ x: 17.7, y: 8.1, r: 1.5 }], // 玻璃花房
  lake: [{ x: 12.6, y: 9.4, r: 1.0 }], // 栈桥暖光灯
};

export interface HideSeekHooks {
  isConnected: () => boolean;
  getRole: () => 'solo' | 'host' | 'guest';
  getLocalName: () => string;
  getPartnerName: () => string;
  getLocalPlayer: () => PlayerState;
  /** 原始伙伴状态（寻找方被屏蔽时为 null） */
  getRemotePlayer: () => PlayerState | null;
  send: (msg: HideSeekMsg, reliable?: boolean) => void;
  toast: (msg: string) => void;
  pushSystemChat: (text: string, celebration?: boolean) => void;
  worldToScreen: (x: number, y: number, lift?: number) => { x: number; y: number };
  getZoom: () => number;
  spawnBurst: (x: number, y: number, kind: 'confetti' | 'star' | 'heart' | 'sparkle', n: number) => void;
  playMeow: () => void;
  playMusicBox: () => void;
  playPigOink: () => void;
  playSneeze: () => void;
  playWoodKnock: () => void;
  playDumbbellClink: () => void;
  playWhistle: () => void;
  playFeverTick: (urgent: boolean) => void;
  playRadarPing: (detected: boolean) => void;
  playCelebration: () => void;
  playPop: (pitch?: number) => void;
  playLowThud: () => void;
  triggerScreenShake: (ms?: number, amp?: number) => void;
  getPropPreviewDataUrl: (propType: string) => string;
  findNearestRealFurniture: (floor: FloorId, x: number, y: number, radius: number) => { id: string; label: string; x: number; y: number } | null;
  snapLocalToWalkableTileCenter: () => { floor: FloorId; x: number; y: number };
  generatePropDecoys: (zones: HsZoneId[]) => HsDecoyProp[];
  snapCameraToPlayer: () => void;
  onSpectatorFloorChange: (floor: FloorId) => void;
  setLocalBubble: (text: string, ms: number) => void;
  syncPlayerNow: (reliable: boolean) => void;
  /** 自动藏身时把本地玩家传送到藏身点附近的可站立位置 */
  teleportLocalNear: (floor: FloorId, x: number, y: number) => void;
  onGameStart: (localIsHider: boolean) => void;
  onGameEnd: () => void;
  isOtherModalOpen: () => boolean;
}

const rid = () => Math.random().toString(36).slice(2, 9);

export class HideSeekController {
  private hooks: HideSeekHooks;

  public phase: HsPhase = 'idle';
  private cfg: HsConfig | null = null;
  private localIsHider = false;
  private phaseStartedAt = 0;
  private phaseEndsAt = 0;
  private lastTimerSec = -1;

  // hider-only
  private hiddenSpotId: string | null = null;
  private hiderLocked = false;
  private selectedPropType: string | null = null;
  private propFlip = false;
  private propLocked = false;
  private reDisguiseUsed = false;
  private reDisguiseUntil = 0;
  private propGlintUntil = 0;
  private hintsSent = 0;
  private noiseUsedCount = 0;
  private tauntCooldownUntil = 0;
  private feverAnnounced = false;
  private relocateUsed = false;
  private relocateUntil = 0;
  private decoySpotId: string | null = null;
  private decoyUntil = 0;
  private hiderChecks = 0;
  private hiderMisses = 0;

  // shared per-round prop hunt decoys (cleared on round end)
  private decoys: HsDecoyProp[] = [];

  // spectator (hider-only, anti-cheat: local preview camera only!)
  private spectatorActive = false;
  private spectatorFloor: FloorId = 1;

  // seeker-only (strictly local anti-cheat state: NEVER broadcast!)
  private partnerHidden = false;
  private seekerHp = PROP_MAX_HP;
  private remoteProp: HsRemotePropState | null = null;
  private verifiedFurnitureIds = new Set<string>();
  private radarUsed = false;
  private checkCooldownUntil = 0;
  private pendingCheckSpot: string | null = null;
  private checkedSpots = new Set<string>();
  private seekerChecks = 0;
  private seekerMisses = 0;
  private freeProbeEndedAnnounced = false;
  /** 寻找方：倒计时归零后因未收到同步包而本地兜底进入搜寻阶段 */
  private fallbackSeek = false;

  private hints: string[] = [];
  private pendingInvite: { inviteId: string; cfg: HsInviteCfg } | null = null;
  private incomingInvite: { inviteId: string; cfg: HsInviteCfg; fromName: string } | null = null;
  private partnerLeftResult = false;
  private lastResult: Extract<HideSeekMsg, { k: 'end' }> | null = null;

  // DOM
  private darkEl: HTMLDivElement;
  private markersEl: HTMLDivElement;
  private markerPool = new Map<string, HTMLDivElement>();
  private panelEl: HTMLDivElement;
  private spectatorEl: HTMLDivElement;
  private propPickerEl: HTMLDivElement;
  private curtainEl: HTMLDivElement;
  private modalEl: HTMLDivElement;
  private modalCard: HTMLDivElement;
  private confettiEl: HTMLDivElement;
  private hintPopEl: HTMLDivElement;
  public modalOpen = false;
  private propPickerOpen = false;

  constructor(hooks: HideSeekHooks) {
    this.hooks = hooks;

    this.darkEl = this.mk('div', 'hs-dark hidden');
    this.markersEl = this.mk('div', 'hs-markers hidden');
    this.panelEl = this.mk('div', 'hs-panel hidden');
    this.spectatorEl = this.mk('div', 'hs-spectator hidden');
    this.propPickerEl = this.mk('div', 'modal-overlay hs-modal hidden');
    this.curtainEl = this.mk('div', 'hs-curtain hidden');
    this.hintPopEl = this.mk('div', 'hs-hint-pop hidden');
    this.confettiEl = this.mk('div', 'hs-confetti');
    this.modalEl = this.mk('div', 'modal-overlay hs-modal hidden');
    this.modalCard = document.createElement('div');
    this.modalCard.className = 'modal-card hs-card';
    this.modalEl.appendChild(this.modalCard);

    const hudRoot = document.getElementById('hud-root');
    // Darkness / markers sit between canvas and HUD
    for (const el of [this.darkEl, this.markersEl]) {
      if (hudRoot) document.body.insertBefore(el, hudRoot);
      else document.body.appendChild(el);
    }
    document.body.append(this.panelEl, this.spectatorEl, this.hintPopEl, this.curtainEl, this.confettiEl, this.propPickerEl, this.modalEl);

    this.panelEl.addEventListener('click', (e) => this.onPanelClick(e));
    this.spectatorEl.addEventListener('click', (e) => this.onSpectatorClick(e));
    this.propPickerEl.addEventListener('click', (e) => this.onPropPickerClick(e));
    this.curtainEl.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-hs]');
      if (btn?.dataset.hs === 'exit') this.exitGame();
    });
  }

  private mk(tag: 'div', cls: string): HTMLDivElement {
    const el = document.createElement(tag);
    el.className = cls;
    return el;
  }

  // ===================== Public query API for main.ts =====================

  public isActive(): boolean {
    return this.phase === 'hiding' || this.phase === 'seeking';
  }

  public getMode(): HsMode {
    return this.cfg?.mode === 'prop_hunt' ? 'prop_hunt' : 'classic';
  }

  public isPropHunt(): boolean {
    return this.isActive() && this.getMode() === 'prop_hunt';
  }

  public isLocalHider(): boolean {
    return this.localIsHider;
  }

  /** 躲藏者进入隐藏/锁定伪装状态后解锁「自由观战视角」 */
  public isSpectatorUnlocked(): boolean {
    if (!this.isActive() || !this.localIsHider) return false;
    if (this.isRelocating() || this.isReDisguising()) return false;
    return this.getMode() === 'prop_hunt' ? this.propLocked : this.hiderLocked || this.phase === 'seeking';
  }

  public isReDisguising(): boolean {
    return this.isPropHunt() && this.localIsHider && this.phase === 'seeking' && performance.now() < this.reDisguiseUntil;
  }

  public isPropGlinting(): boolean {
    return this.isPropHunt() && performance.now() < this.propGlintUntil;
  }

  public getDecoys(): HsDecoyProp[] {
    return this.isPropHunt() ? this.decoys : [];
  }

  /** 仅寻找方本地视角使用的「✅ 已验真」家具 ID 集合（绝不广播） */
  public getVerifiedFurnitureIds(): ReadonlySet<string> {
    if (!this.isPropHunt() || this.localIsHider || this.phase !== 'seeking') return new Set();
    return this.verifiedFurnitureIds;
  }

  public refreshLanguage(): void {
    if (this.isActive()) {
      this.renderAll();
    } else if (this.modalOpen && this.phase === 'result' && this.lastResult) {
      this.renderResultModal();
    }
  }

  public isSpectating(): boolean {
    return this.spectatorActive && this.isSpectatorUnlocked();
  }

  public getViewFloor(): FloorId {
    if (this.isSpectating()) return this.spectatorFloor;
    return this.hooks.getLocalPlayer().floor;
  }

  public getLocalPropType(): string | null {
    if (!this.isPropHunt() || !this.localIsHider) return null;
    return this.selectedPropType;
  }

  public getLocalPropFlip(): boolean {
    if (!this.isPropHunt() || !this.localIsHider) return false;
    return this.propFlip;
  }

  public isFeverTime(): boolean {
    if (this.phase !== 'seeking') return false;
    const remain = this.phaseEndsAt - performance.now();
    return remain > 0 && remain <= FEVER_TIME_MS;
  }

  private isInFreeProbePeriod(now: number): boolean {
    return this.phase === 'seeking' && this.getMode() === 'prop_hunt' && now - this.phaseStartedAt < PROP_FREE_PROBE_MS;
  }

  public getSpeedMultiplier(): number {
    if (!this.localIsHider && this.isFeverTime()) return 1.15;
    return 1;
  }

  public shouldHideLocalLabel(): boolean {
    if (!this.isPropHunt() || !this.localIsHider) return false;
    return this.propLocked && Boolean(this.selectedPropType);
  }

  public getRemotePropState(): HsRemotePropState | null {
    if (!this.isPropHunt() || this.localIsHider) return null;
    if (this.phase !== 'seeking') return null;
    return this.remoteProp;
  }

  public getSeekerHp(): number {
    return this.seekerHp;
  }

  /** 寻找方：经典模式完全隐藏伙伴；家具伪装模式仅在搜寻期显示伪装后的伙伴家具 */
  public shouldMaskRemote(): boolean {
    if (!this.isActive() || this.localIsHider) return false;
    if (this.getMode() === 'prop_hunt' && this.phase === 'seeking' && this.remoteProp?.propType) {
      return false;
    }
    return true;
  }

  /** 躲藏方：停止广播实时坐标（观战视角也绝不广播） */
  public suppressLocalBroadcast(): boolean {
    return this.isActive() && this.localIsHider;
  }

  public isRelocating(): boolean {
    return this.isActive() && this.localIsHider && this.phase === 'seeking' && this.getMode() === 'classic' && performance.now() < this.relocateUntil;
  }

  public isMovementLocked(): boolean {
    if (!this.isActive()) return false;
    if (this.localIsHider) {
      if (this.getMode() === 'prop_hunt') {
        if (this.isReDisguising()) return false;
        return this.propLocked || this.phase === 'seeking';
      }
      if (this.isRelocating()) return false;
      return this.hiderLocked || this.phase === 'seeking';
    }
    return this.phase === 'hiding';
  }

  public isBlackoutOn(): boolean {
    return this.phase === 'seeking' && Boolean(this.cfg?.blackout);
  }

  private allowedSpots(): HsSpot[] {
    const zones = this.cfg?.zones ?? ALL_HS_ZONES;
    return HS_SPOTS.filter((s) => zones.includes(s.zone));
  }

  private nearestSpot(): HsSpot | null {
    const p = this.hooks.getLocalPlayer();
    let best: HsSpot | null = null;
    let bestD = Infinity;
    for (const s of this.allowedSpots()) {
      if (s.floor !== p.floor) continue;
      const d = Math.hypot(p.x - s.x, p.y - s.y);
      if (d <= s.r && d < bestD) {
        bestD = d;
        best = s;
      }
    }
    return best;
  }

  public getActionLabel(keySuffix: string): string | null {
    if (!this.isActive()) return null;
    if (this.localIsHider) {
      if (this.getMode() === 'prop_hunt') {
        if (this.isReDisguising()) {
          return `${HS_TEXT.btnLockProp()}${keySuffix}`;
        }
        if (this.propLocked || this.phase === 'seeking') return `${tx('🤫 嘘…伪装中', '🤫 Menyamar…')}${keySuffix}`;
        return this.selectedPropType ? `${HS_TEXT.btnLockProp()}${keySuffix}` : `${HS_TEXT.btnPickProp()}${keySuffix}`;
      }
      if (this.isRelocating()) {
        const s = this.nearestSpot();
        return s ? `🤫 重新躲进 · ${s.label}${keySuffix}` : `🏃 转移中 ${((this.relocateUntil - performance.now()) / 1000).toFixed(1)}s`;
      }
      if (this.phase === 'seeking' || this.hiderLocked) return `${tx('🤫 嘘…躲藏中', '🤫 Bersembunyi…')}${keySuffix}`;
      const s = this.nearestSpot();
      return s ? `🤫 躲在这里 · ${s.label}${keySuffix}` : null;
    }
    if (this.phase === 'hiding') return tx('🙈 闭眼数数中…', '🙈 Menutup mata…');
    const now = performance.now();
    if (this.getMode() === 'prop_hunt') {
      if (this.seekerHp <= 0) return null;
      const target = this.getNearestPropHuntTarget();
      if (!target) return null;
      if (now < this.checkCooldownUntil) {
        return `⏳ ${tx('冷却', 'Tunggu')} ${((this.checkCooldownUntil - now) / 1000).toFixed(1)}s`;
      }
      if (target.kind === 'furniture' && this.verifiedFurnitureIds.has(target.id)) {
        return `✅ ${tx('已验真', 'Asli')} · ${target.label}`;
      }
      return `${tx('👀 辨认检查', '👀 Periksa')} · ${target.label}${keySuffix}`;
    }
    if (this.seekerChecks >= MAX_SEEK_CHECKS) return null;
    const s = this.nearestSpot();
    if (!s) return null;
    if (now < this.checkCooldownUntil) {
      return `⏳ ${tx('冷却', 'Tunggu')} ${((this.checkCooldownUntil - now) / 1000).toFixed(1)}s`;
    }
    return `${tx('👀 掀开查看', '👀 Cek')} · ${s.label}${keySuffix}`;
  }

  private getNearestPropHuntTarget(): { kind: 'player' | 'furniture'; id: string; label: string; x: number; y: number } | null {
    const p = this.hooks.getLocalPlayer();
    const r = this.remoteProp;
    let bestPlayerDist = Infinity;
    if (r && r.propType && r.floor === p.floor) {
      const d = Math.hypot(p.x - r.x, p.y - r.y);
      if (d <= 2.6) bestPlayerDist = d;
    }
    let bestFurn: { id: string; label: string; x: number; y: number; dist: number } | null = null;
    const furn = this.hooks.findNearestRealFurniture(p.floor, p.x, p.y, 2.6);
    if (furn) {
      bestFurn = { id: furn.id, label: furn.label.split('（')[0], x: furn.x, y: furn.y, dist: Math.hypot(p.x - furn.x, p.y - furn.y) };
    }
    // Check per-round random static Decoy props on this floor (treated identically to real furniture!)
    for (const dec of this.decoys) {
      if (dec.floor !== p.floor) continue;
      const d = Math.hypot(p.x - dec.x, p.y - dec.y);
      if (d <= 2.6 && (!bestFurn || d < bestFurn.dist)) {
        bestFurn = { id: dec.id, label: dec.label, x: dec.x, y: dec.y, dist: d };
      }
    }
    if (bestFurn) {
      if (bestPlayerDist <= bestFurn.dist + 0.15 && r) {
        return { kind: 'player', id: 'remote_prop', label: tx('可疑摆件', 'Benda Mencurigakan'), x: r.x, y: r.y };
      }
      return { kind: 'furniture', id: bestFurn.id, label: bestFurn.label, x: bestFurn.x, y: bestFurn.y };
    }
    if (bestPlayerDist < Infinity && r) {
      return { kind: 'player', id: 'remote_prop', label: tx('可疑摆件', 'Benda Mencurigakan'), x: r.x, y: r.y };
    }
    return null;
  }

  /** 返回 true 表示已被捉迷藏逻辑接管（主程序不再处理普通交互） */
  public handlePrimaryAction(): boolean {
    if (!this.isActive() || !this.cfg) return false;
    const now = performance.now();
    if (this.localIsHider) {
      if (this.getMode() === 'prop_hunt') {
        if (this.isReDisguising()) {
          if (!this.selectedPropType) {
            this.openPropPicker();
            return true;
          }
          this.lockPropDisguise();
          return true;
        }
        if (this.propLocked || this.phase === 'seeking') {
          this.hooks.toast(tx('🤫 嘘…你已锁定伪装，别露出破绽！', '🤫 Sst… Wujud terkunci, jangan ketahuan!'));
          return true;
        }
        if (!this.selectedPropType) {
          this.openPropPicker();
          return true;
        }
        this.lockPropDisguise();
        return true;
      }
      if (this.isRelocating()) {
        const s = this.nearestSpot();
        if (!s) return false;
        this.chooseSpot(s);
        return true;
      }
      if (this.phase === 'seeking' || this.hiderLocked) {
        this.hooks.toast('🤫 嘘…你正躲着呢，别出声！');
        return true;
      }
      const s = this.nearestSpot();
      if (!s) return false;
      this.chooseSpot(s);
      return true;
    }
    if (this.phase === 'hiding') return true;

    if (this.getMode() === 'prop_hunt') {
      const target = this.getNearestPropHuntTarget();
      if (!target) return false;
      if (this.seekerHp <= 0) return true;
      if (now < this.checkCooldownUntil) {
        this.hooks.toast(`⏳ 手有点麻～ ${((this.checkCooldownUntil - now) / 1000).toFixed(1)}s 后才能再辨认`);
        return true;
      }
      if (target.kind === 'player') {
        this.seekerChecks += 1;
        this.hooks.playPop(780);
        this.hooks.setLocalBubble(tx('🎯 抓到你啦！', '🎯 Ketangkap!'), 2600);
        this.hooks.spawnBurst(target.x, target.y, 'confetti', 26);
        this.hooks.send({ k: 'prop_check', gameId: this.cfg.gameId, hitPlayer: true }, true);
      } else {
        // Local anti-pitfall: already verified furniture will not deduct HP again!
        if (this.verifiedFurnitureIds.has(target.id)) {
          this.hooks.playPop(420);
          this.hooks.toast(HS_TEXT.alreadyVerified());
          return true;
        }
        this.verifiedFurnitureIds.add(target.id);
        this.seekerChecks += 1;
        this.seekerMisses += 1;
        const inFreeProbe = this.isInFreeProbePeriod(now);
        if (inFreeProbe) {
          this.checkCooldownUntil = now + 1_000;
          this.hooks.playPop(380);
          this.hooks.setLocalBubble(tx('🛡️ 试探：真家具', '🛡️ Cek aman: asli'), 1800);
          this.hooks.toast(
            tx(
              `🛡️ 免伤试探期：这是真的「${target.label}」，已标 ✓ 验真（不扣心）`,
              `🛡️ Fase aman 30d: "${target.label}" asli, ditandai ✓ (HP aman)`
            )
          );
          this.hooks.send({ k: 'prop_check', gameId: this.cfg.gameId, hitPlayer: false, furnId: target.id }, true);
        } else {
          this.seekerHp = Math.max(0, this.seekerHp - PROP_HP_LOSS);
          this.checkCooldownUntil = now + PROP_CHECK_COOLDOWN_MS;
          this.hooks.playLowThud();
          this.hooks.triggerScreenShake(280, 6);
          this.hooks.setLocalBubble(tx('这是真的家具！', 'Ini perabot asli!'), 2200);
          this.hooks.toast(
            tx(
              `💥 这是真的「${target.label}」！已标 ✓ 验真，扣除 1 颗心（剩余 ${this.seekerHp} HP）`,
              `💥 "${target.label}" asli! Ditandai ✓, -20 HP (sisa ${this.seekerHp} HP)`
            )
          );
          this.hooks.send({ k: 'prop_check', gameId: this.cfg.gameId, hitPlayer: false, furnId: target.id }, true);
          this.hooks.send({ k: 'seeker_hp', gameId: this.cfg.gameId, hp: this.seekerHp }, true);
        }
        this.renderPanel();
      }
      return true;
    }

    const s = this.nearestSpot();
    if (!s) return false;
    if (this.pendingCheckSpot) return true;
    if (this.seekerChecks >= MAX_SEEK_CHECKS) {
      this.hooks.toast(`🔍 本局 ${MAX_SEEK_CHECKS} 次搜查机会已全部用完！`);
      return true;
    }
    if (now < this.checkCooldownUntil) {
      this.hooks.toast(`⏳ 喘口气～ ${((this.checkCooldownUntil - now) / 1000).toFixed(1)}s 后才能再掀开查看`);
      return true;
    }
    if (this.checkedSpots.has(s.id)) {
      this.hooks.toast(`👀 「${s.label}」刚刚看过啦，换个地方找找吧～`);
      return true;
    }
    this.pendingCheckSpot = s.id;
    this.seekerChecks += 1;
    this.renderPanel();
    this.lastTimerSec = -1;
    this.hooks.playPop(520);
    this.hooks.setLocalBubble(`👀 掀开${s.label}…`, 1600);
    this.hooks.send({ k: 'check', gameId: this.cfg.gameId, spotId: s.id }, true);
    // 失败兜底：若 4s 未收到判定则解除挂起
    const gid = this.cfg.gameId;
    window.setTimeout(() => {
      if (this.cfg?.gameId === gid && this.pendingCheckSpot === s.id) {
        this.pendingCheckSpot = null;
      }
    }, 4000);
    return true;
  }

  // ===================== Entry / Setup =====================

  public openEntry(): void {
    if (this.isActive()) {
      this.hooks.toast(this.localIsHider ? '🤫 捉迷藏进行中，点顶部面板「✖ 退出」可结束本局' : '🔍 捉迷藏进行中，加油找！');
      return;
    }
    if (this.phase === 'result' && this.lastResult) {
      this.renderResultModal();
      return;
    }
    if (!this.hooks.isConnected() || this.hooks.getRole() === 'solo') {
      this.hooks.toast('🙈 捉迷藏是双人联机小游戏，请先点击「🤝 联机」邀请伙伴进入别墅～');
      return;
    }
    this.renderSetupModal();
  }

  private renderSetupModal(): void {
    const role = this.hooks.getRole();
    const partner = this.hooks.getPartnerName();
    const isHost = role === 'host';
    this.modalCard.innerHTML = `
      <div class="hs-title">🙈 别墅捉迷藏 <span class="hs-sub">Hide &amp; Seek · 双人联机</span></div>
      <div class="hs-desc">20 秒闭眼躲藏 → 90 秒搜寻（前 30s 免伤试探 · 仅 60s 放出 1 次模糊线索）→ 猜中或超时结算。与 <b>${this.esc(partner)}</b> 来一局吧！</div>

      <div class="hs-sec">
        <div class="hs-sec-title">🎮 游戏模式</div>
        <label class="hs-opt"><input type="radio" name="hs-mode" value="classic" checked/> 🙈 经典藏身 <em>躲进 ${HS_SPOTS.length} 个固定藏身点</em></label>
        <label class="hs-opt"><input type="radio" name="hs-mode" value="prop_hunt"/> 🪑 家具伪装（Prop Hunt） <em>变身 ${HS_PROPS.length} 种家具（含 4F 健身/泳池道具）并支持翻转朝向</em></label>
      </div>

      <div class="hs-sec">
        <div class="hs-sec-title">🎭 本局身份</div>
        <label class="hs-opt"><input type="radio" name="hs-role" value="hide" ${isHost ? 'checked' : ''}/> 🤫 我来躲（躲藏方 Hider）${isHost ? '<em>房主默认</em>' : ''}</label>
        <label class="hs-opt"><input type="radio" name="hs-role" value="seek" ${!isHost ? 'checked' : ''}/> 🔍 我来找（寻找方 Seeker）</label>
        <label class="hs-opt"><input type="radio" name="hs-role" value="random"/> 🎲 随机分配</label>
      </div>

      <div class="hs-sec">
        <div class="hs-sec-title">🕯️ 烛光停电模式</div>
        <label class="hs-switch"><input type="checkbox" id="hs-blackout"/> <span>开启后搜寻阶段全屋切换为暮蓝暗幕，寻找方随身手电筒照明；壁炉、绿植角暖灯、小猪夜灯与玻璃花房保留暖光</span></label>
      </div>

      <div class="hs-sec">
        <div class="hs-sec-title">🗺️ 活动范围</div>
        <label class="hs-opt"><input type="radio" name="hs-zone" value="all" checked/> 🏡 全庄园开放（B1 · 1F · 2F · 3F · 4F · 庭院 · 湖畔，共 ${HS_SPOTS.length} 个藏身点）</label>
        <label class="hs-opt"><input type="radio" name="hs-zone" value="random"/> 🎲 随机抽取 3～4 个区域</label>
      </div>

      <div class="hs-rules">
        🤫 ${tx('躲藏方：支持「🔄 翻转朝向」、锁定时自动吸附地砖中心、整局 1 次「🎭 跨房换皮」、12s 冷却「🎵 发出小动静」；选大件获胜享双倍积分 & 胆量徽章！', 'Sembunyi: bisa balik arah, kunci rapi di tengah ubin, 1× ganti wujud antar lantai, tombol suara (12d), & skor 2× bila menang pakai perabot besar!')}<br/>
        🔍 ${tx(`寻找方：开局随机生成 6～8 件混淆真家具；敲错自动挂本地 ✓ 已验真标记；整局 1 次「🔍 区域探测」感应本层；最后 20s 终局加速 +15%！`, `Pencari: 6-8 perabot pengecoh tiap ronde, tanda ✓ otomatis setelah cek asli, 1× sensor lantai lokal, & Fever +15% di 20 detik terakhir!`)}
      </div>

      <div class="hs-actions">
        <button type="button" class="hs-btn ghost" data-hs="cancel">取消</button>
        <button type="button" class="hs-btn primary" data-hs="send-invite">📨 发送邀请</button>
      </div>
    `;
    this.bindModalButtons();
    this.showModal();
  }

  private bindModalButtons(): void {
    this.modalCard.querySelectorAll<HTMLButtonElement>('[data-hs]').forEach((btn) => {
      btn.addEventListener('click', () => this.onModalAction(btn.dataset.hs ?? ''));
    });
  }

  private showModal(): void {
    this.modalEl.classList.remove('hidden');
    this.modalOpen = true;
  }

  public closeModal(): void {
    if (this.propPickerOpen) {
      this.closePropPicker();
      return;
    }
    if (!this.modalOpen) return;
    if (this.incomingInvite) {
      this.declineInvite();
      return;
    }
    if (this.phase === 'result') {
      this.leaveResult();
      return;
    }
    this.hideModal();
  }

  private hideModal(): void {
    this.modalEl.classList.add('hidden');
    this.modalOpen = false;
  }

  private onModalAction(action: string): void {
    switch (action) {
      case 'cancel':
        this.hideModal();
        break;
      case 'send-invite':
        this.sendInviteFromSetup();
        break;
      case 'accept':
        this.acceptInvite();
        break;
      case 'decline':
        this.declineInvite();
        break;
      case 'rematch':
        this.rematchSwap();
        break;
      case 'leave':
        this.leaveResult();
        break;
    }
  }

  private pickZones(mode: string): HsZoneId[] {
    if (mode !== 'random') return [...ALL_HS_ZONES];
    const shuffled = [...ALL_HS_ZONES].sort(() => Math.random() - 0.5);
    const n = Math.random() < 0.5 ? 3 : 4;
    return ALL_HS_ZONES.filter((z) => shuffled.slice(0, n).includes(z));
  }

  private sendInviteFromSetup(): void {
    if (!this.hooks.isConnected()) {
      this.hooks.toast('伙伴不在线，暂时无法发起捉迷藏～');
      return;
    }
    const roleChoice =
      this.modalCard.querySelector<HTMLInputElement>('input[name="hs-role"]:checked')?.value ?? 'hide';
    const modeChoice =
      (this.modalCard.querySelector<HTMLInputElement>('input[name="hs-mode"]:checked')?.value ?? 'classic') as HsMode;
    const zoneChoice =
      this.modalCard.querySelector<HTMLInputElement>('input[name="hs-zone"]:checked')?.value ?? 'all';
    const blackout = Boolean(this.modalCard.querySelector<HTMLInputElement>('#hs-blackout')?.checked);
    const mySlot: HsSlot = this.hooks.getRole() === 'guest' ? 'guest' : 'host';
    const otherSlot: HsSlot = mySlot === 'host' ? 'guest' : 'host';
    const localHides = roleChoice === 'random' ? Math.random() < 0.5 : roleChoice === 'hide';
    const cfg: HsInviteCfg = {
      mode: modeChoice,
      hiderSlot: localHides ? mySlot : otherSlot,
      blackout,
      zones: this.pickZones(zoneChoice),
      round: (this.cfg?.round ?? 0) + 1,
    };
    const inviteId = rid();
    this.pendingInvite = { inviteId, cfg };
    this.hooks.send({ k: 'invite', inviteId, cfg, fromName: this.hooks.getLocalName() }, true);
    this.hideModal();
    this.hooks.playPop(660);
    this.hooks.toast(
      `📨 已发送捉迷藏邀请（你是${localHides ? '🤫 躲藏方' : '🔍 寻找方'}），等待 ${this.hooks.getPartnerName()} 接受…`
    );
  }

  private zonesText(zones: HsZoneId[]): string {
    if (zones.length >= ALL_HS_ZONES.length) return '🏡 全庄园开放';
    return zones.map((z) => HS_ZONE_LABELS[z]).join(' · ');
  }

  private renderInviteModal(): void {
    const inv = this.incomingInvite;
    if (!inv) return;
    const mySlot: HsSlot = this.hooks.getRole() === 'guest' ? 'guest' : 'host';
    const iHide = inv.cfg.hiderSlot === mySlot;
    this.modalCard.innerHTML = `
      <div class="hs-title">🙈 捉迷藏邀请</div>
      <div class="hs-desc"><b>${this.esc(inv.fromName)}</b> 邀请你来一局别墅捉迷藏！</div>
      <div class="hs-invite-grid">
        <div>🎮 模式</div><div><b>${inv.cfg.mode === 'prop_hunt' ? '🪑 家具伪装（Prop Hunt）' : '🙈 经典藏身'}</b></div>
        <div>🎭 你的身份</div><div><b>${iHide ? '🤫 躲藏方（Hider）' : '🔍 寻找方（Seeker）'}</b></div>
        <div>🕯️ 烛光停电</div><div>${inv.cfg.blackout ? '已开启 · 暮蓝暗幕 + 手电筒' : '关闭'}</div>
        <div>🗺️ 活动范围</div><div>${this.zonesText(inv.cfg.zones)}</div>
        <div>⏱️ 节奏</div><div>闭眼躲藏 20s · 搜寻 90s（前 30s 免伤试探 · 60s 仅 1 次线索）</div>
      </div>
      <div class="hs-actions">
        <button type="button" class="hs-btn ghost" data-hs="decline">婉拒</button>
        <button type="button" class="hs-btn primary" data-hs="accept">✅ 接受，开始！</button>
      </div>
    `;
    this.bindModalButtons();
    this.showModal();
  }

  private acceptInvite(): void {
    const inv = this.incomingInvite;
    this.hideModal();
    if (!inv) return;
    this.incomingInvite = null;
    this.hooks.send({ k: 'accept', inviteId: inv.inviteId }, true);
    this.hooks.toast('✅ 已接受邀请，马上开始…');
  }

  private declineInvite(): void {
    const inv = this.incomingInvite;
    this.hideModal();
    if (!inv) return;
    this.incomingInvite = null;
    this.hooks.send({ k: 'decline', inviteId: inv.inviteId, byName: this.hooks.getLocalName() }, true);
  }

  // ===================== Game lifecycle =====================

  private startGame(cfg: HsConfig): void {
    const mySlot: HsSlot = this.hooks.getRole() === 'guest' ? 'guest' : 'host';
    this.resetRoundState();
    this.cfg = cfg;
    this.decoys = cfg.mode === 'prop_hunt' && Array.isArray(cfg.decoys) ? cfg.decoys.map((d) => ({ ...d })) : [];
    this.localIsHider = cfg.hiderSlot === mySlot;
    this.phase = 'hiding';
    this.phaseStartedAt = performance.now();
    this.phaseEndsAt = this.phaseStartedAt + HIDING_MS;
    this.hideModal();
    this.hooks.onGameStart(this.localIsHider);
    this.hooks.playPop(700);

    const zoneLine = this.zonesText(cfg.zones);
    const isProp = cfg.mode === 'prop_hunt';
    if (this.localIsHider) {
      this.hooks.toast(
        isProp
          ? `🪑 家具伪装模式！20 秒内点击「变身家具」挑选外观并「锁定伪装」（${zoneLine}）`
          : `🤫 你是躲藏方！20 秒内走近藏身点按交互键「躲在这里」（${zoneLine}）`
      );
    } else {
      this.hooks.toast(
        isProp
          ? `🔍 你是寻找方！闭眼数 20 秒，对方正在变成家具藏起来…（${zoneLine}）`
          : `🔍 你是寻找方！闭眼数 20 秒，对方正在偷偷躲藏…（${zoneLine}）`
      );
    }
    this.hooks.pushSystemChat(
      `${isProp ? '🪑 家具伪装捉迷藏' : '🙈 别墅捉迷藏'}第 ${cfg.round} 局开始！${cfg.blackout ? '🕯️ 烛光停电模式已开启。' : ''}本局活动范围：${zoneLine}`
    );
    this.renderAll();
  }

  private resetRoundState(): void {
    this.hiddenSpotId = null;
    this.hiderLocked = false;
    this.selectedPropType = null;
    this.propFlip = false;
    this.propLocked = false;
    this.reDisguiseUsed = false;
    this.reDisguiseUntil = 0;
    this.propGlintUntil = 0;
    this.decoys = [];
    this.verifiedFurnitureIds.clear();
    this.radarUsed = false;
    this.propPickerOpen = false;
    this.propPickerEl.classList.add('hidden');
    this.spectatorActive = false;
    this.spectatorFloor = this.hooks.getLocalPlayer().floor;
    this.hintsSent = 0;
    this.noiseUsedCount = 0;
    this.tauntCooldownUntil = 0;
    this.feverAnnounced = false;
    this.panelEl.classList.remove('fever');
    this.relocateUsed = false;
    this.relocateUntil = 0;
    this.decoySpotId = null;
    this.decoyUntil = 0;
    this.hiderChecks = 0;
    this.hiderMisses = 0;
    this.partnerHidden = false;
    this.seekerHp = PROP_MAX_HP;
    this.remoteProp = null;
    this.checkCooldownUntil = 0;
    this.pendingCheckSpot = null;
    this.checkedSpots.clear();
    this.seekerChecks = 0;
    this.seekerMisses = 0;
    this.freeProbeEndedAnnounced = false;
    this.hints = [];
    this.partnerLeftResult = false;
    this.lastResult = null;
    this.lastTimerSec = -1;
    this.fallbackSeek = false;
  }

  // ===================== hideSeekState sync (QoS 1) =====================

  private sendState(req: boolean): void {
    if (!this.cfg) return;
    const remainMs = Math.max(0, Math.round(this.phaseEndsAt - performance.now()));
    const hidden = this.localIsHider
      ? this.getMode() === 'prop_hunt'
        ? this.propLocked
        : this.hiderLocked
      : this.partnerHidden;
    this.hooks.send({ k: 'hideSeekState', gameId: this.cfg.gameId, phase: this.phase, remainMs, hidden, req }, true);
  }

  /** 断线重连 / 回到前台后：自动向对方拉取一次当前捉迷藏最新阶段 */
  public requestSync(): void {
    if (!this.cfg || this.phase === 'idle') return;
    this.sendState(true);
  }

  /** 轻量状态快照：供 1v1 retain 恢复与重连对账 */
  public getLiteSnapshot(): {
    gameId: string | null;
    phase: HsPhase;
    remainMs: number;
    hidden: boolean;
  } {
    const remainMs = this.phase === 'idle' ? 0 : Math.max(0, Math.round(this.phaseEndsAt - performance.now()));
    const hidden = this.localIsHider
      ? this.getMode() === 'prop_hunt'
        ? this.propLocked
        : this.hiderLocked
      : this.partnerHidden;
    return {
      gameId: this.cfg?.gameId ?? null,
      phase: this.phase,
      remainMs,
      hidden,
    };
  }

  /** 寻找方：倒计时归零 1.5s 仍未收到躲藏方阶段包 → 本地兜底切入搜寻并重发一次状态同步请求 */
  private enterSeekingFallback(): void {
    if (!this.cfg || this.localIsHider || this.phase !== 'hiding') return;
    this.fallbackSeek = true;
    this.phase = 'seeking';
    this.phaseStartedAt = this.phaseEndsAt;
    this.phaseEndsAt = this.phaseStartedAt + SEEK_MS;
    this.lastTimerSec = -1;
    this.hooks.playPop(880);
    this.hooks.toast(
      this.getMode() === 'prop_hunt'
        ? '🔍 开始搜寻！靠近可疑家具或真家具按「👀 辨认检查」'
        : '🔍 开始搜寻！靠近藏身点按交互键「👀 掀开查看」'
    );
    this.sendState(true);
    this.renderAll();
  }

  // ===================== Prop Hunt (hider) =====================

  public openPropPicker(): void {
    const canPick =
      this.isPropHunt() &&
      this.localIsHider &&
      !this.propLocked &&
      (this.phase === 'hiding' || this.isReDisguising());
    if (!canPick) return;
    const items = HS_PROPS.map((prop) => {
      const url = this.hooks.getPropPreviewDataUrl(prop.id);
      const active = this.selectedPropType === prop.id ? ' active' : '';
      const label = getHsPropLabel(prop);
      const sizeBadge =
        prop.size === 'large'
          ? `<span class="hs-prop-size large">${HS_TEXT.sizeLarge()}</span>`
          : `<span class="hs-prop-size small">${HS_TEXT.sizeSmall()}</span>`;
      return `<button type="button" class="hs-prop-card${active}" data-hs-prop="${prop.id}">
        ${sizeBadge}
        <img src="${url}" alt="${this.esc(label)}" class="hs-prop-img"/>
        <span class="hs-prop-name">${this.esc(label)}</span>
      </button>`;
    }).join('');
    this.propPickerEl.innerHTML = `
      <div class="modal-card hs-card hs-prop-modal">
        <div class="hs-title">${HS_TEXT.pickerTitle()} <span class="hs-sub">${HS_TEXT.pickerSub()}</span></div>
        <div class="hs-prop-grid">${items}</div>
        <div class="hs-actions">
          <button type="button" class="hs-btn ghost" data-hs-prop-close="1">${tx('关闭', 'Tutup')}</button>
        </div>
      </div>
    `;
    this.propPickerEl.classList.remove('hidden');
    this.propPickerOpen = true;
    this.modalOpen = true;
  }

  private closePropPicker(): void {
    if (!this.propPickerOpen) return;
    this.propPickerEl.classList.add('hidden');
    this.propPickerOpen = false;
    if (this.modalEl.classList.contains('hidden')) {
      this.modalOpen = false;
    }
  }

  private onPropPickerClick(e: MouseEvent): void {
    const target = e.target as HTMLElement;
    if (target.closest('[data-hs-prop-close]')) {
      this.closePropPicker();
      return;
    }
    const card = target.closest<HTMLButtonElement>('[data-hs-prop]');
    if (!card?.dataset.hsProp) return;
    this.selectProp(card.dataset.hsProp);
    this.closePropPicker();
  }

  private selectProp(propId: string): void {
    if (!this.cfg || !this.isPropHunt() || !this.localIsHider) return;
    this.selectedPropType = propId;
    const def = HS_PROPS.find((p) => p.id === propId);
    const label = def ? getHsPropLabel(def) : propId;
    this.hooks.playPop(720);
    this.hooks.toast(
      tx(
        `🪑 已变身为「${label}」！微调位置或翻转朝向后点击「🔒 锁定伪装」`,
        `🪑 Berubah menjadi "${label}"! Atur posisi/arah lalu klik Kunci`
      )
    );
    if (!this.isReDisguising()) {
      this.hooks.send({ k: 'prop_state', gameId: this.cfg.gameId, propType: propId, locked: false, propFlip: this.propFlip }, true);
    }
    this.renderAll();
  }

  private flipProp(): void {
    const canFlip =
      this.cfg &&
      this.isPropHunt() &&
      this.localIsHider &&
      this.selectedPropType &&
      (this.phase === 'hiding' || this.isReDisguising());
    if (!canFlip || !this.cfg) return;
    this.propFlip = !this.propFlip;
    const p = this.hooks.getLocalPlayer();
    this.hooks.playPop(640);
    this.hooks.toast(HS_TEXT.flippedToast(this.propFlip));
    if (!this.isReDisguising()) {
      this.hooks.send(
        {
          k: 'prop_state',
          gameId: this.cfg.gameId,
          propType: this.selectedPropType,
          locked: this.propLocked,
          propFlip: this.propFlip,
          ...(this.propLocked ? { floor: p.floor, x: p.x, y: p.y } : {}),
        },
        true
      );
    }
    this.renderPanel();
  }

  private lockPropDisguise(): void {
    if (!this.cfg || !this.isPropHunt() || !this.localIsHider || !this.selectedPropType) return;
    const snapped = this.hooks.snapLocalToWalkableTileCenter();
    const wasReDisguising = this.isReDisguising();
    this.reDisguiseUntil = 0;
    this.propLocked = true;
    this.hooks.playPop(820);
    if (this.phase === 'hiding') {
      this.hooks.send({ k: 'ready_state', gameId: this.cfg.gameId, hidden: true }, true);
    }
    this.hooks.send(
      {
        k: 'prop_state',
        gameId: this.cfg.gameId,
        propType: this.selectedPropType,
        locked: true,
        propFlip: this.propFlip,
        floor: snapped.floor,
        x: snapped.x,
        y: snapped.y,
      },
      true
    );
    this.sendState(false);
    this.hooks.toast(
      wasReDisguising
        ? tx('🎭 跨房换皮完成！已轻吸附地砖中心并重新锁定伪装', '🎭 Ganti wujud selesai! Terkunci rapi di tengah ubin')
        : HS_TEXT.snappedLockToast()
    );
    this.renderAll();
  }

  private startReDisguise(): void {
    if (!this.cfg || !this.isPropHunt() || !this.localIsHider || this.phase !== 'seeking' || this.reDisguiseUsed) return;
    this.reDisguiseUsed = true;
    this.reDisguiseUntil = performance.now() + RE_DISGUISE_MS;
    this.propLocked = false;
    this.spectatorActive = false;
    this.hooks.onSpectatorFloorChange(this.hooks.getLocalPlayer().floor);
    this.hooks.snapCameraToPlayer();
    // Hide old static prop while hider moves to another room/floor (anti-cheat: never leaks live coords!)
    this.hooks.send(
      { k: 'prop_state', gameId: this.cfg.gameId, propType: null, locked: false, propFlip: this.propFlip },
      true
    );
    this.hooks.playPop(780);
    this.hooks.toast(HS_TEXT.reDisguiseStartToast());
    this.renderAll();
  }

  /** 寻找方整局 1 次「🔍 区域探测」：仅本地检测，绝不广播、绝不通知躲藏方 */
  private triggerAreaRadar(): void {
    if (!this.cfg || !this.isPropHunt() || this.localIsHider || this.phase !== 'seeking' || this.radarUsed) return;
    this.radarUsed = true;
    const localFloor = this.hooks.getLocalPlayer().floor;
    const detected = Boolean(this.remoteProp?.propType && this.remoteProp.floor === localFloor);
    this.hooks.playRadarPing(detected);
    const body = detected ? HS_TEXT.radarDetectedBody() : HS_TEXT.radarQuietBody();
    this.showHintPop(HS_TEXT.radarDetectedTitle(), body);
    this.hooks.toast(`🔍 ${body}`);
    this.renderPanel();
  }

  private unlockPropDisguise(): void {
    if (!this.cfg || !this.isPropHunt() || !this.localIsHider || this.phase !== 'hiding') return;
    this.propLocked = false;
    this.spectatorActive = false;
    this.hooks.snapCameraToPlayer();
    this.hooks.send({ k: 'ready_state', gameId: this.cfg.gameId, hidden: false }, true);
    this.hooks.send({ k: 'prop_state', gameId: this.cfg.gameId, propType: this.selectedPropType, locked: false, propFlip: this.propFlip }, true);
    this.hooks.toast('🔓 已解除锁定，可重新移动、翻转或更换家具外观');
    this.renderAll();
  }

  // ===================== Spectator camera (anti-cheat local only) =====================

  public toggleSpectator(): void {
    if (!this.isSpectatorUnlocked()) return;
    if (this.spectatorActive) {
      this.returnFromSpectator();
    } else {
      this.spectatorActive = true;
      this.spectatorFloor = this.hooks.getLocalPlayer().floor;
      this.hooks.onSpectatorFloorChange(this.spectatorFloor);
      this.hooks.playPop(680);
      this.hooks.toast('👁️ 已开启自由观战视角！单指滑动平移，点击顶部胶囊切换楼层');
      this.renderAll();
    }
  }

  public setSpectatorFloor(floor: FloorId): void {
    if (!this.isSpectating()) return;
    if (this.spectatorFloor === floor) return;
    this.spectatorFloor = floor;
    this.hooks.onSpectatorFloorChange(floor);
    this.hooks.playPop(620);
    this.renderSpectatorBar();
  }

  public returnFromSpectator(): void {
    const was = this.spectatorActive;
    this.spectatorActive = false;
    const realFloor = this.hooks.getLocalPlayer().floor;
    this.spectatorFloor = realFloor;
    if (was) {
      this.hooks.onSpectatorFloorChange(realFloor);
      this.hooks.snapCameraToPlayer();
      this.hooks.playPop(540);
    }
    this.renderAll();
  }

  private chooseSpot(spot: HsSpot): void {
    if (!this.cfg) return;
    const wasRelocating = this.isRelocating();
    this.hiddenSpotId = spot.id;
    this.hiderLocked = true;
    this.relocateUntil = 0;
    this.hooks.playPop(760);
    this.hooks.setLocalBubble(`🤫 嘘…藏在${spot.label}`, 2600);
    if (wasRelocating) {
      this.hooks.toast(`🏃 转移成功！已重新躲进「${spot.icon} ${spot.label}」`);
    } else {
      this.hooks.toast(`🤫 已躲进「${spot.icon} ${spot.label}」！可点「✅ 藏好了」提前开始，或「↩️ 换个地方」`);
      this.hooks.send({ k: 'ready_state', gameId: this.cfg.gameId, hidden: true }, true);
      this.sendState(false);
    }
    this.renderAll();
  }

  private unlockSpot(): void {
    if (!this.cfg || this.phase !== 'hiding' || !this.localIsHider) return;
    this.hiddenSpotId = null;
    this.hiderLocked = false;
    this.spectatorActive = false;
    this.hooks.onSpectatorFloorChange(this.hooks.getLocalPlayer().floor);
    this.hooks.snapCameraToPlayer();
    this.hooks.send({ k: 'ready_state', gameId: this.cfg.gameId, hidden: false }, true);
    this.hooks.toast('↩️ 已离开藏身点，抓紧时间换个地方！');
    this.renderAll();
  }

  /** 躲藏方：超时未选点时自动挑选最近 / 随机藏身点 */
  private autoHide(): void {
    const p = this.hooks.getLocalPlayer();
    const spots = this.allowedSpots();
    let pick: HsSpot | null = null;
    let bestD = Infinity;
    for (const s of spots) {
      if (s.floor !== p.floor) continue;
      const d = Math.hypot(p.x - s.x, p.y - s.y);
      if (d < bestD) {
        bestD = d;
        pick = s;
      }
    }
    if (!pick) {
      pick = spots[Math.floor(Math.random() * spots.length)] ?? HS_SPOTS[0];
    }
    if (pick.floor !== p.floor || bestD > pick.r) {
      this.hooks.teleportLocalNear(pick.floor, pick.x, pick.y);
    }
    this.hiddenSpotId = pick.id;
    this.hiderLocked = true;
    this.hooks.toast(`⏰ 时间到！已自动帮你躲进「${pick.icon} ${pick.label}」`);
  }

  private startSeeking(): void {
    if (!this.cfg || !this.localIsHider || this.phase !== 'hiding') return;
    if (this.getMode() === 'prop_hunt') {
      if (!this.selectedPropType) {
        const pick = HS_PROPS[Math.floor(Math.random() * HS_PROPS.length)];
        this.selectedPropType = pick.id;
        this.hooks.toast(
          tx(`⏰ 时间到！已自动帮你变身为「${pick.label}」`, `⏰ Waktu habis! Otomatis menyamar jadi "${pick.labelId}"`)
        );
      }
      this.propLocked = true;
      this.reDisguiseUntil = 0;
      const snapped = this.hooks.snapLocalToWalkableTileCenter();
      this.hooks.send(
        {
          k: 'prop_state',
          gameId: this.cfg.gameId,
          propType: this.selectedPropType,
          locked: true,
          propFlip: this.propFlip,
          floor: snapped.floor,
          x: snapped.x,
          y: snapped.y,
        },
        true
      );
      this.phase = 'seeking';
      this.phaseStartedAt = performance.now();
      this.phaseEndsAt = this.phaseStartedAt + SEEK_MS;
      this.hooks.send({ k: 'seek_start', gameId: this.cfg.gameId, seekMs: SEEK_MS }, true);
      this.sendState(false);
      this.hooks.playPop(480);
      this.renderAll();
      return;
    }
    if (!this.hiddenSpotId) this.autoHide();
    this.phase = 'seeking';
    this.phaseStartedAt = performance.now();
    this.phaseEndsAt = this.phaseStartedAt + SEEK_MS;
    this.hooks.send({ k: 'seek_start', gameId: this.cfg.gameId, seekMs: SEEK_MS }, true);
    this.sendState(false);
    this.hooks.setLocalBubble('🤫 嘘…', 4000);
    this.hooks.playPop(480);
    this.renderAll();
  }

  private finishAsHider(winner: 'seeker' | 'hider', endReason: 'found' | 'timeout' | 'exhausted' = winner === 'seeker' ? 'found' : 'timeout'): void {
    if (!this.cfg || !this.localIsHider) return;
    const seekMs = Math.min(SEEK_MS, Math.max(0, performance.now() - this.phaseStartedAt));
    const propDef = HS_PROPS.find((p) => p.id === this.selectedPropType);
    const propSize = propDef?.size;
    const scoreBonus = winner === 'hider' && this.getMode() === 'prop_hunt' && propSize === 'large' ? 2 : 1;
    const msg: Extract<HideSeekMsg, { k: 'end' }> = {
      k: 'end',
      gameId: this.cfg.gameId,
      winner,
      endReason,
      spotId: this.hiddenSpotId,
      seekMs: this.phase === 'seeking' ? seekMs : 0,
      checks: this.hiderChecks,
      misses: this.hiderMisses,
      hiderName: this.hooks.getLocalName(),
      seekerName: this.hooks.getPartnerName(),
      propType: this.selectedPropType,
      propSize,
      scoreBonus,
      seekerHp: this.seekerHp,
    };
    this.hooks.send(msg, true);
    this.applyEnd(msg);
  }

  private applyEnd(msg: Extract<HideSeekMsg, { k: 'end' }>): void {
    this.phase = 'result';
    this.lastResult = msg;
    this.pendingCheckSpot = null;
    this.spectatorActive = false;
    this.closePropPicker();
    this.propLocked = false;
    this.propFlip = false;
    this.reDisguiseUntil = 0;
    this.propGlintUntil = 0;
    this.decoys = [];
    this.verifiedFurnitureIds.clear();
    this.radarUsed = false;
    this.selectedPropType = null;
    this.remoteProp = null;
    this.panelEl.classList.remove('fever');
    this.hooks.onSpectatorFloorChange(this.hooks.getLocalPlayer().floor);
    this.hooks.snapCameraToPlayer();
    this.hooks.onGameEnd();
    if (this.localIsHider) {
      // 揭晓真实位置：恢复坐标广播
      this.hooks.syncPlayerNow(true);
    }
    const spot = getHsSpot(msg.spotId);
    if (msg.winner === 'seeker') {
      this.hooks.playCelebration();
      this.burstConfetti();
      if (spot) {
        const p = this.localIsHider ? this.hooks.getLocalPlayer() : null;
        this.hooks.spawnBurst(p?.x ?? spot.x, p?.y ?? spot.y, 'confetti', 26);
        this.hooks.spawnBurst(p?.x ?? spot.x, p?.y ?? spot.y, 'star', 10);
      }
      if (this.localIsHider) this.hooks.setLocalBubble('😆 被你找到啦！', 3600);
    } else {
      this.hooks.playCelebration();
      if (this.localIsHider) {
        this.burstConfetti();
        this.hooks.setLocalBubble('🎉 嘿嘿，我在这儿！', 3600);
      }
    }
    const exhausted = msg.winner === 'hider' && msg.endReason === 'exhausted';
    const isProp = this.getMode() === 'prop_hunt';
    const propDef = HS_PROPS.find((p) => p.id === msg.propType);
    const largeBonus = msg.winner === 'hider' && isProp && (msg.scoreBonus === 2 || propDef?.size === 'large');
    const propName = propDef ? `${propDef.icon} ${getHsPropLabel(propDef)}` : tx('神秘家具', 'Perabot Misterius');
    this.hooks.pushSystemChat(
      msg.winner === 'seeker'
        ? isProp
          ? `🪑 家具伪装结算：${msg.seekerName} 用 ${(msg.seekMs / 1000).toFixed(1)}s 识破了 ${msg.hiderName} 伪装的「${propName}」！`
          : `🙈 捉迷藏结算：${msg.seekerName} 用 ${(msg.seekMs / 1000).toFixed(1)}s 在「${spot?.label ?? '神秘角落'}」找到了 ${msg.hiderName}！`
        : exhausted
          ? isProp
            ? `🪑 家具伪装结算：${msg.seekerName} 血量归零，${msg.hiderName} 伪装「${propName}」获胜！${largeBonus ? ' 🦁 获得胆量徽章 · 双倍积分 (2×)！' : ''}`
            : `🙈 捉迷藏结算：${msg.seekerName} 用完 ${MAX_SEEK_CHECKS} 次搜查机会仍未找到，${msg.hiderName} 藏在「${spot?.label ?? '神秘角落'}」获胜！`
          : isProp
            ? `🪑 家具伪装结算：${msg.hiderName} 伪装「${propName}」坚持了 90 秒，躲藏方获胜！${largeBonus ? ' 🦁 获得胆量徽章 · 双倍积分 (2×)！' : ''}`
            : `🙈 捉迷藏结算：${msg.hiderName} 藏在「${spot?.label ?? '神秘角落'}」坚持了 90 秒，躲藏方获胜！`,
      true
    );
    this.renderAll();
    this.renderResultModal();
  }

  private renderResultModal(): void {
    const r = this.lastResult;
    if (!r) return;
    const spot = getHsSpot(r.spotId);
    const isProp = this.getMode() === 'prop_hunt';
    const propDef = HS_PROPS.find((p) => p.id === r.propType);
    const seekerWon = r.winner === 'seeker';
    const exhausted = !seekerWon && r.endReason === 'exhausted';
    const iWon = (seekerWon && !this.localIsHider) || (!seekerWon && this.localIsHider);
    const largeBonus = !seekerWon && isProp && (r.scoreBonus === 2 || propDef?.size === 'large');
    this.modalCard.innerHTML = `
      <div class="hs-result-hero ${seekerWon ? 'found' : 'escaped'}">
        <div class="hs-result-emoji">${seekerWon ? '🎉' : largeBonus ? '🦁' : '🫣'}</div>
        <div class="hs-result-title">${seekerWon ? tx('找到啦！寻找方获胜', 'Ketemu! Pencari Menang') : exhausted ? (isProp ? tx('血量归零 · 躲藏方获胜', 'HP Habis · Penyamar Menang') : tx('机会耗尽 · 躲藏方获胜', 'Kesempatan Habis · Penyamar Menang')) : tx('超时未找到 · 躲藏方获胜', 'Waktu Habis · Penyamar Menang')}</div>
        <div class="hs-result-me">${iWon ? tx('🏆 你赢了这一局！', '🏆 Kamu Menang Ronde Ini!') : tx('💪 下一局扳回来！', '💪 Balas di Ronde Berikutnya!')}</div>
        ${largeBonus ? `<div class="hs-courage-badge">${HS_TEXT.courageBadge()}</div>` : ''}
      </div>
      <div class="hs-cards">
        <div class="hs-stat-card">
          <div class="hs-stat-role">${HS_TEXT.roleHider()}</div>
          <div class="hs-stat-name">${this.esc(r.hiderName)}</div>
          <div class="hs-stat-line">${isProp ? `${tx('伪装', 'Wujud')}：<b>${propDef ? `${propDef.icon} ${this.esc(getHsPropLabel(propDef))}` : tx('神秘家具', 'Perabot')}</b>` : `${tx('藏身点', 'Spot')}：<b>${spot ? `${spot.icon} ${spot.label}` : '神秘角落'}</b>`}</div>
          <div class="hs-stat-line">${tx('坚持', 'Bertahan')}：<b>${(r.seekMs / 1000).toFixed(1)}s</b>${largeBonus ? ` · <b>2×</b>` : ''}</div>
        </div>
        <div class="hs-stat-card">
          <div class="hs-stat-role">${HS_TEXT.roleSeeker()}</div>
          <div class="hs-stat-name">${this.esc(r.seekerName)}</div>
          <div class="hs-stat-line">${tx('搜寻耗时', 'Waktu')}：<b>${seekerWon ? `${(r.seekMs / 1000).toFixed(1)}s` : exhausted ? `${(r.seekMs / 1000).toFixed(1)}s（${isProp ? 'HP 0' : tx('机会耗尽', 'Habis')}）` : `90s（${tx('超时', 'Timeout')}）`}</b></div>
          <div class="hs-stat-line">${isProp ? `${tx('剩余生命', 'Sisa HP')}：<b>${r.seekerHp ?? 0}/${PROP_MAX_HP} HP</b> · ${tx('敲错', 'Salah')} <b>${r.misses}</b>` : `${tx('掀开', 'Cek')} <b>${r.checks}/${MAX_SEEK_CHECKS}</b> · ${tx('扑空', 'Meleset')} <b>${r.misses}</b>`}</div>
        </div>
      </div>
      ${this.partnerLeftResult ? `<div class="hs-note">${tx('伙伴已返回日常，再来一局将重新发送邀请', 'Partner kembali ke vila, main lagi akan kirim undangan baru')}</div>` : ''}
      <div class="hs-actions">
        <button type="button" class="hs-btn ghost" data-hs="leave">${tx('退出返回日常', 'Kembali ke Vila')}</button>
        <button type="button" class="hs-btn primary" data-hs="rematch">${tx('🔄 互换身份再来一局', '🔄 Tukar Peran & Main Lagi')}</button>
      </div>
    `;
    this.bindModalButtons();
    this.showModal();
  }

  private rematchSwap(): void {
    if (!this.cfg) return;
    if (!this.hooks.isConnected()) {
      this.hooks.toast('伙伴不在线，暂时无法再来一局～');
      return;
    }
    const swapped: HsSlot = this.cfg.hiderSlot === 'host' ? 'guest' : 'host';
    if (this.partnerLeftResult) {
      const cfg: HsInviteCfg = { mode: this.cfg.mode, hiderSlot: swapped, blackout: this.cfg.blackout, zones: this.cfg.zones, round: this.cfg.round + 1 };
      const inviteId = rid();
      this.pendingInvite = { inviteId, cfg };
      this.hooks.send({ k: 'invite', inviteId, cfg, fromName: this.hooks.getLocalName() }, true);
      this.hideModal();
      this.hooks.toast('📨 已重新发送「互换身份」捉迷藏邀请…');
      return;
    }
    const cfg: HsConfig = {
      gameId: rid(),
      mode: this.cfg.mode,
      hiderSlot: swapped,
      blackout: this.cfg.blackout,
      zones: this.cfg.zones,
      round: this.cfg.round + 1,
      ...(this.cfg.mode === 'prop_hunt' ? { decoys: this.hooks.generatePropDecoys(this.cfg.zones) } : {}),
    };
    this.hooks.send({ k: 'start', cfg, hidingMs: HIDING_MS }, true);
    this.startGame(cfg);
  }

  private leaveResult(): void {
    this.hideModal();
    if (this.cfg) {
      this.hooks.send({ k: 'exit', gameId: this.cfg.gameId, byName: this.hooks.getLocalName(), phase: 'result' }, true);
    }
    this.phase = 'idle';
    this.renderAll();
    this.hooks.toast('🏡 已返回日常别墅生活');
  }

  /** 主动退出（任意阶段） */
  public exitGame(): void {
    const wasActive = this.isActive();
    if (this.cfg) {
      this.hooks.send({ k: 'exit', gameId: this.cfg.gameId, byName: this.hooks.getLocalName(), phase: this.phase }, true);
    }
    this.closePropPicker();
    this.hideModal();
    this.spectatorActive = false;
    this.propLocked = false;
    this.propFlip = false;
    this.reDisguiseUntil = 0;
    this.propGlintUntil = 0;
    this.decoys = [];
    this.verifiedFurnitureIds.clear();
    this.radarUsed = false;
    this.selectedPropType = null;
    this.remoteProp = null;
    this.panelEl.classList.remove('fever');
    this.phase = 'idle';
    if (wasActive) {
      this.hooks.onSpectatorFloorChange(this.hooks.getLocalPlayer().floor);
      this.hooks.snapCameraToPlayer();
      this.hooks.onGameEnd();
      if (this.localIsHider) this.hooks.syncPlayerNow(true);
      this.hooks.toast('🏡 已退出捉迷藏，恢复日常视野与同步');
    }
    this.renderAll();
  }

  public onPeerDisconnected(): void {
    this.pendingInvite = null;
    if (this.incomingInvite) {
      this.incomingInvite = null;
      this.hideModal();
    }
    if (this.isActive()) {
      this.closePropPicker();
      this.spectatorActive = false;
      this.propLocked = false;
      this.propFlip = false;
      this.reDisguiseUntil = 0;
      this.propGlintUntil = 0;
      this.decoys = [];
      this.verifiedFurnitureIds.clear();
      this.radarUsed = false;
      this.selectedPropType = null;
      this.remoteProp = null;
      this.panelEl.classList.remove('fever');
      this.phase = 'idle';
      this.hooks.onSpectatorFloorChange(this.hooks.getLocalPlayer().floor);
      this.hooks.snapCameraToPlayer();
      this.hooks.onGameEnd();
      this.hooks.toast('📡 伙伴断线，捉迷藏已自动结束并恢复日常');
      this.renderAll();
    }
  }

  // ===================== Network =====================

  public handleMessage(msg: HideSeekMsg): void {
    switch (msg.k) {
      case 'invite': {
        if (this.isActive()) {
          this.hooks.send({ k: 'decline', inviteId: msg.inviteId, byName: this.hooks.getLocalName() }, true);
          return;
        }
        // 双方同时邀请：房主的邀请优先
        if (this.pendingInvite && this.hooks.getRole() === 'host') return;
        this.pendingInvite = null;
        this.incomingInvite = { inviteId: msg.inviteId, cfg: msg.cfg, fromName: msg.fromName };
        this.hooks.playPop(720);
        if (this.hooks.isOtherModalOpen()) {
          this.hooks.toast(`🙈 ${msg.fromName} 邀请你玩捉迷藏！`);
        }
        this.renderInviteModal();
        break;
      }
      case 'accept': {
        if (!this.pendingInvite || this.pendingInvite.inviteId !== msg.inviteId) return;
        const base = this.pendingInvite.cfg;
        const cfg: HsConfig = {
          ...base,
          gameId: rid(),
          ...(base.mode === 'prop_hunt' ? { decoys: this.hooks.generatePropDecoys(base.zones) } : {}),
        };
        this.pendingInvite = null;
        this.hooks.send({ k: 'start', cfg, hidingMs: HIDING_MS }, true);
        this.startGame(cfg);
        break;
      }
      case 'decline': {
        if (this.pendingInvite?.inviteId === msg.inviteId) {
          this.pendingInvite = null;
          this.hooks.toast(`🙈 ${msg.byName} 暂时不想玩捉迷藏～`);
        }
        break;
      }
      case 'start': {
        this.incomingInvite = null;
        this.pendingInvite = null;
        this.startGame(msg.cfg);
        // 按发送方剩余时长对齐倒计时
        this.phaseEndsAt = performance.now() + Math.max(1000, Math.min(HIDING_MS, msg.hidingMs));
        break;
      }
      case 'hideSeekState': {
        if (!this.cfg || msg.gameId !== this.cfg.gameId) return;
        const now = performance.now();
        if (!this.localIsHider) {
          // 躲藏方是阶段权威：寻找方按其回传的阶段与剩余时间对齐
          if (msg.phase === 'hiding') this.partnerHidden = msg.hidden;
          if (msg.phase === 'seeking' && (this.phase === 'hiding' || this.phase === 'seeking')) {
            const wasHiding = this.phase === 'hiding';
            const remain = Math.max(1000, Math.min(SEEK_MS, msg.remainMs));
            this.fallbackSeek = false;
            this.phase = 'seeking';
            this.phaseEndsAt = now + remain;
            this.phaseStartedAt = this.phaseEndsAt - SEEK_MS;
            this.lastTimerSec = -1;
            if (wasHiding) {
              this.hooks.playPop(880);
              this.hooks.toast(
                this.getMode() === 'prop_hunt'
                  ? '🔍 开始搜寻！靠近可疑家具或真家具按「👀 辨认检查」'
                  : '🔍 开始搜寻！靠近藏身点按交互键「👀 掀开查看」'
              );
            }
          } else if (msg.phase === 'hiding' && this.phase === 'seeking' && this.fallbackSeek) {
            // 本地兜底判断过早：躲藏方仍在倒计时，退回闭眼阶段
            this.fallbackSeek = false;
            this.phase = 'hiding';
            this.phaseEndsAt = now + Math.max(500, Math.min(HIDING_MS, msg.remainMs));
            this.phaseStartedAt = this.phaseEndsAt - HIDING_MS;
            this.lastTimerSec = -1;
          } else if (msg.phase === 'hiding' && this.phase === 'hiding') {
            this.phaseEndsAt = now + Math.max(500, Math.min(HIDING_MS, msg.remainMs));
            this.lastTimerSec = -1;
          }
          this.renderAll();
        } else if (this.phase === 'result' && this.lastResult) {
          // 寻找方漏收结算包：重发
          this.hooks.send(this.lastResult, true);
        } else if (this.getMode() === 'prop_hunt' && this.propLocked && this.selectedPropType) {
          const p = this.hooks.getLocalPlayer();
          this.hooks.send(
            { k: 'prop_state', gameId: this.cfg.gameId, propType: this.selectedPropType, locked: true, propFlip: this.propFlip, floor: p.floor, x: p.x, y: p.y },
            true
          );
        }
        if (msg.req) this.sendState(false);
        break;
      }
      case 'ready_state': {
        if (!this.cfg || msg.gameId !== this.cfg.gameId || this.localIsHider) return;
        this.partnerHidden = msg.hidden;
        this.renderAll();
        break;
      }
      case 'seek_start': {
        if (!this.cfg || msg.gameId !== this.cfg.gameId || this.localIsHider) return;
        this.fallbackSeek = false;
        this.lastTimerSec = -1;
        this.phase = 'seeking';
        this.phaseStartedAt = performance.now();
        this.phaseEndsAt = this.phaseStartedAt + Math.max(1000, Math.min(SEEK_MS, msg.seekMs));
        this.hooks.playPop(880);
        this.hooks.toast(
          this.getMode() === 'prop_hunt'
            ? '🔍 开始搜寻！靠近可疑家具或真家具按「👀 辨认检查」'
            : '🔍 开始搜寻！靠近藏身点按交互键「👀 掀开查看」'
        );
        this.renderAll();
        break;
      }
      case 'prop_state': {
        if (!this.cfg || msg.gameId !== this.cfg.gameId || this.localIsHider) return;
        this.remoteProp = {
          propType: msg.propType,
          propFlip: msg.propFlip ?? this.remoteProp?.propFlip ?? false,
          locked: msg.locked,
          floor: msg.floor ?? this.remoteProp?.floor ?? this.hooks.getLocalPlayer().floor,
          x: msg.x ?? this.remoteProp?.x ?? 10,
          y: msg.y ?? this.remoteProp?.y ?? 10,
        };
        break;
      }
      case 'prop_check': {
        if (!this.cfg || msg.gameId !== this.cfg.gameId || !this.localIsHider || this.phase !== 'seeking') return;
        this.hiderChecks += 1;
        if (msg.hitPlayer) {
          this.finishAsHider('seeker', 'found');
        } else {
          this.hiderMisses += 1;
          this.hooks.toast('😏 对方敲错了一件真家具！扣了 1 颗心～');
          this.renderPanel();
        }
        break;
      }
      case 'seeker_hp': {
        if (!this.cfg || msg.gameId !== this.cfg.gameId || !this.localIsHider) return;
        this.seekerHp = Math.max(0, Math.min(PROP_MAX_HP, msg.hp));
        if (this.seekerHp <= 0 && this.phase === 'seeking') {
          this.hooks.toast('🎉 对方血量归零！你伪装得太完美啦，获胜！');
          this.finishAsHider('hider', 'exhausted');
        } else {
          this.renderPanel();
        }
        break;
      }
      case 'hint': {
        if (!this.cfg || msg.gameId !== this.cfg.gameId || this.localIsHider) return;
        this.hints[msg.n - 1] = msg.text;
        this.showHintPop(`💡 第 ${msg.n} 次提示`, msg.text);
        this.hooks.playPop(990);
        this.renderAll();
        break;
      }
      case 'check': {
        if (!this.cfg || msg.gameId !== this.cfg.gameId || !this.localIsHider || this.phase !== 'seeking') return;
        this.hiderChecks += 1;
        const found = msg.spotId === this.hiddenSpotId;
        const s = getHsSpot(msg.spotId);
        this.hooks.send({ k: 'check_result', gameId: this.cfg.gameId, spotId: msg.spotId, found }, true);
        if (found) {
          this.finishAsHider('seeker', 'found');
        } else {
          this.hiderMisses += 1;
          if (this.hiderChecks >= MAX_SEEK_CHECKS) {
            this.hooks.toast(`🎉 对方用完 ${MAX_SEEK_CHECKS} 次机会仍扑空啦！你赢了！`);
            this.finishAsHider('hider', 'exhausted');
          } else {
            const left = MAX_SEEK_CHECKS - this.hiderChecks;
            this.hooks.toast(`😏 对方掀开了「${s?.label ?? '某处'}」，扑空啦！（对方还剩 ${left} 次）`);
            this.renderAll();
          }
        }
        break;
      }
      case 'check_result': {
        if (!this.cfg || msg.gameId !== this.cfg.gameId || this.localIsHider) return;
        if (this.pendingCheckSpot === msg.spotId) this.pendingCheckSpot = null;
        if (!msg.found) {
          this.seekerMisses += 1;
          this.checkedSpots.add(msg.spotId);
          this.checkCooldownUntil = performance.now() + CHECK_COOLDOWN_MS;
          const left = Math.max(0, MAX_SEEK_CHECKS - this.seekerChecks);
          this.hooks.setLocalBubble(
            left > 0 ? `🤔 这里没人… 还剩 ${left} 次` : '😵 搜查机会用完啦！',
            CHECK_COOLDOWN_MS
          );
          this.hooks.playPop(330);
          this.renderAll();
        }
        break;
      }
      case 'noise': {
        if (!this.cfg || msg.gameId !== this.cfg.gameId || this.localIsHider) return;
        if (msg.sound === 'meow') this.hooks.playMeow();
        else this.hooks.playMusicBox();
        if (msg.spotId) {
          this.decoySpotId = msg.spotId;
          this.decoyUntil = performance.now() + DECOY_SHAKE_MS;
        }
        const decoySpot = getHsSpot(msg.spotId);
        const sameFloor = decoySpot ? decoySpot.floor === this.hooks.getLocalPlayer().floor : msg.sameFloor;
        this.showHintPop(
          msg.sound === 'meow' ? '🐱 喵～' : '🎶 叮叮咚…',
          msg.sound === 'meow'
            ? `不知从哪传来一声猫叫${sameFloor ? '，好像有藏身点晃了一下…' : '，听起来有点远…'}`
            : `不知从哪飘来一段八音盒旋律${sameFloor ? '，好像有藏身点闪了一下…' : '，听起来有点远…'}`
        );
        break;
      }
      case 'taunt': {
        if (!this.cfg || msg.gameId !== this.cfg.gameId || this.localIsHider) return;
        if (msg.sound === 'oink') this.hooks.playPigOink();
        else if (msg.sound === 'sneeze') this.hooks.playSneeze();
        else if (msg.sound === 'dumbbell') this.hooks.playDumbbellClink();
        else if (msg.sound === 'whistle') this.hooks.playWhistle();
        else this.hooks.playWoodKnock();
        if (this.getMode() === 'prop_hunt' && msg.sameFloor) {
          this.propGlintUntil = performance.now() + PROP_GLINT_MS;
        }
        this.showHintPop(HS_TEXT.tauntSeekerTitle(msg.sound), HS_TEXT.tauntSeekerDesc(msg.sound, msg.sameFloor));
        break;
      }
      case 'end': {
        if (!this.cfg || msg.gameId !== this.cfg.gameId || this.localIsHider) return;
        if (this.phase === 'result' && this.lastResult?.gameId === msg.gameId) return;
        this.applyEnd(msg);
        break;
      }
      case 'exit': {
        if (msg.phase === 'result' || this.phase === 'result') {
          if (this.cfg && msg.gameId === this.cfg.gameId) {
            this.partnerLeftResult = true;
            if (this.modalOpen && this.phase === 'result') this.renderResultModal();
            this.hooks.toast(`🏡 ${msg.byName} 已返回日常`);
          }
          return;
        }
        if (this.isActive() && this.cfg && msg.gameId === this.cfg.gameId) {
          this.closePropPicker();
          this.spectatorActive = false;
          this.propLocked = false;
          this.propFlip = false;
          this.reDisguiseUntil = 0;
          this.propGlintUntil = 0;
          this.decoys = [];
          this.verifiedFurnitureIds.clear();
          this.radarUsed = false;
          this.selectedPropType = null;
          this.remoteProp = null;
          this.panelEl.classList.remove('fever');
          this.phase = 'idle';
          this.hideModal();
          this.hooks.onSpectatorFloorChange(this.hooks.getLocalPlayer().floor);
          this.hooks.snapCameraToPlayer();
          this.hooks.onGameEnd();
          if (this.localIsHider) this.hooks.syncPlayerNow(true);
          this.hooks.toast(`🏡 ${msg.byName} 退出了捉迷藏，已恢复日常`);
          this.renderAll();
        }
        break;
      }
    }
  }

  // ===================== Per-frame update =====================

  public update(_dt: number): void {
    if (this.phase === 'idle') return;
    const now = performance.now();

    if (this.isActive() && this.cfg) {
      if (this.localIsHider) {
        if (this.phase === 'hiding' && now >= this.phaseEndsAt) {
          this.startSeeking();
        } else if (this.phase === 'seeking') {
          const elapsed = now - this.phaseStartedAt;
          const isProp = this.getMode() === 'prop_hunt';
          const spot = getHsSpot(this.hiddenSpotId);
          // Only trigger 1 vague clue hint at 60s elapsed (30s remaining)
          if (this.hintsSent < 1 && elapsed >= 60_000) {
            this.hintsSent = 1;
            const myFloor = this.hooks.getLocalPlayer().floor;
            const floorName = SPECTATOR_FLOORS.find((f) => f.id === myFloor)?.label ?? '神秘楼层';
            const text = isProp ? `模糊线索：伪装的家具好像就藏在【${floorName}】附近…` : spot?.hint ?? `好像在【${floorName}】附近…`;
            this.hooks.send({ k: 'hint', gameId: this.cfg.gameId, n: 1, text }, true);
            this.hooks.toast('💡 已在 60s 节点向对方发出唯一一次模糊线索');
          }
          if (this.relocateUntil > 0 && now >= this.relocateUntil) {
            this.relocateUntil = 0;
            if (!this.hiddenSpotId) this.autoHide();
            this.renderAll();
          }
          if (this.reDisguiseUntil > 0 && now >= this.reDisguiseUntil) {
            this.reDisguiseUntil = 0;
            if (!this.selectedPropType) {
              this.selectedPropType = HS_PROPS[Math.floor(Math.random() * HS_PROPS.length)].id;
            }
            const snapped = this.hooks.snapLocalToWalkableTileCenter();
            this.propLocked = true;
            this.closePropPicker();
            this.hooks.send(
              {
                k: 'prop_state',
                gameId: this.cfg.gameId,
                propType: this.selectedPropType,
                locked: true,
                propFlip: this.propFlip,
                floor: snapped.floor,
                x: snapped.x,
                y: snapped.y,
              },
              true
            );
            this.hooks.toast(HS_TEXT.reDisguiseAutoLockToast());
            this.renderAll();
          }
          if (now >= this.phaseEndsAt) {
            this.finishAsHider('hider', 'timeout');
            return;
          }
        }
      } else if (this.phase === 'hiding') {
        if (now >= this.phaseEndsAt + HIDING_SYNC_FALLBACK_MS) this.enterSeekingFallback();
      } else if (this.phase === 'seeking') {
        // 断线 / 丢包兜底：超时 5 秒仍未收到结算，本地判躲藏方胜
        if (now >= this.phaseEndsAt + 5000) {
          this.applyEnd({
            k: 'end',
            gameId: this.cfg.gameId,
            winner: 'hider',
            endReason: 'timeout',
            spotId: null,
            seekMs: SEEK_MS,
            checks: this.seekerChecks,
            misses: this.seekerMisses,
            hiderName: this.hooks.getPartnerName(),
            seekerName: this.hooks.getLocalName(),
          });
          return;
        }
      }
      this.updateTimerText(now);
      this.updateMarkers();
      this.updateBlackout();
    }
  }

  private updateTimerText(now: number): void {
    const remain = Math.max(0, Math.ceil((this.phaseEndsAt - now) / 1000));
    if (remain === this.lastTimerSec) return;
    this.lastTimerSec = remain;
    const fever = this.phase === 'seeking' && remain > 0 && remain <= Math.round(FEVER_TIME_MS / 1000);
    this.panelEl.classList.toggle('fever', fever);
    if (fever && !this.feverAnnounced) {
      this.feverAnnounced = true;
      this.hooks.playPop(920);
      this.hooks.toast(
        this.localIsHider
          ? HS_TEXT.feverHiderToast()
          : HS_TEXT.feverSeekerToast(Boolean(this.cfg?.blackout))
      );
      this.renderPanel();
    } else if (fever) {
      this.hooks.playFeverTick(remain <= 10);
    }
    this.panelEl.querySelectorAll<HTMLElement>('[data-hs-timer]').forEach((el) => {
      el.textContent = `${remain}s`;
      el.classList.toggle('fever', fever);
      el.classList.toggle('urgent', remain <= 10);
    });
    const tauntRem = Math.max(0, Math.ceil((this.tauntCooldownUntil - now) / 1000));
    document.querySelectorAll<HTMLButtonElement>('[data-hs-taunt-btn]').forEach((btn) => {
      const compact = btn.dataset.hsTauntBtn === 'compact';
      btn.disabled = tauntRem > 0;
      btn.classList.toggle('used', tauntRem > 0);
      btn.textContent =
        tauntRem > 0
          ? HS_TEXT.btnTauntCd(tauntRem)
          : compact
            ? HS_TEXT.btnTauntCompact()
            : HS_TEXT.btnTauntFull();
    });
    if (this.isReDisguising()) {
      const rdRem = Math.max(0, Math.ceil((this.reDisguiseUntil - now) / 1000));
      const rdEl = this.panelEl.querySelector<HTMLElement>('[data-hs-redisguise-timer]');
      if (rdEl) rdEl.textContent = `${rdRem}s`;
    }
    const big = this.curtainEl.querySelector<HTMLElement>('[data-hs-curtain-timer]');
    if (big) big.textContent = String(remain);
    if (this.phase === 'seeking' && !this.localIsHider) {
      const elapsed = Math.floor((now - this.phaseStartedAt) / 1000);
      const nextHint = elapsed < 60 ? 60 - elapsed : -1;
      const hintEl = this.panelEl.querySelector<HTMLElement>('[data-hs-nexthint]');
      if (hintEl) hintEl.textContent = nextHint > 0 ? `模糊线索倒计时 ${nextHint}s` : '本局线索已放出';

      if (this.getMode() === 'prop_hunt') {
        const probeRem = Math.max(0, Math.ceil((PROP_FREE_PROBE_MS - (now - this.phaseStartedAt)) / 1000));
        const probeEl = this.panelEl.querySelector<HTMLElement>('[data-hs-probe-badge]');
        if (probeRem > 0) {
          if (probeEl) probeEl.textContent = `🛡️ ${tx(`前30秒免伤试探 (${probeRem}s)`, `Aman 30d (${probeRem}d)`)}`;
        } else if (!this.freeProbeEndedAnnounced) {
          this.freeProbeEndedAnnounced = true;
          this.hooks.toast(tx('⚔️ 免伤试探期结束！现在敲错真家具会扣除红心哦', '⚔️ Fase aman berakhir! Salah cek sekarang -20 HP'));
          this.renderPanel();
        }
      }
    }
  }

  private updateMarkers(): void {
    // 家具伪装模式不显示固定藏身点气泡
    if (this.getMode() === 'prop_hunt') {
      this.markersEl.classList.add('hidden');
      return;
    }
    const relocating = this.isRelocating();
    const show =
      (this.localIsHider && (this.phase === 'hiding' || relocating)) ||
      (!this.localIsHider && this.phase === 'seeking');
    const showOwn = this.localIsHider && this.phase === 'seeking' && !relocating;
    if ((!show && !showOwn) || this.hooks.isOtherModalOpen()) {
      this.markersEl.classList.add('hidden');
      return;
    }
    this.markersEl.classList.remove('hidden');
    const floor = this.getViewFloor();
    const near = this.nearestSpot();
    const now = performance.now();
    const decoyActive = Boolean(this.decoySpotId && now < this.decoyUntil);
    const seen = new Set<string>();
    for (const s of this.allowedSpots()) {
      if (s.floor !== floor) continue;
      if (showOwn && s.id !== this.hiddenSpotId && !(decoyActive && s.id === this.decoySpotId)) continue;
      seen.add(s.id);
      let el = this.markerPool.get(s.id);
      if (!el) {
        el = document.createElement('div');
        el.className = 'hs-marker';
        this.markersEl.appendChild(el);
        this.markerPool.set(s.id, el);
      }
      const pos = this.hooks.worldToScreen(s.x, s.y, 46);
      el.style.transform = `translate(${Math.round(pos.x)}px, ${Math.round(pos.y)}px)`;
      let txt: string;
      let cls = 'hs-marker';
      if (this.localIsHider) {
        if (s.id === this.hiddenSpotId) {
          txt = `🤫 ${s.label}`;
          cls += ' mine';
        } else {
          txt = s.icon;
        }
      } else if (this.checkedSpots.has(s.id)) {
        txt = '❌';
        cls += ' checked';
      } else {
        txt = '👀';
      }
      if (decoyActive && s.id === this.decoySpotId) cls += ' decoy';
      if (near && near.id === s.id) cls += ' near';
      if (el.dataset.txt !== txt) {
        el.textContent = txt;
        el.dataset.txt = txt;
      }
      if (el.className !== cls) el.className = cls;
      el.style.display = '';
    }
    for (const [id, el] of this.markerPool) {
      if (!seen.has(id)) el.style.display = 'none';
    }
  }

  private updateBlackout(): void {
    if (!this.isBlackoutOn()) {
      if (!this.darkEl.classList.contains('hidden')) this.darkEl.classList.add('hidden');
      return;
    }
    this.darkEl.classList.remove('hidden');
    const local = this.hooks.getLocalPlayer();
    const viewFloor = this.getViewFloor();
    const zoom = this.hooks.getZoom();
    const layers: string[] = [];
    const glows = WARM_GLOWS[String(viewFloor)] ?? [];
    for (const g of glows) {
      const p = this.hooks.worldToScreen(g.x, g.y, 30);
      const r = Math.round(62 * zoom * g.r);
      layers.push(
        `radial-gradient(circle at ${Math.round(p.x)}px ${Math.round(p.y)}px, rgba(255,198,112,0.34) 0px, rgba(255,170,80,0.16) ${Math.round(r * 0.45)}px, rgba(255,160,70,0) ${r}px)`
      );
    }
    let flash: PlayerState | null = null;
    if (!this.localIsHider) flash = local;
    else {
      const seeker = this.hooks.getRemotePlayer();
      if (seeker && seeker.floor === viewFloor) flash = seeker;
      // 躲藏方自身一圈微光，便于看清自己
      if (local.floor === viewFloor) {
        const me = this.hooks.worldToScreen(local.x, local.y, 22);
        const mr = Math.round(26 * zoom);
        layers.push(
          `radial-gradient(circle at ${Math.round(me.x)}px ${Math.round(me.y)}px, rgba(255,226,170,0.16) 0px, rgba(255,226,170,0) ${mr}px)`
        );
      }
    }
    if (flash) {
      const p = this.hooks.worldToScreen(flash.x, flash.y, 22);
      const feverBoost = this.isFeverTime() ? 1.24 : 1;
      const R = Math.round(Math.max(120, Math.round(64 * zoom)) * feverBoost);
      layers.push(
        `radial-gradient(circle at ${Math.round(p.x)}px ${Math.round(p.y)}px, rgba(255,244,210,0.12) 0px, rgba(255,244,210,0.05) ${Math.round(R * 0.5)}px, rgba(18,26,62,0.40) ${R}px, rgba(14,20,50,0.64) ${Math.round(R * 1.7)}px)`
      );
    } else {
      layers.push('linear-gradient(rgba(14,20,50,0.62), rgba(14,20,50,0.62))');
    }
    this.darkEl.style.background = layers.join(',');
  }

  // ===================== Rendering =====================

  private renderAll(): void {
    this.renderPanel();
    this.renderSpectatorBar();
    this.renderCurtain();
    if (!this.isActive()) {
      this.markersEl.classList.add('hidden');
      this.darkEl.classList.add('hidden');
      this.spectatorEl.classList.add('hidden');
    }
    this.lastTimerSec = -1;
    this.updateTimerText(performance.now());
  }

  private renderSpectatorBar(): void {
    const show = this.isSpectating();
    this.spectatorEl.classList.toggle('hidden', !show);
    if (!show) {
      this.spectatorEl.innerHTML = '';
      return;
    }
    const cur = this.spectatorFloor;
    const pills = SPECTATOR_FLOORS.map(
      (f) => `<button type="button" class="hs-spec-pill${f.id === cur ? ' active' : ''}" data-hs-floor="${String(f.id)}">${f.label}</button>`
    ).join('');
    const tauntRem = Math.max(0, Math.ceil((this.tauntCooldownUntil - performance.now()) / 1000));
    const tauntSpecBtn =
      this.phase === 'seeking'
        ? `<button type="button" class="hs-spec-return hs-spec-taunt${tauntRem > 0 ? ' used' : ''}" data-hs-spec="taunt" data-hs-taunt-btn="compact" ${tauntRem > 0 ? 'disabled' : ''}>${tauntRem > 0 ? HS_TEXT.btnTauntCd(tauntRem) : HS_TEXT.btnTauntCompact()}</button>`
        : '';
    this.spectatorEl.innerHTML = `
      <div class="hs-spec-floors">
        <span class="hs-spec-tag">👁️ ${tx('观战', 'Pantau')}</span>
        ${pills}
      </div>
      ${tauntSpecBtn}
      <button type="button" class="hs-spec-return" data-hs-spec="return">${HS_TEXT.btnReturnPos()}</button>
    `;
  }

  private onSpectatorClick(e: MouseEvent): void {
    const target = e.target as HTMLElement;
    const floorBtn = target.closest<HTMLButtonElement>('[data-hs-floor]');
    if (floorBtn?.dataset.hsFloor !== undefined) {
      const raw = floorBtn.dataset.hsFloor;
      const floor: FloorId = raw === 'yard' || raw === 'lake' ? raw : (Number(raw) as 0 | 1 | 2 | 3 | 4);
      this.setSpectatorFloor(floor);
      return;
    }
    if (target.closest('[data-hs-spec="taunt"]')) {
      this.triggerTauntSound();
      return;
    }
    if (target.closest('[data-hs-spec="return"]')) {
      this.returnFromSpectator();
    }
  }

  private renderPanel(): void {
    if (!this.isActive() || !this.cfg) {
      this.panelEl.classList.add('hidden');
      this.panelEl.innerHTML = '';
      return;
    }
    this.panelEl.classList.remove('hidden');
    const isProp = this.getMode() === 'prop_hunt';
    const phaseLabel =
      this.phase === 'hiding'
        ? isProp
          ? HS_TEXT.phaseHidingProp()
          : HS_TEXT.phaseHidingClassic()
        : HS_TEXT.phaseSeeking();
    const roleLabel = this.localIsHider ? HS_TEXT.roleHider() : HS_TEXT.roleSeeker();
    const spot = getHsSpot(this.hiddenSpotId);
    const propDef = HS_PROPS.find((p) => p.id === this.selectedPropType);
    const propLabel = propDef ? `${propDef.icon} ${this.esc(getHsPropLabel(propDef))}` : '';
    const specUnlocked = this.isSpectatorUnlocked();
    const specBtn = specUnlocked
      ? `<button type="button" class="hs-chip-btn ${this.spectatorActive ? 'primary' : ''}" data-hs="spectate">${this.spectatorActive ? HS_TEXT.btnExitSpectate() : HS_TEXT.btnSpectate()}</button>`
      : '';
    const tauntRem = Math.max(0, Math.ceil((this.tauntCooldownUntil - performance.now()) / 1000));
    const tauntBtn = `<button type="button" class="hs-chip-btn ${tauntRem > 0 ? 'used' : 'primary'}" data-hs="taunt" data-hs-taunt-btn="full" ${tauntRem > 0 ? 'disabled' : ''}>${tauntRem > 0 ? HS_TEXT.btnTauntCd(tauntRem) : HS_TEXT.btnTauntFull()}</button>`;
    let status = '';
    let buttons = '';
    if (this.localIsHider) {
      if (isProp) {
        if (this.phase === 'hiding') {
          status = this.propLocked
            ? `${tx('已锁定', 'Terkunci')} <b>${propLabel}</b>${this.propFlip ? tx('（镜像）', ' (Balik)') : ''}`
            : propDef
              ? `${tx('当前', 'Wujud')} <b>${propLabel}</b>${this.propFlip ? tx('（镜像）', ' (Balik)') : ''} · ${tx('微调后锁定吸附地砖', 'Atur lalu kunci')}`
              : tx('点「变身家具」挑选外观并锁定伪装', 'Pilih perabot lalu kunci wujud');
          const flipBtn = propDef
            ? `<button type="button" class="hs-chip-btn" data-hs="flip_prop">${HS_TEXT.btnFlipProp()}</button>`
            : '';
          buttons = this.propLocked
            ? `<button type="button" class="hs-chip-btn" data-hs="unlock_prop">${HS_TEXT.btnUnlockProp()}</button>
               ${flipBtn}
               <button type="button" class="hs-chip-btn primary" data-hs="ready">${HS_TEXT.btnStartSeek()}</button>${specBtn}`
            : `<button type="button" class="hs-chip-btn primary" data-hs="pick_prop">${propDef ? HS_TEXT.btnChangeProp() : HS_TEXT.btnPickProp()}</button>` +
              flipBtn +
              (propDef ? `<button type="button" class="hs-chip-btn primary" data-hs="lock_prop">${HS_TEXT.btnLockProp()}</button>` : '');
        } else if (this.isReDisguising()) {
          const rdRem = Math.max(0, Math.ceil((this.reDisguiseUntil - performance.now()) / 1000));
          status = `${tx('🎭 跨房换皮中', '🎭 Ganti Wujud')} (<b data-hs-redisguise-timer>${rdRem}s</b>) · ${tx('移到新房间重选家具并锁定', 'Pindah ruangan lalu pilih & kunci')}`;
          buttons =
            `<button type="button" class="hs-chip-btn primary" data-hs="pick_prop">${HS_TEXT.btnChangeProp()}</button>` +
            (propDef ? `<button type="button" class="hs-chip-btn" data-hs="flip_prop">${HS_TEXT.btnFlipProp()}</button>` : '') +
            `<button type="button" class="hs-chip-btn primary" data-hs="lock_prop">${HS_TEXT.btnLockProp()}</button>`;
        } else {
          const hearts = Math.ceil(this.seekerHp / PROP_HP_LOSS);
          status = `${tx('伪装', 'Wujud')} <b>${propLabel || tx('家具', 'Perabot')}</b> · ❤️ ×${hearts}（${this.seekerHp} HP）`;
          const reDisguiseBtn = `<button type="button" class="hs-chip-btn ${this.reDisguiseUsed ? 'used' : ''}" data-hs="redisguise" ${this.reDisguiseUsed ? 'disabled' : ''}>${HS_TEXT.btnReDisguise(this.reDisguiseUsed)}</button>`;
          buttons = `${tauntBtn}${reDisguiseBtn}${specBtn}`;
        }
      } else if (this.phase === 'hiding') {
        status = spot
          ? `${tx('已躲进', 'Sembunyi di')} <b>${spot.icon} ${spot.label}</b>`
          : tx('走近藏身点按交互键「躲在这里」', 'Dekati spot & tekan tombol interaksi');
        buttons = spot
          ? `<button type="button" class="hs-chip-btn" data-hs="unhide">${HS_TEXT.btnUnhide()}</button>
             <button type="button" class="hs-chip-btn primary" data-hs="ready">${HS_TEXT.btnReadyHide()}</button>${specBtn}`
          : '';
      } else {
        const left = Math.max(0, MAX_SEEK_CHECKS - this.hiderChecks);
        const noiseLeft = Math.max(0, MAX_NOISE_USES - this.noiseUsedCount);
        const relocating = this.isRelocating();
        status = relocating
          ? tx('🏃 <b>悄然转移中！</b>4 秒内走近新藏身点重新躲藏', '🏃 <b>Pindah diam-diam!</b> Pilih spot baru dalam 4d')
          : `${tx('躲在', 'Di')} <b>${spot ? `${spot.icon} ${spot.label}` : '神秘角落'}</b> · 🔍 ×${left}`;
        buttons =
          tauntBtn +
          `<button type="button" class="hs-chip-btn ${noiseLeft <= 0 ? 'used' : ''}" data-hs="noise" ${noiseLeft <= 0 ? 'disabled' : ''}>${HS_TEXT.btnNoise(noiseLeft)}</button>` +
          `<button type="button" class="hs-chip-btn ${this.relocateUsed ? 'used' : ''}" data-hs="relocate" ${this.relocateUsed ? 'disabled' : ''}>${HS_TEXT.btnRelocate(this.relocateUsed)}</button>` +
          specBtn;
      }
    } else if (this.phase === 'hiding') {
      status = this.partnerHidden
        ? tx('✅ 对方已经藏好了', '✅ Partner sudah siap')
        : isProp
          ? tx('对方正在变身家具藏起来…', 'Partner sedang menyamar jadi perabot…')
          : tx('对方正在偷偷躲藏…', 'Partner sedang bersembunyi…');
    } else if (isProp) {
      const hearts = Math.ceil(this.seekerHp / PROP_HP_LOSS);
      const inProbe = this.isInFreeProbePeriod(performance.now());
      const probeRem = Math.max(0, Math.ceil((PROP_FREE_PROBE_MS - (performance.now() - this.phaseStartedAt)) / 1000));
      status = inProbe
        ? `<span class="hs-probe-pill" data-hs-probe-badge>🛡️ ${tx(`前30秒免伤试探 (${probeRem}s)`, `Aman 30d (${probeRem}d)`)}</span> · <span data-hs-nexthint></span>`
        : `${tx('敲错扣 20 HP · 已验真标 ✓', 'Salah -20 HP · Asli ditandai ✓')} · <span data-hs-nexthint></span>`;
      const pct = Math.max(0, Math.min(100, this.seekerHp));
      const radarBtn = `<button type="button" class="hs-chip-btn ${this.radarUsed ? 'used' : 'primary'}" data-hs="radar" ${this.radarUsed ? 'disabled' : ''}>${HS_TEXT.btnRadar(this.radarUsed)}</button>`;
      buttons = `<div class="hs-hp-wrap"><span class="hs-hp-text">❤️ ×${hearts}</span><div class="hs-hp-bar"><div class="hs-hp-fill${pct <= 40 ? ' low' : ''}" style="width:${pct}%"></div></div><span class="hs-hp-num">${this.seekerHp}</span></div>${radarBtn}`;
    } else {
      const left = Math.max(0, MAX_SEEK_CHECKS - this.seekerChecks);
      status = `${tx('已掀开', 'Dicek')} ${this.seekerChecks}/${MAX_SEEK_CHECKS}（${tx('剩', 'sisa')} ${left}） · <span data-hs-nexthint></span>`;
    }
    const seekerLeft = Math.max(0, MAX_SEEK_CHECKS - this.seekerChecks);
    const checksBadge =
      !this.localIsHider && this.phase === 'seeking' && !isProp
        ? `<span class="hs-role hs-checks${seekerLeft <= 2 ? ' low' : ''}">🔍 ×${seekerLeft}</span>`
        : '';
    const hintsHtml =
      !this.localIsHider && this.hints.length
        ? `<div class="hs-hints">${this.hints
            .map((h, i) => (h ? `<span class="hs-hint-chip">💡${i + 1} ${this.esc(h)}</span>` : ''))
            .join('')}</div>`
        : '';
    const feverBadge = this.isFeverTime()
      ? `<span class="hs-fever-badge">${this.localIsHider ? HS_TEXT.feverHiderBadge() : HS_TEXT.feverSeekerBadge()}</span>`
      : '';
    this.panelEl.innerHTML = `
      <div class="hs-panel-row">
        <span class="hs-badge">${isProp ? HS_TEXT.badgePropHunt() : HS_TEXT.badgeClassic()} · ${phaseLabel}</span>
        <span class="hs-timer${this.isFeverTime() ? ' fever' : ''}" data-hs-timer>--</span>
        ${feverBadge}
        ${checksBadge}
        <span class="hs-role">${roleLabel}</span>
        ${this.cfg.blackout ? `<span class="hs-role">${HS_TEXT.blackoutTag()}</span>` : ''}
        <button type="button" class="hs-chip-btn ghost" data-hs="exit" title="${tx('退出捉迷藏', 'Keluar')}">✖</button>
      </div>
      <div class="hs-panel-row small">${status}</div>
      ${buttons ? `<div class="hs-panel-row hs-btn-row">${buttons}</div>` : ''}
      ${hintsHtml}
    `;
  }

  private onPanelClick(e: MouseEvent): void {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-hs]');
    if (!btn) return;
    switch (btn.dataset.hs) {
      case 'exit':
        this.exitGame();
        break;
      case 'ready':
        if (this.localIsHider && this.phase === 'hiding' && (this.hiddenSpotId || this.propLocked)) this.startSeeking();
        break;
      case 'unhide':
        this.unlockSpot();
        break;
      case 'pick_prop':
        this.openPropPicker();
        break;
      case 'flip_prop':
        this.flipProp();
        break;
      case 'lock_prop':
        this.lockPropDisguise();
        break;
      case 'unlock_prop':
        this.unlockPropDisguise();
        break;
      case 'spectate':
        this.toggleSpectator();
        break;
      case 'taunt':
        this.triggerTauntSound();
        break;
      case 'redisguise':
        this.startReDisguise();
        break;
      case 'radar':
        this.triggerAreaRadar();
        break;
      case 'noise':
        this.makeNoise();
        break;
      case 'relocate':
        this.startRelocate();
        break;
    }
  }

  private startRelocate(): void {
    if (!this.cfg || !this.localIsHider || this.phase !== 'seeking' || this.relocateUsed) return;
    this.relocateUsed = true;
    this.relocateUntil = performance.now() + RELOCATE_MS;
    this.hiddenSpotId = null;
    this.hiderLocked = false;
    this.spectatorActive = false;
    this.hooks.onSpectatorFloorChange(this.hooks.getLocalPlayer().floor);
    this.hooks.snapCameraToPlayer();
    this.hooks.playPop(820);
    this.hooks.setLocalBubble('🏃 悄然转移中…', RELOCATE_MS);
    this.hooks.toast('🏃 悄然转移！4 秒内隐身疾跑，快走近新藏身点按交互键重新躲藏！');
    this.renderAll();
  }

  private triggerTauntSound(): void {
    if (!this.cfg || !this.localIsHider || this.phase !== 'seeking') return;
    const now = performance.now();
    if (now < this.tauntCooldownUntil) {
      const left = Math.ceil((this.tauntCooldownUntil - now) / 1000);
      this.hooks.toast(HS_TEXT.tauntCdToast(left));
      return;
    }
    this.tauntCooldownUntil = now + TAUNT_COOLDOWN_MS;
    const sounds: Array<'oink' | 'sneeze' | 'dumbbell' | 'whistle'> = ['oink', 'sneeze', 'dumbbell', 'whistle'];
    const sound = sounds[Math.floor(Math.random() * sounds.length)];
    const seeker = this.hooks.getRemotePlayer();
    const local = this.hooks.getLocalPlayer();
    const sameFloor = Boolean(seeker && seeker.floor === local.floor);
    if (this.getMode() === 'prop_hunt') {
      this.propGlintUntil = now + PROP_GLINT_MS;
    }
    this.hooks.send({ k: 'taunt', gameId: this.cfg.gameId, sound, sameFloor }, true);
    if (sound === 'oink') this.hooks.playPigOink();
    else if (sound === 'sneeze') this.hooks.playSneeze();
    else if (sound === 'dumbbell') this.hooks.playDumbbellClink();
    else this.hooks.playWhistle();
    this.hooks.toast(HS_TEXT.tauntLocal(sound));
    this.lastTimerSec = -1;
    this.renderPanel();
    if (this.isSpectating()) this.renderSpectatorBar();
  }

  private makeNoise(): void {
    if (!this.cfg || !this.localIsHider || this.phase !== 'seeking' || this.noiseUsedCount >= MAX_NOISE_USES) return;
    this.noiseUsedCount += 1;
    const sound: 'meow' | 'musicbox' = Math.random() < 0.5 ? 'meow' : 'musicbox';
    const seeker = this.hooks.getRemotePlayer();
    const candidates = this.allowedSpots().filter((s) => s.id !== this.hiddenSpotId);
    const decoy = candidates.length ? candidates[Math.floor(Math.random() * candidates.length)] : null;
    const sameFloor = Boolean(seeker && decoy && seeker.floor === decoy.floor);
    if (decoy) {
      this.decoySpotId = decoy.id;
      this.decoyUntil = performance.now() + DECOY_SHAKE_MS;
    }
    this.hooks.send({ k: 'noise', gameId: this.cfg.gameId, sound, sameFloor, spotId: decoy?.id }, true);
    if (sound === 'meow') this.hooks.playMeow();
    else this.hooks.playMusicBox();
    const left = MAX_NOISE_USES - this.noiseUsedCount;
    this.hooks.toast(
      `${sound === 'meow' ? '🐱 你学了一声猫叫「喵～」' : '🎶 你拧响了一段八音盒旋律'}${decoy ? `，在「${decoy.label}」制造了晃动` : ''}！（剩 ${left} 次）`
    );
    this.renderPanel();
    this.lastTimerSec = -1;
  }

  private renderCurtain(): void {
    const show = this.phase === 'hiding' && !this.localIsHider;
    this.curtainEl.classList.toggle('hidden', !show);
    if (!show) {
      this.curtainEl.innerHTML = '';
      return;
    }
    this.curtainEl.innerHTML = `
      <div class="hs-curtain-inner">
        <div class="hs-curtain-emoji">🙈</div>
        <div class="hs-curtain-title">闭上眼睛数数中…</div>
        <div class="hs-curtain-timer" data-hs-curtain-timer>20</div>
        <div class="hs-curtain-status ${this.partnerHidden ? 'ready' : ''}">${
          this.partnerHidden ? '✅ 对方已经藏好了，马上开始找！' : '🤫 对方正在偷偷寻找藏身之处…'
        }</div>
        <div class="hs-curtain-tip">${this.cfg?.mode === 'prop_hunt' ? '🪑 家具伪装模式 · ' : ''}本局范围：${this.cfg ? this.zonesText(this.cfg.zones) : ''}${
          this.cfg?.blackout ? ' · 🕯️ 烛光停电模式' : ''
        }</div>
        <button type="button" class="hs-btn ghost small" data-hs="exit">退出捉迷藏</button>
      </div>
    `;
  }

  private showHintPop(title: string, text: string): void {
    this.hintPopEl.innerHTML = `<div class="hs-hint-pop-title">${this.esc(title)}</div><div>${this.esc(text)}</div>`;
    this.hintPopEl.classList.remove('hidden');
    this.hintPopEl.classList.remove('show');
    void this.hintPopEl.offsetWidth;
    this.hintPopEl.classList.add('show');
    window.clearTimeout((this.hintPopEl as unknown as { _t?: number })._t);
    (this.hintPopEl as unknown as { _t?: number })._t = window.setTimeout(() => {
      this.hintPopEl.classList.add('hidden');
    }, 5200);
  }

  private burstConfetti(): void {
    const colors = ['#f28c6b', '#f6c85f', '#7cb686', '#83b8d6', '#e68fb4', '#fff3d6'];
    const frag = document.createDocumentFragment();
    for (let i = 0; i < 60; i++) {
      const p = document.createElement('i');
      p.className = 'hs-confetti-piece';
      p.style.left = `${Math.random() * 100}vw`;
      p.style.background = colors[i % colors.length];
      p.style.animationDelay = `${Math.random() * 0.6}s`;
      p.style.animationDuration = `${2.2 + Math.random() * 1.6}s`;
      p.style.setProperty('--drift', `${(Math.random() - 0.5) * 160}px`);
      p.style.setProperty('--rot', `${Math.round(Math.random() * 720 - 360)}deg`);
      frag.appendChild(p);
    }
    this.confettiEl.appendChild(frag);
    window.setTimeout(() => {
      this.confettiEl.innerHTML = '';
    }, 4600);
  }

  private esc(s: string): string {
    return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);
  }
}
