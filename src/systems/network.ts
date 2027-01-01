import type {
  BottleLetter,
  CalendarEvent,
  ChannelType,
  ChatMessage,
  ChristmasMode,
  ChristmasTreeConfig,
  ChristmasWishCard,
  ConnectionStatus,
  EmoteId,
  FloorId,
  GardenPlotState,
  GomokuState,
  MastermindState,
  MemoryGameState,
  MqttSignalState,
  NetworkDiagnostics,
  PictionaryState,
  PigletState,
  PlayerState,
  PoseState,
  RadioState,
  SeedType,
  StickyNote,
  Painting,
  PolaroidPhoto,
  TableItem,
  TimeOfDay,
  TurtleSoupState,
  WeatherType,
  WorldSyncState,
} from '../types';
import type { HideSeekMsg } from './hideSeek';
import type { WordSyncMsg } from './wordSync';
import type { DreamEventPacket, DreamStatePacket } from './dreamTypes';
import type { AngpaoReward, NewYearWish } from './newYear';
import type {
  BadmintonStatePacket,
  LanternWalkStatePacket,
  PartyGameMsg,
  PillowStatePacket,
  ScooterProgressPacket,
  TongxinStatePacket,
} from './partyGames/types';

/** Global mqtt.js UMD bundle loaded via https://unpkg.com/mqtt/dist/mqtt.min.js */
interface MqttClientLike {
  connected: boolean;
  reconnecting?: boolean;
  subscribe(topic: string, opts?: { qos?: 0 | 1 }, cb?: (err?: Error | null) => void): void;
  publish(
    topic: string,
    message: string,
    opts?: { qos?: 0 | 1; retain?: boolean },
    cb?: (err?: Error | null) => void
  ): void;
  on(event: string, cb: (...args: unknown[]) => void): void;
  reconnect(): void;
  end(force?: boolean, opts?: Record<string, unknown>, cb?: () => void): void;
}

interface MqttGlobalLike {
  connect(
    url: string,
    options?: {
      clientId?: string;
      clean?: boolean;
      keepalive?: number;
      reconnectPeriod?: number;
      connectTimeout?: number;
      will?: {
        topic: string;
        payload: string;
        qos?: 0 | 1;
        retain?: boolean;
      };
    }
  ): MqttClientLike;
}

declare global {
  interface Window {
    mqtt?: MqttGlobalLike;
  }
}

export const ROOM_PREFIX = 'villa150/room/';
/** 固定 1v1 专属高随机度默认房间频道（兼容 URL ?room= 覆盖） */
export const DEFAULT_ROOM_CODE = 'warmwood_villa_7x9k2m_cegg';

const HEARTBEAT_INTERVAL_MS = 3500;
/** 对端静默超过该时长（毫秒）后进入「网络重连中」宽限期（心跳 3.5s，16s 无任何对端包才算可疑） */
const SILENCE_SUSPECT_MS = 16000;
/** 判定波动重连的宽限期：期间保持联机态（绝不踢回单人/AI、不中止小游戏），持续尝试重连与节点回退 */
const RECONNECT_GRACE_MS = 15000;
/** 前台 / 网络恢复时轻量心跳探测超时（毫秒）：超时无响应则立即触发重连 */
const FOREGROUND_PROBE_TIMEOUT_MS = 2500;
/** 断线 / 切后台恢复指数退避重连间隔（防刷屏） */
const RECONNECT_BACKOFF_MS = [1000, 2000, 4000, 8000] as const;
const BROKER_CONNECT_TIMEOUT_MS = 3800;
/** 短时间窗口内连续断开次数达到上限时自动切换备用 Broker */
const RAPID_DISCONNECT_WINDOW_MS = 25000;
const RAPID_DISCONNECT_FAILOVER_LIMIT = 3;
/** 关键消息未收到 ACK 时的静默重发间隔：1.5s */
const ACK_RETRY_INTERVAL_MS = 1500;
/** 关键小游戏操作最多静默重发 2 次（共最多 3 次投递） */
const CRITICAL_ACK_MAX_RETRIES = 2;
const ACK_MAX_RETRIES = 8;
/** RTT 指数滑动平均（EMA）平滑系数 */
const RTT_EMA_ALPHA = 0.25;
const HIGH_LATENCY_FAILOVER_MS = 1500;
const HIGH_LATENCY_STREAK_LIMIT = 2;
const RECONNECT_FAILURE_FAILOVER_LIMIT = 2;
const BROKER_SWITCH_COOLDOWN_MS = 18000;
const AUTO_PAIR_PROBE_MS = 900;
const LITE_SNAPSHOT_MIN_INTERVAL_MS = 600;
const LITE_SNAPSHOT_MAX_AGE_MS = 10 * 60 * 1000;
const BROKER_STORAGE_KEY = 'villa150_mqtt_broker_idx';
/** 原生 WebRTC P2P 握手超时：超过 8s 未连通 DataChannel 则无缝继续使用 MQTT 兜底，不弹窗阻断游戏 */
const P2P_HANDSHAKE_TIMEOUT_MS = 8000;
const P2P_RECONNECT_DELAY_MS = 1500;
/** 可靠有序通道：聊天、小游戏指令、准备状态、结算、快照 */
const P2P_DATA_CHANNEL_LABEL = 'villa150-p2p';
/** 无序不可重传通道（ordered: false, maxRetransmits: 0）：实时位置同步与高频状态包，避免队头阻塞 */
const P2P_FAST_CHANNEL_LABEL = 'villa150-p2p-fast';

/** 并发备选 STUN 服务器（国内低延迟 STUN + 国际备选），加快 WebRTC NAT 打洞建连速度 */
export const PEER_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.qq.com:3478' },
  { urls: 'stun:stun.miwifi.com:3478' },
  { urls: 'stun:stun.chat.bilibili.com:3478' },
  { urls: 'stun:stun.hitv.com:3478' },
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

export const MQTT_BROKERS: Array<{
  id: Exclude<ChannelType, 'unknown' | 'p2p'>;
  label: string;
  url: string;
  autoFailover?: boolean;
}> = [
  // 顺序依据实测握手延迟排序（test.mosquitto.org / eclipseprojects 实测不可用，已移除）
  { id: 'emqx', label: 'EMQX 国际节点 (推荐)', url: 'wss://broker.emqx.io:8084/mqtt', autoFailover: true },
  { id: 'emqx-cn', label: 'EMQX 国内节点', url: 'wss://broker-cn.emqx.io:8084/mqtt', autoFailover: true },
  { id: 'hivemq', label: 'HiveMQ 备用节点', url: 'wss://broker.hivemq.com:8884/mqtt', autoFailover: true },
];

function getAutoFailoverBrokerIndices(): number[] {
  const list: number[] = [];
  MQTT_BROKERS.forEach((b, idx) => {
    if (b.autoFailover !== false) list.push(idx);
  });
  return list.length > 0 ? list : [0];
}

function getNextAutoBrokerIndex(currentIdx: number): number {
  const allowed = getAutoFailoverBrokerIndices();
  const pos = allowed.indexOf(currentIdx);
  if (pos === -1) return allowed[0];
  return allowed[(pos + 1) % allowed.length];
}

export function buildPeerIds(rawCode: string): { hostId: string; guestId: string } {
  const safe = normalizeRoomCode(rawCode) || DEFAULT_ROOM_CODE;
  const trimmed = safe.slice(0, 40);
  return {
    hostId: `villa150_${trimmed}_host`,
    guestId: `villa150_${trimmed}_guest`,
  };
}

function isWebRTCSupported(): boolean {
  return typeof window !== 'undefined' && typeof RTCPeerConnection !== 'undefined';
}

type WebRtcSignalType = 'webrtc_hello' | 'webrtc_offer' | 'webrtc_answer' | 'webrtc_ice';

interface WebRtcSignalMessage {
  type: WebRtcSignalType;
  from: string;
  to?: string;
  sessionId: string;
  sdp?: RTCSessionDescriptionInit;
  candidate?: RTCIceCandidateInit;
  sentAt: number;
}

/** High-frequency real-time packets: always QoS 0 & unordered/unreliable P2P fast channel (no head-of-line blocking) */
const QOS0_PACKET_TYPES = new Set<NetPacket['type']>([
  'PLAYER_STATE',
  'PING',
  'PONG',
  'ACK',
  'EMOTE',
  'PICTIONARY_PIXEL',
  'SCOOTER_PROGRESS',
  'PILLOW_STATE',
  'BADMINTON_STATE',
  'TONGXIN_STATE',
  'LANTERN_WALK_STATE',
  'DREAM_STATE',
]);

function getPacketQos(packet: NetPacket): 0 | 1 {
  return QOS0_PACKET_TYPES.has(packet.type) ? 0 : 1;
}

/** Compact wire format for high-frequency PLAYER_STATE (transparent codec; PlayerState shape unchanged) */
const POSE_TO_SHORT: Record<PoseState, string> = { idle: 'i', walk: 'w', sit: 's', sleep: 'z' };
const SHORT_TO_POSE: Record<string, PoseState> = { i: 'idle', w: 'walk', s: 'sit', z: 'sleep' };

interface CompactPlayerMeta {
  id: string;
  n: string;
  o: PlayerState['outfit'];
  c: PlayerState['costume'];
  op?: PlayerState['outfitParts'];
  st?: string | null;
  hi?: PlayerState['heldItem'];
  bc?: 0 | 1;
  ip?: 1;
  ib?: 1;
  wb?: 1;
  sl?: PlayerState['scooterLivery'];
  wu?: number;
  wk?: PlayerState['workoutKind'];
}

interface CompactPlayerWire {
  x: number;
  y: number;
  f: FloorId;
  d: PlayerState['dir'];
  p: string;
  w?: number;
  m?: CompactPlayerMeta;
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function getPlayerMetaSig(p: PlayerState): string {
  const op = p.outfitParts;
  const opSig = op ? `${op.hat},${op.top},${op.bottom},${op.shoes}` : '';
  return `${p.id}|${p.name}|${p.outfit}|${p.costume}|${opSig}|${p.seatId ?? ''}|${p.heldItem}|${p.blanketCovered !== false ? 1 : 0}|${p.inPool ? 1 : 0}|${p.inBath ? 1 : 0}|${p.wearingBathrobe ? 1 : 0}|${p.scooterLivery ?? ''}|${p.workoutUntil ?? ''}|${p.workoutKind ?? ''}`;
}

function encodeCompactPlayer(p: PlayerState, includeMeta: boolean): CompactPlayerWire {
  const wp = round1(p.walkPhase || 0);
  const wire: CompactPlayerWire = {
    x: round1(p.x),
    y: round1(p.y),
    f: p.floor,
    d: p.dir,
    p: POSE_TO_SHORT[p.pose] ?? 'i',
  };
  if (wp !== 0) wire.w = wp;
  if (includeMeta) {
    const m: CompactPlayerMeta = {
      id: p.id,
      n: p.name,
      o: p.outfit,
      c: p.costume,
    };
    if (p.outfitParts) m.op = p.outfitParts;
    if (p.seatId) m.st = p.seatId;
    if (p.heldItem && p.heldItem !== 'none') m.hi = p.heldItem;
    if (p.blanketCovered === false) m.bc = 0;
    if (p.inPool) m.ip = 1;
    if (p.inBath) m.ib = 1;
    if (p.wearingBathrobe) m.wb = 1;
    if (p.scooterLivery && p.scooterLivery !== 'cream') m.sl = p.scooterLivery;
    if (p.workoutUntil) m.wu = p.workoutUntil;
    if (p.workoutKind) m.wk = p.workoutKind;
    wire.m = m;
  }
  return wire;
}

function decodeCompactPlayer(ps: CompactPlayerWire, base: PlayerState | null): PlayerState | null {
  const m = ps.m;
  if (!m && !base) return null;
  return {
    id: m ? m.id : base!.id,
    name: m ? m.n : base!.name,
    outfit: m ? m.o : base!.outfit,
    costume: m ? m.c : base!.costume,
    outfitParts: m ? m.op : base!.outfitParts,
    floor: ps.f,
    x: ps.x,
    y: ps.y,
    dir: ps.d ?? base?.dir ?? 'S',
    pose: SHORT_TO_POSE[ps.p] ?? base?.pose ?? 'idle',
    seatId: m ? (m.st ?? null) : (base?.seatId ?? null),
    heldItem: m ? (m.hi ?? 'none') : (base?.heldItem ?? 'none'),
    walkPhase: ps.w ?? 0,
    festiveHat: base?.festiveHat ?? false,
    bubbleText: base?.bubbleText ?? '',
    bubbleUntil: base?.bubbleUntil ?? 0,
    emote: base?.emote ?? null,
    emoteUntil: base?.emoteUntil ?? 0,
    blanketCovered: m ? m.bc !== 0 : (base?.blanketCovered ?? true),
    inPool: m ? Boolean(m.ip) : Boolean(base?.inPool),
    inBath: m ? Boolean(m.ib) : Boolean(base?.inBath),
    wearingBathrobe: m ? Boolean(m.wb) : Boolean(base?.wearingBathrobe),
    scooterLivery: m ? (m.sl ?? 'cream') : (base?.scooterLivery ?? 'cream'),
    workoutUntil: m ? m.wu : base?.workoutUntil,
    workoutKind: m ? m.wk : base?.workoutKind,
  };
}

export type ActiveMiniGameType =
  | 'none'
  | 'hideSeek'
  | 'wordSync'
  | 'memory'
  | 'gomoku'
  | 'pictionary'
  | 'turtleSoup'
  | 'mastermind'
  | 'partyGame'
  | 'dream';

export interface LiteStateSnapshot {
  floor: FloorId;
  activeGame: ActiveMiniGameType;
  turn: string | null;
  hideSeekPhase?: 'idle' | 'hiding' | 'seeking' | 'result';
  hideSeekGameId?: string | null;
  hideSeekRemainMs?: number;
  hideSeekHidden?: boolean;
  wordSync?: {
    gameId: string;
    phase: 'lobby' | 'playing' | 'revealed' | 'matched';
    roundNo: number;
    myLocked: boolean;
    partnerLocked: boolean;
  } | null;
  updatedAt: number;
  senderRole: 'host' | 'guest';
  senderClientId: string;
}

export type NetPacket =
  | { type: 'HELLO'; player: PlayerState }
  | { type: 'PLAYER_STATE'; player: PlayerState }
  | { type: 'WORLD_SNAPSHOT'; world: WorldSyncState }
  | { type: 'REQUEST_SNAPSHOT' }
  | { type: 'LITE_SNAPSHOT'; snapshot: LiteStateSnapshot }
  | { type: 'REQUEST_LITE_SNAPSHOT' }
  | { type: 'CHAT'; message: ChatMessage }
  | { type: 'EMOTE'; emote: EmoteId }
  | { type: 'ENV_UPDATE'; timeOfDay: TimeOfDay; weather: WeatherType; autoTimeOfDay: boolean }
  | { type: 'LAMPS_UPDATE'; bedsideLamps: { left: boolean; right: boolean } }
  | { type: 'TABLE_ITEMS'; tableItems: TableItem[] }
  | { type: 'NOTES_UPDATE'; notes: StickyNote[] }
  | { type: 'CALENDAR_UPDATE'; calendarEvents: CalendarEvent[]; christmasMode: ChristmasMode }
  | { type: 'PAINTINGS_UPDATE'; paintings: Painting[] }
  | { type: 'POLAROID_ADD'; photo: PolaroidPhoto }
  | { type: 'POLAROID_DELETE'; photoId: string }
  | { type: 'XMAS_TREE_CHEER'; byName: string }
  | { type: 'XMAS_MUSIC_UPDATE'; playing: boolean; byName: string }
  | { type: 'TREE_CONFIG_UPDATE'; treeConfig: ChristmasTreeConfig; byName: string; editedSlot?: number }
  | { type: 'RADIO_UPDATE'; radio: RadioState }
  | { type: 'GOMOKU_UPDATE'; gomoku: GomokuState }
  | { type: 'PICTIONARY_UPDATE'; pictionary: PictionaryState }
  | { type: 'PICTIONARY_PIXEL'; index: number; color: string }
  | { type: 'MEMORY_UPDATE'; memory: MemoryGameState }
  /** 翻牌事件：牌索引 + 回合序号 + 局号，QoS 1 逐张同步，供对端即时展示翻牌过程 */
  | { type: 'MEMORY_FLIP'; index: number; seq: number; round: number; role: 'host' | 'guest' }
  | { type: 'TURTLE_SOUP_UPDATE'; turtleSoup: TurtleSoupState }
  | { type: 'MASTERMIND_UPDATE'; mastermind: MastermindState }
  | { type: 'PIGLET_UPDATE'; piglet: PigletState }
  | { type: 'GARDEN_UPDATE'; gardenPlots: GardenPlotState[]; harvestedBouquets: Record<SeedType, number> }
  | { type: 'PICNIC_ITEMS'; picnicItems: TableItem[] }
  | {
      type: 'BOTTLE_LETTERS_UPDATE';
      bottleLetters: BottleLetter[];
      fishCaught: Record<string, number>;
      fishRecords?: Record<string, { count: number; maxCm: number }>;
    }
  | {
      type: 'FISH_CATCH';
      byName: string;
      catchName: string;
      catchIcon: string;
      sizeCm?: number;
      rarity?: number;
      sessionCount?: number;
      sessionMaxCm?: number;
    }
  | { type: 'CAMPFIRE_ROAST'; byName: string; item: 'sweet_potato' | 'roasted_marshmallow' | 'peace_apple' | 'mulled_cocoa' | 'warm' }
  | { type: 'WISH_CARDS_UPDATE'; wishCards: ChristmasWishCard[]; christmasGiftClaimedBy: string[] }
  | { type: 'FIREWORK_BURST'; byName: string; floor: FloorId; tx: number; ty: number; style?: 'xmas' | 'new_year' | 'spring_festival' }
  | { type: 'NY_WISH_UPDATE'; wishes: NewYearWish[]; likedByName?: string; likedWishText?: string }
  | { type: 'NY_CHEERS'; byName: string; floor: FloorId }
  | { type: 'NY_ANGPAO'; id: string; byName: string; reward: AngpaoReward }
  | { type: 'NY_ANGPAO_OPENED'; byName: string; fromName: string; rewardTitle: string }
  | { type: 'NY_FEAST_TASTE'; byName: string; floor: FloorId; dishName: string; bubble: string; tx: number; ty: number; steam?: boolean }
  | { type: 'CAT_PET'; byName: string; at: number; catLine?: string }
  | { type: 'STAR_WISH'; byName: string; wishText: string; at: number }
  | { type: 'BILINGUAL_BOOKMARK_SHARE'; bookmarkId: string; byName: string }
  | { type: 'HIDE_SEEK'; msg: HideSeekMsg }
  | { type: 'WORD_SYNC'; msg: WordSyncMsg }
  | { type: 'PARTY_GAME'; msg: PartyGameMsg }
  | { type: 'SCOOTER_PROGRESS'; progress: ScooterProgressPacket }
  | { type: 'PILLOW_STATE'; state: PillowStatePacket }
  | { type: 'BADMINTON_STATE'; state: BadmintonStatePacket }
  | { type: 'TONGXIN_STATE'; state: TongxinStatePacket }
  | { type: 'LANTERN_WALK_STATE'; state: LanternWalkStatePacket }
  | { type: 'DREAM_EVENT'; event: DreamEventPacket }
  | { type: 'DREAM_STATE'; state: DreamStatePacket }
  | { type: 'PING'; sentAt: number }
  | { type: 'PONG'; sentAt: number }
  | { type: 'ACK'; seq: number; msgId?: string };

interface WireEnvelope {
  s: string; // sender clientId
  seq?: number; // reliable seq if ACK tracked
  msgId?: string; // unique message ID for critical event deduplication & ACK
  p?: NetPacket;
  ps?: CompactPlayerWire; // compact high-frequency PLAYER_STATE payload
}

interface HostPresencePayload {
  online: boolean;
  hostClientId: string;
  roomCode: string;
  updatedAt: number;
  hostPlayer?: PlayerState;
  snapshot?: WorldSyncState;
}

interface GuestJoinPayload {
  senderClientId: string;
  joinedAt: number;
}

interface UnackedEntry {
  seq: number;
  msgId?: string;
  packet: NetPacket;
  sentAt: number;
  retries: number;
  maxRetries: number;
}

/** 关键小游戏操作：附加唯一 msgId（qos: 1），接收端去重并回短 ACK，1.5s 未收 ACK 静默重发最多 2 次 */
const CRITICAL_MSG_ID_TYPES = new Set<NetPacket['type']>([
  'HIDE_SEEK',
  'WORD_SYNC',
  'PARTY_GAME',
  'DREAM_EVENT',
  'MEMORY_FLIP',
  'MEMORY_UPDATE',
  'POLAROID_ADD',
]);

const ACK_REQUIRED_TYPES = new Set<NetPacket['type']>([
  'HELLO',
  'WORLD_SNAPSHOT',
  'REQUEST_SNAPSHOT',
  'LITE_SNAPSHOT',
  'REQUEST_LITE_SNAPSHOT',
  'CHAT',
  'ENV_UPDATE',
  'LAMPS_UPDATE',
  'TABLE_ITEMS',
  'NOTES_UPDATE',
  'CALENDAR_UPDATE',
  'PAINTINGS_UPDATE',
  'POLAROID_ADD',
  'POLAROID_DELETE',
  'RADIO_UPDATE',
  'GOMOKU_UPDATE',
  'PICTIONARY_UPDATE',
  'TURTLE_SOUP_UPDATE',
  'MASTERMIND_UPDATE',
  'PIGLET_UPDATE',
  'GARDEN_UPDATE',
  'PICNIC_ITEMS',
  'BOTTLE_LETTERS_UPDATE',
  'FISH_CATCH',
  'CAMPFIRE_ROAST',
  'MEMORY_FLIP',
  'MEMORY_UPDATE',
  'WISH_CARDS_UPDATE',
  'FIREWORK_BURST',
  'XMAS_TREE_CHEER',
  'XMAS_MUSIC_UPDATE',
  'TREE_CONFIG_UPDATE',
  'STAR_WISH',
  'HIDE_SEEK',
  'WORD_SYNC',
  'PARTY_GAME',
  'DREAM_EVENT',
]);

const REPLACEABLE_SNAPSHOT_TYPES = new Set<NetPacket['type']>([
  'WORLD_SNAPSHOT',
  'GOMOKU_UPDATE',
  'PICTIONARY_UPDATE',
  'TURTLE_SOUP_UPDATE',
  'MASTERMIND_UPDATE',
  'PIGLET_UPDATE',
  'GARDEN_UPDATE',
  'PICNIC_ITEMS',
  'BOTTLE_LETTERS_UPDATE',
  'WISH_CARDS_UPDATE',
  'TREE_CONFIG_UPDATE',
  'NOTES_UPDATE',
  'CALENDAR_UPDATE',
  'PAINTINGS_UPDATE',
  'ENV_UPDATE',
  'LAMPS_UPDATE',
  'TABLE_ITEMS',
  'RADIO_UPDATE',
]);

export interface NetworkCallbacks {
  onStatusChange: (status: ConnectionStatus) => void;
  onPacket: (packet: NetPacket) => void;
  /** silent=true 表示宽限期内静默恢复（无需再播报「伙伴已加入」） */
  onPeerConnected: (role: 'host' | 'guest', isReconnect: boolean, silent?: boolean) => void;
  onPeerDisconnected: () => void;
  onAutoReconnectToast?: (msg: string) => void;
  /** 前台恢复 / 网络恢复后，通知上层向对端补发或拉取当前小游戏状态 */
  onResyncNeeded?: () => void;
  /** 收到对端低频关键状态快照（retain 恢复或重连广播） */
  onLiteSnapshot?: (snapshot: LiteStateSnapshot) => void;
}

export function generateRoomCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return code;
}

export function normalizeRoomCode(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^villa150\/room\//i, '')
    .replace(/^villa-150-/i, '')
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 48);
}

export function getEffectiveRoomCode(search = window.location.search): string {
  const fromUrl = new URLSearchParams(search).get('room');
  const normalized = fromUrl ? normalizeRoomCode(fromUrl) : '';
  return normalized || DEFAULT_ROOM_CODE;
}

export function buildRoomTopicPrefix(rawCode: string): string {
  const code = normalizeRoomCode(rawCode);
  return `${ROOM_PREFIX}${code}`;
}

export class VillaNetwork {
  private client: MqttClientLike | null = null;
  private peerConn: RTCPeerConnection | null = null;
  /** Reliable ordered DataChannel for critical events */
  private dataChannel: RTCDataChannel | null = null;
  /** Unordered unreliable DataChannel (maxRetransmits: 0) for real-time position sync */
  private fastChannel: RTCDataChannel | null = null;
  private p2pSessionId = '';
  private p2pRemotePeerId = '';
  private p2pFallbackLocked = false;
  private pendingIceCandidates: RTCIceCandidateInit[] = [];
  private transportMode: 'none' | 'p2p' | 'mqtt' = 'none';
  private p2pHandshakeTimer: number | null = null;
  private p2pReconnectTimer: number | null = null;
  private clientId = '';
  private remoteClientId = '';
  private brokerIndex = 0;
  private brokerFailoverCount = 0;
  private lastFailure = '';
  private mqttAttemptCount = 0;
  private consecutiveReconnectFailures = 0;
  private recentDisconnectTimestamps: number[] = [];
  private highLatencyStreak = 0;
  private lastBrokerSwitchAt = 0;
  private emaRtt: number | null = null;
  private pingTimer: number | null = null;
  private ackTimer: number | null = null;
  private brokerSwitchTimer: number | null = null;
  private guestJoinRetryTimer: number | null = null;
  private autoPairTimer: number | null = null;
  private graceTimer: number | null = null;
  private foregroundProbeTimer: number | null = null;
  private reconnectBackoffTimer: number | null = null;
  private reconnectAttempt = 0;
  private lastActivityAt = 0;
  private lastLiteSnapshotAt = 0;
  private mqttState: MqttSignalState = 'idle';
  private lastPeerMessageAt: number | null = null;
  private lastDiagEvent = '';
  private lastDiagEventAt: number | null = null;
  private lastForegroundReconnectAt: number | null = null;
  private callbacks: NetworkCallbacks;

  // Compact PLAYER_STATE wire codec state
  private lastSentMetaSig = '';
  private compactPosTicksSinceMeta = 0;
  private lastRemotePlayerState: PlayerState | null = null;

  // Cached host state for retained presence so guests get instant state on subscribe!
  private hostStateProvider: (() => { player: PlayerState; world: WorldSyncState }) | null = null;
  private liteSnapshotProvider: (() => Omit<LiteStateSnapshot, 'updatedAt' | 'senderRole' | 'senderClientId'>) | null = null;

  // Reliable delivery sequence + msgId deduplication + ACK retransmission buffer
  private nextSeq = 1;
  private unackedMap = new Map<number, UnackedEntry>();
  private receivedSeqs: number[] = [];
  private receivedSeqSet = new Set<number>();
  private receivedMsgIds: string[] = [];
  private receivedMsgIdSet = new Set<string>();

  private activeSession: { role: 'host' | 'guest'; roomCode: string; hasEverConnected: boolean; autoPair?: boolean } | null = null;
  private autoPairDecided = false;
  private peerOnline = false;
  private snapshotReceivedForConn = false;

  public status: ConnectionStatus = {
    phase: 'solo',
    role: 'solo',
    roomCode: '',
    remoteName: '',
    remoteFloor: 1,
    stageText: '',
    retryCount: 0,
    channelType: 'unknown',
    brokerLabel: '',
    errorMessage: '',
    pingMs: null,
  };

  constructor(callbacks: NetworkCallbacks) {
    this.callbacks = callbacks;
    try {
      const saved = Number(localStorage.getItem(BROKER_STORAGE_KEY));
      if (Number.isInteger(saved) && saved >= 0 && saved < MQTT_BROKERS.length) {
        this.brokerIndex = saved;
      }
    } catch {
      // ignore storage errors
    }
    this.bindLifecycleRecovery();
    this.startAckRetransmitLoop();
  }

  public getBrokerIndex(): number {
    return this.brokerIndex;
  }

  private recordDiagEvent(message: string): void {
    this.lastDiagEvent = message;
    this.lastDiagEventAt = Date.now();
  }

  public getDiagnostics(): NetworkDiagnostics {
    const broker = MQTT_BROKERS[this.brokerIndex] ?? MQTT_BROKERS[0];
    const p2pOpen = this.transportMode === 'p2p' && this.dataChannel?.readyState === 'open';
    const mqttConnected = Boolean(this.client?.connected);
    const channel: NetworkDiagnostics['channel'] = p2pOpen
      ? 'P2P'
      : this.activeSession && mqttConnected
        ? 'MQTT'
        : '断开';
    const relayMode: NetworkDiagnostics['relayMode'] =
      this.client || this.transportMode === 'mqtt' ? 'mqtt' : 'none';
    return {
      channel,
      relayMode,
      mqttState: this.mqttState,
      mqttBrokerUrl: broker.url,
      mqttBrokerLabel: broker.label,
      iceConnectionState: this.peerConn?.iceConnectionState ?? 'none',
      dataChannelState: this.dataChannel?.readyState ?? 'none',
      fastChannelState: this.fastChannel?.readyState ?? 'none',
      pingMs: this.status.pingMs,
      lastPeerMessageAt: this.lastPeerMessageAt,
      lastEvent: this.lastDiagEvent,
      lastEventAt: this.lastDiagEventAt,
      lastForegroundReconnectAt: this.lastForegroundReconnectAt,
      reconnecting: Boolean(this.status.reconnecting),
      lastFailure: this.lastFailure,
      attemptCount: this.mqttAttemptCount,
      online: typeof navigator === 'undefined' ? true : navigator.onLine,
      hasSession: Boolean(this.activeSession),
    };
  }

  /** 诊断面板：立即用当前节点重连 */
  public reconnectNow(): void {
    if (!this.activeSession) return;
    const { role, roomCode, autoPair } = this.activeSession;
    this.lastBrokerSwitchAt = Date.now();
    this.connectMqttRoom(role, roomCode, this.brokerIndex, Boolean(autoPair));
  }

  /** 诊断面板：手动切换到下一个节点 */
  public switchToNextBroker(): void {
    this.switchBroker(getNextAutoBrokerIndex(this.brokerIndex));
  }

  public switchBroker(index: number): void {
    const safeIdx = ((index % MQTT_BROKERS.length) + MQTT_BROKERS.length) % MQTT_BROKERS.length;
    this.brokerIndex = safeIdx;
    this.brokerFailoverCount = 0;
    try {
      localStorage.setItem(BROKER_STORAGE_KEY, String(safeIdx));
    } catch {
      // ignore storage errors
    }
    if (this.activeSession) {
      const { role, roomCode, autoPair } = this.activeSession;
      this.connectMqttRoom(role, roomCode, safeIdx, Boolean(autoPair));
    } else {
      const broker = MQTT_BROKERS[safeIdx];
      this.emitStatus({
        channelType: broker.id,
        brokerLabel: broker.label,
      });
    }
  }

  public setHostStateProvider(provider: () => { player: PlayerState; world: WorldSyncState }): void {
    this.hostStateProvider = provider;
  }

  public setLiteSnapshotProvider(
    provider: () => Omit<LiteStateSnapshot, 'updatedAt' | 'senderRole' | 'senderClientId'>
  ): void {
    this.liteSnapshotProvider = provider;
  }

  private buildLiteSnapshot(): LiteStateSnapshot | null {
    if (!this.liteSnapshotProvider || !this.activeSession) return null;
    const base = this.liteSnapshotProvider();
    return {
      ...base,
      updatedAt: Date.now(),
      senderRole: this.activeSession.role,
      senderClientId: this.clientId,
    };
  }

  /**
   * 发布 1v1 专属低频状态快照（P2P 直连包 / MQTT retained topic + 实时包），用于切后台/重连后快速恢复。
   */
  public publishLiteSnapshot(force = false): void {
    if (!this.activeSession || !this.isTransportConnected()) return;
    const now = Date.now();
    if (!force && now - this.lastLiteSnapshotAt < LITE_SNAPSHOT_MIN_INTERVAL_MS) return;
    const snap = this.buildLiteSnapshot();
    if (!snap) return;
    this.lastLiteSnapshotAt = now;

    if (this.transportMode === 'p2p') {
      if (this.peerOnline) {
        this.publishWire({ s: this.clientId, p: { type: 'LITE_SNAPSHOT', snapshot: snap } }, 1);
      }
      return;
    }

    const prefix = buildRoomTopicPrefix(this.activeSession.roomCode);
    try {
      this.client?.publish(`${prefix}/snapshot/${this.activeSession.role}`, JSON.stringify(snap), {
        qos: 1,
        retain: true,
      });
    } catch {
      // ignore publish error
    }
    if (force && this.peerOnline) {
      this.publishWire({ s: this.clientId, p: { type: 'LITE_SNAPSHOT', snapshot: snap } }, 1);
    }
  }

  private bindLifecycleRecovery(): void {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        this.attemptForegroundRecovery(true, false);
      }
    });
    window.addEventListener('online', () => {
      this.attemptForegroundRecovery(true, true);
    });
  }

  private clearForegroundProbe(): void {
    if (this.foregroundProbeTimer !== null) {
      clearTimeout(this.foregroundProbeTimer);
      this.foregroundProbeTimer = null;
    }
  }

  private clearReconnectBackoff(): void {
    if (this.reconnectBackoffTimer !== null) {
      clearTimeout(this.reconnectBackoffTimer);
      this.reconnectBackoffTimer = null;
    }
  }

  /** 指数退避触发重连（防切前后台或弱网频繁刷屏） */
  private scheduleExponentialReconnect(reason: string, immediateFirst = false): void {
    if (!this.activeSession) return;
    if (this.reconnectBackoffTimer !== null) return;

    const attempt = this.reconnectAttempt;
    const delayMs =
      immediateFirst && attempt === 0
        ? 0
        : RECONNECT_BACKOFF_MS[Math.min(attempt, RECONNECT_BACKOFF_MS.length - 1)];
    this.reconnectAttempt = Math.min(attempt + 1, RECONNECT_BACKOFF_MS.length);

    this.recordDiagEvent(`${reason}，${delayMs === 0 ? '立即' : `${delayMs}ms 后`}重连 (#${this.reconnectAttempt})`);
    if (this.peerOnline || this.activeSession.hasEverConnected) {
      this.beginGrace('🟠 重连中… 正在自动恢复连接');
    }

    const runReconnect = () => {
      this.reconnectBackoffTimer = null;
      if (!this.activeSession) return;
      const { role, roomCode, autoPair } = this.activeSession;
      this.lastForegroundReconnectAt = Date.now();
      this.p2pFallbackLocked = false;
      this.teardownPeerOnly();
      if (this.client?.connected) {
        this.transportMode = 'mqtt';
        if (role === 'host') this.publishHostPresence(roomCode);
        else this.publishGuestJoin(roomCode);
        this.publishLiteSnapshot(true);
        if (this.peerOnline) {
          this.send({ type: 'REQUEST_LITE_SNAPSHOT' }, { reliable: true, qos: 1 });
          this.callbacks.onResyncNeeded?.();
        }
        this.announceWebRtcReady(true);
        this.emitStatus({});
        return;
      }
      this.connectMqttRoom(role, roomCode, this.brokerIndex, Boolean(autoPair));
    };

    if (delayMs === 0) {
      runReconnect();
    } else {
      this.reconnectBackoffTimer = window.setTimeout(runReconnect, delayMs);
    }
  }

  /**
   * 前台 / 网络恢复秒速自愈：
   * 1. 若通道看似存活，立刻发送一次轻量心跳探测（PING）；若 2.5s 内未收到响应则立即触发指数退避重连；
   * 2. 若通道已断开或网络刚切换（online），立即触发重连（带指数退避防刷屏）。
   */
  private attemptForegroundRecovery(silent = true, fromOnlineEvent = false): void {
    if (!this.activeSession) return;
    const { role, roomCode } = this.activeSession;
    this.clearForegroundProbe();
    this.lastActivityAt = Date.now();
    if (this.status.reconnecting) {
      this.clearGrace();
      this.beginGrace(this.status.stageText);
    }

    const p2pOpen = this.transportMode === 'p2p' && this.dataChannel?.readyState === 'open';
    const mqttOpen = Boolean(this.client?.connected);

    // 情况 1：底层通道已断开 -> 立即触发指数退避重连
    if ((this.transportMode === 'p2p' && !p2pOpen) || (this.transportMode !== 'p2p' && !mqttOpen)) {
      if (!silent) {
        this.callbacks.onAutoReconnectToast?.(`🔄 正在自动重连房间 ${roomCode}...`);
      }
      this.scheduleExponentialReconnect(
        fromOnlineEvent ? '网络恢复检测到通道断开' : '切回前台检测到通道断开',
        true
      );
      return;
    }

    // 情况 2：online 事件触发（WiFi/5G 切换）且之前在 P2P -> ICE 路径可能已失效，先轻量探测，超时立即自愈
    const probeSentAt = Date.now();
    this.publishWire({ s: this.clientId, p: { type: 'PING', sentAt: probeSentAt } }, 0);
    if (mqttOpen) {
      if (role === 'host') this.publishHostPresence(roomCode);
      else this.publishGuestJoin(roomCode);
    }
    this.publishLiteSnapshot(true);
    if (this.peerOnline) {
      this.send({ type: 'REQUEST_LITE_SNAPSHOT' }, { reliable: true, qos: 1 });
      this.callbacks.onResyncNeeded?.();
      if (this.transportMode === 'mqtt' && isWebRTCSupported() && this.dataChannel?.readyState !== 'open') {
        this.p2pFallbackLocked = false;
        this.announceWebRtcReady(true);
      }
    }

    // 启动轻量心跳探测计时器：若 2.5s 内无任何对端消息/PONG，判定为僵尸连接并立即自愈重连
    if (this.peerOnline || fromOnlineEvent) {
      this.foregroundProbeTimer = window.setTimeout(() => {
        this.foregroundProbeTimer = null;
        if (!this.activeSession) return;
        const gotResponse = this.lastPeerMessageAt !== null && this.lastPeerMessageAt >= probeSentAt;
        if (!gotResponse && (this.peerOnline || !this.isTransportConnected())) {
          this.scheduleExponentialReconnect(
            fromOnlineEvent ? '网络恢复探测无响应' : '前台心跳探测超时',
            true
          );
        }
      }, FOREGROUND_PROBE_TIMEOUT_MS);
    }
  }

  private emitStatus(patch: Partial<ConnectionStatus>): void {
    this.status = { ...this.status, ...patch };
    this.callbacks.onStatusChange(this.status);
  }

  private isSignalingConnected(): boolean {
    return Boolean(this.client?.connected);
  }

  private isTransportConnected(): boolean {
    if (this.transportMode === 'p2p') {
      return this.dataChannel?.readyState === 'open';
    }
    if (this.transportMode === 'mqtt') {
      return Boolean(this.client?.connected);
    }
    return false;
  }

  public isConnected(): boolean {
    return this.status.phase === 'connected' && this.isTransportConnected() && this.peerOnline;
  }

  /**
   * 「逻辑联机」：伙伴仍处于会话内（含网络抖动宽限期），即使底层短暂重连也为 true。
   * 小游戏中途不应因 isConnected() 短暂为 false 而切换单人 / AI 模式。
   */
  public isSessionLive(): boolean {
    return Boolean(this.activeSession) && this.peerOnline;
  }

  /** 是否处于「网络重连中」宽限期（保留联机态，等待恢复） */
  public isReconnecting(): boolean {
    return (
      Boolean(this.activeSession) &&
      (Boolean(this.status.reconnecting) || (this.peerOnline && !this.isTransportConnected()))
    );
  }

  /** 进入重连宽限期：保持联机态，仅 UI 显示「网络重连中」 */
  private beginGrace(stageText: string): boolean {
    if (!this.activeSession || !this.peerOnline) return false;
    const started = this.graceTimer === null;
    if (started) {
      this.graceTimer = window.setTimeout(() => {
        this.graceTimer = null;
        this.expireGrace();
      }, RECONNECT_GRACE_MS);
    }
    if (!this.status.reconnecting) {
      this.emitStatus({ reconnecting: true, stageText: stageText || '🟠 网络重连中…' });
    }
    return started;
  }

  private clearGrace(): void {
    if (this.graceTimer !== null) {
      clearTimeout(this.graceTimer);
      this.graceTimer = null;
    }
  }

  /** 收到对端活动证据（包 / presence / join）后结束宽限期并静默补发状态 */
  private recoverFromGrace(): void {
    if (!this.activeSession) return;
    if (this.graceTimer === null && !this.status.reconnecting) return;
    this.clearGrace();
    this.clearForegroundProbe();
    this.clearReconnectBackoff();
    this.reconnectAttempt = 0;
    this.lastActivityAt = Date.now();
    this.lastSentMetaSig = '';
    if (!this.peerOnline) return;
    if (this.transportMode === 'p2p') {
      this.emitStatus({
        phase: 'connected',
        reconnecting: false,
        channelType: 'p2p',
        brokerLabel: 'P2P 直连',
        errorMessage: '',
        stageText: 'P2P 直连通道已恢复',
      });
    } else {
      const broker = MQTT_BROKERS[this.brokerIndex];
      this.emitStatus({
        phase: 'connected',
        reconnecting: false,
        channelType: broker.id,
        brokerLabel: broker.label,
        errorMessage: '',
        stageText: `${broker.label} 实时通道已恢复`,
      });
    }
    this.startHeartbeat();
    this.flushUnackedEntries();
    this.callbacks.onPeerConnected(this.activeSession.role, true, true);
  }

  private expireGrace(): void {
    if (!this.activeSession) return;
    const nextStage = `🟠 重连中… 正在持续等待伙伴响应（${this.activeSession.roomCode}）`;
    this.emitStatus({
      reconnecting: true,
      pingMs: null,
      stageText: nextStage,
    });
    if (this.transportMode === 'p2p') {
      if (this.dataChannel?.readyState !== 'open') {
        this.fallbackToMqtt('P2P 直连超时', '🛰️ P2P 通道长时间未恢复，自动无缝切换 MQTT 兜底通道...');
      } else {
        this.publishLiteSnapshot(true);
        this.send({ type: 'REQUEST_LITE_SNAPSHOT' }, { reliable: true, qos: 1 });
      }
      return;
    }
    const now = Date.now();
    if (now - this.lastBrokerSwitchAt > BROKER_SWITCH_COOLDOWN_MS && this.client && !this.client.connected) {
      this.tryFailoverBroker('节点连接持续不稳定');
    } else if (this.client?.connected) {
      if (this.activeSession.role === 'host') this.publishHostPresence(this.activeSession.roomCode);
      else this.publishGuestJoin(this.activeSession.roomCode);
      this.publishLiteSnapshot(true);
      this.send({ type: 'REQUEST_LITE_SNAPSHOT' }, { reliable: true, qos: 1 });
    }
  }

  private recordDisconnectAndMaybeFailover(reason: string): void {
    const now = Date.now();
    this.recentDisconnectTimestamps.push(now);
    this.recentDisconnectTimestamps = this.recentDisconnectTimestamps.filter(
      (ts) => now - ts <= RAPID_DISCONNECT_WINDOW_MS
    );
    if (this.recentDisconnectTimestamps.length >= RAPID_DISCONNECT_FAILOVER_LIMIT) {
      this.recentDisconnectTimestamps = [];
      this.tryFailoverBroker(`短时间内连续断开 (${reason})`);
    }
  }

  private tryFailoverBroker(reason: string): boolean {
    if (!this.activeSession || this.transportMode !== 'mqtt') return false;
    const now = Date.now();
    if (now - this.lastBrokerSwitchAt < BROKER_SWITCH_COOLDOWN_MS) return false;
    const nextIdx = getNextAutoBrokerIndex(this.brokerIndex);
    if (nextIdx === this.brokerIndex) return false;
    this.lastBrokerSwitchAt = now;
    const prevBroker = MQTT_BROKERS[this.brokerIndex];
    const nextBroker = MQTT_BROKERS[nextIdx];
    this.consecutiveReconnectFailures = 0;
    this.recentDisconnectTimestamps = [];
    this.highLatencyStreak = 0;
    this.brokerFailoverCount += 1;
    this.recordDiagEvent(`Broker 切换: ${prevBroker.label} -> ${nextBroker.label} (${reason})`);
    this.callbacks.onAutoReconnectToast?.(
      `🛰️ ${prevBroker.label} ${reason}，自动切换备用节点 ${nextBroker.label}...`
    );
    const { role, roomCode, autoPair } = this.activeSession;
    this.connectMqttRoom(role, roomCode, nextIdx, Boolean(autoPair));
    return true;
  }

  public getRole(): 'solo' | 'host' | 'guest' {
    return this.status.role;
  }

  public getPendingAckCount(): number {
    return this.unackedMap.size;
  }

  private clearTimers(): void {
    this.clearGrace();
    this.clearForegroundProbe();
    this.clearReconnectBackoff();
    if (this.brokerSwitchTimer !== null) {
      clearTimeout(this.brokerSwitchTimer);
      this.brokerSwitchTimer = null;
    }
    if (this.guestJoinRetryTimer !== null) {
      clearTimeout(this.guestJoinRetryTimer);
      this.guestJoinRetryTimer = null;
    }
    if (this.autoPairTimer !== null) {
      clearTimeout(this.autoPairTimer);
      this.autoPairTimer = null;
    }
    if (this.p2pHandshakeTimer !== null) {
      clearTimeout(this.p2pHandshakeTimer);
      this.p2pHandshakeTimer = null;
    }
    if (this.p2pReconnectTimer !== null) {
      clearTimeout(this.p2pReconnectTimer);
      this.p2pReconnectTimer = null;
    }
  }

  public retryLastSession(): void {
    if (!this.activeSession) return;
    this.lastBrokerSwitchAt = Date.now();
    if (this.transportMode === 'p2p') {
      this.fallbackToMqtt('手动切换 MQTT', '🛰️ 已切换至 MQTT 兜底节点...');
      return;
    }
    const nextBroker = getNextAutoBrokerIndex(this.brokerIndex);
    this.switchBroker(nextBroker);
  }

  /**
   * 统一会话启动入口（P2P 优先 + 多节点 MQTT 兜底）：
   * 1. 直接连接公共 MQTT 节点完成房间配对与 WebRTC 信令交换（无 CF Workers 握手等待）；
   * 2. 发现对端后自动通过并发 STUN 打洞建立双通道 WebRTC P2P（可靠有序 + 无序不可重传）；
   * 3. 若 NAT 受限则无缝由 MQTT 兜底，支持多 Broker 自动故障切换。
   */
  private startSession(role: 'host' | 'guest', code: string, brokerIdx: number, autoPair: boolean): void {
    this.brokerFailoverCount = 0;
    this.consecutiveReconnectFailures = 0;
    this.recentDisconnectTimestamps = [];
    this.highLatencyStreak = 0;
    this.reconnectAttempt = 0;
    this.p2pFallbackLocked = false;
    this.brokerIndex = ((brokerIdx % MQTT_BROKERS.length) + MQTT_BROKERS.length) % MQTT_BROKERS.length;
    this.connectMqttRoom(role, code, this.brokerIndex, autoPair);
  }

  public autoPairRoom(customCode?: string, brokerIdx = 0): string {
    const code = normalizeRoomCode(customCode || '') || getEffectiveRoomCode();
    this.startSession('host', code, brokerIdx, true);
    return code;
  }

  public createRoom(customCode?: string, brokerIdx = 0): string {
    const code = normalizeRoomCode(customCode || '') || getEffectiveRoomCode() || generateRoomCode();
    this.startSession('host', code, brokerIdx, false);
    return code;
  }

  public joinRoom(rawCode: string, brokerIdx = 0): void {
    const code = normalizeRoomCode(rawCode);
    if (!code) {
      this.emitStatus({
        phase: 'error',
        stageText: '房间码格式无效',
        errorMessage: '请输入有效的房间码或直接使用默认专属小屋',
      });
      return;
    }
    this.startSession('guest', code, brokerIdx, false);
  }

  private fallbackToMqtt(reason: string, toastMsg?: string, lockFallback = true): void {
    if (!this.activeSession) return;
    if (lockFallback) this.p2pFallbackLocked = true;
    this.recordDiagEvent(reason);
    this.teardownPeerOnly();
    const wasP2P = this.transportMode === 'p2p';

    this.transportMode = 'mqtt';
    const broker = MQTT_BROKERS[this.brokerIndex];
    if (this.client?.connected) {
      this.emaRtt = null;
      const fallbackPhase = this.peerOnline
        ? 'connected'
        : this.activeSession.role === 'host' && this.autoPairDecided
          ? 'waiting'
          : this.status.phase;
      this.emitStatus({
        phase: fallbackPhase,
        reconnecting: false,
        channelType: broker.id,
        brokerLabel: broker.label,
        stageText: this.peerOnline
          ? `${broker.label} 实时兜底通道已接管（${reason}）`
          : `${broker.label} 信令已就绪（${reason}）`,
        errorMessage: '',
      });
      if (this.peerOnline) {
        this.publishWire({ s: this.clientId, p: { type: 'PING', sentAt: Date.now() } }, 0);
        this.publishLiteSnapshot(true);
        this.flushUnackedEntries();
      }
      if (toastMsg && wasP2P) {
        this.callbacks.onAutoReconnectToast?.(toastMsg);
      }
      return;
    }
    const { role, roomCode, autoPair } = this.activeSession;
    if (toastMsg) {
      this.callbacks.onAutoReconnectToast?.(toastMsg);
    }
    this.connectMqttRoom(role, roomCode, this.brokerIndex, Boolean(autoPair));
  }

  private publishSignal(msg: WebRtcSignalMessage): boolean {
    if (!this.activeSession || !this.client?.connected) return false;
    const prefix = buildRoomTopicPrefix(this.activeSession.roomCode);
    try {
      this.client.publish(`${prefix}/signal`, JSON.stringify(msg), { qos: 0, retain: false });
      return true;
    } catch {
      return false;
    }
  }

  /** 通过 MQTT 信令通道广播本端随机 clientId，触发双方按字典序自动协商 Offer/Answer */
  private announceWebRtcReady(forceRetry = false): void {
    if (!this.activeSession || !this.isSignalingConnected() || !isWebRTCSupported()) return;
    if (this.dataChannel?.readyState === 'open' && !forceRetry) return;
    if (this.p2pFallbackLocked && !forceRetry) return;
    if (forceRetry) this.p2pFallbackLocked = false;
    this.publishSignal({
      type: 'webrtc_hello',
      from: this.clientId,
      sessionId: this.p2pSessionId || `sig_${Date.now().toString(36)}`,
      sentAt: Date.now(),
    });
  }

  private armP2PHandshakeTimeout(): void {
    if (this.p2pHandshakeTimer !== null) {
      clearTimeout(this.p2pHandshakeTimer);
      this.p2pHandshakeTimer = null;
    }
    this.p2pHandshakeTimer = window.setTimeout(() => {
      this.p2pHandshakeTimer = null;
      if (!this.activeSession) return;
      if (this.dataChannel?.readyState === 'open') return;
      this.fallbackToMqtt('P2P 握手超时 (8s)', undefined, true);
    }, P2P_HANDSHAKE_TIMEOUT_MS);
  }

  private createPeerConnection(remoteId: string, sessionId: string): RTCPeerConnection | null {
    if (!isWebRTCSupported()) return null;
    this.teardownPeerOnly();
    this.p2pSessionId = sessionId;
    this.p2pRemotePeerId = remoteId;
    this.pendingIceCandidates = [];

    let pc: RTCPeerConnection;
    try {
      pc = new RTCPeerConnection({
        iceServers: PEER_ICE_SERVERS,
        iceCandidatePoolSize: 4,
      });
    } catch {
      this.fallbackToMqtt('WebRTC 初始化失败', undefined, true);
      return null;
    }
    this.peerConn = pc;

    pc.onicecandidate = (ev) => {
      if (this.peerConn !== pc || !ev.candidate || !this.activeSession) return;
      this.publishSignal({
        type: 'webrtc_ice',
        from: this.clientId,
        to: remoteId,
        sessionId,
        candidate: ev.candidate.toJSON(),
        sentAt: Date.now(),
      });
    };

    pc.onconnectionstatechange = () => {
      if (this.peerConn !== pc || !this.activeSession) return;
      const state = pc.connectionState;
      if (state === 'failed' || state === 'closed') {
        if (this.transportMode === 'p2p') {
          this.handleDataChannelDrop('P2P 连接断开');
        } else if (!this.p2pFallbackLocked) {
          this.fallbackToMqtt('NAT 穿透受限', undefined, true);
        }
      }
    };

    pc.oniceconnectionstatechange = () => {
      if (this.peerConn !== pc || !this.activeSession) return;
      if (pc.iceConnectionState === 'failed' && this.dataChannel?.readyState !== 'open') {
        this.fallbackToMqtt('ICE failed (回退 MQTT 兜底)', undefined, true);
      } else {
        this.emitStatus({});
      }
    };

    pc.ondatachannel = (ev) => {
      if (this.peerConn !== pc || !this.activeSession) return;
      if (ev.channel.label === P2P_FAST_CHANNEL_LABEL) {
        this.bindFastDataChannel(ev.channel);
      } else {
        this.bindDataChannel(ev.channel);
      }
    };

    return pc;
  }

  /** 按本地随机 clientId 字典序自动确定主从：较大者主动发起 Offer */
  private maybeStartWebRtcHandshake(remoteId: string, force = false): void {
    if (!this.activeSession || !this.isSignalingConnected() || !isWebRTCSupported()) return;
    if (!remoteId || remoteId === this.clientId) return;
    if (this.p2pFallbackLocked && !force) return;
    if (this.dataChannel?.readyState === 'open' && this.p2pRemotePeerId === remoteId && !force) return;

    if (
      !force &&
      this.peerConn &&
      this.p2pRemotePeerId === remoteId &&
      (this.peerConn.connectionState === 'connecting' || this.peerConn.connectionState === 'new')
    ) {
      return;
    }

    if (force) this.p2pFallbackLocked = false;
    this.p2pRemotePeerId = remoteId;

    const amOfferer = this.clientId > remoteId;
    if (!amOfferer) {
      if (this.p2pHandshakeTimer === null) {
        this.armP2PHandshakeTimeout();
      }
      return;
    }

    const sessionId = `${this.clientId}_${Date.now().toString(36)}`;
    const pc = this.createPeerConnection(remoteId, sessionId);
    if (!pc) return;
    this.armP2PHandshakeTimeout();

    try {
      // 1) 可靠有序通道：关键事件（聊天、小游戏指令、准备、结算、快照）
      const reliableDc = pc.createDataChannel(P2P_DATA_CHANNEL_LABEL, { ordered: true });
      this.bindDataChannel(reliableDc);
      // 2) 无序不可重传通道：实时位置同步与高频状态包，彻底消除队头阻塞
      const fastDc = pc.createDataChannel(P2P_FAST_CHANNEL_LABEL, {
        ordered: false,
        maxRetransmits: 0,
      });
      this.bindFastDataChannel(fastDc);
    } catch {
      this.fallbackToMqtt('创建 DataChannel 失败', undefined, true);
      return;
    }

    void pc
      .createOffer()
      .then((offer) => {
        if (this.peerConn !== pc) return null;
        return pc.setLocalDescription(offer).then(() => offer);
      })
      .then((offer) => {
        if (!offer || this.peerConn !== pc) return;
        this.publishSignal({
          type: 'webrtc_offer',
          from: this.clientId,
          to: remoteId,
          sessionId,
          sdp: pc.localDescription?.toJSON() ?? { type: offer.type, sdp: offer.sdp },
          sentAt: Date.now(),
        });
      })
      .catch(() => {
        if (this.peerConn === pc) {
          this.fallbackToMqtt('WebRTC Offer 失败', undefined, true);
        }
      });
  }

  private handleWebRtcSignalMessage(text: string): void {
    if (!text.trim() || !this.activeSession || !isWebRTCSupported()) return;
    let msg: WebRtcSignalMessage;
    try {
      msg = JSON.parse(text) as WebRtcSignalMessage;
    } catch {
      return;
    }
    if (!msg || typeof msg !== 'object' || !msg.from || msg.from === this.clientId) return;
    if (msg.to && msg.to !== this.clientId) return;

    this.lastActivityAt = Date.now();
    this.lastPeerMessageAt = Date.now();
    this.remoteClientId = msg.from;

    if (msg.type === 'webrtc_hello') {
      if (this.dataChannel?.readyState === 'open' && this.p2pRemotePeerId === msg.from) {
        return;
      }
      this.p2pFallbackLocked = false;
      this.maybeStartWebRtcHandshake(msg.from, false);
      if (this.clientId < msg.from) {
        this.publishSignal({
          type: 'webrtc_hello',
          from: this.clientId,
          to: msg.from,
          sessionId: msg.sessionId,
          sentAt: Date.now(),
        });
      }
      return;
    }

    if (msg.type === 'webrtc_offer' && msg.sdp) {
      if (
        this.clientId > msg.from &&
        this.peerConn &&
        this.peerConn.signalingState === 'have-local-offer' &&
        this.p2pRemotePeerId === msg.from
      ) {
        return;
      }
      this.p2pFallbackLocked = false;
      const pc = this.createPeerConnection(msg.from, msg.sessionId);
      if (!pc) return;
      this.armP2PHandshakeTimeout();

      void pc
        .setRemoteDescription(new RTCSessionDescription(msg.sdp))
        .then(() => this.flushPendingIceCandidates(pc))
        .then(() => pc.createAnswer())
        .then((answer) => {
          if (this.peerConn !== pc) return null;
          return pc.setLocalDescription(answer).then(() => answer);
        })
        .then((answer) => {
          if (!answer || this.peerConn !== pc) return;
          this.publishSignal({
            type: 'webrtc_answer',
            from: this.clientId,
            to: msg.from,
            sessionId: msg.sessionId,
            sdp: pc.localDescription?.toJSON() ?? { type: answer.type, sdp: answer.sdp },
            sentAt: Date.now(),
          });
        })
        .catch(() => {
          if (this.peerConn === pc) {
            this.fallbackToMqtt('WebRTC Answer 失败', undefined, true);
          }
        });
      return;
    }

    if (msg.type === 'webrtc_answer' && msg.sdp) {
      const pc = this.peerConn;
      if (!pc || this.p2pSessionId !== msg.sessionId || pc.signalingState !== 'have-local-offer') return;
      void pc
        .setRemoteDescription(new RTCSessionDescription(msg.sdp))
        .then(() => this.flushPendingIceCandidates(pc))
        .catch(() => {
          if (this.peerConn === pc) {
            this.fallbackToMqtt('WebRTC 远端应答异常', undefined, true);
          }
        });
      return;
    }

    if (msg.type === 'webrtc_ice' && msg.candidate) {
      const pc = this.peerConn;
      if (!pc || this.p2pSessionId !== msg.sessionId) return;
      if (pc.remoteDescription && pc.remoteDescription.type) {
        void pc.addIceCandidate(new RTCIceCandidate(msg.candidate)).catch(() => {
          // ignore late/invalid ICE candidate
        });
      } else {
        this.pendingIceCandidates.push(msg.candidate);
      }
    }
  }

  private async flushPendingIceCandidates(pc: RTCPeerConnection): Promise<void> {
    if (this.peerConn !== pc || this.pendingIceCandidates.length === 0) return;
    const queued = this.pendingIceCandidates.splice(0, this.pendingIceCandidates.length);
    for (const cand of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(cand));
      } catch {
        // ignore invalid ICE candidate
      }
    }
  }

  private bindFastDataChannel(dc: RTCDataChannel): void {
    if (this.fastChannel && this.fastChannel !== dc) {
      try {
        this.fastChannel.close();
      } catch {
        // ignore
      }
    }
    this.fastChannel = dc;

    dc.onopen = () => {
      if (this.fastChannel !== dc || !this.activeSession) return;
      this.recordDiagEvent('P2P 高频无序通道已就绪 (ordered:false, maxRetransmits:0)');
      this.emitStatus({});
    };

    dc.onmessage = (ev) => {
      if (this.fastChannel !== dc || !this.activeSession) return;
      const text = typeof ev.data === 'string' ? ev.data : '';
      if (!text) return;
      this.handlePacketMessage(text, this.activeSession.role);
    };

    dc.onclose = () => {
      if (this.fastChannel === dc) {
        this.fastChannel = null;
      }
    };

    dc.onerror = () => {
      // Unreliable channel failure is non-fatal; high-frequency traffic seamlessly falls back to reliable dataChannel
    };
  }

  private bindDataChannel(dc: RTCDataChannel): void {
    if (this.dataChannel && this.dataChannel !== dc) {
      try {
        this.dataChannel.close();
      } catch {
        // ignore
      }
    }
    this.dataChannel = dc;

    dc.onopen = () => {
      if (this.dataChannel !== dc || !this.activeSession) return;
      if (this.p2pHandshakeTimer !== null) {
        clearTimeout(this.p2pHandshakeTimer);
        this.p2pHandshakeTimer = null;
      }
      if (this.p2pReconnectTimer !== null) {
        clearTimeout(this.p2pReconnectTimer);
        this.p2pReconnectTimer = null;
      }
      this.clearForegroundProbe();
      this.clearReconnectBackoff();
      this.reconnectAttempt = 0;
      this.p2pFallbackLocked = false;
      this.transportMode = 'p2p';
      this.emaRtt = null;
      this.lastSentMetaSig = '';
      this.lastActivityAt = Date.now();
      const role = this.activeSession.role;
      const wasOnline = this.peerOnline;
      if (wasOnline && this.status.reconnecting) {
        this.recoverFromGrace();
      } else if (wasOnline) {
        this.emitStatus({
          phase: 'connected',
          reconnecting: false,
          role,
          channelType: 'p2p',
          brokerLabel: 'P2P 直连',
          stageText: '原生 WebRTC P2P 直连已连通（低延迟双通道）',
          errorMessage: '',
        });
        this.startHeartbeat();
        this.flushUnackedEntries();
      } else {
        this.markPeerConnected(role);
      }
      this.publishWire({ s: this.clientId, p: { type: 'PING', sentAt: Date.now() } }, 0);
      this.publishLiteSnapshot(true);
      this.send({ type: 'REQUEST_LITE_SNAPSHOT' }, { reliable: true, qos: 1 });
      if (role === 'guest' && !this.snapshotReceivedForConn) {
        this.send({ type: 'REQUEST_SNAPSHOT' }, { reliable: true, qos: 1 });
      }
      this.callbacks.onResyncNeeded?.();
    };

    dc.onmessage = (ev) => {
      if (this.dataChannel !== dc || !this.activeSession) return;
      const text = typeof ev.data === 'string' ? ev.data : '';
      if (!text) return;
      this.handlePacketMessage(text, this.activeSession.role);
    };

    dc.onclose = () => {
      if (this.dataChannel !== dc || !this.activeSession) return;
      this.dataChannel = null;
      this.handleDataChannelDrop('P2P DataChannel 已关闭');
    };

    dc.onerror = () => {
      if (this.dataChannel !== dc || !this.activeSession) return;
      if (dc.readyState !== 'open' && this.transportMode !== 'p2p') {
        this.fallbackToMqtt('P2P DataChannel 握手失败', undefined, true);
      }
    };
  }

  private handleDataChannelDrop(reason: string): void {
    if (!this.activeSession) return;
    this.recordDiagEvent(reason);
    if (this.client?.connected) {
      this.transportMode = 'mqtt';
      const broker = MQTT_BROKERS[this.brokerIndex];
      this.emitStatus({
        channelType: broker.id,
        brokerLabel: broker.label,
        stageText: `${reason}，已切回 ${broker.label} 兜底并准备重试 P2P`,
      });
      this.scheduleP2PReconnect();
      return;
    }
    if (this.peerOnline || this.activeSession.hasEverConnected) {
      this.beginGrace(`🟠 重连中… ${reason}，正在自动恢复`);
      this.scheduleP2PReconnect();
    }
  }

  private scheduleP2PReconnect(): void {
    if (!this.activeSession || !isWebRTCSupported()) return;
    if (this.p2pReconnectTimer !== null) return;
    this.p2pReconnectTimer = window.setTimeout(() => {
      this.p2pReconnectTimer = null;
      if (!this.activeSession || this.dataChannel?.readyState === 'open') return;
      if (document.visibilityState === 'hidden') return;
      if (this.isSignalingConnected()) {
        this.p2pFallbackLocked = false;
        if (this.remoteClientId) {
          this.maybeStartWebRtcHandshake(this.remoteClientId, true);
        } else {
          this.announceWebRtcReady(true);
        }
      }
    }, P2P_RECONNECT_DELAY_MS);
  }

  private teardownPeerOnly(): void {
    if (this.p2pHandshakeTimer !== null) {
      clearTimeout(this.p2pHandshakeTimer);
      this.p2pHandshakeTimer = null;
    }
    if (this.p2pReconnectTimer !== null) {
      clearTimeout(this.p2pReconnectTimer);
      this.p2pReconnectTimer = null;
    }
    this.pendingIceCandidates = [];
    if (this.fastChannel) {
      const oldFast = this.fastChannel;
      this.fastChannel = null;
      oldFast.onopen = null;
      oldFast.onmessage = null;
      oldFast.onclose = null;
      oldFast.onerror = null;
      try {
        oldFast.close();
      } catch {
        // ignore
      }
    }
    if (this.dataChannel) {
      const oldDc = this.dataChannel;
      this.dataChannel = null;
      oldDc.onopen = null;
      oldDc.onmessage = null;
      oldDc.onclose = null;
      oldDc.onerror = null;
      try {
        oldDc.close();
      } catch {
        // ignore
      }
    }
    if (this.peerConn) {
      const oldPc = this.peerConn;
      this.peerConn = null;
      oldPc.onicecandidate = null;
      oldPc.onconnectionstatechange = null;
      oldPc.oniceconnectionstatechange = null;
      oldPc.ondatachannel = null;
      try {
        oldPc.close();
      } catch {
        // ignore
      }
    }
  }

  private connectMqttRoom(role: 'host' | 'guest', code: string, brokerIdx: number, autoPair = false): void {
    const mqttLib = window.mqtt;
    if (!mqttLib || typeof mqttLib.connect !== 'function') {
      this.mqttState = 'error';
      this.recordDiagEvent('MQTT 脚本加载失败');
      this.emitStatus({
        phase: 'error',
        role,
        roomCode: code,
        stageText: 'MQTT 客户端未就绪',
        errorMessage: 'MQTT 脚本加载失败，请检查网络后刷新页面重试。',
      });
      return;
    }

    this.teardownClientOnly(false);
    this.teardownPeerOnly();
    this.transportMode = 'mqtt';
    this.mqttState = 'connecting';
    this.mqttAttemptCount += 1;
    this.brokerIndex = ((brokerIdx % MQTT_BROKERS.length) + MQTT_BROKERS.length) % MQTT_BROKERS.length;
    this.emaRtt = null;
    this.lastSentMetaSig = '';
    const broker = MQTT_BROKERS[this.brokerIndex];
    const prefix = buildRoomTopicPrefix(code);
    const presenceTopic = `${prefix}/presence`;
    const joinTopic = `${prefix}/join`;

    this.clientId = `villa150_${role[0]}_${code.slice(0, 12)}_${Math.random().toString(36).slice(2, 8)}`;
    this.remoteClientId = '';
    this.peerOnline = false;
    this.autoPairDecided = !autoPair;
    this.snapshotReceivedForConn = false;
    this.receivedSeqs = [];
    this.receivedSeqSet.clear();
    this.receivedMsgIds = [];
    this.receivedMsgIdSet.clear();

    const prevEver = this.activeSession?.roomCode === code ? this.activeSession.hasEverConnected : false;
    this.activeSession = { role, roomCode: code, hasEverConnected: prevEver, autoPair };

    this.emitStatus({
      phase: autoPair ? 'connecting' : role === 'host' ? 'creating' : 'connecting',
      reconnecting: prevEver,
      role,
      roomCode: code,
      retryCount: this.brokerIndex,
      channelType: broker.id,
      brokerLabel: broker.label,
      stageText: autoPair
        ? `正在自动配对专属小屋 ${code}（${broker.label}）...`
        : `正在连接 ${broker.label}（${prefix}）...`,
      errorMessage: '',
      remoteName: prevEver ? this.status.remoteName : '',
      pingMs: null,
    });

    // 若主节点握手超时，自动切换至下一个备用公共 Broker
    this.brokerSwitchTimer = window.setTimeout(() => {
      if (!this.activeSession || this.activeSession.roomCode !== code || this.transportMode !== 'mqtt') return;
      if (this.client?.connected) return;
      this.lastFailure = `timeout (${BROKER_CONNECT_TIMEOUT_MS / 1000}s) @ ${broker.url.replace(/^wss:\/\/([^/:]+).*$/, '$1')}`;
      this.recordDiagEvent(`MQTT ${this.lastFailure}`);
      const autoCount = getAutoFailoverBrokerIndices().length;
      if (autoCount > 1) {
        const nextIdx = getNextAutoBrokerIndex(this.brokerIndex);
        if (nextIdx !== this.brokerIndex) {
          this.brokerFailoverCount += 1;
          this.lastBrokerSwitchAt = Date.now();
          this.callbacks.onAutoReconnectToast?.(
            `🛰️ ${broker.label} 握手超时，自动切换备用节点 ${MQTT_BROKERS[nextIdx].label}...`
          );
          this.connectMqttRoom(role, code, nextIdx, autoPair);
          return;
        }
      }
      this.emitStatus({
        phase: prevEver ? 'connected' : 'error',
        reconnecting: prevEver,
        stageText: prevEver ? `🟠 重连中… 公共节点暂不可达` : 'MQTT 节点连接超时',
        errorMessage: '无法连接公共 MQTT WebSocket 节点，请在弹窗内切换线路节点或检查网络后重试。',
      });
    }, BROKER_CONNECT_TIMEOUT_MS);

    const client = mqttLib.connect(broker.url, {
      clientId: this.clientId,
      clean: true,
      keepalive: 30,
      reconnectPeriod: 1500,
      connectTimeout: 3500,
      will:
        !autoPair && role === 'host'
          ? {
              topic: presenceTopic,
              payload: '',
              qos: 1,
              retain: true,
            }
          : undefined,
    });
    this.client = client;

    client.on('connect', () => {
      if (this.client !== client || !this.activeSession) return;
      this.mqttState = 'connected';
      this.mqttAttemptCount = 0;
      this.lastFailure = '';
      this.consecutiveReconnectFailures = 0;
      this.highLatencyStreak = 0;
      this.reconnectAttempt = 0;
      this.clearReconnectBackoff();
      if (this.brokerSwitchTimer !== null) {
        clearTimeout(this.brokerSwitchTimer);
        this.brokerSwitchTimer = null;
      }

      client.subscribe(`${prefix}/#`, { qos: 1 }, (err) => {
        if (err || this.client !== client || !this.activeSession) return;
        this.announceWebRtcReady(true);
        const activeRole = this.activeSession.role;
        if (autoPair && !this.autoPairDecided) {
          this.autoPairTimer = window.setTimeout(() => {
            if (this.client !== client || !this.activeSession || this.autoPairDecided) return;
            this.autoPairDecided = true;
            this.activeSession.role = 'host';
            this.publishHostPresence(code);
            this.publishLiteSnapshot(true);
            if (!this.peerOnline) {
              this.emitStatus({
                phase: 'waiting',
                role: 'host',
                channelType: broker.id,
                brokerLabel: broker.label,
                stageText: `🏠 已进入专属小屋（${code}），等待伙伴点击「联机」自动配对...`,
                errorMessage: '',
              });
            }
          }, AUTO_PAIR_PROBE_MS);
          return;
        }

        if (activeRole === 'host') {
          this.publishHostPresence(code);
          this.publishLiteSnapshot(true);
          if (!this.peerOnline) {
            this.emitStatus({
              phase: 'waiting',
              channelType: broker.id,
              brokerLabel: broker.label,
              stageText: `${broker.label} 已上线 · 等待伙伴加入房间 ${code}`,
              errorMessage: '',
            });
          } else {
            this.send({ type: 'REQUEST_LITE_SNAPSHOT' }, { reliable: true, qos: 1 });
            this.callbacks.onResyncNeeded?.();
          }
        } else {
          this.publishGuestJoin(code);
          this.publishLiteSnapshot(true);
          if (!this.peerOnline) {
            this.emitStatus({
              phase: 'connecting',
              channelType: broker.id,
              brokerLabel: broker.label,
              stageText: `${broker.label} 已连上，正在同步房间 ${code} 状态...`,
              errorMessage: '',
            });
          } else {
            this.send({ type: 'REQUEST_LITE_SNAPSHOT' }, { reliable: true, qos: 1 });
            this.callbacks.onResyncNeeded?.();
          }
          this.guestJoinRetryTimer = window.setTimeout(() => {
            if (this.client === client && client.connected && !this.peerOnline) {
              this.publishGuestJoin(code);
            }
          }, 2000);
        }
      });
    });

    client.on('reconnect', () => {
      if (this.client !== client || !this.activeSession) return;
      this.mqttState = 'connecting';
      this.consecutiveReconnectFailures += 1;
      this.recordDiagEvent(`MQTT reconnect (第 ${this.consecutiveReconnectFailures} 次)`);
      this.beginGrace(`🟠 重连中… ${broker.label} 正在自动重连房间 ${code}`);
      this.emitStatus({
        reconnecting: true,
        stageText: `🟠 重连中… ${broker.label} 网络波动（第 ${this.consecutiveReconnectFailures} 次尝试）`,
      });
      if (this.consecutiveReconnectFailures >= RECONNECT_FAILURE_FAILOVER_LIMIT) {
        this.tryFailoverBroker(`连续重连失败 ${this.consecutiveReconnectFailures} 次`);
      }
    });

    client.on('offline', () => {
      if (this.client !== client || !this.activeSession) return;
      this.mqttState = 'disconnected';
      this.recordDiagEvent(`MQTT offline (${broker.label})`);
      this.beginGrace(`🟠 重连中… ${broker.label} 离线`);
      this.emitStatus({
        reconnecting: true,
        stageText: `🟠 重连中… ${broker.label} 离线，自动恢复中`,
      });
      this.recordDisconnectAndMaybeFailover('offline');
    });

    client.on('close', () => {
      if (this.client !== client || !this.activeSession) return;
      this.mqttState = 'disconnected';
      this.lastFailure = `closed @ ${broker.url.replace(/^wss:\/\/([^/:]+).*$/, '$1')}`;
      this.recordDiagEvent(`MQTT disconnect (${broker.label})`);
      this.beginGrace(`🟠 重连中… ${broker.label} 连接中断`);
      this.recordDisconnectAndMaybeFailover('close');
    });

    client.on('error', (err) => {
      if (this.client !== client || !this.activeSession || this.transportMode !== 'mqtt') return;
      this.mqttState = 'error';
      const detail = err instanceof Error ? err.message : String(err ?? '连接错误');
      this.lastFailure = `ws error: ${detail.slice(0, 60)} @ ${broker.url.replace(/^wss:\/\/([^/:]+).*$/, '$1')}`;
      this.recordDiagEvent(`MQTT error: ${detail.slice(0, 80)}`);
      const autoCount = getAutoFailoverBrokerIndices().length;
      if (!client.connected && autoCount > 1 && (typeof navigator === 'undefined' || navigator.onLine)) {
        const nextIdx = getNextAutoBrokerIndex(this.brokerIndex);
        if (nextIdx !== this.brokerIndex) {
          this.clearTimers();
          this.brokerFailoverCount += 1;
          this.lastBrokerSwitchAt = Date.now();
          this.callbacks.onAutoReconnectToast?.(
            `🛰️ ${broker.label} 连接受阻，自动切换 ${MQTT_BROKERS[nextIdx].label}...`
          );
          this.connectMqttRoom(role, code, nextIdx, autoPair);
        }
      }
    });

    client.on('message', (topicRaw, payloadRaw) => {
      if (this.client !== client || !this.activeSession) return;
      const topic = String(topicRaw);
      const text = typeof payloadRaw === 'string' ? payloadRaw : String(payloadRaw ?? '');
      const currentRole = this.activeSession.role;

      if (topic === presenceTopic) {
        if (autoPair && !this.autoPairDecided) {
          this.handleAutoPairPresence(text);
          return;
        }
        if (currentRole === 'guest') {
          this.handlePresenceMessage(text);
        } else if (autoPair && currentRole === 'host') {
          this.handleConcurrentHostPresence(text);
        }
        return;
      }

      if (topic === joinTopic) {
        if (currentRole === 'host') {
          this.handleGuestJoinMessage(text);
        }
        return;
      }

      if (topic.startsWith(`${prefix}/snapshot/`)) {
        this.handleLiteSnapshotMessage(text);
        return;
      }

      if (topic === `${prefix}/signal`) {
        this.handleWebRtcSignalMessage(text);
        return;
      }

      if (topic === `${prefix}/packet`) {
        this.handlePacketMessage(text, currentRole);
      }
    });
  }

  private handleAutoPairPresence(text: string): void {
    if (!text.trim() || !this.activeSession) return;
    try {
      const pres = JSON.parse(text) as HostPresencePayload;
      if (!pres.online || !pres.hostClientId || pres.hostClientId === this.clientId) return;
      if (this.autoPairTimer !== null) {
        clearTimeout(this.autoPairTimer);
        this.autoPairTimer = null;
      }
      this.autoPairDecided = true;
      this.activeSession.role = 'guest';
      this.emitStatus({ role: 'guest', phase: 'connecting', stageText: '发现伙伴已在小屋中，正在自动配对...' });
      this.publishGuestJoin(this.activeSession.roomCode);
      this.publishLiteSnapshot(true);
      this.handlePresenceMessage(text);
    } catch {
      // ignore
    }
  }

  private handleConcurrentHostPresence(text: string): void {
    if (!text.trim() || !this.activeSession) return;
    try {
      const pres = JSON.parse(text) as HostPresencePayload;
      if (!pres.online || !pres.hostClientId || pres.hostClientId === this.clientId) return;
      if (this.clientId > pres.hostClientId) {
        this.activeSession.role = 'guest';
        this.emitStatus({ role: 'guest' });
        this.publishGuestJoin(this.activeSession.roomCode);
        this.publishLiteSnapshot(true);
        this.handlePresenceMessage(text);
      }
    } catch {
      // ignore
    }
  }

  private handleLiteSnapshotMessage(text: string): void {
    if (!text.trim()) return;
    try {
      const snap = JSON.parse(text) as LiteStateSnapshot;
      if (!snap || typeof snap !== 'object' || snap.senderClientId === this.clientId) return;
      if (typeof snap.updatedAt === 'number' && Date.now() - snap.updatedAt > LITE_SNAPSHOT_MAX_AGE_MS) {
        return;
      }
      this.callbacks.onLiteSnapshot?.(snap);
    } catch {
      // ignore malformed snapshot
    }
  }

  public publishHostPresence(roomCode?: string): void {
    const code = roomCode ?? this.activeSession?.roomCode;
    if (!code || this.activeSession?.role !== 'host') return;
    if (!this.client?.connected) return;
    const state = this.hostStateProvider ? this.hostStateProvider() : null;
    const payload: HostPresencePayload = {
      online: true,
      hostClientId: this.clientId,
      roomCode: code,
      updatedAt: Date.now(),
      hostPlayer: state?.player,
      snapshot: state?.world,
    };
    const prefix = buildRoomTopicPrefix(code);
    this.client.publish(`${prefix}/presence`, JSON.stringify(payload), { qos: 1, retain: true });
  }

  private publishGuestJoin(roomCode: string): void {
    if (!this.client?.connected) return;
    const payload: GuestJoinPayload = {
      senderClientId: this.clientId,
      joinedAt: Date.now(),
    };
    const prefix = buildRoomTopicPrefix(roomCode);
    this.client.publish(`${prefix}/join`, JSON.stringify(payload), { qos: 0, retain: false });
  }

  private handlePresenceMessage(text: string): void {
    if (!text.trim()) {
      if (this.peerOnline) {
        this.beginGrace(`🟠 网络重连中… 房主暂时离线，等待房主重新上线房间 ${this.activeSession?.roomCode ?? ''}`);
      }
      return;
    }

    try {
      const pres = JSON.parse(text) as HostPresencePayload;
      if (!pres.online || !pres.hostClientId || pres.hostClientId === this.clientId) return;
      this.lastActivityAt = Date.now();
      this.lastPeerMessageAt = Date.now();

      const isFirstOrNewHost = !this.peerOnline || this.remoteClientId !== pres.hostClientId;
      this.remoteClientId = pres.hostClientId;
      if (!isFirstOrNewHost) this.recoverFromGrace();
      this.maybeStartWebRtcHandshake(pres.hostClientId, false);

      if (isFirstOrNewHost) {
        this.markPeerConnected('guest');
        if (pres.hostPlayer) {
          this.lastRemotePlayerState = pres.hostPlayer;
          this.callbacks.onPacket({ type: 'HELLO', player: pres.hostPlayer });
        }
        if (pres.snapshot && !this.snapshotReceivedForConn) {
          this.snapshotReceivedForConn = true;
          this.callbacks.onPacket({ type: 'WORLD_SNAPSHOT', world: pres.snapshot });
        }
        this.send({ type: 'REQUEST_SNAPSHOT' }, { reliable: true });
      }
    } catch {
      // Ignore malformed retained payload
    }
  }

  private handleGuestJoinMessage(text: string): void {
    if (!text.trim()) return;
    try {
      const msg = JSON.parse(text) as GuestJoinPayload;
      if (!msg.senderClientId || msg.senderClientId === this.clientId) return;
      this.lastActivityAt = Date.now();
      this.lastPeerMessageAt = Date.now();

      const isReconnect = Boolean(this.activeSession?.hasEverConnected) && this.remoteClientId === msg.senderClientId;
      this.remoteClientId = msg.senderClientId;
      this.markPeerConnected('host', isReconnect);
      this.maybeStartWebRtcHandshake(msg.senderClientId, false);
    } catch {
      // Ignore malformed join message
    }
  }

  private markPeerConnected(role: 'host' | 'guest', explicitReconnect?: boolean): void {
    const isReconnect = explicitReconnect ?? Boolean(this.activeSession?.hasEverConnected);
    this.clearGrace();
    this.clearForegroundProbe();
    this.clearReconnectBackoff();
    this.reconnectAttempt = 0;
    this.peerOnline = true;
    this.lastSentMetaSig = '';
    this.lastActivityAt = Date.now();
    if (this.activeSession) {
      this.activeSession.hasEverConnected = true;
    }

    if (this.transportMode === 'p2p') {
      this.emitStatus({
        phase: 'connected',
        reconnecting: false,
        role,
        retryCount: 0,
        channelType: 'p2p',
        brokerLabel: 'P2P 直连',
        stageText: 'WebRTC P2P 直连已连通（低延迟双通道）',
        errorMessage: '',
      });
    } else {
      const broker = MQTT_BROKERS[this.brokerIndex];
      this.emitStatus({
        phase: 'connected',
        reconnecting: false,
        role,
        retryCount: 0,
        channelType: broker.id,
        brokerLabel: broker.label,
        stageText: `${broker.label} 实时通道已连通（心跳保活中）`,
        errorMessage: '',
      });
    }

    this.startHeartbeat();
    this.flushUnackedEntries();
    this.callbacks.onPeerConnected(role, isReconnect);
  }

  private handlePacketMessage(text: string, role: 'host' | 'guest'): void {
    if (!text) return;
    let env: WireEnvelope;
    try {
      env = JSON.parse(text) as WireEnvelope;
    } catch {
      return;
    }
    if (!env || typeof env !== 'object' || env.s === this.clientId) return;

    let packet: NetPacket | undefined = env.p;
    if (!packet && env.ps) {
      const decoded = decodeCompactPlayer(env.ps, this.lastRemotePlayerState);
      if (!decoded) return;
      this.lastRemotePlayerState = decoded;
      packet = { type: 'PLAYER_STATE', player: decoded };
    }
    if (!packet) return;

    this.lastActivityAt = Date.now();
    this.lastPeerMessageAt = Date.now();
    this.clearForegroundProbe();
    if (this.peerOnline) this.recoverFromGrace();

    if (!this.peerOnline && packet.type !== 'ACK') {
      this.remoteClientId = env.s;
      this.markPeerConnected(role);
      this.maybeStartWebRtcHandshake(env.s, false);
    }

    if (typeof env.seq === 'number' || typeof env.msgId === 'string') {
      this.publishWire(
        {
          s: this.clientId,
          p: { type: 'ACK', seq: env.seq ?? 0, ...(env.msgId ? { msgId: env.msgId } : {}) },
        },
        0
      );
      if (env.msgId) {
        if (this.receivedMsgIdSet.has(env.msgId)) {
          return;
        }
        this.receivedMsgIdSet.add(env.msgId);
        this.receivedMsgIds.push(env.msgId);
        if (this.receivedMsgIds.length > 300) {
          const oldId = this.receivedMsgIds.shift()!;
          this.receivedMsgIdSet.delete(oldId);
        }
      }
      if (typeof env.seq === 'number') {
        if (this.receivedSeqSet.has(env.seq)) {
          return;
        }
        this.receivedSeqSet.add(env.seq);
        this.receivedSeqs.push(env.seq);
        if (this.receivedSeqs.length > 240) {
          const old = this.receivedSeqs.shift()!;
          this.receivedSeqSet.delete(old);
        }
      }
    }

    if (packet.type === 'ACK') {
      if (packet.seq) this.unackedMap.delete(packet.seq);
      if (packet.msgId) {
        for (const [k, entry] of this.unackedMap.entries()) {
          if (entry.msgId === packet.msgId) {
            this.unackedMap.delete(k);
          }
        }
      }
      return;
    }
    if (packet.type === 'REQUEST_LITE_SNAPSHOT') {
      this.publishLiteSnapshot(true);
      return;
    }
    if (packet.type === 'LITE_SNAPSHOT') {
      this.callbacks.onLiteSnapshot?.(packet.snapshot);
      return;
    }
    if (packet.type === 'PING') {
      this.publishWire({ s: this.clientId, p: { type: 'PONG', sentAt: packet.sentAt } }, 0);
      return;
    }
    if (packet.type === 'PONG') {
      const rawRtt = Date.now() - packet.sentAt;
      if (rawRtt >= 1 && rawRtt < 15000) {
        // 平滑 RTT 计算（EMA）
        this.emaRtt =
          this.emaRtt === null ? rawRtt : this.emaRtt * (1 - RTT_EMA_ALPHA) + rawRtt * RTT_EMA_ALPHA;
        const avgRtt = Math.max(1, Math.round(this.emaRtt));
        this.emitStatus({ pingMs: avgRtt });
        if (this.transportMode === 'mqtt') {
          if (rawRtt > HIGH_LATENCY_FAILOVER_MS) {
            this.highLatencyStreak += 1;
            if (this.highLatencyStreak >= HIGH_LATENCY_STREAK_LIMIT) {
              this.tryFailoverBroker(`延迟持续高于 1500ms (${avgRtt}ms)`);
            }
          } else {
            this.highLatencyStreak = 0;
          }
        }
      }
      return;
    }
    if (packet.type === 'WORLD_SNAPSHOT') {
      this.snapshotReceivedForConn = true;
    }
    if (packet.type === 'HELLO' || packet.type === 'PLAYER_STATE') {
      this.lastRemotePlayerState = packet.player;
      if (
        this.status.remoteName !== packet.player.name ||
        this.status.remoteFloor !== packet.player.floor
      ) {
        this.emitStatus({
          remoteName: packet.player.name,
          remoteFloor: packet.player.floor,
        });
      }
    }

    this.callbacks.onPacket(packet);
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.lastActivityAt = Date.now();
    this.pingTimer = window.setInterval(() => {
      if (!this.peerOnline) return;
      const silentMs = Date.now() - this.lastActivityAt;
      if (silentMs > SILENCE_SUSPECT_MS) {
        const started = this.beginGrace('🟠 网络重连中… 正在等待伙伴响应');
        if (started && this.transportMode === 'mqtt' && this.client?.connected && this.activeSession) {
          if (this.activeSession.role === 'host') this.publishHostPresence(this.activeSession.roomCode);
          else this.publishGuestJoin(this.activeSession.roomCode);
        } else if (started && this.transportMode === 'p2p' && this.dataChannel?.readyState !== 'open') {
          this.scheduleP2PReconnect();
        }
      }
      if (!this.isTransportConnected()) return;
      this.publishWire({ s: this.clientId, p: { type: 'PING', sentAt: Date.now() } }, 0);
    }, HEARTBEAT_INTERVAL_MS);
  }

  private stopHeartbeat(): void {
    if (this.pingTimer !== null) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private startAckRetransmitLoop(): void {
    if (this.ackTimer !== null) clearInterval(this.ackTimer);
    this.ackTimer = window.setInterval(() => {
      if (!this.isTransportConnected() || !this.peerOnline || this.unackedMap.size === 0) return;
      const now = Date.now();
      for (const [seq, entry] of this.unackedMap.entries()) {
        if (now - entry.sentAt < ACK_RETRY_INTERVAL_MS) continue;
        if (entry.retries >= entry.maxRetries) {
          this.unackedMap.delete(seq);
          continue;
        }
        entry.retries += 1;
        entry.sentAt = now;
        this.publishWire(
          {
            s: this.clientId,
            seq: entry.seq,
            ...(entry.msgId ? { msgId: entry.msgId } : {}),
            p: entry.packet,
          },
          1
        );
      }
    }, 500);
  }

  private flushUnackedEntries(): void {
    if (!this.isTransportConnected() || this.unackedMap.size === 0) return;
    const sorted = [...this.unackedMap.values()].sort((a, b) => a.seq - b.seq);
    const now = Date.now();
    for (const entry of sorted) {
      entry.sentAt = now;
      this.publishWire(
        {
          s: this.clientId,
          seq: entry.seq,
          ...(entry.msgId ? { msgId: entry.msgId } : {}),
          p: entry.packet,
        },
        1
      );
    }
  }

  private serializeWireEnvelope(env: WireEnvelope, qos: 0 | 1): string {
    // 精简高频位置包体积：缩短字段名 + 坐标保留 1 位小数 + 仅在元数据变更或周期刷新时附带完整外观
    if (!env.seq && !env.msgId && qos === 0 && env.p?.type === 'PLAYER_STATE') {
      const p = env.p.player;
      const metaSig = getPlayerMetaSig(p);
      const includeMeta = metaSig !== this.lastSentMetaSig || this.compactPosTicksSinceMeta >= 20;
      if (includeMeta) {
        this.lastSentMetaSig = metaSig;
        this.compactPosTicksSinceMeta = 0;
      } else {
        this.compactPosTicksSinceMeta += 1;
      }
      return JSON.stringify({
        s: env.s,
        ps: encodeCompactPlayer(p, includeMeta),
      });
    }
    return JSON.stringify(env);
  }

  private publishWire(env: WireEnvelope, qosOverride?: 0 | 1): boolean {
    if (!this.activeSession) return false;
    const qos = qosOverride ?? (env.p ? getPacketQos(env.p) : 0);
    const payload = this.serializeWireEnvelope(env, qos);

    if (this.transportMode === 'p2p') {
      // 高频 QoS 0 包优先走无序不可重传通道（fastChannel），关键事件走可靠有序通道（dataChannel）
      if (qos === 0 && this.fastChannel?.readyState === 'open') {
        try {
          this.fastChannel.send(payload);
          return true;
        } catch {
          // fall through to reliable dataChannel
        }
      }
      if (this.dataChannel?.readyState === 'open') {
        try {
          this.dataChannel.send(payload);
          return true;
        } catch {
          return false;
        }
      }
      return false;
    }

    if (!this.client?.connected) return false;
    const prefix = buildRoomTopicPrefix(this.activeSession.roomCode);
    try {
      this.client.publish(`${prefix}/packet`, payload, { qos, retain: false });
      return true;
    } catch {
      return false;
    }
  }

  public send(packet: NetPacket, opts?: { reliable?: boolean; qos?: 0 | 1 }): void {
    const isQos0Realtime = QOS0_PACKET_TYPES.has(packet.type) && opts?.qos !== 1 && !opts?.reliable;
    const needAck = !isQos0Realtime && (Boolean(opts?.reliable) || ACK_REQUIRED_TYPES.has(packet.type));
    if (!needAck) {
      this.publishWire({ s: this.clientId, p: packet }, isQos0Realtime ? 0 : 1);
      return;
    }

    if (REPLACEABLE_SNAPSHOT_TYPES.has(packet.type)) {
      for (const [k, v] of this.unackedMap.entries()) {
        if (v.packet.type === packet.type) {
          this.unackedMap.delete(k);
        }
      }
    }

    const seq = this.nextSeq++;
    const isCritical = CRITICAL_MSG_ID_TYPES.has(packet.type);
    const msgId = isCritical
      ? `${this.clientId}_${seq}_${Math.random().toString(36).slice(2, 6)}`
      : undefined;
    const entry: UnackedEntry = {
      seq,
      msgId,
      packet,
      sentAt: Date.now(),
      retries: 0,
      maxRetries: isCritical ? CRITICAL_ACK_MAX_RETRIES : ACK_MAX_RETRIES,
    };
    this.unackedMap.set(seq, entry);
    if (this.unackedMap.size > 60) {
      const oldestKey = this.unackedMap.keys().next().value;
      if (oldestKey !== undefined) this.unackedMap.delete(oldestKey);
    }

    if (this.isTransportConnected()) {
      this.publishWire(
        {
          s: this.clientId,
          seq,
          ...(msgId ? { msgId } : {}),
          p: packet,
        },
        isCritical ? 1 : opts?.qos
      );
    }
  }

  public updateRemoteFloor(floor: FloorId): void {
    if (this.status.remoteFloor !== floor) {
      this.emitStatus({ remoteFloor: floor });
    }
  }

  private teardownClientOnly(clearRetained: boolean): void {
    this.clearTimers();
    this.stopHeartbeat();
    if (this.client) {
      const oldClient = this.client;
      if (clearRetained && this.activeSession?.role === 'host' && oldClient.connected) {
        const prefix = buildRoomTopicPrefix(this.activeSession.roomCode);
        try {
          oldClient.publish(`${prefix}/presence`, '', { qos: 1, retain: true });
        } catch {
          // ignore
        }
      }
      this.client = null;
      try {
        oldClient.end(true);
      } catch {
        // ignore
      }
    }
  }

  public disconnect(silent = false): void {
    this.teardownClientOnly(true);
    this.teardownPeerOnly();
    this.clearGrace();
    this.transportMode = 'none';
    this.mqttState = 'idle';
    this.emaRtt = null;
    this.lastSentMetaSig = '';
    this.lastRemotePlayerState = null;
    this.recentDisconnectTimestamps = [];
    this.reconnectAttempt = 0;
    this.lastPeerMessageAt = null;
    this.activeSession = null;
    this.peerOnline = false;
    this.remoteClientId = '';
    this.p2pFallbackLocked = false;
    this.p2pSessionId = '';
    this.p2pRemotePeerId = '';
    this.unackedMap.clear();
    this.receivedSeqs = [];
    this.receivedSeqSet.clear();
    this.receivedMsgIds = [];
    this.receivedMsgIdSet.clear();
    if (!silent) {
      this.emitStatus({
        phase: 'solo',
        reconnecting: false,
        role: 'solo',
        roomCode: '',
        remoteName: '',
        remoteFloor: 1,
        stageText: '',
        retryCount: 0,
        channelType: 'unknown',
        brokerLabel: '',
        errorMessage: '',
        pingMs: null,
      });
      this.callbacks.onPeerDisconnected();
    }
  }
}
