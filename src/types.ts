export type FloorId = 1 | 2;
export type OutfitId = 'milo' | 'lin';
export type Dir8 = 'S' | 'SW' | 'W' | 'NW' | 'N' | 'NE' | 'E' | 'SE';
export type PoseState = 'idle' | 'walk' | 'sit' | 'sleep';
export type TimeOfDay = 'day' | 'dusk' | 'night';
export type WeatherType = 'clear' | 'rain' | 'snow';
export type HeldItem = 'none' | 'coffee' | 'cake';
export type EmoteId = 'heart' | 'happy' | 'coffee' | 'sleepy' | 'music';

export interface Vec2 {
  x: number; // world tile units (e.g., 0..24)
  y: number;
}

export interface PlayerState {
  id: string;
  name: string;
  outfit: OutfitId;
  floor: FloorId;
  x: number;
  y: number;
  dir: Dir8;
  pose: PoseState;
  walkPhase: number;
  seatId: string | null; // furniture seat slot id if sitting/sleeping
  heldItem: HeldItem;
  bubbleText: string;
  bubbleUntil: number;
  emote: EmoteId | null;
  emoteUntil: number;
}

export interface StickyNote {
  id: string;
  text: string;
  author: string;
  color: 'butter' | 'blush' | 'mint' | 'lavender';
  createdAt: number;
}

export interface Painting {
  id: string;
  title: string;
  author: string;
  createdAt: number;
  /** 32x32 flat array of hex colors or '' for paper cream */
  pixels: string[];
}

export interface TableItem {
  slotIndex: number;
  item: 'coffee' | 'cake';
  placedBy: string;
  placedAt: number;
}

export interface RadioState {
  rain: number; // 0..1
  fireplace: number; // 0..1
  pages: number; // 0..1
  masterMute: boolean;
  trackName: string | null;
  trackPlaying: boolean;
  sharedBy: string | null;
}

export interface GomokuState {
  board: number[]; // 225 cells (15x15): 0 empty, 1 black (host), 2 white (guest)
  turn: 1 | 2;
  winner: 0 | 1 | 2 | 3; // 3 = draw
  winLine: number[];
  lastMove: number;
}

export interface PictionaryState {
  phase: 'idle' | 'drawing' | 'round_end';
  drawerRole: 'host' | 'guest';
  drawerName: string;
  word: string; // masked to guesser when needed, or kept internally and masked in UI
  hint: string;
  startedAt: number;
  durationSec: number;
  pixels: string[]; // 1024 entries (32x32)
  winnerName: string | null;
  lastSavedId: string | null;
  scores: { host: number; guest: number };
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  timestamp: number;
  system?: boolean;
  celebration?: boolean;
}

export interface WorldSyncState {
  timeOfDay: TimeOfDay;
  weather: WeatherType;
  bedsideLamps: { left: boolean; right: boolean };
  tableItems: TableItem[];
  notes: StickyNote[];
  paintings: Painting[];
  radio: RadioState;
  gomoku: GomokuState;
  pictionary: PictionaryState;
  catLastPetAt: number;
}

export interface PersistedSave {
  version: number;
  nickname: string;
  outfit: OutfitId;
  timeOfDay: TimeOfDay;
  weather: WeatherType;
  bedsideLamps: { left: boolean; right: boolean };
  notes: StickyNote[];
  paintings: Painting[];
}

export type ConnectionPhase = 'solo' | 'creating' | 'waiting' | 'connecting' | 'connected' | 'error';

export interface ConnectionStatus {
  phase: ConnectionPhase;
  role: 'solo' | 'host' | 'guest';
  roomCode: string;
  remoteName: string;
  remoteFloor: FloorId;
  errorMessage: string;
  pingMs: number | null;
}

export type InteractionKind =
  | 'stairs_up'
  | 'stairs_down'
  | 'radio'
  | 'minigames'
  | 'coffee_maker'
  | 'cake_counter'
  | 'dining_table'
  | 'fridge'
  | 'window'
  | 'cat'
  | 'seat'
  | 'bed'
  | 'lamp_left'
  | 'lamp_right'
  | 'gallery_slot'
  | 'easel'
  | 'bookshelf';

export interface SeatSlot {
  id: string;
  kind: 'sit' | 'sleep';
  seatPos: Vec2;
  exitPos: Vec2; // Guaranteed walkable floor coordinate outside collision boxes!
  dir: Dir8;
  label: string;
  /** Optional vertical pixel offset when drawing sitting/sleeping sprite */
  drawOffsetY?: number;
  drawOffsetX?: number;
}

export interface FurnitureCollision {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface FurnitureInstance {
  id: string;
  floor: FloorId;
  spriteKey: string;
  label: string;
  /** Isometric tile anchor (bottom-center of footprint) */
  x: number;
  y: number;
  /** Scale multiplier on top of sprite natural size */
  scale?: number;
  flipX?: boolean;
  /** Extra sort offset in screen Y pixels for fine-tuned footY ordering */
  footYOffset?: number;
  /** Whether this tall piece triggers 0.35 alpha X-ray silhouette when character is behind it */
  occluder?: boolean;
  /** Collision boxes in tile coordinates */
  colliders?: FurnitureCollision[];
  /** Interactive behavior */
  interaction?: InteractionKind;
  interactionRadius?: number;
  /** For gallery_slot furniture */
  galleryIndex?: number;
  /** Seat / sleep slots */
  seats?: SeatSlot[];
  /** Optional foreground overlay sprite rendered with higher footY (e.g. double bed blanket!) */
  foregroundSpriteKey?: string;
  foregroundFootYBoost?: number;
  /** Optional light glow properties */
  lightKey?: 'left' | 'right' | 'always' | 'fireplace';
}
