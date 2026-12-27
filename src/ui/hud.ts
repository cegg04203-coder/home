import {
  formatFloorCode,
  type CharacterId,
  type ChatMessage,
  type ConnectionStatus,
  type CostumeId,
  type EmoteId,
  type FloorId,
  type HeldItem,
  type NetworkDiagnostics,
  type TimeOfDay,
} from '../types';
import {
  DEFAULT_ROOM_CODE,
  getEffectiveRelayWsUrl,
  getEffectiveRoomCode,
  MQTT_BROKERS,
  RELAY_WS_URL,
  ROOM_PREFIX,
} from '../systems/network';
import { getCostumeDef } from '../engine/costumeBaker';
import { formatLocalClock, getTimeOfDayMeta } from '../systems/timeOfDay';
import { formatShortDate } from '../systems/calendar';
import { getFoodDef } from '../data/foodCatalog';
import type { CloudStatusSnapshot } from '../systems/cloudSave';
import {
  HUD_TEXT,
  applyLangBodyClass,
  getAppLang,
  setAppLang,
  tx,
  type AppLang,
} from '../i18n';

export interface DiningHudContext {
  seatedAtDining: boolean;
  hasEatableFood: boolean;
  hasEmptyPlate: boolean;
  sleepingInBed?: boolean;
  blanketCovered?: boolean;
  nearXmasTree?: boolean;
  nearGymMemory?: boolean;
  inYardSate?: boolean;
  inRoadZone?: boolean;
}

export interface HudCallbacks {
  onSendChat: (text: string) => void;
  onEmote: (emote: EmoteId) => void;
  onPrimaryAction: () => void;
  onEatHeldItem: () => void;
  onOpenFloorSwitcher: () => void;
  onToggleFollow: () => void;
  onEatAtTable: () => void;
  onClearEmptyPlates: () => void;
  onOpenDiningView: () => void;
  onToggleBlanket: () => void;
  onStopXmasMusic: () => void;
  onUnlockXmasMusic: () => void;
  onOpenXmasTreeModal: () => void;
  onOpenTreeDesigner: () => void;
  onOpenGymMemory?: () => void;
  onOpenWardrobe: () => void;
  onOpenEnvControl: () => void;
  onOpenCalendar: () => void;
  onOpenFeedback: () => void;
  onOpenGamesHub?: () => void;
  onOpenGameRoom?: () => void;
  onOpenSateGrill?: () => void;
  onOpenRoadZone?: () => void;
  onOpenScooterRace?: () => void;
  onOpenScooterLivery?: () => void;
  onCapturePhoto?: () => void;
  onToggleDimensionMode?: () => void;
  onSelect3DCameraMode?: (mode: 'sandbox' | 'follow') => void;
  onReset3DCamera?: () => void;
  onLangChange?: (lang: AppLang) => void;
  onChangeNickname: (name: string) => void;
  onSelectCharacter: (character: CharacterId) => void;
  onAutoPairRoom?: (customCode?: string) => void;
  onCreateRoom: (customCode?: string) => void;
  onJoinRoom: (code: string) => void;
  onRetryRoom: () => void;
  onSelectBroker: (index: number) => void;
  onSetRelayUrl?: (url: string) => void;
  getBrokerIndex: () => number;
  onDisconnectRoom: () => void;
  onExportSave: () => void;
  onImportSaveFile: (file: File) => void;
  onCopySaveCode: () => void;
  onImportSaveCode: (code: string) => void;
  onConfigureCloudSave: (enabled: boolean, secretKey: string) => void;
  onForceCloudPush: () => void;
  onForceCloudPull: () => void;
  getCloudSaveStatus: () => CloudStatusSnapshot;
  onJoystickMove: (dx: number, dy: number) => void;
  onToast: (msg: string) => void;
  getPlayerProfile: () => { name: string; outfit: CharacterId; costume: CostumeId };
  getConnectionStatus: () => ConnectionStatus;
  getNetworkDiagnostics?: () => NetworkDiagnostics;
}

export class VillaHud {
  private root: HTMLElement;
  private cb: HudCallbacks;

  private floorPillEl!: HTMLDivElement;
  private timeBtnEl!: HTMLButtonElement;
  private calBtnEl!: HTMLButtonElement;
  private dimToggleBtnEl!: HTMLButtonElement;
  private subBar3dEl!: HTMLDivElement;
  private camSandboxBtnEl!: HTMLButtonElement;
  private camFollowBtnEl!: HTMLButtonElement;
  private camResetBtnEl!: HTMLButtonElement;
  private camCollapseBtnEl!: HTMLButtonElement;
  private subBar3dCollapsed = false;
  private currentIs3D = false;
  private currentCam3DMode: 'sandbox' | 'follow' = 'sandbox';
  private connDotEl!: HTMLSpanElement;
  private connTextEl!: HTMLSpanElement;
  private followBtnEl!: HTMLButtonElement;
  private edgeIndicatorEl!: HTMLButtonElement;
  private chatBoxEl!: HTMLDivElement;
  private chatListEl!: HTMLDivElement;
  private chatInputEl!: HTMLInputElement;
  private actionBtnEl!: HTMLButtonElement;
  private diningDockEl!: HTMLDivElement;
  private eatBtnEl!: HTMLButtonElement;
  private clearPlatesBtnEl!: HTMLButtonElement;
  private fpDiningBtnEl!: HTMLButtonElement;
  private blanketToggleBtnEl!: HTMLButtonElement;
  private treeDesignDockBtnEl!: HTMLButtonElement;
  private gymMemoryDockBtnEl!: HTMLButtonElement;
  private sateYardDockBtnEl!: HTMLButtonElement;
  private roadRaceDockBtnEl!: HTMLButtonElement;
  private roadLiveryDockBtnEl!: HTMLButtonElement;
  private heldBadgeEl!: HTMLDivElement;
  private eatHeldBtnEl!: HTMLButtonElement;
  private restoreHudBtn!: HTMLButtonElement;
  private xmasMusicBannerEl!: HTMLDivElement;
  private xmasUnlockBubbleEl!: HTMLButtonElement;
  private roomModalOverlay!: HTMLDivElement;
  private roomModalCard!: HTMLDivElement;
  private netDiagEl!: HTMLDivElement;
  private netDiagToggleBtn!: HTMLButtonElement;
  private netDiagPanelEl!: HTMLDivElement;
  private netDiagExpanded = false;
  private netDiagTimer: number | null = null;

  private joyZone!: HTMLDivElement;
  private joyKnob!: HTMLDivElement;
  private joyActive = false;
  private joyPointerId = -1;

  public hudHidden = false;
  public roomModalOpen = false;
  private hideSeekMaskFloor = false;
  private hideSeekHideFollow = false;

  constructor(root: HTMLElement, cb: HudCallbacks) {
    this.root = root;
    this.cb = cb;
    applyLangBodyClass();
    this.buildDom();
    this.detectMobileMode();
    window.addEventListener('resize', () => this.detectMobileMode());
  }

  private isTextInputActive(): boolean {
    const el = document.activeElement;
    if (!(el instanceof HTMLElement)) return false;
    return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT';
  }

  private detectMobileMode(): void {
    // Do not toggle layout classes while mobile soft keyboard is active!
    if (this.isTextInputActive()) return;
    const isTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
    const isNarrow = window.innerWidth < 768;
    document.body.classList.toggle('mobile-mode', isTouch || isNarrow);
  }

  private buildDom(): void {
    this.root.innerHTML = `
      <div class="hud-top">
        <div class="hud-group hud-row-1">
          <button type="button" class="hud-pill hud-floor-btn" id="hud-floor-pill" title="点击切换楼层或前往户外区域">🏠 1F · 客厅与开放厨房</button>
          <button type="button" class="hud-btn hud-gameroom-entry-btn" id="hud-gameroom-btn" title="前往像素游乐大厅（游戏室）自由走动选游戏">🎮 ${HUD_TEXT.gameRoomBtn()}</button>
          <button type="button" class="hud-btn hud-road-entry-btn" id="hud-road-btn" title="前往椰林海滨竞速大道与车库">🛵 ${HUD_TEXT.roadBtn()}</button>
          <button type="button" class="hud-btn" id="hud-time-btn" title="点击切换自动跟随系统时间 / 手动昼夜与天气">☀️ 自动 12:00</button>
          <button type="button" class="hud-btn" id="hud-cal-btn" title="打开别墅日历与双人约定">📅 日历</button>
          <button type="button" class="hud-btn hud-dim-toggle-btn" id="hud-dimension-btn" title="一键平滑切换 2D 像素视图 / 3D HD-2D 微缩立体房间">🧊 ${HUD_TEXT.viewToggle2D3D(false)}</button>
        </div>

        <div class="hud-group hud-row-2">
          <div class="hud-pill conn-pill" id="hud-conn-pill" title="点击管理双人联机房间">
            <span class="conn-dot solo" id="hud-conn-dot"></span>
            <span class="conn-text" id="hud-conn-text">单人漫游 · 点击开启双人联机</span>
          </div>
          <button type="button" class="hud-btn follow-btn hidden" id="hud-follow-btn" title="一键跟随联机伙伴（支持跨楼层）">🚶 跟随</button>
          <button type="button" class="hud-btn accent hud-desktop-only" id="hud-room-btn">🤝 联机 / 存档</button>
          <button type="button" class="hud-btn pg-hub-entry-btn" id="hud-games-hub-btn" title="双人联机小游戏大厅（枕头大乱斗 / 捉迷藏 / 心电感应 / 小摩托冲刺 / 蓄力对波 / 九宫格盲埋雷 / 棋牌等）">🎮 ${HUD_TEXT.gamesHubBtn()}</button>
          <button type="button" class="hud-btn" id="hud-outfit-btn" title="打开衣帽间自由换装">👗 衣帽间</button>
          <button type="button" class="hud-btn" id="hud-camera-btn" title="一键拍立得抓拍">📷</button>
          <button type="button" class="hud-btn" id="hud-hide-btn" title="一键隐藏所有 HUD 纯享观景">👁️ 观景</button>
        </div>
      </div>

      <div class="hud-3d-subbar hidden" id="hud-3d-subbar">
        <div class="hud-3d-subbar-body" id="hud-3d-subbar-body">
          <button type="button" class="hud-3d-chip active" id="hud-3d-sandbox-btn" title="45° 等距微缩沙盘（支持鼠标拖拽/双指旋转与缩放）">🏰 ${HUD_TEXT.cam3dSandbox()}</button>
          <button type="button" class="hud-3d-chip" id="hud-3d-follow-btn" title="跟在小人身后漫游（适合逛游戏室和室内打卡）">🚶 ${HUD_TEXT.cam3dFollow()}</button>
          <button type="button" class="hud-3d-icon-btn" id="hud-3d-reset-btn" title="重置 3D 视角朝向">↺</button>
        </div>
        <button type="button" class="hud-3d-collapse-btn" id="hud-3d-collapse-btn" title="收起 / 展开 3D 视角子菜单">▴</button>
      </div>

      <button type="button" class="hud-restore-btn hidden" id="hud-restore-btn">✨ 恢复 HUD</button>
      <div class="net-diag-widget" id="net-diag-widget">
        <button type="button" class="net-diag-pill" id="net-diag-toggle" title="点击展开/收起 1v1 网络诊断">
          <span class="net-diag-dot off" id="net-diag-dot"></span>
          <span id="net-diag-pill-text">断开 · -- ms</span>
        </button>
        <div class="net-diag-panel hidden" id="net-diag-panel"></div>
      </div>
      <button type="button" class="partner-edge-indicator hidden" id="partner-edge-indicator" title="点击一键跟随伙伴"></button>
      <div class="xmas-music-banner hidden" id="xmas-music-banner"></div>
      <button type="button" class="xmas-unlock-bubble hidden" id="xmas-unlock-bubble"></button>

      <div class="chat-dock" id="chat-dock">
        <div class="emote-bar" id="emote-bar">
          <button type="button" class="emote-btn" data-emote="heart" title="爱心 (1)">❤️</button>
          <button type="button" class="emote-btn" data-emote="happy" title="开心 (2)">😊</button>
          <button type="button" class="emote-btn" data-emote="coffee" title="干杯 (3)">☕</button>
          <button type="button" class="emote-btn" data-emote="sleepy" title="犯困 (4)">💤</button>
          <button type="button" class="emote-btn" data-emote="music" title="哼歌 (5)">🎵</button>
        </div>

        <div class="chat-box" id="chat-box">
          <div class="chat-header" id="chat-toggle">
            <span>💬 聊天记录（头顶气泡 + 猜词判定）</span>
            <span id="chat-chevron">▾</span>
          </div>
          <div class="chat-messages" id="chat-messages"></div>
          <form class="chat-form" id="chat-form">
            <input type="text" id="chat-input" placeholder="按 Enter 聊天或输入你画我猜答案..." maxlength="80" autocomplete="off" />
            <button type="submit">发送</button>
          </form>
        </div>
      </div>

      <div class="joystick-zone" id="joystick-zone">
        <div class="joystick-knob" id="joystick-knob"></div>
      </div>

      <div class="mobile-dock-toggles" id="mobile-dock-toggles">
        <button type="button" class="mobile-circle-btn" id="mobile-chat-toggle" title="展开/收起聊天框">💬</button>
        <button type="button" class="mobile-circle-btn" id="mobile-emote-toggle" title="展开/收起快捷表情">😊</button>
      </div>

      <div class="action-dock">
        <div class="held-row">
          <div class="held-badge hidden" id="held-badge"></div>
          <button type="button" class="dining-action-btn eat hidden" id="eat-held-btn">😋 直接品尝</button>
        </div>
        <div class="dining-dock-row hidden" id="dining-dock-row">
          <button type="button" class="dining-action-btn eat" id="dining-eat-btn">🍽️ 品尝面前美食</button>
          <button type="button" class="dining-action-btn clear hidden" id="dining-clear-btn">🧹 收拾空盘</button>
          <button type="button" class="dining-action-btn view" id="dining-fp-btn">👁️ 面对面餐桌视角</button>
        </div>
        <button type="button" class="dining-action-btn blanket hidden" id="bed-blanket-btn">🛌 掀开被子</button>
        <button type="button" class="dining-action-btn tree-design hidden" id="tree-design-dock-btn"></button>
        <button type="button" class="dining-action-btn gym-memory hidden" id="gym-memory-dock-btn">🃏 ${HUD_TEXT.gymMemoryBtn()}</button>
        <button type="button" class="dining-action-btn sate-yard hidden" id="sate-yard-dock-btn">🔥 ${HUD_TEXT.sateYardBtn()}</button>
        <button type="button" class="dining-action-btn road-race hidden" id="road-race-dock-btn">🛵 ${HUD_TEXT.scooterRaceBtn()}</button>
        <button type="button" class="dining-action-btn road-livery hidden" id="road-livery-dock-btn">🎨 ${HUD_TEXT.scooterPaintBtn()}</button>
        <button type="button" class="big-action-btn" id="primary-action-btn">✨ 交互 (E)</button>
        <div class="pc-hint">WASD/方向键移动 · E交互 · Enter聊天 · 滚轮缩放 · 1-5表情</div>
      </div>
    `;

    this.floorPillEl = this.root.querySelector('#hud-floor-pill')!;
    this.timeBtnEl = this.root.querySelector('#hud-time-btn')!;
    this.calBtnEl = this.root.querySelector('#hud-cal-btn')!;
    this.dimToggleBtnEl = this.root.querySelector('#hud-dimension-btn')!;
    this.subBar3dEl = this.root.querySelector('#hud-3d-subbar')!;
    this.camSandboxBtnEl = this.root.querySelector('#hud-3d-sandbox-btn')!;
    this.camFollowBtnEl = this.root.querySelector('#hud-3d-follow-btn')!;
    this.camResetBtnEl = this.root.querySelector('#hud-3d-reset-btn')!;
    this.camCollapseBtnEl = this.root.querySelector('#hud-3d-collapse-btn')!;
    this.connDotEl = this.root.querySelector('#hud-conn-dot')!;
    this.connTextEl = this.root.querySelector('#hud-conn-text')!;
    this.followBtnEl = this.root.querySelector('#hud-follow-btn')!;
    this.edgeIndicatorEl = this.root.querySelector('#partner-edge-indicator')!;
    this.chatBoxEl = this.root.querySelector('#chat-box')!;
    this.chatListEl = this.root.querySelector('#chat-messages')!;
    this.chatInputEl = this.root.querySelector('#chat-input')!;
    this.actionBtnEl = this.root.querySelector('#primary-action-btn')!;
    this.diningDockEl = this.root.querySelector('#dining-dock-row')!;
    this.eatBtnEl = this.root.querySelector('#dining-eat-btn')!;
    this.clearPlatesBtnEl = this.root.querySelector('#dining-clear-btn')!;
    this.fpDiningBtnEl = this.root.querySelector('#dining-fp-btn')!;
    this.blanketToggleBtnEl = this.root.querySelector('#bed-blanket-btn')!;
    this.treeDesignDockBtnEl = this.root.querySelector('#tree-design-dock-btn')!;
    this.gymMemoryDockBtnEl = this.root.querySelector('#gym-memory-dock-btn')!;
    this.sateYardDockBtnEl = this.root.querySelector('#sate-yard-dock-btn')!;
    this.roadRaceDockBtnEl = this.root.querySelector('#road-race-dock-btn')!;
    this.roadLiveryDockBtnEl = this.root.querySelector('#road-livery-dock-btn')!;
    this.heldBadgeEl = this.root.querySelector('#held-badge')!;
    this.eatHeldBtnEl = this.root.querySelector('#eat-held-btn')!;
    this.restoreHudBtn = this.root.querySelector('#hud-restore-btn')!;
    this.xmasMusicBannerEl = this.root.querySelector('#xmas-music-banner')!;
    this.xmasUnlockBubbleEl = this.root.querySelector('#xmas-unlock-bubble')!;
    this.netDiagEl = this.root.querySelector('#net-diag-widget')!;
    this.netDiagToggleBtn = this.root.querySelector('#net-diag-toggle')!;
    this.netDiagPanelEl = this.root.querySelector('#net-diag-panel')!;
    this.joyZone = this.root.querySelector('#joystick-zone')!;
    this.joyKnob = this.root.querySelector('#joystick-knob')!;

    this.floorPillEl.addEventListener('click', () => this.cb.onOpenFloorSwitcher());
    this.root.querySelector('#hud-gameroom-btn')?.addEventListener('click', () => this.cb.onOpenGameRoom?.());
    this.root.querySelector('#hud-road-btn')?.addEventListener('click', () => this.cb.onOpenRoadZone?.());
    this.root.querySelector('#hud-time-btn')!.addEventListener('click', () => this.cb.onOpenEnvControl());
    this.root.querySelector('#hud-cal-btn')!.addEventListener('click', () => this.cb.onOpenCalendar());
    this.dimToggleBtnEl.addEventListener('click', () => this.cb.onToggleDimensionMode?.());
    this.camSandboxBtnEl.addEventListener('click', () => this.cb.onSelect3DCameraMode?.('sandbox'));
    this.camFollowBtnEl.addEventListener('click', () => this.cb.onSelect3DCameraMode?.('follow'));
    this.camResetBtnEl.addEventListener('click', () => this.cb.onReset3DCamera?.());
    this.camCollapseBtnEl.addEventListener('click', () => {
      this.subBar3dCollapsed = !this.subBar3dCollapsed;
      this.sync3DSubBarDom();
    });
    this.root.querySelector('#hud-conn-pill')!.addEventListener('click', () => this.openRoomModal());
    this.followBtnEl.addEventListener('click', () => this.cb.onToggleFollow());
    this.edgeIndicatorEl.addEventListener('click', () => this.cb.onToggleFollow());
    this.root.querySelector('#hud-room-btn')!.addEventListener('click', () => {
      if (this.cb.getConnectionStatus().phase === 'solo') {
        this.cb.onAutoPairRoom?.();
      }
      this.openRoomModal();
    });
    this.root.querySelector('#hud-outfit-btn')!.addEventListener('click', () => this.cb.onOpenWardrobe());
    this.root.querySelector('#hud-games-hub-btn')?.addEventListener('click', () => this.cb.onOpenGamesHub?.());
    this.root.querySelector('#hud-camera-btn')?.addEventListener('click', () => this.cb.onCapturePhoto?.());
    this.root.querySelector('#hud-hide-btn')!.addEventListener('click', () => this.setHudHidden(true));
    this.restoreHudBtn.addEventListener('click', () => this.setHudHidden(false));
    this.actionBtnEl.addEventListener('click', () => this.cb.onPrimaryAction());
    this.eatHeldBtnEl.addEventListener('click', () => this.cb.onEatHeldItem());
    this.eatBtnEl.addEventListener('click', () => this.cb.onEatAtTable());
    this.clearPlatesBtnEl.addEventListener('click', () => this.cb.onClearEmptyPlates());
    this.fpDiningBtnEl.addEventListener('click', () => this.cb.onOpenDiningView());
    this.blanketToggleBtnEl.addEventListener('click', () => this.cb.onToggleBlanket());
    this.treeDesignDockBtnEl.addEventListener('click', () => this.cb.onOpenTreeDesigner());
    this.gymMemoryDockBtnEl.addEventListener('click', () => this.cb.onOpenGymMemory?.());
    this.sateYardDockBtnEl.addEventListener('click', () => this.cb.onOpenSateGrill?.());
    this.roadRaceDockBtnEl.addEventListener('click', () => this.cb.onOpenScooterRace?.());
    this.roadLiveryDockBtnEl.addEventListener('click', () => this.cb.onOpenScooterLivery?.());
    this.xmasUnlockBubbleEl.addEventListener('click', () => this.cb.onUnlockXmasMusic());
    this.netDiagToggleBtn.addEventListener('click', () => {
      this.netDiagExpanded = !this.netDiagExpanded;
      this.netDiagEl.classList.toggle('expanded', this.netDiagExpanded);
      this.netDiagPanelEl.classList.toggle('hidden', !this.netDiagExpanded);
      if (this.netDiagExpanded) {
        this.renderNetDiagnostics();
        if (this.netDiagTimer === null) {
          this.netDiagTimer = window.setInterval(() => {
            if (!this.netDiagExpanded) return;
            this.renderNetDiagnostics();
          }, 1000);
        }
      } else if (this.netDiagTimer !== null) {
        clearInterval(this.netDiagTimer);
        this.netDiagTimer = null;
      }
    });
    this.renderNetDiagnostics();

    // Chat collapse toggle
    this.root.querySelector('#chat-toggle')!.addEventListener('click', () => {
      if (document.body.classList.contains('mobile-mode')) {
        this.root.querySelector('#chat-dock')!.classList.remove('mobile-chat-open');
        this.root.querySelector('#mobile-chat-toggle')!.classList.remove('active');
        return;
      }
      const collapsed = this.chatBoxEl.classList.toggle('collapsed');
      this.root.querySelector('#chat-chevron')!.textContent = collapsed ? '▸' : '▾';
    });

    // Mobile lightweight circular toggles beside joystick (chat & emotes collapsed by default!)
    const chatDockEl = this.root.querySelector('#chat-dock')!;
    const mobChatBtn = this.root.querySelector<HTMLButtonElement>('#mobile-chat-toggle')!;
    const mobEmoteBtn = this.root.querySelector<HTMLButtonElement>('#mobile-emote-toggle')!;

    mobChatBtn.addEventListener('click', () => {
      const open = chatDockEl.classList.toggle('mobile-chat-open');
      mobChatBtn.classList.toggle('active', open);
      if (open) {
        this.chatBoxEl.classList.remove('collapsed');
        this.chatListEl.scrollTop = this.chatListEl.scrollHeight;
      }
    });

    mobEmoteBtn.addEventListener('click', () => {
      const open = chatDockEl.classList.toggle('mobile-emote-open');
      mobEmoteBtn.classList.toggle('active', open);
    });

    // Chat send (do not force blur on touch devices so soft keyboard stays responsive!)
    this.root.querySelector('#chat-form')!.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = this.chatInputEl.value.trim();
      if (!text) return;
      this.chatInputEl.value = '';
      this.cb.onSendChat(text);
      if (!document.body.classList.contains('mobile-mode')) {
        this.chatInputEl.blur();
      }
    });

    // 5 Quick Emotes
    this.root.querySelectorAll<HTMLButtonElement>('[data-emote]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onEmote(btn.dataset.emote as EmoteId);
      });
    });

    // Virtual Joystick Pointer Events
    const updateJoy = (clientX: number, clientY: number) => {
      const rect = this.joyZone.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const maxR = rect.width * 0.36;
      const dx = clientX - cx;
      const dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(dist, maxR);
      const nx = dist > 4 ? dx / dist : 0;
      const ny = dist > 4 ? dy / dist : 0;
      this.joyKnob.style.transform = `translate(${nx * clamped}px, ${ny * clamped}px)`;
      this.cb.onJoystickMove(nx * (clamped / maxR), ny * (clamped / maxR));
    };

    this.joyZone.addEventListener('pointerdown', (e) => {
      this.joyActive = true;
      this.joyPointerId = e.pointerId;
      this.joyZone.setPointerCapture(e.pointerId);
      updateJoy(e.clientX, e.clientY);
    });
    this.joyZone.addEventListener('pointermove', (e) => {
      if (!this.joyActive || e.pointerId !== this.joyPointerId) return;
      updateJoy(e.clientX, e.clientY);
    });
    const resetJoy = (e: PointerEvent) => {
      if (e.pointerId !== this.joyPointerId) return;
      this.joyActive = false;
      this.joyPointerId = -1;
      this.joyKnob.style.transform = 'translate(0px, 0px)';
      this.cb.onJoystickMove(0, 0);
    };
    this.joyZone.addEventListener('pointerup', resetJoy);
    this.joyZone.addEventListener('pointercancel', resetJoy);

    // Room & Persistence Modal
    this.roomModalOverlay = document.createElement('div');
    this.roomModalOverlay.className = 'modal-overlay hidden';
    this.roomModalOverlay.id = 'room-modal';
    this.roomModalCard = document.createElement('div');
    this.roomModalCard.className = 'modal-card';
    this.roomModalOverlay.appendChild(this.roomModalCard);
    this.roomModalOverlay.addEventListener('click', (e) => {
      if (e.target === this.roomModalOverlay) this.closeRoomModal();
    });
    document.body.appendChild(this.roomModalOverlay);
  }

  public setHideSeekMask(maskFloor: boolean, hideFollow: boolean): void {
    this.hideSeekMaskFloor = maskFloor;
    this.hideSeekHideFollow = hideFollow;
    if (hideFollow) {
      this.followBtnEl.classList.add('hidden');
      this.updatePartnerEdgeIndicator({ visible: false });
    } else if (this.cb.getConnectionStatus().phase === 'connected') {
      this.followBtnEl.classList.remove('hidden');
    }
  }

  public setFollowState(following: boolean, connected: boolean): void {
    this.followBtnEl.classList.toggle('hidden', !connected || this.hideSeekHideFollow);
    this.followBtnEl.classList.toggle('active', following);
    const compact = window.innerWidth < 768;
    this.followBtnEl.textContent = following
      ? compact
        ? '🚶 跟随中'
        : '🚶 跟随中（点击取消）'
      : '🚶 跟随';
  }

  public updatePartnerEdgeIndicator(opts: {
    visible: boolean;
    x?: number;
    y?: number;
    angleDeg?: number;
    avatarIcon?: string;
    label?: string;
    following?: boolean;
  }): void {
    if (!opts.visible) {
      this.edgeIndicatorEl.classList.add('hidden');
      return;
    }
    this.edgeIndicatorEl.classList.remove('hidden');
    this.edgeIndicatorEl.classList.toggle('following', Boolean(opts.following));
    this.edgeIndicatorEl.style.left = `${Math.round(opts.x ?? 80)}px`;
    this.edgeIndicatorEl.style.top = `${Math.round(opts.y ?? 120)}px`;
    this.edgeIndicatorEl.innerHTML = `
      <span class="pei-avatar">${opts.avatarIcon ?? '💚'}</span>
      <span class="pei-label">${this.escape(opts.label ?? '')}</span>
      <span class="pei-arrow" style="transform:rotate(${Math.round(opts.angleDeg ?? 0)}deg)">➤</span>
    `;
  }

  public setHudHidden(hidden: boolean): void {
    this.hudHidden = hidden;
    document.body.classList.toggle('hud-hidden', hidden);
    this.restoreHudBtn.classList.toggle('hidden', !hidden);
  }

  public setDimensionModeState(is3D: boolean, camMode: 'sandbox' | 'follow', loading = false): void {
    this.currentIs3D = is3D;
    this.currentCam3DMode = camMode;
    this.dimToggleBtnEl.classList.toggle('active-3d', is3D);
    this.dimToggleBtnEl.disabled = loading;
    this.dimToggleBtnEl.textContent = loading
      ? '⏳ 3D…'
      : `🧊 ${HUD_TEXT.viewToggle2D3D(is3D)}`;
    this.subBar3dEl.classList.toggle('hidden', !is3D);
    this.sync3DSubBarDom();
  }

  private sync3DSubBarDom(): void {
    this.subBar3dEl.classList.toggle('collapsed', this.subBar3dCollapsed);
    this.camSandboxBtnEl.classList.toggle('active', this.currentCam3DMode === 'sandbox');
    this.camFollowBtnEl.classList.toggle('active', this.currentCam3DMode === 'follow');
    this.camSandboxBtnEl.textContent = `🏰 ${HUD_TEXT.cam3dSandbox()}`;
    this.camFollowBtnEl.textContent = `🚶 ${HUD_TEXT.cam3dFollow()}`;
    this.camCollapseBtnEl.textContent = this.subBar3dCollapsed
      ? `🎥 ${HUD_TEXT.cam3dCollapsed()} ▾`
      : '▴';
  }

  public updateXmasMusicBanner(_playing: boolean, _needsUnlock: boolean): void {
    this.xmasMusicBannerEl.classList.add('hidden');
    this.xmasUnlockBubbleEl.classList.add('hidden');
  }

  public focusChat(): void {
    if (this.hudHidden) this.setHudHidden(false);
    this.chatInputEl.focus();
  }

  public isChatFocused(): boolean {
    return document.activeElement === this.chatInputEl;
  }

  public updateFloor(floor: FloorId, status: ConnectionStatus): void {
    const compact = window.innerWidth < 768;
    if (compact) {
      const shortName =
        floor === 'gameroom'
          ? `🎮 ${HUD_TEXT.gameRoomBtn()}`
          : floor === 'road'
            ? `🛵 ${HUD_TEXT.roadBtn()}`
          : floor === 'lake'
            ? '🌊 湖畔林地'
            : floor === 'yard'
              ? '🌿 庭院花房'
              : floor === 0
                ? '🍷 B1 酒窖'
                : floor === 1
                  ? '🏠 1F 客厅'
                  : floor === 2
                    ? '🌿 2F 主卧'
                    : floor === 3
                      ? '🌌 3F 阁楼'
                      : `🏋️ ${tx('4F 健身泳池', '4F Gym & Kolam')}`;
      const partnerTag =
        status.phase === 'connected'
          ? this.hideSeekMaskFloor
            ? '·🙈捉迷藏'
            : `·伙${formatFloorCode(status.remoteFloor)}`
          : '';
      this.floorPillEl.textContent = `${shortName}${partnerTag}`;
      return;
    }
    const label =
      floor === 'gameroom'
        ? `🎮 ${tx('游戏室 · 像素游乐大厅', 'Ruang Game · Lobi Arkade Piksel')}`
        : floor === 'road'
          ? `🛵 ${tx('户外 · 椰林海滨竞速大道与车库', 'Outdoor · Jalan Pantai & Garasi')}`
        : floor === 'lake'
          ? '🌊 户外 · 湖畔栈桥与萤火虫林地'
          : floor === 'yard'
            ? '🌿 户外 · 庭院与玻璃花房'
            : floor === 0
              ? '🍷 B1 · 复古红砖酒窖与秘密工坊'
              : floor === 1
                ? '🏠 1F · 奶油暖木客厅与开放厨房'
                : floor === 2
                  ? '🌿 2F · 森系胡桃木主卧与书房'
                  : floor === 3
                    ? '🌌 3F · 波西米亚星空艺术阁楼'
                    : `🏋️ ${tx('4F · 现代健身房与悬挑阳台泳池', '4F · Gym Modern & Kolam Balkon')}`;
    const partnerTag =
      status.phase === 'connected'
        ? this.hideSeekMaskFloor
          ? ' ｜ 🙈 捉迷藏中'
          : ` ｜ 伙伴在 ${formatFloorCode(status.remoteFloor)}`
        : '';
    this.floorPillEl.textContent = `${label}${partnerTag}`;
  }

  public updateTimeBadge(tod: TimeOfDay, autoMode: boolean, floor: FloorId): void {
    const meta = getTimeOfDayMeta(tod);
    if (floor === 0) {
      this.timeBtnEl.textContent = autoMode ? `🕯️ B1私密光 · 自动 ${formatLocalClock()}` : `🕯️ B1私密光 · 手动`;
      return;
    }
    this.timeBtnEl.textContent = autoMode
      ? `${meta.icon} 自动 ${formatLocalClock()}`
      : `${meta.icon} 手动·${meta.label.slice(-2)}`;
  }

  public updateCalendarBadge(_xmasActive: boolean): void {
    this.calBtnEl.textContent = `📅 ${formatShortDate()}`;
  }

  public updateConnection(status: ConnectionStatus, currentFloor: FloorId): void {
    const isReconnecting = Boolean(status.reconnecting);
    const isHighLatency = status.phase === 'connected' && status.pingMs !== null && status.pingMs > 1000;
    const isP2P = status.channelType === 'p2p';
    const isCF = status.channelType === 'cf';
    const dotState = isReconnecting || isHighLatency
      ? 'high-latency'
      : status.phase === 'creating'
        ? 'connecting'
        : status.phase === 'connected' && isCF
          ? 'waiting'
          : status.phase;
    this.connDotEl.className = `conn-dot ${dotState}`;

    const channelTag = isP2P ? 'P2P' : isCF ? 'CF' : 'MQTT';
    const channelLabel = isP2P
      ? 'P2P 直连'
      : isCF
        ? 'CF 专属房'
        : status.brokerLabel
          ? `MQTT · ${status.brokerLabel}`
          : 'MQTT 备用';
    const pingText = status.pingMs !== null ? `${status.pingMs} ms` : '-- ms';

    if (isReconnecting) {
      this.connTextEl.textContent = `🟠 ${channelTag} 重连中… ${pingText}`;
    } else if (status.phase === 'solo') {
      this.connTextEl.textContent = window.innerWidth < 768 ? '单人·点此联机' : '单人漫游 · 点击开启双人联机';
    } else if (status.phase === 'creating') {
      this.connTextEl.textContent = window.innerWidth < 768 ? `${channelTag} 建房 ${status.roomCode}` : status.stageText || `正在创建房间 ${status.roomCode}...`;
    } else if (status.phase === 'waiting') {
      this.connTextEl.textContent = window.innerWidth < 768 ? `${channelTag} 等待 ${status.roomCode}` : `${channelTag} 等待伙伴 · 房间码 ${status.roomCode}`;
    } else if (status.phase === 'connecting') {
      this.connTextEl.textContent = window.innerWidth < 768 ? `${channelTag} 连房 ${status.roomCode}` : status.stageText || `正在连接房间 ${status.roomCode}...`;
    } else if (status.phase === 'connected') {
      this.connTextEl.textContent = window.innerWidth < 768
        ? `${channelTag} · ${status.remoteName || '伙伴'} ${pingText}`
        : `${channelTag} · ${status.remoteName || '伙伴'} · ${pingText}`;
    } else {
      this.connTextEl.textContent = window.innerWidth < 768 ? '联机异常' : `连接异常：${status.errorMessage}`;
    }

    this.updateFloor(currentFloor, status);
    this.renderNetDiagnostics();
    if (status.phase !== 'connected') {
      this.setFollowState(false, false);
      this.updatePartnerEdgeIndicator({ visible: false });
    } else {
      this.followBtnEl.classList.toggle('hidden', this.hideSeekHideFollow);
    }
    if (this.roomModalOpen) {
      // NEVER destroy room modal inputs if user is typing nickname or room code!
      const active = document.activeElement;
      const editingInRoom =
        active instanceof HTMLElement &&
        (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA' || active.tagName === 'SELECT') &&
        this.roomModalOverlay.contains(active);
      if (editingInRoom) {
        const liveEl = this.roomModalCard.querySelector('#rm-stage-live');
        if (liveEl) {
          liveEl.textContent = status.reconnecting
            ? `🟠 ${channelTag} 网络重连中…（保留联机态，恢复后自动同步小游戏）`
            : status.phase === 'connected'
              ? `🟢 ${channelLabel} · ${status.remoteName || '伙伴'} (${status.pingMs ?? '--'}ms)`
              : status.stageText || status.errorMessage || '';
        }
      } else {
        this.renderRoomModal();
      }
    }
  }

  public updateActionButton(label: string, heldItem: HeldItem, dining?: DiningHudContext): void {
    this.actionBtnEl.textContent = label;
    if (heldItem !== 'none') {
      const def = getFoodDef(heldItem);
      this.heldBadgeEl.textContent = `${def.icon} 手持：${def.name}`;
      this.heldBadgeEl.classList.remove('hidden');
      this.eatHeldBtnEl.classList.remove('hidden');
    } else {
      this.heldBadgeEl.classList.add('hidden');
      this.eatHeldBtnEl.classList.add('hidden');
    }

    if (dining?.seatedAtDining) {
      this.diningDockEl.classList.remove('hidden');
      this.eatBtnEl.classList.toggle('hidden', !dining.hasEatableFood);
      this.clearPlatesBtnEl.classList.toggle('hidden', !dining.hasEmptyPlate);
    } else {
      this.diningDockEl.classList.add('hidden');
    }

    if (dining?.sleepingInBed) {
      this.blanketToggleBtnEl.classList.remove('hidden');
      this.blanketToggleBtnEl.textContent = dining.blanketCovered !== false ? '🛌 掀开被子' : '🛌 盖上被子';
    } else {
      this.blanketToggleBtnEl.classList.add('hidden');
    }

    this.treeDesignDockBtnEl.classList.add('hidden');
    this.gymMemoryDockBtnEl.classList.toggle('hidden', !dining?.nearGymMemory);
    this.sateYardDockBtnEl.classList.toggle('hidden', !dining?.inYardSate);
    this.roadRaceDockBtnEl.classList.toggle('hidden', !dining?.inRoadZone);
    this.roadLiveryDockBtnEl.classList.toggle('hidden', !dining?.inRoadZone);
  }

  public appendChatMessage(msg: ChatMessage): void {
    const div = document.createElement('div');
    div.className = `chat-msg${msg.system ? ' system' : ''}${msg.celebration ? ' celebration' : ''}`;
    if (msg.system) {
      div.textContent = msg.text;
    } else {
      const sp = document.createElement('span');
      sp.className = 'sender';
      sp.textContent = `${msg.senderName}:`;
      div.appendChild(sp);
      div.appendChild(document.createTextNode(msg.text));
    }
    this.chatListEl.appendChild(div);
    while (this.chatListEl.children.length > 60) {
      this.chatListEl.removeChild(this.chatListEl.firstChild!);
    }
    this.chatListEl.scrollTop = this.chatListEl.scrollHeight;
  }

  public updateCloudStatus(cloud: CloudStatusSnapshot): void {
    if (!this.roomModalOpen) return;
    const el = this.roomModalCard.querySelector<HTMLDivElement>('#rm-cloud-status');
    if (el) {
      el.textContent = cloud.text;
      el.className = `cloud-status-line ${cloud.state}`;
    }
  }

  public refreshLanguageLabels(): void {
    const wardrobeBtn = this.root.querySelector<HTMLButtonElement>('#hud-wardrobe-btn');
    if (wardrobeBtn) wardrobeBtn.textContent = `👗 ${HUD_TEXT.wardrobe()}`;
    const scenicBtn = this.root.querySelector<HTMLButtonElement>('#hud-scenic-btn');
    if (scenicBtn) {
      const isScenic = document.body.classList.contains('scenic-mode');
      scenicBtn.textContent = isScenic ? `👁️ ${HUD_TEXT.scenicOff()}` : `👁️ ${HUD_TEXT.scenicOn()}`;
    }
    const followBtn = this.root.querySelector<HTMLButtonElement>('#hud-follow-btn');
    if (followBtn) {
      const active = followBtn.classList.contains('active');
      followBtn.textContent = active ? `🚶 ${HUD_TEXT.following()}` : `🚶 ${HUD_TEXT.follow()}`;
    }
    if (this.gymMemoryDockBtnEl) {
      this.gymMemoryDockBtnEl.textContent = `🃏 ${HUD_TEXT.gymMemoryBtn()}`;
    }
    if (this.sateYardDockBtnEl) {
      this.sateYardDockBtnEl.textContent = `🔥 ${HUD_TEXT.sateYardBtn()}`;
    }
    if (this.roadRaceDockBtnEl) {
      this.roadRaceDockBtnEl.textContent = `🛵 ${HUD_TEXT.scooterRaceBtn()}`;
    }
    if (this.roadLiveryDockBtnEl) {
      this.roadLiveryDockBtnEl.textContent = `🎨 ${HUD_TEXT.scooterPaintBtn()}`;
    }
    const gameRoomTopBtn = this.root.querySelector<HTMLButtonElement>('#hud-gameroom-btn');
    if (gameRoomTopBtn) {
      gameRoomTopBtn.textContent = `🎮 ${HUD_TEXT.gameRoomBtn()}`;
    }
    const roadTopBtn = this.root.querySelector<HTMLButtonElement>('#hud-road-btn');
    if (roadTopBtn) {
      roadTopBtn.textContent = `🛵 ${HUD_TEXT.roadBtn()}`;
    }
    const hubBtn = this.root.querySelector<HTMLButtonElement>('#hud-games-hub-btn');
    if (hubBtn) {
      hubBtn.textContent = `🎮 ${HUD_TEXT.gamesHubBtn()}`;
    }
    if (this.dimToggleBtnEl) {
      this.dimToggleBtnEl.textContent = `🧊 ${HUD_TEXT.viewToggle2D3D(this.currentIs3D)}`;
    }
    if (this.subBar3dEl) {
      this.sync3DSubBarDom();
    }
  }

  public openRoomModal(): void {
    this.roomModalOpen = true;
    this.roomModalOverlay.classList.remove('hidden');
    this.renderRoomModal();
  }

  public closeRoomModal(): void {
    this.roomModalOpen = false;
    this.roomModalOverlay.classList.add('hidden');
  }

  private renderRoomModal(): void {
    const profile = this.cb.getPlayerProfile();
    const status = this.cb.getConnectionStatus();
    const shareUrl = status.roomCode
      ? `${window.location.origin}${window.location.pathname}?room=${status.roomCode}`
      : '';

    this.roomModalCard.innerHTML = `
      <div class="modal-header">
        <h3>🤝 ${HUD_TEXT.roomModalTitle()}</h3>
        <button type="button" class="icon-close-btn" data-close>✕</button>
      </div>

      <div class="lang-switcher-bar" id="lang-switcher-bar">
        <span class="lang-label">🌐 ${tx('界面语言', 'Bahasa')}</span>
        <div class="lang-btn-group">
          <button type="button" class="lang-btn ${getAppLang() === 'zh' ? 'active' : ''}" data-set-lang="zh">🇨🇳 中文</button>
          <button type="button" class="lang-btn ${getAppLang() === 'id' ? 'active' : ''}" data-set-lang="id">🇮🇩 Bahasa Indonesia</button>
          <button type="button" class="lang-btn ${getAppLang() === 'bi' ? 'active' : ''}" data-set-lang="bi">🌐 中印双语</button>
        </div>
      </div>

      ${
        status.phase === 'error'
          ? `<div class="err-banner">
              <div>⚠️ ${this.escape(status.errorMessage)}</div>
              ${
                status.roomCode
                  ? `<div class="inline-row" style="margin-top:8px; flex-wrap:wrap;">
                      <button type="button" class="btn-primary" id="rm-retry-btn" style="padding:5px 12px; font-size:12.5px;">🔄 切换备用节点重试 (${status.roomCode})</button>
                    </div>`
                  : ''
              }
            </div>`
          : ''
      }

      <div class="room-section">
        <h4>👤 个人昵称与外观形象</h4>
        <div class="inline-row" style="margin-bottom: 10px;">
          <input type="text" id="rm-nickname" value="${this.escape(profile.name)}" maxlength="16" placeholder="输入你的昵称" />
          <button type="button" class="btn-secondary" id="rm-save-nick">保存昵称</button>
        </div>
        <div class="outfit-grid" style="margin-bottom:8px;">
          <button type="button" class="outfit-card ${profile.outfit === 'milo' ? 'active' : ''}" data-outfit="milo">
            <strong>👦 Milo</strong><br/>栗色蓬松短发形象
          </button>
          <button type="button" class="outfit-card ${profile.outfit === 'lin' ? 'active' : ''}" data-outfit="lin">
            <strong>👧 Lin</strong><br/>黑茶齐肩发 + 金发夹
          </button>
        </div>
        <div class="inline-row" style="justify-content:space-between;">
          <span style="font-size:12.5px; color:#755844;">当前穿搭：<strong>${getCostumeDef(profile.costume).name}</strong></span>
          <button type="button" class="btn-secondary" id="rm-open-wardrobe">👗 打开衣帽间换装</button>
        </div>
      </div>

      <div class="room-section">
        <h4>🌐 1v1 专属小屋联机（CF 专属房 + WebRTC P2P 优先 · <code>${ROOM_PREFIX}${this.escape(getEffectiveRoomCode())}</code>）</h4>
        <div class="inline-row" style="margin-bottom: 8px; gap: 6px;">
          <input type="text" id="rm-relay-url" value="${this.escape(getEffectiveRelayWsUrl())}" placeholder="${this.escape(RELAY_WS_URL)}" style="flex:1; font-size:12px;" />
          <button type="button" class="btn-secondary" id="rm-save-relay" style="flex-shrink:0; font-size:12px; padding:6px 10px;">☁️ 保存 CF 地址</button>
        </div>
        <div class="inline-row" style="margin-bottom: 10px; justify-content: space-between; gap: 8px;">
          <label for="rm-broker-select" style="font-size:12.5px; color:#755844; white-space:nowrap;">🛰️ 备用 MQTT 节点</label>
          <select id="rm-broker-select" style="flex:1; padding:6px 10px; border-radius:10px; border:1.5px solid #dfd1be; background:#fffdf8; color:#4b3628; font-size:12.5px;">
            ${MQTT_BROKERS.map(
              (b, idx) =>
                `<option value="${idx}" ${this.cb.getBrokerIndex() === idx ? 'selected' : ''}>${this.escape(b.label)}</option>`
            ).join('')}
          </select>
        </div>
        ${
          status.phase === 'waiting' || status.phase === 'connected' || status.phase === 'creating' || status.phase === 'connecting'
            ? `
          <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:10px; flex-wrap:wrap;">
            <div>
              <div style="font-size:12px; color:#755844;">当前房间（${status.role === 'host' ? '房主' : '访客'}）</div>
              <div class="room-code-big" style="font-size:${status.roomCode.length > 10 ? '14px' : '22px'}; word-break:break-all;">${this.escape(status.roomCode)}</div>
            </div>
            <div class="inline-row">
              <button type="button" class="btn-secondary" id="rm-copy-code">📋 复制房间码</button>
              <button type="button" class="btn-warm" id="rm-copy-link">🔗 复制邀请链接</button>
            </div>
          </div>
          <div class="net-telemetry-row">
            <span class="net-chip ${status.channelType === 'p2p' ? 'p2p' : status.channelType === 'cf' ? 'cf' : 'relay'}">
              ${
                status.channelType === 'p2p'
                  ? '🟢 P2P 直连'
                  : status.channelType === 'cf'
                    ? '🟡 CF 专属房'
                    : `🛰️ MQTT · ${this.escape(status.brokerLabel || 'EMQX WSS')}`
              }
            </span>
            <span class="net-chip">⏱ RTT: ${status.pingMs !== null ? `${status.pingMs} ms` : '--'}</span>
            <span class="net-chip">🛡️ WebRTC + CF DO / MQTT 兜底</span>
          </div>
          <div id="rm-stage-live" style="font-size:12.5px; color:#5e4635; margin-bottom:10px;">
            ${
              status.reconnecting
                ? `🟠 重连中…（保留联机状态，恢复后自动同步快照与小游戏进度）`
                : status.phase === 'connected'
                  ? this.hideSeekMaskFloor
                    ? `🟢 已与 <strong>${this.escape(status.remoteName || '伙伴')}</strong> 连通（🙈 捉迷藏进行中 · 位置已隐藏）`
                    : `🟢 已与 <strong>${this.escape(status.remoteName || '伙伴')}</strong> 连通（位于 ${formatFloorCode(status.remoteFloor)} · 切回自动恢复快照）`
                  : `🟡 ${this.escape(status.stageText || '正在连接 MQTT 房间频道...')}`
            }
          </div>
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px;">
            <button type="button" class="btn-secondary" id="rm-switch-broker">🔄 切换备用 WSS 节点</button>
            <button type="button" class="btn-danger" id="rm-disconnect">🔌 退出房间</button>
          </div>
        `
            : `
          <div class="inline-row" style="margin-bottom: 10px;">
            <button type="button" class="btn-primary full-w" id="rm-autopair">🤝 一键进入专属小屋自动配对（推荐 · 免输暗号）</button>
          </div>
          <div class="inline-row" style="margin-bottom: 8px;">
            <button type="button" class="btn-secondary full-w" id="rm-create">🏠 指定房主身份创建房间</button>
          </div>
          <div class="inline-row">
            <input type="text" id="rm-join-code" value="${this.escape(status.roomCode || new URLSearchParams(window.location.search).get('room') || DEFAULT_ROOM_CODE)}" placeholder="自定义房间码（留空默认专属小屋）" maxlength="48" />
            <button type="button" class="btn-warm" id="rm-join" style="flex-shrink:0;">🚪 加入房间</button>
          </div>
        `
        }
      </div>

      <div class="room-section" style="margin-bottom:10px;">
        <h4>💾 小屋存档（本地自动兜底 + 云端暗号同步）</h4>
        <div class="cloud-save-box">
          <div class="inline-row" style="margin-bottom:6px;">
            <input type="text" id="rm-cloud-key" value="${this.escape(this.cb.getCloudSaveStatus().secretKey)}" maxlength="48" placeholder="☁️ 输入云端同步暗号（如 专属昵称/纪念日）" />
          </div>
          <div class="inline-row" style="justify-content:space-between; margin-bottom:6px; flex-wrap:wrap;">
            <label class="cloud-toggle-label">
              <input type="checkbox" id="rm-cloud-enable" ${this.cb.getCloudSaveStatus().enabled ? 'checked' : ''} />
              <span>启用自动云存档（改后 2.5s 自动上传）</span>
            </label>
          </div>
          <div id="rm-cloud-status" class="cloud-status-line ${this.cb.getCloudSaveStatus().state}">
            ${this.escape(this.cb.getCloudSaveStatus().text)}
          </div>
          <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-top:8px;">
            <button type="button" class="btn-warm" id="rm-cloud-push" style="font-size:12px; padding:6px 8px;">☁️ 强制上传到云端</button>
            <button type="button" class="btn-secondary" id="rm-cloud-pull" style="font-size:12px; padding:6px 8px;">⬇️ 从云端覆盖恢复</button>
          </div>
        </div>

        <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-top:8px;">
          <button type="button" class="btn-primary" id="rm-copy-savecode" style="font-size:12.5px; padding:7px 8px;">📋 复制存档码</button>
          <button type="button" class="btn-secondary" id="rm-toggle-paste" style="font-size:12.5px; padding:7px 8px;">📥 粘贴存档码恢复</button>
        </div>

        <div id="rm-paste-box" class="cloud-paste-box hidden">
          <textarea id="rm-paste-input" rows="2" placeholder="在此粘贴 VILLA150:... 存档码文本..."></textarea>
          <div class="inline-row" style="justify-content:flex-end; margin-top:6px;">
            <button type="button" class="btn-secondary" id="rm-paste-cancel" style="padding:5px 10px; font-size:12px;">取消</button>
            <button type="button" class="btn-primary" id="rm-paste-apply" style="padding:5px 12px; font-size:12px;">✨ 立即恢复</button>
          </div>
        </div>

        <div style="display:grid; grid-template-columns:1fr 1fr; gap:8px; margin-top:8px;">
          <button type="button" class="btn-secondary" id="rm-export">⬇️ 导出 JSON 存档</button>
          <label class="btn-secondary file-label">
            ⬆️ 导入 JSON 存档
            <input type="file" accept=".json,application/json" id="rm-import-file" hidden />
          </label>
        </div>
      </div>

      <div class="room-feedback-bar">
        <span class="rfb-desc">有新玩法脑洞或发现小 Bug？</span>
        <button type="button" class="btn-warm" id="rm-open-feedback" style="padding:6px 12px; font-size:12.5px;">📮 意见反馈 / 建议箱</button>
      </div>
    `;

    this.roomModalCard.querySelector('[data-close]')!.addEventListener('click', () => this.closeRoomModal());

    this.roomModalCard.querySelectorAll<HTMLButtonElement>('[data-set-lang]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextLang = btn.dataset.setLang as AppLang;
        setAppLang(nextLang);
        this.refreshLanguageLabels();
        this.renderRoomModal();
        this.cb.onLangChange?.(nextLang);
      });
    });

    this.roomModalCard.querySelector('#rm-save-nick')!.addEventListener('click', () => {
      const val = this.roomModalCard.querySelector<HTMLInputElement>('#rm-nickname')!.value.trim();
      if (val) {
        this.cb.onChangeNickname(val);
        this.cb.onToast(`昵称已更新为「${val}」`);
      }
    });

    this.roomModalCard.querySelectorAll<HTMLButtonElement>('[data-outfit]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onSelectCharacter(btn.dataset.outfit as CharacterId);
        this.renderRoomModal();
      });
    });

    this.roomModalCard.querySelector('#rm-open-wardrobe')?.addEventListener('click', () => {
      this.closeRoomModal();
      this.cb.onOpenWardrobe();
    });

    this.roomModalCard.querySelector('#rm-autopair')?.addEventListener('click', () => {
      this.cb.onAutoPairRoom?.();
    });

    this.roomModalCard.querySelector('#rm-create')?.addEventListener('click', () => {
      this.cb.onCreateRoom();
    });

    this.roomModalCard.querySelector('#rm-join')?.addEventListener('click', () => {
      const code = this.roomModalCard.querySelector<HTMLInputElement>('#rm-join-code')!.value;
      this.cb.onJoinRoom(code);
    });

    this.roomModalCard.querySelector('#rm-disconnect')?.addEventListener('click', () => {
      this.cb.onDisconnectRoom();
    });

    this.roomModalCard.querySelector('#rm-retry-btn')?.addEventListener('click', () => {
      this.cb.onRetryRoom();
    });

    this.roomModalCard.querySelector('#rm-switch-broker')?.addEventListener('click', () => {
      this.cb.onRetryRoom();
    });

    this.roomModalCard.querySelector<HTMLSelectElement>('#rm-broker-select')?.addEventListener('change', (e) => {
      const idx = Number((e.target as HTMLSelectElement).value);
      if (Number.isInteger(idx)) {
        this.cb.onSelectBroker(idx);
      }
    });

    this.roomModalCard.querySelector('#rm-save-relay')?.addEventListener('click', () => {
      const val = this.roomModalCard.querySelector<HTMLInputElement>('#rm-relay-url')?.value.trim() ?? '';
      this.cb.onSetRelayUrl?.(val);
    });

    this.roomModalCard.querySelector('#rm-copy-code')?.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(status.roomCode);
        this.cb.onToast(`已复制房间码：${status.roomCode}`);
      } catch {
        this.cb.onToast(`房间码：${status.roomCode}`);
      }
    });

    this.roomModalCard.querySelector('#rm-copy-link')?.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(shareUrl);
        this.cb.onToast('已复制一键邀请链接 🔗');
      } catch {
        this.cb.onToast(shareUrl);
      }
    });

    this.roomModalCard.querySelector('#rm-export')!.addEventListener('click', () => this.cb.onExportSave());

    const importInput = this.roomModalCard.querySelector<HTMLInputElement>('#rm-import-file')!;
    importInput.addEventListener('change', () => {
      const f = importInput.files?.[0];
      if (f) this.cb.onImportSaveFile(f);
    });

    const cloudKeyInp = this.roomModalCard.querySelector<HTMLInputElement>('#rm-cloud-key')!;
    const cloudEnableChk = this.roomModalCard.querySelector<HTMLInputElement>('#rm-cloud-enable')!;
    const syncCloudCfg = () => {
      this.cb.onConfigureCloudSave(cloudEnableChk.checked, cloudKeyInp.value);
    };
    cloudEnableChk.addEventListener('change', syncCloudCfg);
    cloudKeyInp.addEventListener('change', syncCloudCfg);
    cloudKeyInp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (!cloudEnableChk.checked && cloudKeyInp.value.trim()) {
          cloudEnableChk.checked = true;
        }
        syncCloudCfg();
      }
    });

    this.roomModalCard.querySelector('#rm-cloud-push')!.addEventListener('click', () => {
      if (!cloudEnableChk.checked && cloudKeyInp.value.trim()) {
        cloudEnableChk.checked = true;
      }
      this.cb.onConfigureCloudSave(cloudEnableChk.checked, cloudKeyInp.value);
      this.cb.onForceCloudPush();
    });

    this.roomModalCard.querySelector('#rm-cloud-pull')!.addEventListener('click', () => {
      if (!cloudEnableChk.checked && cloudKeyInp.value.trim()) {
        cloudEnableChk.checked = true;
      }
      this.cb.onConfigureCloudSave(cloudEnableChk.checked, cloudKeyInp.value);
      this.cb.onForceCloudPull();
    });

    this.roomModalCard.querySelector('#rm-copy-savecode')!.addEventListener('click', () => {
      this.cb.onCopySaveCode();
    });

    const pasteBox = this.roomModalCard.querySelector<HTMLDivElement>('#rm-paste-box')!;
    const pasteInp = this.roomModalCard.querySelector<HTMLTextAreaElement>('#rm-paste-input')!;
    this.roomModalCard.querySelector('#rm-toggle-paste')!.addEventListener('click', () => {
      pasteBox.classList.toggle('hidden');
      if (!pasteBox.classList.contains('hidden')) {
        pasteInp.focus();
      }
    });
    this.roomModalCard.querySelector('#rm-paste-cancel')!.addEventListener('click', () => {
      pasteBox.classList.add('hidden');
    });
    this.roomModalCard.querySelector('#rm-paste-apply')!.addEventListener('click', () => {
      const raw = pasteInp.value.trim();
      if (!raw) return;
      this.cb.onImportSaveCode(raw);
      pasteInp.value = '';
      pasteBox.classList.add('hidden');
    });

    this.roomModalCard.querySelector('#rm-open-feedback')!.addEventListener('click', () => {
      this.closeRoomModal();
      this.cb.onOpenFeedback();
    });
  }

  private formatDiagTime(ts: number | null): string {
    if (!ts) return '';
    const d = new Date(ts);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }

  private renderNetDiagnostics(): void {
    if (!this.netDiagToggleBtn || !this.netDiagPanelEl) return;
    const status = this.cb.getConnectionStatus();
    const diag: NetworkDiagnostics = this.cb.getNetworkDiagnostics?.() ?? {
      channel:
        status.channelType === 'p2p'
          ? 'P2P'
          : status.channelType === 'cf' && status.phase !== 'solo'
            ? 'CF'
            : status.phase === 'connected'
              ? 'MQTT'
              : '断开',
      relayMode: status.channelType === 'cf' ? 'cf' : status.phase === 'solo' ? 'none' : 'mqtt',
      cfState: status.channelType === 'cf' ? 'connected' : 'idle',
      cfRelayUrl: getEffectiveRelayWsUrl(),
      mqttState: status.phase === 'error' ? 'error' : status.phase === 'connected' ? 'connected' : status.phase === 'connecting' || status.phase === 'creating' ? 'connecting' : 'idle',
      mqttBrokerUrl: '',
      mqttBrokerLabel: status.brokerLabel || '',
      iceConnectionState: 'none',
      dataChannelState: 'none',
      pingMs: status.pingMs,
      lastPeerMessageAt: null,
      lastEvent: status.errorMessage || status.stageText || '',
      lastEventAt: null,
      lastForegroundReconnectAt: null,
      reconnecting: Boolean(status.reconnecting),
    };

    const dotEl = this.root.querySelector<HTMLSpanElement>('#net-diag-dot');
    const pillTextEl = this.root.querySelector<HTMLSpanElement>('#net-diag-pill-text');
    const rttText = diag.pingMs !== null ? `${diag.pingMs} ms` : '-- ms';
    if (pillTextEl) {
      pillTextEl.textContent = `${diag.channel} · ${rttText}`;
    }
    if (dotEl) {
      dotEl.className = `net-diag-dot ${
        diag.reconnecting
          ? 'warn'
          : diag.channel === 'P2P'
            ? 'p2p'
            : diag.channel === 'CF'
              ? 'cf'
              : diag.channel === 'MQTT'
                ? 'mqtt'
                : diag.mqttState === 'error' && diag.cfState === 'error'
                  ? 'err'
                  : 'off'
      }`;
    }

    if (!this.netDiagExpanded) return;

    const lastMsgAgo = diag.lastPeerMessageAt
      ? `${Math.max(0, Math.round((Date.now() - diag.lastPeerMessageAt) / 1000))}s 前`
      : '暂无';
    const eventText = diag.lastEvent
      ? `${diag.lastEvent}${diag.lastEventAt ? ` (${this.formatDiagTime(diag.lastEventAt)})` : ''}`
      : '无错误 / 回退记录';
    const fgLine = diag.lastForegroundReconnectAt
      ? `<div class="nd-row"><span class="nd-k">前台重连</span><span class="nd-v">${this.formatDiagTime(diag.lastForegroundReconnectAt)}</span></div>`
      : '';

    this.netDiagPanelEl.innerHTML = `
      <div class="nd-title">
        <span>📡 1v1 网络诊断</span>
        <span class="nd-close">收起 ✕</span>
      </div>
      <div class="nd-row">
        <span class="nd-k">当前通道</span>
        <span class="nd-v ${diag.channel === 'P2P' ? 'ok' : diag.channel === 'CF' ? 'cf' : diag.channel === 'MQTT' ? 'mqtt' : 'err'}">${diag.channel}${diag.reconnecting ? ' (重连中)' : ''}</span>
      </div>
      <div class="nd-row">
        <span class="nd-k">CF 专属房</span>
        <span class="nd-v"><code>${this.escape(diag.cfState)}</code></span>
      </div>
      <div class="nd-sub" title="${this.escape(diag.cfRelayUrl)}">${this.escape(diag.cfRelayUrl || '已关闭 CF Relay')}</div>
      <div class="nd-row">
        <span class="nd-k">备用 MQTT</span>
        <span class="nd-v"><code>${this.escape(diag.mqttState)}</code></span>
      </div>
      <div class="nd-sub" title="${this.escape(diag.mqttBrokerUrl)}">${this.escape(diag.mqttBrokerUrl || '未配置 Broker')}</div>
      <div class="nd-row">
        <span class="nd-k">WebRTC</span>
        <span class="nd-v">ICE: <code>${this.escape(diag.iceConnectionState)}</code> · DC: <code>${this.escape(diag.dataChannelState)}</code></span>
      </div>
      <div class="nd-row">
        <span class="nd-k">RTT / 消息</span>
        <span class="nd-v">${rttText} · ${lastMsgAgo}</span>
      </div>
      ${fgLine}
      <div class="nd-log">${this.escape(eventText)}</div>
    `;
    this.netDiagPanelEl.querySelector('.nd-title')?.addEventListener('click', () => {
      this.netDiagToggleBtn.click();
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
