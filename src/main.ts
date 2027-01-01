import './style.css';
import {
  formatFloorCode,
  type BottleLetter,
  type CalendarEvent,
  type CharacterId,
  ChatMessage,
  ChristmasMode,
  type ChristmasWishCard,
  CostumeId,
  EmoteId,
  FloorId,
  FurnitureInstance,
  type HeadAccessory,
  HeldItem,
  Painting,
  type PigAccessory,
  type PigletState,
  PlayerState,
  type SeedType,
  StickyNote,
  WorldSyncState,
} from './types';
import { loadAllAssets, type LoadedAssets } from './engine/assetLoader';
import { VillaRenderer } from './engine/renderer';
import type { Camera3DMode, Villa3DFrameState, Villa3DRenderer } from './engine/villa3dRenderer';
import { DreamWorldController } from './engine/dreamWorld';
import {
  getBottomDef,
  getCostumeDef,
  getDefaultPartsForCostume,
  getHatDef,
  getShoesDef,
  getTopDef,
  resolveOutfitParts,
} from './engine/costumeBaker';
import { isoToTile, pointInColliders, resolveSlideMovement, screenDirToTileDelta, screenVecToDir8, tileToIso, tileVecToDir8 } from './engine/iso';
import { findSeatById, getFloorColliders, getFloorMap, isPointInPool } from './data/villaMaps';
import { GAME_HALL_BY_ID, type GameHallLaunchId } from './data/gameHallCatalog';
import { hitTestGameHallNpcIso } from './engine/gameRoomRenderer';
import { HUD_TEXT } from './i18n';
import {
  createDefaultBouquets,
  createDefaultGardenPlots,
  decodeSaveCode,
  encodeSaveCode,
  exportSaveJson,
  importSaveJson,
  loadPersistedSave,
  savePersistedState,
} from './systems/storage';
import { VillaCloudSave } from './systems/cloudSave';
import { VillaFeedbackBox, buildGitHubIssueUrl } from './systems/feedback';
import { getSystemTimeOfDay, getTimeOfDayMeta } from './systems/timeOfDay';
import { getChristmasFestivalPhase, isChristmasActive, sealWishText } from './systems/calendar';
import {
  getBeijingCountdown,
  isLunarFestival,
  loadNewYearMode,
  loadNewYearWishes,
  mergeNewYearWishes,
  pickRandomAngpaoReward,
  resolveActiveFestival,
  saveNewYearMode,
  saveNewYearWishes,
  type ActiveFestival,
  type FestivalMode,
  type NewYearWish,
  type PendingAngpao,
} from './systems/newYear';
import { NewYearFireworkOverlay } from './engine/newYearRenderer';
import { VillaNewYearUi } from './ui/newYearUi';
import { CozyAudioEngine } from './systems/audio';
import { HideSeekController, HS_PROPS, getHsPropLabel, type HsDecoyProp, type HsZoneId } from './systems/hideSeek';
import { WordSyncManager } from './systems/wordSync';
import { PartyGamesHub } from './systems/partyGames';
import { VillaNetwork, type NetPacket } from './systems/network';
import { VillaHud } from './ui/hud';
import {
  MiniGamesModal,
  createInitialGomoku,
  createInitialPictionary,
  createMemoryGame,
} from './ui/minigames';
import { VillaFeatureModals } from './ui/modals';
import { registerTabletopSpriteProvider } from './ui/tabletopLounge';
import { DiningFirstPersonView } from './ui/diningView';
import { WindowPanoramaView } from './ui/windowView';
import { PolaroidController } from './ui/polaroidModal';
import { detectPolaroidSceneName, MAX_POLAROID_PHOTOS } from './systems/polaroid';
import { getFoodDef } from './data/foodCatalog';
import { loadLocalFishDex, mergeFishRecords, saveLocalFishDex } from './data/fishCatalog';
import { judgeGuessWithAi, loadAiJudgeConfig, matchGuessLocally } from './systems/pictionaryJudge';
import {
  generateCatCozyLine,
  generateChristmasWishIdea,
  generateDiningTopic,
  generateDriftBottleLetter,
  generateRadioBroadcast,
  isAiEnabled,
  judgeTurtleSoupWithAi,
} from './systems/deepseek';
import {
  createInitialMastermind,
  createInitialTurtleSoup,
  evaluateMastermindGuess,
  getTurtleSoupPuzzle,
} from './data/logicGames';
import {
  PIG_FEED_OPTIONS,
  PIG_TREASURES,
  createDefaultPiglet,
  getPigAffectionLevel,
  pickRandomPigDreamLine,
} from './data/pigletData';
import { sanitizeTreeConfig } from './data/xmasTreeData';
import { getBookmarkById } from './data/bilingualVerses';
import { tx } from './i18n';

const PLAYER_SPEED = 4.6;
const PLAYER_RADIUS = 0.34;
const EMOTE_KEYS: EmoteId[] = ['heart', 'happy', 'coffee', 'sleepy', 'music'];

type ElevatorAnimPhase =
  | 'idle'
  | 'opening_enter'
  | 'closing'
  | 'fade_out'
  | 'travel_hold'
  | 'fade_in'
  | 'arrived_open';

class VillaApp {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private loadedAssets!: LoadedAssets;
  private renderer!: VillaRenderer;
  private viewMode: '2d' | '3d' = '2d';
  private cam3dMode: Camera3DMode = 'sandbox';
  private renderer3d: Villa3DRenderer | null = null;
  private loading3dPromise: Promise<Villa3DRenderer> | null = null;
  private audio = new CozyAudioEngine();
  private network!: VillaNetwork;
  private cloudSave!: VillaCloudSave;
  private feedbackBox!: VillaFeedbackBox;
  private hud!: VillaHud;
  private miniGames!: MiniGamesModal;
  private featureModals!: VillaFeatureModals;
  private diningView!: DiningFirstPersonView;
  private windowView!: WindowPanoramaView;
  private polaroid!: PolaroidController;
  private hideSeek!: HideSeekController;
  private wordSync!: WordSyncManager;
  private partyGames!: PartyGamesHub;
  private dreamWorld!: DreamWorldController;
  private nyFireworkOverlay!: NewYearFireworkOverlay;
  private nyUi!: VillaNewYearUi;
  private newYearMode: FestivalMode = loadNewYearMode();
  private newYearWishes: NewYearWish[] = loadNewYearWishes();
  private nySimTargetMs: number | null = null;
  private nySimKind: 'new_year' | 'spring_festival' = 'new_year';
  private nyLastTickSec: number | null = null;
  private nyMidnightCelebratedKey: string | null = null;
  private nyFeastCycleIdx = 0;
  private was3DBeforeDream = false;
  private hsSavedFollowPartner = false;
  private hsSavedPigFollow = false;
  private hsReturnFloor: FloorId | null = null;
  private hoveredGameNpcId: string | null = null;

  private localPlayer: PlayerState;
  private unlockedChristmasGift = false;
  private mastermindBestSteps: number | null = null;
  private turtleSoupSolvedIds: string[] = [];
  private favoriteBookmarks: string[] = [];
  private preBathrobeCostume: CostumeId | null = null;
  private remotePlayer: PlayerState | null = null;
  private remoteTarget: { x: number; y: number } | null = null;
  private world: WorldSyncState;

  private keys = new Set<string>();
  private joyVec = { x: 0, y: 0 };
  private clickTarget: { x: number; y: number; autoInteractId?: string } | null = null;
  private nearestFurniture: FurnitureInstance | null = null;
  private followingPartner = false;
  private toastTimer: number | null = null;
  private pendingSnapshotToast = true;
  private lastSnapshotToastAt = 0;
  private lastCatPetActionAt = 0;
  private lastPigPetActionAt = 0;
  private lakeLuckBoost = 0;
  private localFishingSession = { count: 0, maxCm: 0, lastFishName: '' };
  private partnerFishingSession: { name: string; count: number; maxCm: number; lastFishName: string } | null = null;

  // Elevator animated door & multi-floor transition state machine
  private elevatorAnim: {
    phase: ElevatorAnimPhase;
    fromFloor: FloorId;
    targetFloor: FloorId;
    timer: number;
    doorTarget: number;
    viaYardPortal?: boolean;
  } = {
    phase: 'idle',
    fromFloor: 1,
    targetFloor: 1,
    timer: 0,
    doorTarget: 0,
    viaYardPortal: false,
  };

  private lastNetSyncAt = 0;
  private lastSentPlayerSig = '';
  private lastPigNetSyncAt = 0;
  private pigWanderGoal: { floor: FloorId; x: number; y: number } | null = null;
  private pigWanderCooldown = 2.5;
  private pigSniffCooldown = 14;
  private pigAutoSleptNight = false;
  private pigDayNapCooldown = 55;
  private pigTargetPos: { x: number; y: number } | null = null;
  private lastTimeMs = performance.now();
  private pendingCanvasResize = false;

  constructor() {
    this.canvas = document.getElementById('villa-canvas') as HTMLCanvasElement;
    this.ctx = this.canvas.getContext('2d')!;

    const save = loadPersistedSave();
    const f1 = getFloorMap(1);

    this.unlockedChristmasGift = Boolean(save.unlockedChristmasGift);
    this.mastermindBestSteps = save.mastermindBestSteps ?? null;
    this.turtleSoupSolvedIds = save.turtleSoupSolvedIds ?? [];
    this.favoriteBookmarks = save.favoriteBookmarks ?? [];
    this.localPlayer = {
      id: `p-${Math.random().toString(36).slice(2, 8)}`,
      name: save.nickname,
      outfit: save.outfit,
      costume: save.costume,
      outfitParts: resolveOutfitParts(save.costume, save.outfitParts),
      festiveHat: false,
      headAccessory: 'none',
      scooterLivery: save.scooterLivery ?? 'cream',
      floor: 1,
      x: f1.spawnPos.x,
      y: f1.spawnPos.y,
      dir: 'SE',
      pose: 'idle',
      walkPhase: 0,
      seatId: null,
      heldItem: 'none',
      bubbleText: '',
      bubbleUntil: 0,
      emote: null,
      emoteUntil: 0,
    };

    const initialAutoTime = save.autoTimeOfDay;
    const initialTod = initialAutoTime ? getSystemTimeOfDay() : save.timeOfDay;

    this.world = {
      timeOfDay: initialTod,
      autoTimeOfDay: initialAutoTime,
      weather: save.weather,
      bedsideLamps: { ...save.bedsideLamps },
      tableItems: [],
      picnicItems: [],
      notes: save.notes,
      calendarEvents: save.calendarEvents,
      christmasMode: save.christmasMode,
      paintings: save.paintings,
      polaroids: save.polaroids ?? [],
      radio: {
        rain: 0,
        fireplace: 0,
        pages: 0,
        xmasMusicBox: 0,
        masterMute: false,
        trackName: null,
        trackPlaying: false,
        sharedBy: null,
      },
      gomoku: createInitialGomoku(),
      pictionary: createInitialPictionary(),
      memory: createMemoryGame('villa', '5x6', 'bonus_turn', 1),
      turtleSoup: createInitialTurtleSoup(0, 1),
      mastermind: createInitialMastermind('coop', 'host', save.nickname, 1),
      gardenPlots: save.gardenPlots,
      harvestedBouquets: { ...save.harvestedBouquets },
      bottleLetters: save.bottleLetters,
      fishCaught: { ...save.fishCaught },
      fishRecords: mergeFishRecords(save.fishRecords ?? {}, loadLocalFishDex()),
      wishCards: save.wishCards ?? [],
      christmasGiftClaimedBy: save.unlockedChristmasGift ? [save.nickname] : [],
      xmasTreeMusicPlaying: false,
      treeConfig: sanitizeTreeConfig(save.treeConfig),
      piglet: {
        ...createDefaultPiglet(),
        ...(save.piglet ?? {}),
        floor: 1,
        x: 18.7,
        y: 17.8,
        pose: 'idle',
        followingPlayer: false,
        sniffSpot: null,
      },
      catLastPetAt: 0,
      lastWishAt: 0,
    };
  }

  public async init(): Promise<void> {
    const assets = await loadAllAssets();
    this.loadedAssets = assets;
    this.renderer = new VillaRenderer(assets);
    this.renderer.zoom = this.renderer.clampZoom(
      Math.max(1.85, window.innerWidth / 670),
      window.innerWidth,
      window.innerHeight
    );
    this.renderer.snapCameraTo(this.localPlayer, window.innerWidth, window.innerHeight);
    this.renderer.updateLighting(0, this.localPlayer.floor, this.world.timeOfDay, true);

    this.setupNetwork();
    this.setupCloudSave();
    this.setupFeedbackBox();
    this.setupModalsAndHud();
    this.setupInputListeners();
    this.setupMobileViewportGuard();
    this.handleResize();
    window.addEventListener('resize', () => this.handleResize());

    this.hud.updateTimeBadge(this.world.timeOfDay, this.world.autoTimeOfDay, this.localPlayer.floor);
    this.hud.updateCalendarBadge(isChristmasActive(this.world.christmasMode));
    this.startAutoTimeSyncTimer();

    const initPhase = getChristmasFestivalPhase(this.world.christmasMode);
    this.pushSystemChat(
      initPhase === 'eve'
        ? '🍎 平安夜快乐！1F 圣诞树已开启「挂秘密心愿卡」，餐桌与庭院篝火限时供应平安夜红苹果与肉桂热可可！'
        : initPhase === 'day'
          ? '🎁 圣诞节快乐！快去 1F 圣诞树互拆昨晚心愿卡、领限定驯鹿角发箍与雪花毛衣，或在庭院/3F露台共点仙女棒烟花！'
          : isChristmasActive(this.world.christmasMode)
            ? '🎄 圣诞季快乐！客厅已点亮暖光圣诞树与壁炉圣诞袜，点击左上「📅 日历」可随时切换平安夜/圣诞节双日限定庆典体验！'
            : '欢迎来到 150㎡ 治愈系暖木大别墅！点击左上「📅 日历」可开启圣诞双日庆典体验，搭乘电梯可直达 B1 / 庭院 / 湖畔 / 1F~3F。'
    );

    const urlRoom = new URLSearchParams(window.location.search).get('room');
    if (urlRoom) {
      this.toast(`检测到邀请链接，正在自动配对房间 ${urlRoom}...`);
      this.network.autoPairRoom(urlRoom);
    }

    this.lastTimeMs = performance.now();
    requestAnimationFrame((t) => this.loop(t));
  }

  private setupNetwork(): void {
    this.network = new VillaNetwork({
      onStatusChange: (status) => {
        this.hud?.updateConnection(status, this.localPlayer.floor);
        this.wordSync?.refreshConnectionState();
        this.partyGames?.refreshConnectionState();
      },
      onPeerConnected: (role, isReconnect, silent) => {
        if (!silent) {
          this.pendingSnapshotToast = true;
          this.audio.playCelebration();
        }
        if (!this.hideSeek?.suppressLocalBroadcast()) {
          this.network.send({ type: 'HELLO', player: this.localPlayer }, { reliable: true });
        }
        if (role === 'host') {
          this.network.send({ type: 'WORLD_SNAPSHOT', world: this.world }, { reliable: true });
          this.network.publishHostPresence();
          if (!silent) {
            this.pushSystemChat(
              isReconnect
                ? '🔄 伙伴已无缝重连！已自动下发全量房间快照（小游戏棋盘、日历与餐桌状态已恢复）。'
                : '🟢 伙伴已加入别墅！已自动同步共享便签、日历、画廊画作与小游戏状态。'
            );
          }
        } else if (!silent) {
          this.pushSystemChat(
            isReconnect
              ? '🔄 已自动重连回房主别墅！正在无缝恢复全量房间与小游戏进度...'
              : '🟢 已成功连接到房主的大别墅！正在同步房间状态...'
          );
        }
        // 重连或恢复后自动广播低频快照并拉取 / 补发当前进行中的小游戏状态
        this.network.publishLiteSnapshot(true);
        this.hideSeek?.requestSync();
        this.wordSync?.resyncOnReconnect();
        this.partyGames?.resyncOnReconnect();
        this.miniGames?.refresh();
      },
      onPeerDisconnected: () => {
        this.pendingSnapshotToast = true;
        this.hideSeek?.onPeerDisconnected();
        this.dreamWorld?.handlePeerDisconnected();
        this.wordSync?.refreshConnectionState();
        this.partyGames?.refreshConnectionState();
        if (this.remotePlayer) {
          this.pushSystemChat(`伙伴「${this.remotePlayer.name}」暂时离开了小屋。`);
        }
        this.setFollowingPartner(false);
        this.remotePlayer = null;
        this.remoteTarget = null;
        this.miniGames?.refresh();
      },
      onResyncNeeded: () => {
        this.network.publishLiteSnapshot(true);
        this.hideSeek?.requestSync();
        this.wordSync?.resyncOnReconnect();
        this.partyGames?.resyncOnReconnect();
        const role = this.network.getRole();
        if (role === 'host') {
          this.network.send({ type: 'WORLD_SNAPSHOT', world: this.world }, { reliable: true });
        } else if (role === 'guest') {
          this.network.send({ type: 'REQUEST_SNAPSHOT' }, { reliable: true });
        }
      },
      onLiteSnapshot: (snap) => {
        // 收到对端低频关键状态快照：检测并自动修正卡顿（如捉迷藏阶段不一致 / 心电感应卡在「思考中…」）
        if (snap.hideSeekGameId && this.hideSeek?.isActive()) {
          const localHs = this.hideSeek.getLiteSnapshot();
          if (
            localHs.gameId === snap.hideSeekGameId &&
            (localHs.phase !== snap.hideSeekPhase || (localHs.phase === 'hiding' && localHs.remainMs <= 500))
          ) {
            this.hideSeek.requestSync();
          }
        }
        if (snap.wordSync && this.wordSync?.isActiveMatch()) {
          const localWs = this.wordSync.getSyncSnapshot();
          if (
            localWs &&
            localWs.gameId === snap.wordSync.gameId &&
            (localWs.roundNo !== snap.wordSync.roundNo ||
              localWs.partnerLocked !== snap.wordSync.myLocked ||
              localWs.phase !== snap.wordSync.phase)
          ) {
            this.wordSync.resyncOnReconnect();
          }
        }
        if (snap.activeGame === 'memory' && snap.turn && this.world.memory.phase === 'playing') {
          if (this.world.memory.turnRole !== snap.turn && this.network.getRole() === 'host') {
            this.network.send({ type: 'MEMORY_UPDATE', memory: this.world.memory }, { reliable: true, qos: 1 });
          }
        }
      },
      onAutoReconnectToast: (msg) => this.toast(msg),
      onPacket: (packet) => this.handlePacket(packet),
    });
    this.network.setLiteSnapshotProvider(() => {
      const hs = this.hideSeek?.getLiteSnapshot();
      const ws = this.wordSync?.getSyncSnapshot() ?? null;
      let activeGame: 'none' | 'hideSeek' | 'wordSync' | 'memory' | 'gomoku' | 'pictionary' | 'partyGame' | 'dream' = 'none';
      let turn: string | null = null;
      if (this.dreamWorld?.isActive()) {
        activeGame = 'dream';
      } else if (hs && hs.phase !== 'idle') {
        activeGame = 'hideSeek';
      } else if (ws && ws.phase !== 'lobby' && ws.phase !== 'matched') {
        activeGame = 'wordSync';
      } else if (this.partyGames?.isActiveMatch()) {
        activeGame = 'partyGame';
      } else if (this.world.memory.phase === 'playing') {
        activeGame = 'memory';
        turn = this.world.memory.turnRole;
      } else if (this.world.gomoku.winner === 0 && this.world.gomoku.lastMove >= 0) {
        activeGame = 'gomoku';
        turn = this.world.gomoku.turn === 1 ? 'black' : 'white';
      } else if (this.world.pictionary.phase === 'drawing') {
        activeGame = 'pictionary';
        turn = this.world.pictionary.drawerRole;
      }
      return {
        floor: this.hideSeek?.suppressLocalBroadcast() ? 1 : this.localPlayer.floor,
        activeGame,
        turn,
        hideSeekPhase: hs?.phase ?? 'idle',
        hideSeekGameId: hs?.gameId ?? null,
        hideSeekRemainMs: hs?.remainMs ?? 0,
        hideSeekHidden: hs?.hidden ?? false,
        wordSync: ws,
      };
    });
    this.network.setHostStateProvider(() => ({
      player: this.hideSeek?.suppressLocalBroadcast()
        ? { ...this.localPlayer, floor: 1, x: 7.4, y: 10.6 }
        : this.localPlayer,
      world: this.world,
    }));
  }

  private setupCloudSave(): void {
    this.cloudSave = new VillaCloudSave({
      getLocalSave: () => loadPersistedSave(),
      onCloudSaveRestored: (imported, manual) => {
        this.applyImportedSave(imported, true);
        if (manual) {
          this.toast('☁️ 已从云端暗号存档覆盖恢复全部进度！');
        }
      },
      onStatusChange: (status) => {
        this.hud?.updateCloudStatus(status);
      },
      onToast: (msg) => this.toast(msg),
    });
  }

  private setupFeedbackBox(): void {
    this.feedbackBox = new VillaFeedbackBox({
      onUpdate: () => {
        this.featureModals?.refreshFeedbackWallOnly();
      },
      onToast: (msg) => this.toast(msg),
    });
  }

  private applyImportedSave(imported: ReturnType<typeof loadPersistedSave>, skipCloudUpload = false): void {
    this.localPlayer.name = imported.nickname;
    this.localPlayer.outfit = imported.outfit;
    this.localPlayer.costume = imported.costume;
    this.localPlayer.outfitParts = resolveOutfitParts(imported.costume, imported.outfitParts);
    this.localPlayer.festiveHat = false;
    this.localPlayer.headAccessory = 'none';
    this.localPlayer.scooterLivery = imported.scooterLivery ?? 'cream';
    this.unlockedChristmasGift = Boolean(imported.unlockedChristmasGift);
    this.world.autoTimeOfDay = imported.autoTimeOfDay;
    this.world.timeOfDay = imported.autoTimeOfDay ? getSystemTimeOfDay() : imported.timeOfDay;
    this.world.christmasMode = imported.christmasMode;
    this.world.weather = imported.weather;
    this.world.bedsideLamps = imported.bedsideLamps;
    this.world.notes = imported.notes;
    this.world.calendarEvents = imported.calendarEvents;
    this.world.paintings = imported.paintings;
    this.world.gardenPlots = imported.gardenPlots ?? createDefaultGardenPlots();
    this.world.harvestedBouquets = { ...(imported.harvestedBouquets ?? createDefaultBouquets()) };
    this.world.bottleLetters = imported.bottleLetters ?? [];
    this.world.fishCaught = { ...(imported.fishCaught ?? {}) };
    this.world.fishRecords = { ...(imported.fishRecords ?? {}) };
    this.world.wishCards = imported.wishCards ?? [];
    if (imported.treeConfig) {
      this.world.treeConfig = sanitizeTreeConfig(imported.treeConfig);
    }
    if (imported.piglet) {
      this.world.piglet = {
        ...this.world.piglet,
        ...imported.piglet,
      };
    }
    this.mastermindBestSteps = imported.mastermindBestSteps ?? this.mastermindBestSteps;
    this.turtleSoupSolvedIds = imported.turtleSoupSolvedIds ?? this.turtleSoupSolvedIds;
    this.favoriteBookmarks = imported.favoriteBookmarks ?? this.favoriteBookmarks;
    savePersistedState(imported);
    this.hud?.updateTimeBadge(this.world.timeOfDay, this.world.autoTimeOfDay, this.localPlayer.floor);
    this.hud?.updateCalendarBadge(isChristmasActive(this.world.christmasMode));
    this.featureModals?.refreshIfOpen();
    this.syncPlayerNow();
    this.network.send({ type: 'WORLD_SNAPSHOT', world: this.world });
    if (!skipCloudUpload) {
      this.cloudSave?.scheduleAutoUpload(imported);
    }
  }

  private hasSubstantiveSnapshotDiff(prev: WorldSyncState, next: WorldSyncState): boolean {
    if (
      prev.timeOfDay !== next.timeOfDay ||
      prev.autoTimeOfDay !== next.autoTimeOfDay ||
      prev.weather !== next.weather ||
      prev.christmasMode !== next.christmasMode
    ) {
      return true;
    }
    if (
      prev.notes.length !== next.notes.length ||
      prev.notes[0]?.id !== next.notes[0]?.id ||
      prev.calendarEvents.length !== next.calendarEvents.length ||
      prev.calendarEvents[0]?.id !== next.calendarEvents[0]?.id
    ) {
      return true;
    }
    if (
      prev.tableItems.length !== next.tableItems.length ||
      prev.picnicItems.length !== next.picnicItems.length
    ) {
      return true;
    }
    if (
      prev.memory.phase !== next.memory.phase ||
      prev.memory.round !== next.memory.round ||
      prev.memory.theme !== next.memory.theme
    ) {
      return true;
    }
    if (
      prev.mastermind.mode !== next.mastermind.mode ||
      prev.mastermind.round !== next.mastermind.round ||
      prev.mastermind.phase !== next.mastermind.phase
    ) {
      return true;
    }
    if (
      prev.turtleSoup.puzzleId !== next.turtleSoup.puzzleId ||
      prev.turtleSoup.round !== next.turtleSoup.round ||
      prev.turtleSoup.truthRevealed !== next.turtleSoup.truthRevealed
    ) {
      return true;
    }
    if (
      prev.gomoku.winner !== next.gomoku.winner ||
      prev.gomoku.lastMove !== next.gomoku.lastMove ||
      prev.pictionary.phase !== next.pictionary.phase ||
      prev.pictionary.round !== next.pictionary.round
    ) {
      return true;
    }
    return false;
  }

  private handlePacket(packet: NetPacket): void {
    switch (packet.type) {
      case 'HELLO':
      case 'PLAYER_STATE': {
        if (this.hideSeek?.shouldMaskRemote()) {
          break;
        }
        const incoming: PlayerState = {
          ...packet.player,
          costume: packet.player.costume || 'casual_hoodie',
          outfitParts: resolveOutfitParts(packet.player.costume || 'casual_hoodie', packet.player.outfitParts),
          festiveHat: false,
          headAccessory: 'none',
          inPool: Boolean(packet.player.inPool),
          inBath: Boolean(packet.player.inBath),
          wearingBathrobe: Boolean(packet.player.wearingBathrobe),
          workoutUntil: packet.player.workoutUntil,
          workoutKind: packet.player.workoutKind,
        };
        let floorChanged = false;
        if (!this.remotePlayer) {
          this.remotePlayer = incoming;
          this.remoteTarget = { x: incoming.x, y: incoming.y };
          floorChanged = true;
          if (this.newYearWishes.length > 0) {
            this.network.send({ type: 'NY_WISH_UPDATE', wishes: this.newYearWishes });
          }
        } else {
          floorChanged = this.remotePlayer.floor !== incoming.floor;
          this.remoteTarget = { x: incoming.x, y: incoming.y };
          this.remotePlayer = {
            ...incoming,
            x: floorChanged ? incoming.x : this.remotePlayer.x,
            y: floorChanged ? incoming.y : this.remotePlayer.y,
          };
        }
        this.hud.updateFloor(this.localPlayer.floor, this.network.status);
        this.diningView?.syncTopControls();
        // Only refresh elevator modal when partner actually changes floor (never disrupt open text inputs!)
        if (floorChanged) {
          this.featureModals.refreshElevatorOnly();
        }
        break;
      }
      case 'REQUEST_SNAPSHOT': {
        if (this.network.getRole() === 'host') {
          if (!this.hideSeek?.suppressLocalBroadcast()) {
            this.network.send({ type: 'HELLO', player: this.localPlayer }, { reliable: true });
          }
          this.network.send({ type: 'WORLD_SNAPSHOT', world: this.world }, { reliable: true });
        }
        break;
      }
      case 'WORLD_SNAPSHOT': {
        const prevWorld = this.world;
        const incomingMm = packet.world.mastermind ?? this.world.mastermind;
        let mergedMastermind = incomingMm;
        if (
          incomingMm.mode === 'race' &&
          prevWorld.mastermind.mode === 'race' &&
          incomingMm.round === prevWorld.mastermind.round
        ) {
          const mySlot: 'host' | 'guest' = this.network.getRole() === 'guest' ? 'guest' : 'host';
          const myLocalRace = prevWorld.mastermind.raceProgress?.[mySlot];
          if (myLocalRace) {
            mergedMastermind = {
              ...incomingMm,
              raceProgress: {
                ...(incomingMm.raceProgress ?? {}),
                [mySlot]: myLocalRace,
              },
            };
          }
        }
        this.world = {
          ...packet.world,
          tableItems: (packet.world.tableItems ?? []).map((t) => ({
            ...t,
            bitesLeft: t.bitesLeft ?? 3,
          })),
          picnicItems: (packet.world.picnicItems ?? []).map((t) => ({
            ...t,
            bitesLeft: t.bitesLeft ?? 3,
          })),
          autoTimeOfDay: packet.world.autoTimeOfDay ?? true,
          calendarEvents: packet.world.calendarEvents ?? this.world.calendarEvents,
          christmasMode: packet.world.christmasMode ?? 'auto',
          memory: packet.world.memory ?? this.world.memory,
          turtleSoup: packet.world.turtleSoup ?? this.world.turtleSoup,
          mastermind: mergedMastermind,
          gardenPlots: packet.world.gardenPlots ?? this.world.gardenPlots,
          harvestedBouquets: packet.world.harvestedBouquets ?? this.world.harvestedBouquets,
          bottleLetters: packet.world.bottleLetters ?? this.world.bottleLetters,
          fishCaught: packet.world.fishCaught ?? this.world.fishCaught,
          fishRecords: packet.world.fishRecords ?? this.world.fishRecords,
          wishCards: packet.world.wishCards ?? this.world.wishCards,
          christmasGiftClaimedBy: packet.world.christmasGiftClaimedBy ?? this.world.christmasGiftClaimedBy,
          xmasTreeMusicPlaying: Boolean(packet.world.xmasTreeMusicPlaying),
          treeConfig: sanitizeTreeConfig(packet.world.treeConfig ?? this.world.treeConfig),
          piglet: packet.world.piglet ?? this.world.piglet,
        };
        const substantiveChanged = this.hasSubstantiveSnapshotDiff(prevWorld, this.world);
        this.audio.applyRadioState(this.world.radio);
        this.syncRemoteXmasTreeMusic(Boolean(this.world.xmasTreeMusicPlaying));
        this.persistLocalSave();
        this.hud.updateTimeBadge(this.world.timeOfDay, this.world.autoTimeOfDay, this.localPlayer.floor);
        this.windowView?.syncEnv();
        this.hud.updateCalendarBadge(isChristmasActive(this.world.christmasMode));
        this.miniGames.refresh();
        this.featureModals.refreshIfOpen();
        this.diningView?.syncTopControls();
        const nowMs = Date.now();
        const shouldToast =
          this.pendingSnapshotToast ||
          (substantiveChanged && nowMs - this.lastSnapshotToastAt > 15000);
        this.pendingSnapshotToast = false;
        if (shouldToast) {
          this.lastSnapshotToastAt = nowMs;
          this.toast('✨ 已无缝同步全量房间快照（昼夜、小游戏、日历与餐桌状态已对齐）');
        }
        break;
      }
      case 'CHAT': {
        this.hud.appendChatMessage(packet.message);
        if (this.remotePlayer && !packet.message.system) {
          this.remotePlayer.bubbleText = packet.message.text;
          this.remotePlayer.bubbleUntil = Date.now() + 6500;
        }
        if (!packet.message.system) {
          this.checkPictionaryChatGuess(packet.message.text, packet.message.senderName, false);
        }
        break;
      }
      case 'EMOTE': {
        if (this.remotePlayer) {
          this.remotePlayer.emote = packet.emote;
          this.remotePlayer.emoteUntil = Date.now() + 3600;
        }
        break;
      }
      case 'ENV_UPDATE': {
        this.world.timeOfDay = packet.timeOfDay;
        this.world.weather = packet.weather;
        this.world.autoTimeOfDay = packet.autoTimeOfDay ?? this.world.autoTimeOfDay;
        this.persistLocalSave();
        this.hud.updateTimeBadge(this.world.timeOfDay, this.world.autoTimeOfDay, this.localPlayer.floor);
        this.windowView?.syncEnv();
        this.featureModals.refreshIfOpen();
        break;
      }
      case 'LAMPS_UPDATE': {
        this.world.bedsideLamps = { ...packet.bedsideLamps };
        this.persistLocalSave();
        break;
      }
      case 'TABLE_ITEMS': {
        this.world.tableItems = packet.tableItems.map((t) => ({
          ...t,
          bitesLeft: t.bitesLeft ?? 3,
        }));
        this.diningView?.syncTopControls();
        break;
      }
      case 'PICNIC_ITEMS': {
        this.world.picnicItems = packet.picnicItems.map((t) => ({
          ...t,
          bitesLeft: t.bitesLeft ?? 3,
        }));
        if (this.localPlayer.floor === 'lake') {
          this.renderer.spawnBurst(6.8, 15.9, 'sparkle', 6);
        }
        break;
      }
      case 'BOTTLE_LETTERS_UPDATE': {
        this.world.bottleLetters = packet.bottleLetters;
        this.world.fishCaught = { ...packet.fishCaught };
        if (packet.fishRecords) {
          this.world.fishRecords = { ...packet.fishRecords };
        }
        this.persistLocalSave();
        this.featureModals.refreshIfOpen();
        break;
      }
      case 'FISH_CATCH': {
        if (this.localPlayer.floor === 'lake') {
          this.renderer.spawnBurst(19.6, 11.0, 'sparkle', 10);
          this.renderer.spawnBurst(19.6, 11.0, 'star', 5);
        }
        if (typeof packet.sessionCount === 'number') {
          this.partnerFishingSession = {
            name: packet.byName,
            count: packet.sessionCount,
            maxCm: packet.sessionMaxCm ?? 0,
            lastFishName: packet.catchName,
          };
          this.featureModals.refreshIfOpen();
        }
        const sizeNote = packet.sizeCm ? ` (${packet.sizeCm.toFixed(1)}cm)` : '';
        this.toast(`🎣 ${packet.byName} 在湖畔栈桥钓起了 ${packet.catchIcon} ${packet.catchName}${sizeNote}！`);
        break;
      }
      case 'NOTES_UPDATE': {
        this.world.notes = packet.notes;
        this.persistLocalSave();
        this.featureModals.refreshIfOpen();
        break;
      }
      case 'CALENDAR_UPDATE': {
        this.world.calendarEvents = packet.calendarEvents;
        this.world.christmasMode = packet.christmasMode;
        this.persistLocalSave();
        this.hud.updateCalendarBadge(isChristmasActive(this.world.christmasMode));
        this.featureModals.refreshIfOpen();
        break;
      }
      case 'XMAS_TREE_CHEER': {
        this.audio.playCelebration();
        if (this.localPlayer.floor === 1) {
          this.renderer.spawnBurst(16.8, 7.4, 'star', 10);
          this.renderer.spawnBurst(16.8, 7.4, 'heart', 5);
        }
        this.toast(`🎄 ${packet.byName} 点亮了客厅圣诞树的星光祝福！`);
        break;
      }
      case 'XMAS_MUSIC_UPDATE': {
        this.syncRemoteXmasTreeMusic(packet.playing, packet.byName);
        break;
      }
      case 'TREE_CONFIG_UPDATE': {
        this.world.treeConfig = sanitizeTreeConfig(packet.treeConfig);
        this.persistLocalSave();
        this.featureModals.notifyTreeCollab(packet.byName, packet.editedSlot);
        break;
      }
      case 'PAINTINGS_UPDATE': {
        this.world.paintings = packet.paintings;
        this.persistLocalSave();
        this.featureModals.refreshIfOpen();
        break;
      }
      case 'POLAROID_ADD': {
        const photo = packet.photo;
        if (photo && photo.id && !this.world.polaroids.some((p) => p.id === photo.id)) {
          this.world.polaroids = [photo, ...this.world.polaroids].slice(0, MAX_POLAROID_PHOTOS);
          this.persistLocalSave();
          this.polaroid?.syncAlbumPhotos(this.world.polaroids);
          this.toast(`📷 ${photo.author} 在「${photo.location}」拍了一张新拍立得并贴上了照片墙！`);
        }
        break;
      }
      case 'POLAROID_DELETE': {
        this.world.polaroids = this.world.polaroids.filter((p) => p.id !== packet.photoId);
        this.persistLocalSave();
        this.polaroid?.syncAlbumPhotos(this.world.polaroids);
        break;
      }
      case 'RADIO_UPDATE': {
        this.world.radio = { ...packet.radio };
        this.audio.applyRadioState(this.world.radio);
        this.featureModals.refreshIfOpen();
        break;
      }
      case 'GOMOKU_UPDATE': {
        this.world.gomoku = packet.gomoku;
        this.audio.playPop(500);
        if (packet.gomoku.winner === 1 || packet.gomoku.winner === 2) {
          this.audio.playCelebration();
          this.renderer.spawnBurst(14.1, 13.8, 'confetti', 18);
        }
        this.miniGames.refresh();
        break;
      }
      case 'PICTIONARY_UPDATE': {
        const wasEnd = this.world.pictionary.phase === 'round_end';
        this.world.pictionary = packet.pictionary;
        if (!wasEnd && packet.pictionary.phase === 'round_end' && packet.pictionary.winnerName) {
          this.audio.playCelebration();
          this.renderer.spawnBurst(this.localPlayer.x, this.localPlayer.y, 'confetti', 24);
        }
        this.miniGames.refresh();
        break;
      }
      case 'PICTIONARY_PIXEL': {
        this.world.pictionary.pixels[packet.index] = packet.color;
        this.miniGames.refresh();
        break;
      }
      case 'MEMORY_FLIP': {
        this.miniGames.handleRemoteMemoryFlip(packet.index, packet.seq, packet.round, packet.role);
        break;
      }
      case 'MEMORY_UPDATE': {
        const prevMatched = this.world.memory.lastMatchedAt;
        this.miniGames.handleRemoteMemoryUpdate(packet.memory);
        if (packet.memory.lastMatchedAt > prevMatched) {
          this.audio.playPop(720);
          if (packet.memory.phase === 'finished') {
            this.audio.playCelebration();
            this.renderer.spawnBurst(this.localPlayer.x, this.localPlayer.y, 'confetti', 22);
          }
        }
        break;
      }
      case 'TURTLE_SOUP_UPDATE': {
        const wasRevealed = this.world.turtleSoup.truthRevealed;
        this.world.turtleSoup = packet.turtleSoup;
        if (!wasRevealed && packet.turtleSoup.truthRevealed) {
          this.audio.playCelebration();
          if (!this.turtleSoupSolvedIds.includes(packet.turtleSoup.puzzleId)) {
            this.turtleSoupSolvedIds = [...this.turtleSoupSolvedIds, packet.turtleSoup.puzzleId];
            this.persistLocalSave();
          }
          this.toast('📖 伙伴揭晓了海龟汤完整汤底！');
        } else {
          this.audio.playPop(600);
        }
        this.featureModals.refreshIfOpen();
        break;
      }
      case 'MASTERMIND_UPDATE': {
        const prevMm = this.world.mastermind;
        const incoming = packet.mastermind;
        if (
          incoming.mode === 'race' &&
          prevMm.mode === 'race' &&
          incoming.round === prevMm.round
        ) {
          const mySlot: 'host' | 'guest' = this.network.getRole() === 'guest' ? 'guest' : 'host';
          const partnerSlot: 'host' | 'guest' = mySlot === 'host' ? 'guest' : 'host';
          const myLocal = prevMm.raceProgress?.[mySlot];
          const partnerIncoming = incoming.raceProgress?.[partnerSlot];
          const partnerPrev = prevMm.raceProgress?.[partnerSlot];
          this.world.mastermind = {
            ...incoming,
            raceProgress: {
              ...(incoming.raceProgress ?? {}),
              ...(myLocal ? { [mySlot]: myLocal } : {}),
            },
          };
          if (!partnerPrev?.won && partnerIncoming?.won) {
            this.audio.playCelebration();
            this.toast(`⚡ 伙伴已率先破译四色密码！用时 ${(partnerIncoming.elapsedMs / 1000).toFixed(1)}s（${partnerIncoming.steps} 步）`);
          } else if (!partnerPrev?.finished && partnerIncoming?.finished && !partnerIncoming.won) {
            this.audio.playPop(380);
            this.toast(`😅 伙伴已用完 8 步，竞速对局结算完成！`);
          } else if (
            myLocal?.finished &&
            (partnerIncoming?.steps ?? 0) > (partnerPrev?.steps ?? 0) &&
            this.featureModals.openState
          ) {
            this.audio.playMastermindPegClick(1);
          }
        } else {
          const prevPhase = prevMm.phase;
          this.world.mastermind = incoming;
          if (prevPhase !== 'won' && incoming.phase === 'won') {
            this.audio.playCelebration();
            this.renderer.spawnBurst(this.localPlayer.x, this.localPlayer.y, 'confetti', 20);
            const steps = incoming.guesses.length;
            if (this.mastermindBestSteps === null || steps < this.mastermindBestSteps) {
              this.mastermindBestSteps = steps;
              this.persistLocalSave();
            }
            this.toast(`🔐 密码破译成功！仅用 ${steps} 步破解 2F 书房密码箱！`);
          } else {
            this.audio.playPop(560);
          }
        }
        this.featureModals.refreshIfOpen();
        break;
      }
      case 'PIGLET_UPDATE': {
        const prevFloor = this.world.piglet.floor;
        this.pigTargetPos = { x: packet.piglet.x, y: packet.piglet.y };
        this.world.piglet = {
          ...packet.piglet,
          x: prevFloor !== packet.piglet.floor ? packet.piglet.x : this.world.piglet.x,
          y: prevFloor !== packet.piglet.floor ? packet.piglet.y : this.world.piglet.y,
        };
        if (this.featureModals.openState) {
          this.featureModals.refreshPigletOnly();
        }
        break;
      }
      case 'GARDEN_UPDATE': {
        this.world.gardenPlots = packet.gardenPlots;
        this.world.harvestedBouquets = { ...packet.harvestedBouquets };
        this.persistLocalSave();
        this.featureModals.refreshIfOpen();
        if (this.localPlayer.floor === 'yard') {
          this.renderer.spawnBurst(17.7, 8.1, 'sparkle', 8);
        }
        break;
      }
      case 'CAMPFIRE_ROAST': {
        if (this.localPlayer.floor === 'yard') {
          this.renderer.spawnBurst(7.4, 18.0, 'heart', 6);
          this.renderer.spawnBurst(7.4, 18.0, 'sparkle', 6);
        }
        const label =
          packet.item === 'sweet_potato'
            ? '烤好了一块流蜜炭火烤红薯 🍠'
            : packet.item === 'roasted_marshmallow'
              ? '烤好了一串金黄拉丝棉花糖 🍡'
              : packet.item === 'peace_apple'
                ? '捧起了一颗平安夜红苹果 🍎'
                : packet.item === 'mulled_cocoa'
                  ? '煮好了一杯肉桂棉花糖热可可 🍫'
                  : '正在庭院篝火旁烤火取暖 🔥';
        this.toast(`🔥 ${packet.byName} ${label}`);
        break;
      }
      case 'WISH_CARDS_UPDATE': {
        this.world.wishCards = packet.wishCards;
        this.world.christmasGiftClaimedBy = packet.christmasGiftClaimedBy;
        this.persistLocalSave();
        this.featureModals.refreshIfOpen();
        if (this.localPlayer.floor === 1) {
          this.renderer.spawnBurst(16.8, 7.4, 'star', 8);
        }
        break;
      }
      case 'FIREWORK_BURST': {
        if (packet.style === 'new_year' || packet.style === 'spring_festival') {
          this.audio.playNewYearFirework();
          if (this.localPlayer.floor === packet.floor) {
            this.renderer.spawnFireworkShow(packet.tx, packet.ty);
          }
          this.nyFireworkOverlay?.launchSingle(
            0.32 + Math.random() * 0.36,
            0.24 + Math.random() * 0.14,
            packet.style === 'spring_festival' ? 'spring_festival' : 'new_year'
          );
          this.toast(
            packet.style === 'spring_festival'
              ? tx(
                  `🏮 ${packet.byName} 在${formatFloorCode(packet.floor)}燃放了红金新春像素烟花！`,
                  `🏮 ${packet.byName} menyalakan kembang api Imlek di ${formatFloorCode(packet.floor)}!`
                )
              : tx(
                  `🎆 ${packet.byName} 在${formatFloorCode(packet.floor)}燃放了一发跨年像素烟花！`,
                  `🎆 ${packet.byName} menyalakan kembang api Tahun Baru di ${formatFloorCode(packet.floor)}!`
                )
          );
        } else {
          this.audio.playFireworkBurst();
          if (this.localPlayer.floor === packet.floor) {
            this.renderer.spawnFireworkShow(packet.tx, packet.ty);
          }
          this.toast(`🎇 ${packet.byName} 在${formatFloorCode(packet.floor)}点燃了圣诞仙女棒与小烟花！`);
        }
        break;
      }
      case 'NY_WISH_UPDATE': {
        this.newYearWishes = mergeNewYearWishes(this.newYearWishes, packet.wishes);
        saveNewYearWishes(this.newYearWishes);
        this.nyUi?.refreshIfOpen();
        if (packet.likedByName) {
          this.audio.playPop(760);
          this.toast(
            tx(
              `❤️ ${packet.likedByName} 给新年愿望点了小红心！`,
              `❤️ ${packet.likedByName} menyukai harapan Tahun Baru!`
            )
          );
        } else if (this.localPlayer.floor === 1) {
          this.renderer.spawnBurst(16.4, 13.8, 'star', 6);
        }
        break;
      }
      case 'NY_CHEERS': {
        this.audio.playToastClink();
        const lunar = isLunarFestival(this.getActiveFestival());
        if (this.remotePlayer) {
          this.remotePlayer.bubbleText = lunar
            ? tx('🥂 2027 新春干杯！', '🥂 Bersulang Imlek 2027!', ' / ')
            : tx('🥂 2027 干杯！', '🥂 Bersulang 2027!', ' / ');
          this.remotePlayer.bubbleUntil = Date.now() + 4500;
          this.remotePlayer.emote = 'happy';
          this.remotePlayer.emoteUntil = Date.now() + 3000;
          if (this.localPlayer.floor === this.remotePlayer.floor) {
            this.renderer.spawnBurst(this.remotePlayer.x, this.remotePlayer.y, 'star', 8);
          }
        }
        this.toast(
          lunar
            ? tx(
                `🥂 ${packet.byName} 举杯向你干杯！祝 2027 新春快乐！`,
                `🥂 ${packet.byName} mengajakmu bersulang! Selamat Tahun Baru Imlek!`
              )
            : tx(
                `🥂 ${packet.byName} 举杯向你干杯！祝 2027 元旦快乐！`,
                `🥂 ${packet.byName} mengajakmu bersulang! Selamat Tahun Baru 2027!`
              )
        );
        break;
      }
      case 'NY_ANGPAO': {
        this.audio.playPop(780);
        this.toast(
          tx(
            `🧧 ${packet.byName} 给你发了一个新春像素红包！快拆开看看吧～`,
            `🧧 ${packet.byName} mengirim Angpao piksel untukmu! Ayo buka!`
          )
        );
        this.nyUi?.showIncomingAngpao({
          id: packet.id,
          fromName: packet.byName,
          sentAt: Date.now(),
          reward: packet.reward,
        });
        break;
      }
      case 'NY_ANGPAO_OPENED': {
        this.audio.playPop(840);
        this.toast(
          tx(
            `🧧 ${packet.byName} 拆开了你的红包，获得了「${packet.rewardTitle}」！`,
            `🧧 ${packet.byName} membuka Angpaomu dan mendapat "${packet.rewardTitle}"!`
          )
        );
        break;
      }
      case 'NY_FEAST_TASTE': {
        this.audio.playFestiveCrunch();
        if (this.remotePlayer) {
          this.remotePlayer.bubbleText = packet.bubble;
          this.remotePlayer.bubbleUntil = Date.now() + 4800;
          this.remotePlayer.emote = 'happy';
          this.remotePlayer.emoteUntil = Date.now() + 2800;
        }
        if (this.localPlayer.floor === packet.floor) {
          this.renderer.spawnBurst(packet.tx, packet.ty, packet.steam ? 'star' : 'heart', 6);
        }
        this.toast(
          tx(
            `🍽️ ${packet.byName} 品尝了「${packet.dishName}」！`,
            `🍽️ ${packet.byName} mencicipi "${packet.dishName}"!`
          )
        );
        break;
      }
      case 'CAT_PET': {
        this.world.catLastPetAt = packet.at;
        this.audio.playCatPurr();
        if (this.localPlayer.floor === 1) {
          this.renderer.spawnBurst(19.3, 4.3, 'heart', 7);
        }
        this.toast(
          packet.catLine
            ? `🐱 ${packet.byName} 摸了摸小橘猫：「${packet.catLine}」`
            : `🧡 ${packet.byName} 摸了摸窗边的小橘猫，橘猫开心地打呼噜～`
        );
        break;
      }
      case 'STAR_WISH': {
        this.world.lastWishAt = packet.at;
        this.audio.playCelebration();
        if (this.localPlayer.floor === 3) {
          this.renderer.spawnShootingStar();
          this.renderer.spawnBurst(19.6, 11.6, 'star', 10);
        }
        this.pushSystemChat(`🌠 ${packet.byName} 在三楼观星露台对着流星许愿：「${packet.wishText}」`, true);
        break;
      }
      case 'BILINGUAL_BOOKMARK_SHARE': {
        const bm = getBookmarkById(packet.bookmarkId);
        this.audio.triggerPageRustle(0.32);
        this.toast(`📖 ${packet.byName} 分享了双语书签：${bm.refZh} · ${bm.refId}`);
        this.featureModals.openBilingualBookshelf(bm.id, packet.byName);
        break;
      }
      case 'HIDE_SEEK': {
        this.hideSeek?.handleMessage(packet.msg);
        break;
      }
      case 'WORD_SYNC': {
        this.wordSync?.handleMessage(packet.msg);
        break;
      }
      case 'PARTY_GAME': {
        this.partyGames?.handleMessage(packet.msg);
        break;
      }
      case 'SCOOTER_PROGRESS': {
        this.partyGames?.handleScooterProgress(packet.progress);
        break;
      }
      case 'PILLOW_STATE': {
        this.partyGames?.handlePillowState(packet.state);
        break;
      }
      case 'BADMINTON_STATE': {
        this.partyGames?.handleBadmintonState(packet.state);
        break;
      }
      case 'TONGXIN_STATE': {
        this.partyGames?.handleTongxinState(packet.state);
        break;
      }
      case 'LANTERN_WALK_STATE': {
        this.partyGames?.handleLanternWalkState(packet.state);
        break;
      }
      case 'DREAM_EVENT': {
        this.dreamWorld?.handleNetworkEvent(packet.event);
        break;
      }
      case 'DREAM_STATE': {
        this.dreamWorld?.handleNetworkState(packet.state);
        break;
      }
    }
  }

  private setupModalsAndHud(): void {
    this.hud = new VillaHud(document.getElementById('hud-root')!, {
      onSendChat: (text) => this.sendChat(text),
      onEmote: (emote) => this.triggerEmote(emote),
      onPrimaryAction: () => this.triggerPrimaryAction(),
      onEatHeldItem: () => this.eatHeldItemDirectly(),
      onOpenFloorSwitcher: () => this.featureModals.openElevator(),
      onToggleFollow: () => this.toggleFollowPartner(),
      onEatAtTable: () => {
        this.takeBiteAtTable();
      },
      onClearEmptyPlates: () => this.clearEmptyPlates(),
      onOpenDiningView: () => this.openDiningView(),
      onToggleBlanket: () => this.toggleBlanketCovered(),
      onStopXmasMusic: () => this.setChristmasTreeMusicState(false, true),
      onUnlockXmasMusic: async () => {
        const ok = await this.audio.unlockAndPlayTreeMusic();
        this.hud.updateXmasMusicBanner(Boolean(this.world.xmasTreeMusicPlaying), !ok);
        if (ok) {
          this.toast('🎵 已同步聆听《We Wish You a Merry Christmas》八音盒！');
        }
      },
      onOpenXmasTreeModal: () => this.featureModals.openChristmasTree(),
      onOpenTreeDesigner: () => this.featureModals.openTreeDesigner(),
      onOpenGymMemory: () => this.miniGames.openMemoryWithTheme('gym'),
      onOpenWardrobe: () => this.featureModals.openWardrobe(),
      onOpenEnvControl: () => this.featureModals.openWindowControl(),
      onOpenCalendar: () => this.featureModals.openCalendar(),
      onOpenFeedback: () => this.featureModals.openFeedback(),
      onOpenGamesHub: () => this.partyGames?.openHub(),
      onOpenGameRoom: () => {
        if (this.localPlayer.floor === 'gameroom') {
          this.featureModals.openElevator();
        } else {
          this.startElevatorTravel('gameroom', true);
        }
      },
      onOpenSateGrill: () => this.partyGames?.openGame('sate'),
      onOpenRoadZone: () => {
        if (this.localPlayer.floor === 'road') {
          this.featureModals.openElevator();
        } else {
          this.startElevatorTravel('road', true);
        }
      },
      onOpenScooterRace: () => this.partyGames?.openGame('scooter'),
      onOpenScooterLivery: () => this.featureModals.openScooterLivery(),
      onCapturePhoto: () => {
        this.audio.playCameraShutter();
        const loc = detectPolaroidSceneName(this.localPlayer.floor, null);
        const snapCanvas =
          this.viewMode === '3d' && this.renderer3d?.isActive()
            ? this.renderer3d.captureSnapshotCanvas()
            : this.canvas;
        this.polaroid.captureAndPreview(snapCanvas, loc, this.localPlayer.name);
      },
      onToggleDimensionMode: () => {
        void this.toggleDimensionMode();
      },
      onSelect3DCameraMode: (mode) => {
        this.set3DCameraMode(mode);
      },
      onReset3DCamera: () => {
        if (this.renderer3d?.isActive()) {
          this.audio.playPop(580);
          this.renderer3d.resetCameraView();
          this.toast(tx('🎥 3D 镜头已归位', '🎥 Kamera 3D direset'));
        }
      },
      onLangChange: () => {
        this.hud.updateTimeBadge(this.world.timeOfDay, this.world.autoTimeOfDay, this.localPlayer.floor);
        this.hud.updateCalendarBadge(isChristmasActive(this.world.christmasMode));
        this.featureModals.refreshIfOpen();
        this.miniGames.refresh();
        this.wordSync?.refreshLanguage();
        this.partyGames?.refreshLanguage();
        this.windowView?.syncEnv();
        this.tickNewYearClock();
        this.nyUi?.refreshIfOpen();
        this.toast(tx('🌐 语言已切换', '🌐 Bahasa diperbarui'));
      },
      onChangeNickname: (name) => {
        this.localPlayer.name = name;
        this.persistLocalSave();
        this.syncPlayerNow();
      },
      onSelectCharacter: (character: CharacterId) => {
        this.localPlayer.outfit = character;
        this.persistLocalSave();
        this.syncPlayerNow(true);
        this.toast(character === 'milo' ? '👦 角色形象已切换为 Milo（栗色短发）' : '👧 角色形象已切换为 Lin（黑茶齐肩发）');
      },
      onAutoPairRoom: (custom) => {
        const code = this.network.autoPairRoom(custom);
        this.toast(`🤝 正在自动配对专属小屋 ${code}...`);
      },
      onCreateRoom: (custom) => {
        const code = this.network.createRoom(custom);
        this.toast(`🏠 正在创建房间 ${code}...`);
      },
      onJoinRoom: (code) => {
        this.network.joinRoom(code);
      },
      onRetryRoom: () => {
        this.network.retryLastSession();
        this.toast('🔄 正在切换备用 MQTT 节点重连...');
      },
      onSelectBroker: (index: number) => {
        this.network.switchBroker(index);
      },
      getBrokerIndex: () => this.network.getBrokerIndex(),
      onDisconnectRoom: () => {
        this.network.disconnect();
        this.toast('已回到单人漫游模式');
      },
      onExportSave: () => {
        const json = exportSaveJson(this.buildSaveObject());
        const blob = new Blob([json], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `villa-150-save-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(url);
        this.toast('💾 已导出 JSON 存档！');
      },
      onImportSaveFile: async (file) => {
        try {
          const text = await file.text();
          const imported = importSaveJson(text);
          this.applyImportedSave(imported);
          this.hud.closeRoomModal();
          this.toast('✅ 存档导入成功并已同步到小屋！');
        } catch (err) {
          this.toast(`导入失败：${(err as Error).message}`);
        }
      },
      onCopySaveCode: async () => {
        const code = encodeSaveCode(this.buildSaveObject());
        try {
          await navigator.clipboard.writeText(code);
          this.toast('📋 已复制单行存档码！可粘贴到微信收藏备份');
        } catch {
          this.toast('复制失败，请使用「导出 JSON 存档」');
        }
      },
      onImportSaveCode: (raw) => {
        try {
          const imported = decodeSaveCode(raw);
          this.applyImportedSave(imported);
          this.hud.closeRoomModal();
          this.toast('✨ 存档码恢复成功，已同步全部小屋数据！');
        } catch (err) {
          this.toast(`存档码无效：${(err as Error).message}`);
        }
      },
      onConfigureCloudSave: (enabled, secretKey) => {
        this.cloudSave.configure(enabled, secretKey);
      },
      onForceCloudPush: () => {
        this.cloudSave.forceUploadNow(this.buildSaveObject());
      },
      onForceCloudPull: () => {
        this.cloudSave.forcePullNow();
      },
      getCloudSaveStatus: () => this.cloudSave.getStatus(),
      onJoystickMove: (dx, dy) => {
        this.joyVec.x = dx;
        this.joyVec.y = dy;
      },
      onToast: (msg) => this.toast(msg),
      getPlayerProfile: () => ({
        name: this.localPlayer.name,
        outfit: this.localPlayer.outfit,
        costume:
        this.localPlayer.wearingBathrobe && this.preBathrobeCostume
          ? this.preBathrobeCostume
          : this.localPlayer.costume,
      }),
      getConnectionStatus: () => this.network.status,
      getNetworkDiagnostics: () => this.network.getDiagnostics(),
      onDiagReconnect: () => this.network.reconnectNow(),
      onDiagNextBroker: () => this.network.switchToNextBroker(),
    });

    this.miniGames = new MiniGamesModal({
      getRole: () => this.network.getRole(),
      getLocalName: () => this.localPlayer.name,
      getLocalPlayer: () => this.localPlayer,
      getRemotePlayer: () => (this.hideSeek?.shouldMaskRemote() ? null : this.remotePlayer),
      getWorld: () => this.world,
      getPreviewSpriteCanvas: (character, costume, parts) =>
        this.renderer.getPreviewSpriteCanvas(character, costume, parts),
      isChristmasActive: () => isChristmasActive(this.world.christmasMode),
      getGomoku: () => this.world.gomoku,
      getPictionary: () => this.world.pictionary,
      getMemory: () => this.world.memory,
      onGomokuChange: (next) => {
        this.world.gomoku = next;
        this.network.send({ type: 'GOMOKU_UPDATE', gomoku: next });
        if (next.winner === 1 || next.winner === 2) {
          this.audio.playCelebration();
          this.renderer.spawnBurst(this.localPlayer.x, this.localPlayer.y, 'confetti', 20);
          const blackOwner = next.blackRole === 'host' ? '房主' : '访客';
          const whiteOwner = next.blackRole === 'host' ? '访客' : '房主';
          this.pushSystemChat(
            `🎉 五子棋第 ${next.round} 局结束：${next.winner === 1 ? `黑棋（${blackOwner}）` : `白棋（${whiteOwner}）`} 获胜！`,
            true
          );
        }
        this.miniGames.refresh();
      },
      onPictionaryChange: (next) => {
        this.world.pictionary = next;
        this.network.send({ type: 'PICTIONARY_UPDATE', pictionary: next });
        this.miniGames.refresh();
      },
      onPictionaryPixel: (index, color) => {
        this.world.pictionary.pixels[index] = color;
        this.network.send({ type: 'PICTIONARY_PIXEL', index, color });
        this.miniGames.refresh();
      },
      onMemoryChange: (next) => {
        this.world.memory = next;
        this.network.send({ type: 'MEMORY_UPDATE', memory: next }, { reliable: true, qos: 1 });
        this.network.publishLiteSnapshot();
        if (next.phase === 'finished') {
          this.renderer.spawnBurst(this.localPlayer.x, this.localPlayer.y, 'confetti', 22);
        }
        this.miniGames.refresh();
      },
      onMemoryFlip: (index, seq, round, role) => {
        this.network.send({ type: 'MEMORY_FLIP', index, seq, round, role }, { reliable: true, qos: 1 });
        this.network.publishLiteSnapshot();
      },
      onMemoryLocalSync: (next) => {
        this.world.memory = next;
      },
      onEmote: (emote) => this.triggerEmote(emote),
      onSendChatGuess: (text) => this.sendChat(text),
      onBroadcastSystemHint: (hintText) => this.broadcastSystemNotice(hintText),
      onCollectPainting: (painting) => this.addPaintingToGallery(painting),
      onToast: (msg) => this.toast(msg),
      onPlayPop: (pitch) => this.audio.playPop(pitch),
      onPlayComboChord: (combo) => this.audio.playComboChord(combo),
      onPlayCelebration: () => this.audio.playCelebration(),
      onOpenWordSync: () => this.wordSync?.open(),
      onOpenPartyHub: () => this.partyGames?.openHub(),
      onOpenBombGrid: () => this.partyGames?.openGame('bombgrid'),
      onOpenEnergyClash: () => this.partyGames?.openGame('energyclash'),
      onOpenPillowDuel: () => this.partyGames?.openGame('pillowduel'),
      onOpenBadminton: () => this.partyGames?.openGame('badminton'),
    });

    this.featureModals = new VillaFeatureModals({
      getLocalName: () => this.localPlayer.name,
      getLocalFloor: () => this.localPlayer.floor,
      getPartnerFloorInfo: () =>
        this.hideSeek?.shouldMaskRemote()
          ? { connected: false, floor: this.localPlayer.floor, name: '' }
          : {
              connected: this.network.isConnected(),
              floor: this.network.status.remoteFloor,
              name: this.network.status.remoteName || '伙伴',
            },
      getPlayerAppearance: () => {
        const effCostume =
          this.localPlayer.wearingBathrobe && this.preBathrobeCostume
            ? this.preBathrobeCostume
            : this.localPlayer.costume;
        return {
          character: this.localPlayer.outfit,
          costume: effCostume,
          outfitParts: resolveOutfitParts(effCostume, this.localPlayer.outfitParts),
          festiveHat: false,
          headAccessory: 'none',
          unlockedChristmasGift: false,
        };
      },
      getPreviewSpriteCanvas: (character, costume, parts) =>
        this.renderer.getPreviewSpriteCanvas(character, costume, parts),
      getRadio: () => this.world.radio,
      getNotes: () => this.world.notes,
      getCalendarEvents: () => this.world.calendarEvents,
      getChristmasMode: () => this.world.christmasMode,
      getPaintings: () => this.world.paintings,
      getGardenState: () => ({
        plots: this.world.gardenPlots,
        bouquets: this.world.harvestedBouquets,
      }),
      getLakeState: () => ({
        bottleLetters: this.world.bottleLetters,
        fishCaught: this.world.fishCaught,
        fishRecords: this.world.fishRecords,
        luckBoost: this.lakeLuckBoost,
        localSession: this.localFishingSession,
        partnerSession: this.partnerFishingSession,
      }),
      getEnv: () => ({
        timeOfDay: this.world.timeOfDay,
        weather: this.world.weather,
        autoTimeOfDay: this.world.autoTimeOfDay,
      }),
      onSelectFloor: (floor) =>
        this.startElevatorTravel(
          floor,
          floor === 'gameroom' ||
            floor === 'yard' ||
            floor === 'lake' ||
            floor === 'road' ||
            this.localPlayer.floor === 'gameroom' ||
            this.localPlayer.floor === 'yard' ||
            this.localPlayer.floor === 'lake' ||
            this.localPlayer.floor === 'road'
        ),
      onElevatorClose: () => {
        if (this.elevatorAnim.phase === 'idle') {
          this.elevatorAnim.doorTarget = 0;
        }
      },
      onGardenPlant: (plotIndex, seed) => this.plantGardenSeed(plotIndex, seed),
      onGardenWater: (plotIndex) => this.waterGardenPlot(plotIndex),
      onGardenHarvest: (plotIndex) => this.harvestGardenPlot(plotIndex),
      onCampfireRoast: (kind) => this.handleCampfireAction(kind),
      onOpenSateGrill: () => this.partyGames?.openGame('sate'),
      getScooterLivery: () => this.localPlayer.scooterLivery ?? 'cream',
      onSelectScooterLivery: (livery) => {
        this.localPlayer.scooterLivery = livery;
        this.audio.playPop(720);
        this.renderer.spawnBurst(this.localPlayer.x, this.localPlayer.y, 'sparkle', 8);
        this.persistLocalSave();
        this.syncPlayerNow(true);
        this.toast(tx('🎨 小摩托涂装已更换并同步展示！', '🎨 Warna skuter diperbarui & tersinkron!'));
      },
      onOpenScooterRace: () => this.partyGames?.openGame('scooter'),
      getChristmasCelebrationState: () => ({
        mode: this.world.christmasMode,
        wishCards: this.world.wishCards,
        giftClaimedBy: this.world.christmasGiftClaimedBy,
        unlockedGift: this.unlockedChristmasGift,
      }),
      onHangWishCard: (plainText) => {
        const card: ChristmasWishCard = {
          id: `wish-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          author: this.localPlayer.name,
          sealedText: sealWishText(plainText),
          createdAt: Date.now(),
        };
        this.world.wishCards = [card, ...this.world.wishCards].slice(0, 24);
        this.audio.playCelebration();
        this.renderer.spawnBurst(16.8, 7.4, 'star', 10);
        this.renderer.spawnBurst(16.8, 7.4, 'heart', 5);
        this.persistLocalSave();
        this.network.send({
          type: 'WISH_CARDS_UPDATE',
          wishCards: this.world.wishCards,
          christmasGiftClaimedBy: this.world.christmasGiftClaimedBy,
        });
        this.broadcastSystemNotice(`✉️ ${this.localPlayer.name} 在 1F 圣诞树上挂了一封平安夜秘密心愿卡，等圣诞节一起拆封！`);
        this.toast('🎄 心愿卡已加密封存挂上圣诞树，明天 12/25 圣诞节即可拆封！');
      },
      onOpenWishCard: (cardId) => {
        this.world.wishCards = this.world.wishCards.map((c) =>
          c.id === cardId
            ? { ...c, openedBy: this.localPlayer.name, openedAt: Date.now() }
            : c
        );
        this.audio.playCelebration();
        this.renderer.spawnBurst(16.8, 7.4, 'heart', 9);
        this.renderer.spawnBurst(16.8, 7.4, 'snowflake', 8);
        this.persistLocalSave();
        this.network.send({
          type: 'WISH_CARDS_UPDATE',
          wishCards: this.world.wishCards,
          christmasGiftClaimedBy: this.world.christmasGiftClaimedBy,
        });
        this.toast('💌 已拆开一封平安夜圣诞心愿卡，满满都是温柔祝福！');
      },
      onGenerateChristmasWish: () =>
        generateChristmasWishIdea({
          floor: this.localPlayer.floor,
          timeOfDay: this.world.timeOfDay,
          weather: this.world.weather,
          isChristmas: true,
          playerName: this.localPlayer.name,
          partnerName: this.remotePlayer?.name,
        }),
      onClaimChristmasGift: (equipNow) => {
        this.unlockedChristmasGift = true;
        if (!this.world.christmasGiftClaimedBy.includes(this.localPlayer.name)) {
          this.world.christmasGiftClaimedBy = [...this.world.christmasGiftClaimedBy, this.localPlayer.name];
        }
        if (equipNow) {
          this.localPlayer.costume = 'holiday_coat';
          this.localPlayer.outfitParts = getDefaultPartsForCostume('holiday_coat');
          this.localPlayer.headAccessory = 'none';
          this.localPlayer.festiveHat = false;
        }
        this.audio.playCelebration();
        this.renderer.spawnBurst(this.localPlayer.x, this.localPlayer.y, 'confetti', 20);
        this.renderer.spawnBurst(this.localPlayer.x, this.localPlayer.y, 'snowflake', 8);
        this.persistLocalSave();
        this.network.send({
          type: 'WISH_CARDS_UPDATE',
          wishCards: this.world.wishCards,
          christmasGiftClaimedBy: this.world.christmasGiftClaimedBy,
        });
        this.syncPlayerNow(true);
        this.broadcastSystemNotice(`🎁 ${this.localPlayer.name} 拆开了圣诞树下的礼盒，永久解锁「🦌 驯鹿角发箍」与「🧶 圣诞红雪花毛衣」！`);
        this.toast('🎁 圣诞礼盒已拆开！「🦌 驯鹿角发箍」与「🧶 圣诞红雪花毛衣」已永久存入衣帽间并为你换上！');
      },
      onQuickServeEveTreats: () => {
        const now = Date.now();
        const nextItems = [
          { slotIndex: 0, item: 'mulled_cocoa' as const, bitesLeft: 3, placedBy: this.localPlayer.name, placedAt: now },
          { slotIndex: 1, item: 'peace_apple' as const, bitesLeft: 3, placedBy: this.localPlayer.name, placedAt: now },
          { slotIndex: 2, item: 'mulled_cocoa' as const, bitesLeft: 3, placedBy: this.localPlayer.name, placedAt: now },
        ];
        this.world.tableItems = nextItems;
        this.audio.playCelebration();
        this.renderer.spawnBurst(8.8, 18.8, 'snowflake', 7);
        this.renderer.spawnBurst(8.8, 18.8, 'heart', 6);
        this.network.send({ type: 'TABLE_ITEMS', tableItems: nextItems }, { reliable: true });
        this.diningView?.syncTopControls();
        this.broadcastSystemNotice(`🍎 ${this.localPlayer.name} 在 1F 餐桌摆好了平安夜红苹果与双人肉桂热可可！`);
        this.toast('🍎+🍫 已在 1F 餐桌摆好平安夜红苹果与双人肉桂热可可，快去面对面享用吧！');
      },
      onSelectHeadAccessory: (acc: HeadAccessory) => {
        this.localPlayer.headAccessory = acc;
        this.localPlayer.festiveHat = acc === 'santa_hat';
        this.audio.playPop(acc === 'none' ? 480 : 740);
        this.persistLocalSave();
        this.syncPlayerNow(true);
        this.toast(
          acc === 'reindeer_antlers'
            ? '🦌 已戴上圣诞限定「驯鹿角发箍」（保留原有发型）！'
            : acc === 'santa_hat'
              ? '🎅 已戴上圣诞小红帽（保留原有发型）！'
              : '已取下节日头饰'
        );
      },
      onFishCaught: (catchId, catchName, catchIcon, sizeCm = 0, rarity = 1) => {
        this.world.fishCaught = {
          ...this.world.fishCaught,
          [catchId]: (this.world.fishCaught[catchId] ?? 0) + 1,
        };
        const prevRec = this.world.fishRecords[catchId] ?? { count: 0, maxCm: 0 };
        const isFirstCatch = prevRec.count <= 0 && catchId !== 'bottle';
        const nextMaxCm = Math.max(prevRec.maxCm, Math.round(sizeCm * 10) / 10);
        this.world.fishRecords = {
          ...this.world.fishRecords,
          [catchId]: { count: prevRec.count + 1, maxCm: nextMaxCm },
        };
        saveLocalFishDex(this.world.fishRecords);
        if (catchId !== 'bottle') {
          this.lakeLuckBoost = 0;
          this.localFishingSession = {
            count: this.localFishingSession.count + 1,
            maxCm: Math.max(this.localFishingSession.maxCm, Math.round(sizeCm * 10) / 10),
            lastFishName: catchName,
          };
        }
        this.audio.playCelebration();
        this.renderer.spawnBurst(this.localPlayer.x, this.localPlayer.y, 'sparkle', rarity >= 3 ? 14 : 10);
        if (isFirstCatch || rarity >= 3) {
          this.renderer.spawnBurst(this.localPlayer.x, this.localPlayer.y, 'heart', 8);
          this.renderer.spawnBurst(this.localPlayer.x, this.localPlayer.y, 'star', 8);
        }
        this.localPlayer.bubbleText =
          sizeCm > 0 ? `钓起了 ${catchIcon} ${catchName} (${sizeCm.toFixed(1)}cm)！` : `钓起了 ${catchIcon} ${catchName}！`;
        this.localPlayer.bubbleUntil = Date.now() + 4200;
        this.persistLocalSave();
        this.network.send({
          type: 'FISH_CATCH',
          byName: this.localPlayer.name,
          catchName,
          catchIcon,
          sizeCm,
          rarity,
          sessionCount: this.localFishingSession.count,
          sessionMaxCm: this.localFishingSession.maxCm,
        });
        this.network.send({
          type: 'BOTTLE_LETTERS_UPDATE',
          bottleLetters: this.world.bottleLetters,
          fishCaught: this.world.fishCaught,
          fishRecords: this.world.fishRecords,
        });
        this.syncPlayerNow(true);
      },
      onFeedPetWithFish: (fishName, fishIcon) => {
        const pig = this.world.piglet;
        const nextAffection = Math.min(1000, pig.affection + 20);
        const nextHunger = Math.min(100, pig.hunger + 25);
        this.audio.playCatPurr();
        this.audio.playPigOink(true);
        this.renderer.spawnBurst(this.localPlayer.x, this.localPlayer.y, 'heart', 8);
        this.localPlayer.bubbleText = `把 ${fishIcon} ${fishName} 投喂给橘猫和小猪啦 (+20 亲密度) 💕`;
        this.localPlayer.bubbleUntil = Date.now() + 4200;
        this.updatePigletState(
          {
            affection: nextAffection,
            hunger: nextHunger,
            pose: 'roll',
            poseUntil: Date.now() + 2600,
            bubbleText: `吃到了鲜美 ${fishIcon} ${fishName}，好幸福哼哼～ 💕`,
            bubbleUntil: Date.now() + 3800,
          },
          true
        );
        this.syncPlayerNow(true);
        this.toast(`🐾 已把 ${fishIcon} ${fishName} 投喂给橘猫与「${pig.name}」，亲密度 +20！`);
      },
      onReleaseFishForLuck: () => {
        this.lakeLuckBoost = Math.min(2, this.lakeLuckBoost + 1);
        this.audio.playPop(780);
        this.renderer.spawnBurst(this.localPlayer.x, this.localPlayer.y, 'sparkle', 8);
        this.localPlayer.bubbleText = '放生鱼儿积攒了湖畔好运，下一竿更容易遇见稀客 ✨';
        this.localPlayer.bubbleUntil = Date.now() + 3800;
        this.syncPlayerNow(true);
        this.toast(`🌊 已放生小鱼！湖畔好运提升（当前加成 +${this.lakeLuckBoost} 档）`);
      },
      onFishingSplash: (entering) => this.audio.playWaterSplash(entering ?? false),
      onGenerateBottleLetter: () =>
        generateDriftBottleLetter({
          floor: this.localPlayer.floor,
          timeOfDay: this.world.timeOfDay,
          weather: this.world.weather,
          isChristmas: isChristmasActive(this.world.christmasMode),
          playerName: this.localPlayer.name,
        }),
      onSaveBottleLetter: (text, fromAi) => {
        const entry: BottleLetter = {
          id: `bottle-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          text,
          foundBy: this.localPlayer.name,
          fromAi,
          createdAt: Date.now(),
        };
        this.world.bottleLetters = [entry, ...this.world.bottleLetters].slice(0, 40);
        this.audio.playPop(740);
        this.persistLocalSave();
        this.network.send({
          type: 'BOTTLE_LETTERS_UPDATE',
          bottleLetters: this.world.bottleLetters,
          fishCaught: this.world.fishCaught,
        });
        this.broadcastSystemNotice(`🍾 ${this.localPlayer.name} 将一封湖畔漂流瓶来信收藏进了小屋纪念册！`);
        this.toast('📖 已收藏进小屋漂流瓶纪念册（已同步给伙伴与云存档）！');
      },
      onDeleteBottleLetter: (id) => {
        this.world.bottleLetters = this.world.bottleLetters.filter((b) => b.id !== id);
        this.persistLocalSave();
        this.network.send({
          type: 'BOTTLE_LETTERS_UPDATE',
          bottleLetters: this.world.bottleLetters,
          fishCaught: this.world.fishCaught,
        });
      },
      getFeedbackState: () => this.feedbackBox.getSnapshot(),
      onOpenFeedbackChannel: () => this.feedbackBox.ensureConnected(),
      onSubmitFeedback: (tag, content, author, contact) =>
        this.feedbackBox.submit(tag, content, author, contact, formatFloorCode(this.localPlayer.floor)),
      onExportFeedbackJson: () => this.feedbackBox.exportJson(),
      onCopyAllFeedback: () => {
        void this.feedbackBox.copyAllAsText();
      },
      buildFeedbackIssueUrl: (tag, content, author, contact) =>
        buildGitHubIssueUrl(tag, content, author, contact, formatFloorCode(this.localPlayer.floor)),
      getTurtleSoupState: () => ({
        state: this.world.turtleSoup,
        solvedIds: this.turtleSoupSolvedIds,
        aiEnabled: isAiEnabled(),
      }),
      onTurtleSoupAsk: async (question: string) => {
        const puzzle = getTurtleSoupPuzzle(this.world.turtleSoup.puzzleIdx);
        const res = await judgeTurtleSoupWithAi(puzzle, question, this.world.turtleSoup.qaList);
        const entry = {
          id: `qa-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          asker: this.localPlayer.name,
          question,
          verdict: res.verdict,
          reply: res.reply,
          fromAi: res.fromAi,
          createdAt: Date.now(),
        };
        this.world.turtleSoup = {
          ...this.world.turtleSoup,
          qaList: [entry, ...this.world.turtleSoup.qaList].slice(0, 40),
        };
        if (res.verdict === 'close') {
          this.audio.playCelebration();
          this.renderer.spawnBurst(10.3, 9.1, 'star', 10);
        } else {
          this.audio.playPop(res.verdict === 'yes' ? 700 : 480);
        }
        this.network.send({ type: 'TURTLE_SOUP_UPDATE', turtleSoup: this.world.turtleSoup }, { reliable: true });
      },
      onTurtleSoupHint: () => {
        if (this.world.turtleSoup.hintsRevealed >= 3) return;
        this.world.turtleSoup = {
          ...this.world.turtleSoup,
          hintsRevealed: Math.min(3, this.world.turtleSoup.hintsRevealed + 1),
        };
        this.audio.playPop(640);
        this.network.send({ type: 'TURTLE_SOUP_UPDATE', turtleSoup: this.world.turtleSoup }, { reliable: true });
      },
      onTurtleSoupReveal: () => {
        if (this.world.turtleSoup.truthRevealed) return;
        this.world.turtleSoup = {
          ...this.world.turtleSoup,
          truthRevealed: true,
          revealedBy: this.localPlayer.name,
        };
        if (!this.turtleSoupSolvedIds.includes(this.world.turtleSoup.puzzleId)) {
          this.turtleSoupSolvedIds = [...this.turtleSoupSolvedIds, this.world.turtleSoup.puzzleId];
          this.persistLocalSave();
        }
        this.audio.playCelebration();
        this.renderer.spawnBurst(10.3, 9.1, 'confetti', 16);
        this.network.send({ type: 'TURTLE_SOUP_UPDATE', turtleSoup: this.world.turtleSoup }, { reliable: true });
        this.broadcastSystemNotice(`🐢 ${this.localPlayer.name} 揭晓了海龟汤《${getTurtleSoupPuzzle(this.world.turtleSoup.puzzleIdx).title}》的完整汤底！`);
      },
      onTurtleSoupSelectPuzzle: (puzzleIdx: number) => {
        this.world.turtleSoup = createInitialTurtleSoup(puzzleIdx, this.world.turtleSoup.round + 1);
        this.audio.playPop(580);
        this.network.send({ type: 'TURTLE_SOUP_UPDATE', turtleSoup: this.world.turtleSoup }, { reliable: true });
      },
      getMastermindState: () => ({
        state: this.world.mastermind,
        bestSteps: this.mastermindBestSteps,
        localRole: this.network.getRole(),
        connected: this.network.isConnected(),
        localName: this.localPlayer.name,
        partnerName: this.remotePlayer?.name || '伙伴',
      }),
      onMastermindStartMode: (mode: 'coop' | 'versus' | 'race') => {
        const setterRole: 'host' | 'guest' = this.network.getRole() === 'guest' ? 'guest' : 'host';
        this.world.mastermind = createInitialMastermind(
          mode,
          setterRole,
          this.localPlayer.name,
          this.world.mastermind.round + 1
        );
        this.audio.playPop(600);
        this.network.send({ type: 'MASTERMIND_UPDATE', mastermind: this.world.mastermind }, { reliable: true });
      },
      onMastermindSetSecret: (secret: number[]) => {
        this.world.mastermind = {
          ...this.world.mastermind,
          phase: 'playing',
          secret: [...secret],
          guesses: [],
        };
        this.audio.playPop(700);
        this.network.send({ type: 'MASTERMIND_UPDATE', mastermind: this.world.mastermind }, { reliable: true });
        this.toast('🔒 秘密四色密码已锁定，快让伙伴来破译吧！');
      },
      onMastermindSubmitGuess: (guess: number[]) => {
        const mm = this.world.mastermind;
        if (mm.phase !== 'playing') return;
        const { exact, misplaced } = evaluateMastermindGuess(mm.secret, guess);
        const now = Date.now();
        const entry = { guess: [...guess], exact, misplaced, byName: this.localPlayer.name, createdAt: now };

        if (mm.mode === 'race') {
          const mySlot: 'host' | 'guest' = this.network.getRole() === 'guest' ? 'guest' : 'host';
          const curEntry = mm.raceProgress?.[mySlot] ?? {
            finished: false,
            won: false,
            steps: 0,
            elapsedMs: 0,
            guesses: [],
          };
          if (curEntry.finished) return;
          const nextGuesses = [...curEntry.guesses, entry];
          const won = exact === 4;
          const lost = !won && nextGuesses.length >= mm.maxAttempts;
          const elapsedMs = Math.max(100, now - (mm.startedAt ?? now));
          const updatedRace = {
            ...(mm.raceProgress ?? {}),
            [mySlot]: {
              finished: won || lost,
              won,
              steps: nextGuesses.length,
              elapsedMs,
              guesses: nextGuesses,
              finishedAt: won || lost ? now : undefined,
              currentDraft: [null, null, null, null],
            },
          };
          this.world.mastermind = {
            ...mm,
            raceProgress: updatedRace,
            winnerName: won && !mm.winnerName ? this.localPlayer.name : mm.winnerName,
          };
          if (won) {
            this.audio.playCelebration();
            this.renderer.spawnBurst(this.localPlayer.x, this.localPlayer.y, 'confetti', 22);
            const steps = nextGuesses.length;
            if (this.mastermindBestSteps === null || steps < this.mastermindBestSteps) {
              this.mastermindBestSteps = steps;
              this.persistLocalSave();
            }
            const secStr = `${(elapsedMs / 1000).toFixed(1)}s`;
            this.broadcastSystemNotice(`⚡ ${this.localPlayer.name} 在 2F 书房密码竞速中破译成功（用时 ${secStr} · ${steps} 步）！`);
            this.toast(`⚡ 竞速破译成功！用时 ${secStr}（${steps} 步）！`);
          } else if (lost) {
            this.audio.playPop(360);
            this.toast('😅 8 步已用完，本次竞速未能破译～');
          } else {
            this.audio.playPop(560 + exact * 60);
          }
          this.network.send({ type: 'MASTERMIND_UPDATE', mastermind: this.world.mastermind }, { reliable: true });
          return;
        }

        const nextGuesses = [...mm.guesses, entry];
        const won = exact === 4;
        const lost = !won && nextGuesses.length >= mm.maxAttempts;
        this.world.mastermind = {
          ...mm,
          guesses: nextGuesses,
          phase: won ? 'won' : lost ? 'lost' : 'playing',
          winnerName: won ? this.localPlayer.name : undefined,
        };
        if (won) {
          this.audio.playCelebration();
          this.renderer.spawnBurst(this.localPlayer.x, this.localPlayer.y, 'confetti', 22);
          const steps = nextGuesses.length;
          if (this.mastermindBestSteps === null || steps < this.mastermindBestSteps) {
            this.mastermindBestSteps = steps;
            this.persistLocalSave();
            this.toast(`🏆 刷新最佳破译纪录：仅用 ${steps} 步（已同步云存档）！`);
          } else {
            this.toast(`🔐 破译成功！共用了 ${steps} 步破解四色密码！`);
          }
          this.broadcastSystemNotice(`🔐 ${this.localPlayer.name} 在 2F 书房用 ${steps} 步成功破译了四色密码锁！`);
        } else if (lost) {
          this.audio.playPop(360);
          this.toast('😅 8 步已用完，揭晓正确密码，再来一局挑战吧！');
        } else {
          this.audio.playPop(560 + exact * 60);
        }
        this.network.send({ type: 'MASTERMIND_UPDATE', mastermind: this.world.mastermind }, { reliable: true });
      },
      onMastermindNewRound: () => {
        const prev = this.world.mastermind;
        const nextSetter: 'host' | 'guest' = prev.setterRole === 'host' ? 'guest' : 'host';
        const setterName =
          nextSetter === (this.network.getRole() === 'guest' ? 'guest' : 'host')
            ? this.localPlayer.name
            : this.remotePlayer?.name || '伙伴';
        this.world.mastermind = createInitialMastermind(prev.mode, nextSetter, setterName, prev.round + 1);
        this.audio.playPop(600);
        this.network.send({ type: 'MASTERMIND_UPDATE', mastermind: this.world.mastermind }, { reliable: true });
      },
      onMastermindRaceDraftChange: (draft: Array<number | null>) => {
        const mm = this.world.mastermind;
        if (mm.mode !== 'race' || mm.phase !== 'playing' || !this.network.isConnected()) return;
        const mySlot: 'host' | 'guest' = this.network.getRole() === 'guest' ? 'guest' : 'host';
        const curEntry = mm.raceProgress?.[mySlot] ?? {
          finished: false,
          won: false,
          steps: 0,
          elapsedMs: 0,
          guesses: [],
        };
        if (curEntry.finished) return;
        this.world.mastermind = {
          ...mm,
          raceProgress: {
            ...(mm.raceProgress ?? {}),
            [mySlot]: {
              ...curEntry,
              currentDraft: draft.slice(0, 4),
            },
          },
        };
        this.network.send({ type: 'MASTERMIND_UPDATE', mastermind: this.world.mastermind }, { qos: 0 });
      },
      onPlayMastermindPegClick: (pitchShift) => this.audio.playMastermindPegClick(pitchShift),
      getPigletState: () => this.world.piglet,
      onPigletRename: (name) => {
        const clean = name.trim().slice(0, 12);
        if (!clean) return;
        this.updatePigletState({ name: clean }, true);
        this.toast(`🐷 小猪改名为「${clean}」啦！`);
      },
      onPigletFeed: (foodId) => this.feedPiglet(foodId),
      onPigletPet: () => this.petPiglet(),
      onPigletBath: () => this.bathePiglet(),
      onPigletToggleFollow: () => {
        if (this.hideSeek?.isActive()) {
          this.toast('🙈 捉迷藏期间已暂停小猪跟脚功能');
          return;
        }
        const next = !this.world.piglet.followingPlayer;
        this.updatePigletState(
          {
            followingPlayer: next,
            isSleeping: next ? false : this.world.piglet.isSleeping,
            hasBlanket: next ? false : this.world.piglet.hasBlanket,
            pose: next ? 'walk' : 'idle',
            poseUntil: 0,
            bubbleText: next ? '好耶！跟着你去散步啦 🐷✨' : '我自己在屋里溜达一会儿～',
            bubbleUntil: Date.now() + 3600,
          },
          true
        );
        this.audio.playPigOink(next);
        this.toast(next ? `🐷 「${this.world.piglet.name}」开始跟着你散步啦（支持跨楼层/去户外）！` : `🐷 「${this.world.piglet.name}」改为自由活动模式`);
      },
      onPigletToggleSleep: () => this.togglePigletSleep(),
      onPigletToggleBlanket: () => this.togglePigletBlanket(),
      onPigletAccessory: (acc: PigAccessory) => {
        this.updatePigletState({ accessory: acc }, true);
        this.audio.playPop(680);
        this.toast('🎀 已为小猪换上新饰品！');
      },
      onPigletSniffOrDig: () => {
        if (this.world.piglet.sniffSpot?.active) {
          this.digPigletTreasure();
          return;
        }
        const fl = this.world.piglet.floor;
        if (fl !== 'yard' && fl !== 'lake') {
          this.toast('👃 请先点击「带它一起散步」，带小猪出门去「🌿 庭院」或「🌊 湖畔林地」即可嗅探松露宝藏！');
          return;
        }
        this.spawnPigSniffSpot(fl);
      },
      getFavoriteBookmarks: () => this.favoriteBookmarks,
      onToggleFavoriteBookmark: (bookmarkId) => {
        const exists = this.favoriteBookmarks.includes(bookmarkId);
        this.favoriteBookmarks = exists
          ? this.favoriteBookmarks.filter((id) => id !== bookmarkId)
          : [...this.favoriteBookmarks, bookmarkId].slice(0, 40);
        this.audio.playPop(exists ? 480 : 720);
        this.persistLocalSave();
        this.toast(exists ? '已取消收藏该双语书签' : '⭐ 已收藏进中印双语书签收藏夹（已同步云存档）');
      },
      onShareBilingualBookmark: (bookmarkId) => {
        const bm = getBookmarkById(bookmarkId);
        this.audio.playPop(700);
        if (this.network.isConnected()) {
          this.network.send({
            type: 'BILINGUAL_BOOKMARK_SHARE',
            bookmarkId: bm.id,
            byName: this.localPlayer.name,
          });
          this.toast(`💌 已将「${bm.refZh}」分享给联机伙伴一起共读！`);
        } else {
          this.toast('💡 联机模式下点击即可把这张书签推送给伙伴屏幕一起共读哦～');
        }
      },
      getTreeConfig: () => this.world.treeConfig,
      onUpdateTreeConfig: (next, editedSlot) => {
        this.world.treeConfig = sanitizeTreeConfig(next);
        this.audio.playPop(680);
        this.persistLocalSave();
        this.network.send({
          type: 'TREE_CONFIG_UPDATE',
          treeConfig: this.world.treeConfig,
          byName: this.localPlayer.name,
          editedSlot,
        });
      },
      onSelectCharacter: (character: CharacterId) => {
        this.localPlayer.outfit = character;
        this.persistLocalSave();
        this.syncPlayerNow(true);
        this.toast(character === 'milo' ? '👦 已切换为 Milo 形象（保留当前服装）' : '👧 已切换为 Lin 形象（保留当前服装）');
      },
      onSelectCostume: (costume: CostumeId) => {
        this.localPlayer.costume = costume;
        this.localPlayer.outfitParts = getDefaultPartsForCostume(costume);
        this.localPlayer.wearingBathrobe = false;
        this.preBathrobeCostume = null;
        this.audio.playPop(660);
        this.persistLocalSave();
        this.syncPlayerNow(true);
        this.toast(`👗 已换上整套「${getCostumeDef(costume).name}」！`);
      },
      onSelectOutfitPart: (slot, value) => {
        const cur = resolveOutfitParts(this.localPlayer.costume, this.localPlayer.outfitParts);
        const next = resolveOutfitParts(this.localPlayer.costume, { ...cur, [slot]: value });
        this.localPlayer.outfitParts = next;
        this.localPlayer.wearingBathrobe = false;
        this.preBathrobeCostume = null;
        this.audio.playPop(680);
        this.persistLocalSave();
        this.syncPlayerNow(true);
        const label =
          slot === 'hat'
            ? getHatDef(next.hat).name
            : slot === 'top'
              ? getTopDef(next.top).name
              : slot === 'bottom'
                ? getBottomDef(next.bottom).name
                : getShoesDef(next.shoes).name;
        this.toast(`✨ 已换搭「${label}」！`);
      },
      onToggleFestiveHat: (enabled: boolean) => {
        this.localPlayer.festiveHat = enabled;
        this.audio.playPop(enabled ? 740 : 480);
        this.persistLocalSave();
        this.syncPlayerNow(true);
        this.toast(enabled ? '🎅 已戴上圣诞小红帽（保留原有发型）！' : '已取下圣诞小红帽');
      },
      onCraftStepSfx: (kind) => this.audio.playCraftStep(kind),
      onCraftComplete: (item: Exclude<HeldItem, 'none'>) => {
        this.localPlayer.heldItem = item;
        this.audio.playCelebration();
        this.renderer.spawnBurst(this.localPlayer.x, this.localPlayer.y, 'sparkle', 8);
        this.syncPlayerNow(true);
        const def = getFoodDef(item);
        this.toast(`${def.icon} 「${def.name}」已端起！走到 1F 餐桌按 E 即可精致摆盘～`);
      },
      onAddCalendarEvent: (dateKey: string, title: string, tag: CalendarEvent['tag']) => {
        const ev: CalendarEvent = {
          id: `cal-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          dateKey,
          title,
          author: this.localPlayer.name,
          tag,
          createdAt: Date.now(),
        };
        this.world.calendarEvents = [ev, ...this.world.calendarEvents].slice(0, 80);
        this.persistLocalSave();
        this.network.send({
          type: 'CALENDAR_UPDATE',
          calendarEvents: this.world.calendarEvents,
          christmasMode: this.world.christmasMode,
        });
        this.audio.playPop(680);
        this.toast(`📅 已在 ${dateKey} 记下双人约定！`);
      },
      onDeleteCalendarEvent: (id: string) => {
        this.world.calendarEvents = this.world.calendarEvents.filter((e) => e.id !== id);
        this.persistLocalSave();
        this.network.send({
          type: 'CALENDAR_UPDATE',
          calendarEvents: this.world.calendarEvents,
          christmasMode: this.world.christmasMode,
        });
      },
      onSetChristmasMode: (mode: ChristmasMode) => {
        this.world.christmasMode = mode;
        const active = isChristmasActive(mode);
        this.persistLocalSave();
        this.hud.updateCalendarBadge(active);
        this.network.send({
          type: 'CALENDAR_UPDATE',
          calendarEvents: this.world.calendarEvents,
          christmasMode: mode,
        });
        this.audio.playPop(active ? 720 : 480);
        this.toast(
          mode === 'auto'
            ? `✨ 圣诞庆典设为「日期自动」（12/24 平安夜 · 12/25 圣诞节自动触发）`
            : mode === 'eve'
              ? '🍎 已开启「12/24 平安夜体验」！快去 1F 圣诞树挂心愿卡、品尝平安夜红苹果～'
              : mode === 'day'
                ? '🎁 已开启「12/25 圣诞节体验」！快去 1F 圣诞树拆礼盒，或在庭院/3F 露台点燃仙女棒烟花～'
                : active
                  ? '🎄 已开启圣诞氛围！客厅圣诞树与节日彩灯已点亮～'
                  : '🏡 已切回日常暖木风格'
        );
      },
      onActivateSnowyChristmas: () => {
        const nextMode: ChristmasMode = this.world.christmasMode === 'eve' ? 'eve' : 'day';
        this.world.christmasMode = nextMode;
        this.world.weather = 'snow';
        this.persistLocalSave();
        this.hud.updateCalendarBadge(true);
        this.network.send({
          type: 'CALENDAR_UPDATE',
          calendarEvents: this.world.calendarEvents,
          christmasMode: nextMode,
        });
        this.network.send({
          type: 'ENV_UPDATE',
          timeOfDay: this.world.timeOfDay,
          weather: 'snow',
          autoTimeOfDay: this.world.autoTimeOfDay,
        });
        this.audio.playCelebration();
        this.toast('🎄❄️ 已开启圣诞飘雪氛围！客厅圣诞树亮起，二楼/三楼露台正飘落白雪～');
      },
      onStarWish: (wishText, constellationName) => {
        this.world.lastWishAt = Date.now();
        this.audio.playCelebration();
        this.renderer.spawnShootingStar();
        this.renderer.spawnBurst(19.6, 11.6, 'star', 10);
        this.pushSystemChat(`🌠 ${this.localPlayer.name} 观测${constellationName}并许愿：「${wishText}」`, true);
        this.network.send({
          type: 'STAR_WISH',
          byName: this.localPlayer.name,
          wishText: `${constellationName} · ${wishText}`,
          at: this.world.lastWishAt,
        });
        this.toast('🌠 流星已划过三楼星空，心愿已同步给伙伴！');
      },
      onRadioChange: (next) => {
        this.world.radio = next;
        this.audio.applyRadioState(next);
        this.network.send({ type: 'RADIO_UPDATE', radio: next });
      },
      onImportAudioFile: async (file) => {
        try {
          await this.audio.loadLocalAudioFile(file);
          this.world.radio = {
            ...this.world.radio,
            trackName: file.name,
            trackPlaying: true,
            sharedBy: this.localPlayer.name,
            masterMute: false,
          };
          this.audio.applyRadioState(this.world.radio);
          this.network.send({ type: 'RADIO_UPDATE', radio: this.world.radio });
          this.toast(`🎵 正在播放《${file.name}》（白噪音与曲目信息已同步给伙伴）`);
        } catch {
          this.toast('音频解码失败，请确认选择的是有效 MP3 / WAV / OGG 文件');
        }
      },
      onToggleTrackPlay: () => {
        const nextPlaying = !this.world.radio.trackPlaying;
        this.audio.setLocalTrackPlaying(nextPlaying);
        this.world.radio = { ...this.world.radio, trackPlaying: nextPlaying };
        this.network.send({ type: 'RADIO_UPDATE', radio: this.world.radio });
      },
      onRequestRadioFortune: async () => {
        return generateRadioBroadcast({
          floor: this.localPlayer.floor,
          timeOfDay: this.world.timeOfDay,
          weather: this.world.weather,
          isChristmas: isChristmasActive(this.world.christmasMode),
          playerName: this.localPlayer.name,
        });
      },
      onShareRadioFortune: (text) => {
        this.broadcastSystemNotice(`📻 ${this.localPlayer.name} 分享了今日电台治愈签：${text}`);
      },
      onAddNote: (text, color) => {
        const note: StickyNote = {
          id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          text,
          color,
          author: this.localPlayer.name,
          createdAt: Date.now(),
        };
        this.world.notes = [note, ...this.world.notes].slice(0, 40);
        this.persistLocalSave();
        this.network.send({ type: 'NOTES_UPDATE', notes: this.world.notes });
        this.audio.playPop(640);
        this.toast('📌 已贴上冰箱共享便签墙！');
      },
      onDeleteNote: (id) => {
        this.world.notes = this.world.notes.filter((n) => n.id !== id);
        this.persistLocalSave();
        this.network.send({ type: 'NOTES_UPDATE', notes: this.world.notes });
      },
      onSaveStudioPainting: (painting) => this.addPaintingToGallery(painting),
      onDeletePainting: (id) => {
        this.world.paintings = this.world.paintings.filter((p) => p.id !== id);
        this.persistLocalSave();
        this.network.send({ type: 'PAINTINGS_UPDATE', paintings: this.world.paintings });
        this.toast('已从二楼相框墙取下画作');
      },
      onEnvChange: (timeOfDay, weather, autoTimeOfDay) => {
        this.world.timeOfDay = timeOfDay;
        this.world.weather = weather;
        this.world.autoTimeOfDay = autoTimeOfDay;
        this.persistLocalSave();
        this.hud.updateTimeBadge(this.world.timeOfDay, this.world.autoTimeOfDay, this.localPlayer.floor);
        this.windowView?.syncEnv();
        this.network.send({ type: 'ENV_UPDATE', timeOfDay, weather, autoTimeOfDay });
        const todMeta = getTimeOfDayMeta(timeOfDay);
        const wLabel = weather === 'clear' ? '晴朗' : weather === 'rain' ? '细雨' : '轻雪';
        const modeText = autoTimeOfDay ? '自动跟随系统时间' : '手动定格';
        this.toast(`🌤️ ${modeText}：「${todMeta.label} · ${wLabel}」`);
      },
      getNewYearMode: () => this.newYearMode,
      getActiveFestival: () => this.getActiveFestival(),
      isNewYearActive: () => this.isNewYearThemeActive(),
      onSetNewYearMode: (mode) => this.setNewYearMode(mode),
      onStartNewYearSim10s: () => this.startNewYearSim10s(),
      onNewYearCheers: () => this.triggerNewYearCheers(),
      onNewYearAngpao: () => this.sendNewYearAngpao(),
      onPageTurnSfx: () => this.audio.triggerPageRustle(0.32),
      onToast: (msg) => this.toast(msg),
    });

    this.diningView = new DiningFirstPersonView({
      getLocalPlayer: () => this.localPlayer,
      getRemotePlayer: () => (this.hideSeek?.shouldMaskRemote() ? null : this.remotePlayer),
      getWorld: () => this.world,
      getPreviewSpriteCanvas: (character, costume) => this.renderer.getPreviewSpriteCanvas(character, costume),
      getCatSpriteImage: () => this.renderer.getCatSpriteImage(),
      onTakeBite: (preferredSlot) => this.takeBiteAtTable(preferredSlot),
      onClearEmptyPlates: () => this.clearEmptyPlates(),
      onPetCat: () => this.petCatAction(19.3, 4.3),
      onGenerateDiningTopic: async () => {
        const dishes = this.world.tableItems.map((t) => getFoodDef(t.item).name);
        const withPartner = Boolean(
          this.remotePlayer &&
            this.remotePlayer.floor === 1 &&
            (this.remotePlayer.seatId === 'f1_chair_nw' || this.remotePlayer.seatId === 'f1_chair_se')
        );
        const res = await generateDiningTopic({
          floor: this.localPlayer.floor,
          timeOfDay: this.world.timeOfDay,
          weather: this.world.weather,
          isChristmas: isChristmasActive(this.world.christmasMode),
          playerName: this.localPlayer.name,
          dishes,
          withPartner,
        });
        this.audio.playPop(680);
        this.broadcastSystemNotice(`💬 今日餐桌话题：${res.text}`);
        return res;
      },
      onSendChat: (text) => this.sendChat(text),
      onEmote: (emote) => this.triggerEmote(emote),
      onClose: () => {},
    });

    this.windowView = new WindowPanoramaView({
      getEnv: () => ({
        timeOfDay: this.world.timeOfDay,
        weather: this.world.weather,
      }),
      onClose: () => {
        this.audio.playPop(460);
      },
      onCapture: (wvCanvas, scene) => {
        this.audio.playCameraShutter();
        const loc = detectPolaroidSceneName(this.localPlayer.floor, scene);
        this.polaroid.captureAndPreview(wvCanvas, loc, this.localPlayer.name);
      },
    });

    this.polaroid = new PolaroidController({
      onPinPhoto: (photo) => {
        this.world.polaroids = [photo, ...this.world.polaroids].slice(0, MAX_POLAROID_PHOTOS);
        this.persistLocalSave();
        this.network.send({ type: 'POLAROID_ADD', photo }, { reliable: true });
        this.polaroid.syncAlbumPhotos(this.world.polaroids);
        this.audio.playPop(680);
        this.toast(
          this.network.isConnected()
            ? '📌 已贴上照片墙并同步给伙伴！'
            : '📌 已贴上暖木照片墙！'
        );
      },
      onDeletePhoto: (photoId) => {
        this.world.polaroids = this.world.polaroids.filter((p) => p.id !== photoId);
        this.persistLocalSave();
        this.network.send({ type: 'POLAROID_DELETE', photoId }, { reliable: true });
        this.polaroid.syncAlbumPhotos(this.world.polaroids);
        this.toast('已从相册移除该照片');
      },
      onToast: (msg) => this.toast(msg),
    });

    this.wordSync = new WordSyncManager({
      getRole: () => this.network.getRole(),
      isConnected: () => this.network.isConnected() && Boolean(this.remotePlayer),
      isReconnecting: () => this.network.isReconnecting(),
      isSessionLive: () => this.network.isSessionLive(),
      getLocalName: () => this.localPlayer.name,
      getPartnerName: () => this.remotePlayer?.name || this.network.status.remoteName || '伙伴',
      sendPacket: (msg) => {
        this.network.send({ type: 'WORD_SYNC', msg }, { reliable: true, qos: 1 });
        this.network.publishLiteSnapshot();
      },
      onToast: (msg) => this.toast(msg),
      onPlayPop: (pitch) => this.audio.playPop(pitch),
      onPlayCelebration: () => this.audio.playCelebration(),
      onCelebrationBurst: () => {
        this.renderer.spawnBurst(this.localPlayer.x, this.localPlayer.y, 'confetti', 28);
      },
      onSystemChat: (text, celebration) => this.pushSystemChat(text, celebration),
    });

    registerTabletopSpriteProvider({
      getLocalPlayer: () => this.localPlayer,
      getRemotePlayer: () => (this.hideSeek?.shouldMaskRemote() ? null : this.remotePlayer),
      getPreviewSpriteCanvas: (character, costume, parts) =>
        this.renderer.getPreviewSpriteCanvas(character, costume, parts),
    });

    this.partyGames = new PartyGamesHub({
      getRole: () => this.network.getRole(),
      isConnected: () => this.network.isConnected() && Boolean(this.remotePlayer),
      isReconnecting: () => this.network.isReconnecting(),
      isSessionLive: () => this.network.isSessionLive(),
      getLocalName: () => this.localPlayer.name,
      getPartnerName: () => this.remotePlayer?.name || this.network.status.remoteName || '伙伴',
      getLocalPlayer: () => this.localPlayer,
      getRemotePlayer: () => (this.hideSeek?.shouldMaskRemote() ? null : this.remotePlayer),
      getWorld: () => this.world,
      getNetworkDiagnostics: () => this.network.getDiagnostics(),
      getPreviewSpriteCanvas: (character, costume, parts) =>
        this.renderer.getPreviewSpriteCanvas(character, costume, parts),
      onEmote: (emote) => this.triggerEmote(emote),
      sendPacket: (msg) => {
        this.network.send({ type: 'PARTY_GAME', msg }, { reliable: true, qos: 1 });
        this.network.publishLiteSnapshot();
      },
      sendScooterProgress: (progress) => {
        this.network.send({ type: 'SCOOTER_PROGRESS', progress }, { reliable: false, qos: 0 });
      },
      sendPillowState: (state) => {
        this.network.send({ type: 'PILLOW_STATE', state }, { reliable: false, qos: 0 });
      },
      sendBadmintonState: (state) => {
        this.network.send({ type: 'BADMINTON_STATE', state }, { reliable: false, qos: 0 });
      },
      sendTongxinState: (state) => {
        this.network.send({ type: 'TONGXIN_STATE', state }, { reliable: false, qos: 0 });
      },
      sendLanternWalkState: (state) => {
        this.network.send({ type: 'LANTERN_WALK_STATE', state }, { reliable: false, qos: 0 });
      },
      onToast: (msg) => this.toast(msg),
      onPlayPop: (pitch) => this.audio.playPop(pitch),
      onPlayComboChord: (combo) => this.audio.playComboChord(combo),
      onPlayLowThud: () => this.audio.playLowThud(),
      onPlayBombExplosion: () => this.audio.playBombExplosion(),
      onPlayScooterLaneWhoosh: () => this.audio.playScooterLaneWhoosh(),
      onPlaySatePickup: () => this.audio.playSatePickup(),
      onPlayNitroBoost: () => this.audio.playNitroBoost(),
      onPlayScooterCrash: (kind) => this.audio.playScooterCrash(kind),
      onPlayEnergyCharge: () => this.audio.playEnergyCharge(),
      onPlayEnergyPunch: () => this.audio.playEnergyPunch(),
      onPlayEnergyBlock: () => this.audio.playEnergyBlock(),
      onPlayEnergyBreak: () => this.audio.playEnergyBreak(),
      onPlayPillowWhoosh: (heavy) => this.audio.playPillowWhoosh(heavy),
      onPlayPillowHit: (kind) => this.audio.playPillowHit(kind),
      onPlayPillowParry: () => this.audio.playPillowParry(),
      onPlayPillowJump: () => this.audio.playPillowJump(),
      onPlayPillowPickup: () => this.audio.playPillowPickup(),
      onPlayPillowKo: () => this.audio.playPillowKo(),
      onPlayPillowSpecial: () => this.audio.playPillowSpecial(),
      onPlayPillowPerfect: () => this.audio.playPillowPerfect(),
      onPlayBadmintonHit: (kind) => this.audio.playBadmintonHit(kind),
      onPlayBadmintonNetClip: () => this.audio.playBadmintonNetClip(),
      onPlayBadmintonJump: () => this.audio.playBadmintonJump(),
      onPlayBadmintonPoint: (won) => this.audio.playBadmintonPoint(won),
      onPlayCardFlip: () => this.audio.playCardFlip(),
      onPlayCardDeal: () => this.audio.playCardDeal(),
      onPlayCardPlay: (strong) => this.audio.playCardPlay(strong),
      onPlayCardScore: () => this.audio.playCardScore(),
      onPlayCardPass: () => this.audio.playCardPass(),
      onPlayWildColor: () => this.audio.playWildColor(),
      onPlayUnoShout: () => this.audio.playUnoShout(),
      onSetScooterEngine: (active, speedRatio, boosting) =>
        this.audio.setScooterEngineActive(active, speedRatio, boosting),
      onPlayCelebration: () => this.audio.playCelebration(),
      onCelebrationBurst: () => {
        this.renderer.spawnBurst(this.localPlayer.x, this.localPlayer.y, 'confetti', 28);
      },
      onSystemChat: (text, celebration) => this.pushSystemChat(text, celebration),
      onOpenClassicMiniGame: (tab) => this.miniGames.open(tab),
      onOpenHideSeek: () => this.hideSeek?.openEntry(),
      onOpenWordSync: () => this.wordSync?.open(),
      onOpenMastermind: () => this.featureModals.openMastermind(),
      onOpenFishing: () => this.featureModals.openFishing(true),
    });

    this.hideSeek = new HideSeekController({
      isConnected: () => this.network.isSessionLive() && Boolean(this.remotePlayer),
      getRole: () => this.network.getRole(),
      getLocalName: () => this.localPlayer.name,
      getPartnerName: () => this.remotePlayer?.name || this.network.status.remoteName || '伙伴',
      getLocalPlayer: () => this.localPlayer,
      getRemotePlayer: () => this.remotePlayer,
      send: (msg, reliable) => {
        this.network.send({ type: 'HIDE_SEEK', msg }, { reliable: reliable ?? true, qos: 1 });
        if (msg.k === 'start' || msg.k === 'seek_start' || msg.k === 'ready_state' || msg.k === 'end' || msg.k === 'exit') {
          this.network.publishLiteSnapshot();
        }
      },
      toast: (msg) => this.toast(msg),
      pushSystemChat: (text, celebration) => this.pushSystemChat(text, celebration),
      worldToScreen: (x, y, lift = 0) => {
        if (this.viewMode === '3d' && this.renderer3d?.isActive()) {
          const p3 = this.renderer3d.worldToScreen(x, y, 0.8 + lift * 0.02);
          return { x: p3.x, y: p3.y };
        }
        const iso = tileToIso(x, y);
        return {
          x: window.innerWidth * 0.5 + (iso.x - this.renderer.camX) * this.renderer.zoom,
          y: window.innerHeight * 0.5 + (iso.y - lift - this.renderer.camY) * this.renderer.zoom,
        };
      },
      getZoom: () => this.renderer.zoom,
      spawnBurst: (x, y, kind, n) => this.renderer.spawnBurst(x, y, kind, n),
      playMeow: () => this.audio.playMeow(),
      playMusicBox: () => this.audio.playMusicBoxTinkle(),
      playPigOink: () => this.audio.playPigOink(true),
      playSneeze: () => this.audio.playSneeze(),
      playWoodKnock: () => this.audio.playWoodKnock(),
      playDumbbellClink: () => this.audio.playDumbbellClink(),
      playWhistle: () => this.audio.playWhistle(),
      playFeverTick: (urgent) => this.audio.playFeverTick(urgent),
      playRadarPing: (detected) => this.audio.playRadarPing(detected),
      playCelebration: () => this.audio.playCelebration(),
      playPop: (pitch) => this.audio.playPop(pitch),
      playLowThud: () => this.audio.playLowThud(),
      triggerScreenShake: (ms, amp) => this.renderer.triggerScreenShake(ms, amp),
      getPropPreviewDataUrl: (propType) => this.renderer.getPropPreviewDataUrl(propType),
      findNearestRealFurniture: (floor, x, y, radius) => {
        const map = getFloorMap(floor);
        const xmasOn = isChristmasActive(this.world.christmasMode);
        let best: { id: string; label: string; x: number; y: number } | null = null;
        let bestD = radius;
        for (const f of map.furniture) {
          if (f.spriteKey === 'invisible_hotspot') continue;
          if (f.christmasOnly && !xmasOn) continue;
          if (f.newYearOnly && !this.isNewYearThemeActive()) continue;
          if (f.lunarFestivalOnly && !isLunarFestival(this.getActiveFestival())) continue;
          const d = Math.hypot(x - f.x, y - f.y);
          if (d <= bestD) {
            bestD = d;
            best = { id: f.id, label: f.label, x: f.x, y: f.y };
          }
        }
        return best;
      },
      snapLocalToWalkableTileCenter: () => this.snapLocalToWalkableTileCenter(),
      generatePropDecoys: (zones) => this.generatePropDecoys(zones),
      snapCameraToPlayer: () => this.renderer.snapCameraTo(this.localPlayer, window.innerWidth, window.innerHeight),
      onSpectatorFloorChange: (floor) => this.renderer.updateLighting(0.016, floor, this.world.timeOfDay),
      setLocalBubble: (text, ms) => {
        this.localPlayer.bubbleText = text;
        this.localPlayer.bubbleUntil = Date.now() + ms;
      },
      syncPlayerNow: (reliable) => this.syncPlayerNow(reliable),
      teleportLocalNear: (floor, x, y) => this.teleportLocalNearSpot(floor, x, y),
      onGameStart: (localIsHider) => {
        this.standUpIfSeated();
        this.clickTarget = null;
        if (this.windowView?.isOpen) this.windowView.close();
        if (this.diningView?.openState) this.diningView.close();
        if (this.miniGames.openState) this.miniGames.close();
        if (this.featureModals.openState) this.featureModals.close();
        if (this.hud.roomModalOpen) this.hud.closeRoomModal();
        this.hsSavedFollowPartner = this.followingPartner;
        this.hsReturnFloor = this.localPlayer.floor === 'gameroom' ? 'gameroom' : null;
        if (this.followingPartner) {
          this.followingPartner = false;
        }
        this.hsSavedPigFollow = Boolean(this.world.piglet.followingPlayer);
        if (this.world.piglet.followingPlayer) {
          this.world.piglet.followingPlayer = false;
          if (this.network.getRole() !== 'guest') {
            this.network.send({ type: 'PIGLET_UPDATE', piglet: this.world.piglet }, { reliable: true });
          }
        }
        this.hud.setHideSeekMask(!localIsHider, true);
        this.hud.updateFloor(this.localPlayer.floor, this.network.status);
        this.hud.updatePartnerEdgeIndicator({ visible: false });
      },
      onGameEnd: () => {
        this.hud.setHideSeekMask(false, false);
        this.hud.updateFloor(this.localPlayer.floor, this.network.status);
        if (this.hsSavedPigFollow) {
          this.hsSavedPigFollow = false;
          this.world.piglet.followingPlayer = true;
          if (this.network.getRole() !== 'guest') {
            this.network.send({ type: 'PIGLET_UPDATE', piglet: this.world.piglet }, { reliable: true });
          }
        }
        if (this.hsSavedFollowPartner) {
          this.hsSavedFollowPartner = false;
          if (this.network.isConnected() && this.remotePlayer) {
            this.followingPartner = true;
            this.hud.setFollowState(true, true);
          }
        } else {
          this.hud.setFollowState(this.followingPartner, this.network.isConnected() && Boolean(this.remotePlayer));
        }
        if (this.hsReturnFloor === 'gameroom') {
          this.hsReturnFloor = null;
          if (this.localPlayer.floor !== 'gameroom') {
            const grMap = getFloorMap('gameroom');
            this.localPlayer.floor = 'gameroom';
            this.localPlayer.x = grMap.spawnPos.x;
            this.localPlayer.y = grMap.spawnPos.y;
            this.localPlayer.dir = 'NW';
            this.localPlayer.pose = 'idle';
            this.renderer.snapCameraTo(this.localPlayer, window.innerWidth, window.innerHeight);
            this.hud.updateFloor(this.localPlayer.floor, this.network.status);
            this.hud.updateTimeBadge(this.world.timeOfDay, this.world.autoTimeOfDay, this.localPlayer.floor);
            this.syncPlayerNow(true);
            this.toast(tx('🎮 已返回像素游戏室，继续逛下一款小游戏吧！', '🎮 Kembali ke Ruang Game!'));
          }
        }
      },
      isOtherModalOpen: () =>
        this.miniGames.openState ||
        this.featureModals.openState ||
        this.hud.roomModalOpen ||
        Boolean(this.diningView?.openState) ||
        Boolean(this.windowView?.isOpen) ||
        Boolean(this.dreamWorld?.isBusy()),
    });

    this.dreamWorld = new DreamWorldController({
      getLocalProfile: () => ({
        id: this.localPlayer.id,
        name: this.localPlayer.name,
        outfit: this.localPlayer.outfit,
      }),
      getRemoteProfile: () =>
        this.remotePlayer
          ? {
              id: this.remotePlayer.id,
              name: this.remotePlayer.name,
              outfit: this.remotePlayer.outfit,
            }
          : null,
      isOnlineConnected: () => this.network.isConnected(),
      isHostRole: () => this.network.getRole() !== 'guest',
      sendDreamEvent: (event) => {
        this.network.send({ type: 'DREAM_EVENT', event }, { reliable: true, qos: 1 });
      },
      sendDreamState: (state) => {
        this.network.send({ type: 'DREAM_STATE', state }, { qos: 0 });
      },
      onEnterDreamActive: () => {
        this.keys.clear();
        this.joyVec.x = 0;
        this.joyVec.y = 0;
        document.body.classList.add('dream-mode-active');
        this.was3DBeforeDream = this.viewMode === '3d' && Boolean(this.renderer3d?.isActive());
        if (this.was3DBeforeDream) {
          this.renderer3d?.deactivate();
        }
        this.audio.applyRadioState({ ...this.world.radio, masterMute: true });
      },
      onWakeBackToVilla: (wokenByName) => {
        document.body.classList.remove('dream-mode-active');
        this.audio.applyRadioState(this.world.radio);
        // Ensure local player wakes up peacefully on the 2F bedroom double bed
        if (this.localPlayer.floor !== 2 || !this.isPlayerLyingOnBedroomBed(this.localPlayer)) {
          const occupiedByPartner =
            this.remotePlayer && this.remotePlayer.floor === 2 ? this.remotePlayer.seatId : null;
          const slotId = occupiedByPartner === 'f2_bed_left' ? 'f2_bed_right' : 'f2_bed_left';
          const bedPos = slotId === 'f2_bed_left' ? { x: 4.5, y: 11.1 } : { x: 5.2, y: 10.6 };
          this.localPlayer.floor = 2;
          this.localPlayer.seatId = slotId;
          this.localPlayer.x = bedPos.x;
          this.localPlayer.y = bedPos.y;
          this.localPlayer.dir = 'SE';
          this.localPlayer.pose = 'sleep';
          this.localPlayer.blanketCovered = true;
        }
        if (this.was3DBeforeDream && this.viewMode === '3d') {
          this.was3DBeforeDream = false;
          this.renderer3d?.activate(this.build3DFrameState(performance.now() / 1000));
        } else {
          this.was3DBeforeDream = false;
          this.renderer.snapCameraTo(this.localPlayer, window.innerWidth, window.innerHeight);
        }
        this.hud.updateFloor(this.localPlayer.floor, this.network.status);
        this.hud.updateTimeBadge(this.world.timeOfDay, this.world.autoTimeOfDay, this.localPlayer.floor);
        this.syncPlayerNow(true);
        this.toast(
          wokenByName
            ? tx(
                `☀️ ${wokenByName} 轻声唤你从梦境醒来，一起回到了温暖的卧室大床～`,
                `☀️ ${wokenByName} membangunkanmu kembali ke kasur hangat~`
              )
            : tx(
                '☀️ 从云端镜湖梦境醒来，回到了温暖的 150㎡ 别墅床上～',
                '☀️ Terbangun dari mimpi kembali ke kasur hangat~'
              )
        );
      },
      onToast: (msg) => this.toast(msg),
    });

    this.hud.updateConnection(this.network.status, this.localPlayer.floor);

    this.nyFireworkOverlay = new NewYearFireworkOverlay();
    const hudRootEl = document.getElementById('hud-root')!;
    this.nyUi = new VillaNewYearUi(hudRootEl, {
      getMode: () => this.newYearMode,
      getActiveFestival: () => this.getActiveFestival(),
      isActive: () => this.isNewYearThemeActive(),
      getPlayerName: () => this.localPlayer.name,
      getWishes: () => this.newYearWishes,
      onSetMode: (mode) => this.setNewYearMode(mode),
      onStartSim10s: () => this.startNewYearSim10s(),
      onLaunchFirework: () => this.launchNewYearFirework(),
      onReplayMidnightShow: (kind) => {
        this.nyFireworkOverlay.launchMidnightShow(() => this.audio.playNewYearFirework(), kind);
        this.renderer.spawnFireworkShow(this.localPlayer.x, this.localPlayer.y);
      },
      onCheers: () => this.triggerNewYearCheers(),
      onSendAngpao: () => this.sendNewYearAngpao(),
      onOpenAngpao: (angpao) => this.handleOpenAngpao(angpao),
      onQuickServeFeast: () => this.quickServeFestivalFeast(),
      onAddWish: (text) => this.addNewYearWish(text),
      onToggleLikeWish: (wishId) => this.toggleLikeNewYearWish(wishId),
      onFortuneShakeSfx: () => this.audio.playFortuneShake(),
      onShareFortuneBubble: (line) => {
        this.audio.playPop(720);
        this.localPlayer.bubbleText = line;
        this.localPlayer.bubbleUntil = Date.now() + 5500;
        this.localPlayer.emote = 'happy';
        this.localPlayer.emoteUntil = Date.now() + 3000;
        this.syncPlayerNow(true);
      },
    });
    this.tickNewYearClock();
    window.setInterval(() => this.tickNewYearClock(), 250);
  }

  private getActiveFestival(): ActiveFestival {
    const resolved = resolveActiveFestival(this.newYearMode);
    if (this.nySimTargetMs !== null && resolved === 'normal') {
      return this.nySimKind === 'spring_festival' ? 'lunar_eve' : 'new_year';
    }
    return resolved;
  }

  private isNewYearThemeActive(): boolean {
    return this.getActiveFestival() !== 'normal';
  }

  private setNewYearMode(mode: FestivalMode): void {
    this.newYearMode = mode;
    if (mode === 'normal') {
      this.nySimTargetMs = null;
      this.nyUi?.hideCelebrationCard();
    }
    saveNewYearMode(mode);
    this.tickNewYearClock();
    const active = this.getActiveFestival();
    const msg =
      mode === 'auto'
        ? tx(
            '🗓️ 已切换为自动节日模式（UTC+8：元旦 12/31~1/3 · 除夕 2/5 · 春节 2/6~2/20）',
            '🗓️ Mode Festival Otomatis aktif (UTC+8)'
          )
        : active === 'lunar_eve'
          ? tx('🏮 已切换为除夕模式（开启距春节倒计时、年夜饭桌与小猪新春装扮）！', '🏮 Mode Malam Imlek aktif!')
          : active === 'spring_festival'
            ? tx('🧧 已切换为春节模式（红灯笼春联、年夜饭桌与小猪新春装扮）！', '🧧 Mode Imlek aktif!')
            : active === 'new_year'
              ? tx('🎆 已切换为元旦模式（跨年倒计时、元旦餐桌与小猪礼帽围巾）！', '🎆 Mode Tahun Baru aktif!')
              : tx('🏡 已恢复日常模式（保留原有家具、食物与小猪装扮）', '🏡 Kembali ke Mode Harian');
    this.toast(msg);
  }

  private startNewYearSim10s(): void {
    const cur = this.getActiveFestival();
    if (cur === 'lunar_eve' || cur === 'spring_festival') {
      this.nySimKind = 'spring_festival';
      if (this.newYearMode === 'normal') {
        this.newYearMode = 'lunar_eve';
        saveNewYearMode('lunar_eve');
      }
    } else if (cur === 'new_year') {
      this.nySimKind = 'new_year';
    } else {
      this.nySimKind = 'spring_festival';
      this.newYearMode = 'lunar_eve';
      saveNewYearMode('lunar_eve');
    }
    this.nySimTargetMs = Date.now() + 10_000;
    this.nyLastTickSec = null;
    this.nyUi?.hideCelebrationCard();
    this.tickNewYearClock();
    this.toast(
      this.nySimKind === 'spring_festival'
        ? tx(
            '⏱️ 已开启 10 秒除夕跨年倒计时预览（不影响真实系统时间）！',
            '⏱️ Simulasi 10 detik menuju Tahun Baru Imlek dimulai!'
          )
        : tx(
            '⏱️ 已开启 10 秒元旦跨年倒计时预览（不影响真实系统时间）！',
            '⏱️ Simulasi 10 detik menuju Tahun Baru dimulai!'
          )
    );
  }

  private launchNewYearFirework(txPos?: number, tyPos?: number): void {
    const fx = txPos ?? this.localPlayer.x;
    const fy = tyPos ?? this.localPlayer.y;
    const lunar = isLunarFestival(this.getActiveFestival());
    const fwStyle = lunar ? 'spring_festival' : 'new_year';
    this.audio.playNewYearFirework();
    this.renderer.spawnFireworkShow(fx, fy);
    this.nyFireworkOverlay.launchSingle(0.35 + Math.random() * 0.3, 0.24 + Math.random() * 0.14, fwStyle);
    this.localPlayer.bubbleText = lunar
      ? tx('🏮 新春快乐！红金烟花绽放啦！', '🏮 Selamat Imlek! Kembang api!')
      : tx('🎆 新年快乐！跨年烟花绽放啦！', '🎆 Selamat Tahun Baru! Kembang api!');
    this.localPlayer.bubbleUntil = Date.now() + 4200;
    this.localPlayer.emote = 'happy';
    this.localPlayer.emoteUntil = Date.now() + 2800;
    this.network.send({
      type: 'FIREWORK_BURST',
      byName: this.localPlayer.name,
      floor: this.localPlayer.floor,
      tx: fx,
      ty: fy,
      style: fwStyle,
    });
    this.syncPlayerNow(true);
    this.toast(
      lunar
        ? tx('🏮 红金新春像素烟花绽放啦（已同步给联机伙伴）！', '🏮 Kembang api Imlek menyala (tersinkron)!')
        : tx('🎆 像素跨年烟花绽放啦（已同步给联机伙伴）！', '🎆 Kembang api Tahun Baru menyala (tersinkron)!')
    );
  }

  private triggerNewYearCheers(): void {
    const lunar = isLunarFestival(this.getActiveFestival());
    this.audio.playToastClink();
    this.localPlayer.bubbleText = lunar
      ? tx('🥂 2027 新春干杯！', '🥂 Bersulang Imlek 2027!', ' / ')
      : tx('🥂 2027 干杯！', '🥂 Bersulang 2027!', ' / ');
    this.localPlayer.bubbleUntil = Date.now() + 4500;
    this.localPlayer.emote = 'happy';
    this.localPlayer.emoteUntil = Date.now() + 3200;
    this.renderer.spawnBurst(this.localPlayer.x, this.localPlayer.y, 'star', 8);
    this.network.send({
      type: 'NY_CHEERS',
      byName: this.localPlayer.name,
      floor: this.localPlayer.floor,
    });
    this.syncPlayerNow(true);
    this.toast(
      lunar
        ? tx('🥂 干杯！祝 2027 新春快乐！(已同步给队友)', '🥂 Bersulang! Selamat Tahun Baru Imlek!')
        : tx('🥂 干杯！祝 2027 元旦快乐！(已同步给队友)', '🥂 Bersulang! Selamat Tahun Baru 2027!')
    );
  }

  private sendNewYearAngpao(): void {
    const reward = pickRandomAngpaoReward();
    const id = `angpao-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    this.audio.playPop(760);
    this.localPlayer.bubbleText = tx('🧧 发红包啦！恭喜发财！', '🧧 Kirim Angpao! Gong Xi Fa Cai!', ' / ');
    this.localPlayer.bubbleUntil = Date.now() + 4200;
    this.localPlayer.emote = 'happy';
    this.localPlayer.emoteUntil = Date.now() + 2600;
    this.renderer.spawnBurst(this.localPlayer.x, this.localPlayer.y, 'star', 8);
    this.syncPlayerNow(true);

    if (this.network.status.phase === 'connected' && this.remotePlayer) {
      this.network.send({
        type: 'NY_ANGPAO',
        id,
        byName: this.localPlayer.name,
        reward,
      });
      this.toast(
        tx(
          `🧧 已向「${this.remotePlayer.name}」发送一个趣味新春红包（Angpao）！`,
          `🧧 Angpao piksel terkirim ke ${this.remotePlayer.name}!`
        )
      );
    } else {
      this.toast(
        tx(
          '🧧 当前为单人模式，暖木小屋管家回赠了你一个新春幸运红包！',
          '🧧 Mode solo: Pengurus Vila membalasmu dengan Angpao Hoki!'
        )
      );
      this.nyUi?.showIncomingAngpao({
        id,
        fromName: tx('暖木小屋管家', 'Pengurus Vila'),
        sentAt: Date.now(),
        reward,
      });
    }
  }

  private handleOpenAngpao(angpao: PendingAngpao): void {
    this.audio.playAngpaoOpen();
    this.renderer.spawnBurst(this.localPlayer.x, this.localPlayer.y, 'confetti', 16);
    this.renderer.spawnBurst(this.localPlayer.x, this.localPlayer.y, 'star', 8);
    if (angpao.reward.buffKind === 'fishing_luck') {
      this.lakeLuckBoost = Math.min(3, this.lakeLuckBoost + 1);
    }
    this.localPlayer.bubbleText = `${angpao.reward.icon} ${tx(angpao.reward.titleZh, angpao.reward.titleId)}`;
    this.localPlayer.bubbleUntil = Date.now() + 5200;
    this.localPlayer.emote = 'heart';
    this.localPlayer.emoteUntil = Date.now() + 3000;
    this.syncPlayerNow(true);

    if (this.network.status.phase === 'connected' && this.remotePlayer) {
      this.network.send({
        type: 'NY_ANGPAO_OPENED',
        byName: this.localPlayer.name,
        fromName: angpao.fromName,
        rewardTitle: tx(angpao.reward.titleZh, angpao.reward.titleId),
      });
    }
  }

  private quickServeFestivalFeast(): void {
    const active = this.getActiveFestival();
    const lunar = isLunarFestival(active);
    const now = Date.now();
    const nextItems = lunar
      ? [
          { slotIndex: 0, item: 'cny_dumplings' as const, bitesLeft: 3, placedBy: this.localPlayer.name, placedAt: now },
          { slotIndex: 1, item: 'cny_steamed_fish' as const, bitesLeft: 3, placedBy: this.localPlayer.name, placedAt: now },
          { slotIndex: 2, item: 'cny_tangyuan' as const, bitesLeft: 3, placedBy: this.localPlayer.name, placedAt: now },
        ]
      : [
          { slotIndex: 0, item: 'ny_hot_noodles' as const, bitesLeft: 3, placedBy: this.localPlayer.name, placedAt: now },
          { slotIndex: 1, item: 'ny_rice_cake' as const, bitesLeft: 3, placedBy: this.localPlayer.name, placedAt: now },
          { slotIndex: 2, item: 'cake' as const, bitesLeft: 3, placedBy: this.localPlayer.name, placedAt: now },
        ];
    this.world.tableItems = nextItems;
    this.audio.playCelebration();
    if (this.localPlayer.floor === 1) {
      this.renderer.spawnBurst(8.8, 18.8, 'star', 8);
      this.renderer.spawnBurst(8.8, 18.8, 'heart', 6);
    }
    this.network.send({ type: 'TABLE_ITEMS', tableItems: nextItems }, { reliable: true });
    this.diningView?.syncTopControls();
    this.toast(
      lunar
        ? tx('🥟 已在 1F 餐桌摆好热腾腾的年夜饭菜品，快坐下一起品尝吧！', '🥟 Hidangan makan malam Imlek sudah siap di meja 1F!')
        : tx('🍜 已在 1F 餐桌摆好跨年热汤面、小年糕与草莓蛋糕！', '🍜 Menu Tahun Baru sudah siap di meja makan 1F!')
    );
  }

  private tasteFestivalFeastDish(
    dishId: 'ny_hot_noodles' | 'ny_rice_cake' | 'cake' | 'cny_dumplings' | 'cny_steamed_fish' | 'cny_braised_meatballs' | 'cny_tangyuan' | 'cny_tangerines',
    fxX: number,
    fxY: number
  ): void {
    const def = getFoodDef(dishId);
    const bubble = def.eatReactions[0] ?? `${def.icon} ${def.name}`;
    const isSteamy = def.isHot || dishId === 'cny_steamed_fish';
    this.audio.playFestiveCrunch();
    this.localPlayer.bubbleText = bubble;
    this.localPlayer.bubbleUntil = Date.now() + 5000;
    this.localPlayer.emote = 'happy';
    this.localPlayer.emoteUntil = Date.now() + 2800;
    this.renderer.spawnBurst(fxX, fxY, isSteamy ? 'star' : 'heart', 7);
    this.renderer.spawnBurst(this.localPlayer.x, this.localPlayer.y, 'heart', 4);
    this.syncPlayerNow(true);
    this.network.send({
      type: 'NY_FEAST_TASTE',
      byName: this.localPlayer.name,
      floor: this.localPlayer.floor,
      dishName: def.name,
      bubble,
      tx: fxX,
      ty: fxY,
      steam: isSteamy,
    });
    this.toast(`${def.icon} ${bubble}`);
  }

  private addNewYearWish(text: string): void {
    const clean = text.trim().slice(0, 80);
    if (!clean) return;
    const wish: NewYearWish = {
      id: `nyw-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      text: clean,
      author: this.localPlayer.name,
      likedBy: [],
      createdAt: Date.now(),
    };
    this.newYearWishes = [wish, ...this.newYearWishes].slice(0, 30);
    saveNewYearWishes(this.newYearWishes);
    this.audio.playPop(740);
    if (this.localPlayer.floor === 1) {
      this.renderer.spawnBurst(16.4, 13.8, 'star', 8);
    }
    this.network.send({ type: 'NY_WISH_UPDATE', wishes: this.newYearWishes });
    this.toast(tx('🫙 2027 新年愿望已放进许愿瓶并同步给队友！', '🫙 Harapan 2027 tersimpan & disinkronkan!'));
  }

  private toggleLikeNewYearWish(wishId: string): void {
    const me = this.localPlayer.name;
    let likedNow = false;
    let targetText = '';
    this.newYearWishes = this.newYearWishes.map((w) => {
      if (w.id !== wishId) return w;
      targetText = w.text;
      const has = w.likedBy.includes(me);
      likedNow = !has;
      return {
        ...w,
        likedBy: has ? w.likedBy.filter((n) => n !== me) : [...w.likedBy, me],
      };
    });
    saveNewYearWishes(this.newYearWishes);
    this.audio.playPop(likedNow ? 820 : 520);
    this.network.send({
      type: 'NY_WISH_UPDATE',
      wishes: this.newYearWishes,
      likedByName: likedNow ? me : undefined,
      likedWishText: likedNow ? targetText : undefined,
    });
  }

  private tickNewYearClock(): void {
    const activeFestival = this.getActiveFestival();
    const active = activeFestival !== 'normal';
    const nowMs = Date.now();
    const cd = getBeijingCountdown(nowMs, this.nySimTargetMs, activeFestival);
    this.nyUi?.updateCountdown(cd, activeFestival);
    if (!active) {
      this.nyLastTickSec = null;
      return;
    }

    if (cd.isLastTen && this.nyLastTickSec !== cd.totalSec) {
      this.nyLastTickSec = cd.totalSec;
      if (cd.totalSec <= 5) {
        this.audio.playCountdownTick(false);
      }
    }

    if (cd.isZero && (cd.isSimulating || activeFestival === 'new_year' || activeFestival === 'lunar_eve')) {
      const celKind: 'new_year' | 'spring_festival' = cd.isSimulating
        ? this.nySimKind
        : activeFestival === 'lunar_eve'
          ? 'spring_festival'
          : 'new_year';
      const celKey = cd.isSimulating ? `sim-${this.nySimTargetMs}` : `real-${celKind}-${cd.targetYear}`;
      if (this.nyMidnightCelebratedKey !== celKey) {
        this.nyMidnightCelebratedKey = celKey;
        this.nySimTargetMs = null;
        this.nyLastTickSec = null;
        this.audio.playCountdownTick(true);
        this.nyFireworkOverlay?.launchMidnightShow(() => this.audio.playNewYearFirework(), celKind);
        this.renderer.spawnFireworkShow(this.localPlayer.x, this.localPlayer.y);
        this.nyUi?.showCelebrationCard(cd.targetYear, celKind);
        this.pushSystemChat(
          celKind === 'spring_festival'
            ? tx(
                `🏮 ${cd.targetYear} 新春快乐！Selamat Tahun Baru Imlek!`,
                `🏮 Selamat Tahun Baru Imlek! ${cd.targetYear} 新春快乐！`
              )
            : tx(
                `🎆 ${cd.targetYear} 元旦快乐！Selamat Tahun Baru ${cd.targetYear}!`,
                `🎆 Selamat Tahun Baru ${cd.targetYear}! ${cd.targetYear} 元旦快乐！`
              ),
          true
        );
      }
    }
  }

  private setupInputListeners(): void {
    window.addEventListener('keydown', (e) => {
      const target = e.target as HTMLElement | null;
      const inInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');

      if (e.key === 'Escape') {
        if (this.windowView?.isOpen) this.windowView.close();
        else if (this.diningView?.openState) this.diningView.close();
        else if (this.miniGames.openState) this.miniGames.close();
        else if (this.featureModals.openState) this.featureModals.close();
        else if (this.nyUi?.isModalOpen()) this.nyUi.closeModal();
        else if (this.hideSeek?.modalOpen) this.hideSeek.closeModal();
        else if (this.wordSync?.openState) this.wordSync.close();
        else if (this.partyGames?.openState) this.partyGames.closeTopModal();
        else if (this.hud.roomModalOpen) this.hud.closeRoomModal();
        else if (this.hud.isChatFocused()) (document.activeElement as HTMLElement)?.blur();
        return;
      }

      if (e.key === 'Enter' && !inInput && !this.anyModalOpen()) {
        e.preventDefault();
        this.hud.focusChat();
        return;
      }

      if (inInput || this.anyModalOpen()) return;

      const k = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
        e.preventDefault();
        if (this.followingPartner) {
          this.setFollowingPartner(false, 'manual');
        }
        if (this.localPlayer.seatId) {
          this.standUpIfSeated();
          this.audio.playPop(460);
          return;
        }
        this.keys.add(k);
        this.clickTarget = null;
      } else if (k === 'e' || e.key === ' ') {
        e.preventDefault();
        this.triggerPrimaryAction();
      } else if (k >= '1' && k <= '5') {
        this.triggerEmote(EMOTE_KEYS[Number(k) - 1]);
      }
    });

    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.toLowerCase());
    });

    window.addEventListener('blur', () => {
      this.keys.clear();
    });

    this.canvas.addEventListener(
      'wheel',
      (e) => {
        if (this.anyModalOpen()) return;
        e.preventDefault();
        const factor = e.deltaY > 0 ? 0.92 : 1.08;
        this.renderer.zoom = this.renderer.clampZoom(
          this.renderer.zoom * factor,
          window.innerWidth,
          window.innerHeight
        );
        this.renderer.clampCameraToInterior(window.innerWidth, window.innerHeight);
      },
      { passive: false }
    );

    // Single-finger / mouse drag camera pan when Hide & Seek free spectator view is active
    let specDragId: number | null = null;
    let specLastX = 0;
    let specLastY = 0;
    this.canvas.addEventListener('pointerdown', (e) => {
      if (!this.hideSeek?.isSpectating() || this.anyModalOpen()) return;
      specDragId = e.pointerId;
      specLastX = e.clientX;
      specLastY = e.clientY;
    });
    window.addEventListener('pointermove', (e) => {
      if (specDragId !== null && e.pointerId === specDragId) {
        if (!this.hideSeek?.isSpectating()) {
          specDragId = null;
          return;
        }
        const dx = e.clientX - specLastX;
        const dy = e.clientY - specLastY;
        specLastX = e.clientX;
        specLastY = e.clientY;
        this.renderer.panCameraBy(dx, dy, window.innerWidth, window.innerHeight);
        return;
      }

      // Hover highlight for Hypixel-style Game Room NPCs & floating signboards
      if (this.localPlayer.floor === 'gameroom' && !this.anyModalOpen() && !this.isElevatorBusy()) {
        const iso = this.renderer.screenToWorldIso(e.clientX, e.clientY, this.canvas);
        const hitNpc = this.findGameRoomNpcAtIso(iso.x, iso.y);
        const nextId = hitNpc?.id ?? null;
        if (nextId !== this.hoveredGameNpcId) {
          this.hoveredGameNpcId = nextId;
          this.canvas.style.cursor = nextId ? 'pointer' : '';
        }
      } else if (this.hoveredGameNpcId !== null) {
        this.hoveredGameNpcId = null;
        this.canvas.style.cursor = '';
      }
    });
    const endSpecDrag = (e: PointerEvent) => {
      if (e.pointerId === specDragId) specDragId = null;
    };
    window.addEventListener('pointerup', endSpecDrag);
    window.addEventListener('pointercancel', endSpecDrag);

    this.canvas.addEventListener('click', (e) => {
      if (this.anyModalOpen() || this.isElevatorBusy() || this.hideSeek?.isMovementLocked()) return;
      const iso = this.renderer.screenToWorldIso(e.clientX, e.clientY, this.canvas);
      const tile = isoToTile(iso.x, iso.y);
      const map = getFloorMap(this.localPlayer.floor);

      // Game Room Hypixel direct click/tap: clicking any NPC, pedestal, signboard, or [进入] bubble launches immediately!
      if (this.localPlayer.floor === 'gameroom') {
        const hitNpc = this.findGameRoomNpcAtIso(iso.x, iso.y);
        if (hitNpc?.gameNpcId) {
          this.launchGameFromHall(hitNpc.gameNpcId as GameHallLaunchId);
          return;
        }
      }

      // Click directly on online partner sprite on same floor -> toggle Follow Partner!
      if (
        !this.hideSeek?.isActive() &&
        this.remotePlayer &&
        this.network.isConnected() &&
        this.remotePlayer.floor === this.localPlayer.floor &&
        Math.hypot(tile.x - this.remotePlayer.x, tile.y - this.remotePlayer.y) <= 1.25
      ) {
        this.toggleFollowPartner();
        return;
      }

      if (
        this.world.piglet.sniffSpot?.active &&
        this.world.piglet.sniffSpot.floor === this.localPlayer.floor &&
        Math.hypot(tile.x - this.world.piglet.sniffSpot.x, tile.y - this.world.piglet.sniffSpot.y) < 1.8
      ) {
        const dPlayer = Math.hypot(
          this.localPlayer.x - this.world.piglet.sniffSpot.x,
          this.localPlayer.y - this.world.piglet.sniffSpot.y
        );
        if (dPlayer <= 3.0) {
          this.digPigletTreasure();
          return;
        }
      }

      if (
        this.world.piglet.floor === this.localPlayer.floor &&
        Math.hypot(tile.x - this.world.piglet.x, tile.y - this.world.piglet.y) < 1.6
      ) {
        const dPlayer = Math.hypot(
          this.localPlayer.x - this.world.piglet.x,
          this.localPlayer.y - this.world.piglet.y
        );
        if (dPlayer <= 3.1) {
          if (this.world.piglet.pose === 'sleep' || this.world.piglet.isSleeping) {
            this.triggerPigletDreamTap();
          } else {
            this.featureModals.openPiglet();
          }
          return;
        }
      }

      let clickedFurn: FurnitureInstance | null = null;
      let bestDist = 2.1;
      const xmasOn = isChristmasActive(this.world.christmasMode);
      for (const f of map.furniture) {
        if (!f.interaction) continue;
        if (f.christmasOnly && !xmasOn) continue;
        if (f.newYearOnly && !this.isNewYearThemeActive()) continue;
        if (f.lunarFestivalOnly && !isLunarFestival(this.getActiveFestival())) continue;
        const d = Math.hypot(tile.x - f.x, tile.y - f.y);
        if (d < bestDist) {
          bestDist = d;
          clickedFurn = f;
        }
      }

      if (clickedFurn) {
        const playerDist = Math.hypot(this.localPlayer.x - clickedFurn.x, this.localPlayer.y - clickedFurn.y);
        if (playerDist <= (clickedFurn.interactionRadius ?? 2.8) + 1.4) {
          this.interactWith(clickedFurn);
          return;
        }
        this.standUpIfSeated();
        this.clickTarget = { x: clickedFurn.x, y: clickedFurn.y, autoInteractId: clickedFurn.id };
        return;
      }

      if (
        tile.x >= map.bounds.minX &&
        tile.x <= map.bounds.maxX &&
        tile.y >= map.bounds.minY &&
        tile.y <= map.bounds.maxY
      ) {
        if (this.followingPartner) {
          this.setFollowingPartner(false, 'manual');
        }
        this.standUpIfSeated();
        this.clickTarget = { x: tile.x, y: tile.y };
      }
    });
  }

  private anyModalOpen(): boolean {
    return (
      this.miniGames.openState ||
      this.featureModals.openState ||
      this.hud.roomModalOpen ||
      Boolean(this.nyUi?.isModalOpen()) ||
      Boolean(this.diningView?.openState) ||
      Boolean(this.windowView?.isOpen) ||
      Boolean(this.hideSeek?.modalOpen) ||
      Boolean(this.wordSync?.openState) ||
      Boolean(this.partyGames?.openState) ||
      Boolean(this.dreamWorld?.isBusy())
    );
  }

  private isElevatorBusy(): boolean {
    return (
      this.elevatorAnim.phase === 'closing' ||
      this.elevatorAnim.phase === 'fade_out' ||
      this.elevatorAnim.phase === 'travel_hold' ||
      this.elevatorAnim.phase === 'fade_in'
    );
  }

  private isTextInputFocused(): boolean {
    const el = document.activeElement;
    if (!(el instanceof HTMLElement)) return false;
    return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT';
  }

  /**
   * Mobile soft-keyboard visualViewport guard:
   * Updates --vvh height smoothly and keeps the focused input scrolled into view without ever blurring!
   */
  private setupMobileViewportGuard(): void {
    const vv = window.visualViewport;
    const syncViewportHeight = () => {
      const h = vv ? Math.round(vv.height) : window.innerHeight;
      document.documentElement.style.setProperty('--vvh', `${h}px`);
      const active = document.activeElement;
      if (
        active instanceof HTMLElement &&
        (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')
      ) {
        window.setTimeout(() => {
          active.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        }, 60);
      }
    };

    if (vv) {
      vv.addEventListener('resize', syncViewportHeight);
    }
    document.addEventListener('focusout', () => {
      window.setTimeout(() => {
        if (!this.isTextInputFocused() && this.pendingCanvasResize) {
          this.pendingCanvasResize = false;
          this.handleResize();
        }
      }, 150);
    });
  }

  private handleResize(): void {
    // CRITICAL MOBILE FIX: Never reset canvas dimensions while user is typing on soft keyboard!
    if (this.isTextInputFocused()) {
      this.pendingCanvasResize = true;
      return;
    }
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    this.canvas.width = Math.round(window.innerWidth * dpr);
    this.canvas.height = Math.round(window.innerHeight * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (this.renderer) {
      this.renderer.clampCameraToInterior(window.innerWidth, window.innerHeight);
    }
    if (this.renderer3d?.isActive()) {
      this.renderer3d.resize(window.innerWidth, window.innerHeight);
    }
    if (this.dreamWorld?.isActive()) {
      this.dreamWorld.resize(window.innerWidth, window.innerHeight);
    }
  }

  private build3DFrameState(timeSec: number): Villa3DFrameState {
    const viewFloor = this.hideSeek?.getViewFloor() ?? this.localPlayer.floor;
    const remoteProp = this.hideSeek?.getRemotePropState() ?? null;
    const remoteForRender = this.hideSeek?.shouldMaskRemote()
      ? null
      : remoteProp && this.remotePlayer
        ? { ...this.remotePlayer, floor: remoteProp.floor, x: remoteProp.x, y: remoteProp.y }
        : this.remotePlayer;

    return {
      timeSec,
      viewFloor,
      localPlayer: this.localPlayer,
      remotePlayer: remoteForRender,
      world: this.world,
      nearestFurniture:
        this.localPlayer.seatId || this.hideSeek?.isSpectating() ? null : this.nearestFurniture,
      hoveredFurnitureId: this.hoveredGameNpcId,
      clickTarget: this.clickTarget ? { x: this.clickTarget.x, y: this.clickTarget.y } : null,
      isMobileUi: document.body.classList.contains('mobile-mode') || window.innerWidth < 768,
      localPropType: this.hideSeek?.getLocalPropType() ?? null,
      localPropFlip: this.hideSeek?.getLocalPropFlip() ?? false,
      localHideLabel: this.hideSeek?.shouldHideLocalLabel() ?? false,
      remotePropType: remoteProp?.propType ?? null,
      remotePropFlip: Boolean(remoteProp?.propFlip),
      remoteHideLabel: Boolean(remoteProp?.propType),
      newYearActive: this.isNewYearThemeActive(),
      activeFestival: this.getActiveFestival(),
    };
  }

  private async ensure3DRendererLoaded(): Promise<Villa3DRenderer> {
    if (this.renderer3d) return this.renderer3d;
    if (this.loading3dPromise) return this.loading3dPromise;

    this.loading3dPromise = import('./engine/villa3dRenderer').then(({ Villa3DRenderer }) => {
      const inst = new Villa3DRenderer(document.body, this.loadedAssets, {
        onClickGameNpc: (gameId) => {
          if (this.anyModalOpen() || this.isElevatorBusy() || this.hideSeek?.isMovementLocked()) return;
          this.launchGameFromHall(gameId);
        },
        onHoverGameNpc: (fid) => {
          this.hoveredGameNpcId = fid;
        },
        onClickFurniture: (fid) => {
          if (this.anyModalOpen() || this.isElevatorBusy() || this.hideSeek?.isMovementLocked()) return;
          const map = getFloorMap(this.localPlayer.floor);
          const furn = map.furniture.find((f) => f.id === fid);
          if (!furn || !furn.interaction) return;
          if (furn.interaction === 'game_npc' && furn.gameNpcId) {
            this.launchGameFromHall(furn.gameNpcId as GameHallLaunchId);
            return;
          }
          const playerDist = Math.hypot(this.localPlayer.x - furn.x, this.localPlayer.y - furn.y);
          if (playerDist <= (furn.interactionRadius ?? 2.8) + 1.4) {
            this.interactWith(furn);
            return;
          }
          this.standUpIfSeated();
          this.clickTarget = { x: furn.x, y: furn.y, autoInteractId: furn.id };
        },
        onClickPartner: () => {
          if (this.anyModalOpen() || this.hideSeek?.isActive()) return;
          if (this.remotePlayer && this.network.isConnected()) {
            this.toggleFollowPartner();
          }
        },
        onClickPiglet: () => {
          if (this.anyModalOpen() || this.isElevatorBusy()) return;
          const dPlayer = Math.hypot(
            this.localPlayer.x - this.world.piglet.x,
            this.localPlayer.y - this.world.piglet.y
          );
          if (dPlayer <= 3.3) {
            if (this.world.piglet.pose === 'sleep' || this.world.piglet.isSleeping) {
              this.triggerPigletDreamTap();
            } else {
              this.featureModals.openPiglet();
            }
          } else {
            this.standUpIfSeated();
            this.clickTarget = { x: this.world.piglet.x, y: this.world.piglet.y };
          }
        },
        onClickSniffSpot: () => {
          if (this.anyModalOpen() || !this.world.piglet.sniffSpot?.active) return;
          const spot = this.world.piglet.sniffSpot;
          if (Math.hypot(this.localPlayer.x - spot.x, this.localPlayer.y - spot.y) <= 3.2) {
            this.digPigletTreasure();
          } else {
            this.standUpIfSeated();
            this.clickTarget = { x: spot.x, y: spot.y };
          }
        },
        onClickFloor: (txVal, tyVal) => {
          if (this.anyModalOpen() || this.isElevatorBusy() || this.hideSeek?.isMovementLocked()) return;
          const map = getFloorMap(this.localPlayer.floor);
          const cx = Math.max(map.bounds.minX, Math.min(map.bounds.maxX, txVal));
          const cy = Math.max(map.bounds.minY, Math.min(map.bounds.maxY, tyVal));
          if (this.followingPartner) {
            this.setFollowingPartner(false, 'manual');
          }
          this.standUpIfSeated();
          this.clickTarget = { x: cx, y: cy };
        },
        getPropPreviewDataUrl: (propType) => this.renderer.getPropPreviewDataUrl(propType),
      });
      this.renderer3d = inst;
      return inst;
    });

    try {
      return await this.loading3dPromise;
    } finally {
      this.loading3dPromise = null;
    }
  }

  private async toggleDimensionMode(): Promise<void> {
    if (this.viewMode === '3d') {
      this.viewMode = '2d';
      document.body.classList.remove('view-3d-active');
      this.renderer3d?.deactivate();
      this.renderer.snapCameraTo(this.localPlayer, window.innerWidth, window.innerHeight);
      this.hud.setDimensionModeState(false, this.cam3dMode);
      this.audio.playPop(500);
      this.toast(
        tx(
          '🖼️ 已切换回 2D 经典像素视图（房间、双方位置与穿搭已保留）',
          '🖼️ Kembali ke tampilan 2D piksel klasik'
        )
      );
      return;
    }

    try {
      if (!this.renderer3d) {
        this.hud.setDimensionModeState(false, this.cam3dMode, true);
      }
      const r3d = await this.ensure3DRendererLoaded();
      this.viewMode = '3d';
      document.body.classList.add('view-3d-active');
      r3d.setCameraMode(this.cam3dMode);
      r3d.activate(this.build3DFrameState(performance.now() / 1000));
      this.hud.setDimensionModeState(true, this.cam3dMode);
      this.audio.playPop(680);
      this.toast(
        tx(
          '🧊 已开启 HD-2D 微缩立体视角！支持拖拽旋转沙盘或切换「跟随视角」漫游',
          '🧊 Mode ruangan 3D HD-2D aktif! Bisa putar diorama atau pilih mode Ikuti'
        )
      );
    } catch (err) {
      console.error('Failed to initialize 3D view:', err);
      this.hud.setDimensionModeState(false, this.cam3dMode, false);
      this.toast(tx('⚠️ 当前设备暂不支持 WebGL 3D 渲染，已保持 2D 模式', '⚠️ Perangkat tidak mendukung WebGL 3D'));
    }
  }

  private set3DCameraMode(mode: Camera3DMode): void {
    this.cam3dMode = mode;
    this.hud.setDimensionModeState(this.viewMode === '3d', mode);
    if (this.renderer3d?.isActive()) {
      this.renderer3d.setCameraMode(mode);
      this.audio.playPop(mode === 'follow' ? 660 : 580);
      this.toast(
        mode === 'follow'
          ? tx('🚶 已切换「跟随视角」：滑动屏幕可环视房间，漫步打卡更沉浸', '🚶 Mode Kamera Ikuti aktif: geser layar untuk melihat sekitar')
          : tx('🏰 已切换「俯视沙盘」：支持拖拽旋转与滚轮/双指缩放微缩房间', '🏰 Mode Diorama aktif: putar & zoom bebas')
      );
    }
  }

  private standUpIfSeated(): boolean {
    if (!this.localPlayer.seatId) return false;
    if (this.diningView?.openState) {
      this.diningView.close();
    }
    const found = findSeatById(this.localPlayer.seatId);
    if (found) {
      this.localPlayer.x = found.seat.exitPos.x;
      this.localPlayer.y = found.seat.exitPos.y;
    }
    this.localPlayer.seatId = null;
    this.localPlayer.inBath = false;
    this.localPlayer.pose = 'idle';
    this.clickTarget = null;
    this.syncPlayerNow(true);
    return true;
  }

  private isSeatedAtDiningChair(): boolean {
    return (
      this.localPlayer.floor === 1 &&
      (this.localPlayer.seatId === 'f1_chair_nw' || this.localPlayer.seatId === 'f1_chair_se')
    );
  }

  private openDiningView(): void {
    if (!this.isSeatedAtDiningChair()) {
      this.toast('请先坐到 1F 餐厅任意一把木餐椅上，再切换面对面餐桌视角哦～');
      return;
    }
    this.audio.playPop(640);
    this.diningView.open();
  }

  private petCatAction(fxX: number, fxY: number): void {
    const petAt = Date.now();
    if (petAt - this.lastCatPetActionAt < 1200) return;
    this.lastCatPetActionAt = petAt;
    this.world.catLastPetAt = petAt;
    this.audio.playCatPurr();
    this.renderer.spawnBurst(fxX, fxY, 'heart', 8);
    this.localPlayer.bubbleText = '乖橘猫，摸摸头～ 🧡';
    this.localPlayer.bubbleUntil = Date.now() + 3400;
    this.network.send({ type: 'CAT_PET', byName: this.localPlayer.name, at: petAt });
    this.syncPlayerNow();

    // Non-blocking built-in DeepSeek (or contextual local fallback) cozy cat reply!
    void generateCatCozyLine({
      floor: this.localPlayer.floor,
      timeOfDay: this.world.timeOfDay,
      weather: this.world.weather,
      isChristmas: isChristmasActive(this.world.christmasMode),
      playerName: this.localPlayer.name,
    }).then((res) => {
      if (this.world.catLastPetAt !== petAt) return;
      this.localPlayer.bubbleText = `🐱 ${res.text}`;
      this.localPlayer.bubbleUntil = Date.now() + 5200;
      this.network.send({ type: 'CAT_PET', byName: this.localPlayer.name, at: petAt, catLine: res.text });
      this.syncPlayerNow();
    });
  }

  private broadcastSystemNotice(text: string): void {
    this.pushSystemChat(text);
    this.network.send({
      type: 'CHAT',
      message: {
        id: `sys-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        senderId: 'system',
        senderName: '系统',
        text,
        timestamp: Date.now(),
        system: true,
      },
    });
  }

  private takeBiteAtTable(
    preferredSlot?: number
  ): { ate: boolean; reactionText?: string; slotIndex?: number } {
    const items = this.world.tableItems;
    const findEatable = (slot: number) => items.find((t) => t.slotIndex === slot && (t.bitesLeft ?? 3) > 0);

    let target =
      preferredSlot !== undefined ? findEatable(preferredSlot) : undefined;
    if (!target) {
      const order =
        this.localPlayer.seatId === 'f1_chair_nw'
          ? [0, 1, 2]
          : this.localPlayer.seatId === 'f1_chair_se'
            ? [2, 1, 0]
            : [1, 0, 2];
      for (const s of order) {
        const hit = findEatable(s);
        if (hit) {
          target = hit;
          break;
        }
      }
    }

    if (!target) {
      this.toast('餐桌上的美食已经光盘啦，可以点「🧹 收拾空盘」或去厨房端份新的～');
      return { ate: false };
    }

    const def = getFoodDef(target.item);
    const prevBites = target.bitesLeft ?? 3;
    const nextBites = Math.max(0, prevBites - 1);
    const nextItems = items.map((t) =>
      t.slotIndex === target!.slotIndex ? { ...t, bitesLeft: nextBites } : t
    );
    this.world.tableItems = nextItems;

    const reactionIdx = Math.min(def.eatReactions.length - 1, Math.max(0, 3 - prevBites));
    const reactionText = def.eatReactions[reactionIdx] ?? `好美味的${def.name}！`;
    this.localPlayer.bubbleText = reactionText;
    this.localPlayer.bubbleUntil = Date.now() + 4400;
    this.localPlayer.emote = nextBites === 0 ? 'heart' : 'happy';
    this.localPlayer.emoteUntil = Date.now() + 2600;

    this.renderer.spawnBurst(8.8, 18.8, 'heart', nextBites === 0 ? 8 : 4);
    if (target.item === 'peace_apple' || target.item === 'mulled_cocoa') {
      this.renderer.spawnBurst(this.localPlayer.x, this.localPlayer.y, 'snowflake', 7);
      this.renderer.spawnBurst(this.localPlayer.x, this.localPlayer.y, 'heart', 5);
    }
    if (nextBites === 0) {
      this.audio.playCelebration();
      const msg = `🍽️ ${this.localPlayer.name} 吃光了 ${target.placedBy} 准备的「${def.name}」，幸福感满满！`;
      this.pushSystemChat(msg);
      this.network.send({
        type: 'CHAT',
        message: {
          id: `sys-${Date.now()}`,
          senderId: 'sys',
          senderName: '系统',
          text: msg,
          timestamp: Date.now(),
          system: true,
        },
      });
    } else {
      this.audio.playPop(680);
    }

    this.network.send({ type: 'TABLE_ITEMS', tableItems: nextItems }, { reliable: true });
    this.syncPlayerNow(true);
    this.diningView?.syncTopControls();

    const remainLabel =
      nextBites === 2 ? '还剩大半份' : nextBites === 1 ? '还剩最后一口' : '已光盘 ✨';
    this.toast(`${def.icon} 品尝了一口「${def.name}」（${remainLabel}）`);
    return { ate: true, reactionText, slotIndex: target.slotIndex };
  }

  private clearEmptyPlates(): void {
    const remaining = this.world.tableItems.filter((t) => (t.bitesLeft ?? 3) > 0);
    if (remaining.length === this.world.tableItems.length) return;
    this.world.tableItems = remaining;
    this.audio.playPop(540);
    this.network.send({ type: 'TABLE_ITEMS', tableItems: remaining }, { reliable: true });
    this.diningView?.syncTopControls();
    this.toast('🧹 已将空盘与空杯收拾干净，可以端上新美食啦！');
  }

  private triggerPrimaryAction(): void {
    if (this.isElevatorBusy()) return;
    if (this.hideSeek?.handlePrimaryAction()) return;
    if (this.localPlayer.seatId) {
      this.standUpIfSeated();
      this.audio.playPop(460);
      return;
    }
    const pig = this.world.piglet;
    if (
      pig.sniffSpot?.active &&
      pig.sniffSpot.floor === this.localPlayer.floor &&
      Math.hypot(this.localPlayer.x - pig.sniffSpot.x, this.localPlayer.y - pig.sniffSpot.y) <= 2.6
    ) {
      this.digPigletTreasure();
      return;
    }
    if (
      pig.floor === this.localPlayer.floor &&
      Math.hypot(this.localPlayer.x - pig.x, this.localPlayer.y - pig.y) <= 2.5 &&
      !this.nearestFurniture
    ) {
      this.featureModals.openPiglet();
      return;
    }
    if (this.nearestFurniture) {
      this.interactWith(this.nearestFurniture);
    } else {
      this.toast('靠近家具、橘猫、茶几、望远镜或电梯再按 E 互动吧～');
    }
  }

  private interactWith(furn: FurnitureInstance): void {
    switch (furn.interaction) {
      case 'elevator':
        this.elevatorAnim.doorTarget = 1;
        this.audio.playElevatorDing(false);
        this.audio.playElevatorDoorSlide(true);
        this.featureModals.openElevator();
        break;
      case 'portal_to_yard':
        this.startElevatorTravel('yard', true);
        break;
      case 'portal_to_f1':
        this.startElevatorTravel(1, true);
        break;
      case 'portal_to_lake':
        this.startElevatorTravel('lake', true);
        break;
      case 'portal_to_yard_from_lake':
        this.startElevatorTravel('yard', true);
        break;
      case 'portal_to_road':
        this.startElevatorTravel('road', true);
        break;
      case 'portal_to_yard_from_road':
        this.startElevatorTravel('yard', true);
        break;
      case 'scooter_race':
        this.partyGames.openGame('scooter');
        break;
      case 'scooter_livery':
        this.featureModals.openScooterLivery();
        break;
      case 'fishing_spot':
        this.featureModals.openFishing(true);
        break;
      case 'tree_hollow':
        this.featureModals.openBottleAlbum();
        break;
      case 'turtle_soup':
        this.featureModals.openTurtleSoup();
        break;
      case 'mastermind':
        this.featureModals.openMastermind();
        break;
      case 'piglet':
        this.featureModals.openPiglet();
        break;
      case 'shower': {
        this.renderer.showerOn4F = !this.renderer.showerOn4F;
        this.audio.playWaterSplash(this.renderer.showerOn4F);
        this.toast(this.renderer.showerOn4F ? '🚿 已开启温热雨淋花洒，水雾缓缓升起～' : '🚿 已关闭花洒水雾');
        break;
      }
      case 'bathrobe_rack': {
        if (this.localPlayer.wearingBathrobe) {
          const restoreTo = this.preBathrobeCostume ?? 'casual_hoodie';
          this.localPlayer.costume = restoreTo;
          this.localPlayer.wearingBathrobe = false;
          this.preBathrobeCostume = null;
          this.audio.playPop(520);
          this.syncPlayerNow(true);
          this.toast(`🧺 ${HUD_TEXT.bathrobeOff()}`);
        } else {
          this.preBathrobeCostume = this.localPlayer.costume;
          this.localPlayer.costume = 'white_bathrobe';
          this.localPlayer.wearingBathrobe = true;
          this.audio.playPop(680);
          this.renderer.spawnBurst(this.localPlayer.x, this.localPlayer.y, 'sparkle', 6);
          this.syncPlayerNow(true);
          this.toast(`🤍 ${HUD_TEXT.bathrobeOn()}`);
        }
        break;
      }
      case 'pool_ladder': {
        const currentlyIn =
          Boolean(this.localPlayer.inPool) ||
          isPointInPool(this.localPlayer.floor, this.localPlayer.x, this.localPlayer.y);
        if (currentlyIn) {
          this.localPlayer.x = 13.5;
          this.localPlayer.y = 11.2;
          this.localPlayer.dir = 'W';
          this.localPlayer.inPool = false;
          this.audio.playWaterSplash(false);
          this.toast(`🧖 ${HUD_TEXT.poolExit()}`);
        } else {
          this.localPlayer.x = 16.0;
          this.localPlayer.y = 11.2;
          this.localPlayer.dir = 'E';
          this.localPlayer.inPool = true;
          this.localPlayer.workoutUntil = 0;
          this.audio.playWaterSplash(true);
          this.renderer.spawnBurst(16.0, 11.2, 'sparkle', 7);
          this.localPlayer.bubbleText = HUD_TEXT.poolEnter();
          this.localPlayer.bubbleUntil = Date.now() + 3800;
          this.toast(`🏊 ${HUD_TEXT.poolEnter()}`);
        }
        this.clickTarget = null;
        this.syncPlayerNow(true);
        break;
      }
      case 'gym_squat':
      case 'gym_dumbbell':
      case 'gym_pullup':
      case 'gym_treadmill':
      case 'gym_kettlebell':
      case 'gym_yoga': {
        const kindMap = {
          gym_squat: { kind: 'squat' as const, msg: HUD_TEXT.gymSquat(), pitch: 480 },
          gym_dumbbell: { kind: 'dumbbell' as const, msg: HUD_TEXT.gymDumbbell(), pitch: 560 },
          gym_pullup: { kind: 'pullup' as const, msg: HUD_TEXT.gymPullup(), pitch: 640 },
          gym_treadmill: { kind: 'treadmill' as const, msg: HUD_TEXT.gymTreadmill(), pitch: 600 },
          gym_kettlebell: { kind: 'kettlebell' as const, msg: HUD_TEXT.gymKettlebell(), pitch: 520 },
          gym_yoga: { kind: 'yoga' as const, msg: HUD_TEXT.gymYoga(), pitch: 720 },
        };
        const ex = kindMap[furn.interaction];
        this.clickTarget = null;
        this.localPlayer.seatId = null;
        this.localPlayer.pose = 'idle';
        this.localPlayer.workoutKind = ex.kind;
        this.localPlayer.workoutUntil = Date.now() + 4600;
        this.localPlayer.bubbleText = ex.msg;
        this.localPlayer.bubbleUntil = Date.now() + 4400;
        this.localPlayer.emote = 'happy';
        this.localPlayer.emoteUntil = Date.now() + 2600;
        this.audio.playPop(ex.pitch);
        this.renderer.spawnBurst(this.localPlayer.x, this.localPlayer.y, 'sparkle', 6);
        this.syncPlayerNow(true);
        this.toast(ex.msg);
        break;
      }
      case 'gym_hydrate': {
        this.audio.playPop(700);
        const msg = HUD_TEXT.gymHydrate();
        this.localPlayer.bubbleText = msg;
        this.localPlayer.bubbleUntil = Date.now() + 3800;
        this.localPlayer.emote = 'happy';
        this.localPlayer.emoteUntil = Date.now() + 2400;
        this.renderer.spawnBurst(furn.x, furn.y, 'sparkle', 5);
        this.syncPlayerNow(true);
        this.toast(msg);
        break;
      }
      case 'juice_table': {
        this.audio.playPop(720);
        this.localPlayer.bubbleText = HUD_TEXT.juiceSip();
        this.localPlayer.bubbleUntil = Date.now() + 3800;
        this.localPlayer.emote = 'happy';
        this.localPlayer.emoteUntil = Date.now() + 2600;
        this.renderer.spawnBurst(furn.x, furn.y, 'heart', 4);
        this.syncPlayerNow(true);
        this.toast(`🍹 ${HUD_TEXT.juiceSip()}`);
        break;
      }
      case 'bilingual_bookshelf':
        this.featureModals.openBilingualBookshelf();
        break;
      case 'picnic_blanket': {
        if (this.localPlayer.heldItem !== 'none') {
          const item = this.localPlayer.heldItem;
          const def = getFoodDef(item);
          const preferredOrder = [0, 1, 2];
          const usedActive = new Set(
            this.world.picnicItems.filter((t) => (t.bitesLeft ?? 3) > 0).map((t) => t.slotIndex)
          );
          const usedAny = new Set(this.world.picnicItems.map((t) => t.slotIndex));
          let slotIndex = 0;
          const freeSlot = preferredOrder.find((s) => !usedAny.has(s));
          const emptySlot = preferredOrder.find((s) => !usedActive.has(s));
          if (freeSlot !== undefined) slotIndex = freeSlot;
          else if (emptySlot !== undefined) slotIndex = emptySlot;

          const nextItems = [
            ...this.world.picnicItems.filter((t) => t.slotIndex !== slotIndex),
            { slotIndex, item, bitesLeft: 3, placedBy: this.localPlayer.name, placedAt: Date.now() },
          ];
          this.world.picnicItems = nextItems;
          this.localPlayer.heldItem = 'none';
          this.audio.playPop(620);
          this.renderer.spawnBurst(6.8, 15.9, 'sparkle', 8);
          this.network.send({ type: 'PICNIC_ITEMS', picnicItems: nextItems }, { reliable: true });
          this.syncPlayerNow(true);
          this.toast(`${def.icon} 已把「${def.name}」摆上林间野餐格子布！快和伙伴并排坐下分享吧 🧺`);
        } else {
          const eatable = this.world.picnicItems.find((t) => (t.bitesLeft ?? 3) > 0);
          if (eatable) {
            const def = getFoodDef(eatable.item);
            const nextBites = Math.max(0, (eatable.bitesLeft ?? 3) - 1);
            this.world.picnicItems = this.world.picnicItems.map((t) =>
              t.slotIndex === eatable.slotIndex ? { ...t, bitesLeft: nextBites } : t
            );
            const reaction =
              def.eatReactions[Math.floor(Math.random() * def.eatReactions.length)] ?? `湖风配${def.name}太惬意啦！`;
            this.localPlayer.bubbleText = reaction;
            this.localPlayer.bubbleUntil = Date.now() + 4400;
            this.localPlayer.emote = 'heart';
            this.localPlayer.emoteUntil = Date.now() + 3000;
            this.audio.playPop(nextBites === 0 ? 740 : 620);
            this.renderer.spawnBurst(6.8, 15.9, 'heart', 6);
            this.network.send({ type: 'PICNIC_ITEMS', picnicItems: this.world.picnicItems }, { reliable: true });
            this.syncPlayerNow(true);
            this.toast(
              nextBites === 0
                ? `${def.icon} 野餐垫上的「${def.name}」已经光盘啦！`
                : `${def.icon} 在林间野餐垫品尝了一口「${def.name}」（剩余 ${nextBites}/3 份）`
            );
          } else if (this.world.picnicItems.length > 0) {
            this.world.picnicItems = [];
            this.audio.playPop(520);
            this.network.send({ type: 'PICNIC_ITEMS', picnicItems: [] }, { reliable: true });
            this.toast('🧺 已将野餐垫上的空餐盘收拾整齐！');
          } else {
            this.toast('🧺 野餐垫还空着呢～ 可以去庭院篝火烤红薯/棉花糖，或从 1F 厨房端来茶点摆上分享！');
          }
        }
        break;
      }
      case 'campfire':
        this.featureModals.openCampfire();
        break;
      case 'sate_grill':
        this.partyGames.openGame('sate');
        break;
      case 'pillow_duel':
        this.partyGames.openGame('pillowduel', furn.floor === 4 ? 'terrace' : 'living');
        break;
      case 'game_npc':
        if (furn.gameNpcId) {
          this.launchGameFromHall(furn.gameNpcId as GameHallLaunchId);
        }
        break;
      case 'garden_plot':
        this.featureModals.openGardenPlot(furn.plotIndex ?? 0);
        break;
      case 'radio':
        this.featureModals.openRadio();
        break;
      case 'minigames':
        this.miniGames.open();
        break;
      case 'fridge':
        this.featureModals.openFridge();
        break;
      case 'window':
        this.featureModals.openWindowControl();
        break;
      case 'window_yard':
        this.audio.playPop(620);
        this.windowView.open('yard');
        break;
      case 'window_lake':
        this.audio.playPop(620);
        this.windowView.open('lake');
        break;
      case 'bookshelf':
        this.featureModals.openBookshelf();
        break;
      case 'easel':
        this.featureModals.openFreeEasel();
        break;
      case 'gallery_slot':
        this.featureModals.openGallerySlot(furn.galleryIndex ?? 0);
        break;
      case 'photo_wall':
        this.audio.playPop(560);
        this.polaroid.openAlbum(this.world.polaroids);
        break;
      case 'telescope':
        this.featureModals.openTelescope();
        break;
      case 'collection_cabinet':
        this.featureModals.openCollectionCabinet();
        break;
      case 'xmas_tree': {
        const nextPlaying = !this.world.xmasTreeMusicPlaying;
        this.setChristmasTreeMusicState(nextPlaying, true);
        break;
      }
      case 'sparklers': {
        this.audio.playFireworkBurst();
        this.renderer.spawnFireworkShow(furn.x, furn.y);
        this.localPlayer.bubbleText = '圣诞仙女棒绽放啦！Merry Christmas 🎇❄️';
        this.localPlayer.bubbleUntil = Date.now() + 4500;
        this.localPlayer.emote = 'happy';
        this.localPlayer.emoteUntil = Date.now() + 3000;
        this.network.send({
          type: 'FIREWORK_BURST',
          byName: this.localPlayer.name,
          floor: this.localPlayer.floor,
          tx: furn.x,
          ty: furn.y,
        });
        this.syncPlayerNow(true);
        this.toast('🎇 圣诞仙女棒与像素小烟花在夜空绽放啦（已同步给联机伙伴）！');
        break;
      }
      case 'ny_firework_tube': {
        this.launchNewYearFirework(furn.x, furn.y);
        break;
      }
      case 'ny_wish_jar': {
        this.audio.playPop(640);
        this.nyUi?.openWishJar();
        break;
      }
      case 'ny_fortune_tube': {
        this.audio.playPop(660);
        this.nyUi?.openFortuneTube();
        break;
      }
      case 'ny_angpao_pouch': {
        this.sendNewYearAngpao();
        break;
      }
      case 'cny_tangerine_plate': {
        this.tasteFestivalFeastDish('cny_tangerines', furn.x, furn.y);
        break;
      }
      case 'coffee_maker':
        this.featureModals.openCraft('coffee');
        break;
      case 'cake_counter':
        this.featureModals.openCraft('cake');
        break;
      case 'cat': {
        this.petCatAction(furn.x, furn.y);
        break;
      }
      case 'dining_table': {
        if (this.localPlayer.heldItem !== 'none') {
          const item = this.localPlayer.heldItem;
          const def = getFoodDef(item);
          const preferredOrder = def.preferCenter
            ? [1, 0, 2]
            : this.localPlayer.x < 8.8
              ? [0, 2, 1]
              : [2, 0, 1];
          const usedActive = new Set(
            this.world.tableItems.filter((t) => (t.bitesLeft ?? 3) > 0).map((t) => t.slotIndex)
          );
          const usedAny = new Set(this.world.tableItems.map((t) => t.slotIndex));
          let slotIndex = preferredOrder[0];
          const freeSlot = preferredOrder.find((s) => !usedAny.has(s));
          const emptyPlateSlot = preferredOrder.find((s) => !usedActive.has(s));
          if (freeSlot !== undefined) slotIndex = freeSlot;
          else if (emptyPlateSlot !== undefined) slotIndex = emptyPlateSlot;

          const nextItems = [
            ...this.world.tableItems.filter((t) => t.slotIndex !== slotIndex),
            { slotIndex, item, bitesLeft: 3, placedBy: this.localPlayer.name, placedAt: Date.now() },
          ];
          this.world.tableItems = nextItems;
          this.localPlayer.heldItem = 'none';
          this.audio.playPop(580);
          this.network.send({ type: 'TABLE_ITEMS', tableItems: nextItems }, { reliable: true });
          this.syncPlayerNow(true);
          this.diningView?.syncTopControls();
          const zoneLabel = slotIndex === 1 ? '中央共享区' : slotIndex === 0 ? '左上餐位' : '右下餐位';
          this.toast(`${def.icon} 已将「${def.name}」精致摆上餐桌（${zoneLabel}）！坐到餐椅可品尝或切换面对面视角～`);
        } else if (this.world.tableItems.some((t) => (t.bitesLeft ?? 3) > 0)) {
          this.takeBiteAtTable();
        } else if (this.world.tableItems.length > 0) {
          this.clearEmptyPlates();
        } else if (isLunarFestival(this.getActiveFestival())) {
          const feastDishes: Array<'cny_dumplings' | 'cny_steamed_fish' | 'cny_braised_meatballs' | 'cny_tangyuan'> = [
            'cny_dumplings',
            'cny_steamed_fish',
            'cny_braised_meatballs',
            'cny_tangyuan',
          ];
          const dish = feastDishes[this.nyFeastCycleIdx % feastDishes.length];
          this.nyFeastCycleIdx += 1;
          this.tasteFestivalFeastDish(dish, furn.x, furn.y);
        } else if (this.getActiveFestival() === 'new_year') {
          const nyDishes: Array<'ny_hot_noodles' | 'ny_rice_cake' | 'cake'> = [
            'ny_hot_noodles',
            'ny_rice_cake',
            'cake',
          ];
          const dish = nyDishes[this.nyFeastCycleIdx % nyDishes.length];
          this.nyFeastCycleIdx += 1;
          this.tasteFestivalFeastDish(dish, furn.x, furn.y);
        } else {
          this.toast('餐桌空空的，去旁边咖啡岛台或烘焙台挑选 16 款美食与特调端上来吧 ☕🍰');
        }
        break;
      }
      case 'lamp_left': {
        this.world.bedsideLamps.left = !this.world.bedsideLamps.left;
        this.audio.playPop(this.world.bedsideLamps.left ? 700 : 420);
        this.persistLocalSave();
        this.network.send({ type: 'LAMPS_UPDATE', bedsideLamps: this.world.bedsideLamps });
        this.toast(this.world.bedsideLamps.left ? '💡 左侧床头灯已点亮' : '🌙 左侧床头灯已关闭');
        break;
      }
      case 'lamp_right': {
        this.world.bedsideLamps.right = !this.world.bedsideLamps.right;
        this.audio.playPop(this.world.bedsideLamps.right ? 700 : 420);
        this.persistLocalSave();
        this.network.send({ type: 'LAMPS_UPDATE', bedsideLamps: this.world.bedsideLamps });
        this.toast(this.world.bedsideLamps.right ? '💡 右侧床头灯已点亮' : '🌙 右侧床头灯已关闭');
        break;
      }
      case 'bathtub':
      case 'seat':
      case 'bed': {
        if (!furn.seats || furn.seats.length === 0) return;
        const occupiedSeatId =
          this.remotePlayer && this.remotePlayer.floor === this.localPlayer.floor
            ? this.remotePlayer.seatId
            : null;
        const available = furn.seats.filter((s) => s.id !== occupiedSeatId);
        if (available.length === 0) {
          this.toast('这个位置已经被伙伴占啦～');
          return;
        }
        available.sort(
          (a, b) =>
            Math.hypot(a.seatPos.x - this.localPlayer.x, a.seatPos.y - this.localPlayer.y) -
            Math.hypot(b.seatPos.x - this.localPlayer.x, b.seatPos.y - this.localPlayer.y)
        );
        const chosen = available[0];
        if (this.followingPartner) {
          this.setFollowingPartner(false, 'manual');
        }
        this.clickTarget = null;
        this.localPlayer.seatId = chosen.id;
        this.localPlayer.x = chosen.seatPos.x;
        this.localPlayer.y = chosen.seatPos.y;
        this.localPlayer.dir = chosen.dir;
        this.localPlayer.pose = chosen.kind === 'sleep' ? 'sleep' : 'sit';
        if (chosen.kind === 'sleep') {
          this.localPlayer.blanketCovered = true;
        }
        const isHinokiTub = chosen.id === 'f4_tub_left' || chosen.id === 'f4_tub_right';
        const isPoolLounger = chosen.id === 'f4_lounger_left' || chosen.id === 'f4_lounger_right';
        this.localPlayer.inBath = isHinokiTub;
        if (isHinokiTub) {
          this.localPlayer.inPool = false;
          this.audio.playBathSoak();
          this.localPlayer.bubbleText = HUD_TEXT.tubSoak();
          this.localPlayer.bubbleUntil = Date.now() + 4600;
          this.localPlayer.emote = 'happy';
          this.localPlayer.emoteUntil = Date.now() + 3200;
          this.renderer.spawnBurst(chosen.seatPos.x, chosen.seatPos.y, 'sparkle', 6);
        } else if (isPoolLounger) {
          this.audio.playPop(560);
          this.localPlayer.bubbleText = HUD_TEXT.loungerRest();
          this.localPlayer.bubbleUntil = Date.now() + 4200;
          this.localPlayer.emote = 'happy';
          this.localPlayer.emoteUntil = Date.now() + 3000;
          this.renderer.spawnBurst(chosen.seatPos.x, chosen.seatPos.y, 'heart', 4);
        } else {
          this.audio.playPop(520);
        }
        this.syncPlayerNow(true);
        const isDiningChair = chosen.id === 'f1_chair_nw' || chosen.id === 'f1_chair_se';
        const isYardSwing = chosen.id === 'yard_swing_left' || chosen.id === 'yard_swing_right';
        const isLakePicnic = chosen.id === 'lake_picnic_left' || chosen.id === 'lake_picnic_right';
        if (isYardSwing) {
          this.localPlayer.bubbleText = '晚风吹着秋千轻轻晃，好惬意呀～ 🌿';
          this.localPlayer.bubbleUntil = Date.now() + 4200;
          this.localPlayer.emote = 'happy';
          this.localPlayer.emoteUntil = Date.now() + 3000;
          this.renderer.spawnBurst(5.6, 12.2, 'heart', 5);
          this.syncPlayerNow(true);
        } else if (isLakePicnic) {
          this.localPlayer.bubbleText = '听着湖水声在野餐垫上歇一会儿，真舒服～ 🧺';
          this.localPlayer.bubbleUntil = Date.now() + 4200;
          this.localPlayer.emote = 'happy';
          this.localPlayer.emoteUntil = Date.now() + 3000;
          this.renderer.spawnBurst(6.8, 15.9, 'heart', 5);
          this.syncPlayerNow(true);
        }
        const isBedroomBed = chosen.id === 'f2_bed_left' || chosen.id === 'f2_bed_right';
        if (isBedroomBed) {
          this.localPlayer.emote = 'sleepy';
          this.localPlayer.emoteUntil = Date.now() + 3400;
          this.renderer.spawnBurst(chosen.seatPos.x, chosen.seatPos.y, 'sparkle', 5);
        }
        this.toast(
          isBedroomBed
            ? this.network.isConnected() && this.remotePlayer
              ? this.isPlayerLyingOnBedroomBed(this.remotePlayer)
                ? tx(
                    `🛏️ 两人都在暖木大床躺好啦！点击床头「🌙 一起进入梦乡」即可携手穿越梦境～`,
                    `🛏️ Berdua sudah berbaring! Klik "🌙 Masuk ke Alam Mimpi" di kepala kasur~`
                  )
                : tx(
                    `🛏️ 已躺上暖木大床（${chosen.label}）～等伙伴也躺上床即可一起进入梦乡 🌙`,
                    `🛏️ Sudah berbaring (${chosen.label})~ Tunggu pasangan berbaring untuk bermimpi bersama 🌙`
                  )
              : tx(
                  `🛏️ 已钻进暖木被窝（${chosen.label}）～点击床头「🌙 一起进入梦乡」即可潜入 3D 梦核世界！`,
                  `🛏️ Sudah berbaring (${chosen.label})~ Klik "🌙 Masuk ke Alam Mimpi" di kepala kasur!`
                )
            : chosen.kind === 'sleep'
              ? `🛏️ 已钻进被窝（${chosen.label}），按任意方向键或 E 安全起身`
            : isHinokiTub
              ? `🛁 ${HUD_TEXT.tubSoak()}（按方向键或 E 离开浴缸）`
              : isPoolLounger
                ? `🏖️ ${HUD_TEXT.loungerRest()}（点右上角「观景」或「📷」抓拍！）`
                : isDiningChair
                  ? `🍽️ 已在餐椅面对面落座（${chosen.label}）！右下角可「品尝美食」或切换「面对面餐桌视角」～`
                  : isYardSwing
                    ? `🌿 已坐上双人木藤秋千（${chosen.label}），正伴着微风轻轻摇曳～`
                    : isLakePicnic
                      ? `🧺 已在林间双人野餐布落座（${chosen.label}），可将庭院烤红薯或客厅茶点摆上来共享！`
                      : `🛋️ 已坐下（${chosen.label}），按任意方向键或 E 起身`
        );
        break;
      }
    }
  }

  private plantGardenSeed(plotIndex: number, seed: SeedType): void {
    const names: Record<SeedType, string> = {
      sunflower: '🌻 暖阳向日葵',
      tulip: '🌷 蜜桃郁金香',
      lavender: '💜 晚风薰衣草',
      holly: '🎄 圣诞冬青花',
    };
    this.world.gardenPlots = this.world.gardenPlots.map((p) =>
      p.plotIndex === plotIndex
        ? {
            plotIndex,
            seed,
            stage: 0,
            waterCount: 0,
            plantedBy: this.localPlayer.name,
            updatedAt: Date.now(),
          }
        : p
    );
    this.audio.playPop(620);
    this.renderer.spawnBurst(this.localPlayer.x, this.localPlayer.y, 'sparkle', 8);
    this.persistLocalSave();
    this.network.send({
      type: 'GARDEN_UPDATE',
      gardenPlots: this.world.gardenPlots,
      harvestedBouquets: this.world.harvestedBouquets,
    });
    this.toast(`🌱 已在 ${plotIndex + 1} 号花圃播下「${names[seed]}」种子！快提水壶浇水吧～`);
  }

  private waterGardenPlot(plotIndex: number): void {
    const plot = this.world.gardenPlots.find((p) => p.plotIndex === plotIndex);
    if (!plot || !plot.seed || plot.stage >= 3) return;
    const nextStage = Math.min(3, plot.stage + 1) as 0 | 1 | 2 | 3;
    this.world.gardenPlots = this.world.gardenPlots.map((p) =>
      p.plotIndex === plotIndex
        ? { ...p, stage: nextStage, waterCount: p.waterCount + 1, updatedAt: Date.now() }
        : p
    );
    if (nextStage === 3) {
      this.audio.playCelebration();
      this.renderer.spawnBurst(this.localPlayer.x, this.localPlayer.y, 'confetti', 16);
      this.toast(`💐 ${plotIndex + 1} 号花圃盛开啦！点击即可采摘花束摆件～`);
    } else {
      this.audio.playPop(540 + nextStage * 90);
      this.renderer.spawnBurst(this.localPlayer.x, this.localPlayer.y, 'sparkle', 10);
      this.toast(nextStage === 1 ? '🚿 浇水成功！嫩绿小芽破土而出啦 🌿' : '🚿 浇水成功！花朵已经含苞待放 🌷');
    }
    this.persistLocalSave();
    this.network.send({
      type: 'GARDEN_UPDATE',
      gardenPlots: this.world.gardenPlots,
      harvestedBouquets: this.world.harvestedBouquets,
    });
  }

  private harvestGardenPlot(plotIndex: number): void {
    const plot = this.world.gardenPlots.find((p) => p.plotIndex === plotIndex);
    if (!plot || !plot.seed || plot.stage < 3) return;
    const seed = plot.seed;
    const names: Record<SeedType, string> = {
      sunflower: '🌻 暖阳向日葵',
      tulip: '🌷 蜜桃郁金香',
      lavender: '💜 晚风薰衣草',
      holly: '🎄 圣诞冬青花',
    };
    this.world.harvestedBouquets = {
      ...this.world.harvestedBouquets,
      [seed]: (this.world.harvestedBouquets[seed] ?? 0) + 1,
    };
    this.world.gardenPlots = this.world.gardenPlots.map((p) =>
      p.plotIndex === plotIndex
        ? { plotIndex, seed: null, stage: 0, waterCount: 0, plantedBy: '', updatedAt: Date.now() }
        : p
    );
    this.audio.playCelebration();
    this.renderer.spawnBurst(this.localPlayer.x, this.localPlayer.y, 'heart', 8);
    this.renderer.spawnBurst(this.localPlayer.x, this.localPlayer.y, 'confetti', 18);
    this.localPlayer.bubbleText = `采摘了一束${names[seed]}！💐`;
    this.localPlayer.bubbleUntil = Date.now() + 4200;
    this.persistLocalSave();
    this.network.send({
      type: 'GARDEN_UPDATE',
      gardenPlots: this.world.gardenPlots,
      harvestedBouquets: this.world.harvestedBouquets,
    });
    this.syncPlayerNow(true);
    this.broadcastSystemNotice(`💐 ${this.localPlayer.name} 在玻璃花房采摘了一束「${names[seed]}」花束摆件！`);
    this.toast(`💐 已采摘「${names[seed]}」存入花束收藏（自动同步云存档）！`);
  }

  private handleCampfireAction(
    kind: 'sweet_potato' | 'roasted_marshmallow' | 'peace_apple' | 'mulled_cocoa' | 'warm'
  ): void {
    this.renderer.spawnBurst(7.4, 18.0, 'sparkle', 10);
    this.renderer.spawnBurst(7.4, 18.0, 'heart', 6);
    if (kind === 'warm') {
      this.audio.playPop(620);
      this.localPlayer.bubbleText = '围在篝火旁烤烤手，浑身都暖呼呼的 🔥';
      this.localPlayer.bubbleUntil = Date.now() + 4400;
      this.localPlayer.emote = 'happy';
      this.localPlayer.emoteUntil = Date.now() + 3000;
      this.network.send({ type: 'CAMPFIRE_ROAST', byName: this.localPlayer.name, item: 'warm' });
      this.syncPlayerNow(true);
      this.toast('🔥 篝火暖意融融，整个人都被治愈啦～');
      return;
    }

    this.localPlayer.heldItem = kind;
    this.audio.playCelebration();
    const def = getFoodDef(kind);
    this.localPlayer.bubbleText =
      kind === 'sweet_potato'
        ? '刚出炉的流蜜烤红薯，好香呀 🍠'
        : kind === 'roasted_marshmallow'
          ? '烤出焦糖金黄外壳的棉花糖 🍡'
          : kind === 'peace_apple'
            ? '红彤彤的平安夜红苹果，平安喜乐 🍎❄️'
            : '热气腾腾的肉桂热可可，好暖呀 🍫❄️';
    this.localPlayer.bubbleUntil = Date.now() + 4400;
    this.network.send({ type: 'CAMPFIRE_ROAST', byName: this.localPlayer.name, item: kind });
    this.syncPlayerNow(true);
    this.toast(`${def.icon} 「${def.name}」准备好啦！点击右下角「😋 直接品尝」即可趁热享用～`);
  }

  private eatHeldItemDirectly(): void {
    if (this.localPlayer.heldItem === 'none') return;
    const eatenId = this.localPlayer.heldItem;
    const def = getFoodDef(eatenId);
    this.localPlayer.heldItem = 'none';
    const reaction = def.eatReactions[Math.floor(Math.random() * def.eatReactions.length)] ?? `好美味的${def.name}！`;
    this.localPlayer.bubbleText = reaction;
    this.localPlayer.bubbleUntil = Date.now() + 4600;
    this.localPlayer.emote = 'heart';
    this.localPlayer.emoteUntil = Date.now() + 3000;
    this.audio.playCelebration();
    this.renderer.spawnBurst(this.localPlayer.x, this.localPlayer.y, 'heart', 7);
    this.renderer.spawnBurst(
      this.localPlayer.x,
      this.localPlayer.y,
      eatenId === 'peace_apple' || eatenId === 'mulled_cocoa' ? 'snowflake' : 'sparkle',
      7
    );
    this.syncPlayerNow(true);
    this.toast(`${def.icon} 趁热享用了「${def.name}」，幸福感满满！`);
  }

  private findGameRoomNpcAtIso(isoX: number, isoY: number): FurnitureInstance | null {
    if (this.localPlayer.floor !== 'gameroom') return null;
    const map = getFloorMap('gameroom');
    // Sort foreground-first (highest x + y) so closer NPCs win hit tests
    const npcs = map.furniture
      .filter((f) => f.spriteKey === 'game_hall_npc' && Boolean(f.gameNpcId))
      .sort((a, b) => b.x + b.y - (a.x + a.y));
    for (const npc of npcs) {
      if (hitTestGameHallNpcIso(isoX, isoY, npc.x, npc.y)) {
        return npc;
      }
    }
    return null;
  }

  private launchGameFromHall(id: GameHallLaunchId): void {
    this.clickTarget = null;
    this.audio.playPop(640);
    const entry = GAME_HALL_BY_ID[id];
    if (entry) {
      this.renderer.spawnBurst(entry.tx, entry.ty, 'sparkle', 8);
    }
    if (id === 'gomoku' || id === 'pictionary' || id === 'memory') {
      this.miniGames.open(id);
    } else if (id === 'mastermind') {
      this.featureModals.openMastermind();
    } else if (id === 'fishing') {
      this.featureModals.openFishing(true);
    } else if (id === 'hideseek') {
      if (this.localPlayer.floor === 'gameroom') {
        this.hsReturnFloor = 'gameroom';
      }
      this.hideSeek?.openEntry();
    } else if (id === 'wordsync') {
      this.wordSync?.open();
    } else {
      this.partyGames?.openGame(id);
    }
  }

  private startElevatorTravel(targetFloor: FloorId, viaYardPortal = false): void {
    if (this.isElevatorBusy() || this.localPlayer.floor === targetFloor) return;
    this.standUpIfSeated();
    this.clickTarget = null;
    this.hoveredGameNpcId = null;
    this.canvas.style.cursor = '';
    const isOutdoorTrip =
      viaYardPortal ||
      targetFloor === 'gameroom' ||
      targetFloor === 'yard' ||
      targetFloor === 'lake' ||
      targetFloor === 'road' ||
      this.localPlayer.floor === 'gameroom' ||
      this.localPlayer.floor === 'yard' ||
      this.localPlayer.floor === 'lake' ||
      this.localPlayer.floor === 'road';

    // When switching indoor floors while doors are closed, smoothly slide the glass doors open (~0.35s) first!
    const needOpenFirst = !isOutdoorTrip && this.renderer.elevatorVis.doorOpen < 0.72;
    if (needOpenFirst) {
      this.audio.playElevatorDing(false);
      this.audio.playElevatorDoorSlide(true);
    } else if (!isOutdoorTrip) {
      this.audio.playElevatorDoorSlide(false);
    } else {
      this.audio.playPop(520);
    }

    this.elevatorAnim = {
      phase: needOpenFirst ? 'opening_enter' : 'closing',
      fromFloor: this.localPlayer.floor,
      targetFloor,
      timer: 0,
      doorTarget: needOpenFirst ? 1 : 0,
      viaYardPortal: isOutdoorTrip,
    };
    this.renderer.elevatorVis = {
      doorOpen: this.renderer.elevatorVis.doorOpen,
      moving: true,
      fromFloor: this.localPlayer.floor,
      toFloor: targetFloor,
      displayFloor: this.localPlayer.floor,
    };
  }

  private updateElevatorAnim(dt: number): void {
    const ev = this.elevatorAnim;
    const vis = this.renderer.elevatorVis;
    const doorSpeed = 1 / 0.35; // Crisp 0.35s sliding glass door open/close duration!

    if (ev.phase === 'idle') {
      if (vis.doorOpen < ev.doorTarget) {
        vis.doorOpen = Math.min(ev.doorTarget, vis.doorOpen + dt * doorSpeed);
      } else if (vis.doorOpen > ev.doorTarget) {
        vis.doorOpen = Math.max(ev.doorTarget, vis.doorOpen - dt * doorSpeed);
      }
      return;
    }

    if (ev.phase === 'opening_enter') {
      vis.doorOpen = Math.min(1, vis.doorOpen + dt * doorSpeed);
      if (vis.doorOpen >= 0.99) {
        vis.doorOpen = 1;
        ev.timer += dt;
        if (ev.timer >= 0.12) {
          ev.phase = 'closing';
          ev.timer = 0;
          this.audio.playElevatorDoorSlide(false);
        }
      }
      return;
    }

    if (ev.phase === 'closing') {
      vis.doorOpen = Math.max(0, vis.doorOpen - dt * doorSpeed);
      if (vis.doorOpen <= 0.01) {
        vis.doorOpen = 0;
        ev.phase = 'fade_out';
        ev.timer = 0;
      }
      return;
    }

    if (ev.phase === 'fade_out') {
      this.renderer.fadeAlpha = Math.min(1, this.renderer.fadeAlpha + dt * 3.6);
      if (this.renderer.fadeAlpha >= 1) {
        ev.phase = 'travel_hold';
        ev.timer = 0;
      }
      return;
    }

    if (ev.phase === 'travel_hold') {
      ev.timer += dt;
      const frac = Math.min(1, ev.timer / 0.48);
      if (
        ev.fromFloor === 'gameroom' ||
        ev.targetFloor === 'gameroom' ||
        ev.fromFloor === 'yard' ||
        ev.targetFloor === 'yard' ||
        ev.fromFloor === 'lake' ||
        ev.targetFloor === 'lake' ||
        ev.fromFloor === 'road' ||
        ev.targetFloor === 'road'
      ) {
        vis.displayFloor = frac < 0.5 ? ev.fromFloor : ev.targetFloor;
      } else {
        const span = Math.abs(ev.targetFloor - ev.fromFloor);
        const stepDir = ev.targetFloor > ev.fromFloor ? 1 : -1;
        vis.displayFloor = Math.round(ev.fromFloor + stepDir * span * frac) as FloorId;
      }

      if (ev.timer >= 0.48) {
        const destMap = getFloorMap(ev.targetFloor);
        const leaving4F = this.localPlayer.floor === 4 && ev.targetFloor !== 4;
        this.localPlayer.floor = ev.targetFloor;
        this.network.publishLiteSnapshot();
        this.localPlayer.inPool = false;
        this.localPlayer.inBath = false;
        if (leaving4F && this.localPlayer.wearingBathrobe) {
          this.localPlayer.costume = this.preBathrobeCostume ?? 'casual_hoodie';
          this.localPlayer.wearingBathrobe = false;
          this.preBathrobeCostume = null;
        }
        const arrival =
          ev.viaYardPortal && ev.targetFloor === 1 && destMap.yardReturnPos
            ? destMap.yardReturnPos
            : ev.fromFloor === 'lake' && ev.targetFloor === 'yard' && destMap.lakeReturnPos
              ? destMap.lakeReturnPos
              : ev.fromFloor === 'road' && ev.targetFloor === 'yard' && destMap.roadReturnPos
                ? destMap.roadReturnPos
                : destMap.elevatorArrivalPos;
        this.localPlayer.x = arrival.x;
        this.localPlayer.y = arrival.y;
        this.localPlayer.dir = ev.targetFloor === 'gameroom' ? 'NW' : 'SE';
        this.localPlayer.pose = 'idle';
        this.renderer.snapCameraTo(this.localPlayer, window.innerWidth, window.innerHeight);
        this.hud.updateFloor(this.localPlayer.floor, this.network.status);
        this.hud.updateTimeBadge(this.world.timeOfDay, this.world.autoTimeOfDay, this.localPlayer.floor);
        this.windowView?.syncEnv();
        this.syncPlayerNow(true);
        this.audio.playElevatorDing(true);
        this.toast(
          ev.targetFloor === 'gameroom'
            ? tx(
                '🎮 已步入「像素游乐大厅 · 游戏室」！直接点击或走近任意 NPC 即可秒进小游戏',
                '🎮 Selamat datang di Ruang Game! Klik atau dekati NPC mana saja untuk bermain!'
              )
            : ev.targetFloor === 'lake'
              ? '🌊 穿过东侧木拱门，已步入「户外 · 湖畔栈桥与萤火虫林地」'
              : ev.targetFloor === 'yard'
                ? ev.fromFloor === 'lake'
                  ? '🌿 已穿过木拱门返回「户外 · 庭院与玻璃花房」'
                  : '🌿 推开大门，已步入「户外 · 庭院与玻璃花房」'
                : `✨ 已抵达 ${destMap.title}`
        );
        ev.phase = 'fade_in';
        ev.timer = 0;
      }
      return;
    }

    if (ev.phase === 'fade_in') {
      this.renderer.fadeAlpha = Math.max(0, this.renderer.fadeAlpha - dt * 3.4);
      vis.doorOpen = Math.min(1, vis.doorOpen + dt * doorSpeed);
      if (this.renderer.fadeAlpha <= 0.01 && vis.doorOpen >= 0.99) {
        this.renderer.fadeAlpha = 0;
        vis.doorOpen = 1;
        vis.moving = false;
        ev.phase = 'arrived_open';
        ev.timer = 0;
      }
      return;
    }

    if (ev.phase === 'arrived_open') {
      ev.timer += dt;
      if (ev.timer > 1.0) {
        ev.phase = 'idle';
        ev.doorTarget = 0;
        if (this.localPlayer.floor !== 'yard' && this.localPlayer.floor !== 'lake') {
          this.audio.playElevatorDoorSlide(false);
        }
      }
    }
  }

  private sendChat(text: string): void {
    const msg: ChatMessage = {
      id: `m-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      senderId: this.localPlayer.id,
      senderName: this.localPlayer.name,
      text,
      timestamp: Date.now(),
    };
    this.localPlayer.bubbleText = text;
    this.localPlayer.bubbleUntil = Date.now() + 6500;
    this.hud.appendChatMessage(msg);
    this.network.send({ type: 'CHAT', message: msg });
    this.syncPlayerNow();
    this.checkPictionaryChatGuess(text, this.localPlayer.name, true);
  }

  private settlePictionaryWin(senderName: string, isLocalSender: boolean, matchedByAi: boolean): void {
    const pic = this.world.pictionary;
    if (pic.phase !== 'drawing' || !pic.word) return;
    const role = this.network.getRole();
    const winnerIsHost =
      (isLocalSender && role === 'host') || (!isLocalSender && role === 'guest') || role === 'solo';
    const nextScores = {
      host: pic.scores.host + (winnerIsHost ? 1 : 0),
      guest: pic.scores.guest + (!winnerIsHost ? 1 : 0),
    };
    // Auto-rotate drawer role to partner for the upcoming round!
    const nextDrawer: 'host' | 'guest' = pic.drawerRole === 'host' ? 'guest' : 'host';
    const updated = {
      ...pic,
      phase: 'round_end' as const,
      drawerRole: nextDrawer,
      winnerName: senderName,
      matchedByAi,
      scores: nextScores,
    };
    this.world.pictionary = updated;
    this.network.send({ type: 'PICTIONARY_UPDATE', pictionary: updated });
    this.miniGames.refresh();
    this.audio.playCelebration();
    this.renderer.spawnBurst(this.localPlayer.x, this.localPlayer.y, 'confetti', 28);
    this.renderer.spawnBurst(this.localPlayer.x, this.localPlayer.y, 'heart', 8);
    const aiNote = matchedByAi ? '（🤖 AI 语义裁判判对）' : '';
    const nextRoleLabel = nextDrawer === 'host' ? '房主' : '访客';
    this.pushSystemChat(
      `🎉 猜词成功！${senderName} 猜中了「${pic.word}」${aiNote}！下一轮已自动轮换由${nextRoleLabel}执画～`,
      true
    );
  }

  private checkPictionaryChatGuess(text: string, senderName: string, isLocalSender: boolean): void {
    const pic = this.world.pictionary;
    if (pic.phase !== 'drawing' || !pic.word) return;
    const role = this.network.getRole();
    const senderIsDrawer =
      role !== 'solo' &&
      ((isLocalSender && pic.drawerRole === role) || (!isLocalSender && pic.drawerRole !== role));
    if (senderIsDrawer) return;

    // 1. Instant built-in fuzzy & synonym matching
    if (matchGuessLocally(text, pic.word, pic.synonyms)) {
      this.settlePictionaryWin(senderName, isLocalSender, false);
      return;
    }

    // 2. Built-in DeepSeek AI semantic referee (drawer or solo evaluates whenever enabled!)
    const canRunAiJudge = role === 'solo' || pic.drawerRole === role;
    const aiCfg = loadAiJudgeConfig();
    if (canRunAiJudge && isAiEnabled(aiCfg)) {
      const roundStartedAt = pic.startedAt;
      const targetWord = pic.word;
      void judgeGuessWithAi(text, targetWord, aiCfg).then((ok) => {
        if (!ok) return;
        const latest = this.world.pictionary;
        if (latest.phase === 'drawing' && latest.startedAt === roundStartedAt) {
          this.settlePictionaryWin(senderName, isLocalSender, true);
        }
      });
    }
  }

  private addPaintingToGallery(painting: Painting): void {
    this.world.paintings = [painting, ...this.world.paintings].slice(0, 12);
    this.persistLocalSave();
    this.network.send({ type: 'PAINTINGS_UPDATE', paintings: this.world.paintings });
    this.audio.playCelebration();
    this.toast(`🖼️ 《${painting.title}》已装裱挂上二楼走廊相框墙！`);
  }

  private triggerEmote(emote: EmoteId): void {
    this.localPlayer.emote = emote;
    this.localPlayer.emoteUntil = Date.now() + 3600;
    this.audio.playPop(600);
    this.network.send({ type: 'EMOTE', emote });
    this.syncPlayerNow();
  }

  private pushSystemChat(text: string, celebration = false): void {
    this.hud.appendChatMessage({
      id: `sys-${Date.now()}-${Math.random()}`,
      senderId: 'system',
      senderName: '系统',
      text,
      timestamp: Date.now(),
      system: true,
      celebration,
    });
  }

  private toast(msg: string): void {
    const host = document.getElementById('toast-container');
    if (!host) return;
    if (this.toastTimer !== null) {
      window.clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
    host.innerHTML = '';
    const el = document.createElement('div');
    el.className = 'toast-item';
    el.textContent = msg;
    host.appendChild(el);
    this.toastTimer = window.setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.22s';
      window.setTimeout(() => el.remove(), 230);
      this.toastTimer = null;
    }, 2600);
  }

  private startAutoTimeSyncTimer(): void {
    window.setInterval(() => {
      if (this.world.autoTimeOfDay) {
        const sysTod = getSystemTimeOfDay();
        if (sysTod !== this.world.timeOfDay) {
          this.world.timeOfDay = sysTod;
          this.persistLocalSave();
          if (this.network.getRole() !== 'guest') {
            this.network.send({
              type: 'ENV_UPDATE',
              timeOfDay: this.world.timeOfDay,
              weather: this.world.weather,
              autoTimeOfDay: true,
            });
          }
          const meta = getTimeOfDayMeta(sysTod);
          this.toast(`🕒 已随系统时间平滑切换为「${meta.icon} ${meta.label}」`);
          this.featureModals.refreshIfOpen();
        }
      }
      this.hud.updateTimeBadge(this.world.timeOfDay, this.world.autoTimeOfDay, this.localPlayer.floor);
    }, 10_000);
  }

  private buildSaveObject() {
    return {
      version: 7,
      updatedAt: Date.now(),
      nickname: this.localPlayer.name,
      outfit: this.localPlayer.outfit,
      costume:
        this.localPlayer.wearingBathrobe && this.preBathrobeCostume
          ? this.preBathrobeCostume
          : this.localPlayer.costume,
      outfitParts: resolveOutfitParts(
        this.localPlayer.wearingBathrobe && this.preBathrobeCostume
          ? this.preBathrobeCostume
          : this.localPlayer.costume,
        this.localPlayer.outfitParts
      ),
      festiveHat: false,
      headAccessory: 'none' as HeadAccessory,
      unlockedChristmasGift: this.unlockedChristmasGift,
      timeOfDay: this.world.timeOfDay,
      autoTimeOfDay: this.world.autoTimeOfDay,
      christmasMode: this.world.christmasMode,
      weather: this.world.weather,
      bedsideLamps: { ...this.world.bedsideLamps },
      notes: this.world.notes,
      calendarEvents: this.world.calendarEvents,
      paintings: this.world.paintings,
      gardenPlots: this.world.gardenPlots,
      harvestedBouquets: { ...this.world.harvestedBouquets },
      bottleLetters: this.world.bottleLetters,
      fishCaught: { ...this.world.fishCaught },
      fishRecords: { ...this.world.fishRecords },
      wishCards: this.world.wishCards,
      mastermindBestSteps: this.mastermindBestSteps,
      turtleSoupSolvedIds: this.turtleSoupSolvedIds,
      piglet: {
        name: this.world.piglet.name,
        hunger: this.world.piglet.hunger,
        affection: this.world.piglet.affection,
        dirty: this.world.piglet.dirty,
        isSleeping: this.world.piglet.isSleeping,
        hasBlanket: this.world.piglet.hasBlanket,
        sleepTarget: this.world.piglet.sleepTarget,
        accessory: this.world.piglet.accessory,
        treasures: { ...this.world.piglet.treasures },
      },
      treeConfig: this.world.treeConfig,
      favoriteBookmarks: this.favoriteBookmarks,
      polaroids: this.world.polaroids,
      scooterLivery: this.localPlayer.scooterLivery ?? 'cream',
    };
  }

  private persistLocalSave(): void {
    const saveObj = this.buildSaveObject();
    savePersistedState(saveObj);
    this.cloudSave?.scheduleAutoUpload(saveObj);
  }

  private getPlayerSyncSignature(): string {
    const p = this.localPlayer;
    const op = resolveOutfitParts(p.costume, p.outfitParts);
    return `${p.floor}|${p.x.toFixed(1)}|${p.y.toFixed(1)}|${p.dir}|${p.pose}|${p.seatId ?? ''}|${p.heldItem}|${p.outfit}|${p.costume}|${op.hat},${op.top},${op.bottom},${op.shoes}|${p.name}|${p.blanketCovered !== false ? 1 : 0}|${p.inPool ? 1 : 0}|${p.inBath ? 1 : 0}|${p.wearingBathrobe ? 1 : 0}|${p.scooterLivery ?? 'cream'}`;
  }

  private syncPlayerNow(reliable = false): void {
    if (this.hideSeek?.suppressLocalBroadcast()) return;
    this.lastSentPlayerSig = this.getPlayerSyncSignature();
    this.network.send({ type: 'PLAYER_STATE', player: this.localPlayer }, { reliable });
  }

  private snapLocalToWalkableTileCenter(): { floor: FloorId; x: number; y: number } {
    const floor = this.localPlayer.floor;
    const map = getFloorMap(floor);
    const colliders = getFloorColliders(floor, isChristmasActive(this.world.christmasMode), this.isNewYearThemeActive());
    const cx = Math.floor(this.localPlayer.x) + 0.5;
    const cy = Math.floor(this.localPlayer.y) + 0.5;
    const candidates: [number, number][] = [
      [cx, cy],
      [cx + 1, cy],
      [cx - 1, cy],
      [cx, cy + 1],
      [cx, cy - 1],
      [cx + 1, cy + 1],
      [cx - 1, cy + 1],
      [cx + 1, cy - 1],
      [cx - 1, cy - 1],
    ];
    let bestX = this.localPlayer.x;
    let bestY = this.localPlayer.y;
    let bestDist = Infinity;
    for (const [tx, ty] of candidates) {
      if (pointInColliders(tx, ty, PLAYER_RADIUS, colliders, map.bounds)) continue;
      if (isPointInPool(floor, tx, ty)) continue;
      const d = Math.hypot(tx - this.localPlayer.x, ty - this.localPlayer.y);
      if (d < bestDist) {
        bestDist = d;
        bestX = tx;
        bestY = ty;
      }
    }
    this.localPlayer.x = bestX;
    this.localPlayer.y = bestY;
    this.clickTarget = null;
    return { floor, x: bestX, y: bestY };
  }

  private generatePropDecoys(zones: HsZoneId[]): HsDecoyProp[] {
    const zoneToFloor: Record<HsZoneId, FloorId> = {
      b1: 0,
      f1: 1,
      f2: 2,
      f3: 3,
      f4: 4,
      yard: 'yard',
      lake: 'lake',
    };
    const floorPools: Record<string, string[]> = {
      '0': ['prop_barrel', 'prop_boxes', 'prop_crate', 'prop_books', 'prop_stool', 'floor_lamp'],
      '1': ['floor_lamp', 'plant_monstera', 'prop_pillow', 'prop_bowl', 'prop_books', 'prop_gift', 'prop_stool'],
      '2': ['nightstand_lamp', 'plant_monstera', 'prop_pillow', 'prop_books', 'prop_flowerpot', 'easel', 'rattan_chair'],
      '3': ['floor_lamp', 'radio', 'prop_books', 'prop_stool', 'prop_flowerpot', 'rattan_chair'],
      '4': ['prop_dumbbell', 'prop_kettlebell', 'prop_yoga_mat', 'prop_swim_ring', 'prop_shaker', 'prop_squat_stand', 'plant_monstera'],
      yard: ['prop_flowerpot', 'prop_crate', 'prop_barrel', 'rattan_chair', 'prop_stool'],
      lake: ['prop_barrel', 'prop_crate', 'prop_stool', 'prop_swim_ring', 'prop_flowerpot'],
    };
    const activeFloors = zones.map((z) => zoneToFloor[z]);
    if (!activeFloors.length) return [];
    const targetCount = 6 + Math.floor(Math.random() * 3); // 6~8 decoys per Prop Hunt round
    const xmasOn = isChristmasActive(this.world.christmasMode);
    const result: HsDecoyProp[] = [];
    // Prioritize indoor floors B1~4F first so every main floor gets 1-2 decoys
    const shuffledFloors = [...activeFloors].sort(() => Math.random() - 0.5);

    for (let idx = 0; idx < targetCount; idx++) {
      const floor = shuffledFloors[idx % shuffledFloors.length];
      const map = getFloorMap(floor);
      const colliders = getFloorColliders(floor, xmasOn, this.isNewYearThemeActive());
      const minX = Math.ceil(map.bounds.minX + 1.2);
      const maxX = Math.floor(map.bounds.maxX - 1.2);
      const minY = Math.ceil(map.bounds.minY + 1.5);
      const maxY = Math.floor(map.bounds.maxY - 1.2);

      let picked: { x: number; y: number } | null = null;
      for (let attempt = 0; attempt < 40; attempt++) {
        const tx = minX + Math.floor(Math.random() * Math.max(1, maxX - minX + 1)) + 0.5;
        const ty = minY + Math.floor(Math.random() * Math.max(1, maxY - minY + 1)) + 0.5;
        // Generous 0.72 radius ensures decoy sits on an open safe tile without blocking narrow passages
        if (pointInColliders(tx, ty, 0.72, colliders, map.bounds)) continue;
        if (isPointInPool(floor, tx, ty)) continue;
        // Stay clear of spawn/elevator/portals
        if (Math.hypot(tx - map.spawnPos.x, ty - map.spawnPos.y) < 2.2) continue;
        let nearSpecial = false;
        for (const f of map.furniture) {
          if (
            (f.spriteKey === 'elevator' ||
              f.spriteKey === 'portal_mat_out' ||
              f.spriteKey === 'yard_gate' ||
              f.spriteKey === 'yard_east_gate' ||
              f.spriteKey === 'lake_west_gate') &&
            Math.hypot(tx - f.x, ty - f.y) < 2.5
          ) {
            nearSpecial = true;
            break;
          }
        }
        if (nearSpecial) continue;
        if (result.some((d) => d.floor === floor && Math.hypot(tx - d.x, ty - d.y) < 2.3)) continue;
        picked = { x: tx, y: ty };
        break;
      }
      if (!picked) continue;
      const pool = floorPools[String(floor)] ?? floorPools['1'];
      const propId = pool[Math.floor(Math.random() * pool.length)];
      const def = HS_PROPS.find((p) => p.id === propId) ?? HS_PROPS[0];
      result.push({
        id: `hs_decoy_${idx}_${Math.random().toString(36).slice(2, 6)}`,
        propType: def.id,
        floor,
        x: picked.x,
        y: picked.y,
        flipX: Math.random() < 0.5,
        label: getHsPropLabel(def),
      });
    }
    return result;
  }

  private teleportLocalNearSpot(floor: FloorId, x: number, y: number): void {
    const map = getFloorMap(floor);
    const colliders = getFloorColliders(floor, isChristmasActive(this.world.christmasMode), this.isNewYearThemeActive());
    let tx = map.spawnPos.x;
    let ty = map.spawnPos.y;
    const offsets: [number, number][] = [
      [0, 1.4],
      [1.4, 0],
      [-1.4, 0],
      [0, -1.4],
      [1.2, 1.2],
      [-1.2, 1.2],
      [1.2, -1.2],
      [-1.2, -1.2],
      [0, 2.1],
      [2.1, 0],
      [-2.1, 0],
    ];
    for (const [ox, oy] of offsets) {
      if (!pointInColliders(x + ox, y + oy, PLAYER_RADIUS, colliders, map.bounds)) {
        tx = x + ox;
        ty = y + oy;
        break;
      }
    }
    this.localPlayer.floor = floor;
    this.network.publishLiteSnapshot();
    this.localPlayer.x = tx;
    this.localPlayer.y = ty;
    this.localPlayer.pose = 'idle';
    this.localPlayer.seatId = null;
    this.localPlayer.inBath = false;
    this.localPlayer.inPool = isPointInPool(floor, tx, ty);
    if (floor !== 4 && this.localPlayer.wearingBathrobe) {
      this.localPlayer.costume = this.preBathrobeCostume ?? 'casual_hoodie';
      this.localPlayer.wearingBathrobe = false;
      this.preBathrobeCostume = null;
    }
    this.clickTarget = null;
    this.renderer.snapCameraTo(this.localPlayer, window.innerWidth, window.innerHeight);
    this.hud.updateFloor(this.localPlayer.floor, this.network.status);
    this.hud.updateTimeBadge(this.world.timeOfDay, this.world.autoTimeOfDay, this.localPlayer.floor);
  }

  private update(dt: number, timeSec: number): void {
    const viewFloor = this.hideSeek?.getViewFloor() ?? this.localPlayer.floor;
    this.renderer.updateLighting(dt, viewFloor, this.world.timeOfDay);
    this.updateElevatorAnim(dt);
    this.hideSeek?.update(dt);
    if (this.isElevatorBusy()) {
      return;
    }

    const moveLocked = Boolean(this.hideSeek?.isMovementLocked());
    let sx = moveLocked ? 0 : this.joyVec.x;
    let sy = moveLocked ? 0 : this.joyVec.y;
    if (!moveLocked && !this.anyModalOpen() && !this.hud.isChatFocused()) {
      if (this.keys.has('w') || this.keys.has('arrowup')) sy -= 1;
      if (this.keys.has('s') || this.keys.has('arrowdown')) sy += 1;
      if (this.keys.has('a') || this.keys.has('arrowleft')) sx -= 1;
      if (this.keys.has('d') || this.keys.has('arrowright')) sx += 1;
    }
    if (moveLocked) {
      this.clickTarget = null;
    }

    const hasManualInput = Math.hypot(sx, sy) > 0.12;
    const moveSpeed = PLAYER_SPEED * (this.hideSeek?.getSpeedMultiplier() ?? 1);
    const map = getFloorMap(this.localPlayer.floor);
    const xmasActive = isChristmasActive(this.world.christmasMode);
    const colliders = getFloorColliders(this.localPlayer.floor, xmasActive, this.isNewYearThemeActive());

    if (hasManualInput) {
      if (this.followingPartner) {
        this.setFollowingPartner(false, 'manual');
      }
      if (this.localPlayer.seatId) {
        this.standUpIfSeated();
        return;
      }
      const is3dActive = this.viewMode === '3d' && Boolean(this.renderer3d?.isActive());
      const delta =
        is3dActive && this.renderer3d
          ? this.renderer3d.screenDirToTileDelta(sx, sy)
          : screenDirToTileDelta(sx, sy);
      const nextX = this.localPlayer.x + delta.x * moveSpeed * dt;
      const nextY = this.localPlayer.y + delta.y * moveSpeed * dt;
      const resolved = resolveSlideMovement(
        this.localPlayer.x,
        this.localPlayer.y,
        nextX,
        nextY,
        PLAYER_RADIUS,
        colliders,
        map.bounds
      );
      this.localPlayer.x = resolved.x;
      this.localPlayer.y = resolved.y;
      this.localPlayer.dir = is3dActive
        ? tileVecToDir8(delta.x, delta.y, this.localPlayer.dir)
        : screenVecToDir8(sx, sy, this.localPlayer.dir);
      this.localPlayer.pose = 'walk';
      this.localPlayer.walkPhase = (this.localPlayer.walkPhase + dt * 7.5) % 4;
    } else if (this.followingPartner && this.remotePlayer && this.network.isConnected() && !this.localPlayer.seatId) {
      // Cross-floor automatic follow via villa elevator!
      if (this.localPlayer.floor !== this.remotePlayer.floor) {
        this.startElevatorTravel(this.remotePlayer.floor);
        return;
      }
      const dx = this.remotePlayer.x - this.localPlayer.x;
      const dy = this.remotePlayer.y - this.localPlayer.y;
      const dist = Math.hypot(dx, dy);
      const stopDist = 1.3; // ~48px safe spacing so players never overlap/clip
      const isoDx = dx - dy;
      const isoDy = (dx + dy) * 0.5;
      this.localPlayer.dir = screenVecToDir8(isoDx, isoDy, this.localPlayer.dir);

      if (dist > stopDist) {
        const step = Math.min(dist - stopDist, PLAYER_SPEED * dt);
        const nextX = this.localPlayer.x + (dx / dist) * step;
        const nextY = this.localPlayer.y + (dy / dist) * step;
        const resolved = resolveSlideMovement(
          this.localPlayer.x,
          this.localPlayer.y,
          nextX,
          nextY,
          PLAYER_RADIUS,
          colliders,
          map.bounds
        );
        const moved = Math.hypot(resolved.x - this.localPlayer.x, resolved.y - this.localPlayer.y);
        this.localPlayer.x = resolved.x;
        this.localPlayer.y = resolved.y;
        if (moved > 0.004) {
          this.localPlayer.pose = 'walk';
          this.localPlayer.workoutUntil = 0;
          this.localPlayer.walkPhase = (this.localPlayer.walkPhase + dt * 7.5) % 4;
        } else {
          this.localPlayer.pose = 'idle';
        }
      } else {
        this.localPlayer.pose = 'idle';
      }
    } else if (this.clickTarget && !this.localPlayer.seatId) {
      const dx = this.clickTarget.x - this.localPlayer.x;
      const dy = this.clickTarget.y - this.localPlayer.y;
      const dist = Math.hypot(dx, dy);
      const stopDist = this.clickTarget.autoInteractId ? 2.1 : 0.18;
      if (dist <= stopDist) {
        const autoId = this.clickTarget.autoInteractId;
        this.clickTarget = null;
        this.localPlayer.pose = 'idle';
        if (autoId) {
          const furn = map.furniture.find((f) => f.id === autoId);
          if (furn) this.interactWith(furn);
        }
      } else {
        const step = Math.min(dist, moveSpeed * dt);
        const nextX = this.localPlayer.x + (dx / dist) * step;
        const nextY = this.localPlayer.y + (dy / dist) * step;
        const resolved = resolveSlideMovement(
          this.localPlayer.x,
          this.localPlayer.y,
          nextX,
          nextY,
          PLAYER_RADIUS,
          colliders,
          map.bounds
        );
        const moved = Math.hypot(resolved.x - this.localPlayer.x, resolved.y - this.localPlayer.y);
        if (moved < 0.005) {
          this.clickTarget = null;
          this.localPlayer.pose = 'idle';
        } else {
          this.localPlayer.x = resolved.x;
          this.localPlayer.y = resolved.y;
          const isoDx = dx - dy;
          const isoDy = (dx + dy) * 0.5;
          this.localPlayer.dir = screenVecToDir8(isoDx, isoDy, this.localPlayer.dir);
          this.localPlayer.pose = 'walk';
          this.localPlayer.workoutUntil = 0;
          this.localPlayer.walkPhase = (this.localPlayer.walkPhase + dt * 7.5) % 4;
        }
      }
    } else if (!this.localPlayer.seatId) {
      this.localPlayer.pose = 'idle';
    }

    // Automatically detect walking into / out of the 4F rooftop swimming pool!
    if (this.localPlayer.floor === 4 && !this.localPlayer.seatId) {
      const nowInPool = isPointInPool(4, this.localPlayer.x, this.localPlayer.y);
      if (nowInPool !== Boolean(this.localPlayer.inPool)) {
        this.localPlayer.inPool = nowInPool;
        this.audio.playWaterSplash(nowInPool);
        if (nowInPool) {
          this.renderer.spawnBurst(this.localPlayer.x, this.localPlayer.y, 'sparkle', 6);
          this.toast(`🏊 ${HUD_TEXT.poolEnter()}`);
        } else {
          this.toast(`🧖 ${HUD_TEXT.poolExit()}`);
        }
        this.syncPlayerNow(true);
      }
    } else if (this.localPlayer.inPool) {
      this.localPlayer.inPool = false;
    }

    if (this.remotePlayer && this.remoteTarget) {
      const k = 1 - Math.exp(-12 * dt);
      this.remotePlayer.x += (this.remoteTarget.x - this.remotePlayer.x) * k;
      this.remotePlayer.y += (this.remoteTarget.y - this.remotePlayer.y) * k;
      if (this.remotePlayer.pose === 'walk') {
        this.remotePlayer.walkPhase = (this.remotePlayer.walkPhase + dt * 7.5) % 4;
      }
    }

    let nearest: FurnitureInstance | null = null;
    let bestScore = Infinity;
    for (const f of map.furniture) {
      if (!f.interaction) continue;
      if (f.christmasOnly && !xmasActive) continue;
      if (f.newYearOnly && !this.isNewYearThemeActive()) continue;
      if (f.lunarFestivalOnly && !isLunarFestival(this.getActiveFestival())) continue;
      const d = Math.hypot(this.localPlayer.x - f.x, this.localPlayer.y - f.y);
      const maxR = f.interactionRadius ?? 2.6;
      if (d <= maxR) {
        // Prioritize dining_table or picnic_blanket over seats whenever carrying food!
        const score =
          this.localPlayer.heldItem !== 'none' &&
          (f.interaction === 'dining_table' || f.interaction === 'picnic_blanket')
            ? d - 1.5
            : d;
        if (score < bestScore) {
          bestScore = score;
          nearest = f;
        }
      }
    }
    this.nearestFurniture = nearest;

    const diningCtx = {
      seatedAtDining: this.isSeatedAtDiningChair(),
      hasEatableFood: this.world.tableItems.some((t) => (t.bitesLeft ?? 3) > 0),
      hasEmptyPlate: this.world.tableItems.some((t) => (t.bitesLeft ?? 3) === 0),
      sleepingInBed: this.localPlayer.pose === 'sleep',
      blanketCovered: this.localPlayer.blanketCovered !== false,
      nearXmasTree: nearest?.interaction === 'xmas_tree',
      nearGymMemory:
        !this.hideSeek?.isActive() &&
        this.localPlayer.floor === 4 &&
        (nearest?.interaction === 'gym_hydrate' || nearest?.interaction === 'gym_yoga'),
      inYardSate: !this.hideSeek?.isActive() && this.localPlayer.floor === 'yard',
      inRoadZone: !this.hideSeek?.isActive() && this.localPlayer.floor === 'road',
    };

    const isMobileUi = document.body.classList.contains('mobile-mode') || window.innerWidth < 768;
    const keySuffix = isMobileUi ? '' : ' (E)';

    const pig = this.world.piglet;
    const nearSniff =
      pig.sniffSpot?.active &&
      pig.sniffSpot.floor === this.localPlayer.floor &&
      Math.hypot(this.localPlayer.x - pig.sniffSpot.x, this.localPlayer.y - pig.sniffSpot.y) <= 2.6;
    const nearPig =
      pig.floor === this.localPlayer.floor &&
      Math.hypot(this.localPlayer.x - pig.x, this.localPlayer.y - pig.y) <= 2.5;

    const hsActionLabel = this.hideSeek?.getActionLabel(keySuffix);
    if (hsActionLabel) {
      this.hud.updateActionButton(hsActionLabel, this.localPlayer.heldItem, diningCtx);
    } else if (this.localPlayer.seatId) {
      const label = this.localPlayer.pose === 'sleep' ? `🛏️ 起床${keySuffix}` : `🛋️ 起身${keySuffix}`;
      this.hud.updateActionButton(label, this.localPlayer.heldItem, diningCtx);
    } else if (nearSniff) {
      this.hud.updateActionButton(`⛏️ 挖掘小猪宝藏${keySuffix}`, this.localPlayer.heldItem, diningCtx);
    } else if (nearest?.interaction === 'game_npc' && nearest.gameNpcId) {
      const entry = GAME_HALL_BY_ID[nearest.gameNpcId as GameHallLaunchId];
      const lbl = entry
        ? `🎮 ${tx('进入', 'Masuk')} · ${entry.name()}${keySuffix}`
        : `🎮 ${tx('进入游戏', 'Masuk')}${keySuffix}`;
      this.hud.updateActionButton(lbl, this.localPlayer.heldItem, diningCtx);
    } else if (nearest) {
      const short = nearest.label.split('（')[0];
      this.hud.updateActionButton(`✨ ${short}${keySuffix}`, this.localPlayer.heldItem, diningCtx);
    } else if (nearPig) {
      this.hud.updateActionButton(`🐷 ${pig.name}${keySuffix}`, this.localPlayer.heldItem, diningCtx);
    } else {
      this.hud.updateActionButton(`✨ 交互${keySuffix}`, this.localPlayer.heldItem, diningCtx);
    }

    this.updatePigletAi(dt);
    if (!this.hideSeek?.isSpectating()) {
      this.renderer.updateCamera(this.localPlayer, dt, window.innerWidth, window.innerHeight);
    }
    this.syncBedsideDreamPrompt();
    this.updatePartnerEdgeIndicator();
    const activePlayers =
      this.remotePlayer && !this.hideSeek?.shouldMaskRemote()
        ? [this.localPlayer, this.remotePlayer]
        : [this.localPlayer];
    this.renderer.updateParticles(
      dt,
      timeSec,
      activePlayers,
      viewFloor,
      Boolean(this.world.xmasTreeMusicPlaying)
    );

    const now = performance.now();
    const PLAYER_SYNC_INTERVAL_MS = 100;
    if (this.network.isConnected() && now - this.lastNetSyncAt >= PLAYER_SYNC_INTERVAL_MS) {
      const sig = this.getPlayerSyncSignature();
      if (sig !== this.lastSentPlayerSig) {
        this.lastNetSyncAt = now;
        this.syncPlayerNow();
      }
    }
  }

  private isPlayerLyingOnBedroomBed(p: PlayerState | null): boolean {
    if (!p) return false;
    return (
      p.floor === 2 &&
      p.pose === 'sleep' &&
      (p.seatId === 'f2_bed_left' || p.seatId === 'f2_bed_right')
    );
  }

  private syncBedsideDreamPrompt(): void {
    if (!this.dreamWorld) return;
    const localOnBed = this.isPlayerLyingOnBedroomBed(this.localPlayer);
    const isOnlineWithPeer = this.network.isConnected() && Boolean(this.remotePlayer);
    const partnerOnBed = isOnlineWithPeer ? this.isPlayerLyingOnBedroomBed(this.remotePlayer) : true;
    const modalBlocking =
      this.miniGames.openState ||
      this.featureModals.openState ||
      this.hud.roomModalOpen ||
      Boolean(this.diningView?.openState) ||
      Boolean(this.windowView?.isOpen) ||
      Boolean(this.hideSeek?.modalOpen) ||
      Boolean(this.wordSync?.openState) ||
      Boolean(this.partyGames?.openState);

    const eligible = localOnBed && partnerOnBed && !modalBlocking && !this.isElevatorBusy();
    let sx = window.innerWidth * 0.5;
    let sy = window.innerHeight * 0.34;
    if (eligible) {
      if (this.viewMode === '3d' && this.renderer3d?.isActive()) {
        const proj = this.renderer3d.worldToScreen(4.65, 10.1, 2.05);
        sx = proj.inFront ? proj.x : window.innerWidth * 0.5;
        sy = proj.inFront ? proj.y : window.innerHeight * 0.34;
      } else {
        const bedIso = tileToIso(4.85, 10.85);
        sx = window.innerWidth * 0.5 + (bedIso.x - 14 - this.renderer.camX) * this.renderer.zoom;
        sy = window.innerHeight * 0.5 + (bedIso.y - 122 - this.renderer.camY) * this.renderer.zoom;
      }
    }

    this.dreamWorld.updateBedsidePrompt({
      eligibleToDream: eligible,
      localSleepingOnBed: localOnBed,
      screenX: sx,
      screenY: sy,
      hudHidden: this.hud.hudHidden,
    });
  }

  private loop(nowMs: number): void {
    if (this.dreamWorld?.isActive()) {
      this.lastTimeMs = nowMs;
      requestAnimationFrame((t) => this.loop(t));
      return;
    }
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastTimeMs) / 1000));
    this.lastTimeMs = nowMs;
    const timeSec = nowMs / 1000;

    this.update(dt, timeSec);
    if (this.viewMode === '3d' && this.renderer3d?.isActive()) {
      const el3d = this.renderer3d.getCanvas().parentElement;
      if (el3d) {
        if (this.renderer.fadeAlpha > 0.002) {
          const fade = Math.max(0, Math.min(1, 1 - this.renderer.fadeAlpha));
          el3d.style.opacity = fade.toFixed(3);
        } else if (el3d.style.opacity !== '') {
          el3d.style.opacity = '';
        }
      }
      this.renderer3d.syncState(this.build3DFrameState(timeSec));
      requestAnimationFrame((t) => this.loop(t));
      return;
    }

    const viewFloor = this.hideSeek?.getViewFloor() ?? this.localPlayer.floor;
    const remoteProp = this.hideSeek?.getRemotePropState() ?? null;
    const remoteForRender = this.hideSeek?.shouldMaskRemote()
      ? null
      : remoteProp && this.remotePlayer
        ? { ...this.remotePlayer, floor: remoteProp.floor, x: remoteProp.x, y: remoteProp.y }
        : this.remotePlayer;
    this.renderer.render(
      this.ctx,
      window.innerWidth,
      window.innerHeight,
      timeSec,
      viewFloor,
      this.localPlayer,
      remoteForRender,
      this.world,
      this.localPlayer.seatId || this.hideSeek?.isSpectating() ? null : this.nearestFurniture,
      {
        localPropType: this.hideSeek?.getLocalPropType() ?? null,
        localPropFlip: this.hideSeek?.getLocalPropFlip() ?? false,
        localHideLabel: this.hideSeek?.shouldHideLocalLabel() ?? false,
        localPropGlint: Boolean(this.hideSeek?.isLocalHider() && this.hideSeek?.isPropGlinting()),
        remotePropType: remoteProp?.propType ?? null,
        remotePropFlip: Boolean(remoteProp?.propFlip),
        remoteHideLabel: Boolean(remoteProp?.propType),
        remotePropGlint: Boolean(!this.hideSeek?.isLocalHider() && this.hideSeek?.isPropGlinting()),
        decoys: this.hideSeek?.getDecoys() ?? [],
        verifiedFurnitureIds: this.hideSeek?.getVerifiedFurnitureIds(),
        hoveredFurnitureId: this.hoveredGameNpcId,
        isMobileUi: document.body.classList.contains('mobile-mode') || window.innerWidth < 768,
        newYearActive: this.isNewYearThemeActive(),
        activeFestival: this.getActiveFestival(),
        newYearWishCount: this.newYearWishes.length,
      }
    );

    requestAnimationFrame((t) => this.loop(t));
  }

  private updatePigletState(patch: Partial<PigletState>, saveToCloud = false, reliable = true): void {
    this.world.piglet = {
      ...this.world.piglet,
      ...patch,
      lastUpdatedAt: Date.now(),
    };
    if (saveToCloud) {
      this.persistLocalSave();
    }
    this.network.send({ type: 'PIGLET_UPDATE', piglet: this.world.piglet }, { reliable });
  }

  private feedPiglet(foodId: 'carrot' | 'apple' | 'cake' | 'sweet_potato'): void {
    const def = PIG_FEED_OPTIONS.find((f) => f.id === foodId) ?? PIG_FEED_OPTIONS[0];
    const pig = this.world.piglet;
    const nextHunger = Math.min(100, pig.hunger + def.hungerGain);
    const nextAffection = Math.min(1000, pig.affection + def.affectionGain);
    const prevLv = getPigAffectionLevel(pig.affection);
    const nextLv = getPigAffectionLevel(nextAffection);

    this.audio.playPigOink(true);
    if (pig.floor === this.localPlayer.floor) {
      this.renderer.spawnBurst(pig.x, pig.y, 'heart', 6);
      this.renderer.spawnBurst(pig.x, pig.y, 'sparkle', 6);
    }
    this.updatePigletState(
      {
        hunger: nextHunger,
        affection: nextAffection,
        pose: 'eat',
        poseUntil: Date.now() + 2600,
        bubbleText: def.reaction,
        bubbleUntil: Date.now() + 3600,
      },
      true
    );
    this.toast(
      nextLv > prevLv
        ? `🎉 投喂${def.name}成功！与「${pig.name}」的亲密度升到 Lv.${nextLv} ❤️`
        : `${def.icon} 投喂了${def.name}，「${pig.name}」开心得拱食转圈～`
    );
  }

  private petPiglet(): void {
    const now = Date.now();
    if (now - this.lastPigPetActionAt < 1200) return;
    this.lastPigPetActionAt = now;
    const pig = this.world.piglet;
    const nextAffection = Math.min(1000, pig.affection + 10);
    this.audio.playPigOink(true);
    if (pig.floor === this.localPlayer.floor) {
      this.renderer.spawnBurst(pig.x, pig.y, 'heart', 8);
    }
    this.updatePigletState(
      {
        affection: nextAffection,
        pose: 'roll',
        poseUntil: Date.now() + 2600,
        bubbleText: '哼哼~ 挠肚皮好舒服呀 🐷💕',
        bubbleUntil: Date.now() + 3600,
      },
      true
    );
  }

  private bathePiglet(): void {
    const pig = this.world.piglet;
    const wasDirty = pig.dirty;
    const nextAffection = Math.min(1000, pig.affection + (wasDirty ? 16 : 8));
    this.audio.playPigBathBubbles();
    if (pig.floor === this.localPlayer.floor) {
      this.renderer.spawnBurst(pig.x, pig.y, 'sparkle', 10);
      this.renderer.spawnBurst(pig.x, pig.y, 'heart', 5);
    }
    this.updatePigletState(
      {
        dirty: false,
        affection: nextAffection,
        pose: 'bath',
        poseUntil: Date.now() + 2600,
        bubbleText: wasDirty ? '洗香香变回粉嫩小猪啦 🫧✨' : '泡泡浴真舒服，哼唧～ 🫧',
        bubbleUntil: Date.now() + 3600,
      },
      true
    );
    this.toast(wasDirty ? `🫧 洗掉了泥巴，「${pig.name}」又变回粉嫩小香猪啦！` : `🫧 给「${pig.name}」洗了个香喷喷的泡泡浴！`);
  }

  private spawnPigSniffSpot(floor: FloorId): void {
    const pig = this.world.piglet;
    const map = getFloorMap(floor);
    const sx = Math.max(map.bounds.minX + 1.2, Math.min(map.bounds.maxX - 1.2, pig.x + (Math.random() - 0.5) * 3.0));
    const sy = Math.max(map.bounds.minY + 1.2, Math.min(map.bounds.maxY - 1.2, pig.y + (Math.random() - 0.5) * 3.0));
    this.audio.playPigOink(false);
    this.updatePigletState(
      {
        pose: 'sniff',
        poseUntil: Date.now() + 4000,
        sniffSpot: { floor, x: sx, y: sy, active: true },
        bubbleText: '鼻子嗅到地里有宝贝！👃❗',
        bubbleUntil: Date.now() + 4200,
      },
      false
    );
    this.toast(`👃 「${pig.name}」在${formatFloorCode(floor)}嗅到了可疑土堆！走近按 E 或点击土堆挖掘宝藏吧～`);
  }

  private digPigletTreasure(): void {
    const pig = this.world.piglet;
    if (!pig.sniffSpot?.active) return;
    const spot = pig.sniffSpot;
    const picked = PIG_TREASURES[Math.floor(Math.random() * PIG_TREASURES.length)];
    const nextTreasures = {
      ...pig.treasures,
      [picked.id]: (pig.treasures[picked.id] ?? 0) + 1,
    };
    const nextAffection = Math.min(1000, pig.affection + 18);
    this.audio.playCelebration();
    if (this.localPlayer.floor === spot.floor) {
      this.renderer.spawnBurst(spot.x, spot.y, 'confetti', 16);
      this.renderer.spawnBurst(spot.x, spot.y, 'star', 8);
    }
    this.updatePigletState(
      {
        sniffSpot: null,
        treasures: nextTreasures,
        affection: nextAffection,
        pose: 'roll',
        poseUntil: Date.now() + 2000,
        bubbleText: `挖到 ${picked.icon} ${picked.name} 啦！`,
        bubbleUntil: Date.now() + 4000,
      },
      true
    );
    this.broadcastSystemNotice(`🐷 ${this.localPlayer.name} 和「${pig.name}」一起挖出了 ${picked.icon}【${picked.name}】，已收录进小猪寻宝图鉴！`);
    this.toast(`🎉 挖到了 ${picked.icon} ${picked.name}（${picked.rarity}）！已收录进小猪寻宝图鉴～`);
  }

  private isPigletNightHours(): boolean {
    if (this.world.timeOfDay === 'night') return true;
    const now = new Date();
    const h = now.getHours();
    const m = now.getMinutes();
    return h >= 22 || h < 6 || (h === 6 && m <= 30);
  }

  private togglePigletSleep(): void {
    const pig = this.world.piglet;
    const now = Date.now();
    if (pig.isSleeping) {
      this.pigAutoSleptNight = true;
      this.audio.playPigOink(true);
      this.updatePigletState(
        {
          isSleeping: false,
          hasBlanket: false,
          pose: 'idle',
          poseUntil: 0,
          bubbleText: '伸个大懒腰～早安！☀️🐷',
          bubbleUntil: now + 3400,
        },
        true
      );
      this.toast(`☀️ 轻声唤醒了「${pig.name}」，它伸了个懒腰继续溜达啦～`);
      return;
    }

    const sleepWithPlayerOnBed = this.localPlayer.pose === 'sleep' && this.localPlayer.floor === 2;
    const target: 'pen' | 'bedside' = sleepWithPlayerOnBed ? 'bedside' : 'pen';
    this.audio.playPigOink(false);
    this.updatePigletState(
      {
        isSleeping: true,
        followingPlayer: false,
        sleepTarget: target,
        pose: 'walk',
        poseUntil: 0,
        bubbleText: target === 'bedside' ? '跑去主卧床边陪你睡觉啦～ 🛏️💤' : '回暖木小猪窝睡觉觉啦～ 🌙💤',
        bubbleUntil: now + 3600,
      },
      true
    );
    this.toast(
      target === 'bedside'
        ? `😴 「${pig.name}」正跑去 2F 主卧双人床边蜷缩陪睡～`
        : `😴 「${pig.name}」正走回 1F 小猪窝准备睡觉～`
    );
  }

  private togglePigletBlanket(): void {
    const pig = this.world.piglet;
    if (!pig.isSleeping && pig.pose !== 'sleep') {
      this.toast('🐷 先哄小猪睡着，再给它盖上格子小毛毯哦～');
      return;
    }
    const next = !pig.hasBlanket;
    this.audio.playPop(next ? 620 : 500);
    if (pig.floor === this.localPlayer.floor) {
      this.renderer.spawnBurst(pig.x, pig.y, 'heart', 4);
    }
    this.updatePigletState(
      {
        hasBlanket: next,
        bubbleText: next ? '盖上暖呼呼的格子小毛毯啦 🧸💤' : '掀开小毛毯透透气～',
        bubbleUntil: Date.now() + 3400,
      },
      true
    );
    this.toast(next ? `🧸 已给「${pig.name}」盖上暖绒格子小毛毯～` : `🧸 已帮「${pig.name}」掀开小毛毯`);
  }

  private triggerPigletDreamTap(): void {
    const now = Date.now();
    if (now - this.lastPigPetActionAt < 1200) return;
    this.lastPigPetActionAt = now;
    const pig = this.world.piglet;
    const dreamLine = pickRandomPigDreamLine();
    this.audio.playPigOink(false);
    if (pig.floor === this.localPlayer.floor) {
      this.renderer.spawnBurst(pig.x, pig.y, 'heart', 4);
    }
    this.updatePigletState(
      {
        bubbleText: dreamLine,
        bubbleUntil: now + 4200,
      },
      false,
      true
    );
  }

  private updatePigletAi(dt: number): void {
    const pig = this.world.piglet;
    const role = this.network.getRole();

    // Guest smoothly interpolates toward authoritative host piglet position
    if (role === 'guest') {
      if (this.pigTargetPos) {
        const k = 1 - Math.exp(-10 * dt);
        pig.x += (this.pigTargetPos.x - pig.x) * k;
        pig.y += (this.pigTargetPos.y - pig.y) * k;
      }
      return;
    }

    const now = Date.now();
    // Temporary animation poses (eat, roll, bath, sniff, short daytime nap) hold until poseUntil
    if (
      pig.poseUntil > now &&
      (pig.pose === 'eat' || pig.pose === 'roll' || pig.pose === 'bath' || pig.pose === 'sniff' || (!pig.isSleeping && pig.pose === 'sleep'))
    ) {
      return;
    }

    let moved = false;
    let stateChanged = false;
    const nightTime = this.isPigletNightHours();
    if (!nightTime) {
      this.pigAutoSleptNight = false;
    }

    if (!pig.followingPlayer && !pig.isSleeping && nightTime && !this.pigAutoSleptNight) {
      pig.isSleeping = true;
      pig.sleepTarget = 'pen';
      this.pigAutoSleptNight = true;
      stateChanged = true;
    }

    if (pig.followingPlayer && !this.hideSeek?.isActive()) {
      // Cross-floor / cross-area following behind local player
      if (pig.floor !== this.localPlayer.floor) {
        pig.floor = this.localPlayer.floor;
        pig.x = this.localPlayer.x - 1.1;
        pig.y = this.localPlayer.y - 0.6;
        stateChanged = true;
      }
      const dx = this.localPlayer.x - pig.x;
      const dy = this.localPlayer.y - pig.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 1.45) {
        const spd = 3.6;
        const step = Math.min(dist - 1.35, spd * dt);
        pig.x += (dx / dist) * step;
        pig.y += (dy / dist) * step;
        pig.dir = dx - dy >= 0 ? 'right' : 'left';
        pig.pose = 'walk';
        moved = true;
      } else if (pig.pose !== 'idle') {
        pig.pose = 'idle';
        stateChanged = true;
      }

      // Outdoor mud play & truffle sniffing when following in yard or lake!
      if ((pig.floor === 'yard' || pig.floor === 'lake') && !pig.sniffSpot?.active) {
        this.pigSniffCooldown -= dt;
        if (this.pigSniffCooldown <= 0) {
          this.pigSniffCooldown = 18 + Math.random() * 14;
          if (!pig.dirty && Math.random() < 0.45) {
            pig.dirty = true;
            pig.bubbleText = '泥坑真好玩，变成小花猪啦 💩';
            pig.bubbleUntil = now + 3500;
            this.persistLocalSave();
            stateChanged = true;
          }
          this.spawnPigSniffSpot(pig.floor);
          return;
        }
      }
    } else if (pig.isSleeping) {
      // Sleep mode: walk to 1F cozy wooden pen OR 2F master bed bedside rug, then curl up!
      const targetFloor: FloorId = pig.sleepTarget === 'bedside' ? 2 : 1;
      const penX = pig.sleepTarget === 'bedside' ? 11.4 : 19.0;
      const penY = pig.sleepTarget === 'bedside' ? 8.6 : 18.0;
      if (pig.floor !== targetFloor) {
        pig.floor = targetFloor;
        pig.x = penX - 1.0;
        pig.y = penY + 0.5;
        stateChanged = true;
      }
      const dx = penX - pig.x;
      const dy = penY - pig.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.25) {
        const step = Math.min(dist, 2.2 * dt);
        pig.x += (dx / dist) * step;
        pig.y += (dy / dist) * step;
        pig.dir = dx - dy >= 0 ? 'right' : 'left';
        pig.pose = 'walk';
        moved = true;
      } else if (pig.pose !== 'sleep') {
        pig.pose = 'sleep';
        pig.dir = 'left';
        stateChanged = true;
      }
    } else {
      // Daytime / Dusk leisurely stroll around 1F living room (occasionally taking a short nap or visiting the orange cat!)
      this.pigDayNapCooldown -= dt;
      if (this.pigDayNapCooldown <= 0) {
        this.pigDayNapCooldown = 55 + Math.random() * 30;
        if (Math.random() < 0.35) {
          pig.pose = 'sleep';
          pig.poseUntil = now + 9000;
          pig.bubbleText = '晒得暖洋洋的，打个小盹~ ☀️💤';
          pig.bubbleUntil = now + 4000;
          stateChanged = true;
        }
      }
      if (pig.floor !== 1 && pig.floor !== 'yard') {
        pig.floor = 1;
        pig.x = 18.7;
        pig.y = 17.8;
        stateChanged = true;
      }
      if (!this.pigWanderGoal || this.pigWanderGoal.floor !== pig.floor) {
        this.pigWanderCooldown -= dt;
        if (this.pigWanderCooldown <= 0) {
          this.pigWanderCooldown = 4.5 + Math.random() * 5.0;
          if (pig.floor === 1 && Math.random() < 0.3) {
            // Visit the 1F window orange cat!
            this.pigWanderGoal = { floor: 1, x: 18.4, y: 5.2 };
          } else if (pig.floor === 1) {
            this.pigWanderGoal = {
              floor: 1,
              x: 15.2 + Math.random() * 4.5,
              y: 12.2 + Math.random() * 6.0,
            };
          } else {
            this.pigWanderGoal = {
              floor: 'yard',
              x: 7.5 + Math.random() * 6.5,
              y: 9.0 + Math.random() * 7.0,
            };
          }
        } else if (pig.pose !== 'idle') {
          pig.pose = 'idle';
          stateChanged = true;
        }
      } else {
        const dx = this.pigWanderGoal.x - pig.x;
        const dy = this.pigWanderGoal.y - pig.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 0.22) {
          const step = Math.min(dist, 1.85 * dt);
          pig.x += (dx / dist) * step;
          pig.y += (dy / dist) * step;
          pig.dir = dx - dy >= 0 ? 'right' : 'left';
          pig.pose = 'walk';
          moved = true;
        } else {
          // Arrived at goal -> check if near orange cat for adorable贴贴!
          if (pig.floor === 1 && Math.hypot(pig.x - 19.3, pig.y - 4.3) < 2.2) {
            pig.bubbleText = '蹭蹭小橘猫贴贴~ 🐱🐷';
            pig.bubbleUntil = now + 3400;
            this.audio.playPigOink(false);
          }
          this.pigWanderGoal = null;
          pig.pose = 'idle';
          stateChanged = true;
        }
      }
    }

    const perfNow = performance.now();
    if (
      this.network.isConnected() &&
      (stateChanged || (moved && perfNow - this.lastPigNetSyncAt > 140))
    ) {
      this.lastPigNetSyncAt = perfNow;
      this.network.send({ type: 'PIGLET_UPDATE', piglet: this.world.piglet }, { reliable: stateChanged });
    }
  }

  private setChristmasTreeMusicState(playing: boolean, broadcast: boolean): void {
    this.world.xmasTreeMusicPlaying = playing;
    const running = this.audio.setChristmasTreeMusic(playing);
    this.hud.updateXmasMusicBanner(playing, playing && !running);
    if (playing && this.localPlayer.floor === 1) {
      this.renderer.spawnBurst(16.8, 7.4, 'star', 8);
    }
    if (broadcast) {
      this.network.send({
        type: 'XMAS_MUSIC_UPDATE',
        playing,
        byName: this.localPlayer.name,
      });
      this.toast(
        playing
          ? '🎄 已点亮圣诞树八音盒：《We Wish You a Merry Christmas》'
          : '🎄 已暂停圣诞树八音盒旋律'
      );
    }
  }

  private syncRemoteXmasTreeMusic(playing: boolean, byName?: string): void {
    this.world.xmasTreeMusicPlaying = playing;
    const running = this.audio.setChristmasTreeMusic(playing);
    this.hud.updateXmasMusicBanner(playing, playing && !running);
    if (playing && this.localPlayer.floor === 1) {
      this.renderer.spawnBurst(16.8, 7.4, 'star', 8);
    }
    if (byName) {
      this.toast(
        playing
          ? `🎄 ${byName} 点亮了圣诞树八音盒：《We Wish You a Merry Christmas》`
          : `🎄 ${byName} 暂停了圣诞树八音盒`
      );
    }
  }

  private toggleBlanketCovered(): void {
    if (this.localPlayer.pose !== 'sleep') return;
    const next = this.localPlayer.blanketCovered === false;
    this.localPlayer.blanketCovered = next;
    this.audio.playPop(next ? 640 : 520);
    this.syncPlayerNow(true);
    this.toast(next ? '🛌 已盖好暖呼呼的格子被子～' : '🛌 已掀开被子透透气～');
  }

  private toggleFollowPartner(): void {
    if (this.hideSeek?.isActive()) {
      this.toast('🙈 捉迷藏期间已暂停跟随伙伴');
      return;
    }
    this.setFollowingPartner(!this.followingPartner, 'toggle');
  }

  private setFollowingPartner(enabled: boolean, reason?: 'toggle' | 'manual'): void {
    const connected = this.network.isConnected() && Boolean(this.remotePlayer);
    if (enabled && !connected) {
      this.toast('请先等待联机伙伴上线后再跟随哦～');
      return;
    }
    if (this.followingPartner === enabled) {
      this.hud.setFollowState(enabled, connected);
      return;
    }
    this.followingPartner = enabled;
    if (enabled) {
      this.standUpIfSeated();
      this.clickTarget = null;
      this.audio.playPop(680);
      this.toast(`🚶 已开启跟随「${this.remotePlayer?.name ?? '伙伴'}」，手动移动或坐下将自动取消`);
    } else if (reason === 'manual') {
      this.toast('🚶 已取消跟随，恢复自由控制');
    } else if (reason === 'toggle') {
      this.audio.playPop(480);
      this.toast('已取消跟随伙伴');
    }
    this.hud.setFollowState(enabled, connected);
  }

  private updatePartnerEdgeIndicator(): void {
    if (
      !this.remotePlayer ||
      !this.network.isConnected() ||
      this.anyModalOpen() ||
      this.hud.hudHidden ||
      this.hideSeek?.isActive()
    ) {
      this.hud.updatePartnerEdgeIndicator({ visible: false });
      return;
    }

    const viewW = window.innerWidth;
    const viewH = window.innerHeight;
    const avatarIcon = this.remotePlayer.outfit === 'milo' ? '👦' : '👧';

    // Different floor -> show indicator pointing to top-right / elevator direction with floor name!
    if (this.remotePlayer.floor !== this.localPlayer.floor) {
      const floorNames: Record<FloorId, string> = {
        0: 'B1 地下',
        1: '1F 客厅',
        2: '2F 主卧',
        3: '3F 露台',
        4: '4F 泳池',
        yard: '🌿 庭院',
        lake: '🌊 湖畔',
        road: '🛵 大道',
        gameroom: '🎮 游戏室',
      };
      this.hud.updatePartnerEdgeIndicator({
        visible: true,
        x: viewW - 74,
        y: Math.min(viewH * 0.42, 170),
        angleDeg: -35,
        avatarIcon,
        label: this.followingPartner
          ? `${floorNames[this.remotePlayer.floor]} · 跟随中`
          : `${floorNames[this.remotePlayer.floor]}`,
        following: this.followingPartner,
      });
      return;
    }

    // Same floor -> check if partner is outside visible viewport
    let sx = 0;
    let sy = 0;
    if (this.viewMode === '3d' && this.renderer3d?.isActive()) {
      const proj = this.renderer3d.worldToScreen(this.remotePlayer.x, this.remotePlayer.y, 1.3);
      sx = proj.inFront ? proj.x : viewW - proj.x;
      sy = proj.inFront ? proj.y : viewH + 120;
    } else {
      const iso = tileToIso(this.remotePlayer.x, this.remotePlayer.y);
      sx = viewW * 0.5 + (iso.x - this.renderer.camX) * this.renderer.zoom;
      sy = viewH * 0.5 + (iso.y - 34 - this.renderer.camY) * this.renderer.zoom;
    }

    const inView = sx >= 28 && sx <= viewW - 28 && sy >= 74 && sy <= viewH - 42;
    if (inView) {
      this.hud.updatePartnerEdgeIndicator({ visible: false });
      return;
    }

    const cx = viewW * 0.5;
    const cy = viewH * 0.5;
    const dx = sx - cx;
    const dy = sy - cy;
    const padX = 62;
    const padTop = 94;
    const padBottom = 82;

    const maxRx = Math.max(40, cx - padX);
    const maxRyTop = Math.max(40, cy - padTop);
    const maxRyBot = Math.max(40, viewH - padBottom - cy);
    const scaleX = dx !== 0 ? maxRx / Math.abs(dx) : Infinity;
    const scaleY = dy < 0 ? maxRyTop / Math.abs(dy) : dy > 0 ? maxRyBot / Math.abs(dy) : Infinity;
    const t = Math.min(1, scaleX, scaleY);

    const tileDist = Math.hypot(
      this.remotePlayer.x - this.localPlayer.x,
      this.remotePlayer.y - this.localPlayer.y
    );

    this.hud.updatePartnerEdgeIndicator({
      visible: true,
      x: cx + dx * t,
      y: cy + dy * t,
      angleDeg: (Math.atan2(dy, dx) * 180) / Math.PI,
      avatarIcon,
      label: this.followingPartner ? '跟随中' : `${Math.round(tileDist)}m`,
      following: this.followingPartner,
    });
  }
}

const app = new VillaApp();
void app.init();

if (
  typeof window !== 'undefined' &&
  'serviceWorker' in navigator &&
  (window.location.protocol === 'https:' ||
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1')
) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js', { scope: './' })
      .then((reg) => {
        const activateWaiting = (): void => {
          reg.waiting?.postMessage({ type: 'SKIP_WAITING' });
        };
        activateWaiting();
        reg.addEventListener('updatefound', () => {
          const nw = reg.installing;
          nw?.addEventListener('statechange', () => {
            if (nw.state === 'installed' && navigator.serviceWorker.controller) activateWaiting();
          });
        });
        let reloaded = false;
        navigator.serviceWorker.addEventListener('controllerchange', () => {
          if (reloaded) return;
          reloaded = true;
          // 新版 SW 接管后静默刷新一次，确保加载最新代码
          window.location.reload();
        });
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') {
            reg.update().catch(() => {});
          }
        });
      })
      .catch(() => {});
  });
}
