import Peer, { type DataConnection, type MediaConnection } from 'peerjs';
import type {
  CalendarEvent,
  ChannelType,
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
const HOST_KEEPALIVE_INTERVAL_MS = 18000;
const STALE_CONNECTION_MS = 16000;
const CONNECT_TIMEOUT_MS = 8000;
const SILENT_RETRY_INTERVAL_MS = 1500;
const MAX_CONNECT_RETRIES = 3;
const ACK_RETRY_INTERVAL_MS = 1200;
const ACK_MAX_RETRIES = 5;

const STUN_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:global.stun.twilio.com:3478' },
];

/**
 * Standard free OpenRelay / Metered TURN fallback nodes (UDP + TCP 443)
 * for symmetric NAT / cellular CGNAT / one-sided VPN traversal.
 */
const TURN_RELAY_SERVERS: RTCIceServer[] = [
  {
    urls: 'turn:openrelay.metered.ca:80',
    username: 'openrelayproject',
    credential: 'openrelayproject',
  },
  {
    urls: 'turn:openrelay.metered.ca:443',
    username: 'openrelayproject',
    credential: 'openrelayproject',
  },
  {
    urls: 'turn:openrelay.metered.ca:443?transport=tcp',
    username: 'openrelayproject',
    credential: 'openrelayproject',
  },
];

export function buildRtcConfig(policy: 'all' | 'relay'): RTCConfiguration {
  return {
    iceServers: policy === 'relay' ? TURN_RELAY_SERVERS : [...STUN_SERVERS, ...TURN_RELAY_SERVERS],
    iceTransportPolicy: policy,
    iceCandidatePoolSize: 6,
  };
}

export type NetPacket =
  | { type: 'HELLO'; player: PlayerState }
  | { type: 'PLAYER_STATE'; player: PlayerState }
  | { type: 'WORLD_SNAPSHOT'; world: WorldSyncState }
  | { type: 'REQUEST_SNAPSHOT' }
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
  | { type: 'CAT_PET'; byName: string; at: number; catLine?: string }
  | { type: 'STAR_WISH'; byName: string; wishText: string; at: number }
  | { type: 'PING'; sentAt: number }
  | { type: 'PONG'; sentAt: number }
  | { type: 'ACK'; seq: number };

interface ReliableEnvelope {
  __rel: {
    seq: number;
    payload: NetPacket;
  };
}

interface UnackedEntry {
  seq: number;
  packet: NetPacket;
  sentAt: number;
  retries: number;
}

const ACK_REQUIRED_TYPES = new Set<NetPacket['type']>([
  'HELLO',
  'WORLD_SNAPSHOT',
  'REQUEST_SNAPSHOT',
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
  'XMAS_TREE_CHEER',
  'STAR_WISH',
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
  onPeerConnected: (role: 'host' | 'guest', isReconnect: boolean) => void;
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

/**
 * Single source of truth for Host PeerJS ID:
 * ALWAYS canonical lowercase `villa-150-xxxx` with ZERO extra suffixes regardless of retry or relay mode!
 */
export function buildHostPeerId(rawCode: string): string {
  const code = normalizeRoomCode(rawCode);
  return `${ROOM_PREFIX}${code.toLowerCase()}`;
}

/** Pure exponential backoff helper (1s -> 2s -> 4s, capped at 6s). */
export function computeBackoffMs(attempt: number): number {
  const base = Math.min(6000, 1000 * Math.pow(2, Math.max(0, attempt - 1)));
  return base + Math.floor(Math.random() * 260);
}

export class VillaNetwork {
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private mediaCall: MediaConnection | null = null;
  private pingTimer: number | null = null;
  private hostKeepaliveTimer: number | null = null;
  private hostWatchdogTimer: number | null = null;
  private ackTimer: number | null = null;
  private connectTimeoutTimer: number | null = null;
  private retryDelayTimer: number | null = null;
  private snapshotVerifyTimer: number | null = null;
  private lastActivityAt = 0;
  private guestLookupRetries = 0;
  private callbacks: NetworkCallbacks;

  // Reliable delivery sequence + ACK retransmission buffer
  private nextSeq = 1;
  private unackedMap = new Map<number, UnackedEntry>();
  private receivedSeqs: number[] = [];
  private receivedSeqSet = new Set<number>();

  // Session memory for automatic lock-screen / foreground / drop recovery
  private activeSession: { role: 'host' | 'guest'; roomCode: string; hasEverConnected: boolean } | null = null;
  private signalingReconnectAttempts = 0;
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
    icePolicy: 'all',
    errorMessage: '',
    pingMs: null,
  };

  constructor(callbacks: NetworkCallbacks) {
    this.callbacks = callbacks;
    this.bindLifecycleRecovery();
    this.startAckRetransmitLoop();
    this.startHostKeepaliveLoop();
  }

  private startHostKeepaliveLoop(): void {
    if (this.hostKeepaliveTimer !== null) clearInterval(this.hostKeepaliveTimer);
    this.hostKeepaliveTimer = window.setInterval(() => {
      if (this.activeSession?.role !== 'host') return;
      if (!this.peer || this.peer.destroyed) {
        this.createRoom(this.activeSession.roomCode, 1, this.status.icePolicy);
        return;
      }
      if (this.peer.disconnected) {
        this.reclaimHostSignaling(this.peer, this.activeSession.roomCode, this.status.icePolicy);
      }
    }, HOST_KEEPALIVE_INTERVAL_MS);
  }

  private clearHostWatchdog(): void {
    if (this.hostWatchdogTimer !== null) {
      clearTimeout(this.hostWatchdogTimer);
      this.hostWatchdogTimer = null;
    }
  }

  /**
   * Host signaling keepalive + auto ID reclaim:
   * Immediately tries peer.reconnect(); if the original `villa-150-xxxx` ID was released
   * by the public signaling server, cleanly re-registers the EXACT SAME room code!
   */
  private reclaimHostSignaling(peer: Peer, roomCode: string, icePolicy: 'all' | 'relay'): void {
    if (!this.activeSession || this.activeSession.role !== 'host' || this.activeSession.roomCode !== roomCode) {
      return;
    }
    this.clearHostWatchdog();
    if (!peer.destroyed && peer.disconnected) {
      try {
        peer.reconnect();
      } catch {
        // Watchdog below will recreate cleanly
      }
    }
    this.hostWatchdogTimer = window.setTimeout(() => {
      this.hostWatchdogTimer = null;
      if (!this.activeSession || this.activeSession.role !== 'host' || this.activeSession.roomCode !== roomCode) {
        return;
      }
      if (!this.peer || this.peer.destroyed || this.peer.disconnected || !this.peer.open) {
        this.createRoom(roomCode, 1, icePolicy);
      }
    }, 2600);
  }

  private bindLifecycleRecovery(): void {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        this.attemptForegroundRecovery('切回前台');
      }
    });
    window.addEventListener('online', () => {
      this.attemptForegroundRecovery('网络已恢复');
    });
  }

  private attemptForegroundRecovery(reason: string): void {
    if (!this.activeSession) return;
    const { role, roomCode } = this.activeSession;

    // Check WebRTC ICE state directly when returning from lock screen / background
    const pc = this.getUnderlyingPeerConnection();
    const iceState = pc?.iceConnectionState;
    const channelHealthy =
      Boolean(this.conn?.open) &&
      iceState !== 'failed' &&
      iceState !== 'closed' &&
      Date.now() - this.lastActivityAt < STALE_CONNECTION_MS;

    if (channelHealthy) {
      // Immediately probe with heartbeat + refresh channel stats
      this.sendWire({ type: 'PING', sentAt: Date.now() });
      void this.probeChannelType();
      return;
    }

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
      this.joinRoom(roomCode, 1, this.status.icePolicy);
    } else if (role === 'host') {
      if (!this.peer || this.peer.destroyed) {
        this.callbacks.onAutoReconnectToast?.(`🔄 ${reason}，正在自动重新占坑房主房间 ${roomCode}...`);
        this.createRoom(roomCode, 1, this.status.icePolicy);
      } else if (this.peer.disconnected || !this.peer.open) {
        this.callbacks.onAutoReconnectToast?.(`🔄 ${reason}，正在恢复房间 ${roomCode} 信令保活...`);
        this.reclaimHostSignaling(this.peer, roomCode, this.status.icePolicy);
      } else if (!this.conn?.open) {
        this.conn = null;
        this.emitStatus({
          phase: 'waiting',
          channelType: 'unknown',
          stageText: `房间 ${roomCode}（${buildHostPeerId(roomCode)}）信令保活中，等待伙伴加入...`,
          errorMessage: '',
          pingMs: null,
        });
      }
    }
  }

  private getUnderlyingPeerConnection(): RTCPeerConnection | null {
    if (!this.conn) return null;
    const maybePc = (this.conn as unknown as { peerConnection?: RTCPeerConnection }).peerConnection;
    return maybePc ?? null;
  }

  /**
   * Inspects live RTCPeerConnection stats to accurately detect P2P direct vs TURN relay channel.
   */
  private async probeChannelType(): Promise<void> {
    const pc = this.getUnderlyingPeerConnection();
    if (!pc || typeof pc.getStats !== 'function') return;
    try {
      const stats = await pc.getStats();
      let activePair: { localCandidateId?: string; remoteCandidateId?: string; currentRoundTripTime?: number } | null =
        null;
      const candidates = new Map<string, { candidateType?: string; protocol?: string }>();

      stats.forEach((report) => {
        if (report.type === 'local-candidate' || report.type === 'remote-candidate') {
          candidates.set(report.id, {
            candidateType: report.candidateType,
            protocol: report.protocol,
          });
        } else if (report.type === 'candidate-pair') {
          if (report.state === 'succeeded' && (report.nominated || !activePair)) {
            activePair = report;
          }
        }
      });

      if (!activePair) return;
      const pair = activePair as { localCandidateId?: string; remoteCandidateId?: string; currentRoundTripTime?: number };
      const localC = pair.localCandidateId ? candidates.get(pair.localCandidateId) : null;
      const remoteC = pair.remoteCandidateId ? candidates.get(pair.remoteCandidateId) : null;
      const isRelay = localC?.candidateType === 'relay' || remoteC?.candidateType === 'relay';
      const nextType: ChannelType = isRelay ? 'relay' : 'p2p';
      const statsRtt =
        typeof pair.currentRoundTripTime === 'number' && pair.currentRoundTripTime > 0
          ? Math.round(pair.currentRoundTripTime * 1000)
          : this.status.pingMs;

      if (this.status.channelType !== nextType || (statsRtt !== null && this.status.pingMs === null)) {
        this.emitStatus({
          channelType: nextType,
          pingMs: statsRtt,
          stageText:
            nextType === 'relay'
              ? 'TURN 中继模式已接通（穿透 VPN/移动网 · 5s 心跳保活）'
              : 'P2P 直连模式已接通（低延迟 · 5s 心跳保活）',
        });
      }
    } catch {
      // Ignore stats probe errors on browsers with restricted RTCPeerConnection stats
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

  public getPendingAckCount(): number {
    return this.unackedMap.size;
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
    if (this.snapshotVerifyTimer !== null) {
      clearTimeout(this.snapshotVerifyTimer);
      this.snapshotVerifyTimer = null;
    }
  }

  /**
   * 8-second connection timeout: automatically switches candidate node policy
   * (Attempt 1: P2P+TURN auto -> Attempt 2: Forced TURN TCP/443 relay -> Attempt 3: Full pool retry)
   * using exponential backoff!
   */
  private armConnectTimeout(
    role: 'host' | 'guest',
    roomCode: string,
    attempt: number,
    policy: 'all' | 'relay'
  ): void {
    this.clearConnectTimers();
    this.connectTimeoutTimer = window.setTimeout(() => {
      if (role === 'host' && (this.status.phase === 'waiting' || this.status.phase === 'connected')) return;
      if (role === 'guest' && this.status.phase === 'connected') return;

      if (attempt < MAX_CONNECT_RETRIES) {
        const nextAttempt = attempt + 1;
        // Guest: Attempts 1 & 2 stay direct-first ('all'), Attempt 3 switches to TURN relay; Host keeps current policy & exact same Peer ID!
        const nextPolicy: 'all' | 'relay' =
          role === 'guest' && nextAttempt >= MAX_CONNECT_RETRIES ? 'relay' : policy;
        const delayMs = SILENT_RETRY_INTERVAL_MS;
        const switchNote =
          role === 'guest' && nextPolicy === 'relay'
            ? '直连超时，自动切换 TURN 中继重试'
            : '正在自动重试连接';

        this.emitStatus({
          phase: role === 'host' ? 'creating' : 'connecting',
          retryCount: nextAttempt,
          icePolicy: nextPolicy,
          stageText: `${switchNote}（第 ${nextAttempt}/${MAX_CONNECT_RETRIES} 次）...`,
          errorMessage: '',
        });

        this.retryDelayTimer = window.setTimeout(() => {
          if (!this.activeSession || this.activeSession.roomCode !== roomCode) return;
          if (role === 'host') {
            this.createRoom(roomCode, nextAttempt, nextPolicy);
          } else {
            this.joinRoom(roomCode, nextAttempt, nextPolicy);
          }
        }, delayMs);
      } else {
        this.teardownPeerOnly();
        this.emitStatus({
          phase: 'error',
          retryCount: attempt,
          channelType: 'unknown',
          stageText: '连接超时，已达最大自动重试次数',
          errorMessage:
            role === 'guest'
              ? `已尝试 P2P 与 TURN 中继共 ${MAX_CONNECT_RETRIES} 次仍未连上房间 ${roomCode}，请确认房主在线或点击「中继模式重连」。`
              : `连续 ${MAX_CONNECT_RETRIES} 次连接信令服务器超时，请检查网络或点击重试。`,
        });
      }
    }, CONNECT_TIMEOUT_MS);
  }

  public retryLastSession(forceRelay = false): void {
    if (!this.activeSession) return;
    const policy: 'all' | 'relay' = forceRelay ? 'relay' : 'all';
    if (this.activeSession.role === 'host') {
      this.createRoom(this.activeSession.roomCode, 1, policy);
    } else {
      this.joinRoom(this.activeSession.roomCode, 1, policy);
    }
  }

  public createRoom(customCode?: string, attempt = 1, icePolicy: 'all' | 'relay' = 'all'): string {
    this.teardownPeerOnly();
    const code = normalizeRoomCode(customCode || '') || generateRoomCode();
    const peerId = buildHostPeerId(code);
    const prevEver = this.activeSession?.roomCode === code ? this.activeSession.hasEverConnected : false;
    this.activeSession = { role: 'host', roomCode: code, hasEverConnected: prevEver };
    this.signalingReconnectAttempts = 0;

    this.emitStatus({
      phase: 'creating',
      role: 'host',
      roomCode: code,
      retryCount: attempt,
      channelType: 'unknown',
      icePolicy,
      stageText: `正在注册房间 ${code}（${peerId} · 第 ${attempt}/${MAX_CONNECT_RETRIES} 次）...`,
      errorMessage: '',
      remoteName: '',
      pingMs: null,
    });

    this.armConnectTimeout('host', code, attempt, icePolicy);

    const peer = new Peer(peerId, {
      debug: 1,
      config: buildRtcConfig(icePolicy),
    });
    this.peer = peer;

    peer.on('open', () => {
      this.clearConnectTimers();
      this.clearHostWatchdog();
      this.signalingReconnectAttempts = 0;
      this.emitStatus({
        phase: 'waiting',
        retryCount: 0,
        stageText: `房间 ${code} 已上线（${peerId} · ${icePolicy === 'relay' ? '中继模式' : '直连优先+TURN'}）· 等待伙伴加入`,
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
      this.handlePeerError(err, 'host', code, attempt, icePolicy);
    });

    peer.on('disconnected', () => {
      this.handleSignalingDisconnected(peer, 'host', code, icePolicy);
    });

    peer.on('close', () => {
      // If host socket closed unexpectedly while session is still active, re-claim the EXACT same room code!
      if (this.activeSession?.role === 'host' && this.activeSession.roomCode === code && this.peer === peer) {
        this.retryDelayTimer = window.setTimeout(() => {
          if (this.activeSession?.role === 'host' && this.activeSession.roomCode === code) {
            this.createRoom(code, 1, icePolicy);
          }
        }, SILENT_RETRY_INTERVAL_MS);
      }
    });

    return code;
  }

  public joinRoom(rawCode: string, attempt = 1, icePolicy: 'all' | 'relay' = 'all'): void {
    const code = normalizeRoomCode(rawCode);
    if (!code) {
      this.emitStatus({
        phase: 'error',
        stageText: '房间码格式无效',
        errorMessage: '请输入有效的 4 位房间码',
      });
      return;
    }

    this.teardownPeerOnly();
    const guestId = `${ROOM_PREFIX}g-${Math.random().toString(36).slice(2, 8)}`;
    const hostPeerId = buildHostPeerId(code);
    const prevEver = this.activeSession?.roomCode === code ? this.activeSession.hasEverConnected : false;
    this.activeSession = { role: 'guest', roomCode: code, hasEverConnected: prevEver };
    this.signalingReconnectAttempts = 0;
    this.guestLookupRetries = 0;

    this.emitStatus({
      phase: 'connecting',
      role: 'guest',
      roomCode: code,
      retryCount: attempt,
      channelType: 'unknown',
      icePolicy,
      stageText:
        icePolicy === 'relay'
          ? `正在通过中继模式寻找房间 ${code}（${hostPeerId} · 第 ${attempt}/${MAX_CONNECT_RETRIES} 次）...`
          : `正在连接房间 ${code}（${hostPeerId} · 第 ${attempt}/${MAX_CONNECT_RETRIES} 次）...`,
      errorMessage: '',
      remoteName: '',
      pingMs: null,
    });

    this.armConnectTimeout('guest', code, attempt, icePolicy);

    const peer = new Peer(guestId, {
      debug: 1,
      config: buildRtcConfig(icePolicy),
    });
    this.peer = peer;

    peer.on('open', () => {
      this.signalingReconnectAttempts = 0;
      this.emitStatus({
        phase: 'connecting',
        stageText:
          icePolicy === 'relay'
            ? `信令已连上，正在通过 TURN 中继握手房主 ${code}...`
            : `信令已连上，正在直连房主 ${code}（${hostPeerId}）...`,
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
      this.handlePeerError(err, 'guest', code, attempt, icePolicy);
    });

    peer.on('disconnected', () => {
      this.handleSignalingDisconnected(peer, 'guest', code, icePolicy);
    });
  }

  private handleSignalingDisconnected(
    peer: Peer,
    role: 'host' | 'guest',
    roomCode: string,
    icePolicy: 'all' | 'relay'
  ): void {
    if (!this.activeSession || this.peer !== peer || peer.destroyed) return;
    this.signalingReconnectAttempts += 1;

    if (role === 'host') {
      // Immediately attempt host signaling reconnect + 2.6s watchdog to re-claim `villa-150-xxxx`!
      this.emitStatus({
        stageText: `信令短暂波动，正在立即保活恢复房间 ${roomCode}...`,
      });
      this.reclaimHostSignaling(peer, roomCode, icePolicy);
      return;
    }

    const delay = computeBackoffMs(this.signalingReconnectAttempts);
    this.emitStatus({
      stageText: `信令服务器波动，${(delay / 1000).toFixed(1)}s 后自动重连...`,
    });

    this.retryDelayTimer = window.setTimeout(() => {
      if (!this.activeSession || this.peer !== peer) return;
      if (!peer.destroyed && peer.disconnected) {
        try {
          peer.reconnect();
          return;
        } catch {
          // Fall through to full recreate
        }
      }
      if (!this.conn?.open) {
        this.joinRoom(roomCode, 1, icePolicy);
      }
    }, delay);
  }

  private bindDataConnection(conn: DataConnection, role: 'host' | 'guest'): void {
    this.conn = conn;
    this.receivedSeqs = [];
    this.receivedSeqSet.clear();
    this.snapshotReceivedForConn = false;

    // Watch underlying RTCPeerConnection ICE failures early (don't wait forever!)
    const pc = this.getUnderlyingPeerConnection();
    if (pc) {
      pc.addEventListener('iceconnectionstatechange', () => {
        if (this.conn !== conn) return;
        const st = pc.iceConnectionState;
        if (st === 'connected' || st === 'completed') {
          void this.probeChannelType();
        } else if (st === 'failed' && this.activeSession && this.status.phase !== 'connected') {
          // Early ICE failure -> immediately fail over to TURN relay on guest!
          if (role === 'guest' && this.status.icePolicy !== 'relay') {
            const code = this.activeSession.roomCode;
            this.callbacks.onAutoReconnectToast?.('🛰️ P2P 穿透受阻，自动切换 TURN 中继模式重连...');
            this.joinRoom(code, Math.min(MAX_CONNECT_RETRIES, this.status.retryCount + 1), 'relay');
          }
        }
      });
    }

    conn.on('open', () => {
      this.clearConnectTimers();
      this.lastActivityAt = Date.now();
      const isReconnect = Boolean(this.activeSession?.hasEverConnected);
      if (this.activeSession) {
        this.activeSession.hasEverConnected = true;
      }

      this.emitStatus({
        phase: 'connected',
        role,
        retryCount: 0,
        channelType: this.status.icePolicy === 'relay' ? 'relay' : 'p2p',
        stageText:
          this.status.icePolicy === 'relay'
            ? '中继模式已连通（5s 心跳保活中）'
            : '通道已连通，正在检测 P2P / 中继类型...',
        errorMessage: '',
      });

      this.startHeartbeat();
      void this.probeChannelType();
      // Re-probe after 1.2s once ICE nomination finalizes
      window.setTimeout(() => void this.probeChannelType(), 1200);

      // Flush any unacknowledged critical state packets in strict seq order!
      this.flushUnackedEntries();
      this.callbacks.onPeerConnected(role, isReconnect);

      // Guest safety net: if full WORLD_SNAPSHOT hasn't arrived within 1.6s, explicitly request it!
      if (role === 'guest') {
        this.snapshotVerifyTimer = window.setTimeout(() => {
          if (this.conn === conn && conn.open && !this.snapshotReceivedForConn) {
            this.send({ type: 'REQUEST_SNAPSHOT' }, { reliable: true });
          }
        }, 1600);
      }
    });

    conn.on('data', (raw) => {
      this.lastActivityAt = Date.now();
      if (!raw || typeof raw !== 'object') return;

      // Unwrap reliable ACK-tracked envelope
      let packet: NetPacket;
      if ('__rel' in (raw as Record<string, unknown>)) {
        const env = raw as ReliableEnvelope;
        const seq = env.__rel.seq;
        // Immediately reply with ACK receipt!
        this.sendWire({ type: 'ACK', seq });
        // Deduplicate retransmitted sequence numbers so discrete moves never double-apply!
        if (this.receivedSeqSet.has(seq)) {
          return;
        }
        this.receivedSeqSet.add(seq);
        this.receivedSeqs.push(seq);
        if (this.receivedSeqs.length > 240) {
          const old = this.receivedSeqs.shift()!;
          this.receivedSeqSet.delete(old);
        }
        packet = env.__rel.payload;
      } else {
        packet = raw as NetPacket;
      }

      if (!packet || typeof packet !== 'object' || !('type' in packet)) return;

      if (packet.type === 'ACK') {
        this.unackedMap.delete(packet.seq);
        return;
      }
      if (packet.type === 'PING') {
        this.sendWire({ type: 'PONG', sentAt: packet.sentAt });
        return;
      }
      if (packet.type === 'PONG') {
        const rtt = Math.max(1, Math.round(Date.now() - packet.sentAt));
        this.emitStatus({ pingMs: rtt });
        void this.probeChannelType();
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
    });

    conn.on('close', () => {
      this.stopHeartbeat();
      if (this.conn === conn) {
        this.conn = null;
      }
      this.callbacks.onPeerDisconnected();
      if (!this.activeSession) return;

      const { role: sessionRole, roomCode } = this.activeSession;
      if (sessionRole === 'host' && this.peer && !this.peer.destroyed) {
        this.emitStatus({
          phase: 'waiting',
          remoteName: '',
          pingMs: null,
          channelType: 'unknown',
          stageText: `伙伴暂时掉线，房间 ${roomCode} 保持开启，重连后将自动同步全量进度`,
          errorMessage: '',
        });
      } else if (sessionRole === 'guest') {
        const delayMs = computeBackoffMs(1);
        this.emitStatus({
          phase: 'connecting',
          remoteName: '',
          pingMs: null,
          channelType: 'unknown',
          stageText: `连接断开，${(delayMs / 1000).toFixed(1)}s 后自动重连房间 ${roomCode} 并恢复进度...`,
          errorMessage: '',
        });
        this.callbacks.onAutoReconnectToast?.(`🔄 连接波动，正在自动重连房间 ${roomCode}...`);
        this.retryDelayTimer = window.setTimeout(() => {
          if (this.activeSession?.role === 'guest' && this.activeSession.roomCode === roomCode) {
            this.joinRoom(roomCode, 1, this.status.icePolicy);
          }
        }, delayMs);
      }
    });

    conn.on('error', (err) => {
      this.emitStatus({
        phase: 'error',
        channelType: 'unknown',
        stageText: '数据通道异常',
        errorMessage: `数据通道异常：${err.message || '连接中断'}`,
      });
    });
  }

  private handlePeerError(
    err: { type?: string; message?: string },
    role: 'host' | 'guest',
    roomCode: string,
    attempt: number,
    icePolicy: 'all' | 'relay'
  ): void {
    // 1. Guest `peer-unavailable`: silently auto-retry 3 times (1.5s interval) right on the open peer
    //    before reporting an error, so brief host signaling reconnects or join races seamlessly succeed!
    if (err.type === 'peer-unavailable' && role === 'guest' && this.activeSession?.roomCode === roomCode) {
      if (this.guestLookupRetries < MAX_CONNECT_RETRIES) {
        this.guestLookupRetries += 1;
        const retryIdx = this.guestLookupRetries;
        this.clearConnectTimers();
        this.emitStatus({
          phase: 'connecting',
          retryCount: retryIdx,
          stageText: `房主房间 ${roomCode} 尚未就绪，1.5s 后静默重试（第 ${retryIdx}/${MAX_CONNECT_RETRIES} 次）...`,
          errorMessage: '',
        });
        this.retryDelayTimer = window.setTimeout(() => {
          if (!this.activeSession || this.activeSession.roomCode !== roomCode) return;
          const hostPeerId = buildHostPeerId(roomCode);
          if (this.peer && !this.peer.destroyed && this.peer.open) {
            this.armConnectTimeout('guest', roomCode, Math.min(attempt, MAX_CONNECT_RETRIES), icePolicy);
            const conn = this.peer.connect(hostPeerId, { reliable: true });
            this.bindDataConnection(conn, 'guest');
          } else {
            this.joinRoom(roomCode, Math.min(MAX_CONNECT_RETRIES, attempt + 1), icePolicy);
          }
        }, SILENT_RETRY_INTERVAL_MS);
        return;
      }
    }

    // 2. Host `unavailable-id` during rapid reconnect/reclaim -> wait 1.5s for stale socket cleanup & retry
    if (err.type === 'unavailable-id' && role === 'host' && attempt < MAX_CONNECT_RETRIES && this.activeSession) {
      const nextAttempt = attempt + 1;
      this.clearConnectTimers();
      this.emitStatus({
        phase: 'creating',
        retryCount: nextAttempt,
        stageText: `原房间号 ${roomCode} 正在释放旧连接，1.5s 后自动重新占坑（第 ${nextAttempt}/${MAX_CONNECT_RETRIES} 次）...`,
        errorMessage: '',
      });
      this.retryDelayTimer = window.setTimeout(() => {
        if (this.activeSession?.role === 'host' && this.activeSession.roomCode === roomCode) {
          this.createRoom(roomCode, nextAttempt, icePolicy);
        }
      }, SILENT_RETRY_INTERVAL_MS);
      return;
    }

    // 3. Other transient signaling/network errors -> auto retry 3x at 1.5s interval
    const transientTypes = new Set(['network', 'server-error', 'socket-error', 'socket-closed', 'webrtc']);
    if (err.type && transientTypes.has(err.type) && attempt < MAX_CONNECT_RETRIES && this.activeSession) {
      const nextAttempt = attempt + 1;
      const nextPolicy: 'all' | 'relay' = err.type === 'webrtc' && role === 'guest' ? 'relay' : icePolicy;
      this.clearConnectTimers();
      this.emitStatus({
        phase: role === 'host' ? 'creating' : 'connecting',
        retryCount: nextAttempt,
        icePolicy: nextPolicy,
        stageText: `通道波动（${err.type}），1.5s 后第 ${nextAttempt}/${MAX_CONNECT_RETRIES} 次自动重试...`,
        errorMessage: '',
      });
      this.retryDelayTimer = window.setTimeout(() => {
        if (!this.activeSession || this.activeSession.roomCode !== roomCode) return;
        if (role === 'host') this.createRoom(roomCode, nextAttempt, nextPolicy);
        else this.joinRoom(roomCode, nextAttempt, nextPolicy);
      }, SILENT_RETRY_INTERVAL_MS);
      return;
    }

    this.clearConnectTimers();
    const map: Record<string, string> = {
      'unavailable-id': '该房间码已被占用，请更换房间码或随机生成。',
      'peer-unavailable': `已重试 ${MAX_CONNECT_RETRIES} 次仍未找到房间 ${roomCode}（${buildHostPeerId(roomCode)}），请确认房主页面处于打开状态且房间码正确。`,
      network: '无法连接到信令服务器，请检查网络或尝试中继模式重试。',
      'server-error': 'PeerJS 公共信令服务暂时繁忙，请稍后重试。',
      'browser-incompatible': '当前浏览器不支持 WebRTC 点对点联机。',
    };
    const msg = (err.type && map[err.type]) || err.message || 'WebRTC 连接失败';
    this.emitStatus({
      phase: 'error',
      channelType: 'unknown',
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
        this.stopHeartbeat();
        try {
          this.conn.close();
        } catch {
          // ignore
        }
        return;
      }
      this.sendWire({ type: 'PING', sentAt: Date.now() });
    }, HEARTBEAT_INTERVAL_MS);
  }

  private stopHeartbeat(): void {
    if (this.pingTimer !== null) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  /**
   * Periodic ACK retransmission loop: resends unacknowledged critical packets every 1.2s (up to 5x)
   * so packet drops NEVER stall Gomoku, Memory Cards, Wardrobe, or Crafting sync!
   */
  private startAckRetransmitLoop(): void {
    if (this.ackTimer !== null) clearInterval(this.ackTimer);
    this.ackTimer = window.setInterval(() => {
      if (!this.conn?.open || this.unackedMap.size === 0) return;
      const now = Date.now();
      for (const [seq, entry] of this.unackedMap.entries()) {
        if (now - entry.sentAt < ACK_RETRY_INTERVAL_MS) continue;
        if (entry.retries >= ACK_MAX_RETRIES) {
          this.unackedMap.delete(seq);
          continue;
        }
        entry.retries += 1;
        entry.sentAt = now;
        this.sendWire({ __rel: { seq: entry.seq, payload: entry.packet } });
      }
    }, 600);
  }

  private flushUnackedEntries(): void {
    if (!this.conn?.open || this.unackedMap.size === 0) return;
    const sorted = [...this.unackedMap.values()].sort((a, b) => a.seq - b.seq);
    const now = Date.now();
    for (const entry of sorted) {
      entry.sentAt = now;
      this.sendWire({ __rel: { seq: entry.seq, payload: entry.packet } });
    }
  }

  private sendWire(raw: NetPacket | ReliableEnvelope): boolean {
    if (this.conn && this.conn.open) {
      try {
        this.conn.send(raw);
        return true;
      } catch {
        return false;
      }
    }
    return false;
  }

  /**
   * Send a packet to peer. Critical discrete events automatically use seq + ACK retransmission;
   * callers can also explicitly pass `{ reliable: true }` (e.g. for costume change, crafting, floor change).
   */
  public send(packet: NetPacket, opts?: { reliable?: boolean }): void {
    const needAck = Boolean(opts?.reliable) || ACK_REQUIRED_TYPES.has(packet.type);
    if (!needAck) {
      this.sendWire(packet);
      return;
    }

    // Deduplicate older replaceable snapshots in unacked buffer so only newest state is tracked
    if (REPLACEABLE_SNAPSHOT_TYPES.has(packet.type)) {
      for (const [k, v] of this.unackedMap.entries()) {
        if (v.packet.type === packet.type) {
          this.unackedMap.delete(k);
        }
      }
    }

    const seq = this.nextSeq++;
    const entry: UnackedEntry = {
      seq,
      packet,
      sentAt: Date.now(),
      retries: 0,
    };
    this.unackedMap.set(seq, entry);
    if (this.unackedMap.size > 60) {
      const oldestKey = this.unackedMap.keys().next().value;
      if (oldestKey !== undefined) this.unackedMap.delete(oldestKey);
    }

    if (this.conn?.open) {
      this.sendWire({ __rel: { seq, payload: packet } });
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
    this.clearHostWatchdog();
    this.stopHeartbeat();
    if (this.mediaCall) {
      try {
        this.mediaCall.close();
      } catch {
        /* ignore */
      }
      this.mediaCall = null;
    }
    if (this.conn) {
      try {
        this.conn.close();
      } catch {
        /* ignore */
      }
      this.conn = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        /* ignore */
      }
      this.peer = null;
    }
  }

  public disconnect(silent = false): void {
    this.activeSession = null;
    this.unackedMap.clear();
    this.receivedSeqs = [];
    this.receivedSeqSet.clear();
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
        channelType: 'unknown',
        icePolicy: 'all',
        errorMessage: '',
        pingMs: null,
      });
      this.callbacks.onPeerDisconnected();
    }
  }
}
