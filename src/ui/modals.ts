import {
  formatFloorCode,
  getFloorOrder,
  type BottleLetter,
  type CalendarEvent,
  type CharacterId,
  type ChristmasMode,
  type ChristmasTreeConfig,
  type ChristmasWishCard,
  type CostumeId,
  type FloorId,
  type GardenPlotState,
  type HeadAccessory,
  type HeldItem,
  type MastermindState,
  type OutfitParts,
  type Painting,
  type PigAccessory,
  type PigletState,
  type RadioState,
  type ScooterLiveryId,
  type SeedType,
  type StickyNote,
  type TimeOfDay,
  type TreeBaseItemId,
  type TreeFoliageStyle,
  type TreeLightMode,
  type TreeOrnamentId,
  type TreeTopperStyle,
  type TurtleSoupState,
  type TurtleSoupVerdict,
  type WeatherType,
} from '../types';
import { HEALING_QUOTES } from '../data/quotes';
import { ALL_FLOOR_MAPS } from '../data/villaMaps';
import {
  BOTTOM_CATALOG,
  COSTUME_CATALOG,
  HAT_CATALOG,
  SHOES_CATALOG,
  TOP_CATALOG,
  drawPixelHat,
  getBottomDef,
  getHatDef,
  getShoesDef,
  getTopDef,
  resolveOutfitParts,
} from '../engine/costumeBaker';
import {
  BILINGUAL_BOOKMARKS,
  VERSE_CATEGORY_META,
  getBookmarkById,
  type BilingualBookmark,
  type VerseCategory,
} from '../data/bilingualVerses';
import {
  FISH_PITY_THRESHOLD,
  FISH_RARITY_META,
  FISH_RARITY_TIERS,
  FISH_SPECIES,
  loadFishPityCount,
  loadLocalFishDex,
  mergeFishRecords,
  renderPixelFishSvg,
  rollFishingCatch,
  saveFishPityCount,
  saveLocalFishDex,
  type FishRarityTier,
  type FishSpecies,
} from '../data/fishCatalog';
import { FISH_NAME_ID, PARTY_TEXT, formatFloorName, tx } from '../i18n';
import { SCOOTER_LIVERIES, SCOOTER_LIVERY_LIST } from '../engine/roadRenderer';
import { formatLocalClock, getSystemTimeOfDay, getTimeOfDayMeta } from '../systems/timeOfDay';
import {
  formatChineseDate,
  getBuiltInHolidayLabel,
  getChristmasFestivalPhase,
  getUpcomingHolidays,
  isChristmasActive,
  toDateKey,
  unsealWishText,
} from '../systems/calendar';
import type { ActiveFestival, NewYearMode } from '../systems/newYear';
import { PIXEL_PALETTE, floodFill32 } from './minigames';
import {
  FOOD_CATALOG,
  getFoodDef,
  getFoodsByCategory,
  type FoodCategory,
  type FoodDef,
  type FoodId,
} from '../data/foodCatalog';
import { drawPixelFood } from '../engine/foodRenderer';
import {
  FEEDBACK_TAG_META,
  type FeedbackItem,
  type FeedbackSnapshot,
  type FeedbackTag,
} from '../systems/feedback';
import {
  MASTERMIND_COLORS,
  TURTLE_SOUP_PUZZLES,
  getTurtleSoupPuzzle,
} from '../data/logicGames';
import {
  PIG_ACCESSORIES,
  PIG_FEED_OPTIONS,
  PIG_TREASURES,
  getPigAffectionLevel,
} from '../data/pigletData';
import {
  TREE_BASE_ITEM_OPTIONS,
  TREE_CANOPY_SLOTS,
  TREE_FOLIAGE_OPTIONS,
  TREE_LIGHT_OPTIONS,
  TREE_ORNAMENT_OPTIONS,
  TREE_TOPPER_OPTIONS,
  createRandomTreeConfig,
} from '../data/xmasTreeData';
import { drawCustomChristmasTree } from '../engine/xmasTreeRenderer';

interface CellarCurio {
  id: string;
  icon: string;
  name: string;
  tag: string;
  story: string;
}

const CELLAR_CURIOS: CellarCurio[] = [
  {
    id: 'vinyl',
    icon: '💿',
    name: '初版暖木黑胶唱片',
    tag: '声音记忆',
    story: '背面写着一行小字：“雨天播放 A 面第 3 首，适合配一杯刚拉好花的热拿铁。”',
  },
  {
    id: 'starjar',
    icon: '✨',
    name: '三楼收集的星光玻璃瓶',
    tag: '夜空珍藏',
    story: '装满了一点点三楼观星露台的微风与流星余晖，在地下室的暖灯下会悄悄发亮。',
  },
  {
    id: 'polaroid',
    icon: '📷',
    name: '泛黄的双人拍立得',
    tag: '小屋纪念',
    story: '定格了第一天搬进这栋 150㎡ 四层暖木大别墅的傍晚，橘猫正懒洋洋趴在窗边。',
  },
  {
    id: 'whisker',
    icon: '🐱',
    name: '小橘猫掉落的幸运胡须',
    tag: '萌宠彩蛋',
    story: '据说捡到猫咪自然掉落的胡须并好好收在珍藏柜里，会带来一整年的温柔好运。',
  },
  {
    id: 'candle',
    icon: '🕯️',
    name: '雪松与琥珀香薰蜡烛',
    tag: '私密氛围',
    story: '点亮后空气里弥漫着淡淡的旧木头、雨后苔藓与温热红茶的静谧气息。',
  },
  {
    id: 'mug',
    icon: '🏺',
    name: '手作粗陶双耳杯',
    tag: '生活器物',
    story: '杯身留有微微不规则的手捏指印，是某个安静周末一起揉泥烧制出来的孤品。',
  },
];

interface ConstellationDef {
  name: string;
  latin: string;
  desc: string;
  stars: Array<[number, number]>; // normalized 0.15..0.85
  edges: Array<[number, number]>;
}

const CONSTELLATIONS: ConstellationDef[] = [
  {
    name: '猎户座',
    latin: 'Orion',
    desc: '冬夜最温暖耀眼的星座，腰带上的三颗星像小屋里三盏并排亮起的暖黄壁灯。',
    stars: [[0.32, 0.24], [0.66, 0.28], [0.43, 0.50], [0.50, 0.49], [0.57, 0.48], [0.35, 0.76], [0.68, 0.72]],
    edges: [[0, 2], [1, 4], [2, 3], [3, 4], [2, 5], [4, 6], [0, 1], [5, 6]],
  },
  {
    name: '仙后座',
    latin: 'Cassiopeia',
    desc: '在北天静静舒展的“W”形星链，无论季节更迭，总会温柔守望在屋顶之上。',
    stars: [[0.20, 0.42], [0.36, 0.62], [0.50, 0.44], [0.66, 0.60], [0.80, 0.36]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4]],
  },
  {
    name: '天琴座',
    latin: 'Lyra',
    desc: '织女星散发着清澈银蓝微光，仿佛晚风里轻轻拨动的一首安静小夜曲。',
    stars: [[0.34, 0.28], [0.48, 0.38], [0.60, 0.42], [0.56, 0.66], [0.44, 0.62]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 1]],
  },
  {
    name: '天鹅座',
    latin: 'Cygnus',
    desc: '展开双翼掠过银河的北十字星，愿今晚的梦境也像羽毛一样轻盈松软。',
    stars: [[0.50, 0.22], [0.50, 0.48], [0.50, 0.76], [0.24, 0.44], [0.76, 0.52]],
    edges: [[0, 1], [1, 2], [3, 1], [1, 4]],
  },
  {
    name: '小熊座',
    latin: 'Ursa Minor',
    desc: '尾端的北极星永远指向归途，走得再远，推开门依然有人为你留着一盏灯。',
    stars: [[0.76, 0.26], [0.64, 0.36], [0.54, 0.45], [0.46, 0.55], [0.30, 0.52], [0.26, 0.68], [0.42, 0.70]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 3]],
  },
];

export interface FeatureModalsHooks {
  getLocalName: () => string;
  getLocalFloor: () => FloorId;
  getPartnerFloorInfo: () => { connected: boolean; floor: FloorId; name: string };
  getPlayerAppearance: () => {
    character: CharacterId;
    costume: CostumeId;
    outfitParts: OutfitParts;
    festiveHat: boolean;
    headAccessory: HeadAccessory;
    unlockedChristmasGift: boolean;
  };
  getPreviewSpriteCanvas: (
    character: CharacterId,
    costume: CostumeId,
    parts?: Partial<OutfitParts> | null
  ) => HTMLCanvasElement;
  getRadio: () => RadioState;
  getNotes: () => StickyNote[];
  getCalendarEvents: () => CalendarEvent[];
  getChristmasMode: () => ChristmasMode;
  getPaintings: () => Painting[];
  getGardenState: () => { plots: GardenPlotState[]; bouquets: Record<SeedType, number> };
  getLakeState: () => {
    bottleLetters: BottleLetter[];
    fishCaught: Record<string, number>;
    fishRecords: Record<string, { count: number; maxCm: number }>;
    luckBoost: number;
    localSession: { count: number; maxCm: number; lastFishName: string };
    partnerSession: { name: string; count: number; maxCm: number; lastFishName: string } | null;
  };
  getEnv: () => { timeOfDay: TimeOfDay; weather: WeatherType; autoTimeOfDay: boolean };
  onSelectFloor: (floor: FloorId) => void;
  onElevatorClose: () => void;
  onGardenPlant: (plotIndex: number, seed: SeedType) => void;
  onGardenWater: (plotIndex: number) => void;
  onGardenHarvest: (plotIndex: number) => void;
  onCampfireRoast: (
    kind: 'sweet_potato' | 'roasted_marshmallow' | 'peace_apple' | 'mulled_cocoa' | 'warm'
  ) => void;
  onOpenSateGrill?: () => void;
  getScooterLivery?: () => ScooterLiveryId;
  onSelectScooterLivery?: (livery: ScooterLiveryId) => void;
  onOpenScooterRace?: () => void;
  getChristmasCelebrationState: () => {
    mode: ChristmasMode;
    wishCards: ChristmasWishCard[];
    giftClaimedBy: string[];
    unlockedGift: boolean;
  };
  onHangWishCard: (plainText: string) => void;
  onOpenWishCard: (cardId: string) => void;
  onGenerateChristmasWish: () => Promise<{ text: string; fromAi: boolean }>;
  onClaimChristmasGift: (equipNow: boolean) => void;
  onQuickServeEveTreats: () => void;
  onSelectHeadAccessory: (acc: HeadAccessory) => void;
  onFishCaught: (
    catchId: string,
    catchName: string,
    catchIcon: string,
    sizeCm?: number,
    rarity?: number
  ) => void;
  onFeedPetWithFish: (fishName: string, fishIcon: string) => void;
  onReleaseFishForLuck: () => void;
  onFishingSplash?: (entering?: boolean) => void;
  onGenerateBottleLetter: () => Promise<{ text: string; fromAi: boolean }>;
  onSaveBottleLetter: (text: string, fromAi: boolean) => void;
  onDeleteBottleLetter: (id: string) => void;
  getFeedbackState: () => FeedbackSnapshot;
  onOpenFeedbackChannel: () => void;
  onSubmitFeedback: (tag: FeedbackTag, content: string, author: string, contact: string) => boolean;
  onExportFeedbackJson: () => void;
  onCopyAllFeedback: () => void;
  buildFeedbackIssueUrl: (tag: FeedbackTag, content: string, author: string, contact: string) => string;
  getTurtleSoupState: () => {
    state: TurtleSoupState;
    solvedIds: string[];
    aiEnabled: boolean;
  };
  onTurtleSoupAsk: (question: string) => Promise<void>;
  onTurtleSoupHint: () => void;
  onTurtleSoupReveal: () => void;
  onTurtleSoupSelectPuzzle: (puzzleIdx: number) => void;
  getMastermindState: () => {
    state: MastermindState;
    bestSteps: number | null;
    localRole: 'solo' | 'host' | 'guest';
    connected: boolean;
    localName: string;
    partnerName: string;
  };
  onMastermindStartMode: (mode: 'coop' | 'versus' | 'race') => void;
  onMastermindSetSecret: (secret: number[]) => void;
  onMastermindSubmitGuess: (guess: number[]) => void;
  onMastermindNewRound: () => void;
  onMastermindRaceDraftChange?: (draft: Array<number | null>) => void;
  onPlayMastermindPegClick?: (pitchShift?: number) => void;
  getPigletState: () => PigletState;
  onPigletRename: (name: string) => void;
  onPigletFeed: (foodId: 'carrot' | 'apple' | 'cake' | 'sweet_potato') => void;
  onPigletPet: () => void;
  onPigletBath: () => void;
  onPigletToggleFollow: () => void;
  onPigletToggleSleep: () => void;
  onPigletToggleBlanket: () => void;
  onPigletAccessory: (acc: PigAccessory) => void;
  onPigletSniffOrDig: () => void;
  getFavoriteBookmarks: () => string[];
  onToggleFavoriteBookmark: (bookmarkId: string) => void;
  onShareBilingualBookmark: (bookmarkId: string) => void;
  getTreeConfig: () => ChristmasTreeConfig;
  onUpdateTreeConfig: (next: ChristmasTreeConfig, editedSlot?: number) => void;
  onSelectCharacter: (character: CharacterId) => void;
  onSelectCostume: (costume: CostumeId) => void;
  onSelectOutfitPart: (slot: keyof OutfitParts, value: string) => void;
  onToggleFestiveHat: (enabled: boolean) => void;
  onCraftComplete: (item: Exclude<HeldItem, 'none'>) => void;
  onCraftStepSfx: (kind: 'grind' | 'steam' | 'mix' | 'bake') => void;
  onStarWish: (wishText: string, constellationName: string) => void;
  onAddCalendarEvent: (dateKey: string, title: string, tag: CalendarEvent['tag']) => void;
  onDeleteCalendarEvent: (id: string) => void;
  onSetChristmasMode: (mode: ChristmasMode) => void;
  onActivateSnowyChristmas: () => void;
  onRadioChange: (next: RadioState) => void;
  onImportAudioFile: (file: File) => Promise<void>;
  onToggleTrackPlay: () => void;
  onRequestRadioFortune: () => Promise<{ text: string; fromAi: boolean }>;
  onShareRadioFortune: (text: string) => void;
  onAddNote: (text: string, color: StickyNote['color']) => void;
  onDeleteNote: (id: string) => void;
  onSaveStudioPainting: (painting: Painting) => void;
  onDeletePainting: (id: string) => void;
  onEnvChange: (timeOfDay: TimeOfDay, weather: WeatherType, autoTimeOfDay: boolean) => void;
  getNewYearMode?: () => NewYearMode;
  getActiveFestival?: () => ActiveFestival;
  isNewYearActive?: () => boolean;
  onSetNewYearMode?: (mode: NewYearMode) => void;
  onStartNewYearSim10s?: () => void;
  onNewYearCheers?: () => void;
  onNewYearAngpao?: () => void;
  onPageTurnSfx: () => void;
  onToast: (msg: string) => void;
}

export class VillaFeatureModals {
  private overlay: HTMLDivElement;
  private card: HTMLDivElement;
  private hooks: FeatureModalsHooks;
  private currentModal:
    | 'none'
    | 'radio'
    | 'fridge'
    | 'window'
    | 'bookshelf'
    | 'bilingual_bookshelf'
    | 'gallery'
    | 'easel'
    | 'elevator'
    | 'wardrobe'
    | 'craft'
    | 'telescope'
    | 'cabinet'
    | 'calendar'
    | 'garden'
    | 'campfire'
    | 'fishing'
    | 'bottles'
    | 'feedback'
    | 'xmas_tree'
    | 'turtle_soup'
    | 'mastermind'
    | 'piglet'
    | 'tree_designer'
    | 'scooter_livery' = 'none';
  private activeGalleryIdx = 0;
  private wardrobeTab: 'sets' | 'hat' | 'top' | 'bottom' | 'shoes' = 'sets';
  private activePlotIdx = 0;
  private currentQuoteIdx = 0;
  private activeVerseShelf: 'all' | 'fav' | VerseCategory = 'all';
  private activeBookmarkId = BILINGUAL_BOOKMARKS[0].id;
  private sharedBookmarkNotice: string | null = null;
  private currentConstellationIdx = 0;
  private activeCurioId = CELLAR_CURIOS[0].id;
  private feedbackTag: FeedbackTag = 'idea';
  private turtleAsking = false;
  private mastermindDraft: Array<number | null> = [null, null, null, null];
  private mastermindSecretDraft: Array<number | null> = [null, null, null, null];
  private mastermindRaceTimer: number | null = null;
  private mastermindHistorySig = '';
  private mastermindRenderedCount = 0;
  private mastermindRenderedRoundKey = '';
  private mastermindSpectateView = false;
  private mastermindSpectateRoundKey = '';
  private mastermindSpectateManual = false;
  private selectedOrnament: TreeOrnamentId | null = 'red_ball';
  private selectedTreeSlot: number | null = 0;
  private treeCollabSlot: { slotIdx: number; byName: string; until: number } | null = null;
  private treeDesignerRaf: number | null = null;
  private lastRadioFortune = '';
  private radioFortuneBusy = false;
  private calViewYear = new Date().getFullYear();
  private calViewMonth = new Date().getMonth(); // 0-indexed
  private calSelectedDate = toDateKey(new Date());

  // Lakeside pier relaxed one-tap fishing & 8-tier encyclopedia state
  private fishingPhase: 'ready' | 'waiting' | 'biting' | 'result' = 'ready';
  private fishingTimer: number | null = null;
  private fishingMissTimer: number | null = null;
  private fishingEscapedShake = false;
  private fishingCatch: {
    id: string;
    icon: string;
    name: string;
    nameId?: string;
    desc: string;
    isBottle?: boolean;
    sizeCm?: number;
    rarity?: 1 | 2 | 3;
    tier?: FishRarityTier;
    basePrice?: number;
    species?: FishSpecies;
    isNewSpecies?: boolean;
    isNewRecord?: boolean;
    pityTriggered?: boolean;
  } | null = null;
  private fishingCelebrationActive = false;
  private fishingActionDone = false;
  private fishingBottleLoading = false;
  private fishingBottleText = '';
  private fishingBottleFromAi = false;
  private fishingBottleSaved = false;
  private albumTab: 'bottles' | 'fish' = 'bottles';
  private fishDexFilter: 'ALL' | FishRarityTier = 'ALL';

  // Free-draw easel state
  private easelPixels = new Array<string>(1024).fill('');
  private easelColor = PIXEL_PALETTE[0];
  private easelTool: 'pen' | 'eraser' | 'bucket' = 'pen';
  private easelUndo: string[][] = [];

  // Dual-mode culinary crafting state
  private craftCategory: FoodCategory = 'drinks';
  private craftingFood: FoodDef | null = null;
  private craftCompletedFood: FoodDef | null = null;
  private craftRafId: number | null = null;
  private craftSkipRequested = false;

  constructor(hooks: FeatureModalsHooks) {
    this.hooks = hooks;
    this.overlay = document.createElement('div');
    this.overlay.className = 'modal-overlay hidden';
    this.overlay.id = 'feature-modal';
    this.card = document.createElement('div');
    this.card.className = 'modal-card';
    this.overlay.appendChild(this.card);
    this.overlay.addEventListener('click', (e) => {
      if (e.target === this.overlay) this.close();
    });
    document.body.appendChild(this.overlay);
  }

  public get openState(): boolean {
    return this.currentModal !== 'none';
  }

  private clearFishingTimers(): void {
    if (this.fishingTimer !== null) {
      window.clearTimeout(this.fishingTimer);
      this.fishingTimer = null;
    }
    if (this.fishingMissTimer !== null) {
      window.clearTimeout(this.fishingMissTimer);
      this.fishingMissTimer = null;
    }
  }

  private clearMastermindRaceTimer(): void {
    if (this.mastermindRaceTimer !== null) {
      window.clearInterval(this.mastermindRaceTimer);
      this.mastermindRaceTimer = null;
    }
  }

  private clearTreeDesignerRaf(): void {
    if (this.treeDesignerRaf !== null) {
      cancelAnimationFrame(this.treeDesignerRaf);
      this.treeDesignerRaf = null;
    }
  }

  public close(): void {
    const wasElevator = this.currentModal === 'elevator';
    this.clearFishingTimers();
    this.clearMastermindRaceTimer();
    this.mastermindHistorySig = '';
    this.mastermindRenderedCount = 0;
    this.mastermindRenderedRoundKey = '';
    this.clearTreeDesignerRaf();
    if (this.craftRafId !== null) {
      cancelAnimationFrame(this.craftRafId);
      this.craftRafId = null;
    }
    this.craftingFood = null;
    this.craftCompletedFood = null;
    this.craftSkipRequested = false;
    this.currentModal = 'none';
    this.overlay.classList.add('hidden');
    if (wasElevator) {
      this.hooks.onElevatorClose();
    }
  }

  private isEditingInside(): boolean {
    const active = document.activeElement;
    if (!(active instanceof HTMLElement)) return false;
    const tag = active.tagName;
    return (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') && this.overlay.contains(active);
  }

  public refreshIfOpen(): void {
    // CRITICAL MOBILE FIX: Never destroy & recreate modal innerHTML while user is typing!
    if (this.isEditingInside()) {
      if (this.currentModal === 'fridge') {
        const grid = this.card.querySelector('.notes-grid');
        if (grid) grid.innerHTML = this.renderNotesGridHtml(this.hooks.getNotes());
        this.bindNoteDeleteButtons();
      } else if (this.currentModal === 'calendar') {
        const listEl = this.card.querySelector('.cal-event-list');
        if (listEl) {
          const evs = this.hooks.getCalendarEvents().filter((e) => e.dateKey === this.calSelectedDate);
          listEl.innerHTML = this.renderCalEventListHtml(evs);
          this.bindCalDeleteButtons();
        }
      } else if (this.currentModal === 'turtle_soup') {
        this.refreshTurtleSoupContentOnly();
      } else if (this.currentModal === 'tree_designer') {
        this.syncTreeDesignerControlsOnly();
      } else if (this.currentModal === 'fishing') {
        this.syncFishingCoopBarOnly();
      }
      return;
    }

    if (this.currentModal === 'radio') this.openRadio();
    else if (this.currentModal === 'fridge') this.openFridge();
    else if (this.currentModal === 'window') this.openWindowControl();
    else if (this.currentModal === 'gallery') this.openGallerySlot(this.activeGalleryIdx);
    else if (this.currentModal === 'elevator') this.openElevator();
    else if (this.currentModal === 'wardrobe') this.openWardrobe();
    else if (this.currentModal === 'cabinet') this.openCollectionCabinet();
    else if (this.currentModal === 'calendar') this.openCalendar();
    else if (this.currentModal === 'garden') this.openGardenPlot(this.activePlotIdx);
    else if (this.currentModal === 'bottles') this.openBottleAlbum();
    else if (this.currentModal === 'feedback') this.refreshFeedbackWallOnly();
    else if (this.currentModal === 'xmas_tree') this.openChristmasTree();
    else if (this.currentModal === 'turtle_soup') this.refreshTurtleSoupContentOnly();
    else if (this.currentModal === 'mastermind') this.syncMastermindContent();
    else if (this.currentModal === 'piglet') this.openPiglet();
    else if (this.currentModal === 'bilingual_bookshelf') this.renderBilingualBookshelf();
    else if (this.currentModal === 'tree_designer') this.syncTreeDesignerControlsOnly();
    else if (this.currentModal === 'fishing') this.syncFishingCoopBarOnly();
    else if (this.currentModal === 'scooter_livery') this.openScooterLivery();
  }

  public notifyTreeCollab(byName: string, editedSlot?: number): void {
    if (editedSlot !== undefined) {
      this.treeCollabSlot = { slotIdx: editedSlot, byName, until: Date.now() + 2600 };
    }
    if (this.currentModal === 'tree_designer') {
      const badge = this.card.querySelector('#td-collab-badge');
      if (badge) {
        badge.textContent =
          editedSlot !== undefined
            ? `💚 ${byName} 刚装扮了第 ${editedSlot + 1} 号挂点`
            : `💚 ${byName} 刚更新了圣诞树外观`;
      }
      this.syncTreeDesignerControlsOnly();
    }
  }

  public refreshFeedbackWallOnly(): void {
    if (this.currentModal !== 'feedback') return;
    const snap = this.hooks.getFeedbackState();
    const statusEl = this.card.querySelector('#fb-status-pill');
    if (statusEl) statusEl.textContent = snap.statusText;
    const wallEl = this.card.querySelector('#fb-wall-list');
    if (wallEl) wallEl.innerHTML = this.renderFeedbackWallHtml(snap.items);
  }

  private renderFeedbackWallHtml(items: FeedbackItem[]): string {
    if (items.length === 0) {
      return '<div class="empty-tip" style="padding:14px 8px; text-align:center; color:#755844;">建议墙还没有留言，来做第一个写下灵感的小伙伴吧 ✨</div>';
    }
    return items
      .map((item) => {
        const meta = FEEDBACK_TAG_META[item.tag] ?? FEEDBACK_TAG_META.idea;
        const dt = new Date(item.createdAt);
        const dateStr = `${dt.getMonth() + 1}/${dt.getDate()} ${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
        return `
          <div class="fb-wall-item">
            <div class="fb-wall-head">
              <span class="fb-tag-chip ${item.tag}">${meta.icon} ${meta.label}</span>
              <span class="fb-wall-meta">${this.escape(item.author)}${item.contact ? ` · ${this.escape(item.contact)}` : ''} · ${dateStr}</span>
            </div>
            <div class="fb-wall-body">${this.escape(item.content)}</div>
          </div>
        `;
      })
      .join('');
  }

  public refreshElevatorOnly(): void {
    if (this.currentModal === 'elevator') {
      this.openElevator();
    }
  }

  public refreshPigletOnly(): void {
    if (this.currentModal === 'piglet' && !this.isEditingInside()) {
      this.openPiglet();
    }
  }

  private renderCalEventListHtml(selectedEvents: CalendarEvent[]): string {
    if (selectedEvents.length === 0) {
      return '<div class="empty-tip" style="padding:10px 0; font-size:12.5px; color:#755844;">这一天还没有约定，写下你们的小计划吧～</div>';
    }
    return selectedEvents
      .map(
        (ev) => `
          <div class="cal-event-item">
            <div>
              <div class="cal-ev-title">${this.escape(ev.title)}</div>
              <div class="cal-ev-meta">— ${this.escape(ev.author)}</div>
            </div>
            <button type="button" class="note-del" data-cal-del="${ev.id}" title="删除">✕</button>
          </div>
        `
      )
      .join('');
  }

  private bindCalDeleteButtons(): void {
    this.card.querySelectorAll<HTMLButtonElement>('[data-cal-del]').forEach((b) => {
      b.addEventListener('click', () => {
        this.hooks.onDeleteCalendarEvent(b.dataset.calDel!);
        this.openCalendar();
      });
    });
  }

  private renderNotesGridHtml(notes: StickyNote[]): string {
    if (notes.length === 0) {
      return '<div class="empty-tip">冰箱门上还没有便签，快来贴第一张吧～</div>';
    }
    return notes
      .map(
        (n) => `
      <div class="sticky-note ${n.color}">
        <div class="note-pin"></div>
        <p>${this.escape(n.text)}</p>
        <div class="note-meta">
          <span>— ${this.escape(n.author)}</span>
          <button type="button" class="note-del" data-del="${n.id}" title="撕下便签">✕</button>
        </div>
      </div>`
      )
      .join('');
  }

  private bindNoteDeleteButtons(): void {
    this.card.querySelectorAll<HTMLButtonElement>('[data-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.hooks.onDeleteNote(btn.dataset.del!);
        this.openFridge();
      });
    });
  }

  // === A0. Interactive Villa Calendar & Christmas Mode Control ===
  public openCalendar(): void {
    this.currentModal = 'calendar';
    this.overlay.classList.remove('hidden');

    const now = new Date();
    const todayKey = toDateKey(now);
    const events = this.hooks.getCalendarEvents();
    const xmasMode = this.hooks.getChristmasMode();
    const xmasActive = isChristmasActive(xmasMode, now);
    const festPhase = getChristmasFestivalPhase(xmasMode, now);
    const holidays = getUpcomingHolidays(now);
    const primaryHoliday = holidays.find((h) => h.name === '圣诞节') ?? holidays[0];
    const nextHoliday = holidays.find((h) => h.name !== primaryHoliday.name) ?? holidays[1];

    const y = this.calViewYear;
    const m = this.calViewMonth;
    const firstDow = new Date(y, m, 1).getDay();
    const daysInMonth = new Date(y, m + 1, 0).getDate();

    const eventMap = new Map<string, CalendarEvent[]>();
    for (const ev of events) {
      const list = eventMap.get(ev.dateKey) ?? [];
      list.push(ev);
      eventMap.set(ev.dateKey, list);
    }

    const cells: string[] = [];
    for (let i = 0; i < firstDow; i++) {
      cells.push('<div class="cal-cell empty"></div>');
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const key = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      const isToday = key === todayKey;
      const isSel = key === this.calSelectedDate;
      const builtIn = getBuiltInHolidayLabel(m + 1, d);
      const count = eventMap.get(key)?.length ?? 0;
      cells.push(`
        <button type="button" class="cal-cell ${isToday ? 'today' : ''} ${isSel ? 'selected' : ''} ${builtIn ? 'holiday' : ''}" data-cal-day="${key}">
          <span class="cal-day-num">${d}</span>
          ${builtIn ? `<span class="cal-hol-tag">${builtIn.split(' ')[0]}</span>` : ''}
          ${count > 0 ? `<span class="cal-dot-row">${'•'.repeat(Math.min(3, count))}</span>` : ''}
        </button>
      `);
    }

    const selectedEvents = eventMap.get(this.calSelectedDate) ?? [];
    const selParts = this.calSelectedDate.split('-');
    const selBuiltIn = getBuiltInHolidayLabel(Number(selParts[1]), Number(selParts[2]));

    this.card.className = 'modal-card modal-wide';
    this.card.innerHTML = `
      <div class="modal-header">
        <h3>📅 暖木别墅双人日历 · 节日倒计时与约定</h3>
        <button type="button" class="icon-close-btn" data-close>✕</button>
      </div>

      <div class="cal-hero-banner">
        <div class="cal-hero-left">
          <div class="cal-today-line">${formatChineseDate(now)}</div>
          <div class="cal-countdown-line">
            ${
              primaryHoliday.isToday
                ? `✨ <strong>今天是 ${primaryHoliday.name}！</strong>`
                : `${primaryHoliday.icon} 距离 <strong>${primaryHoliday.name}（${primaryHoliday.dateStr}）</strong>还有 <strong>${primaryHoliday.daysLeft}</strong> 天`
            }
            ${nextHoliday ? `<span class="cal-sub-cd"> · ${nextHoliday.icon} ${nextHoliday.name}还有 ${nextHoliday.daysLeft} 天</span>` : ''}
          </div>
        </div>
      </div>

      <div class="cal-body-grid">
        <div class="cal-month-col">
          <div class="cal-month-bar">
            <button type="button" class="chip-btn" id="cal-prev-m">◀ 上月</button>
            <strong>${y}年 ${m + 1}月</strong>
            <button type="button" class="chip-btn" id="cal-next-m">下月 ▶</button>
          </div>
          <div class="cal-weekdays">
            <span>日</span><span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span>
          </div>
          <div class="cal-grid">${cells.join('')}</div>
        </div>

        <div class="cal-events-col">
          <div class="cal-sel-header">
            <strong>📌 ${this.calSelectedDate} 共享约定</strong>
            ${selBuiltIn ? `<span class="costume-tag">${selBuiltIn}</span>` : ''}
          </div>

          <form id="cal-add-form" class="cal-add-form">
            <input type="text" id="cal-event-input" maxlength="60" placeholder="写下这一天的双人约定或纪念便签（实时同步）..." />
            <div class="inline-row" style="justify-content:space-between;">
              <select id="cal-tag-select" class="cal-select">
                <option value="date">💫 约定</option>
                <option value="anniversary">❤️ 纪念日</option>
                <option value="holiday">🎉 节日</option>
                <option value="note">📝 备忘</option>
              </select>
              <button type="submit" class="btn-primary" style="padding:6px 12px;">＋ 添加到日历</button>
            </div>
          </form>

          <div class="cal-event-list">
            ${
              selectedEvents.length === 0
                ? '<div class="empty-tip" style="padding:10px 0; font-size:12.5px; color:#755844;">这一天还没有约定，写下你们的小计划吧～</div>'
                : selectedEvents
                    .map(
                      (ev) => `
                  <div class="cal-event-item">
                    <div>
                      <div class="cal-ev-title">${this.escape(ev.title)}</div>
                      <div class="cal-ev-meta">— ${this.escape(ev.author)}</div>
                    </div>
                    <button type="button" class="note-del" data-cal-del="${ev.id}" title="删除">✕</button>
                  </div>
                `
                    )
                    .join('')
            }
          </div>

          ${
            events.length > 0
              ? `
            <div class="cal-upcoming-mini">
              <div class="sub-section-title">全部已记下的共享日子（共 ${events.length} 条）</div>
              <div class="cal-mini-chips">
                ${events
                  .slice(0, 5)
                  .map(
                    (ev) => `<button type="button" class="chip-btn" data-jump-day="${ev.dateKey}">${ev.dateKey.slice(5)} · ${this.escape(ev.title.slice(0, 10))}${ev.title.length > 10 ? '…' : ''}</button>`
                  )
                  .join('')}
              </div>
            </div>
          `
              : ''
          }
        </div>
      </div>
    `;

    this.card.querySelector('[data-close]')!.addEventListener('click', () => this.close());
    this.card.querySelector('#cal-prev-m')!.addEventListener('click', () => {
      if (this.calViewMonth === 0) {
        this.calViewYear -= 1;
        this.calViewMonth = 11;
      } else {
        this.calViewMonth -= 1;
      }
      this.openCalendar();
    });
    this.card.querySelector('#cal-next-m')!.addEventListener('click', () => {
      if (this.calViewMonth === 11) {
        this.calViewYear += 1;
        this.calViewMonth = 0;
      } else {
        this.calViewMonth += 1;
      }
      this.openCalendar();
    });
    this.card.querySelectorAll<HTMLButtonElement>('[data-cal-day]').forEach((b) => {
      b.addEventListener('click', () => {
        this.calSelectedDate = b.dataset.calDay!;
        this.openCalendar();
      });
    });
    this.card.querySelectorAll<HTMLButtonElement>('[data-jump-day]').forEach((b) => {
      b.addEventListener('click', () => {
        const key = b.dataset.jumpDay!;
        const [yy, mm] = key.split('-').map(Number);
        this.calViewYear = yy;
        this.calViewMonth = mm - 1;
        this.calSelectedDate = key;
        this.openCalendar();
      });
    });
    this.card.querySelectorAll<HTMLButtonElement>('[data-xmode]').forEach((b) => {
      b.addEventListener('click', () => {
        this.hooks.onSetChristmasMode(b.dataset.xmode as ChristmasMode);
        this.openCalendar();
      });
    });
    this.card.querySelector('#cal-snowy-xmas')!.addEventListener('click', () => {
      this.hooks.onActivateSnowyChristmas();
      this.openCalendar();
    });
    this.card.querySelector('#cal-open-xmas-tree')?.addEventListener('click', () => {
      this.openChristmasTree();
    });
    this.card.querySelector('#cal-add-form')!.addEventListener('submit', (e) => {
      e.preventDefault();
      const inp = this.card.querySelector<HTMLInputElement>('#cal-event-input')!;
      const sel = this.card.querySelector<HTMLSelectElement>('#cal-tag-select')!;
      const title = inp.value.trim();
      if (!title) return;
      this.hooks.onAddCalendarEvent(this.calSelectedDate, title, sel.value as CalendarEvent['tag']);
      this.openCalendar();
    });
    this.card.querySelectorAll<HTMLButtonElement>('[data-cal-del]').forEach((b) => {
      b.addEventListener('click', () => {
        this.hooks.onDeleteCalendarEvent(b.dataset.calDel!);
        this.openCalendar();
      });
    });
  }

  // === A. 7-Zone Villa Elevator & Outdoor Area Switcher (B1 / 湖畔 / 庭院 / 1F / 2F / 3F / 4F) ===
  public openElevator(): void {
    this.currentModal = 'elevator';
    this.overlay.classList.remove('hidden');
    const curFloor = this.hooks.getLocalFloor();
    const partner = this.hooks.getPartnerFloorInfo();

    const floorsTopDown = [...ALL_FLOOR_MAPS].sort(
      (a, b) => getFloorOrder(b.floor) - getFloorOrder(a.floor)
    );

    this.card.className = 'modal-card';
    this.card.innerHTML = `
      <div class="modal-header">
        <h3>🏡 ${tx('别墅楼层与功能区域导航（游戏室 / 1F~4F / 庭院 / 湖畔 / 大道 / B1）', 'Navigasi Vila & Ruang (Ruang Game / 1F~4F / Taman / Danau / Pantai / B1)')}</h3>
        <button type="button" class="icon-close-btn" data-close>✕</button>
      </div>
      <p class="modal-desc">${tx('选择目标楼层，或直接前往 🎮 像素游戏室、庭院花房、湖畔栈桥、椰林海滨竞速大道（联机伙伴将实时看到你的位置，开启跟随可自动同往）。', 'Pilih lantai atau langsung ke 🎮 Ruang Game, Taman, Danau, dan Jalan Pantai (partner online melihat lokasimu secara langsung).')}</p>
      <div class="elevator-panel">
        ${floorsTopDown
          .map((m) => {
            const code = formatFloorCode(m.floor);
            const isHere = m.floor === curFloor;
            const partnerHere = partner.connected && partner.floor === m.floor;
            return `
              <button type="button" class="elevator-floor-btn ${isHere ? 'current' : ''} ${m.isBasement ? 'basement' : ''} ${m.isOutdoor ? 'outdoor' : ''} ${m.floor === 'gameroom' ? 'gameroom' : ''}" data-floor="${m.floor}">
                <span class="elev-num">${code}</span>
                <span class="elev-info">
                  <strong>${m.title}</strong>
                  <small>${m.subtitle}</small>
                </span>
                <span class="elev-badges">
                  ${isHere ? '<span class="elev-tag here">当前区域</span>' : '<span class="elev-tag go">前往 ▶</span>'}
                  ${partnerHere ? `<span class="elev-tag partner">伙伴在此</span>` : ''}
                </span>
              </button>
            `;
          })
          .join('')}
      </div>
    `;

    this.card.querySelector('[data-close]')!.addEventListener('click', () => this.close());
    this.card.querySelectorAll<HTMLButtonElement>('[data-floor]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const raw = btn.dataset.floor!;
        const targetFloor = (
          raw === 'gameroom'
            ? 'gameroom'
            : raw === 'yard'
              ? 'yard'
              : raw === 'lake'
                ? 'lake'
                : raw === 'road'
                  ? 'road'
                  : Number(raw)
        ) as FloorId;
        if (targetFloor === curFloor) {
          this.hooks.onToast(`您目前就在 ${formatFloorCode(curFloor)} 哦～`);
          this.close();
          return;
        }
        this.currentModal = 'none';
        this.overlay.classList.add('hidden');
        this.hooks.onSelectFloor(targetFloor);
      });
    });
  }

  // === A0. Garage Scooter Livery Customizer ===
  public openScooterLivery(): void {
    this.currentModal = 'scooter_livery';
    this.overlay.classList.remove('hidden');
    const current = this.hooks.getScooterLivery?.() ?? 'cream';

    this.card.className = 'modal-card';
    this.card.innerHTML = `
      <div class="modal-header">
        <h3>${PARTY_TEXT.scooterLiveryTitle()}</h3>
        <button type="button" class="icon-close-btn" data-close>✕</button>
      </div>
      <p class="modal-desc">${tx('为你的专属海滨小摩托挑选涂装，车库与 500m 冲刺赛道将实时联机同步展示！', 'Pilih warna skuter favoritmu! Warna langsung sinkron di garasi & balapan 500m!')}</p>
      <div class="scooter-livery-grid">
        ${SCOOTER_LIVERY_LIST.map((id) => {
          const def = SCOOTER_LIVERIES[id];
          const active = id === current;
          return `
            <button type="button" class="scooter-livery-card ${active ? 'active' : ''}" data-livery="${id}">
              <span class="scooter-swatch" style="background:${def.swatch}; border-color:${def.accent};">
                <span class="scooter-swatch-stripe" style="background:${def.accent};"></span>
              </span>
              <strong>🛵 ${def.name()}</strong>
              <small>${active ? tx('✅ 当前涂装', '✅ Dipakai') : tx('点击切换', 'Pilih')}</small>
            </button>
          `;
        }).join('')}
      </div>
      <div class="modal-footer-row" style="margin-top:14px; display:flex; gap:10px; justify-content:flex-end;">
        <button type="button" class="btn-primary" id="sl-start-race">🏁 ${PARTY_TEXT.scooterTitle()}</button>
        <button type="button" class="btn-secondary" data-close>${tx('完成', 'Selesai')}</button>
      </div>
    `;

    this.card.querySelectorAll('[data-close]').forEach((el) => {
      el.addEventListener('click', () => this.close());
    });
    this.card.querySelector('#sl-start-race')?.addEventListener('click', () => {
      this.close();
      this.hooks.onOpenScooterRace?.();
    });
    this.card.querySelectorAll<HTMLButtonElement>('[data-livery]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.livery as ScooterLiveryId;
        this.hooks.onSelectScooterLivery?.(next);
        this.openScooterLivery();
      });
    });
  }

  // === A1. Outdoor Glass Greenhouse Interactive Garden Plot ===
  public openGardenPlot(plotIndex: number): void {
    this.currentModal = 'garden';
    this.activePlotIdx = plotIndex;
    this.overlay.classList.remove('hidden');

    const { plots, bouquets } = this.hooks.getGardenState();
    const plot = plots.find((p) => p.plotIndex === plotIndex) ?? {
      plotIndex,
      seed: null,
      stage: 0 as const,
      waterCount: 0,
      plantedBy: '',
      updatedAt: 0,
    };

    const seedMeta: Record<SeedType, { icon: string; name: string; desc: string }> = {
      sunflower: { icon: '🌻', name: '暖阳向日葵', desc: '金黄灿烂，自带午后阳光治愈感' },
      tulip: { icon: '🌷', name: '蜜桃郁金香', desc: '粉嫩温柔，浪漫花房首选花束' },
      lavender: { icon: '💜', name: '晚风薰衣草', desc: '淡紫清香，助眠安神的庭院芬芳' },
      holly: { icon: '🎄', name: '圣诞冬青花', desc: '翠绿红果，冬日限定节日氛围摆件' },
    };
    const stageLabels = ['🌱 种子', '🌿 发芽', '🌷 含苞', '💐 盛开'];
    const totalBouquets =
      bouquets.sunflower + bouquets.tulip + bouquets.lavender + bouquets.holly;

    this.card.className = 'modal-card';
    this.card.innerHTML = `
      <div class="modal-header">
        <h3>🌿 玻璃温室花房 · ${plotIndex + 1} 号花圃</h3>
        <button type="button" class="icon-close-btn" data-close>✕</button>
      </div>

      <div class="garden-bouquet-shelf">
        <span class="gb-title">💐 已采摘花束摆件（共 ${totalBouquets} 束 · 自动云存档）</span>
        <div class="gb-chips">
          <span>🌻 ×${bouquets.sunflower}</span>
          <span>🌷 ×${bouquets.tulip}</span>
          <span>💜 ×${bouquets.lavender}</span>
          <span>🎄 ×${bouquets.holly}</span>
        </div>
      </div>

      ${
        !plot.seed
          ? `
        <p class="modal-desc">这块花圃的土壤松软湿润，挑一粒种子和伙伴一起种下吧（联机实时同步）：</p>
        <div class="seed-pick-grid">
          ${(['sunflower', 'tulip', 'lavender', 'holly'] as SeedType[])
            .map((s) => {
              const m = seedMeta[s];
              return `
                <button type="button" class="seed-card" data-plant-seed="${s}">
                  <div class="seed-icon">${m.icon}</div>
                  <strong>${m.name}</strong>
                  <small>${m.desc}</small>
                </button>
              `;
            })
            .join('')}
        </div>
      `
          : `
        <div class="garden-active-card">
          <div class="garden-flower-hero">${seedMeta[plot.seed].icon}</div>
          <div class="garden-flower-name">${seedMeta[plot.seed].name}</div>
          <div class="garden-flower-meta">
            当前阶段：<strong>${stageLabels[plot.stage]}</strong>
            ${plot.plantedBy ? ` · 播种人：${this.escape(plot.plantedBy)}` : ''}
          </div>
          <div class="garden-stage-bar">
            ${stageLabels
              .map(
                (lbl, idx) =>
                  `<span class="gstage-pill ${idx <= plot.stage ? 'done' : ''}">${lbl}</span>`
              )
              .join('')}
          </div>
          ${
            plot.stage < 3
              ? `<button type="button" class="btn-primary full-w" id="garden-water-btn">🚿 提水壶浇水（推进生长阶段）</button>`
              : `<button type="button" class="btn-warm full-w" id="garden-harvest-btn">💐 采摘「${seedMeta[plot.seed].name}」花束摆件</button>`
          }
        </div>
      `
      }
    `;

    this.card.querySelector('[data-close]')!.addEventListener('click', () => this.close());
    this.card.querySelectorAll<HTMLButtonElement>('[data-plant-seed]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.hooks.onGardenPlant(plotIndex, btn.dataset.plantSeed as SeedType);
        this.openGardenPlot(plotIndex);
      });
    });
    this.card.querySelector('#garden-water-btn')?.addEventListener('click', () => {
      this.hooks.onGardenWater(plotIndex);
      this.openGardenPlot(plotIndex);
    });
    this.card.querySelector('#garden-harvest-btn')?.addEventListener('click', () => {
      this.hooks.onGardenHarvest(plotIndex);
      this.openGardenPlot(plotIndex);
    });
  }

  // === A1b. Outdoor Stone Campfire Roasting Panel ===
  public openCampfire(): void {
    this.currentModal = 'campfire';
    this.overlay.classList.remove('hidden');
    const xmasOn = isChristmasActive(this.hooks.getChristmasMode());

    this.card.className = 'modal-card';
    this.card.innerHTML = `
      <div class="modal-header">
        <h3>🔥 庭院露天篝火烤炉 · 围炉取暖</h3>
        <button type="button" class="icon-close-btn" data-close>✕</button>
      </div>
      <p class="modal-desc">柴火噼啪作响，火星伴着微风升起。烤一份热腾腾的小吃直接捧在手心享用吧！</p>
      <div class="campfire-grid">
        <button type="button" class="campfire-card" data-roast="sweet_potato">
          <div class="cf-icon">🍠</div>
          <strong>炭火烤红薯</strong>
          <small>焦香流蜜，烤好可直接手持品尝</small>
        </button>
        <button type="button" class="campfire-card" data-roast="roasted_marshmallow">
          <div class="cf-icon">🍡</div>
          <strong>焦糖烤棉花糖</strong>
          <small>外脆里软拉丝，晚风绝配甜点</small>
        </button>
        <button type="button" class="campfire-card warm" data-roast="warm">
          <div class="cf-icon">🔥</div>
          <strong>围炉烤火取暖</strong>
          <small>伸手烤暖暖，冒出幸福小气泡</small>
        </button>
        ${
          xmasOn
            ? `
          <button type="button" class="campfire-card festive" data-roast="peace_apple">
            <div class="cf-icon">🍎</div>
            <strong>平安夜红苹果</strong>
            <small>平安夜限定 · 享用冒雪花与爱心</small>
          </button>
          <button type="button" class="campfire-card festive" data-roast="mulled_cocoa">
            <div class="cf-icon">🍫</div>
            <strong>肉桂热可可</strong>
            <small>炉边现煮 · 享用冒雪花与爱心</small>
          </button>
        `
            : ''
        }
      </div>
    `;

    this.card.querySelector('[data-close]')!.addEventListener('click', () => this.close());
    this.card.querySelector('#cf-open-sate-btn')?.addEventListener('click', () => {
      this.close();
      this.hooks.onOpenSateGrill?.();
    });
    this.card.querySelectorAll<HTMLButtonElement>('[data-roast]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const kind = btn.dataset.roast as
          | 'sweet_potato'
          | 'roasted_marshmallow'
          | 'peace_apple'
          | 'mulled_cocoa'
          | 'warm';
        this.close();
        this.hooks.onCampfireRoast(kind);
      });
    });
  }

  // === A1f. Dual-Day Christmas Tree Celebration Modal (12/24 Eve & 12/25 Christmas Day) ===
  public openChristmasTree(): void {
    this.currentModal = 'xmas_tree';
    this.overlay.classList.remove('hidden');

    const { mode, wishCards, giftClaimedBy, unlockedGift } = this.hooks.getChristmasCelebrationState();
    const phase = getChristmasFestivalPhase(mode);
    const localName = this.hooks.getLocalName();
    const effectivePhase = phase === 'none' ? 'eve' : phase;
    const myClaimed = unlockedGift || giftClaimedBy.includes(localName);

    this.card.className = 'modal-card modal-wide';
    this.card.innerHTML = `
      <div class="modal-header">
        <h3>🎄 暖光圣诞树 · 平安夜 & 圣诞节双日限定庆典</h3>
        <button type="button" class="icon-close-btn" data-close>✕</button>
      </div>

      <div class="xmas-phase-bar">
        <span class="xmas-phase-label">当前庆典时段：</span>
        <div class="cal-mode-pills">
          <button type="button" class="tool-chip ${effectivePhase === 'eve' ? 'active' : ''}" data-tree-phase="eve">🍎 12/24 平安夜（挂心愿 & 平安果）</button>
          <button type="button" class="tool-chip ${effectivePhase === 'day' ? 'active' : ''}" data-tree-phase="day">🎁 12/25 圣诞节（拆心愿 & 领穿搭）</button>
        </div>
        <button type="button" class="chip-btn" id="xmas-open-designer">🎨 装扮圣诞树</button>
        <button type="button" class="chip-btn" id="xmas-open-cal">📅 节日日历</button>
      </div>

      ${
        effectivePhase === 'eve'
          ? `
        <div class="xmas-eve-section">
          <div class="xmas-sub-card">
            <div class="xmas-sub-head">
              <strong>✉️ 树下挂「秘密圣诞心愿卡」（平安夜封存 · 12/25 互拆）</strong>
              <button type="button" class="btn-warm" id="xmas-ai-wish-btn" style="padding:4px 10px; font-size:12px;">✨ AI 生成祝福灵感</button>
            </div>
            <textarea id="xmas-wish-input" class="fb-textarea" rows="3" maxlength="140" placeholder="写下想送给伙伴的秘密平安夜心愿或新年祝福（封存挂上树梢，明天圣诞节一起拆封）..."></textarea>
            <div class="inline-row" style="justify-content:space-between; flex-wrap:wrap; margin-top:6px;">
              <span style="font-size:11.5px; color:#7c5b40;">🔒 平安夜当天对方卡片处于加密折叠态，不可提前偷看哦～</span>
              <button type="button" class="btn-primary" id="xmas-hang-btn">🎄 封存并挂上圣诞树</button>
            </div>
          </div>

          <div class="xmas-treats-bar">
            <div>
              <strong>🍎 平安夜限时共享美味</strong>
              <div style="font-size:12px; color:#755844;">一键将「平安夜红苹果」与「肉桂热可可」摆上 1F 餐桌，共同享用冒雪花与爱心气泡！</div>
            </div>
            <button type="button" class="btn-warm" id="xmas-serve-eve-btn" style="flex-shrink:0;">🍎+🍫 摆上 1F 餐桌</button>
          </div>
        </div>
      `
          : `
        <div class="xmas-day-section">
          <div class="xmas-gift-box ${myClaimed ? 'claimed' : ''}">
            <div class="xgb-left">
              <div class="xgb-icon">🎁</div>
              <div>
                <strong>圣诞树下限定穿搭礼盒</strong>
                <div style="font-size:12px; color:#6d4d35;">
                  内含：<strong>🦌 驯鹿角发箍</strong> + <strong>🧶 圣诞红雪花毛衣</strong>（拆开即永久存入衣帽间！）
                </div>
              </div>
            </div>
            <div class="inline-row" style="gap:6px; flex-wrap:wrap;">
              ${
                myClaimed
                  ? `<button type="button" class="btn-warm" id="xmas-equip-gift-btn">🦌 立即穿上圣诞限定穿搭</button>`
                  : `<button type="button" class="btn-primary" id="xmas-claim-gift-btn">🎁 拆开礼盒领取限定穿搭</button>`
              }
            </div>
          </div>

          <div class="xmas-treats-bar" style="margin-top:8px;">
            <div>
              <strong>🎇 圣诞夜户外仙女棒 & 小烟花已就位！</strong>
              <div style="font-size:12px; color:#755844;">前往「🌿 户外庭院」或「✨ 3F 观星露台」找到烟花桶，与伙伴共点像素烟花吧！</div>
            </div>
          </div>
        </div>
      `
      }

      <div class="xmas-cards-wall">
        <div class="sub-section-title" style="margin-bottom:6px;">
          🎄 圣诞树上悬挂的心愿卡（共 ${wishCards.length} 封 · 同步双端与云存档）
        </div>
        <div class="xmas-cards-grid">
          ${
            wishCards.length === 0
              ? `<div class="empty-tip" style="padding:14px 8px; text-align:center; color:#755844;">树梢上还没有心愿卡呢～ 切换到「🍎 12/24 平安夜」写下第一张送给伙伴的秘密心愿卡吧 ✨</div>`
              : wishCards
                  .map((card) => {
                    const isMine = card.author === localName;
                    const isOpened = Boolean(card.openedAt);
                    const canReveal = effectivePhase === 'day';
                    const dt = new Date(card.createdAt);
                    const dStr = `${dt.getMonth() + 1}/${dt.getDate()} ${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;

                    if (effectivePhase === 'eve') {
                      return `
                        <div class="xmas-wish-card sealed">
                          <div class="xwc-head">
                            <span>✉️ 来自 <strong>${this.escape(card.author)}</strong></span>
                            <small>${dStr}</small>
                          </div>
                          <div class="xwc-sealed-body">
                            ${
                              isMine
                                ? '🔒 你的心愿卡已加密封存挂上树梢，等待 12/25 圣诞节由伙伴拆封 ✨'
                                : '🎁 伙伴留下的秘密心愿卡已封存，平安夜暂不可偷看，明天圣诞节即可拆开哦！'
                            }
                          </div>
                        </div>
                      `;
                    }

                    if (!isOpened && canReveal) {
                      return `
                        <div class="xmas-wish-card ready">
                          <div class="xwc-head">
                            <span>🎁 来自 <strong>${this.escape(card.author)}</strong> 的心愿卡</span>
                            <small>${dStr}</small>
                          </div>
                          <button type="button" class="btn-warm full-w" data-open-wish="${card.id}">✨ 拆开这封圣诞心愿卡</button>
                        </div>
                      `;
                    }

                    const plain = unsealWishText(card.sealedText);
                    return `
                      <div class="xmas-wish-card opened">
                        <div class="xwc-head">
                          <span>💌 来自 <strong>${this.escape(card.author)}</strong></span>
                          <small>${card.openedBy ? `由 ${this.escape(card.openedBy)} 拆封 · ` : ''}${dStr}</small>
                        </div>
                        <div class="xwc-text">${this.escape(plain)}</div>
                      </div>
                    `;
                  })
                  .join('')
          }
        </div>
      </div>
    `;

    this.card.querySelector('[data-close]')!.addEventListener('click', () => this.close());
    this.card.querySelector('#xmas-open-designer')?.addEventListener('click', () => this.openTreeDesigner());
    this.card.querySelector('#xmas-open-cal')!.addEventListener('click', () => this.openCalendar());

    this.card.querySelectorAll<HTMLButtonElement>('[data-tree-phase]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextMode = btn.dataset.treePhase as ChristmasMode;
        this.hooks.onSetChristmasMode(nextMode);
        this.openChristmasTree();
      });
    });

    const wishInput = this.card.querySelector<HTMLTextAreaElement>('#xmas-wish-input');
    const aiBtn = this.card.querySelector<HTMLButtonElement>('#xmas-ai-wish-btn');
    aiBtn?.addEventListener('click', async () => {
      if (!wishInput) return;
      aiBtn.disabled = true;
      aiBtn.textContent = '✨ 正在构思暖心祝福...';
      try {
        const res = await this.hooks.onGenerateChristmasWish();
        if (this.currentModal === 'xmas_tree') {
          wishInput.value = res.text;
          this.hooks.onToast(res.fromAi ? '✨ DeepSeek 已为你生成平安夜祝福灵感！' : '✨ 已为你挑选一段暖心平安夜祝福！');
        }
      } finally {
        if (aiBtn) {
          aiBtn.disabled = false;
          aiBtn.textContent = '✨ AI 生成祝福灵感';
        }
      }
    });

    this.card.querySelector('#xmas-hang-btn')?.addEventListener('click', () => {
      if (!wishInput) return;
      const text = wishInput.value.trim();
      if (!text) {
        this.hooks.onToast('先写下几句给伙伴的悄悄话，或点上方「AI 生成祝福灵感」吧～');
        return;
      }
      this.hooks.onHangWishCard(text);
      wishInput.value = '';
      this.openChristmasTree();
    });

    this.card.querySelector('#xmas-serve-eve-btn')?.addEventListener('click', () => {
      this.hooks.onQuickServeEveTreats();
      this.close();
    });

    this.card.querySelector('#xmas-claim-gift-btn')?.addEventListener('click', () => {
      this.hooks.onClaimChristmasGift(true);
      this.openChristmasTree();
    });

    this.card.querySelector('#xmas-equip-gift-btn')?.addEventListener('click', () => {
      this.hooks.onClaimChristmasGift(true);
      this.close();
    });

    this.card.querySelectorAll<HTMLButtonElement>('[data-open-wish]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.hooks.onOpenWishCard(btn.dataset.openWish!);
        this.openChristmasTree();
      });
    });
  }

  // === A1g. 1F Fireplace Co-op Turtle Soup Deduction (DeepSeek AI Host + 12 Curated Puzzles) ===
  private renderTurtleSoupDynamicHtml(): {
    metaHtml: string;
    surfaceHtml: string;
    hintsHtml: string;
    qaHtml: string;
    hintBtnText: string;
    hintDisabled: boolean;
    revealDisabled: boolean;
  } {
    const { state, solvedIds } = this.hooks.getTurtleSoupState();
    const puzzle = getTurtleSoupPuzzle(state.puzzleIdx);
    const isSolved = solvedIds.includes(puzzle.id);

    const verdictBadge: Record<TurtleSoupVerdict, { cls: string; text: string }> = {
      yes: { cls: 'yes', text: '✅ 是' },
      no: { cls: 'no', text: '❌ 不是' },
      irrelevant: { cls: 'irrelevant', text: '⚪ 无关' },
      close: { cls: 'close', text: '🎉 接近真相！' },
    };

    const metaHtml = `
      <span class="ts-pill genre">${puzzle.genre}</span>
      <span class="ts-pill diff">难度 ${puzzle.difficulty}</span>
      <span class="ts-pill">第 ${state.puzzleIdx + 1} / ${TURTLE_SOUP_PUZZLES.length} 题${isSolved ? ' · ✅ 已破案' : ''}</span>
    `;

    const surfaceHtml = `
      <div class="ts-puzzle-title">🐢《${this.escape(puzzle.title)}》</div>
      <div class="ts-surface-text">${this.escape(puzzle.surface)}</div>
      ${
        state.truthRevealed
          ? `
        <div class="ts-truth-reveal">
          <div class="ts-truth-head">📖 完整汤底已揭晓${state.revealedBy ? `（由 ${this.escape(state.revealedBy)} 翻开）` : ''}</div>
          <div class="ts-truth-body">${this.escape(puzzle.truth)}</div>
        </div>
      `
          : ''
      }
    `;

    const unlockedHints = puzzle.hints.slice(0, state.hintsRevealed);
    const hintsHtml =
      unlockedHints.length === 0
        ? '<div class="ts-hints-empty">尚未解锁提示线索（卡关时可点击下方「💡 解锁提示」，共 3 条渐进线索）</div>'
        : unlockedHints
            .map(
              (h, idx) =>
                `<div class="ts-hint-row"><span class="ts-hint-num">线索 ${idx + 1}</span><span>${this.escape(h)}</span></div>`
            )
            .join('');

    const qaHtml =
      state.qaList.length === 0
        ? '<div class="empty-tip" style="padding:12px 6px; text-align:center; color:#755844;">围坐在 1F 壁炉旁，输入一个可以用“是 / 不是”回答的问题开始推理吧～</div>'
        : state.qaList
            .map((qa) => {
              const b = verdictBadge[qa.verdict] ?? verdictBadge.irrelevant;
              return `
                <div class="ts-qa-item">
                  <div class="ts-qa-q">
                    <span class="ts-asker">${this.escape(qa.asker)} 问：</span>
                    <span>${this.escape(qa.question)}</span>
                  </div>
                  <div class="ts-qa-a">
                    <span class="ts-verdict ${b.cls}">${b.text}</span>
                    <span class="ts-reply">${this.escape(qa.reply)}</span>
                    <small class="ts-src">${qa.fromAi ? '🤖 AI主持' : '🧠 本地裁判'}</small>
                  </div>
                </div>
              `;
            })
            .join('');

    return {
      metaHtml,
      surfaceHtml,
      hintsHtml,
      qaHtml,
      hintBtnText:
        state.hintsRevealed >= 3
          ? '💡 提示已全部解锁 (3/3)'
          : `💡 解锁一条提示 (${state.hintsRevealed}/3)`,
      hintDisabled: state.hintsRevealed >= 3 || state.truthRevealed,
      revealDisabled: state.truthRevealed,
    };
  }

  public refreshTurtleSoupContentOnly(): void {
    if (this.currentModal !== 'turtle_soup') return;
    const { state, solvedIds } = this.hooks.getTurtleSoupState();
    const parts = this.renderTurtleSoupDynamicHtml();

    const metaEl = this.card.querySelector('#ts-meta-row');
    if (metaEl) metaEl.innerHTML = parts.metaHtml;
    const surfEl = this.card.querySelector('#ts-surface-box');
    if (surfEl) surfEl.innerHTML = parts.surfaceHtml;
    const hintsEl = this.card.querySelector('#ts-hints-box');
    if (hintsEl) hintsEl.innerHTML = parts.hintsHtml;
    const qaEl = this.card.querySelector('#ts-qa-list');
    if (qaEl) qaEl.innerHTML = parts.qaHtml;

    const sel = this.card.querySelector<HTMLSelectElement>('#ts-puzzle-select');
    if (sel) {
      sel.value = String(state.puzzleIdx);
      Array.from(sel.options).forEach((opt, i) => {
        const p = TURTLE_SOUP_PUZZLES[i];
        if (p) opt.textContent = `${i + 1}. ${p.title}（${p.genre}）${solvedIds.includes(p.id) ? ' ✅' : ''}`;
      });
    }
    const hintBtn = this.card.querySelector<HTMLButtonElement>('#ts-hint-btn');
    if (hintBtn) {
      hintBtn.textContent = parts.hintBtnText;
      hintBtn.disabled = parts.hintDisabled;
    }
    const revBtn = this.card.querySelector<HTMLButtonElement>('#ts-reveal-btn');
    if (revBtn) {
      revBtn.disabled = parts.revealDisabled;
      revBtn.textContent = parts.revealDisabled ? '📖 汤底已揭晓' : '📖 揭晓完整汤底';
    }
  }

  public openTurtleSoup(): void {
    this.currentModal = 'turtle_soup';
    this.overlay.classList.remove('hidden');

    const { state, solvedIds, aiEnabled } = this.hooks.getTurtleSoupState();
    const parts = this.renderTurtleSoupDynamicHtml();

    this.card.className = 'modal-card modal-wide';
    this.card.innerHTML = `
      <div class="modal-header">
        <h3>🐢 1F 壁炉沙发 · 双人海龟汤推理</h3>
        <button type="button" class="icon-close-btn" data-close>✕</button>
      </div>

      <div class="ts-top-bar">
        <div class="inline-row" style="gap:6px; flex-wrap:wrap; flex:1;">
          <select id="ts-puzzle-select" class="cal-select" style="max-width:240px;">
            ${TURTLE_SOUP_PUZZLES.map(
              (p, i) =>
                `<option value="${i}" ${i === state.puzzleIdx ? 'selected' : ''}>${i + 1}. ${this.escape(p.title)}（${p.genre}）${solvedIds.includes(p.id) ? ' ✅' : ''}</option>`
            ).join('')}
          </select>
          <button type="button" class="chip-btn" id="ts-next-btn">🔀 下一题</button>
        </div>
        <span class="ts-ai-tag">${aiEnabled ? '🤖 DeepSeek 严格主持' : '🧠 本地关键词裁判'}</span>
      </div>

      <div id="ts-meta-row" class="ts-meta-row">${parts.metaHtml}</div>

      <div id="ts-surface-box" class="ts-surface-box">${parts.surfaceHtml}</div>

      <div id="ts-hints-box" class="ts-hints-box">${parts.hintsHtml}</div>

      <div class="ts-action-row">
        <button type="button" class="btn-secondary" id="ts-hint-btn" ${parts.hintDisabled ? 'disabled' : ''}>${parts.hintBtnText}</button>
        <button type="button" class="btn-warm" id="ts-reveal-btn" ${parts.revealDisabled ? 'disabled' : ''}>${parts.revealDisabled ? '📖 汤底已揭晓' : '📖 揭晓完整汤底'}</button>
      </div>

      <div class="ts-qa-section">
        <div class="sub-section-title" style="margin-bottom:6px;">💬 推理问答记录（双人实时共享）</div>
        <div id="ts-qa-list" class="ts-qa-list">${parts.qaHtml}</div>
      </div>

      <form id="ts-ask-form" class="ts-ask-form">
        <input type="text" id="ts-question-input" maxlength="80" autocomplete="off" placeholder="输入“是/否”类推理问题，例如：喝掉牛奶的是动物吗？" />
        <button type="submit" class="btn-primary" id="ts-ask-submit" style="flex-shrink:0;">🔍 提问</button>
      </form>
    `;

    this.card.querySelector('[data-close]')!.addEventListener('click', () => this.close());

    const sel = this.card.querySelector<HTMLSelectElement>('#ts-puzzle-select')!;
    sel.addEventListener('change', () => {
      this.hooks.onTurtleSoupSelectPuzzle(Number(sel.value));
      this.refreshTurtleSoupContentOnly();
    });

    this.card.querySelector('#ts-next-btn')!.addEventListener('click', () => {
      const cur = this.hooks.getTurtleSoupState().state.puzzleIdx;
      this.hooks.onTurtleSoupSelectPuzzle((cur + 1) % TURTLE_SOUP_PUZZLES.length);
      this.refreshTurtleSoupContentOnly();
    });

    this.card.querySelector('#ts-hint-btn')!.addEventListener('click', () => {
      this.hooks.onTurtleSoupHint();
      this.refreshTurtleSoupContentOnly();
    });

    this.card.querySelector('#ts-reveal-btn')!.addEventListener('click', () => {
      this.hooks.onTurtleSoupReveal();
      this.refreshTurtleSoupContentOnly();
    });

    const form = this.card.querySelector<HTMLFormElement>('#ts-ask-form')!;
    const inp = this.card.querySelector<HTMLInputElement>('#ts-question-input')!;
    const submitBtn = this.card.querySelector<HTMLButtonElement>('#ts-ask-submit')!;

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (this.turtleAsking) return;
      const q = inp.value.trim();
      if (!q) return;
      this.turtleAsking = true;
      inp.value = '';
      submitBtn.disabled = true;
      submitBtn.textContent = '⏳ 判定中...';
      try {
        await this.hooks.onTurtleSoupAsk(q);
      } finally {
        this.turtleAsking = false;
        if (this.currentModal === 'turtle_soup') {
          submitBtn.disabled = false;
          submitBtn.textContent = '🔍 提问';
          this.refreshTurtleSoupContentOnly();
        }
      }
    });
  }

  private formatRaceMs(ms: number): string {
    const safe = Math.max(0, ms);
    const totalTenths = Math.floor(safe / 100);
    const tenths = totalTenths % 10;
    const totalSec = Math.floor(totalTenths / 10);
    const secs = totalSec % 60;
    const mins = Math.floor(totalSec / 60);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
  }

  // === A1h. 2F Study 4-Color Mastermind (1A2B Logic Deduction + Timed Race) ===
  public openMastermind(): void {
    const alreadyOpen =
      this.currentModal === 'mastermind' &&
      !this.overlay.classList.contains('hidden') &&
      Boolean(this.card.querySelector('#mm-dynamic-top')) &&
      Boolean(this.card.querySelector('#mm-history-list'));

    this.currentModal = 'mastermind';
    this.overlay.classList.remove('hidden');

    if (!alreadyOpen) {
      this.mastermindHistorySig = '';
      this.mastermindRenderedCount = 0;
      this.mastermindRenderedRoundKey = '';
      this.card.className = 'modal-card modal-wide';
      this.card.innerHTML = `
        <div class="modal-header">
          <h3>🔐 2F 书房 · 四色密码破译（1A2B 逻辑推理）</h3>
          <button type="button" class="icon-close-btn" data-close>✕</button>
        </div>
        <div id="mm-dynamic-top"></div>
        <div class="mm-history-section">
          <div class="sub-section-title" id="mm-history-title" style="margin-bottom:6px;"></div>
          <div class="mm-history-list" id="mm-history-list"></div>
        </div>
      `;
      this.card.querySelector('[data-close]')!.addEventListener('click', () => this.close());
    }

    this.syncMastermindContent();
  }

  private syncMastermindContent(): void {
    if (this.currentModal !== 'mastermind') return;
    const topEl = this.card.querySelector<HTMLDivElement>('#mm-dynamic-top');
    const titleEl = this.card.querySelector<HTMLDivElement>('#mm-history-title');
    const listEl = this.card.querySelector<HTMLDivElement>('#mm-history-list');
    if (!topEl || !titleEl || !listEl) {
      this.openMastermind();
      return;
    }

    const prevCardScrollTop = this.card.scrollTop;
    const prevListScrollTop = listEl.scrollTop;
    const prevRoundKey = this.mastermindRenderedRoundKey;

    this.clearMastermindRaceTimer();

    const { state, bestSteps, localRole, connected, localName, partnerName } =
      this.hooks.getMastermindState();
    const isRace = state.mode === 'race';
    const mySlot: 'host' | 'guest' = localRole === 'guest' ? 'guest' : 'host';
    const partnerSlot: 'host' | 'guest' = mySlot === 'host' ? 'guest' : 'host';
    const myRace = isRace ? state.raceProgress?.[mySlot] : undefined;
    const partnerRace = isRace ? state.raceProgress?.[partnerSlot] : undefined;

    const myFinished = isRace ? Boolean(myRace?.finished) : state.phase === 'won' || state.phase === 'lost';
    const baseRoundKey = `${state.mode}:${state.round}`;
    if (baseRoundKey !== this.mastermindSpectateRoundKey) {
      this.mastermindSpectateRoundKey = baseRoundKey;
      this.mastermindSpectateView = false;
      this.mastermindSpectateManual = false;
    }

    const canSpectatePartner = isRace && myFinished && connected;
    if (canSpectatePartner && !this.mastermindSpectateManual && !partnerRace?.finished) {
      this.mastermindSpectateView = true;
    }
    const spectatingPartner = canSpectatePartner && this.mastermindSpectateView;
    const activeGuesses = isRace
      ? spectatingPartner
        ? partnerRace?.guesses ?? []
        : myRace?.guesses ?? []
      : state.guesses;
    const partnerRemainSteps = Math.max(0, state.maxAttempts - (partnerRace?.guesses?.length ?? partnerRace?.steps ?? 0));
    const partnerLiveDraft: Array<number | null> =
      Array.isArray(partnerRace?.currentDraft) && partnerRace.currentDraft.length === 4
        ? partnerRace.currentDraft
        : [null, null, null, null];
    const isSetter =
      state.mode === 'versus' &&
      (localRole === 'solo' || localRole === state.setterRole);
    const canGuess =
      isRace
        ? !myFinished && state.phase === 'playing'
        : state.phase === 'playing' &&
          (state.mode === 'coop' || localRole === 'solo' || localRole !== state.setterRole);

    const activeDraft =
      state.phase === 'setting_secret' ? this.mastermindSecretDraft : this.mastermindDraft;
    const draftComplete = activeDraft.every((v) => v !== null);
    const remainSteps = Math.max(0, state.maxAttempts - activeGuesses.length);

    const renderPeg = (colorId: number | null, slotIdx?: number, clickable = false) => {
      if (colorId === null) {
        return `<button type="button" class="mm-peg empty" ${slotIdx !== undefined ? `data-mm-slot="${slotIdx}"` : ''} ${clickable ? '' : 'disabled'}>?</button>`;
      }
      const c = MASTERMIND_COLORS[colorId] ?? MASTERMIND_COLORS[0];
      return `<button type="button" class="mm-peg filled" style="background:${c.hex}; border-color:${c.border};" ${slotIdx !== undefined ? `data-mm-slot="${slotIdx}"` : ''} ${clickable ? '' : 'disabled'} title="${c.name}">${c.short}</button>`;
    };

    const renderHistoryRow = (
      g: { guess: number[]; exact: number; misplaced: number; byName: string },
      idx: number
    ) => `
      <div class="mm-history-row ${g.exact === 4 ? 'solved' : ''}">
        <span class="mm-step-num">#${idx + 1}</span>
        <div class="mm-history-pegs">
          ${g.guess.map((c) => renderPeg(c)).join('')}
        </div>
        <div class="mm-feedback-badges">
          <span class="mm-badge exact">🟢 ${g.exact} 全对</span>
          <span class="mm-badge misplaced">🟡 ${g.misplaced} 位错</span>
        </div>
        <span class="mm-by">${this.escape(g.byName)}</span>
      </div>
    `;

    const raceElapsedNow =
      isRace && state.startedAt
        ? myRace?.finished
          ? myRace.elapsedMs
          : Date.now() - state.startedAt
        : 0;
    const partnerElapsedNow =
      isRace && state.startedAt
        ? partnerRace?.finished
          ? partnerRace.elapsedMs
          : Date.now() - state.startedAt
        : 0;

    let raceWinnerLabel = '';
    if (isRace && (myRace?.finished || partnerRace?.finished)) {
      if (connected && partnerRace) {
        if (myRace?.won && partnerRace.won) {
          raceWinnerLabel =
            myRace.elapsedMs < partnerRace.elapsedMs
              ? `🏆 ${this.escape(localName)} 速度更快胜出！`
              : partnerRace.elapsedMs < myRace.elapsedMs
                ? `🏆 ${this.escape(partnerName)} 速度更快胜出！`
                : '🤝 两人毫秒不差平手！';
        } else if (myRace?.won && partnerRace.finished && !partnerRace.won) {
          raceWinnerLabel = `🏆 ${this.escape(localName)} 破译成功胜出！`;
        } else if (partnerRace.won && myRace?.finished && !myRace.won) {
          raceWinnerLabel = `🏆 ${this.escape(partnerName)} 破译成功胜出！`;
        } else if (myRace?.won) {
          raceWinnerLabel = `⚡ ${this.escape(localName)} 已率先破译！等待 ${this.escape(partnerName)} 完成...`;
        } else if (partnerRace.won) {
          raceWinnerLabel = `⚡ ${this.escape(partnerName)} 已率先破译（${this.formatRaceMs(partnerRace.elapsedMs)} · ${partnerRace.steps} 步）！加油冲刺～`;
        } else {
          raceWinnerLabel = '😅 双方均未在 8 步内破译密码';
        }
      } else if (myRace?.finished) {
        raceWinnerLabel = myRace.won
          ? `🎉 竞速破译完成！用时 ${this.formatRaceMs(myRace.elapsedMs)}（${myRace.steps} 步）`
          : '😅 8 步已用完，本次竞速未能破译～';
      }
    }

    topEl.innerHTML = `
      <div class="mm-top-bar">
        <div class="cal-mode-pills">
          <button type="button" class="tool-chip ${state.mode === 'coop' ? 'active' : ''}" data-mm-mode="coop">🤝 协力破译</button>
          <button type="button" class="tool-chip ${state.mode === 'race' ? 'active' : ''}" data-mm-mode="race">⏱️ 双人计时竞速</button>
          <button type="button" class="tool-chip ${state.mode === 'versus' ? 'active' : ''}" data-mm-mode="versus">⚔️ 互设密码对战</button>
        </div>
        <div class="mm-record-chip">
          🏆 最佳破译：<strong>${bestSteps !== null ? `${bestSteps} 步` : '暂无记录'}</strong>
        </div>
      </div>

      ${
        isRace
          ? `
        <div class="mm-race-hud">
          <div class="mm-stopwatch-pill">
            <span>⏱️ 用时</span>
            <strong id="mm-race-timer">${this.formatRaceMs(raceElapsedNow)}</strong>
          </div>
          <div class="mm-partner-race-pill">
            ${
              connected
                ? partnerRace?.finished
                  ? partnerRace.won
                    ? `⚡ ${this.escape(partnerName)} 已破译 · ${this.formatRaceMs(partnerRace.elapsedMs)} (${partnerRace.steps}步)`
                    : `😅 ${this.escape(partnerName)} 已用尽 8 步`
                  : `🧩 ${this.escape(partnerName)} 进度：已猜 <strong>${partnerRace?.steps ?? 0}</strong>/8 步（独立破译中）`
                : '🎯 单人计时练习中（联机后互不剧透同场竞速）'
            }
          </div>
        </div>
      `
          : ''
      }

      <div class="mm-rule-tip">
        规则：破解 <strong>4 位不重复颜色密码</strong>（共 6 种颜色，最多 8 步）。每次猜测右侧反馈
        <span class="mm-badge exact">🟢 颜色与位置全对</span> 与
        <span class="mm-badge misplaced">🟡 颜色对但位置错</span>${isRace ? '（竞速模式下双方独立猜测互不剧透）' : ''}。
      </div>

      ${
        state.phase === 'setting_secret'
          ? isSetter
            ? `
            <div class="mm-setup-box">
              <div class="mm-setup-title">🔒 请由你设定 4 位不重复颜色密码（${connected ? '伙伴不可见，设好后由伙伴破译' : '单人演练模式：设好后可自己测试破译'}）</div>
              <div class="mm-slot-row">
                ${activeDraft.map((c, idx) => renderPeg(c, idx, true)).join('')}
              </div>
              <div class="mm-palette-row">
                ${MASTERMIND_COLORS.map((c) => {
                  const used = activeDraft.includes(c.id);
                  return `<button type="button" class="mm-pal-btn ${used ? 'used' : ''}" data-mm-pick="${c.id}" style="background:${c.hex}; border-color:${c.border};" ${used ? 'disabled' : ''}>${c.short}</button>`;
                }).join('')}
              </div>
              <div class="inline-row" style="justify-content:center; gap:8px; margin-top:8px;">
                <button type="button" class="btn-secondary" id="mm-clear-draft">⌫ 清空</button>
                <button type="button" class="btn-primary" id="mm-lock-secret" ${draftComplete ? '' : 'disabled'}>🔒 锁定密码开始挑战</button>
              </div>
            </div>
          `
            : `
            <div class="mm-wait-box">
              ⏳ 正在等待 <strong>${this.escape(state.setterName)}</strong> 在书房密码箱中设定 4 位秘密颜色密码...
            </div>
          `
          : ''
      }

      ${
        isRace && (myRace?.finished || partnerRace?.finished)
          ? `
        <div class="mm-race-summary-card">
          <div class="mm-race-sum-head">
            <strong>⚡ 竞速战绩对比卡片</strong>
            <span>${raceWinnerLabel}</span>
          </div>
          <div class="mm-race-cols">
            <div class="mm-race-col ${myRace?.won ? 'win' : ''}">
              <div class="mrc-name">👤 ${this.escape(localName)}（我）</div>
              <div class="mrc-stat">${myRace?.finished ? (myRace.won ? `✅ ${this.formatRaceMs(myRace.elapsedMs)} · ${myRace.steps} 步` : `❌ 未破译 · 8 步`) : `⏳ 破译中 (${myRace?.steps ?? 0}/8)`}</div>
            </div>
            ${
              connected
                ? `
              <div class="mm-race-col ${partnerRace?.won ? 'win' : ''}">
                <div class="mrc-name">💚 ${this.escape(partnerName)}（伙伴）</div>
                <div class="mrc-stat">${partnerRace?.finished ? (partnerRace.won ? `✅ ${this.formatRaceMs(partnerRace.elapsedMs)} · ${partnerRace.steps} 步` : `❌ 未破译 · 8 步`) : `⏳ 破译中 (${partnerRace?.steps ?? 0}/8)`}</div>
              </div>
            `
                : ''
            }
          </div>
          ${
            myFinished
              ? `
            <div class="inline-row" style="justify-content:space-between; gap:8px; flex-wrap:wrap; margin-top:8px;">
              <div class="inline-row" style="gap:6px; align-items:center;">
                <span style="font-size:12px;">本局密码：</span>
                ${state.secret.map((c) => renderPeg(c)).join('')}
              </div>
              <button type="button" class="btn-primary" id="mm-new-round">🔄 再来一局竞速</button>
            </div>
            ${
              canSpectatePartner
                ? `
              <div class="mm-spectate-tabs">
                <button type="button" class="mm-spectate-tab ${spectatingPartner ? 'active' : ''}" data-mm-spectate="partner">
                  ${!partnerRace?.finished ? '<span class="mm-live-dot"></span>' : '👀'}
                  实时观战 ${this.escape(partnerName)}（${partnerRace?.finished ? (partnerRace.won ? '已破译' : '8步结束') : `剩 ${partnerRemainSteps} 步`}）
                </button>
                <button type="button" class="mm-spectate-tab ${!spectatingPartner ? 'active' : ''}" data-mm-spectate="mine">
                  📜 我的记录（${myRace?.steps ?? 0}/${state.maxAttempts} 步）
                </button>
              </div>
            `
                : ''
            }
          `
              : ''
          }
        </div>
      `
          : ''
      }

      ${
        spectatingPartner
          ? `
        <div class="mm-spectate-live-box">
          <div class="mm-spectate-live-head">
            <span class="mm-spectate-title">
              ${!partnerRace?.finished ? '<span class="mm-live-dot"></span>' : '🏁'}
              <strong>${this.escape(partnerName)}</strong> ${partnerRace?.finished ? (partnerRace.won ? '已完成破译！' : '已用完 8 步机会') : '正在实时推理破译中…'}
            </span>
            <span class="mm-spectate-meta">
              ⏱️ <strong id="mm-partner-race-timer">${this.formatRaceMs(partnerElapsedNow)}</strong>
              · 剩余 <strong>${partnerRemainSteps}</strong> / ${state.maxAttempts} 步
            </span>
          </div>
          ${
            !partnerRace?.finished
              ? `
            <div class="mm-spectate-draft-row">
              <span class="mm-spectate-draft-lbl">当前配对序列：</span>
              <div class="mm-history-pegs">
                ${partnerLiveDraft.map((c) => renderPeg(c)).join('')}
              </div>
            </div>
          `
              : ''
          }
        </div>
      `
          : ''
      }

      ${
        !isRace && (state.phase === 'won' || state.phase === 'lost')
          ? `
        <div class="mm-result-banner ${state.phase}">
          <div>
            <strong>
              ${
                state.phase === 'won'
                  ? `🎉 密码破译成功！共用了 ${state.guesses.length} 步${state.winnerName ? `（由 ${this.escape(state.winnerName)} 完成最后一击）` : ''}！`
                  : `😅 8 步已用完，本次未能破译密码～`
              }
            </strong>
            <div class="inline-row" style="gap:6px; margin-top:6px; align-items:center;">
              <span style="font-size:12px;">正确密码：</span>
              ${state.secret.map((c) => renderPeg(c)).join('')}
            </div>
          </div>
          <button type="button" class="btn-primary" id="mm-new-round">🔄 再来一局${state.mode === 'versus' ? '（互换设密）' : ''}</button>
        </div>
      `
          : ''
      }

      ${
        state.phase === 'playing' && (!isRace || !myFinished)
          ? `
        <div class="mm-input-panel">
          <div class="mm-input-head">
            <span>
              ${
                canGuess
                  ? `🧩 选择 4 个不重复颜色提交猜测（剩余 <strong>${remainSteps}</strong> / ${state.maxAttempts} 步）`
                  : `👀 你是本局设密方，正观看伙伴推理破译（剩余 ${remainSteps} / ${state.maxAttempts} 步）`
              }
            </span>
            <button type="button" class="chip-btn" id="mm-new-round">🔄 重开</button>
          </div>
          ${
            canGuess
              ? `
            <div class="mm-slot-row">
              ${activeDraft.map((c, idx) => renderPeg(c, idx, true)).join('')}
            </div>
            <div class="mm-palette-row">
              ${MASTERMIND_COLORS.map((c) => {
                const used = activeDraft.includes(c.id);
                return `<button type="button" class="mm-pal-btn ${used ? 'used' : ''}" data-mm-pick="${c.id}" style="background:${c.hex}; border-color:${c.border};" ${used ? 'disabled' : ''}>${c.short}</button>`;
              }).join('')}
            </div>
            <div class="inline-row" style="justify-content:center; gap:8px; margin-top:8px;">
              <button type="button" class="btn-secondary" id="mm-clear-draft">⌫ 清空</button>
              <button type="button" class="btn-primary" id="mm-submit-guess" ${draftComplete ? '' : 'disabled'}>🚀 提交猜测</button>
            </div>
          `
              : `
            <div class="inline-row" style="justify-content:center; gap:6px; margin-top:6px;">
              <span style="font-size:12px; color:#755844;">你设定的秘密密码：</span>
              ${state.secret.map((c) => renderPeg(c)).join('')}
            </div>
          `
          }
        </div>
      `
          : ''
      }
    `;

    // Update history title & incrementally sync #mm-history-list WITHOUT remounting or resetting scrollTop
    titleEl.textContent = spectatingPartner
      ? `👀 实时观战 · ${partnerName} 的推理记录（${activeGuesses.length} / ${state.maxAttempts} 步 · 剩余 ${partnerRemainSteps} 步）`
      : `📜 ${isRace ? '我的竞速推理记录' : '历史推理记录'}（共 ${activeGuesses.length} / ${state.maxAttempts} 步${isRace ? ' · 仅自己可见' : ' · 双端同步'}）`;

    const viewKey = spectatingPartner ? 'spectate' : 'mine';
    const roundKey = `${state.mode}:${state.round}:${mySlot}:${state.maxAttempts}:${viewKey}`;
    const histSig = `${roundKey}:${activeGuesses.length}:${activeGuesses
      .map((g) => `${g.createdAt}_${g.guess.join('')}_${g.exact}_${g.misplaced}`)
      .join('|')}`;

    if (histSig !== this.mastermindHistorySig) {
      if (
        roundKey === this.mastermindRenderedRoundKey &&
        activeGuesses.length > this.mastermindRenderedCount &&
        this.mastermindRenderedCount > 0
      ) {
        listEl.querySelector('.empty-tip')?.remove();
        let appendHtml = '';
        for (let i = this.mastermindRenderedCount; i < activeGuesses.length; i++) {
          appendHtml += renderHistoryRow(activeGuesses[i], i);
        }
        listEl.insertAdjacentHTML('beforeend', appendHtml);
      } else {
        listEl.innerHTML =
          activeGuesses.length === 0
            ? `<div class="empty-tip" style="padding:12px 6px; text-align:center; color:#755844;">${
                spectatingPartner
                  ? `👀 ${this.escape(partnerName)} 正在思考第一步颜色组合，提交后会实时出现在这里…`
                  : '还没有提交猜测，挑选 4 种颜色开始第一轮推理吧！'
              }</div>`
            : activeGuesses.map((g, idx) => renderHistoryRow(g, idx)).join('');
      }
      this.mastermindRenderedRoundKey = roundKey;
      this.mastermindRenderedCount = activeGuesses.length;
      this.mastermindHistorySig = histSig;
    }

    // Lock scroll positions across snapshots/updates within the same round
    this.card.scrollTop = prevCardScrollTop;
    if (roundKey === prevRoundKey) {
      listEl.scrollTop = prevListScrollTop;
    }

    const needLiveClock =
      isRace &&
      Boolean(state.startedAt) &&
      (!myFinished || (spectatingPartner && !partnerRace?.finished));
    if (needLiveClock && state.startedAt) {
      const startMs = state.startedAt;
      this.mastermindRaceTimer = window.setInterval(() => {
        if (this.currentModal !== 'mastermind') {
          this.clearMastermindRaceTimer();
          return;
        }
        const elapsedText = this.formatRaceMs(Date.now() - startMs);
        if (!myFinished) {
          const timerEl = this.card.querySelector('#mm-race-timer');
          if (timerEl) timerEl.textContent = elapsedText;
        }
        if (spectatingPartner && !partnerRace?.finished) {
          const partnerTimerEl = this.card.querySelector('#mm-partner-race-timer');
          if (partnerTimerEl) partnerTimerEl.textContent = elapsedText;
        }
      }, 100);
    }

    topEl.querySelectorAll<HTMLButtonElement>('[data-mm-spectate]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const wantPartner = btn.dataset.mmSpectate === 'partner';
        this.mastermindSpectateManual = true;
        this.mastermindSpectateView = wantPartner;
        this.hooks.onPlayMastermindPegClick?.(wantPartner ? 2 : 0);
        this.syncMastermindContent();
      });
    });

    topEl.querySelectorAll<HTMLButtonElement>('[data-mm-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.mmMode as 'coop' | 'versus' | 'race';
        this.mastermindDraft = [null, null, null, null];
        this.mastermindSecretDraft = [null, null, null, null];
        this.hooks.onPlayMastermindPegClick?.(1);
        this.hooks.onMastermindStartMode(mode);
        this.syncMastermindContent();
      });
    });

    topEl.querySelectorAll<HTMLButtonElement>('[data-mm-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const colorId = Number(btn.dataset.mmPick);
        const targetArr =
          state.phase === 'setting_secret' ? this.mastermindSecretDraft : this.mastermindDraft;
        if (targetArr.includes(colorId)) return;
        const emptyIdx = targetArr.findIndex((v) => v === null);
        if (emptyIdx === -1) return;
        targetArr[emptyIdx] = colorId;
        this.hooks.onPlayMastermindPegClick?.(emptyIdx);
        if (isRace && state.phase === 'playing') {
          this.hooks.onMastermindRaceDraftChange?.([...this.mastermindDraft]);
        }
        this.syncMastermindContent();
      });
    });

    topEl.querySelectorAll<HTMLButtonElement>('[data-mm-slot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const slotIdx = Number(btn.dataset.mmSlot);
        const targetArr =
          state.phase === 'setting_secret' ? this.mastermindSecretDraft : this.mastermindDraft;
        targetArr[slotIdx] = null;
        this.hooks.onPlayMastermindPegClick?.(-1);
        if (isRace && state.phase === 'playing') {
          this.hooks.onMastermindRaceDraftChange?.([...this.mastermindDraft]);
        }
        this.syncMastermindContent();
      });
    });

    topEl.querySelector('#mm-clear-draft')?.addEventListener('click', () => {
      if (state.phase === 'setting_secret') {
        this.mastermindSecretDraft = [null, null, null, null];
      } else {
        this.mastermindDraft = [null, null, null, null];
      }
      this.hooks.onPlayMastermindPegClick?.(-2);
      if (isRace && state.phase === 'playing') {
        this.hooks.onMastermindRaceDraftChange?.([...this.mastermindDraft]);
      }
      this.syncMastermindContent();
    });

    topEl.querySelector('#mm-lock-secret')?.addEventListener('click', () => {
      if (this.mastermindSecretDraft.some((v) => v === null)) return;
      const secret = this.mastermindSecretDraft as number[];
      this.mastermindSecretDraft = [null, null, null, null];
      this.mastermindDraft = [null, null, null, null];
      this.hooks.onPlayMastermindPegClick?.(3);
      this.hooks.onMastermindSetSecret(secret);
      this.syncMastermindContent();
    });

    topEl.querySelector('#mm-submit-guess')?.addEventListener('click', () => {
      if (this.mastermindDraft.some((v) => v === null)) return;
      const guess = this.mastermindDraft as number[];
      this.mastermindDraft = [null, null, null, null];
      this.hooks.onPlayMastermindPegClick?.(2);
      this.hooks.onMastermindSubmitGuess(guess);
      this.syncMastermindContent();
    });

    topEl.querySelector('#mm-new-round')?.addEventListener('click', () => {
      this.mastermindDraft = [null, null, null, null];
      this.mastermindSecretDraft = [null, null, null, null];
      this.hooks.onPlayMastermindPegClick?.(0);
      this.hooks.onMastermindNewRound();
      this.syncMastermindContent();
    });
  }

  // === A1i. 1F Mini Pet Piglet Care, Dress-up & Outdoor Treasure Encyclopedia ===
  public openPiglet(): void {
    this.currentModal = 'piglet';
    this.overlay.classList.remove('hidden');

    const pig = this.hooks.getPigletState();
    const lv = getPigAffectionLevel(pig.affection);
    const lvProg = pig.affection % 100;
    const isOutdoor = pig.floor === 'yard' || pig.floor === 'lake';
    const foundCount = PIG_TREASURES.filter((t) => (pig.treasures[t.id] ?? 0) > 0).length;

    this.card.className = 'modal-card modal-wide';
    this.card.innerHTML = `
      <div class="modal-header">
        <h3>🐷 ${tx('迷你宠物猪 · 治愈养成与寻宝', 'Babi Mini · Rawat & Berburu Harta')}</h3>
        <button type="button" class="icon-close-btn" data-close>✕</button>
      </div>

      <div class="pig-hero-card">
        <div class="pig-hero-left">
          <div class="pig-avatar-badge ${pig.dirty ? 'dirty' : ''}">
            ${pig.dirty ? '🐷💩' : pig.pose === 'sleep' ? '🐷💤' : '🐷'}
          </div>
          <div>
            <div class="inline-row" style="gap:6px; align-items:center; flex-wrap:wrap;">
              <input type="text" id="pig-name-input" class="pig-name-input" value="${this.escape(pig.name)}" maxlength="12" placeholder="给小猪起个名字" />
              <button type="button" class="chip-btn" id="pig-rename-btn">改名</button>
              <span class="pig-lv-pill">❤️ 亲密 Lv.${lv}</span>
            </div>
            <div class="pig-status-sub">
              ${tx('所在区域', 'Lokasi')}：<strong>${formatFloorName(pig.floor)}</strong> ·
              ${tx('状态', 'Status')}：<strong>${pig.dirty ? tx('沾泥小花猪（快洗泡泡澡）', 'Kotor lumpur (ayo mandi busa!)') : pig.isSleeping || pig.pose === 'sleep' ? `${tx('香甜熟睡中 💤', 'Tidur nyenyak 💤')}${pig.hasBlanket ? ` · ${tx('已盖小毛毯 🧸', 'Berselimut 🧸')}` : ''}` : tx('粉嫩干净 ✨', 'Bersih & manis ✨')}</strong>
            </div>
          </div>
        </div>
        <button type="button" class="btn-${pig.followingPlayer ? 'warm' : 'primary'}" id="pig-follow-btn" style="flex-shrink:0;">
          ${pig.followingPlayer ? '🏠 取消跟随（自由散步）' : '🚶 带它一起散步'}
        </button>
      </div>

      <div class="pig-bars-grid">
        <div class="pig-bar-item">
          <div class="pig-bar-head"><span>🥕 饱食度</span><strong>${pig.hunger}%</strong></div>
          <div class="pig-bar-track"><div class="pig-bar-fill hunger" style="width:${pig.hunger}%"></div></div>
        </div>
        <div class="pig-bar-item">
          <div class="pig-bar-head"><span>💕 亲密度进度 (Lv.${lv})</span><strong>${lvProg}/100</strong></div>
          <div class="pig-bar-track"><div class="pig-bar-fill love" style="width:${lvProg}%"></div></div>
        </div>
      </div>

      <div class="pig-actions-grid">
        <button type="button" class="pig-act-btn" id="pig-pet-btn">
          <span>🤚</span><strong>抚摸 / 挠肚皮</strong><small>四脚朝天打滚冒爱心</small>
        </button>
        <button type="button" class="pig-act-btn ${pig.dirty ? 'highlight' : ''}" id="pig-bath-btn">
          <span>🫧</span><strong>泡泡洗澡</strong><small>${pig.dirty ? '洗掉泥巴变回粉嫩' : '香喷喷洗个泡泡浴'}</small>
        </button>
        <button type="button" class="pig-act-btn ${pig.sniffSpot?.active ? 'highlight' : ''}" id="pig-sniff-btn">
          <span>${pig.sniffSpot?.active ? '⛏️' : '👃'}</span>
          <strong>${pig.sniffSpot?.active ? '挖掘发现的宝藏！' : '嗅探松露与宝藏'}</strong>
          <small>${pig.sniffSpot?.active ? '小猪在户外发现目标了' : isOutdoor ? '在草地林间嗅探寻宝' : '带去庭院/湖畔可触发'}</small>
        </button>
        <button type="button" class="pig-act-btn ${pig.isSleeping ? 'highlight' : ''}" id="pig-sleep-btn">
          <span>${pig.isSleeping ? '☀️' : '😴'}</span>
          <strong>${pig.isSleeping ? '轻声唤醒' : '哄它睡觉'}</strong>
          <small>${pig.isSleeping ? '伸个懒腰起身散步' : '回小猪窝或床边陪睡'}</small>
        </button>
        <button type="button" class="pig-act-btn ${pig.hasBlanket ? 'highlight' : ''}" id="pig-blanket-btn" ${pig.isSleeping || pig.pose === 'sleep' ? '' : 'disabled'}>
          <span>🧸</span>
          <strong>${pig.hasBlanket ? '掀开小毛毯' : '盖上小毛毯'}</strong>
          <small>${pig.isSleeping || pig.pose === 'sleep' ? '暖绒格子小毛毯' : '睡着后才能盖毛毯哦'}</small>
        </button>
      </div>

      <div class="pig-section">
        <div class="sub-section-title" style="margin-bottom:6px;">🍽️ 投喂小猪美食（低头拱食 + 开心转圈）</div>
        <div class="pig-feed-grid">
          ${PIG_FEED_OPTIONS.map(
            (f) => `
              <button type="button" class="pig-feed-btn" data-pig-feed="${f.id}">
                <span class="pf-icon">${f.icon}</span>
                <strong>${f.name}</strong>
                <small>+${f.hungerGain}饱食 · +${f.affectionGain}亲密</small>
              </button>
            `
          ).join('')}
        </div>
      </div>

      <div class="pig-section">
        <div class="sub-section-title" style="margin-bottom:6px;">🎀 小猪穿戴饰品（实时显示 & 云存档）</div>
        <div class="cal-mode-pills">
          ${PIG_ACCESSORIES.map(
            (a) =>
              `<button type="button" class="tool-chip ${pig.accessory === a.id ? 'active' : ''}" data-pig-acc="${a.id}">${a.icon} ${a.name}</button>`
          ).join('')}
        </div>
      </div>

      <div class="pig-section" style="margin-bottom:0;">
        <div class="sub-section-title" style="margin-bottom:6px;">📖 小猪寻宝图鉴（已收集 ${foundCount} / ${PIG_TREASURES.length} 种）</div>
        <div class="pig-treasure-grid">
          ${PIG_TREASURES.map((t) => {
            const cnt = pig.treasures[t.id] ?? 0;
            const unlocked = cnt > 0;
            return `
              <div class="pig-treasure-card ${unlocked ? 'unlocked' : 'locked'}">
                <div class="pt-icon">${unlocked ? t.icon : '❓'}</div>
                <div class="pt-info">
                  <div class="pt-head">
                    <strong>${unlocked ? t.name : '未发现宝藏'}</strong>
                    <span class="pt-tag">${unlocked ? `×${cnt}` : t.rarity}</span>
                  </div>
                  <small>${unlocked ? t.desc : '带小猪去庭院或湖畔散步嗅探即可发现～'}</small>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;

    this.card.querySelector('[data-close]')!.addEventListener('click', () => this.close());

    this.card.querySelector('#pig-rename-btn')!.addEventListener('click', () => {
      const inp = this.card.querySelector<HTMLInputElement>('#pig-name-input')!;
      const nextName = inp.value.trim();
      if (nextName) {
        this.hooks.onPigletRename(nextName);
        this.openPiglet();
      }
    });

    this.card.querySelector('#pig-follow-btn')!.addEventListener('click', () => {
      this.hooks.onPigletToggleFollow();
      this.openPiglet();
    });

    this.card.querySelector('#pig-pet-btn')!.addEventListener('click', () => {
      this.hooks.onPigletPet();
      this.openPiglet();
    });

    this.card.querySelector('#pig-bath-btn')!.addEventListener('click', () => {
      this.hooks.onPigletBath();
      this.openPiglet();
    });

    this.card.querySelector('#pig-sniff-btn')!.addEventListener('click', () => {
      this.hooks.onPigletSniffOrDig();
      this.openPiglet();
    });

    this.card.querySelector('#pig-sleep-btn')?.addEventListener('click', () => {
      this.hooks.onPigletToggleSleep();
      this.openPiglet();
    });

    this.card.querySelector('#pig-blanket-btn')?.addEventListener('click', () => {
      this.hooks.onPigletToggleBlanket();
      this.openPiglet();
    });

    this.card.querySelectorAll<HTMLButtonElement>('[data-pig-feed]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.hooks.onPigletFeed(btn.dataset.pigFeed as 'carrot' | 'apple' | 'cake' | 'sweet_potato');
        this.openPiglet();
      });
    });

    this.card.querySelectorAll<HTMLButtonElement>('[data-pig-acc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.hooks.onPigletAccessory(btn.dataset.pigAcc as PigAccessory);
        this.openPiglet();
      });
    });
  }

  // === A1j. Co-op 1:1 Pixel Christmas Tree Designer Studio ===
  private syncTreeDesignerControlsOnly(): void {
    if (this.currentModal !== 'tree_designer') return;
    const cfg = this.hooks.getTreeConfig();
    this.card.querySelectorAll<HTMLButtonElement>('[data-td-foliage]').forEach((b) => {
      b.classList.toggle('active', b.dataset.tdFoliage === cfg.foliage);
    });
    this.card.querySelectorAll<HTMLButtonElement>('[data-td-topper]').forEach((b) => {
      b.classList.toggle('active', b.dataset.tdTopper === cfg.topper);
    });
    this.card.querySelectorAll<HTMLButtonElement>('[data-td-lights]').forEach((b) => {
      b.classList.toggle('active', b.dataset.tdLights === cfg.lights);
    });
    this.card.querySelectorAll<HTMLButtonElement>('[data-td-base]').forEach((b) => {
      b.classList.toggle('active', cfg.baseItems.includes(b.dataset.tdBase as TreeBaseItemId));
    });
    const plaque = this.card.querySelector<HTMLInputElement>('#td-plaque-input');
    if (plaque && document.activeElement !== plaque && plaque.value !== cfg.plaqueText) {
      plaque.value = cfg.plaqueText;
    }
  }

  public openTreeDesigner(): void {
    this.currentModal = 'tree_designer';
    this.overlay.classList.remove('hidden');
    this.clearTreeDesignerRaf();

    const cfg = this.hooks.getTreeConfig();
    const env = this.hooks.getEnv();

    this.card.className = 'modal-card modal-wide';
    this.card.innerHTML = `
      <div class="modal-header">
        <h3>🎨 自主装扮 1F 圣诞树 · 双人协作设计台</h3>
        <button type="button" class="icon-close-btn" data-close>✕</button>
      </div>

      <div class="td-layout">
        <div class="td-preview-col">
          <div id="td-collab-badge" class="td-collab-badge">✨ 点选右侧挂件再点击树冠 14 个槽位即可挂上（支持双人实时协作）</div>
          <div class="td-canvas-wrap">
            <canvas id="td-tree-canvas" width="260" height="340"></canvas>
          </div>
          <div class="inline-row" style="gap:6px; justify-content:center; flex-wrap:wrap; margin-top:6px;">
            <button type="button" class="chip-btn" id="td-random-btn">🎲 随机灵感搭配</button>
            <button type="button" class="chip-btn" id="td-clear-ornaments">🗑️ 清空挂件</button>
          </div>
        </div>

        <div class="td-controls-col">
          <div class="td-section">
            <div class="sub-section-title">1. 树身风格</div>
            <div class="cal-mode-pills">
              ${TREE_FOLIAGE_OPTIONS.map(
                (f) => `<button type="button" class="tool-chip ${cfg.foliage === f.id ? 'active' : ''}" data-td-foliage="${f.id}"><span class="td-dot" style="background:${f.swatch}"></span>${f.name}</button>`
              ).join('')}
            </div>
          </div>

          <div class="td-section">
            <div class="sub-section-title">2. 树顶星 & 灯串模式</div>
            <div class="cal-mode-pills" style="margin-bottom:6px;">
              ${TREE_TOPPER_OPTIONS.map(
                (t) => `<button type="button" class="tool-chip ${cfg.topper === t.id ? 'active' : ''}" data-td-topper="${t.id}">${t.icon} ${t.name}</button>`
              ).join('')}
            </div>
            <div class="cal-mode-pills">
              ${TREE_LIGHT_OPTIONS.map(
                (l) => `<button type="button" class="tool-chip ${cfg.lights === l.id ? 'active' : ''}" data-td-lights="${l.id}">${l.icon} ${l.name}</button>`
              ).join('')}
            </div>
          </div>

          <div class="td-section">
            <div class="sub-section-title">3. 选好挂件后点击左侧树上 14 个圆圈挂点</div>
            <div class="td-orn-tray">
              ${TREE_ORNAMENT_OPTIONS.map(
                (o) => `<button type="button" class="td-orn-btn ${this.selectedOrnament === o.id ? 'active' : ''}" data-td-orn="${o.id}" title="${o.name}"><span>${o.icon}</span><small>${o.name}</small></button>`
              ).join('')}
              <button type="button" class="td-orn-btn ${this.selectedOrnament === null ? 'active' : ''}" data-td-orn="none" title="取下挂件"><span>🧹</span><small>取下挂件</small></button>
            </div>
          </div>

          <div class="td-section" style="margin-bottom:0;">
            <div class="sub-section-title">4. 树下礼盒（最多 3 个）& 纪念木牌</div>
            <div class="cal-mode-pills" style="margin-bottom:7px;">
              ${TREE_BASE_ITEM_OPTIONS.map(
                (b) => `<button type="button" class="tool-chip ${cfg.baseItems.includes(b.id) ? 'active' : ''}" data-td-base="${b.id}">${b.icon} ${b.name}</button>`
              ).join('')}
            </div>
            <div class="inline-row" style="gap:6px;">
              <input type="text" id="td-plaque-input" value="${this.escape(cfg.plaqueText)}" maxlength="20" placeholder="树下木牌签名（如 2026 圣诞快乐）" style="flex:1;" />
              <button type="button" class="btn-primary" id="td-save-done" style="padding:7px 14px; flex-shrink:0;">✅ 完成摆设</button>
            </div>
          </div>
        </div>
      </div>
    `;

    const canvas = this.card.querySelector<HTMLCanvasElement>('#td-tree-canvas')!;
    const pctx = canvas.getContext('2d')!;
    pctx.imageSmoothingEnabled = false;
    const treeCx = 130;
    const treeCy = 294;
    const treeScale = 2.15;

    const renderLoop = (nowMs: number) => {
      if (this.currentModal !== 'tree_designer') return;
      const curCfg = this.hooks.getTreeConfig();
      const tSec = nowMs / 1000;
      pctx.clearRect(0, 0, canvas.width, canvas.height);

      // Cozy twilight indoor frame behind tree
      const bg = pctx.createLinearGradient(0, 0, 0, canvas.height);
      bg.addColorStop(0, '#36231a');
      bg.addColorStop(1, '#583928');
      pctx.fillStyle = bg;
      pctx.fillRect(0, 0, canvas.width, canvas.height);

      drawCustomChristmasTree(pctx, treeCx, treeCy, treeScale, curCfg, {
        tod: env.timeOfDay,
        timeSec: tSec,
        designerMode: true,
        selectedSlot: this.selectedTreeSlot,
        collabSlot: this.treeCollabSlot,
      });
      this.treeDesignerRaf = requestAnimationFrame(renderLoop);
    };
    this.treeDesignerRaf = requestAnimationFrame(renderLoop);

    canvas.addEventListener('click', (e) => {
      const rect = canvas.getBoundingClientRect();
      const px = ((e.clientX - rect.left) / rect.width) * canvas.width;
      const py = ((e.clientY - rect.top) / rect.height) * canvas.height;
      let bestIdx = -1;
      let bestD = 22;
      TREE_CANOPY_SLOTS.forEach((slot, idx) => {
        const sx = treeCx + slot.x * treeScale;
        const sy = treeCy + slot.y * treeScale;
        const d = Math.hypot(px - sx, py - sy);
        if (d < bestD) {
          bestD = d;
          bestIdx = idx;
        }
      });
      if (bestIdx !== -1) {
        this.selectedTreeSlot = bestIdx;
        const cur = this.hooks.getTreeConfig();
        const nextOrns = [...cur.ornaments];
        nextOrns[bestIdx] = this.selectedOrnament;
        this.hooks.onUpdateTreeConfig({ ...cur, ornaments: nextOrns }, bestIdx);
      }
    });

    this.card.querySelector('[data-close]')!.addEventListener('click', () => this.close());
    this.card.querySelector('#td-save-done')!.addEventListener('click', () => this.close());

    this.card.querySelectorAll<HTMLButtonElement>('[data-td-foliage]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cur = this.hooks.getTreeConfig();
        this.hooks.onUpdateTreeConfig({ ...cur, foliage: btn.dataset.tdFoliage as TreeFoliageStyle });
        this.syncTreeDesignerControlsOnly();
      });
    });

    this.card.querySelectorAll<HTMLButtonElement>('[data-td-topper]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cur = this.hooks.getTreeConfig();
        this.hooks.onUpdateTreeConfig({ ...cur, topper: btn.dataset.tdTopper as TreeTopperStyle });
        this.syncTreeDesignerControlsOnly();
      });
    });

    this.card.querySelectorAll<HTMLButtonElement>('[data-td-lights]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const cur = this.hooks.getTreeConfig();
        this.hooks.onUpdateTreeConfig({ ...cur, lights: btn.dataset.tdLights as TreeLightMode });
        this.syncTreeDesignerControlsOnly();
      });
    });

    this.card.querySelectorAll<HTMLButtonElement>('[data-td-orn]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = btn.dataset.tdOrn!;
        this.selectedOrnament = val === 'none' ? null : (val as TreeOrnamentId);
        this.card.querySelectorAll<HTMLButtonElement>('[data-td-orn]').forEach((b) => {
          b.classList.toggle('active', b === btn);
        });
      });
    });

    this.card.querySelectorAll<HTMLButtonElement>('[data-td-base]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.tdBase as TreeBaseItemId;
        const cur = this.hooks.getTreeConfig();
        const exists = cur.baseItems.includes(id);
        let nextBase: TreeBaseItemId[];
        if (exists) {
          nextBase = cur.baseItems.filter((x) => x !== id);
        } else {
          if (cur.baseItems.length >= 3) {
            this.hooks.onToast('树下最多摆 3 个礼盒/小火车摆件哦～');
            return;
          }
          nextBase = [...cur.baseItems, id];
        }
        this.hooks.onUpdateTreeConfig({ ...cur, baseItems: nextBase });
        this.syncTreeDesignerControlsOnly();
      });
    });

    const plaqueInp = this.card.querySelector<HTMLInputElement>('#td-plaque-input')!;
    plaqueInp.addEventListener('input', () => {
      const cur = this.hooks.getTreeConfig();
      this.hooks.onUpdateTreeConfig({ ...cur, plaqueText: plaqueInp.value.slice(0, 20) });
    });

    this.card.querySelector('#td-random-btn')!.addEventListener('click', () => {
      const cur = this.hooks.getTreeConfig();
      const rnd = createRandomTreeConfig();
      this.hooks.onUpdateTreeConfig({ ...rnd, plaqueText: cur.plaqueText || rnd.plaqueText });
      this.syncTreeDesignerControlsOnly();
    });

    this.card.querySelector('#td-clear-ornaments')!.addEventListener('click', () => {
      const cur = this.hooks.getTreeConfig();
      this.hooks.onUpdateTreeConfig({ ...cur, ornaments: new Array(14).fill(null) });
      this.syncTreeDesignerControlsOnly();
    });
  }

  private syncFishingCoopBarOnly(): void {
    const bar = this.card.querySelector('#fish-coop-bar');
    if (!bar) return;
    const { localSession, partnerSession } = this.hooks.getLakeState();
    bar.innerHTML = this.renderFishingCoopBarHtml(localSession, partnerSession);
  }

  private renderFishingCoopBarHtml(
    localSession: { count: number; maxCm: number; lastFishName: string },
    partnerSession: { name: string; count: number; maxCm: number; lastFishName: string } | null
  ): string {
    const localMax = localSession.maxCm > 0 ? `${localSession.maxCm.toFixed(1)}cm` : '--';
    const partnerHtml = partnerSession
      ? `<span class="fc-vs">VS</span><span>💕 ${this.escape(partnerSession.name)}：<strong>${partnerSession.count}</strong> 条 (${partnerSession.maxCm > 0 ? `${partnerSession.maxCm.toFixed(1)}cm` : '--'})</span>`
      : `<span class="fc-solo-tip">单人垂钓中 · 联机可实时比拼渔获尺寸</span>`;
    return `<span>👤 本轮：<strong>${localSession.count}</strong> 条 (${localMax})</span>${partnerHtml}`;
  }

  // === A1c. Lakeside Pier Relaxed One-Tap Fishing & 8-Tier Encyclopedia ===
  public openFishing(reset = true): void {
    this.currentModal = 'fishing';
    this.overlay.classList.remove('hidden');
    if (reset) {
      this.clearFishingTimers();
      this.fishingPhase = 'ready';
      this.fishingCatch = null;
      this.fishingActionDone = false;
      this.fishingBottleLoading = false;
      this.fishingBottleText = '';
      this.fishingBottleFromAi = false;
      this.fishingBottleSaved = false;
      this.fishingEscapedShake = false;
      this.fishingCelebrationActive = false;
    }

    const { bottleLetters, fishRecords: worldRecords, luckBoost, localSession, partnerSession } = this.hooks.getLakeState();
    const fishRecords = mergeFishRecords(worldRecords, loadLocalFishDex());
    const pityCount = loadFishPityCount();
    const discoveredCount = FISH_SPECIES.filter((s) => (fishRecords[s.id]?.count ?? 0) > 0).length;
    const totalPoints = FISH_SPECIES.reduce(
      (sum, s) => sum + (fishRecords[s.id]?.count ?? 0) * s.basePrice,
      0
    );

    const statusBadge =
      this.fishingPhase === 'ready'
        ? tx('轻点下方按钮抛竿，浮漂震动咬钩时「点一下」即可轻松钓起！', 'Ketuk lempar kail, lalu ketuk sekali saat ada gigitan!')
        : this.fishingPhase === 'waiting'
          ? tx('🌊 浮漂静静漂在水面，留意震动水花与咬钩提示…', '🌊 Pelampung tenang di air, tunggu tanda gigitan…')
          : this.fishingPhase === 'biting'
            ? tx('❗ 咬钩啦！！快点一下立刻提竿上钩！', '❗ Ada gigitan!! Ketuk sekali untuk menarik!')
            : this.fishingCatch
              ? `🎉 钓起了 ${this.fishingCatch.name}${this.fishingCatch.nameId ? ` / ${this.fishingCatch.nameId}` : ''}${this.fishingCatch.sizeCm ? ` (${this.fishingCatch.sizeCm.toFixed(1)}cm)` : ''}！`
              : tx('💦 鱼儿游走啦，没关系，再轻松甩一竿吧～', '💦 Ikan lepas, coba lempar kail lagi ya~');

    const bobberVisualPhase =
      this.fishingPhase === 'waiting' || this.fishingPhase === 'biting' || this.fishingPhase === 'result'
        ? this.fishingPhase
        : 'ready';

    this.card.className = `modal-card${this.fishingEscapedShake ? ' fish-escape-shake' : ''}`;
    if (this.fishingEscapedShake) {
      this.fishingEscapedShake = false;
    }

    const catchTierClass = this.fishingCatch?.tier ? `tier-${this.fishingCatch.tier}` : '';
    const catchVisualHtml =
      this.fishingCatch?.species
        ? renderPixelFishSvg(this.fishingCatch.species, false, 64)
        : `<span class="fc-icon">${this.fishingCatch?.icon ?? '🍾'}</span>`;

    const isRareTier = this.fishingCatch?.tier === 'SR' || this.fishingCatch?.tier === 'SSR';
    const showCelebration =
      this.fishingPhase === 'result' &&
      this.fishingCatch &&
      !this.fishingCatch.isBottle &&
      this.fishingCelebrationActive &&
      (this.fishingCatch.isNewSpecies || isRareTier || this.fishingCatch.pityTriggered);

    const celebrateStageClass = showCelebration
      ? this.fishingCatch?.tier === 'SSR'
        ? 'celebrate-ssr'
        : isRareTier
          ? 'celebrate-rare'
          : 'celebrate-new'
      : '';

    const celebrateFloatText = showCelebration
      ? this.fishingCatch?.tier === 'SSR'
        ? tx('🌟 SSR 传说幻鱼降临！！太欧啦 ✨', '🌟 SSR Legenda!! Super Hoki ✨')
        : this.fishingCatch?.tier === 'SR'
          ? tx('💖 SR 史诗水产到手！好耶～', '💖 SR Epik Didapat! Yay~')
          : this.fishingCatch?.pityTriggered
            ? tx('🎀 保底触发！欧气满满～', '🎀 Pity Aktif! Penuh Hoki~')
            : tx('✨ 新图鉴解锁！可可爱爱～', '✨ Spesies Baru Terbuka! Imut~')
      : '';

    const celebrateParticlesHtml = showCelebration
      ? (() => {
          const glyphs =
            this.fishingCatch?.tier === 'SSR'
              ? ['🌟', '✨', '💖', '🫧', '⭐', '💫', '🫧', '✨', '💖', '🌟', '🌸', '✨']
              : isRareTier
                ? ['💖', '✨', '🫧', '⭐', '💫', '🌸', '🫧', '✨', '💖', '⭐']
                : ['🫧', '✨', '💖', '⭐', '🫧', '✨', '🌸', '🫧'];
          return `<div class="fish-particle-layer" aria-hidden="true">${glyphs
            .map((g, idx) => {
              const angle = (idx / glyphs.length) * Math.PI * 2;
              const dist = 38 + (idx % 3) * 18;
              const dx = Math.round(Math.cos(angle) * dist);
              const dy = Math.round(Math.sin(angle) * dist * 0.65 - 18);
              const delay = (idx * 0.045).toFixed(2);
              return `<span class="fish-particle" style="--dx:${dx}px; --dy:${dy}px; --delay:${delay}s;">${g}</span>`;
            })
            .join('')}</div>`;
        })()
      : '';

    this.card.innerHTML = `
      <div class="modal-header">
        <h3>🎣 ${tx('湖畔栈桥 · 轻松一键垂钓', 'Dermaga Danau · Mancing Santai')}</h3>
        <button type="button" class="icon-close-btn" data-close>✕</button>
      </div>

      <div class="fish-tally-bar">
        <span>📖 图鉴：<strong>${discoveredCount} / ${FISH_SPECIES.length}</strong></span>
        <span>🪙 渔获积分：<strong>${totalPoints}</strong></span>
        <span>🍾 漂流瓶：<strong>${bottleLetters.length}</strong></span>
        ${luckBoost > 0 ? `<span class="fish-luck-pill">✨ 好运 +${luckBoost}</span>` : ''}
        ${
          pityCount >= FISH_PITY_THRESHOLD
            ? `<span class="fish-pity-pill ready">🌟 下一杆保底 S+ 新鱼！</span>`
            : pityCount > 0
              ? `<span class="fish-pity-pill">✨ 保底 ${pityCount}/${FISH_PITY_THRESHOLD}</span>`
              : ''
        }
        <button type="button" class="btn-secondary" id="fish-open-album" style="padding:3px 9px; font-size:11.5px;">📖 鱼类图鉴</button>
      </div>

      <div class="fish-coop-bar" id="fish-coop-bar">
        ${this.renderFishingCoopBarHtml(localSession, partnerSession)}
      </div>

      <div class="fishing-stage ${this.fishingPhase === 'biting' ? 'biting' : ''} ${celebrateStageClass}">
        ${showCelebration ? `<div class="fish-celebrate-float">${celebrateFloatText}</div>${celebrateParticlesHtml}` : ''}
        <div class="bobber-water">
          <div class="bobber-ripple"></div>
          <div class="bobber-float ${bobberVisualPhase}">
            ${
              this.fishingPhase === 'result' && this.fishingCatch
                ? this.fishingCatch.species
                  ? renderPixelFishSvg(this.fishingCatch.species, false, 44)
                  : this.fishingCatch.icon
                : this.fishingPhase === 'biting'
                  ? '❗'
                  : '🔴'
            }
          </div>
        </div>
        <div class="fishing-status-text" id="fish-status-text">${statusBadge}</div>
      </div>

      ${
        this.fishingPhase === 'result' && this.fishingCatch
          ? `
        <div class="fishing-catch-card ${catchTierClass}">
          <div class="fc-head">
            <div class="fc-pixel-wrap">${catchVisualHtml}</div>
            <div style="flex:1; min-width:0;">
              <div class="fc-title-row">
                <strong>${this.escape(this.fishingCatch.name)}</strong>
                ${
                  this.fishingCatch.nameId
                    ? `<span class="fish-id-pill">${this.escape(this.fishingCatch.nameId)}</span>`
                    : ''
                }
                ${
                  this.fishingCatch.tier
                    ? `<span class="fish-tier-badge tier-${this.fishingCatch.tier}">${FISH_RARITY_META[this.fishingCatch.tier].label}</span>`
                    : ''
                }
                ${this.fishingCatch.isNewSpecies ? `<span class="fish-new-badge">✨ NEW</span>` : ''}
                ${this.fishingCatch.pityTriggered ? `<span class="fish-pity-badge">🌟 保底</span>` : ''}
                ${this.fishingCatch.isNewRecord ? `<span class="fish-record-badge">🏆 新纪录</span>` : ''}
              </div>
              ${
                this.fishingCatch.sizeCm
                  ? `<div class="fc-size-line">实测体长：<strong>${this.fishingCatch.sizeCm.toFixed(1)} cm</strong> · 估值 <strong>+${this.fishingCatch.basePrice ?? 10} 积分</strong></div>`
                  : ''
              }
              <small>${this.escape(this.fishingCatch.desc)}</small>
            </div>
          </div>
          ${
            this.fishingCatch.isBottle
              ? `
            <div class="bottle-letter-card">
              <div class="bl-badge">
                ${
                  this.fishingBottleLoading
                    ? '⏳ 正在展开漂流瓶里的泛黄信纸...'
                    : this.fishingBottleFromAi
                      ? '🤖 AI 陌生旅人匿名信'
                      : '✉️ 湖畔漂流瓶来信'
                }
              </div>
              <div class="bl-body">
                ${
                  this.fishingBottleLoading
                    ? '海风与湖水正轻轻吹干信纸上的墨迹…'
                    : this.escape(this.fishingBottleText)
                }
              </div>
              ${
                !this.fishingBottleLoading && this.fishingBottleText
                  ? this.fishingBottleSaved
                    ? `<div class="bl-saved-tip">✅ 已收藏进小屋漂流瓶纪念册（已同步给伙伴与云存档）</div>`
                    : `<button type="button" class="btn-warm full-w" id="fish-save-bottle">📖 收藏进小屋纪念册（双端同步）</button>`
                  : ''
              }
            </div>
          `
              : `
            <div class="fish-eco-actions">
              <button type="button" class="btn-secondary" id="fish-view-dex-btn">📖 鱼类图鉴</button>
              <button type="button" class="btn-warm" id="fish-feed-pet-btn" ${this.fishingActionDone ? 'disabled' : ''}>
                ${this.fishingActionDone ? '✓ 已处理渔获' : '🐱 投喂橘猫/小猪'}
              </button>
              <button type="button" class="btn-secondary" id="fish-release-btn" ${this.fishingActionDone ? 'disabled' : ''}>
                🌊 放生增好运
              </button>
            </div>
          `
          }
        </div>
      `
          : ''
      }

      <div class="fishing-actions">
        ${
          this.fishingPhase === 'ready' || this.fishingPhase === 'result'
            ? `<button type="button" class="btn-primary full-w" id="fish-cast-btn">🎣 ${this.fishingPhase === 'result' ? tx('再甩一竿', 'Lempar Lagi') : tx('一键抛竿', 'Lempar Kail')}</button>`
            : this.fishingPhase === 'waiting'
              ? `<button type="button" class="btn-secondary full-w" id="fish-wait-btn">⏳ ${tx('静候咬钩中…（咬钩提示出现后点一下）', 'Menunggu gigitan…')}</button>`
              : `<button type="button" class="btn-warm full-w fish-reel-pulse" id="fish-reel-btn">⚡ ${tx('咬钩啦！点一下立刻钓起来！', 'Ada Gigitan! Ketuk Sekali!')}</button>`
        }
      </div>
    `;

    this.card.querySelector('[data-close]')!.addEventListener('click', () => this.close());
    this.card.querySelector('#fish-open-album')?.addEventListener('click', () => this.openBottleAlbum('fish'));
    this.card.querySelector('#fish-view-dex-btn')?.addEventListener('click', () => this.openBottleAlbum('fish'));

    this.card.querySelector('#fish-cast-btn')?.addEventListener('click', () => {
      this.clearFishingTimers();
      this.fishingCatch = null;
      this.fishingActionDone = false;
      this.fishingBottleLoading = false;
      this.fishingBottleText = '';
      this.fishingBottleSaved = false;
      this.fishingCelebrationActive = false;
      this.fishingPhase = 'waiting';
      this.openFishing(false);

      const { luckBoost: curLuck } = this.hooks.getLakeState();
      const waitMs = Math.max(850, 1100 + Math.random() * 1350 - curLuck * 160);
      this.fishingTimer = window.setTimeout(() => {
        if (this.currentModal !== 'fishing' || this.fishingPhase !== 'waiting') return;
        this.fishingPhase = 'biting';
        this.hooks.onFishingSplash?.(true);
        this.openFishing(false);
        this.fishingMissTimer = window.setTimeout(() => {
          if (this.currentModal !== 'fishing' || this.fishingPhase !== 'biting') return;
          this.fishingPhase = 'result';
          this.fishingCatch = null;
          this.fishingEscapedShake = true;
          this.hooks.onFishingSplash?.(false);
          this.openFishing(false);
        }, 4800);
      }, waitMs);
    });

    this.card.querySelector('#fish-wait-btn')?.addEventListener('click', () => {
      this.hooks.onToast(tx('浮漂还没抖动哦，等出现「❗ 咬钩啦」再点一下就行～', 'Tunggu tanda gigitan muncul dulu ya~'));
    });

    this.card.querySelector('#fish-reel-btn')?.addEventListener('click', () => {
      if (this.fishingPhase !== 'biting') return;
      this.clearFishingTimers();
      const env = this.hooks.getEnv();
      const { luckBoost: curLuck, fishRecords: curRecords } = this.hooks.getLakeState();
      const mergedRecs = mergeFishRecords(curRecords, loadLocalFishDex());
      const curPity = loadFishPityCount();
      const appearance = this.hooks.getPlayerAppearance();
      const rolled = rollFishingCatch('deep', env.timeOfDay, env.weather, curLuck, {
        unlockedRecords: mergedRecs,
        pityCount: curPity,
        character: appearance.character,
      });
      saveFishPityCount(rolled.nextPityCount);

      if (rolled.isBottle) {
        this.fishingPhase = 'result';
        this.fishingCelebrationActive = false;
        this.fishingCatch = {
          id: 'bottle',
          icon: '🍾',
          name: '神秘漂流瓶',
          desc: '玻璃瓶里卷着一张泛黄信纸，封着陌生旅人的悄悄话…',
          isBottle: true,
        };
        this.hooks.onFishCaught('bottle', '神秘漂流瓶', '🍾', 0, 2);
        this.fishingBottleLoading = true;
        this.fishingBottleText = '';
        this.fishingBottleFromAi = false;
        this.fishingBottleSaved = false;
        this.openFishing(false);
        void this.hooks.onGenerateBottleLetter().then((res) => {
          if (this.currentModal !== 'fishing') return;
          this.fishingBottleLoading = false;
          this.fishingBottleText = res.text;
          this.fishingBottleFromAi = res.fromAi;
          this.openFishing(false);
        });
        return;
      }

      const { species, sizeCm, pityTriggered } = rolled;
      const prevRec = mergedRecs[species.id];
      const isNewSpecies = !prevRec || prevRec.count <= 0;
      const isNewRecord = !isNewSpecies && sizeCm > (prevRec?.maxCm ?? 0);

      // Persist immediately to localStorage dex mirror as well as main save
      const updatedDex = {
        ...mergedRecs,
        [species.id]: {
          count: (prevRec?.count ?? 0) + 1,
          maxCm: Math.max(prevRec?.maxCm ?? 0, Math.round(sizeCm * 10) / 10),
        },
      };
      saveLocalFishDex(updatedDex);

      this.fishingPhase = 'result';
      this.fishingCelebrationActive = true;
      this.fishingCatch = {
        id: species.id,
        icon: species.icon,
        name: species.name,
        nameId: species.nameId ?? FISH_NAME_ID[species.id]?.name,
        desc: species.desc,
        sizeCm,
        rarity: species.rarity,
        tier: species.tier,
        basePrice: species.basePrice,
        species,
        isNewSpecies,
        isNewRecord,
        pityTriggered,
      };
      this.hooks.onFishCaught(species.id, species.name, species.icon, sizeCm, species.rarity);
      this.openFishing(false);
    });

    this.card.querySelector('#fish-feed-pet-btn')?.addEventListener('click', () => {
      if (this.fishingActionDone || !this.fishingCatch || this.fishingCatch.isBottle) return;
      this.fishingActionDone = true;
      this.hooks.onFeedPetWithFish(this.fishingCatch.name, this.fishingCatch.icon);
      this.openFishing(false);
    });

    this.card.querySelector('#fish-release-btn')?.addEventListener('click', () => {
      if (this.fishingActionDone || !this.fishingCatch || this.fishingCatch.isBottle) return;
      this.fishingActionDone = true;
      this.hooks.onReleaseFishForLuck();
      this.openFishing(false);
    });

    this.card.querySelector('#fish-save-bottle')?.addEventListener('click', () => {
      if (!this.fishingBottleText || this.fishingBottleSaved) return;
      this.fishingBottleSaved = true;
      this.hooks.onSaveBottleLetter(this.fishingBottleText, this.fishingBottleFromAi);
      this.openFishing(false);
    });
  }

  // === A1d. Old Tree Hollow — Drift Bottle Keepsake Album & 8-Tier Fish Encyclopedia ===
  public openBottleAlbum(tab?: 'bottles' | 'fish'): void {
    this.currentModal = 'bottles';
    this.overlay.classList.remove('hidden');
    if (tab) this.albumTab = tab;
    const { bottleLetters, fishRecords: worldRecords } = this.hooks.getLakeState();
    const fishRecords = mergeFishRecords(worldRecords, loadLocalFishDex());
    const discoveredCount = FISH_SPECIES.filter((s) => (fishRecords[s.id]?.count ?? 0) > 0).length;
    const totalCaught = FISH_SPECIES.reduce((acc, s) => acc + (fishRecords[s.id]?.count ?? 0), 0);
    const totalValue = FISH_SPECIES.reduce(
      (acc, s) => acc + (fishRecords[s.id]?.count ?? 0) * s.basePrice,
      0
    );
    const pct = Math.round((discoveredCount / Math.max(1, FISH_SPECIES.length)) * 100);
    const visibleSpecies =
      this.fishDexFilter === 'ALL'
        ? FISH_SPECIES
        : FISH_SPECIES.filter((sp) => sp.tier === this.fishDexFilter);

    this.card.className = 'modal-card modal-wide';
    this.card.innerHTML = `
      <div class="modal-header">
        <h3>📖 ${tx('鱼类图鉴与纪念册', 'Ensiklopedia Ikan & Album')}</h3>
        <button type="button" class="icon-close-btn" data-close>✕</button>
      </div>

      <div class="album-tab-row">
        <button type="button" class="album-tab-btn ${this.albumTab === 'fish' ? 'active' : ''}" data-album-tab="fish">
          📖 ${tx('鱼类图鉴', 'Ensiklopedia Ikan')} (${discoveredCount} / ${FISH_SPECIES.length})
        </button>
        <button type="button" class="album-tab-btn ${this.albumTab === 'bottles' ? 'active' : ''}" data-album-tab="bottles">
          🍾 ${tx('漂流瓶来信', 'Botol Pesan')} (${bottleLetters.length})
        </button>
      </div>

      ${
        this.albumTab === 'fish'
          ? `
        <div class="fish-dex-summary">
          <div class="fish-dex-sum-top">
            <span>🐟 ${tx('收集进度', 'Koleksi')}: <strong>${discoveredCount} / ${FISH_SPECIES.length}</strong> (${pct}%)</span>
            <span>🎣 ${tx('累计钓获', 'Total')}: <strong>${totalCaught}</strong> · 🪙 <strong>${totalValue}</strong></span>
            <button type="button" class="btn-primary" id="album-go-fish" style="padding:4px 10px; font-size:11.5px;">🎣 ${tx('去钓鱼', 'Mancing')}</button>
          </div>
          <div class="fish-dex-prog-track">
            <div class="fish-dex-prog-fill" style="width:${pct}%"></div>
          </div>
          <div class="fish-dex-filter-row">
            <button type="button" class="fish-filter-chip ${this.fishDexFilter === 'ALL' ? 'active' : ''}" data-dex-tier="ALL">${tx('全部', 'Semua')} (${discoveredCount}/${FISH_SPECIES.length})</button>
            ${FISH_RARITY_TIERS.map((tier) => {
              const list = FISH_SPECIES.filter((s) => s.tier === tier);
              const got = list.filter((s) => (fishRecords[s.id]?.count ?? 0) > 0).length;
              return `<button type="button" class="fish-filter-chip tier-${tier} ${this.fishDexFilter === tier ? 'active' : ''}" data-dex-tier="${tier}">${tier} ${got}/${list.length}</button>`;
            }).join('')}
          </div>
        </div>

        <div class="fish-dex-grid">
          ${visibleSpecies.map((sp) => {
            const rec = fishRecords[sp.id];
            const caught = (rec?.count ?? 0) > 0;
            const tierMeta = FISH_RARITY_META[sp.tier];
            const idMeta = FISH_NAME_ID[sp.id];
            const fishName = caught ? sp.name : tx('？？？未解锁', '??? Belum Terbuka');
            const subName = caught ? (sp.nameId || idMeta?.name || '') : `${tx('掉率', 'Peluang')} ${tierMeta.dropLabel}`;
            const fishDesc = caught ? sp.desc : `${tx('出没线索', 'Petunjuk')}：${sp.conditionHint}`;
            return `
              <div class="fish-dex-card ${caught ? 'unlocked' : 'locked'} tier-${sp.tier}">
                <div class="fdx-top">
                  <div class="fdx-pixel-icon">${renderPixelFishSvg(sp, !caught, 46)}</div>
                  <div class="fdx-meta">
                    <div class="fdx-name-row">
                      <strong>${this.escape(fishName)}</strong>
                      <span class="fish-tier-badge tier-${sp.tier}">${sp.tier}</span>
                    </div>
                    <div class="fdx-sub-name">${this.escape(subName)} · 🪙${sp.basePrice}</div>
                  </div>
                </div>
                <div class="fdx-hint">${this.escape(fishDesc)}</div>
                ${
                  caught
                    ? `<div class="fdx-stats"><span>${tx('累计', 'Total')} ×${rec.count}</span><span>${tx('最大', 'Maks')} ${rec.maxCm > 0 ? `${rec.maxCm.toFixed(1)}cm` : '--'}</span></div>`
                    : `<div class="fdx-stats locked-stat"><span>${tierMeta.label}</span><span>未收录</span></div>`
                }
              </div>
            `;
          }).join('')}
        </div>
      `
          : `
        <p class="modal-desc">这里珍藏着你们在湖畔栈桥钓起的陌生旅人来信与趣味提问，双端实时同步并自动存入云存档。</p>
        <div class="bottle-album-list">
          ${
            bottleLetters.length === 0
              ? `<div class="empty-tip" style="padding:18px 8px; text-align:center; color:#755844;">
                  树洞里还空荡荡的～ 去东侧木栈桥前端甩竿钓鱼，就有机会钓起神秘漂流瓶哦 🍾
                  <div style="margin-top:10px;">
                    <button type="button" class="btn-primary" id="album-go-fish">🎣 立即开始垂钓</button>
                  </div>
                </div>`
              : bottleLetters
                  .map((b) => {
                    const dt = new Date(b.createdAt);
                    const dateStr = `${dt.getMonth() + 1}/${dt.getDate()} ${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`;
                    return `
                      <div class="bottle-album-item">
                        <div class="bai-head">
                          <span>${b.fromAi ? '🤖 AI 旅人来信' : '🍾 湖畔漂流瓶'} · 拾取人：${this.escape(b.foundBy)}</span>
                          <span class="bai-right">
                            <small>${dateStr}</small>
                            <button type="button" class="note-del" data-del-bottle="${b.id}" title="移除">✕</button>
                          </span>
                        </div>
                        <div class="bai-text">${this.escape(b.text)}</div>
                      </div>
                    `;
                  })
                  .join('')
          }
        </div>
      `
      }
    `;

    this.card.querySelector('[data-close]')!.addEventListener('click', () => this.close());
    this.card.querySelectorAll<HTMLButtonElement>('[data-album-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.openBottleAlbum(btn.dataset.albumTab as 'bottles' | 'fish');
      });
    });
    this.card.querySelectorAll<HTMLButtonElement>('[data-dex-tier]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.fishDexFilter = btn.dataset.dexTier as 'ALL' | FishRarityTier;
        this.openBottleAlbum('fish');
      });
    });
    this.card.querySelector('#album-go-fish')?.addEventListener('click', () => this.openFishing(true));
    this.card.querySelectorAll<HTMLButtonElement>('[data-del-bottle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.hooks.onDeleteBottleLetter(btn.dataset.delBottle!);
        this.openBottleAlbum('bottles');
      });
    });
  }

  // === A1e. Dual-Channel Player Feedback & Live Suggestion Wall ===
  public openFeedback(): void {
    this.currentModal = 'feedback';
    this.overlay.classList.remove('hidden');
    this.hooks.onOpenFeedbackChannel();

    const snap = this.hooks.getFeedbackState();
    const localName = this.hooks.getLocalName();
    const tags: FeedbackTag[] = ['idea', 'bug', 'ux'];

    this.card.className = 'modal-card';
    this.card.innerHTML = `
      <div class="modal-header">
        <h3>📮 意见反馈 / 玩家建议箱</h3>
        <button type="button" class="icon-close-btn" data-close>✕</button>
      </div>
      <p class="modal-desc">提交后将实时同步至全服建议墙（保留最近 50 条），作者在任意设备打开建议箱即可直接查看并采纳！</p>

      <div class="fb-form-box">
        <div class="fb-tag-row" id="fb-tag-row">
          ${tags
            .map((t) => {
              const m = FEEDBACK_TAG_META[t];
              return `<button type="button" class="fb-tag-btn ${this.feedbackTag === t ? 'active' : ''}" data-fb-tag="${t}">${m.icon} ${m.label}</button>`;
            })
            .join('')}
        </div>

        <textarea id="fb-content" class="fb-textarea" rows="3" maxlength="400" placeholder="写下你想增加的玩法脑洞、遇到的 Bug 或画面/操作体验建议..."></textarea>

        <div class="fb-meta-row">
          <input type="text" id="fb-author" value="${this.escape(localName)}" maxlength="24" placeholder="昵称（可选）" />
          <input type="text" id="fb-contact" maxlength="48" placeholder="联系方式（可选，如微信/邮箱）" />
        </div>

        <div class="fb-submit-row">
          <button type="button" class="btn-primary" id="fb-submit-btn" style="flex:1;">📮 发送建议到建议墙</button>
          <a class="btn-secondary fb-issue-link" id="fb-gh-issue" href="${this.escape(this.hooks.buildFeedbackIssueUrl(this.feedbackTag, '', localName, ''))}" target="_blank" rel="noopener noreferrer">🐙 前往 GitHub 提 Issue</a>
        </div>
      </div>

      <div class="fb-wall-section">
        <div class="fb-wall-toolbar">
          <div>
            <strong>💬 玩家留言与开发计划墙</strong>
            <div id="fb-status-pill" class="fb-status-pill">${this.escape(snap.statusText)}</div>
          </div>
          <div class="fb-author-tools">
            <button type="button" class="fb-mini-btn" id="fb-copy-all" title="复制全部建议文本">📋 复制全部</button>
            <button type="button" class="fb-mini-btn" id="fb-export-json" title="导出全部建议为 JSON 文件">⬇️ 导出 JSON</button>
          </div>
        </div>
        <div id="fb-wall-list" class="fb-wall-list">
          ${this.renderFeedbackWallHtml(snap.items)}
        </div>
      </div>
    `;

    const contentEl = this.card.querySelector<HTMLTextAreaElement>('#fb-content')!;
    const authorEl = this.card.querySelector<HTMLInputElement>('#fb-author')!;
    const contactEl = this.card.querySelector<HTMLInputElement>('#fb-contact')!;
    const ghLinkEl = this.card.querySelector<HTMLAnchorElement>('#fb-gh-issue')!;

    const syncIssueHref = () => {
      ghLinkEl.href = this.hooks.buildFeedbackIssueUrl(
        this.feedbackTag,
        contentEl.value,
        authorEl.value,
        contactEl.value
      );
    };

    contentEl.addEventListener('input', syncIssueHref);
    authorEl.addEventListener('input', syncIssueHref);
    contactEl.addEventListener('input', syncIssueHref);

    this.card.querySelector('[data-close]')!.addEventListener('click', () => this.close());

    this.card.querySelectorAll<HTMLButtonElement>('[data-fb-tag]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.feedbackTag = btn.dataset.fbTag as FeedbackTag;
        this.card.querySelectorAll<HTMLButtonElement>('[data-fb-tag]').forEach((b) => {
          b.classList.toggle('active', b.dataset.fbTag === this.feedbackTag);
        });
        syncIssueHref();
      });
    });

    this.card.querySelector('#fb-submit-btn')!.addEventListener('click', () => {
      const ok = this.hooks.onSubmitFeedback(
        this.feedbackTag,
        contentEl.value,
        authorEl.value,
        contactEl.value
      );
      if (ok) {
        contentEl.value = '';
        syncIssueHref();
        this.refreshFeedbackWallOnly();
      }
    });

    this.card.querySelector('#fb-copy-all')!.addEventListener('click', () => {
      this.hooks.onCopyAllFeedback();
    });

    this.card.querySelector('#fb-export-json')!.addEventListener('click', () => {
      this.hooks.onExportFeedbackJson();
    });
  }

  // === A2. B1 Underground Collection & Curio Display Cabinet ===
  public openCollectionCabinet(): void {
    this.currentModal = 'cabinet';
    this.overlay.classList.remove('hidden');
    const notes = this.hooks.getNotes();
    const paintings = this.hooks.getPaintings();
    const selected = CELLAR_CURIOS.find((c) => c.id === this.activeCurioId) ?? CELLAR_CURIOS[0];

    this.card.className = 'modal-card modal-wide';
    this.card.innerHTML = `
      <div class="modal-header">
        <h3>🏺 B1 暖木时光珍藏柜 · 收藏展示区</h3>
        <button type="button" class="icon-close-btn" data-close>✕</button>
      </div>
      <div class="cabinet-stats-row">
        <div class="cab-stat"><span>🖼️ 像素画收藏</span><strong>${paintings.length} 幅</strong></div>
        <div class="cab-stat"><span>📌 共享便签</span><strong>${notes.length} 张</strong></div>
        <div class="cab-stat"><span>👗 衣帽间套装</span><strong>${COSTUME_CATALOG.length} 套</strong></div>
      </div>

      <div class="cabinet-grid">
        ${CELLAR_CURIOS.map(
          (c) => `
            <button type="button" class="curio-card ${c.id === selected.id ? 'active' : ''}" data-curio="${c.id}">
              <span class="curio-icon">${c.icon}</span>
              <span class="curio-name">${c.name}</span>
              <span class="curio-tag">${c.tag}</span>
            </button>
          `
        ).join('')}
      </div>

      <div class="curio-story-box">
        <div class="curio-story-head">${selected.icon} <strong>${selected.name}</strong> <span class="book-tag" style="margin:0 0 0 6px;"># ${selected.tag}</span></div>
        <p>${selected.story}</p>
      </div>
    `;

    this.card.querySelector('[data-close]')!.addEventListener('click', () => this.close());
    this.card.querySelectorAll<HTMLButtonElement>('[data-curio]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeCurioId = btn.dataset.curio!;
        this.hooks.onPageTurnSfx();
        this.openCollectionCabinet();
      });
    });
  }

  // === B. Dual-Mode Wardrobe Modal (Full Sets + Mix-and-Match Hat/Top/Bottom/Shoes + Live Pixel Preview) ===
  public openWardrobe(): void {
    this.currentModal = 'wardrobe';
    this.overlay.classList.remove('hidden');
    const app = this.hooks.getPlayerAppearance();
    const parts = resolveOutfitParts(app.costume, app.outfitParts);

    const tabs: Array<{ id: 'sets' | 'hat' | 'top' | 'bottom' | 'shoes'; label: string }> = [
      { id: 'sets', label: `👗 整套套装 (${COSTUME_CATALOG.length})` },
      { id: 'hat', label: `👒 帽子 (${HAT_CATALOG.length})` },
      { id: 'top', label: `👕 上衣 (${TOP_CATALOG.length})` },
      { id: 'bottom', label: `👖 裤子 (${BOTTOM_CATALOG.length})` },
      { id: 'shoes', label: `👟 鞋子 (${SHOES_CATALOG.length})` },
    ];

    let gridHtml = '';
    if (this.wardrobeTab === 'sets') {
      gridHtml = COSTUME_CATALOG.map((c) => {
        const isExactSet =
          parts.hat === c.parts.hat &&
          parts.top === c.parts.top &&
          parts.bottom === c.parts.bottom &&
          parts.shoes === c.parts.shoes;
        return `
          <button type="button" class="costume-card ${isExactSet ? 'active' : ''}" data-costume="${c.id}">
            <div class="costume-top">
              <span class="costume-name">${c.name}</span>
              <span class="costume-tag">${c.tag}</span>
            </div>
            <div class="costume-swatches">
              ${c.swatch.map((hex) => `<span class="c-dot" style="background:${hex}"></span>`).join('')}
            </div>
            <div class="costume-desc">${c.desc}</div>
          </button>
        `;
      }).join('');
    } else if (this.wardrobeTab === 'hat') {
      gridHtml = HAT_CATALOG.map(
        (h) => `
          <button type="button" class="costume-card ${parts.hat === h.id ? 'active' : ''}" data-part-slot="hat" data-part-id="${h.id}">
            <div class="costume-top">
              <span class="costume-name">${h.icon} ${h.name}</span>
              <span class="costume-tag">${h.tag}</span>
            </div>
            <div class="costume-swatches">
              ${h.swatch.map((hex) => `<span class="c-dot" style="background:${hex}"></span>`).join('')}
            </div>
            <div class="costume-desc">${h.desc}</div>
          </button>
        `
      ).join('');
    } else if (this.wardrobeTab === 'top') {
      gridHtml = TOP_CATALOG.map(
        (t) => `
          <button type="button" class="costume-card ${parts.top === t.id ? 'active' : ''}" data-part-slot="top" data-part-id="${t.id}">
            <div class="costume-top">
              <span class="costume-name">${t.name}</span>
              <span class="costume-tag">${t.tag}</span>
            </div>
            <div class="costume-swatches">
              ${t.swatch.map((hex) => `<span class="c-dot" style="background:${hex}"></span>`).join('')}
            </div>
            <div class="costume-desc">${t.desc}</div>
          </button>
        `
      ).join('');
    } else if (this.wardrobeTab === 'bottom') {
      gridHtml = BOTTOM_CATALOG.map(
        (b) => `
          <button type="button" class="costume-card ${parts.bottom === b.id ? 'active' : ''}" data-part-slot="bottom" data-part-id="${b.id}">
            <div class="costume-top">
              <span class="costume-name">${b.name}</span>
              <span class="costume-tag">${b.tag}</span>
            </div>
            <div class="costume-swatches">
              ${b.swatch.map((hex) => `<span class="c-dot" style="background:${hex}"></span>`).join('')}
            </div>
            <div class="costume-desc">${b.desc}</div>
          </button>
        `
      ).join('');
    } else {
      gridHtml = SHOES_CATALOG.map(
        (sh) => `
          <button type="button" class="costume-card ${parts.shoes === sh.id ? 'active' : ''}" data-part-slot="shoes" data-part-id="${sh.id}">
            <div class="costume-top">
              <span class="costume-name">👟 ${sh.name}</span>
              <span class="costume-tag">${sh.tag}</span>
            </div>
            <div class="costume-swatches">
              ${sh.swatch.map((hex) => `<span class="c-dot" style="background:${hex}"></span>`).join('')}
            </div>
            <div class="costume-desc">${sh.desc}</div>
          </button>
        `
      ).join('');
    }

    this.card.className = 'modal-card modal-wide';
    this.card.innerHTML = `
      <div class="modal-header">
        <h3>👗 暖木衣帽间 · 整套套装 &amp; 分部位自由混搭</h3>
        <button type="button" class="icon-close-btn" data-close>✕</button>
      </div>
      <div class="wardrobe-layout">
        <div class="wardrobe-preview-col">
          <div class="wardrobe-stage">
            <canvas id="wardrobe-preview-canvas" width="144" height="168"></canvas>
          </div>
          <div class="wardrobe-preview-note">
            当前形象：<strong>${app.character === 'milo' ? 'Milo（栗色短发）' : 'Lin（黑茶齐肩发）'}</strong>
          </div>
          <div class="wardrobe-parts-summary">
            <div><span>👒 帽子</span><strong>${getHatDef(parts.hat).name}</strong></div>
            <div><span>👕 上衣</span><strong>${getTopDef(parts.top).name}</strong></div>
            <div><span>👖 裤子</span><strong>${getBottomDef(parts.bottom).name}</strong></div>
            <div><span>👟 鞋子</span><strong>${getShoesDef(parts.shoes).name}</strong></div>
          </div>
          <div class="char-switch-box">
            <div class="sub-section-title">角色形象（发型独立保留）</div>
            <div class="char-toggle-row">
              <button type="button" class="char-pill ${app.character === 'milo' ? 'active' : ''}" data-char="milo">👦 Milo 栗色短发</button>
              <button type="button" class="char-pill ${app.character === 'lin' ? 'active' : ''}" data-char="lin">👧 Lin 黑茶齐肩发</button>
            </div>
          </div>
        </div>

        <div class="wardrobe-list-col">
          <div class="wardrobe-tabs">
            ${tabs
              .map(
                (t) =>
                  `<button type="button" class="wardrobe-tab-btn ${this.wardrobeTab === t.id ? 'active' : ''}" data-wtab="${t.id}">${t.label}</button>`
              )
              .join('')}
          </div>
          <div class="costume-grid">
            ${gridHtml}
          </div>
        </div>
      </div>
    `;

    // Render crisp live pixel preview (SE idle scaled 2x + mixed-and-matched hat/top/bottom/shoes!)
    const previewCanvas = this.card.querySelector<HTMLCanvasElement>('#wardrobe-preview-canvas')!;
    const pctx = previewCanvas.getContext('2d')!;
    pctx.imageSmoothingEnabled = false;
    pctx.clearRect(0, 0, previewCanvas.width, previewCanvas.height);
    const sheet = this.hooks.getPreviewSpriteCanvas(app.character, app.costume, parts);
    pctx.drawImage(sheet, 0, 7 * 80, 64, 80, 8, 12, 128, 160);
    drawPixelHat(pctx, parts.hat, 72, 34, 2);

    this.card.querySelector('[data-close]')!.addEventListener('click', () => this.close());
    this.card.querySelectorAll<HTMLButtonElement>('[data-wtab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.wardrobeTab = btn.dataset.wtab as 'sets' | 'hat' | 'top' | 'bottom' | 'shoes';
        this.openWardrobe();
      });
    });
    this.card.querySelectorAll<HTMLButtonElement>('[data-char]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.hooks.onSelectCharacter(btn.dataset.char as CharacterId);
        this.openWardrobe();
      });
    });
    this.card.querySelectorAll<HTMLButtonElement>('[data-costume]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.hooks.onSelectCostume(btn.dataset.costume as CostumeId);
        this.openWardrobe();
      });
    });
    this.card.querySelectorAll<HTMLButtonElement>('[data-part-slot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const slot = btn.dataset.partSlot as keyof OutfitParts;
        const id = btn.dataset.partId!;
        this.hooks.onSelectOutfitPart(slot, id);
        this.openWardrobe();
      });
    });
  }

  // === C. Dual-Mode 16-Item Culinary Kitchen Modal (Animated Craft + Instant Quick-Take!) ===
  public openCraft(station: 'coffee' | 'cake'): void {
    this.currentModal = 'craft';
    this.craftCategory = station === 'coffee' ? 'drinks' : 'desserts';
    this.craftingFood = null;
    this.craftCompletedFood = null;
    this.craftSkipRequested = false;
    if (this.craftRafId !== null) {
      cancelAnimationFrame(this.craftRafId);
      this.craftRafId = null;
    }
    this.overlay.classList.remove('hidden');
    this.renderCraftModal();
  }

  private renderCraftModal(): void {
    if (this.craftRafId !== null) {
      cancelAnimationFrame(this.craftRafId);
      this.craftRafId = null;
    }

    // 1. Finished Celebration State (after animated crafting)
    if (this.craftCompletedFood) {
      const food = this.craftCompletedFood;
      this.card.className = 'modal-card';
      this.card.innerHTML = `
        <div class="modal-header">
          <h3>✨ 料理出炉 · ${food.name}</h3>
          <button type="button" class="icon-close-btn" data-close>✕</button>
        </div>
        <div class="craft-finish-box craft-finish-rich">
          <canvas id="craft-done-canvas" width="160" height="128" class="craft-done-canvas"></canvas>
          <div class="craft-finish-title">${food.icon} ${food.name} 制作完成！</div>
          <p class="modal-desc" style="text-align:center; margin-bottom:12px;">${food.desc}</p>
          <button type="button" class="btn-primary full-w" id="craft-pickup">🍽️ 端起「${food.name}」（走到餐桌按 E 摆盘）</button>
          <button type="button" class="btn-secondary full-w" id="craft-back-menu" style="margin-top:8px;">← 返回厨房菜单继续挑选</button>
        </div>
      `;
      const doneCanvas = this.card.querySelector<HTMLCanvasElement>('#craft-done-canvas')!;
      const dctx = doneCanvas.getContext('2d')!;
      dctx.imageSmoothingEnabled = false;
      drawPixelFood(dctx, food.id, 80, 74, 0, { bitesLeft: 3, scale: 2.8, showPlaceSetting: true });

      this.card.querySelector('[data-close]')!.addEventListener('click', () => this.close());
      this.card.querySelector('#craft-pickup')!.addEventListener('click', () => {
        const id = food.id;
        this.close();
        this.hooks.onCraftComplete(id);
      });
      this.card.querySelector('#craft-back-menu')!.addEventListener('click', () => {
        this.craftCompletedFood = null;
        this.renderCraftModal();
      });
      return;
    }

    // 2. Animated Culinary Prep Stage (3.4s tabletop process + circular progress ring!)
    if (this.craftingFood) {
      const food = this.craftingFood;
      const circ = 2 * Math.PI * 40;
      this.card.className = 'modal-card';
      this.card.innerHTML = `
        <div class="modal-header">
          <h3>🔥 正在精细制作 · ${food.name}</h3>
          <button type="button" class="icon-close-btn" data-close>✕</button>
        </div>
        <div class="craft-anim-stage">
          <div class="craft-stage-top">
            <canvas id="craft-anim-canvas" width="300" height="176" class="craft-anim-canvas"></canvas>
            <div class="craft-ring-wrap">
              <svg class="craft-ring-svg" viewBox="0 0 96 96">
                <circle class="craft-ring-bg" cx="48" cy="48" r="40" />
                <circle class="craft-ring-fg" id="craft-ring-fg" cx="48" cy="48" r="40"
                  stroke-dasharray="${circ.toFixed(1)}" stroke-dashoffset="${circ.toFixed(1)}" />
              </svg>
              <div class="craft-ring-pct" id="craft-ring-pct">0%</div>
            </div>
          </div>

          <div class="craft-stage-steps">
            ${food.craftStages
              .map(
                (st, idx) => `
              <div class="craft-stage-pill" data-cstage="${idx}">
                <span class="cstage-dot">${idx + 1}</span>
                <span>${st}</span>
              </div>`
              )
              .join('')}
          </div>

          <button type="button" class="btn-warm full-w" id="craft-skip-now">⚡ 跳过剩余动画，直接端起成品</button>
        </div>
      `;

      this.card.querySelector('[data-close]')!.addEventListener('click', () => this.close());
      this.card.querySelector('#craft-skip-now')!.addEventListener('click', () => {
        this.craftSkipRequested = true;
      });

      this.runCraftAnimationLoop(food, circ);
      return;
    }

    // 3. Three-Category 16-Item Culinary Menu Catalog
    const drinksCount = getFoodsByCategory('drinks').length;
    const dessertsCount = getFoodsByCategory('desserts').length;
    const mealsCount = getFoodsByCategory('meals').length;
    const activeItems = getFoodsByCategory(this.craftCategory);

    this.card.className = 'modal-card modal-wide';
    this.card.innerHTML = `
      <div class="modal-header">
        <h3>🍳 1F 暖木厨房料理台 · 16款治愈美食与特调</h3>
        <button type="button" class="icon-close-btn" data-close>✕</button>
      </div>
      <p class="modal-desc" style="margin-bottom:10px;">
        每道食物都支持「<strong>✨ 精细制作</strong>（台面动画 + 进度环与音效）」或「<strong>⚡ 一键取用</strong>（直接端起）」，放到餐桌后坐下可品尝并切换<strong>面对面餐桌视角</strong>！
      </p>
      <div class="culinary-tabs">
        <button type="button" class="tab-btn ${this.craftCategory === 'drinks' ? 'active' : ''}" data-fcat="drinks">☕ 精品咖啡热饮 (${drinksCount})</button>
        <button type="button" class="tab-btn ${this.craftCategory === 'desserts' ? 'active' : ''}" data-fcat="desserts">🍰 手作甜点烘焙 (${dessertsCount})</button>
        <button type="button" class="tab-btn ${this.craftCategory === 'meals' ? 'active' : ''}" data-fcat="meals">🍝 暖心简餐主食 (${mealsCount})</button>
      </div>
      <div class="culinary-grid">
        ${activeItems
          .map(
            (f) => `
          <div class="culinary-card">
            <div class="culinary-card-top">
              <div class="culinary-thumb-box">
                <canvas class="culinary-thumb" data-food-preview="${f.id}" width="64" height="52"></canvas>
              </div>
              <div class="culinary-info">
                <div class="culinary-title-row">
                  <strong>${f.name}</strong>
                  ${f.seasonalTag ? `<span class="culinary-badge">${f.seasonalTag}</span>` : ''}
                </div>
                <p class="culinary-desc">${f.desc}</p>
              </div>
            </div>
            <div class="culinary-actions">
              <button type="button" class="btn-warm culinary-btn" data-craft-anim="${f.id}">✨ 精细制作</button>
              <button type="button" class="btn-primary culinary-btn" data-craft-quick="${f.id}">⚡ 一键取用</button>
            </div>
          </div>
        `
          )
          .join('')}
      </div>
    `;

    // Render crisp Hi-Bit pixel food thumbnails on every card
    this.card.querySelectorAll<HTMLCanvasElement>('[data-food-preview]').forEach((cv) => {
      const fid = cv.dataset.foodPreview as FoodId;
      const c = cv.getContext('2d');
      if (!c) return;
      c.imageSmoothingEnabled = false;
      c.clearRect(0, 0, cv.width, cv.height);
      drawPixelFood(c, fid, 32, 31, 0, { bitesLeft: 3, scale: 1.42, showPlaceSetting: false });
    });

    this.card.querySelector('[data-close]')!.addEventListener('click', () => this.close());
    this.card.querySelectorAll<HTMLButtonElement>('[data-fcat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.craftCategory = btn.dataset.fcat as FoodCategory;
        this.renderCraftModal();
      });
    });
    this.card.querySelectorAll<HTMLButtonElement>('[data-craft-anim]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const fid = btn.dataset.craftAnim as FoodId;
        this.craftingFood = getFoodDef(fid);
        this.craftSkipRequested = false;
        this.renderCraftModal();
      });
    });
    this.card.querySelectorAll<HTMLButtonElement>('[data-craft-quick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const fid = btn.dataset.craftQuick as FoodId;
        this.close();
        this.hooks.onCraftComplete(fid);
      });
    });
  }

  private runCraftAnimationLoop(food: FoodDef, circ: number): void {
    const canvas = this.card.querySelector<HTMLCanvasElement>('#craft-anim-canvas');
    const ringFg = this.card.querySelector<SVGCircleElement>('#craft-ring-fg');
    const pctEl = this.card.querySelector<HTMLDivElement>('#craft-ring-pct');
    if (!canvas) return;
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;

    const totalMs = 3400;
    const startMs = performance.now();
    let lastStageIdx = -1;

    const triggerStageSfx = (stageIdx: number) => {
      if (food.craftSfx === 'drink') {
        this.hooks.onCraftStepSfx(stageIdx === 0 ? 'grind' : 'steam');
      } else if (food.craftSfx === 'bake') {
        this.hooks.onCraftStepSfx(stageIdx === 1 ? 'bake' : 'mix');
      } else {
        this.hooks.onCraftStepSfx(stageIdx === 2 ? 'steam' : 'bake');
      }
    };

    const tick = (nowMs: number) => {
      if (this.currentModal !== 'craft' || !this.craftingFood) return;

      if (this.craftSkipRequested) {
        const id = food.id;
        this.close();
        this.hooks.onCraftComplete(id);
        return;
      }

      const elapsed = nowMs - startMs;
      const frac = Math.min(1, elapsed / totalMs);
      const tSec = nowMs / 1000;
      const stageIdx = frac < 0.34 ? 0 : frac < 0.68 ? 1 : 2;

      if (stageIdx !== lastStageIdx) {
        lastStageIdx = stageIdx;
        triggerStageSfx(stageIdx);
        this.card.querySelectorAll<HTMLDivElement>('[data-cstage]').forEach((el) => {
          const i = Number(el.dataset.cstage);
          el.classList.toggle('active', i === stageIdx);
          el.classList.toggle('done', i < stageIdx);
        });
      }

      if (ringFg) {
        ringFg.style.strokeDashoffset = `${(circ * (1 - frac)).toFixed(1)}`;
      }
      if (pctEl) {
        pctEl.textContent = `${Math.round(frac * 100)}%`;
      }

      this.drawCraftSceneCanvas(ctx, canvas.width, canvas.height, food, frac, stageIdx, tSec);

      if (frac >= 1) {
        this.craftRafId = null;
        this.craftingFood = null;
        this.craftCompletedFood = food;
        this.renderCraftModal();
        return;
      }
      this.craftRafId = requestAnimationFrame(tick);
    };

    this.craftRafId = requestAnimationFrame(tick);
  }

  private drawCraftSceneCanvas(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    food: FoodDef,
    frac: number,
    stageIdx: number,
    tSec: number
  ): void {
    // Cozy warm kitchen tiled backsplash + oak counter
    const bgGrad = ctx.createLinearGradient(0, 0, 0, h);
    bgGrad.addColorStop(0, '#f5e7ce');
    bgGrad.addColorStop(0.68, '#e8d2ae');
    bgGrad.addColorStop(0.68, '#b57b47');
    bgGrad.addColorStop(1, '#8c5a30');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Subtle kitchen tiles
    ctx.strokeStyle = 'rgba(138, 96, 56, 0.16)';
    ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 28) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h * 0.68);
      ctx.stroke();
    }
    for (let y = 0; y < h * 0.68; y += 22) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Countertop lip
    ctx.fillStyle = '#5e3920';
    ctx.fillRect(0, Math.round(h * 0.68), w, 4);

    const cx = Math.round(w * 0.5);
    const cy = Math.round(h * 0.68);

    if (food.craftSfx === 'drink') {
      // Vintage brass espresso machine on left-center with live vibration during stage 0
      const shake = stageIdx === 0 ? Math.sin(tSec * 55) * 2.2 : 0;
      const mx = cx - 42 + shake;
      ctx.fillStyle = '#3a241b';
      ctx.fillRect(mx - 34, cy - 92, 68, 92);
      ctx.fillStyle = '#c88c4b';
      ctx.fillRect(mx - 31, cy - 89, 62, 86);
      ctx.fillStyle = '#f2d39c';
      ctx.fillRect(mx - 26, cy - 83, 52, 22);
      // Pressure gauge
      ctx.fillStyle = '#fff9ee';
      ctx.beginPath();
      ctx.arc(mx, cy - 72, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#c43e3b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(mx, cy - 72);
      ctx.lineTo(mx + Math.cos(tSec * 5) * 5, cy - 72 + Math.sin(tSec * 5) * 5);
      ctx.stroke();
      // Portafilter recess
      ctx.fillStyle = '#3a241b';
      ctx.fillRect(mx - 24, cy - 55, 48, 44);
      // Dripping golden espresso stream in stage 1
      if (stageIdx >= 1) {
        ctx.fillStyle = '#733f1e';
        ctx.fillRect(mx - 2, cy - 50, 4, 24);
        ctx.fillStyle = '#d69755';
        ctx.fillRect(mx - 1, cy - 48 + Math.round((tSec * 36) % 18), 2, 5);
      }
      // Rising steam puffs & pitcher pour in stage 2
      if (stageIdx === 2) {
        for (let i = 0; i < 4; i++) {
          const sy = cy - 42 - ((tSec * 32 + i * 16) % 44);
          ctx.fillStyle = 'rgba(255, 250, 240, 0.72)';
          ctx.beginPath();
          ctx.arc(cx + 38 + Math.sin(tSec * 5 + i) * 7, sy, 5 + i, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      // Preview finished mug emerging on right side of counter
      ctx.save();
      ctx.globalAlpha = Math.min(1, 0.35 + frac * 0.75);
      drawPixelFood(ctx, food.id, cx + 44, cy - 12, tSec, { bitesLeft: 3, scale: 2.35, showPlaceSetting: true });
      ctx.restore();
    } else if (food.craftSfx === 'bake') {
      // Cozy brick baking oven / mixing bowl animation
      if (stageIdx === 0) {
        // Mixing bowl with spinning whisk!
        ctx.fillStyle = '#3a241b';
        ctx.beginPath();
        ctx.ellipse(cx - 32, cy - 16, 36, 22, 0, 0, Math.PI);
        ctx.fill();
        ctx.fillStyle = '#e8dfd2';
        ctx.beginPath();
        ctx.ellipse(cx - 32, cy - 18, 32, 18, 0, 0, Math.PI);
        ctx.fill();
        ctx.fillStyle = '#f8e3ae';
        ctx.beginPath();
        ctx.ellipse(cx - 32, cy - 18, 28, 8, 0, 0, Math.PI * 2);
        ctx.fill();
        // Animated whisk
        const wx = cx - 32 + Math.sin(tSec * 18) * 14;
        ctx.strokeStyle = '#5c4b41';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(wx, cy - 58);
        ctx.lineTo(wx, cy - 18);
        ctx.stroke();
      } else {
        // Warm glowing tabletop oven window!
        const glow = 0.65 + 0.3 * Math.sin(tSec * 8);
        ctx.fillStyle = '#3a241b';
        ctx.fillRect(cx - 78, cy - 82, 86, 78);
        ctx.fillStyle = '#9c5a37';
        ctx.fillRect(cx - 75, cy - 79, 80, 72);
        ctx.fillStyle = `rgba(255, 186, 82, ${glow})`;
        ctx.fillRect(cx - 65, cy - 64, 60, 40);
        // Tiny rising pastry silhouette inside oven
        ctx.fillStyle = '#d48540';
        const rise = Math.round(frac * 8);
        ctx.fillRect(cx - 48, cy - 36 - rise, 26, 12 + rise);
      }

      // Emerging dessert plate on right with sparkling frosting dust
      ctx.save();
      ctx.globalAlpha = Math.min(1, 0.3 + frac * 0.8);
      drawPixelFood(ctx, food.id, cx + 48, cy - 10, tSec, { bitesLeft: 3, scale: 2.3, showPlaceSetting: true });
      ctx.restore();
    } else {
      // Sizzling cast-iron skillet over warm golden flame
      const sizzle = Math.sin(tSec * 28) * 1.5;
      // Flame glow under pan
      ctx.fillStyle = 'rgba(255, 140, 44, 0.72)';
      for (let i = -2; i <= 2; i++) {
        const fh = 8 + Math.sin(tSec * 22 + i) * 3;
        ctx.fillRect(cx - 42 + i * 10, cy - fh, 6, fh);
      }
      // Cast-iron skillet
      ctx.fillStyle = '#2d2825';
      ctx.fillRect(cx - 74, cy - 22 + sizzle, 66, 14);
      ctx.fillRect(cx - 10, cy - 20 + sizzle, 24, 6);
      // Rising sizzle sparkles
      for (let i = 0; i < 6; i++) {
        const sy = cy - 28 - ((tSec * 42 + i * 12) % 36);
        const sx = cx - 64 + ((i * 17) % 48);
        ctx.fillStyle = i % 2 === 0 ? '#ffe794' : 'rgba(255,250,240,0.75)';
        ctx.fillRect(sx, sy, 3, 3);
      }
      // Plated warm meal on right
      ctx.save();
      ctx.globalAlpha = Math.min(1, 0.35 + frac * 0.75);
      drawPixelFood(ctx, food.id, cx + 52, cy - 10, tSec, { bitesLeft: 3, scale: 2.35, showPlaceSetting: true });
      ctx.restore();
    }

    // Golden sparkle burst near completion
    if (frac > 0.72) {
      for (let i = 0; i < 6; i++) {
        const a = tSec * 3.2 + (i * Math.PI) / 3;
        const px = cx + 48 + Math.cos(a) * 42;
        const py = cy - 20 + Math.sin(a) * 26;
        ctx.fillStyle = '#fff2a6';
        ctx.fillRect(Math.round(px), Math.round(py), 4, 4);
      }
    }
  }

  // === D. 3F Stargazing Telescope Modal ===
  public openTelescope(): void {
    this.currentModal = 'telescope';
    this.overlay.classList.remove('hidden');
    this.renderTelescopeModal();
  }

  private renderTelescopeModal(): void {
    const c = CONSTELLATIONS[this.currentConstellationIdx];
    this.card.className = 'modal-card';
    this.card.innerHTML = `
      <div class="modal-header">
        <h3>🔭 3F 观星露台 · 黄铜天文望远镜</h3>
        <button type="button" class="icon-close-btn" data-close>✕</button>
      </div>
      <div class="telescope-body">
        <canvas id="telescope-canvas" width="240" height="240" class="telescope-lens"></canvas>
        <div class="constellation-title">✨ ${c.name} <small>${c.latin}</small></div>
        <p class="modal-desc" style="text-align:center;">${c.desc}</p>
        <div class="inline-row" style="width:100%; margin-bottom:10px;">
          <input type="text" id="star-wish-input" placeholder="写下今晚的小小心愿（可选）..." maxlength="40" />
          <button type="button" class="btn-primary" id="star-wish-btn">🌠 放飞流星许愿</button>
        </div>
        <button type="button" class="btn-secondary full-w" id="star-next-btn">🔭 转动镜筒观测下一个星座</button>
      </div>
    `;

    const canvas = this.card.querySelector<HTMLCanvasElement>('#telescope-canvas')!;
    const ctx = canvas.getContext('2d')!;
    const drawLens = (meteorT = -1) => {
      ctx.clearRect(0, 0, 240, 240);
      ctx.save();
      ctx.beginPath();
      ctx.arc(120, 120, 114, 0, Math.PI * 2);
      ctx.clip();

      const grad = ctx.createRadialGradient(120, 120, 16, 120, 120, 118);
      grad.addColorStop(0, '#1e2f5e');
      grad.addColorStop(1, '#0b1024');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 240, 240);

      // Background faint pixel stars
      for (let i = 0; i < 48; i++) {
        const sx = (i * 53 + 19) % 220 + 10;
        const sy = (i * 37 + 29) % 220 + 10;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(255,244,210,0.65)' : 'rgba(185,215,255,0.45)';
        ctx.fillRect(sx, sy, 2, 2);
      }

      // Constellation golden connecting lines
      ctx.strokeStyle = 'rgba(246, 212, 132, 0.65)';
      ctx.lineWidth = 1.6;
      for (const [a, b] of c.edges) {
        const p1 = c.stars[a];
        const p2 = c.stars[b];
        ctx.beginPath();
        ctx.moveTo(p1[0] * 240, p1[1] * 240);
        ctx.lineTo(p2[0] * 240, p2[1] * 240);
        ctx.stroke();
      }

      // Bright constellation stars
      for (const [nx, ny] of c.stars) {
        const x = nx * 240;
        const y = ny * 240;
        ctx.fillStyle = 'rgba(255, 232, 158, 0.35)';
        ctx.beginPath();
        ctx.arc(x, y, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff9de';
        ctx.fillRect(Math.round(x - 2), Math.round(y - 2), 4, 4);
      }

      // Animated shooting star across eyepiece if triggered
      if (meteorT >= 0 && meteorT <= 1) {
        const mx = 220 - meteorT * 200;
        const my = 35 + meteorT * 130;
        ctx.strokeStyle = 'rgba(255, 250, 210, 0.95)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(mx, my);
        ctx.lineTo(mx + 34, my - 22);
        ctx.stroke();
      }
      ctx.restore();

      // Brass eyepiece rim
      ctx.strokeStyle = '#c89b4b';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(120, 120, 114, 0, Math.PI * 2);
      ctx.stroke();
    };
    drawLens();

    this.card.querySelector('[data-close]')!.addEventListener('click', () => this.close());
    this.card.querySelector('#star-next-btn')!.addEventListener('click', () => {
      this.currentConstellationIdx = (this.currentConstellationIdx + 1) % CONSTELLATIONS.length;
      this.renderTelescopeModal();
    });
    this.card.querySelector('#star-wish-btn')!.addEventListener('click', () => {
      const inp = this.card.querySelector<HTMLInputElement>('#star-wish-input')!;
      const wishText = inp.value.trim() || '愿我们永远拥有温暖的好天气';
      inp.value = '';
      this.hooks.onStarWish(wishText, c.name);
      // Animate shooting star in eyepiece
      const t0 = performance.now();
      const anim = (now: number) => {
        const p = (now - t0) / 650;
        if (p <= 1 && this.currentModal === 'telescope') {
          drawLens(p);
          requestAnimationFrame(anim);
        } else if (this.currentModal === 'telescope') {
          drawLens(-1);
        }
      };
      requestAnimationFrame(anim);
    });
  }

  // === 1. Retro Radio Panel ===
  public openRadio(): void {
    this.currentModal = 'radio';
    this.overlay.classList.remove('hidden');
    const r = this.hooks.getRadio();

    this.card.className = 'modal-card';
    this.card.innerHTML = `
      <div class="modal-header">
        <h3>📻 复古收音机 · 白噪音与音乐共享</h3>
        <button type="button" class="icon-close-btn" data-close>✕</button>
      </div>
      <div class="radio-body">
        <p class="modal-desc">内置 Web Audio 治愈环境音（可自由混音），还可导入本地 MP3 / WAV / OGG 并通过 WebRTC 音频流实时共享给伙伴。</p>

        <div class="slider-row">
          <label>🌧️ 窗外细雨</label>
          <input type="range" min="0" max="100" value="${Math.round(r.rain * 100)}" id="rad-rain" />
          <span>${Math.round(r.rain * 100)}%</span>
        </div>
        <div class="slider-row">
          <label>🔥 壁炉噼啪</label>
          <input type="range" min="0" max="100" value="${Math.round(r.fireplace * 100)}" id="rad-fire" />
          <span>${Math.round(r.fireplace * 100)}%</span>
        </div>
        <div class="slider-row">
          <label>📖 轻柔翻书</label>
          <input type="range" min="0" max="100" value="${Math.round(r.pages * 100)}" id="rad-pages" />
          <span>${Math.round(r.pages * 100)}%</span>
        </div>

        <div class="radio-presets">
          <button type="button" class="chip-btn" id="preset-rain-fire">🌧️+🔥 雨夜壁炉</button>
          <button type="button" class="chip-btn" id="preset-study">📖 午后书房</button>
          <button type="button" class="chip-btn" id="preset-mute">${r.masterMute ? '🔊 恢复声音' : '🔇 一键静音'}</button>
        </div>

        <div class="radio-fortune-box">
          <div class="radio-fortune-head">
            <span>✨ 今日治愈签 · 电台天气播报</span>
            <div class="inline-row" style="gap:6px;">
              <button type="button" class="btn-warm" id="rad-fortune-btn" style="padding:5px 10px; font-size:12px;" ${this.radioFortuneBusy ? 'disabled' : ''}>
                ${this.radioFortuneBusy ? '📡 正在调频接收...' : '📻 抽取治愈签 / 天气播报'}
              </button>
              ${
                this.lastRadioFortune
                  ? '<button type="button" class="chip-btn" id="rad-fortune-share">💬 分享到聊天</button>'
                  : ''
              }
            </div>
          </div>
          <div class="radio-fortune-text" id="rad-fortune-text">
            ${
              this.lastRadioFortune
                ? this.escape(this.lastRadioFortune)
                : '点击按钮，复古电台将结合当前楼层、昼夜与窗外天气为你播报今日治愈签～'
            }
          </div>
        </div>

        <div class="music-share-box">
          <div class="music-title">🎵 本地音乐共享（WebRTC 音频流同步）</div>
          <div class="music-status">
            ${
              r.trackName
                ? `正在播放：<strong>${this.escape(r.trackName)}</strong>${r.sharedBy ? `（由 ${this.escape(r.sharedBy)} 分享）` : ''}`
                : '尚未导入本地音乐文件（支持 MP3 / WAV / OGG）'
            }
          </div>
          <div class="music-actions">
            <label class="btn-primary file-label">
              📂 导入本地音频并同步
              <input type="file" accept=".mp3,.wav,.ogg,audio/*" id="rad-file-input" hidden />
            </label>
            ${
              r.trackName
                ? `<button type="button" class="btn-secondary" id="rad-toggle-play">${r.trackPlaying ? '⏸ 暂停' : '▶ 继续播放'}</button>`
                : ''
            }
          </div>
        </div>
      </div>
    `;

    this.card.querySelector('[data-close]')!.addEventListener('click', () => this.close());
    const bindSlider = (id: string, key: 'rain' | 'fireplace' | 'pages' | 'xmasMusicBox') => {
      const inp = this.card.querySelector<HTMLInputElement>(`#${id}`)!;
      inp.addEventListener('input', () => {
        const val = Number(inp.value) / 100;
        inp.nextElementSibling!.textContent = `${inp.value}%`;
        this.hooks.onRadioChange({ ...this.hooks.getRadio(), [key]: val, masterMute: false });
      });
    };
    bindSlider('rad-rain', 'rain');
    bindSlider('rad-fire', 'fireplace');
    bindSlider('rad-pages', 'pages');

    this.card.querySelector('#preset-rain-fire')!.addEventListener('click', () => {
      this.hooks.onRadioChange({ ...this.hooks.getRadio(), rain: 0.65, fireplace: 0.7, pages: 0, masterMute: false });
      this.openRadio();
    });
    this.card.querySelector('#preset-study')!.addEventListener('click', () => {
      this.hooks.onRadioChange({ ...this.hooks.getRadio(), rain: 0.25, fireplace: 0.2, pages: 0.75, masterMute: false });
      this.openRadio();
    });
    this.card.querySelector('#preset-mute')!.addEventListener('click', () => {
      const cur = this.hooks.getRadio();
      this.hooks.onRadioChange({ ...cur, masterMute: !cur.masterMute });
      this.openRadio();
    });

    const fileInput = this.card.querySelector<HTMLInputElement>('#rad-file-input')!;
    fileInput.addEventListener('change', async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      await this.hooks.onImportAudioFile(file);
      this.openRadio();
    });

    this.card.querySelector('#rad-toggle-play')?.addEventListener('click', () => {
      this.hooks.onToggleTrackPlay();
      this.openRadio();
    });

    this.card.querySelector('#rad-fortune-btn')?.addEventListener('click', async () => {
      if (this.radioFortuneBusy) return;
      this.radioFortuneBusy = true;
      this.openRadio();
      try {
        const res = await this.hooks.onRequestRadioFortune();
        this.lastRadioFortune = res.text;
        this.hooks.onPageTurnSfx();
      } finally {
        this.radioFortuneBusy = false;
        if (this.currentModal === 'radio') this.openRadio();
      }
    });

    this.card.querySelector('#rad-fortune-share')?.addEventListener('click', () => {
      if (!this.lastRadioFortune) return;
      this.hooks.onShareRadioFortune(this.lastRadioFortune);
      this.hooks.onToast('📻 已将今日电台治愈签分享到房间聊天框！');
    });
  }

  // === 2. Shared Fridge Sticky Notes Wall ===
  public openFridge(): void {
    this.currentModal = 'fridge';
    this.overlay.classList.remove('hidden');
    const notes = this.hooks.getNotes();

    this.card.className = 'modal-card modal-wide';
    this.card.innerHTML = `
      <div class="modal-header">
        <h3>🧊 冰箱双人共享便签墙</h3>
        <button type="button" class="icon-close-btn" data-close>✕</button>
      </div>
      <div class="fridge-body">
        <form id="note-form" class="note-composer">
          <textarea id="note-text" rows="2" maxlength="160" placeholder="写下一张便利贴贴在冰箱门上（自动存档并实时同步给伙伴）..."></textarea>
          <div class="note-composer-bar">
            <div class="note-colors">
              <label><input type="radio" name="ncol" value="butter" checked /><span class="nc-dot butter"></span>暖黄</label>
              <label><input type="radio" name="ncol" value="blush" /><span class="nc-dot blush"></span>樱粉</label>
              <label><input type="radio" name="ncol" value="mint" /><span class="nc-dot mint"></span>薄荷</label>
              <label><input type="radio" name="ncol" value="lavender" /><span class="nc-dot lavender"></span>淡紫</label>
            </div>
            <button type="submit" class="btn-primary">📌 贴上冰箱</button>
          </div>
        </form>

        <div class="notes-grid">
          ${
            notes.length === 0
              ? '<div class="empty-tip">冰箱门上还没有便签，快来贴第一张吧～</div>'
              : notes
                  .map(
                    (n) => `
              <div class="sticky-note ${n.color}">
                <div class="note-pin"></div>
                <p>${this.escape(n.text)}</p>
                <div class="note-meta">
                  <span>— ${this.escape(n.author)}</span>
                  <button type="button" class="note-del" data-del="${n.id}" title="撕下便签">✕</button>
                </div>
              </div>`
                  )
                  .join('')
          }
        </div>
      </div>
    `;

    this.card.querySelector('[data-close]')!.addEventListener('click', () => this.close());
    this.card.querySelector('#note-form')!.addEventListener('submit', (e) => {
      e.preventDefault();
      const ta = this.card.querySelector<HTMLTextAreaElement>('#note-text')!;
      const text = ta.value.trim();
      if (!text) return;
      const col = (this.card.querySelector<HTMLInputElement>('input[name="ncol"]:checked')?.value ||
        'butter') as StickyNote['color'];
      this.hooks.onAddNote(text, col);
      this.openFridge();
    });
    this.card.querySelectorAll<HTMLButtonElement>('[data-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.hooks.onDeleteNote(btn.dataset.del!);
        this.openFridge();
      });
    });
  }

  // === 3. Window Day/Night & Weather Switcher (with System Time Auto Mode!) ===
  public openWindowControl(): void {
    this.currentModal = 'window';
    this.overlay.classList.remove('hidden');
    const env = this.hooks.getEnv();
    const sysTod = getSystemTimeOfDay();
    const sysMeta = getTimeOfDayMeta(sysTod);
    const clock = formatLocalClock();
    const nyMode = this.hooks.getNewYearMode?.() ?? 'auto';
    const activeFestival = this.hooks.getActiveFestival?.() ?? (this.hooks.isNewYearActive?.() ? 'new_year' : 'normal');
    const festBadge =
      activeFestival === 'lunar_eve'
        ? tx('· 当前：除夕模式', '· Aktif: Malam Imlek')
        : activeFestival === 'spring_festival'
          ? tx('· 当前：春节模式', '· Aktif: Imlek')
          : activeFestival === 'new_year'
            ? tx('· 当前：元旦模式', '· Aktif: Tahun Baru')
            : tx('· 当前：日常模式', '· Aktif: Harian');

    this.card.className = 'modal-card';
    this.card.innerHTML = `
      <div class="modal-header">
        <h3>🌤️ 昼夜光影与窗外天气</h3>
        <button type="button" class="icon-close-btn" data-close>✕</button>
      </div>
      <div class="env-body">
        <div class="auto-time-banner ${env.autoTimeOfDay ? 'is-auto' : 'is-manual'}">
          <div>
            <strong>${env.autoTimeOfDay ? '🕒 当前：自动跟随系统时间' : '✋ 当前：手动定格昼夜模式'}</strong>
            <div class="sub-line">
              设备时钟 ${clock}（对应 ${sysMeta.icon} ${sysMeta.label}）· 06:00 白天 / 17:00 黄昏 / 19:30 深夜
            </div>
          </div>
          <button type="button" class="${env.autoTimeOfDay ? 'btn-warm' : 'btn-primary'}" id="btn-auto-time">
            ${env.autoTimeOfDay ? '✓ 已开启自动' : '🕒 跟随系统时间'}
          </button>
        </div>

        <div class="env-section">
          <div class="env-label">手动切换昼夜光影（B1 地下室将始终保留低照度私密暖灯氛围）</div>
          <div class="env-btn-group">
            <button type="button" class="env-choice ${!env.autoTimeOfDay && env.timeOfDay === 'day' ? 'active' : ''}" data-tod="day">☀️ 暖阳白天</button>
            <button type="button" class="env-choice ${!env.autoTimeOfDay && env.timeOfDay === 'dusk' ? 'active' : ''}" data-tod="dusk">🌇 橘色黄昏</button>
            <button type="button" class="env-choice ${!env.autoTimeOfDay && env.timeOfDay === 'night' ? 'active' : ''}" data-tod="night">🌙 星夜月光</button>
          </div>
        </div>
        <div class="env-section">
          <div class="env-label">窗外、二楼阳台与三楼露台天气</div>
          <div class="env-btn-group">
            <button type="button" class="env-choice ${env.weather === 'clear' ? 'active' : ''}" data-w="clear">🌤️ 晴朗微风</button>
            <button type="button" class="env-choice ${env.weather === 'rain' ? 'active' : ''}" data-w="rain">🌧️ 细雨绵绵</button>
            <button type="button" class="env-choice ${env.weather === 'snow' ? 'active' : ''}" data-w="snow">❄️ 轻雪纷飞</button>
          </div>
        </div>

        <div class="env-section ny-env-section">
          <div class="env-label">
            🏮 ${tx('统一节日主题模式（UTC+8 自动触发）', 'Mode Tema Festival (Otomatis UTC+8)')}
            <span class="ny-env-status">${festBadge}</span>
          </div>
          <div class="env-btn-group ny-mode-grid">
            <button type="button" class="env-choice ${nyMode === 'auto' ? 'active' : ''}" data-ny-mode="auto">🗓️ ${tx('自动', 'Auto')}</button>
            <button type="button" class="env-choice ${nyMode === 'normal' ? 'active' : ''}" data-ny-mode="normal">🏡 ${tx('日常', 'Harian')}</button>
            <button type="button" class="env-choice ${nyMode === 'new_year' ? 'active' : ''}" data-ny-mode="new_year">🎆 ${tx('元旦', 'Thn Baru')}</button>
            <button type="button" class="env-choice ${nyMode === 'lunar_eve' ? 'active' : ''}" data-ny-mode="lunar_eve">🏮 ${tx('除夕', 'Mlm Imlek')}</button>
            <button type="button" class="env-choice ${nyMode === 'spring_festival' ? 'active' : ''}" data-ny-mode="spring_festival">🧧 ${tx('春节', 'Imlek')}</button>
          </div>
          <div class="inline-row" style="margin-top:8px; gap:8px; flex-wrap:wrap;">
            <button type="button" class="btn-warm" id="btn-ny-sim10" style="flex:1; font-size:12.5px; padding:7px 10px;">
              ⏱️ ${tx('模拟最后 10 秒倒计时', 'Simulasi 10 Detik Terakhir')}
            </button>
            <button type="button" class="btn-primary" id="btn-ny-angpao-env" style="font-size:12.5px; padding:7px 11px;">
              🧧 ${tx('发红包', 'Angpao')}
            </button>
            <button type="button" class="btn-secondary" id="btn-ny-cheers-env" style="font-size:12.5px; padding:7px 11px;">
              🥂 ${tx('干杯', 'Bersulang')}
            </button>
          </div>
        </div>
      </div>
    `;

    this.card.querySelector('[data-close]')!.addEventListener('click', () => this.close());
    this.card.querySelector('#btn-auto-time')!.addEventListener('click', () => {
      const cur = this.hooks.getEnv();
      const targetTod = getSystemTimeOfDay();
      this.hooks.onEnvChange(targetTod, cur.weather, true);
      this.openWindowControl();
    });
    this.card.querySelectorAll<HTMLButtonElement>('[data-tod]').forEach((b) => {
      b.addEventListener('click', () => {
        const cur = this.hooks.getEnv();
        this.hooks.onEnvChange(b.dataset.tod as TimeOfDay, cur.weather, false);
        this.openWindowControl();
      });
    });
    this.card.querySelectorAll<HTMLButtonElement>('[data-w]').forEach((b) => {
      b.addEventListener('click', () => {
        const cur = this.hooks.getEnv();
        this.hooks.onEnvChange(cur.timeOfDay, b.dataset.w as WeatherType, cur.autoTimeOfDay);
        this.openWindowControl();
      });
    });
    this.card.querySelectorAll<HTMLButtonElement>('[data-ny-mode]').forEach((b) => {
      b.addEventListener('click', () => {
        this.hooks.onSetNewYearMode?.(b.dataset.nyMode as NewYearMode);
        this.openWindowControl();
      });
    });
    this.card.querySelector('#btn-ny-sim10')?.addEventListener('click', () => {
      this.close();
      this.hooks.onStartNewYearSim10s?.();
    });
    this.card.querySelector('#btn-ny-angpao-env')?.addEventListener('click', () => {
      this.close();
      this.hooks.onNewYearAngpao?.();
    });
    this.card.querySelector('#btn-ny-cheers-env')?.addEventListener('click', () => {
      this.close();
      this.hooks.onNewYearCheers?.();
    });
  }

  // === 4. Healing Bookshelf Reader ===
  public openBookshelf(): void {
    this.currentModal = 'bookshelf';
    this.overlay.classList.remove('hidden');
    this.currentQuoteIdx = Math.floor(Math.random() * HEALING_QUOTES.length);
    this.hooks.onPageTurnSfx();
    this.renderBookQuote();
  }

  private renderBookQuote(): void {
    const q = HEALING_QUOTES[this.currentQuoteIdx];
    this.card.className = 'modal-card';
    this.card.innerHTML = `
      <div class="modal-header">
        <h3>📚 治愈系书架 · 随机书摘</h3>
        <button type="button" class="icon-close-btn" data-close>✕</button>
      </div>
      <div class="book-page">
        <span class="book-tag"># ${q.tag}</span>
        <blockquote class="book-quote">“${q.text}”</blockquote>
        <div class="book-source">—— ${q.source}</div>
        <div class="book-actions">
          <button type="button" class="btn-primary" id="book-next">📖 翻阅下一页</button>
        </div>
      </div>
    `;
    this.card.querySelector('[data-close]')!.addEventListener('click', () => this.close());
    this.card.querySelector('#book-next')!.addEventListener('click', () => {
      this.currentQuoteIdx =
        (this.currentQuoteIdx + 1 + Math.floor(Math.random() * (HEALING_QUOTES.length - 1))) % HEALING_QUOTES.length;
      this.hooks.onPageTurnSfx();
      this.renderBookQuote();
    });
  }

  // === 4b. 2F Bilingual Chinese-Indonesian Bookshelf ===
  public openBilingualBookshelf(sharedBookmarkId?: string, sharedByName?: string): void {
    this.currentModal = 'bilingual_bookshelf';
    this.overlay.classList.remove('hidden');
    if (sharedBookmarkId) {
      this.activeVerseShelf = 'all';
      this.activeBookmarkId = getBookmarkById(sharedBookmarkId).id;
      this.sharedBookmarkNotice = sharedByName
        ? `💌 ${sharedByName} 邀请你一起共读这张中印双语书签`
        : '💌 收到伙伴分享的中印双语书签';
    } else {
      this.sharedBookmarkNotice = null;
    }
    this.hooks.onPageTurnSfx();
    this.renderBilingualBookshelf();
  }

  private getFilteredBookmarks(): BilingualBookmark[] {
    const favSet = new Set(this.hooks.getFavoriteBookmarks());
    if (this.activeVerseShelf === 'fav') {
      return BILINGUAL_BOOKMARKS.filter((b) => favSet.has(b.id));
    }
    if (this.activeVerseShelf === 'all') {
      return BILINGUAL_BOOKMARKS;
    }
    return BILINGUAL_BOOKMARKS.filter((b) => b.category === this.activeVerseShelf);
  }

  private renderBilingualBookshelf(): void {
    const favs = this.hooks.getFavoriteBookmarks();
    const favSet = new Set(favs);
    const list = this.getFilteredBookmarks();
    const curIdx = Math.max(0, list.findIndex((b) => b.id === this.activeBookmarkId));
    const bm = list[curIdx] ?? null;
    if (bm) this.activeBookmarkId = bm.id;

    const catMeta = bm ? VERSE_CATEGORY_META[bm.category] : null;
    const isFav = bm ? favSet.has(bm.id) : false;

    this.card.className = 'modal-card modal-wide';
    this.card.innerHTML = `
      <div class="modal-header">
        <h3>📖 暖木书架 · 中印双语经典句集</h3>
        <button type="button" class="icon-close-btn" data-close>✕</button>
      </div>

      ${
        this.sharedBookmarkNotice
          ? `<div class="bv-shared-banner">${this.escape(this.sharedBookmarkNotice)}</div>`
          : ''
      }

      <div class="bv-shelf-tabs">
        <button type="button" class="bv-tab-btn ${this.activeVerseShelf === 'all' ? 'active' : ''}" data-vshelf="all">
          📚 全部 (${BILINGUAL_BOOKMARKS.length})
        </button>
        <button type="button" class="bv-tab-btn ${this.activeVerseShelf === 'love' ? 'active' : ''}" data-vshelf="love">
          ❤️ 爱与陪伴
        </button>
        <button type="button" class="bv-tab-btn ${this.activeVerseShelf === 'peace' ? 'active' : ''}" data-vshelf="peace">
          🌿 平安与安慰
        </button>
        <button type="button" class="bv-tab-btn ${this.activeVerseShelf === 'faith' ? 'active' : ''}" data-vshelf="faith">
          ✨ 信心与力量
        </button>
        <button type="button" class="bv-tab-btn ${this.activeVerseShelf === 'fav' ? 'active' : ''}" data-vshelf="fav">
          ⭐ 收藏 (${favs.length})
        </button>
      </div>

      ${
        bm && catMeta
          ? `
        <div class="bv-bookmark-card">
          <div class="bv-card-top">
            <div class="bv-ref-wrap">
              <span class="bv-shelf-pill">${catMeta.icon} ${catMeta.titleZh} · ${catMeta.titleId}</span>
              <strong class="bv-ref-title">${this.escape(bm.refZh)} · ${this.escape(bm.refId)}</strong>
            </div>
            <button type="button" class="bv-fav-btn ${isFav ? 'active' : ''}" id="bv-fav-btn" title="收藏书签">
              ${isFav ? '⭐ 已收藏' : '☆ 收藏书签'}
            </button>
          </div>

          <div class="bv-verse-zh">${this.escape(bm.textZh)}</div>
          <div class="bv-verse-id">“${this.escape(bm.textId)}”</div>

          <div class="bv-keywords-box">
            <span class="bv-kw-label">🔤 印尼语关键词小贴士：</span>
            ${bm.keywords
              .map(
                (kw) =>
                  `<span class="bv-kw-chip"><strong>${this.escape(kw.word)}</strong> = ${this.escape(kw.meaning)}</span>`
              )
              .join('')}
          </div>
        </div>

        <div class="bv-nav-row">
          <button type="button" class="btn-secondary" id="bv-prev-btn">⬅️ 上一张</button>
          <button type="button" class="btn-warm" id="bv-random-btn">🎲 随机抽取今日书签</button>
          <button type="button" class="btn-secondary" id="bv-next-btn">下一张 ➡️</button>
        </div>

        <div class="bv-footer-row">
          <span class="bv-page-num">第 ${curIdx + 1} / ${list.length} 张</span>
          <button type="button" class="btn-primary" id="bv-share-btn">💌 分享当前书签给伙伴</button>
        </div>
      `
          : `
        <div class="empty-tip" style="padding:26px 12px; text-align:center; color:#755844;">
          ⭐ 书签收藏夹还是空的哦～ 点击任意卡片右上角的「☆ 收藏书签」即可永久收藏！
        </div>
      `
      }
    `;

    this.card.querySelector('[data-close]')!.addEventListener('click', () => this.close());

    this.card.querySelectorAll<HTMLButtonElement>('[data-vshelf]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeVerseShelf = btn.dataset.vshelf as 'all' | 'fav' | VerseCategory;
        this.sharedBookmarkNotice = null;
        this.hooks.onPageTurnSfx();
        const nextList = this.getFilteredBookmarks();
        if (nextList.length > 0 && !nextList.some((b) => b.id === this.activeBookmarkId)) {
          this.activeBookmarkId = nextList[0].id;
        }
        this.renderBilingualBookshelf();
      });
    });

    this.card.querySelector('#bv-fav-btn')?.addEventListener('click', () => {
      if (!bm) return;
      this.hooks.onToggleFavoriteBookmark(bm.id);
      this.renderBilingualBookshelf();
    });

    this.card.querySelector('#bv-prev-btn')?.addEventListener('click', () => {
      if (list.length === 0) return;
      const nextIdx = (curIdx - 1 + list.length) % list.length;
      this.activeBookmarkId = list[nextIdx].id;
      this.sharedBookmarkNotice = null;
      this.hooks.onPageTurnSfx();
      this.renderBilingualBookshelf();
    });

    this.card.querySelector('#bv-next-btn')?.addEventListener('click', () => {
      if (list.length === 0) return;
      const nextIdx = (curIdx + 1) % list.length;
      this.activeBookmarkId = list[nextIdx].id;
      this.sharedBookmarkNotice = null;
      this.hooks.onPageTurnSfx();
      this.renderBilingualBookshelf();
    });

    this.card.querySelector('#bv-random-btn')?.addEventListener('click', () => {
      if (list.length === 0) return;
      let picked = list[Math.floor(Math.random() * list.length)];
      if (list.length > 1 && picked.id === this.activeBookmarkId) {
        picked = list[(curIdx + 1 + Math.floor(Math.random() * (list.length - 1))) % list.length];
      }
      this.activeBookmarkId = picked.id;
      this.sharedBookmarkNotice = null;
      this.hooks.onPageTurnSfx();
      this.renderBilingualBookshelf();
    });

    this.card.querySelector('#bv-share-btn')?.addEventListener('click', () => {
      if (!bm) return;
      this.hooks.onShareBilingualBookmark(bm.id);
    });
  }

  // === 5. 2F Gallery Lightbox ===
  public openGallerySlot(slotIndex: number): void {
    this.currentModal = 'gallery';
    this.activeGalleryIdx = slotIndex;
    this.overlay.classList.remove('hidden');
    const paintings = this.hooks.getPaintings();
    const p = paintings[slotIndex];

    this.card.className = 'modal-card';
    if (!p) {
      this.card.innerHTML = `
        <div class="modal-header">
          <h3>🖼️ 回忆相框 #${slotIndex + 1}</h3>
          <button type="button" class="icon-close-btn" data-close>✕</button>
        </div>
        <div class="gallery-empty">
          <p>这个相框还空着呢～</p>
          <p class="modal-desc">可以在一楼客厅玩「像素你画我猜」一键收藏画作，或点击画架创作新画挂上来！</p>
          <button type="button" class="btn-primary" id="open-easel-now">🎨 立即前往自由画室作画</button>
        </div>
      `;
      this.card.querySelector('[data-close]')!.addEventListener('click', () => this.close());
      this.card.querySelector('#open-easel-now')!.addEventListener('click', () => this.openFreeEasel());
      return;
    }

    this.card.innerHTML = `
      <div class="modal-header">
        <h3>🖼️ ${this.escape(p.title)}</h3>
        <button type="button" class="icon-close-btn" data-close>✕</button>
      </div>
      <div class="gallery-viewer">
        <canvas id="gallery-big-canvas" width="256" height="256" class="gallery-big-canvas"></canvas>
        <div class="gallery-meta">
          作者：<strong>${this.escape(p.author)}</strong> · 收藏于 ${new Date(p.createdAt).toLocaleString()}
        </div>
        <div class="gallery-btns">
          <button type="button" class="btn-secondary" id="gallery-new">🎨 去画室再画一幅</button>
          <button type="button" class="btn-danger" id="gallery-del">🗑 取下画作</button>
        </div>
      </div>
    `;
    const c = this.card.querySelector<HTMLCanvasElement>('#gallery-big-canvas')!;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#fdf6e8';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1024; i++) {
      if (!p.pixels[i]) continue;
      ctx.fillStyle = p.pixels[i];
      ctx.fillRect((i % 32) * 8, Math.floor(i / 32) * 8, 8, 8);
    }

    this.card.querySelector('[data-close]')!.addEventListener('click', () => this.close());
    this.card.querySelector('#gallery-new')!.addEventListener('click', () => this.openFreeEasel());
    this.card.querySelector('#gallery-del')!.addEventListener('click', () => {
      this.hooks.onDeletePainting(p.id);
      this.close();
    });
  }

  // === 6. Free-Draw Pixel Studio Easel ===
  public openFreeEasel(): void {
    this.currentModal = 'easel';
    this.overlay.classList.remove('hidden');
    this.easelPixels = new Array<string>(1024).fill('');
    this.easelUndo = [];
    this.easelTool = 'pen';

    this.card.className = 'modal-card modal-wide';
    this.card.innerHTML = `
      <div class="modal-header">
        <h3>🎨 自由像素画室（32×32）</h3>
        <button type="button" class="icon-close-btn" data-close>✕</button>
      </div>
      <div class="pictionary-layout">
        <div class="pic-canvas-col">
          <canvas id="easel-canvas" width="320" height="320" class="pixel-draw-canvas"></canvas>
        </div>
        <div class="pic-tools-col">
          <div class="tool-btn-row">
            <button type="button" class="tool-chip active" data-etool="pen">✏️ 画笔</button>
            <button type="button" class="tool-chip" data-etool="bucket">🎨 油漆桶</button>
            <button type="button" class="tool-chip" data-etool="eraser">🧽 橡皮</button>
            <button type="button" class="tool-chip" id="easel-undo">↩ 撤销</button>
            <button type="button" class="tool-chip" id="easel-clear">🗑 清空</button>
          </div>
          <div class="palette-grid" id="easel-palette"></div>
          <input type="text" id="easel-title" placeholder="给你的作品取个名字（如：三楼的星空）" maxlength="20" />
          <button type="button" class="btn-primary full-w" id="easel-save">🖼️ 装裱并挂上二楼回忆画廊</button>
        </div>
      </div>
    `;

    this.card.querySelector('[data-close]')!.addEventListener('click', () => this.close());
    const canvas = this.card.querySelector<HTMLCanvasElement>('#easel-canvas')!;
    const redraw = () => {
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#fdf6e8';
      ctx.fillRect(0, 0, 320, 320);
      for (let i = 0; i < 1024; i++) {
        if (!this.easelPixels[i]) continue;
        ctx.fillStyle = this.easelPixels[i];
        ctx.fillRect((i % 32) * 10, Math.floor(i / 32) * 10, 10, 10);
      }
      ctx.strokeStyle = 'rgba(130, 102, 74, 0.14)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 32; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 10 + 0.5, 0);
        ctx.lineTo(i * 10 + 0.5, 320);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i * 10 + 0.5);
        ctx.lineTo(320, i * 10 + 0.5);
        ctx.stroke();
      }
    };
    redraw();

    const pal = this.card.querySelector('#easel-palette')!;
    PIXEL_PALETTE.forEach((hex, idx) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `swatch-btn${idx === 0 ? ' active' : ''}`;
      b.style.background = hex;
      b.addEventListener('click', () => {
        this.easelColor = hex;
        if (this.easelTool === 'eraser') this.easelTool = 'pen';
        pal.querySelectorAll('.swatch-btn').forEach((x) => x.classList.remove('active'));
        b.classList.add('active');
      });
      pal.appendChild(b);
    });

    this.card.querySelectorAll<HTMLButtonElement>('[data-etool]').forEach((b) => {
      b.addEventListener('click', () => {
        this.easelTool = b.dataset.etool as 'pen' | 'eraser' | 'bucket';
        this.card.querySelectorAll('[data-etool]').forEach((x) => x.classList.toggle('active', x === b));
      });
    });

    this.card.querySelector('#easel-undo')!.addEventListener('click', () => {
      const prev = this.easelUndo.pop();
      if (prev) {
        this.easelPixels = prev;
        redraw();
      }
    });
    this.card.querySelector('#easel-clear')!.addEventListener('click', () => {
      this.easelUndo.push([...this.easelPixels]);
      this.easelPixels = new Array<string>(1024).fill('');
      redraw();
    });

    let drawing = false;
    const applyAt = (e: PointerEvent, isStart: boolean) => {
      const rect = canvas.getBoundingClientRect();
      const x = Math.floor(((e.clientX - rect.left) / rect.width) * 32);
      const y = Math.floor(((e.clientY - rect.top) / rect.height) * 32);
      if (x < 0 || x >= 32 || y < 0 || y >= 32) return;
      if (this.easelTool === 'bucket') {
        if (!isStart) return;
        const filled = floodFill32(this.easelPixels, x, y, this.easelColor);
        if (filled) {
          this.easelUndo.push([...this.easelPixels]);
          this.easelPixels = filled;
          redraw();
        }
        return;
      }
      if (isStart) this.easelUndo.push([...this.easelPixels]);
      this.easelPixels[y * 32 + x] = this.easelTool === 'eraser' ? '' : this.easelColor;
      redraw();
    };
    canvas.addEventListener('pointerdown', (e) => {
      drawing = true;
      canvas.setPointerCapture(e.pointerId);
      applyAt(e, true);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (drawing) applyAt(e, false);
    });
    canvas.addEventListener('pointerup', () => (drawing = false));
    canvas.addEventListener('pointercancel', () => (drawing = false));

    this.card.querySelector('#easel-save')!.addEventListener('click', () => {
      if (!this.easelPixels.some((p) => p !== '')) {
        this.hooks.onToast('画布还是空的，先画几笔再装裱吧～');
        return;
      }
      const title =
        (this.card.querySelector<HTMLInputElement>('#easel-title')!.value || '').trim() || '自由画室小画';
      this.hooks.onSaveStudioPainting({
        id: `paint-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title,
        author: this.hooks.getLocalName(),
        createdAt: Date.now(),
        pixels: [...this.easelPixels],
      });
      this.close();
    });
  }

  private escape(s: string): string {
    return s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}
