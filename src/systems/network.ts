import Peer, { type DataConnection, type MediaConnection } from 'peerjs';
import type {
  CalendarEvent,
  ChatMessage,
  ChristmasMode,
  ConnectionStatus,
  EmoteId,
  FloorId,
  GomokuState,
  MemoryGameState,
  PictionaryState,
  PlayerState,
  RadioState,
  StickyNote,
  Painting,
  TableItem,
  TimeOfDay,
  WeatherType,
  WorldSyncState,
} from '../types';

export const ROOM_PREFIX = 'villa-150-';
const HEARTBEAT_INTERVAL_MS = 5000;
const STALE_CONNECTION_MS = 16000;
const CONNECT_TIMEOUT_MS = 10000;
const MAX_CONNECT_RETRIES = 3;

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:global.stun.twilio.com:3478' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

export type NetPacket =
  | { type: 'HELLO'; player: PlayerState }
  | { type: 'PLAYER_STATE'; player: PlayerState }
  | { type: 'WORLD_SNAPSHOT'; world: WorldSyncState }
  | { type: 'CHAT'; message: ChatMessage }
  | { type: 'EMOTE'; emote: EmoteId }
  | { type: 'ENV_UPDATE'; timeOfDay: TimeOfDay; weather: WeatherType; autoTimeOfDay: boolean }
  | { type: 'LAMPS_UPDATE'; bedsideLamps: { left: boolean; right: boolean } }
  | { type: 'TABLE_ITEMS'; tableItems: TableItem[] }
  | { type: 'NOTES_UPDATE'; notes: StickyNote[] }
  | { type: 'CALENDAR_UPDATE'; calendarEvents: CalendarEvent[]; christmasMode: ChristmasMode }
  | { type: 'PAINTINGS_UPDATE'; paintings: Painting[] }
  | { type: 'XMAS_TREE_CHEER'; byName: string }
  | { type: 'RADIO_UPDATE'; radio: RadioState }
  | { type: 'GOMOKU_UPDATE'; gomoku: GomokuState }
  | { type: 'PICTIONARY_UPDATE'; pictionary: PictionaryState }
  | { type: 'PICTIONARY_PIXEL'; index: number; color: string }
  | { type: 'MEMORY_UPDATE'; memory: MemoryGameState }
  | { type: 'CAT_PET'; byName: string; at: number }
  | { type: 'STAR_WISH'; byName: string; wishText: string; at: number }
  | { type: 'PING'; sentAt: number }
  | { type: 'PONG'; sentAt: number };

const CRITICAL_PACKET_TYPES = new Set<NetPacket['type']>([
  'WORLD_SNAPSHOT',
  'CHAT',
  'ENV_UPDATE',
  'LAMPS_UPDATE',
  'TABLE_ITEMS',
  'NOTES_UPDATE',
  'CALENDAR_UPDATE',
  'PAINTINGS_UPDATE',
  'RADIO_UPDATE',
  'GOMOKU_UPDATE',
  'PICTIONARY_UPDATE',
  'MEMORY_UPDATE',
]);

const REPLACEABLE_SNAPSHOT_TYPES = new Set<NetPacket['type']>([
  'WORLD_SNAPSHOT',
  'GOMOKU_UPDATE',
  'PICTIONARY_UPDATE',
  'MEMORY_UPDATE',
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
  onRemoteStream: (stream: MediaStream) => void;
  onPeerConnected: (role: 'host' | 'guest') => void;
  onPeerDisconnected: () => void;
  onAutoReconnectToast?: (msg: string) => void;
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
    .toUpperCase()
    .replace(/^VILLA-150-/i, '')
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
}

export class VillaNetwork {
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private mediaCall: MediaConnection | null = null;
  private pingTimer: number | null = null;
  private connectTimeoutTimer: number | null = null;
  private retryDelayTimer: number | null = null;
  private lastActivityAt = 0;
  private callbacks: NetworkCallbacks;

  // Ordered reliable queue for critical state sync packets during brief reconnects
  private pendingQueue: NetPacket[] = [];

  // Remember last active room so mobile foreground switch can seamlessly recover!
  private activeSession: { role: 'host' | 'guest'; roomCode: string } | null = null;
  private attemptCounter = 0;

  public status: ConnectionStatus = {
    phase: 'solo',
    role: 'solo',
    roomCode: '',
    remoteName: '',
    remoteFloor: 1,
    stageText: '',
    retryCount: 0,
    errorMessage: '',
    pingMs: null,
  };

  constructor(callbacks: NetworkCallbacks) {
    this.callbacks = callbacks;
    this.bindLifecycleRecovery();
  }

  private bindLifecycleRecovery(): void {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        this.attemptForegroundRecovery('回到前台');
      }
    });
    window.addEventListener('online', () => {
      this.attemptForegroundRecovery('网络已恢复');
    });
  }

  private attemptForegroundRecovery(reason: string): void {
    if (!this.activeSession) return;
    if (this.conn?.open && Date.now() - this.lastActivityAt < STALE_CONNECTION_MS) {
      // Send immediate keepalive ping to verify live channel
      this.sendRaw({ type: 'PING', sentAt: Date.now() });
      return;
    }

    const { role, roomCode } = this.activeSession;
    if (this.peer && !this.peer.destroyed && this.peer.disconnected) {
      try {
        this.peer.reconnect();
      } catch {
        // Fallback below
      }
    }

    if (role === 'guest') {
      if (this.status.phase === 'connecting') return;
      this.callbacks.onAutoReconnectToast?.(`🔄 ${reason}，正在自动重连房间 ${roomCode}...`);
      this.joinRoom(roomCode, 1);
    } else if (role === 'host') {
      if (!this.peer || this.peer.destroyed) {
        this.callbacks.onAutoReconnectToast?.(`🔄 ${reason}，正在自动恢复房主房间 ${roomCode}...`);
        this.createRoom(roomCode, 1);
      } else if (this.conn && !this.conn.open) {
        this.conn = null;
        this.emitStatus({
          phase: 'waiting',
          stageText: `房间 ${roomCode} 已恢复，等待伙伴重连...`,
          errorMessage: '',
          pingMs: null,
        });
      }
    }
  }

  private emitStatus(patch: Partial<ConnectionStatus>): void {
    this.status = { ...this.status, ...patch };
    this.callbacks.onStatusChange(this.status);
  }

  public isConnected(): boolean {
    return this.status.phase === 'connected' && Boolean(this.conn?.open);
  }

  public getRole(): 'solo' | 'host' | 'guest' {
    return this.status.role;
  }

  private clearConnectTimers(): void {
    if (this.connectTimeoutTimer !== null) {
      clearTimeout(this.connectTimeoutTimer);
      this.connectTimeoutTimer = null;
    }
    if (this.retryDelayTimer !== null) {
      clearTimeout(this.retryDelayTimer);
      this.retryDelayTimer = null;
    }
  }

  private armConnectTimeout(role: 'host' | 'guest', roomCode: string, attempt: number): void {
    this.clearConnectTimers();
    this.connectTimeoutTimer = window.setTimeout(() => {
      // If already waiting (for host) or connected, timeout is no longer relevant
      if (role === 'host' && (this.status.phase === 'waiting' || this.status.phase === 'connected')) return;
      if (role === 'guest' && this.status.phase === 'connected') return;

      if (attempt < MAX_CONNECT_RETRIES) {
        const nextAttempt = attempt + 1;
        this.emitStatus({
          phase: role === 'host' ? 'creating' : 'connecting',
          retryCount: nextAttempt,
          stageText: `连接超时（10s），正在第 ${nextAttempt}/${MAX_CONNECT_RETRIES} 次自动重试...`,
          errorMessage: '',
        });
        this.retryDelayTimer = window.setTimeout(() => {
          if (!this.activeSession || this.activeSession.roomCode !== roomCode) return;
          if (role === 'host') {
            this.createRoom(roomCode, nextAttempt);
          } else {
            this.joinRoom(roomCode, nextAttempt);
          }
        }, 900);
      } else {
        this.teardownPeerOnly();
        this.emitStatus({
          phase: 'error',
          retryCount: attempt,
          stageText: '连接超时，已达最大重试次数',
          errorMessage:
            role === 'guest'
              ? `连续 ${MAX_CONNECT_RETRIES} 次连接房间 ${roomCode} 超时，请确认房主在线或点击重试。`
              : `连续 ${MAX_CONNECT_RETRIES} 次连接信令服务器超时，请检查网络后点击重试。`,
        });
      }
    }, CONNECT_TIMEOUT_MS);
  }

  public retryLastSession(): void {
    if (!this.activeSession) return;
    if (this.activeSession.role === 'host') {
      this.createRoom(this.activeSession.roomCode, 1);
    } else {
      this.joinRoom(this.activeSession.roomCode, 1);
    }
  }

  public createRoom(customCode?: string, attempt = 1): string {
    this.teardownPeerOnly();
    const code = normalizeRoomCode(customCode || '') || generateRoomCode();
    const peerId = `${ROOM_PREFIX}${code}`;
    this.activeSession = { role: 'host', roomCode: code };
    this.attemptCounter = attempt;

    this.emitStatus({
      phase: 'creating',
      role: 'host',
      roomCode: code,
      retryCount: attempt,
      stageText: `正在连接信令服务器创建房间 ${code}（第 ${attempt}/${MAX_CONNECT_RETRIES} 次）...`,
      errorMessage: '',
      remoteName: '',
      pingMs: null,
    });

    this.armConnectTimeout('host', code, attempt);

    const peer = new Peer(peerId, {
      debug: 1,
      config: { iceServers: ICE_SERVERS },
    });
    this.peer = peer;

    peer.on('open', () => {
      this.clearConnectTimers();
      this.emitStatus({
        phase: 'waiting',
        retryCount: 0,
        stageText: `信令已就绪 · 等待伙伴输入 ${code} 加入`,
        errorMessage: '',
      });
    });

    peer.on('connection', (incoming) => {
      if (this.conn && this.conn.open) {
        this.conn.close();
      }
      this.bindDataConnection(incoming, 'host');
    });

    peer.on('call', (call) => {
      call.answer();
      call.on('stream', (remoteStream) => {
        this.callbacks.onRemoteStream(remoteStream);
      });
      this.mediaCall = call;
    });

    peer.on('error', (err) => {
      this.handlePeerError(err, 'host', code, attempt);
    });

    peer.on('disconnected', () => {
      if (!this.activeSession) return;
      if (!peer.destroyed) {
        this.emitStatus({
          stageText: '信令暂时波动，正在自动恢复信令连接...',
        });
        try {
          peer.reconnect();
        } catch {
          // Handled on foreground or retry
        }
      }
    });

    return code;
  }

  public joinRoom(rawCode: string, attempt = 1): void {
    const code = normalizeRoomCode(rawCode);
    if (!code) {
      this.emitStatus({ phase: 'error', stageText: '房间码格式无效', errorMessage: '请输入有效的 4 位房间码' });
      return;
    }

    this.teardownPeerOnly();
    const guestId = `${ROOM_PREFIX}G-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    const hostPeerId = `${ROOM_PREFIX}${code}`;
    this.activeSession = { role: 'guest', roomCode: code };
    this.attemptCounter = attempt;

    this.emitStatus({
      phase: 'connecting',
      role: 'guest',
      roomCode: code,
      retryCount: attempt,
      stageText: `正在连接信令服务器（第 ${attempt}/${MAX_CONNECT_RETRIES} 次）...`,
      errorMessage: '',
      remoteName: '',
      pingMs: null,
    });

    this.armConnectTimeout('guest', code, attempt);

    const peer = new Peer(guestId, {
      debug: 1,
      config: { iceServers: ICE_SERVERS },
    });
    this.peer = peer;

    peer.on('open', () => {
      this.emitStatus({
        phase: 'connecting',
        stageText: `信令已连上，正在与房主 ${code} 建立 P2P 通道（第 ${attempt}/${MAX_CONNECT_RETRIES} 次）...`,
      });
      const conn = peer.connect(hostPeerId, { reliable: true });
      this.bindDataConnection(conn, 'guest');
    });

    peer.on('call', (call) => {
      call.answer();
      call.on('stream', (remoteStream) => {
        this.callbacks.onRemoteStream(remoteStream);
      });
      this.mediaCall = call;
    });

    peer.on('error', (err) => {
      this.handlePeerError(err, 'guest', code, attempt);
    });
  }

  private bindDataConnection(conn: DataConnection, role: 'host' | 'guest'): void {
    this.conn = conn;

    conn.on('open', () => {
      this.clearConnectTimers();
      this.lastActivityAt = Date.now();
      this.emitStatus({
        phase: 'connected',
        role,
        retryCount: 0,
        stageText: 'P2P 直连稳定（5s 心跳保活中）',
        errorMessage: '',
      });
      this.startHeartbeat();
      this.flushPendingQueue();
      this.callbacks.onPeerConnected(role);
    });

    conn.on('data', (raw) => {
      this.lastActivityAt = Date.now();
      const packet = raw as NetPacket;
      if (!packet || typeof packet !== 'object' || !('type' in packet)) return;
      if (packet.type === 'PING') {
        this.sendRaw({ type: 'PONG', sentAt: packet.sentAt });
        return;
      }
      if (packet.type === 'PONG') {
        const rtt = Math.max(1, Math.round(Date.now() - packet.sentAt));
        this.emitStatus({ pingMs: rtt });
        return;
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
    });

    conn.on('close', () => {
      this.stopHeartbeat();
      if (this.conn === conn) {
        this.conn = null;
      }
      this.callbacks.onPeerDisconnected();
      if (!this.activeSession) return;

      if (this.status.role === 'host' && this.peer && !this.peer.destroyed) {
        this.emitStatus({
          phase: 'waiting',
          remoteName: '',
          pingMs: null,
          stageText: `伙伴已离线，房间 ${this.activeSession.roomCode} 保持开启等待重连`,
          errorMessage: '',
        });
      } else if (this.status.role === 'guest') {
        // Auto-retry once smoothly on unexpected drop before showing error
        const code = this.activeSession.roomCode;
        this.emitStatus({
          phase: 'connecting',
          remoteName: '',
          pingMs: null,
          stageText: `连接意外断开，正在自动重连房间 ${code}...`,
          errorMessage: '',
        });
        this.retryDelayTimer = window.setTimeout(() => {
          if (this.activeSession?.role === 'guest' && this.activeSession.roomCode === code) {
            this.joinRoom(code, 1);
          }
        }, 1200);
      }
    });

    conn.on('error', (err) => {
      this.emitStatus({
        phase: 'error',
        stageText: '数据通道异常',
        errorMessage: `数据通道异常：${err.message || '连接中断'}`,
      });
    });
  }

  private handlePeerError(
    err: { type?: string; message?: string },
    role: 'host' | 'guest',
    roomCode: string,
    attempt: number
  ): void {
    const transientTypes = new Set(['network', 'server-error', 'socket-error', 'socket-closed', 'webrtc']);
    if (err.type && transientTypes.has(err.type) && attempt < MAX_CONNECT_RETRIES && this.activeSession) {
      const nextAttempt = attempt + 1;
      this.clearConnectTimers();
      this.emitStatus({
        phase: role === 'host' ? 'creating' : 'connecting',
        retryCount: nextAttempt,
        stageText: `网络波动（${err.type}），正在第 ${nextAttempt}/${MAX_CONNECT_RETRIES} 次自动重试...`,
        errorMessage: '',
      });
      this.retryDelayTimer = window.setTimeout(() => {
        if (!this.activeSession || this.activeSession.roomCode !== roomCode) return;
        if (role === 'host') this.createRoom(roomCode, nextAttempt);
        else this.joinRoom(roomCode, nextAttempt);
      }, 1200);
      return;
    }

    this.clearConnectTimers();
    const map: Record<string, string> = {
      'unavailable-id': '该房间码已被占用，请更换房间码或随机生成。',
      'peer-unavailable': '未找到该房间，请确认房主已建房且房间码输入正确。',
      network: '无法连接到信令服务器，请检查网络后点击重试。',
      'server-error': 'PeerJS 公共信令服务暂时繁忙，请稍后重试。',
      'browser-incompatible': '当前浏览器不支持 WebRTC 点对点联机。',
    };
    const msg = (err.type && map[err.type]) || err.message || 'WebRTC 连接失败';
    this.emitStatus({
      phase: 'error',
      stageText: err.type ? `错误：${err.type}` : '连接失败',
      errorMessage: msg,
    });
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.lastActivityAt = Date.now();
    this.pingTimer = window.setInterval(() => {
      if (!this.conn?.open) return;
      const silentMs = Date.now() - this.lastActivityAt;
      if (silentMs > STALE_CONNECTION_MS) {
        // Peer stopped responding -> force recovery!
        this.stopHeartbeat();
        try {
          this.conn.close();
        } catch {
          // ignore
        }
        return;
      }
      this.sendRaw({ type: 'PING', sentAt: Date.now() });
    }, HEARTBEAT_INTERVAL_MS);
  }

  private stopHeartbeat(): void {
    if (this.pingTimer !== null) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private sendRaw(packet: NetPacket): boolean {
    if (this.conn && this.conn.open) {
      try {
        this.conn.send(packet);
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }

  private enqueuePacket(packet: NetPacket): void {
    if (REPLACEABLE_SNAPSHOT_TYPES.has(packet.type)) {
      this.pendingQueue = this.pendingQueue.filter((p) => p.type !== packet.type);
    }
    this.pendingQueue.push(packet);
    if (this.pendingQueue.length > 40) {
      this.pendingQueue.shift();
    }
  }

  private flushPendingQueue(): void {
    if (!this.conn?.open || this.pendingQueue.length === 0) return;
    const batch = this.pendingQueue.splice(0, this.pendingQueue.length);
    for (const pkt of batch) {
      if (!this.sendRaw(pkt)) {
        this.enqueuePacket(pkt);
        break;
      }
    }
  }

  public send(packet: NetPacket): void {
    if (this.sendRaw(packet)) {
      return;
    }
    // Buffer critical state/game packets while temporarily reconnecting so state never desyncs!
    if (this.activeSession && CRITICAL_PACKET_TYPES.has(packet.type)) {
      this.enqueuePacket(packet);
    }
  }

  public shareAudioStream(stream: MediaStream): boolean {
    if (!this.peer || !this.conn || !this.conn.open) return false;
    try {
      if (this.mediaCall) {
        this.mediaCall.close();
      }
      this.mediaCall = this.peer.call(this.conn.peer, stream);
      return true;
    } catch {
      return false;
    }
  }

  public updateRemoteFloor(floor: FloorId): void {
    if (this.status.remoteFloor !== floor) {
      this.emitStatus({ remoteFloor: floor });
    }
  }

  private teardownPeerOnly(): void {
    this.clearConnectTimers();
    this.stopHeartbeat();
    if (this.mediaCall) {
      try { this.mediaCall.close(); } catch { /* ignore */ }
      this.mediaCall = null;
    }
    if (this.conn) {
      try { this.conn.close(); } catch { /* ignore */ }
      this.conn = null;
    }
    if (this.peer) {
      try { this.peer.destroy(); } catch { /* ignore */ }
      this.peer = null;
    }
  }

  public disconnect(silent = false): void {
    this.activeSession = null;
    this.pendingQueue = [];
    this.teardownPeerOnly();
    if (!silent) {
      this.emitStatus({
        phase: 'solo',
        role: 'solo',
        roomCode: '',
        remoteName: '',
        remoteFloor: 1,
        stageText: '',
        retryCount: 0,
        errorMessage: '',
        pingMs: null,
      });
      this.callbacks.onPeerDisconnected();
    }
  }
}
