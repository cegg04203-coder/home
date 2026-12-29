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
/** Cloudflare Workers + Durable Objects 专属 WebSocket 房间主力信令与兜底通道（支持 localStorage 或 URL ?relay= 覆盖） */
export const RELAY_WS_URL = 'wss://villia-relay.cegg04203.workers.dev/ws';
export const RELAY_WS_STORAGE_KEY = 'villa150_relay_ws_url';
/** CF 专属房间保活心跳间隔：每 15 秒发送 {"type":"__ping"} */
const CF_HEARTBEAT_INTERVAL_MS = 15000;
/** CF 专属房间建连超时：超过 5s 不可达则优雅降级至公共 MQTT */
const CF_CONNECT_TIMEOUT_MS = 5000;
/** CF 断线 / 切后台恢复指数退避重连间隔：1s → 2s → 4s */
const CF_RECONNECT_BACKOFF_MS = [1000, 2000, 4000] as const;
const HEARTBEAT_INTERVAL_MS = 3000;
/** 对端静默超过该时长（毫秒）后进入「网络重连中」宽限期（心跳 3s，故 15s 内无任何对端包才算可疑） */
const SILENCE_SUSPECT_MS = 15000;
/** 判定波动重连的宽限期：期间保持联机态（绝不踢回单人/AI、不中止小游戏），持续尝试重连与节点回退 */
const RECONNECT_GRACE_MS = 12000;
/** 前台 / 网络恢复时，若对端静默超过该时长则强制重建 MQTT 连接 */
const FOREGROUND_FORCE_RECONNECT_MS = 6000;
const BROKER_CONNECT_TIMEOUT_MS = 6500;
/** 关键消息未收到 ACK 时的静默重发间隔：1.5s */
const ACK_RETRY_INTERVAL_MS = 1500;
/** 关键小游戏操作最多静默重发 2 次（共最多 3 次投递） */
const CRITICAL_ACK_MAX_RETRIES = 2;
const ACK_MAX_RETRIES = 8;
const RTT_SMOOTH_WINDOW = 3;
const HIGH_LATENCY_FAILOVER_MS = 1500;
const HIGH_LATENCY_STREAK_LIMIT = 2;
const RECONNECT_FAILURE_FAILOVER_LIMIT = 2;
const BROKER_SWITCH_COOLDOWN_MS = 20000;
const AUTO_PAIR_PROBE_MS = 900;
const LITE_SNAPSHOT_MIN_INTERVAL_MS = 600;
const LITE_SNAPSHOT_MAX_AGE_MS = 10 * 60 * 1000;
const BROKER_STORAGE_KEY = 'villa150_mqtt_broker_idx';
/** 原生 WebRTC P2P 握手超时：超过 8s 未连通 DataChannel 则无缝继续使用 MQTT 兜底，不弹窗阻断游戏 */
const P2P_HANDSHAKE_TIMEOUT_MS = 8000;
const P2P_RECONNECT_DELAY_MS = 1500;
const P2P_DATA_CHANNEL_LABEL = 'villa150-p2p';

/** 优先使用中国大陆可稳定访问的公共 STUN 服务器（不依赖海外 PeerJS 信令服务器） */
export const PEER_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.qq.com:3478' },
  { urls: 'stun:stun.miwifi.com:3478' },
  { urls: 'stun:stun.chat.bilibili.com:3478' },
];

export const MQTT_BROKERS: Array<{
  id: Exclude<ChannelType, 'unknown' | 'p2p' | 'cf'>;
  label: string;
  url: string;
  autoFailover?: boolean;
}> = [
  { id: 'emqx', label: 'EMQX 节点 (推荐)', url: 'wss://broker.emqx.io:8084/mqtt', autoFailover: true },
  { id: 'hivemq', label: 'HiveMQ 备用节点', url: 'wss://broker.hivemq.com:8884/mqtt', autoFailover: true },
  { id: 'mosquitto', label: 'Mosquitto 海外节点(手动)', url: 'wss://test.mosquitto.org:8081/mqtt', autoFailover: false },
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

/** High-frequency real-time packets: always QoS 0 (no retransmission / no queue blocking) */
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
  | { type: 'FIREWORK_BURST'; byName: string; floor: FloorId; tx: number; ty: number }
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
  p: NetPacket;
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

type CfRoomEnvelope =
  | { cfKind: 'presence_probe'; from: string; sentAt: number }
  | { cfKind: 'presence'; from: string; payload: HostPresencePayload }
  | { cfKind: 'join'; from: string; payload: GuestJoinPayload }
  | { cfKind: 'lite_snapshot'; from: string; payload: LiteStateSnapshot }
  | { cfKind: 'signal'; from: string; payload: WebRtcSignalMessage }
  | { cfKind: 'packet'; from: string; payload: WireEnvelope };

export function getEffectiveRelayWsUrl(search = typeof window !== 'undefined' ? window.location.search : ''): string {
  try {
    const fromUrl = new URLSearchParams(search).get('relay')?.trim();
    if (fromUrl) {
      const lower = fromUrl.toLowerCase();
      if (lower === 'off' || lower === 'none' || lower === 'mqtt') return '';
      if (/^wss?:\/\//i.test(fromUrl)) return fromUrl;
    }
  } catch {
    // ignore URL parse errors
  }
  try {
    const saved = localStorage.getItem(RELAY_WS_STORAGE_KEY)?.trim();
    if (saved) {
      const lower = saved.toLowerCase();
      if (lower === 'off' || lower === 'none' || lower === 'mqtt') return '';
      if (/^wss?:\/\//i.test(saved)) return saved;
    }
  } catch {
    // ignore storage errors
  }
  return RELAY_WS_URL;
}

export function setCustomRelayWsUrl(rawUrl: string): string {
  const cleaned = rawUrl.trim();
  try {
    if (!cleaned) {
      localStorage.removeItem(RELAY_WS_STORAGE_KEY);
      return RELAY_WS_URL;
    }
    localStorage.setItem(RELAY_WS_STORAGE_KEY, cleaned);
  } catch {
    // ignore storage errors
  }
  return cleaned;
}

export function isUsableRelayWsUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed || !/^wss?:\/\/[^\s]+$/i.test(trimmed)) return false;
  if (trimmed.includes('你的子域') || /your[-_]?subdomain/i.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return (parsed.protocol === 'wss:' || parsed.protocol === 'ws:') && Boolean(parsed.hostname);
  } catch {
    return false;
  }
}

function buildCfRoomWsUrl(baseUrl: string, roomCode: string, clientId: string): string {
  try {
    const u = new URL(baseUrl);
    u.searchParams.set('room', roomCode);
    u.searchParams.set('clientId', clientId);
    return u.toString();
  } catch {
    const sep = baseUrl.includes('?') ? '&' : '?';
    return `${baseUrl}${sep}room=${encodeURIComponent(roomCode)}&clientId=${encodeURIComponent(clientId)}`;
  }
}

export function buildRoomTopicPrefix(rawCode: string): string {
  const code = normalizeRoomCode(rawCode);
  return `${ROOM_PREFIX}${code}`;
}

export class VillaNetwork {
  private client: MqttClientLike | null = null;
  private cfWs: WebSocket | null = null;
  private cfState: MqttSignalState = 'idle';
  private cfRelayUrl = '';
  private cfEverConnected = false;
  private cfReconnectAttempt = 0;
  private cfReconnectTimer: number | null = null;
  private cfConnectTimer: number | null = null;
  private cfHeartbeatTimer: number | null = null;
  private lastCfPingSentAt = 0;
  private peerConn: RTCPeerConnection | null = null;
  private dataChannel: RTCDataChannel | null = null;
  private p2pSessionId = '';
  private p2pRemotePeerId = '';
  private p2pFallbackLocked = false;
  private pendingIceCandidates: RTCIceCandidateInit[] = [];
  private transportMode: 'none' | 'p2p' | 'cf' | 'mqtt' = 'none';
  private p2pHandshakeTimer: number | null = null;
  private p2pReconnectTimer: number | null = null;
  private clientId = '';
  private remoteClientId = '';
  private brokerIndex = 0;
  private brokerFailoverCount = 0;
  private consecutiveReconnectFailures = 0;
  private highLatencyStreak = 0;
  private lastBrokerSwitchAt = 0;
  private rttSamples: number[] = [];
  private pingTimer: number | null = null;
  private ackTimer: number | null = null;
  private brokerSwitchTimer: number | null = null;
  private guestJoinRetryTimer: number | null = null;
  private autoPairTimer: number | null = null;
  private graceTimer: number | null = null;
  private lastActivityAt = 0;
  private lastLiteSnapshotAt = 0;
  private mqttState: MqttSignalState = 'idle';
  private lastPeerMessageAt: number | null = null;
  private lastDiagEvent = '';
  private lastDiagEventAt: number | null = null;
  private lastForegroundReconnectAt: number | null = null;
  private callbacks: NetworkCallbacks;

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
    const cfOpen = this.cfWs?.readyState === WebSocket.OPEN;
    const mqttConnected = Boolean(this.client?.connected);
    const channel: NetworkDiagnostics['channel'] = p2pOpen
      ? 'P2P'
      : this.activeSession && cfOpen
        ? 'CF'
        : this.activeSession && mqttConnected
          ? 'MQTT'
          : '断开';
    const relayMode: NetworkDiagnostics['relayMode'] =
      cfOpen || this.cfState === 'connecting' || this.transportMode === 'cf'
        ? 'cf'
        : this.client || this.transportMode === 'mqtt'
          ? 'mqtt'
          : 'none';
    return {
      channel,
      relayMode,
      cfState: this.cfState,
      cfRelayUrl: this.cfRelayUrl || getEffectiveRelayWsUrl(),
      mqttState: this.mqttState,
      mqttBrokerUrl: broker.url,
      mqttBrokerLabel: broker.label,
      iceConnectionState: this.peerConn?.iceConnectionState ?? 'none',
      dataChannelState: this.dataChannel?.readyState ?? 'none',
      pingMs: this.status.pingMs,
      lastPeerMessageAt: this.lastPeerMessageAt,
      lastEvent: this.lastDiagEvent,
      lastEventAt: this.lastDiagEventAt,
      lastForegroundReconnectAt: this.lastForegroundReconnectAt,
      reconnecting: Boolean(this.status.reconnecting),
    };
  }

  public setRelayUrlAndReconnect(rawUrl: string): string {
    const saved = setCustomRelayWsUrl(rawUrl);
    this.cfRelayUrl = getEffectiveRelayWsUrl();
    if (this.activeSession) {
      const { role, roomCode, autoPair } = this.activeSession;
      this.startSession(role, roomCode, this.brokerIndex, Boolean(autoPair));
    } else {
      this.emitStatus({});
    }
    return saved;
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
      this.teardownCfOnly();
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

    if (this.transportMode === 'cf' && this.cfWs?.readyState === WebSocket.OPEN) {
      this.sendCfEnvelope({ cfKind: 'lite_snapshot', from: this.clientId, payload: snap });
      if (force && this.peerOnline) {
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

  /**
   * 前台 / 网络恢复：检测 P2P DataChannel 或 MQTT 存活状态；
   * 若已断开则自动静默重连，并重新交换一次轻量全量状态快照，确保小游戏不卡死。
   * @param forceReconnect 网络恢复（online）时强制重建底层连接，避免僵尸连接
   */
  private attemptForegroundRecovery(silent = true, forceReconnect = false): void {
    if (!this.activeSession) return;
    const { role, roomCode } = this.activeSession;
    const silentMs = Date.now() - this.lastActivityAt;
    // 回到前台 / 网络恢复：给对端一个全新的宽限窗口
    this.lastActivityAt = Date.now();
    if (this.status.reconnecting) {
      this.clearGrace();
      this.beginGrace(this.status.stageText);
    }

    if (this.transportMode === 'p2p') {
      const p2pAlive = this.dataChannel?.readyState === 'open';
      const zombieP2P = this.peerOnline && (forceReconnect || silentMs > FOREGROUND_FORCE_RECONNECT_MS);
      if (p2pAlive && !zombieP2P) {
        this.publishLiteSnapshot(true);
        if (this.peerOnline) {
          this.publishWire({ s: this.clientId, p: { type: 'PING', sentAt: Date.now() } }, 0);
          this.send({ type: 'REQUEST_LITE_SNAPSHOT' }, { reliable: true, qos: 1 });
          this.callbacks.onResyncNeeded?.();
        }
        return;
      }
      // P2P DataChannel 已断开或网络切换（如 5G/WiFi）疑似僵尸连接：
      // 严禁静默切回 AI/单人模式！立即通过 CF 专属房间 / MQTT 信令重新发起一次 P2P 握手，并保持会话存活
      this.lastForegroundReconnectAt = Date.now();
      this.recordDiagEvent('切回前台检测到 P2P 断连，立即触发重连');
      if (this.peerOnline || this.activeSession.hasEverConnected) {
        this.beginGrace('🟠 重连中… 正在恢复 P2P 直连');
      }
      this.p2pFallbackLocked = false;
      this.teardownPeerOnly();
      if (!silent) {
        this.callbacks.onAutoReconnectToast?.(`🔄 正在自动恢复 P2P 直连 (${roomCode})...`);
      }
      if (this.cfWs?.readyState === WebSocket.OPEN) {
        this.transportMode = 'cf';
        this.sendCfPing();
        if (role === 'host') this.publishHostPresence(roomCode);
        else this.publishGuestJoin(roomCode);
        this.publishLiteSnapshot(true);
        if (this.peerOnline) {
          this.send({ type: 'REQUEST_LITE_SNAPSHOT' }, { reliable: true, qos: 1 });
          this.callbacks.onResyncNeeded?.();
        }
        this.announceWebRtcReady(true);
        this.emitStatus({ channelType: 'cf', brokerLabel: 'CF 专属房' });
        return;
      }
      if (this.cfEverConnected && isUsableRelayWsUrl(this.cfRelayUrl || getEffectiveRelayWsUrl())) {
        this.transportMode = 'cf';
        this.cfReconnectAttempt = 0;
        this.connectCfRoom(role, roomCode, Boolean(this.activeSession.autoPair), true);
        return;
      }
      this.transportMode = 'mqtt';
      if (this.client?.connected) {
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
      if (this.client) {
        try {
          this.mqttState = 'connecting';
          this.client.reconnect();
          this.emitStatus({});
          return;
        } catch {
          // Fall through to full MQTT reconnect
        }
      }
      this.connectMqttRoom(role, roomCode, this.brokerIndex, Boolean(this.activeSession.autoPair));
      return;
    }

    if (this.transportMode === 'cf' || (this.cfEverConnected && !this.client)) {
      const cfAlive = this.cfWs?.readyState === WebSocket.OPEN;
      const zombieCf = this.peerOnline && (forceReconnect || silentMs > FOREGROUND_FORCE_RECONNECT_MS);
      if (cfAlive && !zombieCf) {
        this.sendCfPing();
        if (role === 'host') this.publishHostPresence(roomCode);
        else this.publishGuestJoin(roomCode);
        this.publishLiteSnapshot(true);
        if (this.peerOnline) {
          this.publishWire({ s: this.clientId, p: { type: 'PING', sentAt: Date.now() } }, 0);
          this.send({ type: 'REQUEST_LITE_SNAPSHOT' }, { reliable: true, qos: 1 });
          this.callbacks.onResyncNeeded?.();
          if (isWebRTCSupported() && this.dataChannel?.readyState !== 'open') {
            this.p2pFallbackLocked = false;
            this.announceWebRtcReady(true);
          }
        }
        return;
      }
      this.lastForegroundReconnectAt = Date.now();
      this.recordDiagEvent('切回前台/网络恢复，立即重建 CF 专属 WebSocket 连接');
      if (this.peerOnline || this.activeSession.hasEverConnected) {
        this.beginGrace('🟠 重连中… 正在恢复 CF 专属房间');
      }
      if (!silent) {
        this.callbacks.onAutoReconnectToast?.(`🔄 正在自动重连 CF 专属房间 ${roomCode}...`);
      }
      this.cfReconnectAttempt = 0;
      this.connectCfRoom(role, roomCode, Boolean(this.activeSession.autoPair), true);
      return;
    }

    if (this.client && this.client.connected) {
      const zombie = this.peerOnline && (forceReconnect || silentMs > FOREGROUND_FORCE_RECONNECT_MS);
      if (zombie) {
        this.lastForegroundReconnectAt = Date.now();
        this.recordDiagEvent('切回前台检测到通道静默超时，立即重连 MQTT');
        this.beginGrace('🟠 重连中… 正在静默恢复实时通道');
        try {
          this.mqttState = 'connecting';
          this.client.reconnect();
          this.emitStatus({});
          return;
        } catch {
          // fall through to lightweight probing
        }
      }
      if (role === 'host') {
        this.publishHostPresence(roomCode);
      } else {
        this.publishGuestJoin(roomCode);
      }
      // 回到前台：自动广播最新低频快照并请求拉取对端快照；若当前仅在 MQTT 且 DataChannel 未连通则重试一次 P2P 握手
      this.publishLiteSnapshot(true);
      if (this.peerOnline) {
        this.publishWire({ s: this.clientId, p: { type: 'PING', sentAt: Date.now() } }, 0);
        this.send({ type: 'REQUEST_LITE_SNAPSHOT' }, { reliable: true, qos: 1 });
        this.callbacks.onResyncNeeded?.();
        if (isWebRTCSupported() && this.dataChannel?.readyState !== 'open') {
          this.p2pFallbackLocked = false;
          this.announceWebRtcReady(true);
        }
      }
      return;
    }

    this.lastForegroundReconnectAt = Date.now();
    this.recordDiagEvent('切回前台检测到 MQTT 断连，立即触发重连');
    if (this.peerOnline || this.activeSession.hasEverConnected) {
      this.beginGrace('🟠 重连中… 正在恢复连接');
    }
    if (!silent) {
      this.callbacks.onAutoReconnectToast?.(`🔄 正在自动重连房间 ${roomCode}...`);
    }
    if (this.client) {
      try {
        this.mqttState = 'connecting';
        this.client.reconnect();
        this.emitStatus({});
        return;
      } catch {
        // Fallback to full reconnect below
      }
    }
    if (this.activeSession.autoPair) this.autoPairRoom(roomCode, this.brokerIndex);
    else if (role === 'host') this.createRoom(roomCode, this.brokerIndex);
    else this.joinRoom(roomCode, this.brokerIndex);
  }

  private emitStatus(patch: Partial<ConnectionStatus>): void {
    this.status = { ...this.status, ...patch };
    this.callbacks.onStatusChange(this.status);
  }

  private isSignalingConnected(): boolean {
    return this.cfWs?.readyState === WebSocket.OPEN || Boolean(this.client?.connected);
  }

  private isTransportConnected(): boolean {
    if (this.transportMode === 'p2p') {
      return this.dataChannel?.readyState === 'open';
    }
    if (this.transportMode === 'cf') {
      return this.cfWs?.readyState === WebSocket.OPEN;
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

  /** 进入重连宽限期：保持联机态，仅 UI 显示「网络重连中」；宽限期到期仍未恢复才真正判定伙伴离线 */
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
    this.lastActivityAt = Date.now();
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
    } else if (this.transportMode === 'cf') {
      this.emitStatus({
        phase: 'connected',
        reconnecting: false,
        channelType: 'cf',
        brokerLabel: 'CF 专属房',
        errorMessage: '',
        stageText: 'CF 专属房间实时通道已恢复',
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
    // 强化弱网保护：联机会话开启后严禁静默切回单人 / AI 模式，始终保持联机态并提示「🟠 重连中…」
    const nextStage = `🟠 重连中… 正在持续等待伙伴响应（${this.activeSession.roomCode}）`;
    this.emitStatus({
      reconnecting: true,
      pingMs: null,
      stageText: nextStage,
    });
    if (this.transportMode === 'p2p') {
      if (this.dataChannel?.readyState !== 'open') {
        if (this.cfWs?.readyState === WebSocket.OPEN) {
          this.fallbackToRelay('P2P 直连超时', '🟡 P2P 通道长时间未恢复，自动无缝切换 CF 专属房间转发...');
        } else {
          this.fallbackToRelay('P2P 直连超时', '🛰️ P2P 通道长时间未恢复，自动无缝切换兜底通道...');
        }
      } else {
        this.publishLiteSnapshot(true);
        this.send({ type: 'REQUEST_LITE_SNAPSHOT' }, { reliable: true, qos: 1 });
      }
      return;
    }
    if (this.transportMode === 'cf') {
      if (this.cfWs?.readyState === WebSocket.OPEN) {
        this.sendCfPing();
        if (this.activeSession.role === 'host') this.publishHostPresence(this.activeSession.roomCode);
        else this.publishGuestJoin(this.activeSession.roomCode);
        this.publishLiteSnapshot(true);
        this.send({ type: 'REQUEST_LITE_SNAPSHOT' }, { reliable: true, qos: 1 });
      } else if (this.cfReconnectTimer === null) {
        this.scheduleCfReconnect('CF 宽限期超时');
      }
      return;
    }
    // 若长时间无响应且冷却时间已过，自动尝试切换到备用 WSS 节点（仅在国内稳定节点间切换）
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
    if (this.cfConnectTimer !== null) {
      clearTimeout(this.cfConnectTimer);
      this.cfConnectTimer = null;
    }
    if (this.cfReconnectTimer !== null) {
      clearTimeout(this.cfReconnectTimer);
      this.cfReconnectTimer = null;
    }
  }

  public retryLastSession(): void {
    if (!this.activeSession) return;
    this.lastBrokerSwitchAt = Date.now();
    if (this.transportMode === 'p2p') {
      if (this.cfWs?.readyState === WebSocket.OPEN) {
        this.fallbackToRelay('手动切换 CF 专属房', '🟡 已切换至 CF 专属房间转发通道...');
      } else {
        this.fallbackToRelay('手动切换 MQTT', '🛰️ 已切换至 EMQX MQTT 兜底节点...');
      }
      return;
    }
    if (this.transportMode === 'cf') {
      const { role, roomCode, autoPair } = this.activeSession;
      this.teardownCfOnly();
      this.connectMqttRoom(role, roomCode, this.brokerIndex, Boolean(autoPair));
      return;
    }
    const nextBroker = getNextAutoBrokerIndex(this.brokerIndex);
    this.switchBroker(nextBroker);
  }

  /**
   * 统一会话启动入口：
   * 1. 优先连接 Cloudflare Workers + Durable Objects 专属 WebSocket 房间（RELAY_WS_URL / localStorage / ?relay=）；
   * 2. 通过 CF 专属 WebSocket 转发 WebRTC SDP/ICE 信令，优先建立 P2P DataChannel 直连；
   * 3. P2P 未通时由 CF 专属房间转发兜底；若 CF 专属房间未配置或不可达，优雅降级至公共 MQTT，确保不断联。
   */
  private startSession(role: 'host' | 'guest', code: string, brokerIdx: number, autoPair: boolean): void {
    this.brokerFailoverCount = 0;
    this.consecutiveReconnectFailures = 0;
    this.highLatencyStreak = 0;
    this.p2pFallbackLocked = false;
    this.cfEverConnected = false;
    this.cfReconnectAttempt = 0;
    this.brokerIndex = ((brokerIdx % MQTT_BROKERS.length) + MQTT_BROKERS.length) % MQTT_BROKERS.length;

    const relayUrl = getEffectiveRelayWsUrl();
    this.cfRelayUrl = relayUrl;
    if (isUsableRelayWsUrl(relayUrl)) {
      this.connectCfRoom(role, code, autoPair, false);
      return;
    }

    this.cfState = 'idle';
    this.recordDiagEvent(
      relayUrl
        ? 'CF 专属地址为占位域名，已优雅降级至公共 MQTT'
        : '已手动关闭 CF Relay，使用公共 MQTT 通道'
    );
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

  private fallbackToRelay(reason: string, toastMsg?: string, lockFallback = true): void {
    if (!this.activeSession) return;
    if (lockFallback) this.p2pFallbackLocked = true;
    this.recordDiagEvent(reason);
    this.teardownPeerOnly();
    const wasP2P = this.transportMode === 'p2p';

    if (this.cfWs?.readyState === WebSocket.OPEN) {
      this.transportMode = 'cf';
      this.rttSamples = [];
      const fallbackPhase = this.peerOnline
        ? 'connected'
        : this.activeSession.role === 'host' && this.autoPairDecided
          ? 'waiting'
          : this.status.phase;
      this.emitStatus({
        phase: fallbackPhase,
        reconnecting: false,
        channelType: 'cf',
        brokerLabel: 'CF 专属房',
        stageText: this.peerOnline
          ? `CF 专属房间转发通道已接管（${reason}）`
          : `CF 专属房间信令已就绪（${reason}）`,
        errorMessage: '',
      });
      this.sendCfPing();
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

    this.transportMode = 'mqtt';
    const broker = MQTT_BROKERS[this.brokerIndex];
    if (this.client?.connected) {
      this.rttSamples = [];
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
    this.connectMqttRoom(role, roomCode, 0, Boolean(autoPair));
  }

  private sendCfEnvelope(env: CfRoomEnvelope): boolean {
    if (this.cfWs?.readyState !== WebSocket.OPEN) return false;
    try {
      this.cfWs.send(JSON.stringify(env));
      return true;
    } catch {
      return false;
    }
  }

  private sendCfPing(): void {
    if (this.cfWs?.readyState !== WebSocket.OPEN) return;
    this.lastCfPingSentAt = Date.now();
    try {
      this.cfWs.send(JSON.stringify({ type: '__ping', t: this.lastCfPingSentAt }));
    } catch {
      // ignore send error
    }
  }

  private startCfHeartbeat(): void {
    this.stopCfHeartbeat();
    this.sendCfPing();
    this.cfHeartbeatTimer = window.setInterval(() => {
      if (this.cfWs?.readyState !== WebSocket.OPEN) return;
      this.sendCfPing();
    }, CF_HEARTBEAT_INTERVAL_MS);
  }

  private stopCfHeartbeat(): void {
    if (this.cfHeartbeatTimer !== null) {
      clearInterval(this.cfHeartbeatTimer);
      this.cfHeartbeatTimer = null;
    }
  }

  private teardownCfOnly(): void {
    this.stopCfHeartbeat();
    if (this.cfConnectTimer !== null) {
      clearTimeout(this.cfConnectTimer);
      this.cfConnectTimer = null;
    }
    if (this.cfReconnectTimer !== null) {
      clearTimeout(this.cfReconnectTimer);
      this.cfReconnectTimer = null;
    }
    if (this.cfWs) {
      const oldWs = this.cfWs;
      this.cfWs = null;
      oldWs.onopen = null;
      oldWs.onmessage = null;
      oldWs.onerror = null;
      oldWs.onclose = null;
      try {
        oldWs.close();
      } catch {
        // ignore
      }
    }
  }

  private scheduleCfReconnect(reason: string): void {
    if (!this.activeSession) return;
    const { role, roomCode, autoPair } = this.activeSession;
    if (this.cfReconnectTimer !== null) return;

    if (this.cfReconnectAttempt < CF_RECONNECT_BACKOFF_MS.length) {
      const delayMs = CF_RECONNECT_BACKOFF_MS[this.cfReconnectAttempt];
      this.cfReconnectAttempt += 1;
      const delaySec = Math.round(delayMs / 1000);
      this.recordDiagEvent(`CF 断线 (${reason})，${delaySec}s 后指数退避重连 (#${this.cfReconnectAttempt})`);
      if (this.transportMode !== 'p2p') {
        this.beginGrace(`🟠 重连中… CF 专属房 ${delaySec}s 后重连`);
        this.emitStatus({
          reconnecting: true,
          stageText: `🟠 CF 专属房间断开，${delaySec}s 后自动重连（第 ${this.cfReconnectAttempt}/${CF_RECONNECT_BACKOFF_MS.length} 次）...`,
        });
      }
      this.cfReconnectTimer = window.setTimeout(() => {
        this.cfReconnectTimer = null;
        if (!this.activeSession) return;
        this.connectCfRoom(role, roomCode, Boolean(autoPair), true);
      }, delayMs);
      return;
    }

    // 1s → 2s → 4s 三次指数退避均失败：若 P2P 仍活着则继续保活，否则优雅降级至公共 MQTT 保证不断联
    if (this.transportMode === 'p2p' && this.dataChannel?.readyState === 'open') {
      this.recordDiagEvent('CF 重连失败，保持现有 P2P 直连通道');
      return;
    }
    this.recordDiagEvent(`CF 指数退避重连耗尽 (${reason})，优雅降级至公共 MQTT`);
    this.callbacks.onAutoReconnectToast?.('🛰️ CF 专属房间暂不可达，已优雅切换公共 MQTT 备用通道...');
    this.teardownCfOnly();
    this.connectMqttRoom(role, roomCode, this.brokerIndex, Boolean(autoPair));
  }

  private connectCfRoom(
    role: 'host' | 'guest',
    code: string,
    autoPair: boolean,
    isReconnect: boolean
  ): void {
    const baseUrl = this.cfRelayUrl || getEffectiveRelayWsUrl();
    if (!isUsableRelayWsUrl(baseUrl) || typeof WebSocket === 'undefined') {
      this.connectMqttRoom(role, code, this.brokerIndex, autoPair);
      return;
    }

    // Stop any previous MQTT or CF socket without wiping active P2P during a CF signaling reconnect
    if (!isReconnect) {
      this.teardownClientOnly(false);
      this.teardownPeerOnly();
      this.teardownCfOnly();
      this.transportMode = 'cf';
      this.rttSamples = [];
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
        retryCount: 0,
        channelType: 'cf',
        brokerLabel: 'CF 专属房',
        stageText: autoPair
          ? `正在连接 CF 专属房间 ${code} 自动配对...`
          : `正在连接 CF 专属房间 ${code}...`,
        errorMessage: '',
        remoteName: prevEver ? this.status.remoteName : '',
        pingMs: null,
      });
    } else {
      this.teardownCfOnly();
      if (this.dataChannel?.readyState !== 'open') {
        this.transportMode = 'cf';
      }
    }

    this.cfState = 'connecting';
    this.cfRelayUrl = baseUrl;
    const wsUrl = buildCfRoomWsUrl(baseUrl, code, this.clientId);

    let ws: WebSocket;
    try {
      ws = new WebSocket(wsUrl);
    } catch {
      this.cfState = 'error';
      if (!this.cfEverConnected) {
        this.recordDiagEvent('CF WebSocket 初始化失败，优雅降级至公共 MQTT');
        this.connectMqttRoom(role, code, this.brokerIndex, autoPair);
      } else {
        this.scheduleCfReconnect('WebSocket 创建失败');
      }
      return;
    }

    this.cfWs = ws;
    let opened = false;

    this.cfConnectTimer = window.setTimeout(() => {
      this.cfConnectTimer = null;
      if (this.cfWs !== ws || opened) return;
      this.cfState = 'error';
      try {
        ws.close();
      } catch {
        // ignore
      }
      if (!this.cfEverConnected) {
        this.recordDiagEvent('CF 专属房间建连超时 (5s)，优雅降级至公共 MQTT');
        this.callbacks.onAutoReconnectToast?.('🛰️ CF 专属房间连接超时，已优雅切换公共 MQTT 通道...');
        this.teardownCfOnly();
        this.connectMqttRoom(role, code, this.brokerIndex, autoPair);
      } else {
        this.scheduleCfReconnect('建连超时');
      }
    }, CF_CONNECT_TIMEOUT_MS);

    ws.onopen = () => {
      if (this.cfWs !== ws || !this.activeSession) return;
      opened = true;
      this.cfEverConnected = true;
      this.cfReconnectAttempt = 0;
      this.cfState = 'connected';
      if (this.cfConnectTimer !== null) {
        clearTimeout(this.cfConnectTimer);
        this.cfConnectTimer = null;
      }
      if (this.cfReconnectTimer !== null) {
        clearTimeout(this.cfReconnectTimer);
        this.cfReconnectTimer = null;
      }
      if (this.dataChannel?.readyState !== 'open') {
        this.transportMode = 'cf';
      }
      this.recordDiagEvent(isReconnect ? 'CF 专属房间重连成功' : 'CF 专属房间已连接');
      this.startCfHeartbeat();
      // 立即广播 WebRTC 信令就绪，优先协商 P2P DataChannel
      this.announceWebRtcReady(true);

      const activeRole = this.activeSession.role;
      if (autoPair && !this.autoPairDecided) {
        this.sendCfEnvelope({ cfKind: 'presence_probe', from: this.clientId, sentAt: Date.now() });
        this.autoPairTimer = window.setTimeout(() => {
          if (this.cfWs !== ws || !this.activeSession || this.autoPairDecided) return;
          this.autoPairDecided = true;
          this.activeSession.role = 'host';
          this.publishHostPresence(code);
          this.publishLiteSnapshot(true);
          if (!this.peerOnline) {
            this.emitStatus({
              phase: 'waiting',
              role: 'host',
              channelType: this.transportMode === 'p2p' ? 'p2p' : 'cf',
              brokerLabel: this.transportMode === 'p2p' ? 'P2P 直连' : 'CF 专属房',
              stageText: `🏠 已进入 CF 专属小屋（${code}），等待伙伴自动配对...`,
              errorMessage: '',
            });
          }
        }, AUTO_PAIR_PROBE_MS);
        return;
      }

      if (this.peerOnline) {
        this.recoverFromGrace();
        if (activeRole === 'host') this.publishHostPresence(code);
        else this.publishGuestJoin(code);
        this.publishLiteSnapshot(true);
        this.send({ type: 'REQUEST_LITE_SNAPSHOT' }, { reliable: true, qos: 1 });
        this.flushUnackedEntries();
        this.callbacks.onResyncNeeded?.();
        return;
      }

      if (activeRole === 'host') {
        this.publishHostPresence(code);
        this.publishLiteSnapshot(true);
        this.emitStatus({
          phase: 'waiting',
          channelType: 'cf',
          brokerLabel: 'CF 专属房',
          stageText: `CF 专属房已上线 · 等待伙伴加入房间 ${code}`,
          errorMessage: '',
        });
      } else {
        this.sendCfEnvelope({ cfKind: 'presence_probe', from: this.clientId, sentAt: Date.now() });
        this.publishGuestJoin(code);
        this.publishLiteSnapshot(true);
        this.emitStatus({
          phase: 'connecting',
          channelType: 'cf',
          brokerLabel: 'CF 专属房',
          stageText: `CF 专属房已连通，正在同步房间 ${code} 状态...`,
          errorMessage: '',
        });
        this.guestJoinRetryTimer = window.setTimeout(() => {
          if (this.cfWs === ws && ws.readyState === WebSocket.OPEN && !this.peerOnline) {
            this.sendCfEnvelope({ cfKind: 'presence_probe', from: this.clientId, sentAt: Date.now() });
            this.publishGuestJoin(code);
          }
        }, 2000);
      }
    };

    ws.onmessage = (ev) => {
      if (this.cfWs !== ws || !this.activeSession) return;
      const raw = typeof ev.data === 'string' ? ev.data : '';
      if (!raw) return;
      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(raw) as Record<string, unknown>;
      } catch {
        return;
      }
      if (!parsed || typeof parsed !== 'object') return;

      // CF Workers 心跳响应 {"type":"__pong"}：实时计算并更新顶部状态胶囊 RTT
      if (parsed.type === '__pong') {
        const sentAt = typeof parsed.t === 'number' ? parsed.t : this.lastCfPingSentAt;
        const rawRtt = sentAt > 0 ? Date.now() - sentAt : 0;
        if (rawRtt >= 0 && rawRtt < 15000 && this.transportMode !== 'p2p') {
          this.rttSamples.push(rawRtt);
          if (this.rttSamples.length > RTT_SMOOTH_WINDOW) {
            this.rttSamples.shift();
          }
          const avgRtt = Math.max(
            1,
            Math.round(this.rttSamples.reduce((sum, v) => sum + v, 0) / this.rttSamples.length)
          );
          this.emitStatus({ pingMs: avgRtt });
        }
        return;
      }
      if (parsed.type === '__ping') {
        return;
      }

      const env = parsed as unknown as CfRoomEnvelope;
      if (!env.cfKind || env.from === this.clientId) return;
      const currentRole = this.activeSession.role;

      switch (env.cfKind) {
        case 'presence_probe': {
          if (currentRole === 'host' && this.autoPairDecided) {
            this.publishHostPresence(this.activeSession.roomCode);
            this.publishLiteSnapshot(true);
            this.announceWebRtcReady(false);
          }
          break;
        }
        case 'presence': {
          const text = JSON.stringify(env.payload);
          if (autoPair && !this.autoPairDecided) {
            this.handleAutoPairPresence(text);
          } else if (currentRole === 'guest') {
            this.handlePresenceMessage(text);
          } else if (autoPair && currentRole === 'host') {
            this.handleConcurrentHostPresence(text);
          }
          break;
        }
        case 'join': {
          if (currentRole === 'host') {
            this.handleGuestJoinMessage(JSON.stringify(env.payload));
            // 主动补发一次房主快照，确保 CF 房间无 retain 也能秒级同步
            this.publishHostPresence(this.activeSession.roomCode);
          }
          break;
        }
        case 'lite_snapshot': {
          this.handleLiteSnapshotMessage(JSON.stringify(env.payload));
          break;
        }
        case 'signal': {
          this.handleWebRtcSignalMessage(JSON.stringify(env.payload));
          break;
        }
        case 'packet': {
          this.handlePacketMessage(JSON.stringify(env.payload), currentRole);
          break;
        }
      }
    };

    ws.onerror = () => {
      if (this.cfWs !== ws || !this.activeSession) return;
      this.cfState = 'error';
      this.recordDiagEvent('CF WebSocket 发生连接错误');
    };

    ws.onclose = () => {
      if (this.cfWs !== ws || !this.activeSession) return;
      this.stopCfHeartbeat();
      if (this.cfConnectTimer !== null) {
        clearTimeout(this.cfConnectTimer);
        this.cfConnectTimer = null;
      }
      this.cfWs = null;
      this.cfState = 'disconnected';

      if (!this.cfEverConnected) {
        this.recordDiagEvent('CF 专属房间无法建立连接，优雅降级至公共 MQTT');
        this.callbacks.onAutoReconnectToast?.('🛰️ CF 专属房间暂不可达，已优雅切换公共 MQTT 通道...');
        this.connectMqttRoom(role, code, this.brokerIndex, autoPair);
        return;
      }

      this.scheduleCfReconnect('连接关闭');
    };
  }

  private publishSignal(msg: WebRtcSignalMessage): boolean {
    if (!this.activeSession) return false;
    if (this.cfWs?.readyState === WebSocket.OPEN) {
      return this.sendCfEnvelope({ cfKind: 'signal', from: this.clientId, payload: msg });
    }
    if (!this.client?.connected) return false;
    const prefix = buildRoomTopicPrefix(this.activeSession.roomCode);
    try {
      this.client.publish(`${prefix}/signal`, JSON.stringify(msg), { qos: 0, retain: false });
      return true;
    } catch {
      return false;
    }
  }

  /** 通过 CF 专属 WebSocket / MQTT 信令通道广播本端随机 clientId，触发双方按字典序自动协商 Offer/Answer */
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
      // 8s 内未能连通 WebRTC DataChannel：静默保持/回退 CF 专属房间或 MQTT 兜底通道，不弹窗阻断游戏
      this.fallbackToRelay('P2P 握手超时 (8s)', undefined, true);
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
      pc = new RTCPeerConnection({ iceServers: PEER_ICE_SERVERS });
    } catch {
      this.fallbackToRelay('WebRTC 初始化失败', undefined, true);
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
          this.fallbackToRelay('NAT 穿透受限', undefined, true);
        }
      }
    };

    pc.oniceconnectionstatechange = () => {
      if (this.peerConn !== pc || !this.activeSession) return;
      if (pc.iceConnectionState === 'failed' && this.dataChannel?.readyState !== 'open') {
        this.fallbackToRelay('ICE failed (需要 TURN 中继)', undefined, true);
      } else {
        this.emitStatus({});
      }
    };

    pc.ondatachannel = (ev) => {
      if (this.peerConn !== pc || !this.activeSession) return;
      this.bindDataChannel(ev.channel);
    };

    return pc;
  }

  /** 按本地随机 clientId 字典序自动确定主从：较大者主动发起 Offer */
  private maybeStartWebRtcHandshake(remoteId: string, force = false): void {
    if (!this.activeSession || !this.isSignalingConnected() || !isWebRTCSupported()) return;
    if (!remoteId || remoteId === this.clientId) return;
    if (this.p2pFallbackLocked && !force) return;
    if (this.dataChannel?.readyState === 'open' && this.p2pRemotePeerId === remoteId && !force) return;

    // 已有同对端正在协商中的连接且未强制重连，避免重复发 Offer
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
      // 字典序较小者作为 Answerer 等待对端 Offer，同时启动 8s 超时兜底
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
      const dc = pc.createDataChannel(P2P_DATA_CHANNEL_LABEL, { ordered: true });
      this.bindDataChannel(dc);
    } catch {
      this.fallbackToRelay('创建 DataChannel 失败', undefined, true);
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
          this.fallbackToRelay('WebRTC Offer 失败', undefined, true);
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
      // 收到对端上线或切后台恢复问候：允许重新协商一次 P2P
      this.p2pFallbackLocked = false;
      this.maybeStartWebRtcHandshake(msg.from, false);
      // 若对方字典序较小则主动回复一次 hello 确保双方都知道彼此 clientId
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
      // Glare 防护：如果我方 clientId 更大且已经在协商中，忽略来自较小端的 Offer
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
            this.fallbackToRelay('WebRTC Answer 失败', undefined, true);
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
            this.fallbackToRelay('WebRTC 远端应答异常', undefined, true);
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
      this.p2pFallbackLocked = false;
      this.transportMode = 'p2p';
      this.rttSamples = [];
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
          stageText: '原生 WebRTC P2P 直连已连通（低延迟模式）',
          errorMessage: '',
        });
        this.startHeartbeat();
        this.flushUnackedEntries();
      } else {
        this.markPeerConnected(role);
      }
      // DataChannel 开启或重连后立即测 P2P RTT 并交换最新状态快照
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
        this.fallbackToRelay('P2P DataChannel 握手失败', undefined, true);
      }
    };
  }

  private handleDataChannelDrop(reason: string): void {
    if (!this.activeSession) return;
    this.recordDiagEvent(reason);
    // 若 CF 专属房间仍在线，无缝回退由 CF 专属房间转发继续游玩，不弹窗不切回单人模式，并安排一次 P2P 重握手
    if (this.cfWs?.readyState === WebSocket.OPEN) {
      this.transportMode = 'cf';
      this.emitStatus({
        channelType: 'cf',
        brokerLabel: 'CF 专属房',
        stageText: `${reason}，已切回 CF 专属房间转发并准备重试 P2P`,
      });
      this.sendCfPing();
      this.scheduleP2PReconnect();
      return;
    }
    // 若 MQTT 仍在线，先无缝回退由 MQTT 兜底继续游玩，不弹窗不切回单人模式，并安排一次 P2P 重握手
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
      if (this.cfEverConnected && this.cfReconnectTimer === null) {
        this.scheduleCfReconnect(reason);
      }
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
    this.teardownCfOnly();
    this.teardownPeerOnly();
    this.transportMode = 'mqtt';
    this.mqttState = 'connecting';
    this.brokerIndex = ((brokerIdx % MQTT_BROKERS.length) + MQTT_BROKERS.length) % MQTT_BROKERS.length;
    this.rttSamples = [];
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
        : `正在连接 ${broker.label} 公共节点（${prefix}）...`,
      errorMessage: '',
      remoteName: prevEver ? this.status.remoteName : '',
      pingMs: null,
    });

    // If current broker fails to connect within 6.5s, seamlessly fail over to next allowed backup broker (skip manual-only overseas nodes)!
    this.brokerSwitchTimer = window.setTimeout(() => {
      if (!this.activeSession || this.activeSession.roomCode !== code || this.transportMode !== 'mqtt') return;
      if (this.client?.connected) return;
      const autoCount = getAutoFailoverBrokerIndices().length;
      if (this.brokerFailoverCount < autoCount - 1) {
        const nextIdx = getNextAutoBrokerIndex(this.brokerIndex);
        if (nextIdx !== this.brokerIndex) {
          this.brokerFailoverCount += 1;
          this.lastBrokerSwitchAt = Date.now();
          this.callbacks.onAutoReconnectToast?.(
            `🛰️ ${broker.label} 响应较慢，自动切换备用节点 ${MQTT_BROKERS[nextIdx].label}...`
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
      connectTimeout: 6000,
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
      this.consecutiveReconnectFailures = 0;
      this.highLatencyStreak = 0;
      if (this.brokerSwitchTimer !== null) {
        clearTimeout(this.brokerSwitchTimer);
        this.brokerSwitchTimer = null;
      }

      client.subscribe(`${prefix}/#`, { qos: 1 }, (err) => {
        if (err || this.client !== client || !this.activeSession) return;
        // 订阅成功后立即广播 WebRTC 信令就绪消息，触发双方一次性免暗号 P2P 握手
        this.announceWebRtcReady(true);
        const activeRole = this.activeSession.role;
        if (autoPair && !this.autoPairDecided) {
          // 探测 retain presence：若 900ms 内发现已有房主在线则自动作为访客加入，否则自动认领房主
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
          // Safety nudge if host presence hasn't arrived in 2s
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
        stageText: `🟠 重连中… ${broker.label} 离线，1.5s 后自动恢复`,
      });
    });

    client.on('close', () => {
      if (this.client !== client || !this.activeSession) return;
      this.mqttState = 'disconnected';
      this.recordDiagEvent(`MQTT disconnect (${broker.label})`);
      this.beginGrace(`🟠 重连中… ${broker.label} 连接中断`);
    });

    client.on('error', (err) => {
      if (this.client !== client || !this.activeSession || this.transportMode !== 'mqtt') return;
      this.mqttState = 'error';
      const detail = err instanceof Error ? err.message : String(err ?? '连接错误');
      this.recordDiagEvent(`MQTT error: ${detail.slice(0, 80)}`);
      const autoCount = getAutoFailoverBrokerIndices().length;
      if (!client.connected && this.brokerFailoverCount < autoCount - 1) {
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
          // 自动配对探测阶段：发现有效房主则立即切为访客加入
          this.handleAutoPairPresence(text);
          return;
        }
        if (currentRole === 'guest') {
          this.handlePresenceMessage(text);
        } else if (autoPair && currentRole === 'host') {
          // 并发建房冲突消解：clientId 字典序更大的一方主动降级为访客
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
    const state = this.hostStateProvider ? this.hostStateProvider() : null;
    const payload: HostPresencePayload = {
      online: true,
      hostClientId: this.clientId,
      roomCode: code,
      updatedAt: Date.now(),
      hostPlayer: state?.player,
      snapshot: state?.world,
    };
    if (this.cfWs?.readyState === WebSocket.OPEN) {
      this.sendCfEnvelope({ cfKind: 'presence', from: this.clientId, payload });
      return;
    }
    if (!this.client?.connected) return;
    const prefix = buildRoomTopicPrefix(code);
    this.client.publish(`${prefix}/presence`, JSON.stringify(payload), { qos: 1, retain: true });
  }

  private publishGuestJoin(roomCode: string): void {
    const payload: GuestJoinPayload = {
      senderClientId: this.clientId,
      joinedAt: Date.now(),
    };
    if (this.cfWs?.readyState === WebSocket.OPEN) {
      this.sendCfEnvelope({ cfKind: 'join', from: this.clientId, payload });
      return;
    }
    if (!this.client?.connected) return;
    const prefix = buildRoomTopicPrefix(roomCode);
    this.client.publish(`${prefix}/join`, JSON.stringify(payload), { qos: 0, retain: false });
  }

  private handlePresenceMessage(text: string): void {
    if (!text.trim()) {
      // Host cleared retained presence (closed tab / will message): 进入宽限期，房主 12s 内重新上线则无感恢复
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
      // 发现房主 clientId 后自动触发 WebRTC P2P 信令握手（字典序较大者发 Offer）
      this.maybeStartWebRtcHandshake(pres.hostClientId, false);

      if (isFirstOrNewHost) {
        this.markPeerConnected('guest');
        // Apply retained host snapshot immediately for sub-second sync!
        if (pres.hostPlayer) {
          this.callbacks.onPacket({ type: 'HELLO', player: pres.hostPlayer });
        }
        if (pres.snapshot && !this.snapshotReceivedForConn) {
          this.snapshotReceivedForConn = true;
          this.callbacks.onPacket({ type: 'WORLD_SNAPSHOT', world: pres.snapshot });
        }
        // Also ask host for any live unretained updates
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
      // 发现访客 clientId 后自动触发 WebRTC P2P 信令握手（字典序较大者发 Offer）
      this.maybeStartWebRtcHandshake(msg.senderClientId, false);
    } catch {
      // Ignore malformed join message
    }
  }

  private markPeerConnected(role: 'host' | 'guest', explicitReconnect?: boolean): void {
    const isReconnect = explicitReconnect ?? Boolean(this.activeSession?.hasEverConnected);
    this.clearGrace();
    this.peerOnline = true;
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
        stageText: `WebRTC P2P 直连已连通（低延迟模式）`,
        errorMessage: '',
      });
    } else if (this.transportMode === 'cf') {
      this.emitStatus({
        phase: 'connected',
        reconnecting: false,
        role,
        retryCount: 0,
        channelType: 'cf',
        brokerLabel: 'CF 专属房',
        stageText: `CF 专属房间实时通道已连通（15s 心跳保活中）`,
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
    if (!env || typeof env !== 'object' || env.s === this.clientId || !env.p) return;

    const packet = env.p;
    // 仅对端真实发来的包才算活动（不再把自己回环的包误当作对端心跳）
    this.lastActivityAt = Date.now();
    this.lastPeerMessageAt = Date.now();
    if (this.peerOnline) this.recoverFromGrace();

    // If partner wasn't marked online yet (e.g., joined simultaneously), mark connected on any valid packet!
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
        this.rttSamples.push(rawRtt);
        if (this.rttSamples.length > RTT_SMOOTH_WINDOW) {
          this.rttSamples.shift();
        }
        const avgRtt = Math.max(
          1,
          Math.round(this.rttSamples.reduce((sum, v) => sum + v, 0) / this.rttSamples.length)
        );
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
        // 对端长时间无任何包：进入 12s 宽限期（UI 仅显示「网络重连中」），期间主动探测
        const started = this.beginGrace('🟠 网络重连中… 正在等待伙伴响应');
        if (started && this.transportMode === 'cf' && this.cfWs?.readyState === WebSocket.OPEN && this.activeSession) {
          this.sendCfPing();
          if (this.activeSession.role === 'host') this.publishHostPresence(this.activeSession.roomCode);
          else this.publishGuestJoin(this.activeSession.roomCode);
        } else if (started && this.transportMode === 'mqtt' && this.client?.connected && this.activeSession) {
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

  private publishWire(env: WireEnvelope, qosOverride?: 0 | 1): boolean {
    if (!this.activeSession) return false;
    if (this.transportMode === 'p2p' && this.dataChannel?.readyState === 'open') {
      try {
        this.dataChannel.send(JSON.stringify(env));
        return true;
      } catch {
        return false;
      }
    }
    if (this.cfWs?.readyState === WebSocket.OPEN) {
      return this.sendCfEnvelope({ cfKind: 'packet', from: this.clientId, payload: env });
    }
    if (!this.client?.connected) return false;
    const prefix = buildRoomTopicPrefix(this.activeSession.roomCode);
    const qos = qosOverride ?? getPacketQos(env.p);
    try {
      this.client.publish(`${prefix}/packet`, JSON.stringify(env), { qos, retain: false });
      return true;
    } catch {
      return false;
    }
  }

  public send(packet: NetPacket, opts?: { reliable?: boolean; qos?: 0 | 1 }): void {
    const isQos0Realtime = QOS0_PACKET_TYPES.has(packet.type) && opts?.qos !== 1;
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
    this.teardownCfOnly();
    this.teardownPeerOnly();
    this.clearGrace();
    this.transportMode = 'none';
    this.cfState = 'idle';
    this.cfEverConnected = false;
    this.cfReconnectAttempt = 0;
    this.mqttState = 'idle';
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
