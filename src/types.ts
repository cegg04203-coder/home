import type { FoodId } from './data/foodCatalog';

/** 0 = B1 (地下室), 1 = 1F, 2 = 2F, 3 = 3F, 4 = 4F (现代健身房与悬挑阳台泳池), 'gameroom' = 像素游乐大厅(游戏室), 'yard' = 户外庭院, 'lake' = 户外湖畔栈桥, 'road' = 椰林海滨大道与车库 */
export type FloorId = 0 | 1 | 2 | 3 | 4 | 'yard' | 'lake' | 'road' | 'gameroom';

export type ScooterLiveryId = 'cream' | 'mint' | 'retro_red' | 'vivid_yellow' | 'ocean_blue';

export function formatFloorCode(floor: FloorId): string {
  if (floor === 'gameroom') return '游戏室';
  if (floor === 'yard') return '庭院';
  if (floor === 'lake') return '湖畔';
  if (floor === 'road') return '大道';
  return floor === 0 ? 'B1' : `${floor}F`;
}

export function getFloorOrder(floor: FloorId): number {
  if (floor === 'gameroom') return 4.5;
  if (floor === 'yard') return 0.5;
  if (floor === 'lake') return 0.25;
  if (floor === 'road') return 0.1;
  return floor;
}

export interface BottleLetter {
  id: string;
  text: string;
  foundBy: string;
  fromAi?: boolean;
  createdAt: number;
}

export type SeedType = 'sunflower' | 'tulip' | 'lavender' | 'holly';

export interface GardenPlotState {
  plotIndex: number; // 0..3
  seed: SeedType | null;
  stage: 0 | 1 | 2 | 3; // 0=种子, 1=发芽, 2=含苞, 3=盛开
  waterCount: number;
  plantedBy: string;
  updatedAt: number;
}
export type CharacterId = 'milo' | 'lin';
/** Backward-compatible alias */
export type OutfitId = CharacterId;
export type CostumeId =
  | 'casual_hoodie'
  | 'knit_cardigan'
  | 'preppy_academy'
  | 'cozy_pajamas'
  | 'holiday_coat'
  | 'white_bathrobe'
  | 'batik_shirt'
  | 'neo_chinese'
  | 'gym_sport'
  | 'retro_college'
  | 'yellow_raincoat'
  | 'kigurumi_pajama'
  | 'island_resort'
  | 'detective_trench'
  | 'ny_red_sweater'
  | 'ny_gold_festive'
  | 'cny_red_padded_jacket'
  | 'cny_gold_vest';

export type HatId =
  | 'none'
  | 'straw_hat'
  | 'beret'
  | 'baseball_cap'
  | 'beanie'
  | 'bucket_hat'
  | 'sport_headband'
  | 'bear_hood'
  | 'dino_hood'
  | 'ny_gold_hairpin'
  | 'cny_lion_hairclip';

export type TopId =
  | 'casual_hoodie'
  | 'knit_cardigan'
  | 'preppy_academy'
  | 'cozy_pajamas'
  | 'holiday_coat'
  | 'white_bathrobe'
  | 'batik_shirt'
  | 'neo_chinese'
  | 'gym_sport'
  | 'retro_college'
  | 'yellow_raincoat'
  | 'kigurumi_pajama'
  | 'island_resort'
  | 'detective_trench'
  | 'ny_red_sweater'
  | 'ny_gold_festive'
  | 'cny_red_padded_jacket'
  | 'cny_gold_vest';

export type BottomId =
  | 'denim_jeans'
  | 'warm_chinos'
  | 'plaid_trousers'
  | 'pajama_pants'
  | 'charcoal_pants'
  | 'bathrobe_hem'
  | 'espresso_slacks'
  | 'ink_wide_pants'
  | 'gym_shorts'
  | 'khaki_straight'
  | 'kigurumi_legs'
  | 'cream_beach_shorts'
  | 'trench_slacks';

export type ShoesId =
  | 'nike_dunk_panda'
  | 'nike_aj1_chicago'
  | 'nike_p6000_silver'
  | 'nike_alphafly_volt'
  | 'nike_af1_white'
  | 'canvas_bw'
  | 'cream_slippers'
  | 'sport_sandals'
  | 'brown_chelsea'
  | 'dark_martens';

export interface OutfitParts {
  hat: HatId;
  top: TopId;
  bottom: BottomId;
  shoes: ShoesId;
}

export type ChristmasMode = 'auto' | 'on' | 'off' | 'eve' | 'day';
export type HeadAccessory = 'none' | 'santa_hat' | 'reindeer_antlers';

export interface ChristmasWishCard {
  id: string;
  author: string;
  /** Base64-sealed wish content kept folded until 12/25 Christmas Day unwrapping */
  sealedText: string;
  createdAt: number;
  openedBy?: string;
  openedAt?: number;
}

export type Dir8 = 'S' | 'SW' | 'W' | 'NW' | 'N' | 'NE' | 'E' | 'SE';
export type PoseState = 'idle' | 'walk' | 'sit' | 'sleep';
export type TimeOfDay = 'day' | 'dusk' | 'night';
export type WeatherType = 'clear' | 'rain' | 'snow';
export type HeldItem = 'none' | FoodId;
export type EmoteId = 'heart' | 'happy' | 'coffee' | 'sleepy' | 'music';

export interface Vec2 {
  x: number; // world tile units (e.g., 0..24)
  y: number;
}

export interface PlayerState {
  id: string;
  name: string;
  /** Person identity / hairstyle (decoupled from clothing!) */
  outfit: CharacterId;
  /** Selected clothing outfit layered onto the character */
  costume: CostumeId;
  /** Mix-and-match parts (hat / top / bottom / shoes); falls back to costume defaults when absent */
  outfitParts?: OutfitParts;
  /** Optional festive Santa hat accessory layered gently on top of original hair */
  festiveHat: boolean;
  /** Head accessory: none / Santa hat / Christmas Day unlocked reindeer antlers */
  headAccessory?: HeadAccessory;
  /** Whether sleeping player is tucked under the 2F double bed quilt (default true) */
  blanketCovered?: boolean;
  /** Whether player is currently wading/swimming in the 4F rooftop pool */
  inPool?: boolean;
  /** Whether player is currently soaking inside the 4F hinoki bathtub */
  inBath?: boolean;
  /** Whether player is wearing the 4F spa white bathrobe (auto-restored when leaving 4F) */
  wearingBathrobe?: boolean;
  /** Active 4F gym workout animation end timestamp (ms) */
  workoutUntil?: number;
  /** Active 4F gym workout exercise kind */
  workoutKind?: 'squat' | 'dumbbell' | 'pullup' | 'treadmill' | 'kettlebell' | 'yoga';
  /** Selected pixel scooter livery color synced across peers */
  scooterLivery?: ScooterLiveryId;
  floor: FloorId;
  x: number;
  y: number;
  dir: Dir8;
  pose: PoseState;
  walkPhase: number;
  seatId: string | null;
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

export interface PolaroidPhoto {
  id: string;
  /** Lightweight compressed JPEG data URL (<= 35KB) */
  imageDataUrl: string;
  /** Formatted YYYY.MM.DD */
  dateStr: string;
  /** Auto-detected room or window scene name */
  location: string;
  /** Player nickname who captured the photo */
  author: string;
  /** Optional short commemorative caption */
  note: string;
  createdAt: number;
}

export interface CalendarEvent {
  id: string;
  dateKey: string; // YYYY-MM-DD
  title: string;
  author: string;
  tag: 'date' | 'anniversary' | 'holiday' | 'note';
  createdAt: number;
}

export interface TableItem {
  slotIndex: number; // 0 = NW seat, 1 = Center shared, 2 = SE seat
  item: FoodId;
  bitesLeft: number; // 3 = full, 2 = half, 1 = last bite, 0 = empty plate
  placedBy: string;
  placedAt: number;
}

export interface RadioState {
  rain: number; // 0..1
  fireplace: number; // 0..1
  pages: number; // 0..1
  xmasMusicBox?: number; // 0..1 festive synthesized Web Audio music box
  masterMute: boolean;
  trackName: string | null;
  trackPlaying: boolean;
  sharedBy: string | null;
}

export interface GomokuState {
  board: number[]; // 225 cells (15x15): 0 empty, 1 black (first), 2 white (second)
  turn: 1 | 2;
  blackRole: 'host' | 'guest';
  round: number;
  winner: 0 | 1 | 2 | 3;
  winLine: number[];
  lastMove: number;
}

export interface PictionaryState {
  phase: 'idle' | 'drawing' | 'round_end';
  round: number;
  drawerRole: 'host' | 'guest';
  drawerName: string;
  word: string;
  synonyms: string[];
  hint: string;
  extraHint: string;
  startedAt: number;
  durationSec: number;
  pixels: string[]; // 1024 entries (32x32)
  winnerName: string | null;
  matchedByAi?: boolean;
  lastSavedId: string | null;
  scores: { host: number; guest: number };
}

export interface MemoryCardItem {
  uid: number;
  pairKey: string;
  icon: string;
  name: string;
  nameId?: string;
  accent: string;
  flipped: boolean;
  matched: boolean;
  matchedAt?: number;
  matchedBy?: 'host' | 'guest' | 'solo';
}

export type MemoryGridSize = '4x6' | '5x6' | '6x6';
export type MemoryThemeId =
  | 'chinese_culture'
  | 'indonesian_culture'
  | 'bakery'
  | 'pets'
  | 'botanical'
  | 'villa'
  | 'camping'
  | 'gym'
  | 'desserts'
  | 'nature';

export interface MemoryGameState {
  theme: MemoryThemeId;
  gridSize: MemoryGridSize;
  turnMode: 'bonus_turn' | 'alternate';
  phase: 'playing' | 'finished';
  cards: MemoryCardItem[];
  revealedIndices: number[]; // 0..2 currently checking
  turnRole: 'host' | 'guest';
  scores: { host: number; guest: number };
  combo: number;
  maxCombo: number;
  moves: number;
  lastMatchedName: string;
  lastMatchedIcon?: string;
  lastMatchedAt: number;
  lockUntil: number;
  round: number;
  /** 单调递增的翻牌/状态序号，用于联机有序回放 */
  flipSeq?: number;
  /** 本回合未配对而被扣回的两张牌索引，供对端至少展示 900ms 回看窗口 */
  lastMismatchIndices?: number[];
}

export type TurtleSoupVerdict = 'yes' | 'no' | 'irrelevant' | 'close';

export interface TurtleSoupQA {
  id: string;
  asker: string;
  question: string;
  verdict: TurtleSoupVerdict;
  reply: string;
  fromAi: boolean;
  createdAt: number;
}

export interface TurtleSoupState {
  puzzleId: string;
  puzzleIdx: number;
  hintsRevealed: number; // 0..3
  truthRevealed: boolean;
  revealedBy?: string;
  qaList: TurtleSoupQA[];
  round: number;
}

export interface MastermindGuess {
  guess: number[]; // 4 distinct color indices 0..5
  exact: number; // 🟢 right color & right position
  misplaced: number; // 🟡 right color & wrong position
  byName: string;
  createdAt: number;
}

export interface MastermindRaceEntry {
  finished: boolean;
  won: boolean;
  steps: number;
  elapsedMs: number;
  guesses: MastermindGuess[];
  finishedAt?: number;
  /** Real-time in-progress 4-color draft synced for finished opponent spectating */
  currentDraft?: Array<number | null>;
}

export interface MastermindState {
  mode: 'coop' | 'versus' | 'race';
  phase: 'setting_secret' | 'playing' | 'won' | 'lost';
  setterRole: 'host' | 'guest';
  setterName: string;
  secret: number[]; // 4 color indices 0..5
  maxAttempts: number; // 8
  guesses: MastermindGuess[];
  round: number;
  winnerName?: string;
  startedAt?: number;
  raceProgress?: {
    host?: MastermindRaceEntry;
    guest?: MastermindRaceEntry;
  };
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

export type PigAccessory = 'none' | 'bowtie' | 'xmas_scarf' | 'flower';
export type PigPose = 'idle' | 'walk' | 'sleep' | 'eat' | 'roll' | 'sniff' | 'bath';

export interface PigletState {
  name: string;
  floor: FloorId;
  x: number;
  y: number;
  dir: 'left' | 'right';
  pose: PigPose;
  poseUntil: number;
  hunger: number; // 0..100
  affection: number; // 0..1000
  dirty: boolean;
  followingPlayer: boolean;
  isSleeping: boolean;
  hasBlanket: boolean;
  sleepTarget: 'pen' | 'bedside';
  accessory: PigAccessory;
  bubbleText: string;
  bubbleUntil: number;
  sniffSpot: { floor: FloorId; x: number; y: number; active: boolean } | null;
  treasures: Record<string, number>;
  lastUpdatedAt: number;
}

export type TreeFoliageStyle = 'classic_green' | 'snowy_pine' | 'dreamy_pink' | 'amber_gold';
export type TreeTopperStyle = 'gold_star' | 'crystal_snowflake' | 'piglet_topper' | 'cat_topper';
export type TreeLightMode = 'warm_steady' | 'rainbow_twinkle' | 'music_pulse';
export type TreeOrnamentId =
  | 'red_ball'
  | 'gold_ball'
  | 'candy_cane'
  | 'gingerbread'
  | 'gold_bell'
  | 'red_bow'
  | 'stocking'
  | 'pinecone'
  | 'mini_pig'
  | 'cat_face'
  | 'strawberry_cake'
  | 'firefly_jar'
  | 'vinyl'
  | 'snowman';
export type TreeBaseItemId = 'cranberry_gift' | 'cream_gift' | 'gold_gift' | 'mini_train';

export interface ChristmasTreeConfig {
  foliage: TreeFoliageStyle;
  topper: TreeTopperStyle;
  lights: TreeLightMode;
  ornaments: Array<TreeOrnamentId | null>; // 14 canopy slots
  baseItems: TreeBaseItemId[]; // max 3 items
  plaqueText: string;
}

export interface WorldSyncState {
  timeOfDay: TimeOfDay;
  autoTimeOfDay: boolean;
  weather: WeatherType;
  bedsideLamps: { left: boolean; right: boolean };
  tableItems: TableItem[];
  notes: StickyNote[];
  calendarEvents: CalendarEvent[];
  christmasMode: ChristmasMode;
  paintings: Painting[];
  polaroids: PolaroidPhoto[];
  radio: RadioState;
  gomoku: GomokuState;
  pictionary: PictionaryState;
  memory: MemoryGameState;
  turtleSoup: TurtleSoupState;
  mastermind: MastermindState;
  gardenPlots: GardenPlotState[];
  harvestedBouquets: Record<SeedType, number>;
  picnicItems: TableItem[];
  bottleLetters: BottleLetter[];
  fishCaught: Record<string, number>;
  fishRecords: Record<string, { count: number; maxCm: number }>;
  wishCards: ChristmasWishCard[];
  christmasGiftClaimedBy: string[];
  xmasTreeMusicPlaying?: boolean;
  treeConfig: ChristmasTreeConfig;
  piglet: PigletState;
  catLastPetAt: number;
  lastWishAt: number;
}

export interface PersistedSave {
  version: number;
  updatedAt?: number;
  nickname: string;
  outfit: CharacterId;
  costume: CostumeId;
  outfitParts?: OutfitParts;
  festiveHat: boolean;
  headAccessory?: HeadAccessory;
  unlockedChristmasGift?: boolean;
  timeOfDay: TimeOfDay;
  autoTimeOfDay: boolean;
  christmasMode: ChristmasMode;
  weather: WeatherType;
  bedsideLamps: { left: boolean; right: boolean };
  notes: StickyNote[];
  calendarEvents: CalendarEvent[];
  paintings: Painting[];
  polaroids?: PolaroidPhoto[];
  gardenPlots: GardenPlotState[];
  harvestedBouquets: Record<SeedType, number>;
  bottleLetters: BottleLetter[];
  fishCaught: Record<string, number>;
  fishRecords?: Record<string, { count: number; maxCm: number }>;
  wishCards?: ChristmasWishCard[];
  mastermindBestSteps?: number | null;
  turtleSoupSolvedIds?: string[];
  piglet?: Partial<PigletState>;
  treeConfig?: ChristmasTreeConfig;
  favoriteBookmarks?: string[];
  scooterLivery?: ScooterLiveryId;
}

export type ConnectionPhase = 'solo' | 'creating' | 'waiting' | 'connecting' | 'connected' | 'error';

export type ChannelType = 'unknown' | 'p2p' | 'emqx' | 'emqx-cn' | 'hivemq' | 'mosquitto';

export type MqttSignalState = 'idle' | 'connecting' | 'connected' | 'error' | 'disconnected';

export interface NetworkDiagnostics {
  channel: 'P2P' | 'MQTT' | '断开';
  relayMode: 'mqtt' | 'none';
  mqttState: MqttSignalState;
  mqttBrokerUrl: string;
  mqttBrokerLabel: string;
  iceConnectionState: string;
  dataChannelState: string;
  fastChannelState?: string;
  pingMs: number | null;
  lastPeerMessageAt: number | null;
  lastEvent: string;
  lastEventAt: number | null;
  lastForegroundReconnectAt: number | null;
  reconnecting: boolean;
  lastFailure?: string;
  attemptCount?: number;
  online?: boolean;
  hasSession?: boolean;
}

export interface ConnectionStatus {
  phase: ConnectionPhase;
  role: 'solo' | 'host' | 'guest';
  roomCode: string;
  remoteName: string;
  remoteFloor: FloorId;
  stageText: string;
  retryCount: number;
  channelType: ChannelType;
  brokerLabel: string;
  errorMessage: string;
  pingMs: number | null;
  /** 联机中途网络抖动的重连宽限期：保持联机态，UI 仅显示「🟠 网络重连中…」 */
  reconnecting?: boolean;
}

export type InteractionKind =
  | 'elevator'
  | 'radio'
  | 'minigames'
  | 'coffee_maker'
  | 'cake_counter'
  | 'dining_table'
  | 'fridge'
  | 'window'
  | 'window_yard'
  | 'window_lake'
  | 'cat'
  | 'seat'
  | 'bed'
  | 'lamp_left'
  | 'lamp_right'
  | 'gallery_slot'
  | 'photo_wall'
  | 'easel'
  | 'bookshelf'
  | 'bilingual_bookshelf'
  | 'telescope'
  | 'collection_cabinet'
  | 'xmas_tree'
  | 'portal_to_yard'
  | 'portal_to_f1'
  | 'portal_to_lake'
  | 'portal_to_yard_from_lake'
  | 'portal_to_road'
  | 'portal_to_yard_from_road'
  | 'scooter_race'
  | 'scooter_livery'
  | 'campfire'
  | 'sate_grill'
  | 'garden_plot'
  | 'fishing_spot'
  | 'picnic_blanket'
  | 'tree_hollow'
  | 'sparklers'
  | 'turtle_soup'
  | 'mastermind'
  | 'piglet'
  | 'bathtub'
  | 'bathrobe_rack'
  | 'pool_ladder'
  | 'juice_table'
  | 'shower'
  | 'gym_squat'
  | 'gym_dumbbell'
  | 'gym_pullup'
  | 'gym_treadmill'
  | 'gym_kettlebell'
  | 'gym_yoga'
  | 'gym_hydrate'
  | 'pillow_duel'
  | 'game_npc'
  | 'ny_firework_tube'
  | 'ny_wish_jar'
  | 'ny_fortune_tube'
  | 'ny_angpao_pouch'
  | 'cny_tangerine_plate';

export interface SeatSlot {
  id: string;
  kind: 'sit' | 'sleep';
  seatPos: Vec2;
  exitPos: Vec2;
  dir: Dir8;
  label: string;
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
  x: number;
  y: number;
  scale?: number;
  flipX?: boolean;
  footYOffset?: number;
  occluder?: boolean;
  colliders?: FurnitureCollision[];
  interaction?: InteractionKind;
  interactionRadius?: number;
  gameNpcId?: string;
  galleryIndex?: number;
  plotIndex?: number;
  seats?: SeatSlot[];
  foregroundSpriteKey?: string;
  foregroundFootYBoost?: number;
  lightKey?: 'left' | 'right' | 'always' | 'fireplace' | 'xmas_tree';
  christmasOnly?: boolean;
  newYearOnly?: boolean;
  lunarFestivalOnly?: boolean;
}
