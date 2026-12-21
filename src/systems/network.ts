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
import type { WordGameMsg } from './wordGame';
import type { WordSyncMsg } from './wordSync';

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

export const MQTT_BROKERS: Array<{ id: Exclude<ChannelType, 'unknown'>; label: string; url: string }> = [
  { id: 'emqx', label: 'EMQX 节点 (推荐)', url: 'wss://broker.emqx.io:8084/mqtt' },
  { id: 'hivemq', label: 'HiveMQ 备用节点', url: 'wss://broker.hivemq.com:8884/mqtt' },
  { id: 'mosquitto', label: 'Mosquitto 备用节点', url: 'wss://test.mosquitto.org:8081/mqtt' },
];

/** High-frequency real-time packets: always QoS 0 (no retransmission / no queue blocking) */
const QOS0_PACKET_TYPES = new Set<NetPacket['type']>([
  'PLAYER_STATE',
  'PING',
  'PONG',
  'ACK',
  'EMOTE',
  'PICTIONARY_PIXEL',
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
  | 'wordGame';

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
  | { type: 'WORD_GAME'; msg: WordGameMsg }
  | { type: 'WORD_SYNC'; msg: WordSyncMsg }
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
  'WORD_GAME',
  'WORD_SYNC',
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
      const { role, roomCode } = this.activeSession;
      this.connectMqttRoom(role, roomCode, safeIdx);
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
   * 发布 1v1 专属低频状态快照（retained topic + 实时包），用于切后台/重连后快速恢复。
   */
  public publishLiteSnapshot(force = false): void {
    if (!this.activeSession || !this.client?.connected) return;
    const now = Date.now();
    if (!force && now - this.lastLiteSnapshotAt < LITE_SNAPSHOT_MIN_INTERVAL_MS) return;
    const snap = this.buildLiteSnapshot();
    if (!snap) return;
    this.lastLiteSnapshotAt = now;
    const prefix = buildRoomTopicPrefix(this.activeSession.roomCode);
    try {
      this.client.publish(`${prefix}/snapshot/${this.activeSession.role}`, JSON.stringify(snap), {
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
   * 前台 / 网络恢复：立即静默重连并向对端拉取当前小游戏状态。
   * @param forceReconnect 网络恢复（online）时强制重建底层 socket，避免僵尸连接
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

    if (this.client && this.client.connected) {
      const zombie = this.peerOnline && (forceReconnect || silentMs > FOREGROUND_FORCE_RECONNECT_MS);
      if (zombie) {
        this.beginGrace('🟠 重连中… 正在静默恢复实时通道');
        try {
          this.client.reconnect();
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
      // 回到前台：自动广播最新低频快照并请求拉取对端快照
      this.publishLiteSnapshot(true);
      if (this.peerOnline) {
        this.publishWire({ s: this.clientId, p: { type: 'PING', sentAt: Date.now() } }, 0);
        this.send({ type: 'REQUEST_LITE_SNAPSHOT' }, { reliable: true, qos: 1 });
        this.callbacks.onResyncNeeded?.();
      }
      return;
    }

    if (this.peerOnline || this.activeSession.hasEverConnected) {
      this.beginGrace('🟠 重连中… 正在恢复连接');
    }
    if (!silent) {
      this.callbacks.onAutoReconnectToast?.(`🔄 正在自动重连房间 ${roomCode}...`);
    }
    if (this.client) {
      try {
        this.client.reconnect();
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

  public isConnected(): boolean {
    return this.status.phase === 'connected' && Boolean(this.client?.connected) && this.peerOnline;
  }

  /**
   * 「逻辑联机」：伙伴仍处于会话内（含网络抖动宽限期），即使 MQTT 短暂重连也为 true。
   * 小游戏中途不应因 isConnected() 短暂为 false 而切换单人 / AI 模式。
   */
  public isSessionLive(): boolean {
    return Boolean(this.activeSession) && this.peerOnline;
  }

  /** 是否处于「网络重连中」宽限期（保留联机态，等待恢复） */
  public isReconnecting(): boolean {
    return Boolean(this.activeSession) && (Boolean(this.status.reconnecting) || (this.peerOnline && !this.client?.connected));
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
    const broker = MQTT_BROKERS[this.brokerIndex];
    this.emitStatus({
      phase: 'connected',
      reconnecting: false,
      errorMessage: '',
      stageText: `${broker.label} 实时通道已恢复`,
    });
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
    // 若长时间无响应且冷却时间已过，自动尝试切换到备用 WSS 节点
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
    if (!this.activeSession) return false;
    const now = Date.now();
    if (now - this.lastBrokerSwitchAt < BROKER_SWITCH_COOLDOWN_MS) return false;
    this.lastBrokerSwitchAt = now;
    const prevBroker = MQTT_BROKERS[this.brokerIndex];
    const nextIdx = (this.brokerIndex + 1) % MQTT_BROKERS.length;
    const nextBroker = MQTT_BROKERS[nextIdx];
    this.consecutiveReconnectFailures = 0;
    this.highLatencyStreak = 0;
    this.brokerFailoverCount += 1;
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
  }

  public retryLastSession(): void {
    if (!this.activeSession) return;
    this.lastBrokerSwitchAt = Date.now();
    const nextBroker = (this.brokerIndex + 1) % MQTT_BROKERS.length;
    this.switchBroker(nextBroker);
  }

  /**
   * 固定 1v1 专属房间一键自动配对（无需手动输入房间号或选择房主/访客）
   * 优先使用 URL ?room= 参数，否则回退 DEFAULT_ROOM_CODE
   */
  public autoPairRoom(customCode?: string, brokerIdx = this.brokerIndex): string {
    const code = normalizeRoomCode(customCode || '') || getEffectiveRoomCode();
    this.brokerFailoverCount = 0;
    this.consecutiveReconnectFailures = 0;
    this.highLatencyStreak = 0;
    this.connectMqttRoom('host', code, brokerIdx, true);
    return code;
  }

  public createRoom(customCode?: string, brokerIdx = this.brokerIndex): string {
    const code = normalizeRoomCode(customCode || '') || getEffectiveRoomCode() || generateRoomCode();
    this.brokerFailoverCount = 0;
    this.consecutiveReconnectFailures = 0;
    this.highLatencyStreak = 0;
    this.connectMqttRoom('host', code, brokerIdx, false);
    return code;
  }

  public joinRoom(rawCode: string, brokerIdx = this.brokerIndex): void {
    const code = normalizeRoomCode(rawCode);
    if (!code) {
      this.emitStatus({
        phase: 'error',
        stageText: '房间码格式无效',
        errorMessage: '请输入有效的房间码或直接使用默认专属小屋',
      });
      return;
    }
    this.brokerFailoverCount = 0;
    this.consecutiveReconnectFailures = 0;
    this.highLatencyStreak = 0;
    this.connectMqttRoom('guest', code, brokerIdx, false);
  }

  private connectMqttRoom(role: 'host' | 'guest', code: string, brokerIdx: number, autoPair = false): void {
    const mqttLib = window.mqtt;
    if (!mqttLib || typeof mqttLib.connect !== 'function') {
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

    // If current broker fails to connect within 6.5s, seamlessly fail over to next backup broker!
    this.brokerSwitchTimer = window.setTimeout(() => {
      if (!this.activeSession || this.activeSession.roomCode !== code) return;
      if (this.client?.connected) return;
      if (this.brokerFailoverCount < MQTT_BROKERS.length - 1) {
        this.brokerFailoverCount += 1;
        this.lastBrokerSwitchAt = Date.now();
        const nextIdx = (this.brokerIndex + 1) % MQTT_BROKERS.length;
        this.callbacks.onAutoReconnectToast?.(
          `🛰️ ${broker.label} 响应较慢，自动切换备用节点 ${MQTT_BROKERS[nextIdx].label}...`
        );
        this.connectMqttRoom(role, code, nextIdx, autoPair);
      } else {
        this.emitStatus({
          phase: prevEver ? 'connected' : 'error',
          reconnecting: prevEver,
          stageText: prevEver ? `🟠 重连中… 公共节点暂不可达` : 'MQTT 节点连接超时',
          errorMessage: '无法连接公共 MQTT WebSocket 节点，请在弹窗内切换线路节点或检查网络后重试。',
        });
      }
    }, BROKER_CONNECT_TIMEOUT_MS);

    const client = mqttLib.connect(broker.url, {
      clientId: this.clientId,
      clean: true,
      keepalive: 15,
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
      this.consecutiveReconnectFailures = 0;
      this.highLatencyStreak = 0;
      if (this.brokerSwitchTimer !== null) {
        clearTimeout(this.brokerSwitchTimer);
        this.brokerSwitchTimer = null;
      }

      client.subscribe(`${prefix}/#`, { qos: 1 }, (err) => {
        if (err || this.client !== client || !this.activeSession) return;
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
      this.consecutiveReconnectFailures += 1;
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
      this.beginGrace(`🟠 重连中… ${broker.label} 离线`);
      this.emitStatus({
        reconnecting: true,
        stageText: `🟠 重连中… ${broker.label} 离线，1.5s 后自动恢复`,
      });
    });

    client.on('close', () => {
      if (this.client !== client || !this.activeSession) return;
      this.beginGrace(`🟠 重连中… ${broker.label} 连接中断`);
    });

    client.on('error', () => {
      if (this.client !== client || !this.activeSession) return;
      if (!client.connected && this.brokerFailoverCount < MQTT_BROKERS.length - 1) {
        this.clearTimers();
        this.brokerFailoverCount += 1;
        this.lastBrokerSwitchAt = Date.now();
        const nextIdx = (this.brokerIndex + 1) % MQTT_BROKERS.length;
        this.callbacks.onAutoReconnectToast?.(
          `🛰️ ${broker.label} 连接受阻，自动切换 ${MQTT_BROKERS[nextIdx].label}...`
        );
        this.connectMqttRoom(role, code, nextIdx, autoPair);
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
    if (!code || !this.client?.connected || this.activeSession?.role !== 'host') return;
    const prefix = buildRoomTopicPrefix(code);
    const state = this.hostStateProvider ? this.hostStateProvider() : null;
    const payload: HostPresencePayload = {
      online: true,
      hostClientId: this.clientId,
      roomCode: code,
      updatedAt: Date.now(),
      hostPlayer: state?.player,
      snapshot: state?.world,
    };
    this.client.publish(`${prefix}/presence`, JSON.stringify(payload), { qos: 1, retain: true });
  }

  private publishGuestJoin(roomCode: string): void {
    if (!this.client?.connected) return;
    const prefix = buildRoomTopicPrefix(roomCode);
    const payload: GuestJoinPayload = {
      senderClientId: this.clientId,
      joinedAt: Date.now(),
    };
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

      const isFirstOrNewHost = !this.peerOnline || this.remoteClientId !== pres.hostClientId;
      this.remoteClientId = pres.hostClientId;
      if (!isFirstOrNewHost) this.recoverFromGrace();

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

      const isReconnect = Boolean(this.activeSession?.hasEverConnected) && this.remoteClientId === msg.senderClientId;
      this.remoteClientId = msg.senderClientId;
      this.markPeerConnected('host', isReconnect);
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

    const broker = MQTT_BROKERS[this.brokerIndex];
    this.emitStatus({
      phase: 'connected',
      reconnecting: false,
      role,
      retryCount: 0,
      channelType: broker.id,
      brokerLabel: broker.label,
      stageText: `${broker.label} 实时通道已连通（15s 心跳保活中）`,
      errorMessage: '',
    });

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
    if (this.peerOnline) this.recoverFromGrace();

    // If partner wasn't marked online yet (e.g., joined simultaneously), mark connected on any valid packet!
    if (!this.peerOnline && packet.type !== 'ACK') {
      this.remoteClientId = env.s;
      this.markPeerConnected(role);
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
        if (rawRtt > HIGH_LATENCY_FAILOVER_MS) {
          this.highLatencyStreak += 1;
          if (this.highLatencyStreak >= HIGH_LATENCY_STREAK_LIMIT) {
            this.tryFailoverBroker(`延迟持续高于 1500ms (${avgRtt}ms)`);
          }
        } else {
          this.highLatencyStreak = 0;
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
        if (started && this.client?.connected && this.activeSession) {
          if (this.activeSession.role === 'host') this.publishHostPresence(this.activeSession.roomCode);
          else this.publishGuestJoin(this.activeSession.roomCode);
        }
      }
      if (!this.client?.connected) return;
      this.publishWire({ s: this.clientId, p: { type: 'PING', sentAt: Date.now() } });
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
      if (!this.client?.connected || !this.peerOnline || this.unackedMap.size === 0) return;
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
    if (!this.client?.connected || this.unackedMap.size === 0) return;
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
    if (!this.client?.connected || !this.activeSession) return false;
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

    if (this.client?.connected) {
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
    this.clearGrace();
    this.activeSession = null;
    this.peerOnline = false;
    this.remoteClientId = '';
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
