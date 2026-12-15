import Peer, { type DataConnection, type MediaConnection } from 'peerjs';
import type {
  CalendarEvent,
  ChatMessage,
  ChristmasMode,
  ConnectionStatus,
  EmoteId,
  FloorId,
  GomokuState,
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
  | { type: 'CAT_PET'; byName: string; at: number }
  | { type: 'STAR_WISH'; byName: string; wishText: string; at: number }
  | { type: 'PING'; sentAt: number }
  | { type: 'PONG'; sentAt: number };

export interface NetworkCallbacks {
  onStatusChange: (status: ConnectionStatus) => void;
  onPacket: (packet: NetPacket) => void;
  onRemoteStream: (stream: MediaStream) => void;
  onPeerConnected: (role: 'host' | 'guest') => void;
  onPeerDisconnected: () => void;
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
  private callbacks: NetworkCallbacks;

  public status: ConnectionStatus = {
    phase: 'solo',
    role: 'solo',
    roomCode: '',
    remoteName: '',
    remoteFloor: 1,
    errorMessage: '',
    pingMs: null,
  };

  constructor(callbacks: NetworkCallbacks) {
    this.callbacks = callbacks;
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

  public createRoom(customCode?: string): string {
    this.disconnect(true);
    const code = normalizeRoomCode(customCode || '') || generateRoomCode();
    const peerId = `${ROOM_PREFIX}${code}`;

    this.emitStatus({
      phase: 'creating',
      role: 'host',
      roomCode: code,
      errorMessage: '',
      remoteName: '',
      pingMs: null,
    });

    const peer = new Peer(peerId, {
      debug: 1,
      config: { iceServers: ICE_SERVERS },
    });
    this.peer = peer;

    peer.on('open', () => {
      this.emitStatus({ phase: 'waiting', errorMessage: '' });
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
      this.handlePeerError(err);
    });

    peer.on('disconnected', () => {
      if (this.status.phase !== 'solo' && this.status.phase !== 'connected') {
        this.emitStatus({
          phase: 'error',
          errorMessage: '信令服务器暂时断开，请点击重连或重试。',
        });
      }
    });

    return code;
  }

  public joinRoom(rawCode: string): void {
    const code = normalizeRoomCode(rawCode);
    if (!code) {
      this.emitStatus({ phase: 'error', errorMessage: '请输入有效的 4 位房间码' });
      return;
    }

    this.disconnect(true);
    const guestId = `${ROOM_PREFIX}G-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    const hostPeerId = `${ROOM_PREFIX}${code}`;

    this.emitStatus({
      phase: 'connecting',
      role: 'guest',
      roomCode: code,
      errorMessage: '',
      remoteName: '',
      pingMs: null,
    });

    const peer = new Peer(guestId, {
      debug: 1,
      config: { iceServers: ICE_SERVERS },
    });
    this.peer = peer;

    peer.on('open', () => {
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
      this.handlePeerError(err);
    });
  }

  private bindDataConnection(conn: DataConnection, role: 'host' | 'guest'): void {
    this.conn = conn;

    conn.on('open', () => {
      this.emitStatus({
        phase: 'connected',
        role,
        errorMessage: '',
      });
      this.startHeartbeat();
      this.callbacks.onPeerConnected(role);
    });

    conn.on('data', (raw) => {
      const packet = raw as NetPacket;
      if (!packet || typeof packet !== 'object' || !('type' in packet)) return;
      if (packet.type === 'PING') {
        this.send({ type: 'PONG', sentAt: packet.sentAt });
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
      this.conn = null;
      this.callbacks.onPeerDisconnected();
      if (this.status.role === 'host' && this.peer && !this.peer.destroyed) {
        this.emitStatus({
          phase: 'waiting',
          remoteName: '',
          pingMs: null,
          errorMessage: '',
        });
      } else if (this.status.phase !== 'solo') {
        this.emitStatus({
          phase: 'error',
          remoteName: '',
          pingMs: null,
          errorMessage: '与房主连接已断开，请重新加入房间。',
        });
      }
    });

    conn.on('error', (err) => {
      this.emitStatus({
        phase: 'error',
        errorMessage: `数据通道异常：${err.message || '连接中断'}`,
      });
    });
  }

  private handlePeerError(err: { type?: string; message?: string }): void {
    const map: Record<string, string> = {
      'unavailable-id': '该房间码已被占用，请更换房间码或随机生成。',
      'peer-unavailable': '未找到该房间，请确认房主已建房且房间码输入正确。',
      network: '无法连接到信令服务器，请检查网络后重试。',
      'server-error': 'PeerJS 公共信令服务暂时繁忙，请稍后重试。',
      'browser-incompatible': '当前浏览器不支持 WebRTC 点对点联机。',
    };
    const msg = (err.type && map[err.type]) || err.message || 'WebRTC 连接失败';
    this.emitStatus({ phase: 'error', errorMessage: msg });
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.pingTimer = window.setInterval(() => {
      if (this.conn?.open) {
        this.send({ type: 'PING', sentAt: Date.now() });
      }
    }, 3500);
  }

  private stopHeartbeat(): void {
    if (this.pingTimer !== null) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  public send(packet: NetPacket): void {
    if (this.conn && this.conn.open) {
      try {
        this.conn.send(packet);
      } catch {
        // Ignore transient send errors while closing
      }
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

  public disconnect(silent = false): void {
    this.stopHeartbeat();
    if (this.mediaCall) {
      this.mediaCall.close();
      this.mediaCall = null;
    }
    if (this.conn) {
      this.conn.close();
      this.conn = null;
    }
    if (this.peer) {
      this.peer.destroy();
      this.peer = null;
    }
    if (!silent) {
      this.emitStatus({
        phase: 'solo',
        role: 'solo',
        roomCode: '',
        remoteName: '',
        remoteFloor: 1,
        errorMessage: '',
        pingMs: null,
      });
      this.callbacks.onPeerDisconnected();
    }
  }
}
