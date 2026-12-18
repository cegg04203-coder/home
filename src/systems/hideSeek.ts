import type { FloorId, PlayerState } from '../types';

/**
 * 🙈 别墅捉迷藏（Hide & Seek）双人联机小游戏
 *
 * 权威模型：躲藏方（Hider）客户端是本局唯一知道藏身点的一方，
 * 负责阶段切换（躲藏 → 搜寻 → 结算）、定时线索、心跳雷达等级与搜查判定。
 * 寻找方（Seeker）只收到「阶段 / 准备状态 / 线索文本 / 心跳等级 / 搜查结果 / 干扰音效」，
 * 永远拿不到藏身点 ID 与实时坐标，直到被找到或倒计时结束才揭晓。
 */

export type HsZoneId = 'f1' | 'f2' | 'yard' | 'lake';
export type HsPhase = 'idle' | 'hiding' | 'seeking' | 'result';
export type HsSlot = 'host' | 'guest';

export interface HsConfig {
  gameId: string;
  hiderSlot: HsSlot;
  blackout: boolean;
  zones: HsZoneId[];
  round: number;
}

type HsInviteCfg = Omit<HsConfig, 'gameId'>;

export type HideSeekMsg =
  | { k: 'invite'; inviteId: string; cfg: HsInviteCfg; fromName: string }
  | { k: 'accept'; inviteId: string }
  | { k: 'decline'; inviteId: string; byName: string }
  | { k: 'start'; cfg: HsConfig; hidingMs: number }
  | { k: 'ready_state'; gameId: string; hidden: boolean }
  | { k: 'seek_start'; gameId: string; seekMs: number }
  | { k: 'hint'; gameId: string; n: 1 | 2; text: string }
  | { k: 'beat'; gameId: string; level: 0 | 1 | 2 | 3 }
  | { k: 'check'; gameId: string; spotId: string }
  | { k: 'check_result'; gameId: string; spotId: string; found: boolean }
  | { k: 'noise'; gameId: string; sound: 'meow' | 'musicbox'; sameFloor: boolean }
  | {
      k: 'end';
      gameId: string;
      winner: 'seeker' | 'hider';
      spotId: string | null;
      seekMs: number;
      checks: number;
      misses: number;
      hiderName: string;
      seekerName: string;
    }
  | { k: 'exit'; gameId: string | null; byName: string; phase: HsPhase };

export interface HsSpot {
  id: string;
  zone: HsZoneId;
  floor: FloorId;
  x: number;
  y: number;
  r: number;
  icon: string;
  label: string;
  indoor: boolean;
  hint: string;
}

export const HS_ZONE_LABELS: Record<HsZoneId, string> = {
  f1: '🛋️ 1F 客厅与厨房',
  f2: '🛏️ 2F 主卧与书房',
  yard: '🌿 庭院花房',
  lake: '🌊 湖畔林地',
};

/** 15 个预设固定藏身点（坐标取自 villaMaps 现有家具，半径略大于原交互半径） */
export const HS_SPOTS: HsSpot[] = [
  { id: 'f1_fridge', zone: 'f1', floor: 1, x: 1.9, y: 12.6, r: 3.0, icon: '🧊', label: '1F 冰箱旁', indoor: true, hint: '隐约听到冰箱压缩机「嗡——」的低鸣，还有牛奶和蛋糕的甜香' },
  { id: 'f1_sofa', zone: 'f1', floor: 1, x: 13.8, y: 10.3, r: 3.1, icon: '🛋️', label: '壁炉沙发后', indoor: true, hint: '隐约听到壁炉柴火噼啪作响，暖烘烘的' },
  { id: 'f1_xmas_tree', zone: 'f1', floor: 1, x: 16.8, y: 7.4, r: 3.1, icon: '🎄', label: '圣诞树后', indoor: true, hint: '好像有彩灯一闪一闪，空气里飘着松针清香' },
  { id: 'f1_pig_pen', zone: 'f1', floor: 1, x: 19.8, y: 18.4, r: 3.1, icon: '🐷', label: '小猪窝旁', indoor: true, hint: '附近传来小猪均匀的小呼噜，还有干草的味道' },
  { id: 'f1_dining_table', zone: 'f1', floor: 1, x: 8.8, y: 18.8, r: 3.1, icon: '🍽️', label: '餐桌底下', indoor: true, hint: '附近飘着饭菜香，还有木椅子吱呀的声音' },
  { id: 'f2_double_bed', zone: 'f2', floor: 2, x: 5.0, y: 11.2, r: 3.5, icon: '🛏️', label: '2F 双人床底', indoor: true, hint: '附近有柔软被褥和薰衣草枕头的味道' },
  { id: 'f2_bookshelf', zone: 'f2', floor: 2, x: 13.4, y: 11.4, r: 3.0, icon: '📚', label: '书房书架后', indoor: true, hint: '附近有浓浓的书香，好像还有纸页轻轻翻动' },
  { id: 'f2_study_desk', zone: 'f2', floor: 2, x: 18.6, y: 12.2, r: 3.0, icon: '🖋️', label: '书房书桌下', indoor: true, hint: '附近有墨水与台灯的暖光，密码箱好像在滴答作响' },
  { id: 'f2_rattan_1', zone: 'f2', floor: 2, x: 16.2, y: 18.6, r: 3.2, icon: '🪑', label: '2F 阳台藤椅后', indoor: true, hint: '好像有风吹过阳台纱帘，还能闻到远处的花草气息' },
  { id: 'yard_plot_1', zone: 'yard', floor: 'yard', x: 19.2, y: 6.2, r: 2.9, icon: '🌷', label: '庭院玻璃花房', indoor: false, hint: '附近有浓浓的花草气息，玻璃上还凝着小水珠' },
  { id: 'yard_swing', zone: 'yard', floor: 'yard', x: 5.6, y: 12.2, r: 3.4, icon: '🪢', label: '木藤秋千后', indoor: false, hint: '好像听到绳子吱呀吱呀地轻轻摇晃' },
  { id: 'yard_log_bench', zone: 'yard', floor: 'yard', x: 4.6, y: 18.8, r: 3.0, icon: '🔥', label: '篝火木凳旁', indoor: false, hint: '隐约有篝火的烟熏味和烤棉花糖的甜香' },
  { id: 'lake_reeds', zone: 'lake', floor: 'lake', x: 12.4, y: 14.8, r: 2.9, icon: '🌾', label: '湖畔芦苇丛', indoor: false, hint: '好像在有水声的地方，芦苇沙沙作响' },
  { id: 'lake_tree_hollow', zone: 'lake', floor: 'lake', x: 4.4, y: 4.2, r: 3.3, icon: '🌳', label: '湖畔老树洞', indoor: false, hint: '附近有青苔和树皮的味道，还有啄木鸟笃笃声' },
  { id: 'lake_picnic_basket', zone: 'lake', floor: 'lake', x: 7.9, y: 16.7, r: 3.0, icon: '🧺', label: '野餐篮旁', indoor: false, hint: '附近有三明治与果酱的香味，远处还有轻轻的水声' },
];

export function getHsSpot(id: string | null | undefined): HsSpot | null {
  if (!id) return null;
  return HS_SPOTS.find((s) => s.id === id) ?? null;
}

const HIDING_MS = 20_000;
const SEEK_MS = 90_000;
const CHECK_COOLDOWN_MS = 3_000;
const BEAT_INTERVALS: Record<1 | 2 | 3, number> = { 1: 1150, 2: 780, 3: 500 };

/** 烛光停电模式保留暖光的光源（世界坐标） */
const WARM_GLOWS: Partial<Record<string, { x: number; y: number; r: number }[]>> = {
  '1': [
    { x: 10.3, y: 9.1, r: 1.25 }, // 壁炉
    { x: 16.8, y: 7.4, r: 1.15 }, // 圣诞树彩灯
    { x: 19.8, y: 18.4, r: 0.8 }, // 小猪窝夜灯
  ],
  yard: [{ x: 17.7, y: 8.1, r: 1.5 }], // 玻璃花房
};

export interface HideSeekHooks {
  isConnected: () => boolean;
  getRole: () => 'solo' | 'host' | 'guest';
  getLocalName: () => string;
  getPartnerName: () => string;
  getLocalPlayer: () => PlayerState;
  /** 原始伙伴状态（寻找方被屏蔽时为 null） */
  getRemotePlayer: () => PlayerState | null;
  send: (msg: HideSeekMsg, reliable?: boolean) => void;
  toast: (msg: string) => void;
  pushSystemChat: (text: string, celebration?: boolean) => void;
  worldToScreen: (x: number, y: number, lift?: number) => { x: number; y: number };
  getZoom: () => number;
  spawnBurst: (x: number, y: number, kind: 'confetti' | 'star' | 'heart' | 'sparkle', n: number) => void;
  playHeartbeat: (level: number) => void;
  playMeow: () => void;
  playMusicBox: () => void;
  playCelebration: () => void;
  playPop: (pitch?: number) => void;
  setLocalBubble: (text: string, ms: number) => void;
  syncPlayerNow: (reliable: boolean) => void;
  /** 自动藏身时把本地玩家传送到藏身点附近的可站立位置 */
  teleportLocalNear: (floor: FloorId, x: number, y: number) => void;
  onGameStart: (localIsHider: boolean) => void;
  onGameEnd: () => void;
  isOtherModalOpen: () => boolean;
}

const rid = () => Math.random().toString(36).slice(2, 9);

export class HideSeekController {
  private hooks: HideSeekHooks;

  public phase: HsPhase = 'idle';
  private cfg: HsConfig | null = null;
  private localIsHider = false;
  private phaseStartedAt = 0;
  private phaseEndsAt = 0;
  private lastTimerSec = -1;

  // hider-only
  private hiddenSpotId: string | null = null;
  private hiderLocked = false;
  private hintsSent = 0;
  private sentBeatLevel: 0 | 1 | 2 | 3 = 0;
  private lastBeatSentAt = 0;
  private lastBeatCalcAt = 0;
  private noiseUsed = false;
  private hiderChecks = 0;
  private hiderMisses = 0;

  // seeker-only
  private partnerHidden = false;
  private beatLevel: 0 | 1 | 2 | 3 = 0;
  private nextBeatAt = 0;
  private checkCooldownUntil = 0;
  private pendingCheckSpot: string | null = null;
  private checkedSpots = new Set<string>();
  private seekerChecks = 0;
  private seekerMisses = 0;

  private hints: string[] = [];
  private pendingInvite: { inviteId: string; cfg: HsInviteCfg } | null = null;
  private incomingInvite: { inviteId: string; cfg: HsInviteCfg; fromName: string } | null = null;
  private partnerLeftResult = false;
  private lastResult: Extract<HideSeekMsg, { k: 'end' }> | null = null;

  // DOM
  private darkEl: HTMLDivElement;
  private glowEl: HTMLDivElement;
  private markersEl: HTMLDivElement;
  private markerPool = new Map<string, HTMLDivElement>();
  private panelEl: HTMLDivElement;
  private curtainEl: HTMLDivElement;
  private modalEl: HTMLDivElement;
  private modalCard: HTMLDivElement;
  private confettiEl: HTMLDivElement;
  private hintPopEl: HTMLDivElement;
  public modalOpen = false;

  constructor(hooks: HideSeekHooks) {
    this.hooks = hooks;

    this.darkEl = this.mk('div', 'hs-dark hidden');
    this.glowEl = this.mk('div', 'hs-heart-glow');
    this.markersEl = this.mk('div', 'hs-markers hidden');
    this.panelEl = this.mk('div', 'hs-panel hidden');
    this.curtainEl = this.mk('div', 'hs-curtain hidden');
    this.hintPopEl = this.mk('div', 'hs-hint-pop hidden');
    this.confettiEl = this.mk('div', 'hs-confetti');
    this.modalEl = this.mk('div', 'modal-overlay hs-modal hidden');
    this.modalCard = document.createElement('div');
    this.modalCard.className = 'modal-card hs-card';
    this.modalEl.appendChild(this.modalCard);

    const hudRoot = document.getElementById('hud-root');
    // Darkness / glow / markers sit between canvas and HUD
    for (const el of [this.darkEl, this.glowEl, this.markersEl]) {
      if (hudRoot) document.body.insertBefore(el, hudRoot);
      else document.body.appendChild(el);
    }
    document.body.append(this.panelEl, this.hintPopEl, this.curtainEl, this.confettiEl, this.modalEl);

    this.panelEl.addEventListener('click', (e) => this.onPanelClick(e));
    this.curtainEl.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-hs]');
      if (btn?.dataset.hs === 'exit') this.exitGame();
    });
  }

  private mk(tag: 'div', cls: string): HTMLDivElement {
    const el = document.createElement(tag);
    el.className = cls;
    return el;
  }

  // ===================== Public query API for main.ts =====================

  public isActive(): boolean {
    return this.phase === 'hiding' || this.phase === 'seeking';
  }

  public isLocalHider(): boolean {
    return this.localIsHider;
  }

  /** 寻找方：隐藏伙伴实时位置 / 楼层标签 / 边缘指示气泡 */
  public shouldMaskRemote(): boolean {
    return this.isActive() && !this.localIsHider;
  }

  /** 躲藏方：停止广播实时坐标 */
  public suppressLocalBroadcast(): boolean {
    return this.isActive() && this.localIsHider;
  }

  public isMovementLocked(): boolean {
    if (!this.isActive()) return false;
    if (this.localIsHider) return this.hiderLocked || this.phase === 'seeking';
    return this.phase === 'hiding';
  }

  public isBlackoutOn(): boolean {
    return this.phase === 'seeking' && Boolean(this.cfg?.blackout);
  }

  private allowedSpots(): HsSpot[] {
    const zones = this.cfg?.zones ?? ['f1', 'f2', 'yard', 'lake'];
    return HS_SPOTS.filter((s) => zones.includes(s.zone));
  }

  private nearestSpot(): HsSpot | null {
    const p = this.hooks.getLocalPlayer();
    let best: HsSpot | null = null;
    let bestD = Infinity;
    for (const s of this.allowedSpots()) {
      if (s.floor !== p.floor) continue;
      const d = Math.hypot(p.x - s.x, p.y - s.y);
      if (d <= s.r && d < bestD) {
        bestD = d;
        best = s;
      }
    }
    return best;
  }

  public getActionLabel(keySuffix: string): string | null {
    if (!this.isActive()) return null;
    if (this.localIsHider) {
      if (this.phase === 'seeking' || this.hiderLocked) return `🤫 嘘…躲藏中${keySuffix}`;
      const s = this.nearestSpot();
      return s ? `🤫 躲在这里 · ${s.label}${keySuffix}` : null;
    }
    if (this.phase === 'hiding') return '🙈 闭眼数数中…';
    const s = this.nearestSpot();
    if (!s) return null;
    const now = performance.now();
    if (now < this.checkCooldownUntil) {
      return `⏳ 冷却 ${((this.checkCooldownUntil - now) / 1000).toFixed(1)}s`;
    }
    return `👀 掀开查看 · ${s.label}${keySuffix}`;
  }

  /** 返回 true 表示已被捉迷藏逻辑接管（主程序不再处理普通交互） */
  public handlePrimaryAction(): boolean {
    if (!this.isActive() || !this.cfg) return false;
    const now = performance.now();
    if (this.localIsHider) {
      if (this.phase === 'seeking' || this.hiderLocked) {
        this.hooks.toast('🤫 嘘…你正躲着呢，别出声！');
        return true;
      }
      const s = this.nearestSpot();
      if (!s) return false;
      this.chooseSpot(s);
      return true;
    }
    if (this.phase === 'hiding') return true;
    const s = this.nearestSpot();
    if (!s) return false;
    if (this.pendingCheckSpot) return true;
    if (now < this.checkCooldownUntil) {
      this.hooks.toast(`⏳ 喘口气～ ${((this.checkCooldownUntil - now) / 1000).toFixed(1)}s 后才能再掀开查看`);
      return true;
    }
    if (this.checkedSpots.has(s.id)) {
      this.hooks.toast(`👀 「${s.label}」刚刚看过啦，换个地方找找吧～`);
      return true;
    }
    this.pendingCheckSpot = s.id;
    this.seekerChecks += 1;
    this.hooks.playPop(520);
    this.hooks.setLocalBubble(`👀 掀开${s.label}…`, 1600);
    this.hooks.send({ k: 'check', gameId: this.cfg.gameId, spotId: s.id }, true);
    // 失败兜底：若 4s 未收到判定则解除挂起
    const gid = this.cfg.gameId;
    window.setTimeout(() => {
      if (this.cfg?.gameId === gid && this.pendingCheckSpot === s.id) {
        this.pendingCheckSpot = null;
      }
    }, 4000);
    return true;
  }

  // ===================== Entry / Setup =====================

  public openEntry(): void {
    if (this.isActive()) {
      this.hooks.toast(this.localIsHider ? '🤫 捉迷藏进行中，点顶部面板「✖ 退出」可结束本局' : '🔍 捉迷藏进行中，加油找！');
      return;
    }
    if (this.phase === 'result' && this.lastResult) {
      this.renderResultModal();
      return;
    }
    if (!this.hooks.isConnected() || this.hooks.getRole() === 'solo') {
      this.hooks.toast('🙈 捉迷藏是双人联机小游戏，请先点击「🤝 联机」邀请伙伴进入别墅～');
      return;
    }
    this.renderSetupModal();
  }

  private renderSetupModal(): void {
    const role = this.hooks.getRole();
    const partner = this.hooks.getPartnerName();
    const isHost = role === 'host';
    this.modalCard.innerHTML = `
      <div class="hs-title">🙈 别墅捉迷藏 <span class="hs-sub">Hide &amp; Seek · 双人联机</span></div>
      <div class="hs-desc">20 秒闭眼躲藏 → 90 秒搜寻（30s / 60s 双线索）→ 猜中或超时结算。与 <b>${this.esc(partner)}</b> 来一局吧！</div>

      <div class="hs-sec">
        <div class="hs-sec-title">🎭 本局身份</div>
        <label class="hs-opt"><input type="radio" name="hs-role" value="hide" ${isHost ? 'checked' : ''}/> 🤫 我来躲（躲藏方 Hider）${isHost ? '<em>房主默认</em>' : ''}</label>
        <label class="hs-opt"><input type="radio" name="hs-role" value="seek" ${!isHost ? 'checked' : ''}/> 🔍 我来找（寻找方 Seeker）</label>
        <label class="hs-opt"><input type="radio" name="hs-role" value="random"/> 🎲 随机分配</label>
      </div>

      <div class="hs-sec">
        <div class="hs-sec-title">🕯️ 烛光停电模式</div>
        <label class="hs-switch"><input type="checkbox" id="hs-blackout"/> <span>开启后搜寻阶段全屋切换为暮蓝暗幕，寻找方随身手电筒照明；壁炉、圣诞树、小猪夜灯与玻璃花房保留暖光</span></label>
      </div>

      <div class="hs-sec">
        <div class="hs-sec-title">🗺️ 活动范围</div>
        <label class="hs-opt"><input type="radio" name="hs-zone" value="all" checked/> 🏡 全庄园开放（1F · 2F · 庭院 · 湖畔，共 ${HS_SPOTS.length} 个藏身点）</label>
        <label class="hs-opt"><input type="radio" name="hs-zone" value="random"/> 🎲 随机抽取 2～3 个区域</label>
      </div>

      <div class="hs-rules">
        🤫 躲藏方：走近藏身点按交互键「躲在这里」，整局可「🔔 发出小动静」一次干扰对方。<br/>
        🔍 寻找方：靠近藏身点「👀 掀开查看」，猜空会冷却 3 秒；同楼层靠近时会有❤️心跳雷达。
      </div>

      <div class="hs-actions">
        <button type="button" class="hs-btn ghost" data-hs="cancel">取消</button>
        <button type="button" class="hs-btn primary" data-hs="send-invite">📨 发送邀请</button>
      </div>
    `;
    this.bindModalButtons();
    this.showModal();
  }

  private bindModalButtons(): void {
    this.modalCard.querySelectorAll<HTMLButtonElement>('[data-hs]').forEach((btn) => {
      btn.addEventListener('click', () => this.onModalAction(btn.dataset.hs ?? ''));
    });
  }

  private showModal(): void {
    this.modalEl.classList.remove('hidden');
    this.modalOpen = true;
  }

  public closeModal(): void {
    if (!this.modalOpen) return;
    if (this.incomingInvite) {
      this.declineInvite();
      return;
    }
    if (this.phase === 'result') {
      this.leaveResult();
      return;
    }
    this.hideModal();
  }

  private hideModal(): void {
    this.modalEl.classList.add('hidden');
    this.modalOpen = false;
  }

  private onModalAction(action: string): void {
    switch (action) {
      case 'cancel':
        this.hideModal();
        break;
      case 'send-invite':
        this.sendInviteFromSetup();
        break;
      case 'accept':
        this.acceptInvite();
        break;
      case 'decline':
        this.declineInvite();
        break;
      case 'rematch':
        this.rematchSwap();
        break;
      case 'leave':
        this.leaveResult();
        break;
    }
  }

  private pickZones(mode: string): HsZoneId[] {
    const all: HsZoneId[] = ['f1', 'f2', 'yard', 'lake'];
    if (mode !== 'random') return all;
    const shuffled = [...all].sort(() => Math.random() - 0.5);
    const n = Math.random() < 0.5 ? 2 : 3;
    return all.filter((z) => shuffled.slice(0, n).includes(z));
  }

  private sendInviteFromSetup(): void {
    if (!this.hooks.isConnected()) {
      this.hooks.toast('伙伴不在线，暂时无法发起捉迷藏～');
      return;
    }
    const roleChoice =
      this.modalCard.querySelector<HTMLInputElement>('input[name="hs-role"]:checked')?.value ?? 'hide';
    const zoneChoice =
      this.modalCard.querySelector<HTMLInputElement>('input[name="hs-zone"]:checked')?.value ?? 'all';
    const blackout = Boolean(this.modalCard.querySelector<HTMLInputElement>('#hs-blackout')?.checked);
    const mySlot: HsSlot = this.hooks.getRole() === 'guest' ? 'guest' : 'host';
    const otherSlot: HsSlot = mySlot === 'host' ? 'guest' : 'host';
    const localHides = roleChoice === 'random' ? Math.random() < 0.5 : roleChoice === 'hide';
    const cfg: HsInviteCfg = {
      hiderSlot: localHides ? mySlot : otherSlot,
      blackout,
      zones: this.pickZones(zoneChoice),
      round: (this.cfg?.round ?? 0) + 1,
    };
    const inviteId = rid();
    this.pendingInvite = { inviteId, cfg };
    this.hooks.send({ k: 'invite', inviteId, cfg, fromName: this.hooks.getLocalName() }, true);
    this.hideModal();
    this.hooks.playPop(660);
    this.hooks.toast(
      `📨 已发送捉迷藏邀请（你是${localHides ? '🤫 躲藏方' : '🔍 寻找方'}），等待 ${this.hooks.getPartnerName()} 接受…`
    );
  }

  private zonesText(zones: HsZoneId[]): string {
    if (zones.length >= 4) return '🏡 全庄园开放';
    return zones.map((z) => HS_ZONE_LABELS[z]).join(' · ');
  }

  private renderInviteModal(): void {
    const inv = this.incomingInvite;
    if (!inv) return;
    const mySlot: HsSlot = this.hooks.getRole() === 'guest' ? 'guest' : 'host';
    const iHide = inv.cfg.hiderSlot === mySlot;
    this.modalCard.innerHTML = `
      <div class="hs-title">🙈 捉迷藏邀请</div>
      <div class="hs-desc"><b>${this.esc(inv.fromName)}</b> 邀请你来一局别墅捉迷藏！</div>
      <div class="hs-invite-grid">
        <div>🎭 你的身份</div><div><b>${iHide ? '🤫 躲藏方（Hider）' : '🔍 寻找方（Seeker）'}</b></div>
        <div>🕯️ 烛光停电</div><div>${inv.cfg.blackout ? '已开启 · 暮蓝暗幕 + 手电筒' : '关闭'}</div>
        <div>🗺️ 活动范围</div><div>${this.zonesText(inv.cfg.zones)}</div>
        <div>⏱️ 节奏</div><div>闭眼躲藏 20s · 搜寻 90s（30s / 60s 线索）</div>
      </div>
      <div class="hs-actions">
        <button type="button" class="hs-btn ghost" data-hs="decline">婉拒</button>
        <button type="button" class="hs-btn primary" data-hs="accept">✅ 接受，开始！</button>
      </div>
    `;
    this.bindModalButtons();
    this.showModal();
  }

  private acceptInvite(): void {
    const inv = this.incomingInvite;
    this.hideModal();
    if (!inv) return;
    this.incomingInvite = null;
    this.hooks.send({ k: 'accept', inviteId: inv.inviteId }, true);
    this.hooks.toast('✅ 已接受邀请，马上开始…');
  }

  private declineInvite(): void {
    const inv = this.incomingInvite;
    this.hideModal();
    if (!inv) return;
    this.incomingInvite = null;
    this.hooks.send({ k: 'decline', inviteId: inv.inviteId, byName: this.hooks.getLocalName() }, true);
  }

  // ===================== Game lifecycle =====================

  private startGame(cfg: HsConfig): void {
    const mySlot: HsSlot = this.hooks.getRole() === 'guest' ? 'guest' : 'host';
    this.resetRoundState();
    this.cfg = cfg;
    this.localIsHider = cfg.hiderSlot === mySlot;
    this.phase = 'hiding';
    this.phaseStartedAt = performance.now();
    this.phaseEndsAt = this.phaseStartedAt + HIDING_MS;
    this.hideModal();
    this.hooks.onGameStart(this.localIsHider);
    this.hooks.playPop(700);

    const zoneLine = this.zonesText(cfg.zones);
    if (this.localIsHider) {
      this.hooks.toast(`🤫 你是躲藏方！20 秒内走近藏身点按交互键「躲在这里」（${zoneLine}）`);
    } else {
      this.hooks.toast(`🔍 你是寻找方！闭眼数 20 秒，对方正在偷偷躲藏…（${zoneLine}）`);
    }
    this.hooks.pushSystemChat(
      `🙈 别墅捉迷藏第 ${cfg.round} 局开始！${cfg.blackout ? '🕯️ 烛光停电模式已开启。' : ''}本局活动范围：${zoneLine}`
    );
    this.renderAll();
  }

  private resetRoundState(): void {
    this.hiddenSpotId = null;
    this.hiderLocked = false;
    this.hintsSent = 0;
    this.sentBeatLevel = 0;
    this.lastBeatSentAt = 0;
    this.lastBeatCalcAt = 0;
    this.noiseUsed = false;
    this.hiderChecks = 0;
    this.hiderMisses = 0;
    this.partnerHidden = false;
    this.beatLevel = 0;
    this.nextBeatAt = 0;
    this.checkCooldownUntil = 0;
    this.pendingCheckSpot = null;
    this.checkedSpots.clear();
    this.seekerChecks = 0;
    this.seekerMisses = 0;
    this.hints = [];
    this.partnerLeftResult = false;
    this.lastResult = null;
    this.lastTimerSec = -1;
  }

  private chooseSpot(spot: HsSpot): void {
    if (!this.cfg) return;
    this.hiddenSpotId = spot.id;
    this.hiderLocked = true;
    this.hooks.playPop(760);
    this.hooks.setLocalBubble(`🤫 嘘…藏在${spot.label}`, 2600);
    this.hooks.toast(`🤫 已躲进「${spot.icon} ${spot.label}」！可点「✅ 藏好了」提前开始，或「↩️ 换个地方」`);
    this.hooks.send({ k: 'ready_state', gameId: this.cfg.gameId, hidden: true }, true);
    this.renderAll();
  }

  private unlockSpot(): void {
    if (!this.cfg || this.phase !== 'hiding' || !this.localIsHider) return;
    this.hiddenSpotId = null;
    this.hiderLocked = false;
    this.hooks.send({ k: 'ready_state', gameId: this.cfg.gameId, hidden: false }, true);
    this.hooks.toast('↩️ 已离开藏身点，抓紧时间换个地方！');
    this.renderAll();
  }

  /** 躲藏方：超时未选点时自动挑选最近 / 随机藏身点 */
  private autoHide(): void {
    const p = this.hooks.getLocalPlayer();
    const spots = this.allowedSpots();
    let pick: HsSpot | null = null;
    let bestD = Infinity;
    for (const s of spots) {
      if (s.floor !== p.floor) continue;
      const d = Math.hypot(p.x - s.x, p.y - s.y);
      if (d < bestD) {
        bestD = d;
        pick = s;
      }
    }
    if (!pick) {
      pick = spots[Math.floor(Math.random() * spots.length)] ?? HS_SPOTS[0];
    }
    if (pick.floor !== p.floor || bestD > pick.r) {
      this.hooks.teleportLocalNear(pick.floor, pick.x, pick.y);
    }
    this.hiddenSpotId = pick.id;
    this.hiderLocked = true;
    this.hooks.toast(`⏰ 时间到！已自动帮你躲进「${pick.icon} ${pick.label}」`);
  }

  private startSeeking(): void {
    if (!this.cfg || !this.localIsHider || this.phase !== 'hiding') return;
    if (!this.hiddenSpotId) this.autoHide();
    this.phase = 'seeking';
    this.phaseStartedAt = performance.now();
    this.phaseEndsAt = this.phaseStartedAt + SEEK_MS;
    this.hooks.send({ k: 'seek_start', gameId: this.cfg.gameId, seekMs: SEEK_MS }, true);
    this.hooks.setLocalBubble('🤫 嘘…', 4000);
    this.hooks.playPop(480);
    this.renderAll();
  }

  private finishAsHider(winner: 'seeker' | 'hider'): void {
    if (!this.cfg || !this.localIsHider) return;
    const seekMs = Math.min(SEEK_MS, Math.max(0, performance.now() - this.phaseStartedAt));
    const msg: Extract<HideSeekMsg, { k: 'end' }> = {
      k: 'end',
      gameId: this.cfg.gameId,
      winner,
      spotId: this.hiddenSpotId,
      seekMs: this.phase === 'seeking' ? seekMs : 0,
      checks: this.hiderChecks,
      misses: this.hiderMisses,
      hiderName: this.hooks.getLocalName(),
      seekerName: this.hooks.getPartnerName(),
    };
    this.hooks.send(msg, true);
    this.applyEnd(msg);
  }

  private applyEnd(msg: Extract<HideSeekMsg, { k: 'end' }>): void {
    this.phase = 'result';
    this.lastResult = msg;
    this.beatLevel = 0;
    this.pendingCheckSpot = null;
    this.hooks.onGameEnd();
    if (this.localIsHider) {
      // 揭晓真实位置：恢复坐标广播
      this.hooks.syncPlayerNow(true);
    }
    const spot = getHsSpot(msg.spotId);
    if (msg.winner === 'seeker') {
      this.hooks.playCelebration();
      this.burstConfetti();
      if (spot) {
        const p = this.localIsHider ? this.hooks.getLocalPlayer() : null;
        this.hooks.spawnBurst(p?.x ?? spot.x, p?.y ?? spot.y, 'confetti', 26);
        this.hooks.spawnBurst(p?.x ?? spot.x, p?.y ?? spot.y, 'star', 10);
      }
      if (this.localIsHider) this.hooks.setLocalBubble('😆 被你找到啦！', 3600);
    } else {
      this.hooks.playCelebration();
      if (this.localIsHider) {
        this.burstConfetti();
        this.hooks.setLocalBubble('🎉 嘿嘿，我在这儿！', 3600);
      }
    }
    this.hooks.pushSystemChat(
      msg.winner === 'seeker'
        ? `🙈 捉迷藏结算：${msg.seekerName} 用 ${(msg.seekMs / 1000).toFixed(1)}s 在「${spot?.label ?? '神秘角落'}」找到了 ${msg.hiderName}！`
        : `🙈 捉迷藏结算：${msg.hiderName} 藏在「${spot?.label ?? '神秘角落'}」坚持了 90 秒，躲藏方获胜！`,
      true
    );
    this.renderAll();
    this.renderResultModal();
  }

  private renderResultModal(): void {
    const r = this.lastResult;
    if (!r) return;
    const spot = getHsSpot(r.spotId);
    const seekerWon = r.winner === 'seeker';
    const iWon = (seekerWon && !this.localIsHider) || (!seekerWon && this.localIsHider);
    this.modalCard.innerHTML = `
      <div class="hs-result-hero ${seekerWon ? 'found' : 'escaped'}">
        <div class="hs-result-emoji">${seekerWon ? '🎉' : '🫣'}</div>
        <div class="hs-result-title">${seekerWon ? '找到啦！寻找方获胜' : '超时未找到 · 躲藏方获胜'}</div>
        <div class="hs-result-me">${iWon ? '🏆 你赢了这一局！' : '💪 下一局扳回来！'}</div>
      </div>
      <div class="hs-cards">
        <div class="hs-stat-card">
          <div class="hs-stat-role">🤫 躲藏方</div>
          <div class="hs-stat-name">${this.esc(r.hiderName)}</div>
          <div class="hs-stat-line">藏身点：<b>${spot ? `${spot.icon} ${spot.label}` : '神秘角落'}</b></div>
          <div class="hs-stat-line">坚持：<b>${(r.seekMs / 1000).toFixed(1)}s</b></div>
        </div>
        <div class="hs-stat-card">
          <div class="hs-stat-role">🔍 寻找方</div>
          <div class="hs-stat-name">${this.esc(r.seekerName)}</div>
          <div class="hs-stat-line">搜寻耗时：<b>${seekerWon ? `${(r.seekMs / 1000).toFixed(1)}s` : '90s（超时）'}</b></div>
          <div class="hs-stat-line">掀开 <b>${r.checks}</b> 处 · 扑空 <b>${r.misses}</b> 次</div>
        </div>
      </div>
      ${this.partnerLeftResult ? '<div class="hs-note">伙伴已返回日常，再来一局将重新发送邀请</div>' : ''}
      <div class="hs-actions">
        <button type="button" class="hs-btn ghost" data-hs="leave">退出返回日常</button>
        <button type="button" class="hs-btn primary" data-hs="rematch">🔄 互换身份再来一局</button>
      </div>
    `;
    this.bindModalButtons();
    this.showModal();
  }

  private rematchSwap(): void {
    if (!this.cfg) return;
    if (!this.hooks.isConnected()) {
      this.hooks.toast('伙伴不在线，暂时无法再来一局～');
      return;
    }
    const swapped: HsSlot = this.cfg.hiderSlot === 'host' ? 'guest' : 'host';
    if (this.partnerLeftResult) {
      const cfg: HsInviteCfg = { hiderSlot: swapped, blackout: this.cfg.blackout, zones: this.cfg.zones, round: this.cfg.round + 1 };
      const inviteId = rid();
      this.pendingInvite = { inviteId, cfg };
      this.hooks.send({ k: 'invite', inviteId, cfg, fromName: this.hooks.getLocalName() }, true);
      this.hideModal();
      this.hooks.toast('📨 已重新发送「互换身份」捉迷藏邀请…');
      return;
    }
    const cfg: HsConfig = {
      gameId: rid(),
      hiderSlot: swapped,
      blackout: this.cfg.blackout,
      zones: this.cfg.zones,
      round: this.cfg.round + 1,
    };
    this.hooks.send({ k: 'start', cfg, hidingMs: HIDING_MS }, true);
    this.startGame(cfg);
  }

  private leaveResult(): void {
    this.hideModal();
    if (this.cfg) {
      this.hooks.send({ k: 'exit', gameId: this.cfg.gameId, byName: this.hooks.getLocalName(), phase: 'result' }, true);
    }
    this.phase = 'idle';
    this.renderAll();
    this.hooks.toast('🏡 已返回日常别墅生活');
  }

  /** 主动退出（任意阶段） */
  public exitGame(): void {
    const wasActive = this.isActive();
    if (this.cfg) {
      this.hooks.send({ k: 'exit', gameId: this.cfg.gameId, byName: this.hooks.getLocalName(), phase: this.phase }, true);
    }
    this.hideModal();
    this.phase = 'idle';
    if (wasActive) {
      this.hooks.onGameEnd();
      if (this.localIsHider) this.hooks.syncPlayerNow(true);
      this.hooks.toast('🏡 已退出捉迷藏，恢复日常视野与同步');
    }
    this.renderAll();
  }

  public onPeerDisconnected(): void {
    this.pendingInvite = null;
    if (this.incomingInvite) {
      this.incomingInvite = null;
      this.hideModal();
    }
    if (this.isActive()) {
      this.phase = 'idle';
      this.hooks.onGameEnd();
      this.hooks.toast('📡 伙伴断线，捉迷藏已自动结束并恢复日常');
      this.renderAll();
    }
  }

  // ===================== Network =====================

  public handleMessage(msg: HideSeekMsg): void {
    switch (msg.k) {
      case 'invite': {
        if (this.isActive()) {
          this.hooks.send({ k: 'decline', inviteId: msg.inviteId, byName: this.hooks.getLocalName() }, true);
          return;
        }
        // 双方同时邀请：房主的邀请优先
        if (this.pendingInvite && this.hooks.getRole() === 'host') return;
        this.pendingInvite = null;
        this.incomingInvite = { inviteId: msg.inviteId, cfg: msg.cfg, fromName: msg.fromName };
        this.hooks.playPop(720);
        if (this.hooks.isOtherModalOpen()) {
          this.hooks.toast(`🙈 ${msg.fromName} 邀请你玩捉迷藏！`);
        }
        this.renderInviteModal();
        break;
      }
      case 'accept': {
        if (!this.pendingInvite || this.pendingInvite.inviteId !== msg.inviteId) return;
        const cfg: HsConfig = { ...this.pendingInvite.cfg, gameId: rid() };
        this.pendingInvite = null;
        this.hooks.send({ k: 'start', cfg, hidingMs: HIDING_MS }, true);
        this.startGame(cfg);
        break;
      }
      case 'decline': {
        if (this.pendingInvite?.inviteId === msg.inviteId) {
          this.pendingInvite = null;
          this.hooks.toast(`🙈 ${msg.byName} 暂时不想玩捉迷藏～`);
        }
        break;
      }
      case 'start': {
        this.incomingInvite = null;
        this.pendingInvite = null;
        this.startGame(msg.cfg);
        // 按发送方剩余时长对齐倒计时
        this.phaseEndsAt = performance.now() + Math.max(1000, Math.min(HIDING_MS, msg.hidingMs));
        break;
      }
      case 'ready_state': {
        if (!this.cfg || msg.gameId !== this.cfg.gameId || this.localIsHider) return;
        this.partnerHidden = msg.hidden;
        this.renderAll();
        break;
      }
      case 'seek_start': {
        if (!this.cfg || msg.gameId !== this.cfg.gameId || this.localIsHider) return;
        this.phase = 'seeking';
        this.phaseStartedAt = performance.now();
        this.phaseEndsAt = this.phaseStartedAt + Math.max(1000, Math.min(SEEK_MS, msg.seekMs));
        this.hooks.playPop(880);
        this.hooks.toast('🔍 开始搜寻！靠近藏身点按交互键「👀 掀开查看」');
        this.renderAll();
        break;
      }
      case 'hint': {
        if (!this.cfg || msg.gameId !== this.cfg.gameId || this.localIsHider) return;
        this.hints[msg.n - 1] = msg.text;
        this.showHintPop(`💡 第 ${msg.n} 次提示`, msg.text);
        this.hooks.playPop(990);
        this.renderAll();
        break;
      }
      case 'beat': {
        if (!this.cfg || msg.gameId !== this.cfg.gameId || this.localIsHider) return;
        const prev = this.beatLevel;
        this.beatLevel = msg.level;
        if (msg.level > 0 && prev === 0) this.nextBeatAt = performance.now() + 60;
        break;
      }
      case 'check': {
        if (!this.cfg || msg.gameId !== this.cfg.gameId || !this.localIsHider || this.phase !== 'seeking') return;
        this.hiderChecks += 1;
        const found = msg.spotId === this.hiddenSpotId;
        const s = getHsSpot(msg.spotId);
        this.hooks.send({ k: 'check_result', gameId: this.cfg.gameId, spotId: msg.spotId, found }, true);
        if (found) {
          this.finishAsHider('seeker');
        } else {
          this.hiderMisses += 1;
          this.hooks.toast(`😏 对方掀开了「${s?.label ?? '某处'}」，扑空啦！`);
          this.renderAll();
        }
        break;
      }
      case 'check_result': {
        if (!this.cfg || msg.gameId !== this.cfg.gameId || this.localIsHider) return;
        if (this.pendingCheckSpot === msg.spotId) this.pendingCheckSpot = null;
        if (!msg.found) {
          this.seekerMisses += 1;
          this.checkedSpots.add(msg.spotId);
          this.checkCooldownUntil = performance.now() + CHECK_COOLDOWN_MS;
          this.hooks.setLocalBubble('🤔 这里好像没人…', CHECK_COOLDOWN_MS);
          this.hooks.playPop(330);
          this.renderAll();
        }
        break;
      }
      case 'noise': {
        if (!this.cfg || msg.gameId !== this.cfg.gameId || this.localIsHider) return;
        if (msg.sound === 'meow') this.hooks.playMeow();
        else this.hooks.playMusicBox();
        this.showHintPop(
          msg.sound === 'meow' ? '🐱 喵～' : '🎶 叮叮咚…',
          msg.sound === 'meow'
            ? `不知从哪传来一声猫叫${msg.sameFloor ? '，好像离这层不远…' : '，听起来有点远…'}`
            : `不知从哪飘来一段八音盒旋律${msg.sameFloor ? '，好像就在这层…' : '，听起来有点远…'}`
        );
        break;
      }
      case 'end': {
        if (!this.cfg || msg.gameId !== this.cfg.gameId || this.localIsHider) return;
        if (this.phase === 'result' && this.lastResult?.gameId === msg.gameId) return;
        this.applyEnd(msg);
        break;
      }
      case 'exit': {
        if (msg.phase === 'result' || this.phase === 'result') {
          if (this.cfg && msg.gameId === this.cfg.gameId) {
            this.partnerLeftResult = true;
            if (this.modalOpen && this.phase === 'result') this.renderResultModal();
            this.hooks.toast(`🏡 ${msg.byName} 已返回日常`);
          }
          return;
        }
        if (this.isActive() && this.cfg && msg.gameId === this.cfg.gameId) {
          this.phase = 'idle';
          this.hideModal();
          this.hooks.onGameEnd();
          if (this.localIsHider) this.hooks.syncPlayerNow(true);
          this.hooks.toast(`🏡 ${msg.byName} 退出了捉迷藏，已恢复日常`);
          this.renderAll();
        }
        break;
      }
    }
  }

  // ===================== Per-frame update =====================

  public update(_dt: number): void {
    if (this.phase === 'idle') return;
    const now = performance.now();

    if (this.isActive() && this.cfg) {
      if (this.localIsHider) {
        if (this.phase === 'hiding' && now >= this.phaseEndsAt) {
          this.startSeeking();
        } else if (this.phase === 'seeking') {
          const elapsed = now - this.phaseStartedAt;
          const spot = getHsSpot(this.hiddenSpotId);
          if (this.hintsSent < 1 && elapsed >= 30_000 && spot) {
            this.hintsSent = 1;
            const text = spot.indoor ? '躲藏方在【室内】🏠' : '躲藏方在【户外】🌳';
            this.hooks.send({ k: 'hint', gameId: this.cfg.gameId, n: 1, text }, true);
            this.hooks.toast(`💡 已向对方发出第 1 次提示：${spot.indoor ? '室内' : '户外'}`);
          }
          if (this.hintsSent < 2 && elapsed >= 60_000 && spot) {
            this.hintsSent = 2;
            this.hooks.send({ k: 'hint', gameId: this.cfg.gameId, n: 2, text: spot.hint }, true);
            this.hooks.toast('💡 已向对方发出第 2 次提示：环境特征');
          }
          if (now - this.lastBeatCalcAt > 220) {
            this.lastBeatCalcAt = now;
            this.updateHiderBeat(now, spot);
          }
          if (now >= this.phaseEndsAt) {
            this.finishAsHider('hider');
            return;
          }
        }
      } else if (this.phase === 'seeking') {
        if (this.beatLevel > 0 && now >= this.nextBeatAt) {
          const lvl = this.beatLevel as 1 | 2 | 3;
          this.hooks.playHeartbeat(lvl);
          this.pulseGlow(lvl);
          this.nextBeatAt = now + BEAT_INTERVALS[lvl];
        }
        // 断线 / 丢包兜底：超时 5 秒仍未收到结算，本地判躲藏方胜
        if (now >= this.phaseEndsAt + 5000) {
          this.applyEnd({
            k: 'end',
            gameId: this.cfg.gameId,
            winner: 'hider',
            spotId: null,
            seekMs: SEEK_MS,
            checks: this.seekerChecks,
            misses: this.seekerMisses,
            hiderName: this.hooks.getPartnerName(),
            seekerName: this.hooks.getLocalName(),
          });
          return;
        }
      }
      this.updateTimerText(now);
      this.updateMarkers();
      this.updateBlackout();
    }
  }

  private updateHiderBeat(now: number, spot: HsSpot | null): void {
    if (!this.cfg || !spot) return;
    const seeker = this.hooks.getRemotePlayer();
    let level: 0 | 1 | 2 | 3 = 0;
    if (seeker && seeker.floor === spot.floor) {
      const d = Math.hypot(seeker.x - spot.x, seeker.y - spot.y);
      level = d < 3.6 ? 3 : d < 6.5 ? 2 : d < 10 ? 1 : 0;
    }
    if (level !== this.sentBeatLevel || now - this.lastBeatSentAt > 2000) {
      const changed = level !== this.sentBeatLevel;
      this.sentBeatLevel = level;
      this.lastBeatSentAt = now;
      this.hooks.send({ k: 'beat', gameId: this.cfg.gameId, level }, changed);
    }
  }

  private pulseGlow(level: 1 | 2 | 3): void {
    const peak = 0.35 + level * 0.2;
    const el = this.glowEl;
    el.style.transition = 'none';
    el.style.opacity = String(peak);
    void el.offsetWidth;
    el.style.transition = `opacity ${BEAT_INTERVALS[level] * 0.85}ms ease-out`;
    el.style.opacity = String(0.06 * level);
  }

  private updateTimerText(now: number): void {
    const remain = Math.max(0, Math.ceil((this.phaseEndsAt - now) / 1000));
    if (remain === this.lastTimerSec) return;
    this.lastTimerSec = remain;
    this.panelEl.querySelectorAll<HTMLElement>('[data-hs-timer]').forEach((el) => {
      el.textContent = `${remain}s`;
      el.classList.toggle('urgent', remain <= 10);
    });
    const big = this.curtainEl.querySelector<HTMLElement>('[data-hs-curtain-timer]');
    if (big) big.textContent = String(remain);
    if (this.phase === 'seeking' && !this.localIsHider) {
      const elapsed = Math.floor((now - this.phaseStartedAt) / 1000);
      const nextHint = elapsed < 30 ? 30 - elapsed : elapsed < 60 ? 60 - elapsed : -1;
      const hintEl = this.panelEl.querySelector<HTMLElement>('[data-hs-nexthint]');
      if (hintEl) hintEl.textContent = nextHint > 0 ? `下一条线索 ${nextHint}s` : '线索已全部放出';
    }
  }

  private updateMarkers(): void {
    const show =
      (this.localIsHider && this.phase === 'hiding') || (!this.localIsHider && this.phase === 'seeking');
    const showOwn = this.localIsHider && this.phase === 'seeking';
    if ((!show && !showOwn) || this.hooks.isOtherModalOpen()) {
      this.markersEl.classList.add('hidden');
      return;
    }
    this.markersEl.classList.remove('hidden');
    const floor = this.hooks.getLocalPlayer().floor;
    const near = this.nearestSpot();
    const seen = new Set<string>();
    for (const s of this.allowedSpots()) {
      if (s.floor !== floor) continue;
      if (showOwn && s.id !== this.hiddenSpotId) continue;
      seen.add(s.id);
      let el = this.markerPool.get(s.id);
      if (!el) {
        el = document.createElement('div');
        el.className = 'hs-marker';
        this.markersEl.appendChild(el);
        this.markerPool.set(s.id, el);
      }
      const pos = this.hooks.worldToScreen(s.x, s.y, 46);
      el.style.transform = `translate(${Math.round(pos.x)}px, ${Math.round(pos.y)}px)`;
      let txt: string;
      let cls = 'hs-marker';
      if (this.localIsHider) {
        if (s.id === this.hiddenSpotId) {
          txt = `🤫 ${s.label}`;
          cls += ' mine';
        } else {
          txt = s.icon;
        }
      } else if (this.checkedSpots.has(s.id)) {
        txt = '❌';
        cls += ' checked';
      } else {
        txt = '👀';
      }
      if (near && near.id === s.id) cls += ' near';
      if (el.dataset.txt !== txt) {
        el.textContent = txt;
        el.dataset.txt = txt;
      }
      if (el.className !== cls) el.className = cls;
      el.style.display = '';
    }
    for (const [id, el] of this.markerPool) {
      if (!seen.has(id)) el.style.display = 'none';
    }
  }

  private updateBlackout(): void {
    if (!this.isBlackoutOn()) {
      if (!this.darkEl.classList.contains('hidden')) this.darkEl.classList.add('hidden');
      return;
    }
    this.darkEl.classList.remove('hidden');
    const local = this.hooks.getLocalPlayer();
    const zoom = this.hooks.getZoom();
    const layers: string[] = [];
    const glows = WARM_GLOWS[String(local.floor)] ?? [];
    for (const g of glows) {
      const p = this.hooks.worldToScreen(g.x, g.y, 30);
      const r = Math.round(62 * zoom * g.r);
      layers.push(
        `radial-gradient(circle at ${Math.round(p.x)}px ${Math.round(p.y)}px, rgba(255,198,112,0.34) 0px, rgba(255,170,80,0.16) ${Math.round(r * 0.45)}px, rgba(255,160,70,0) ${r}px)`
      );
    }
    let flash: PlayerState | null = null;
    if (!this.localIsHider) flash = local;
    else {
      const seeker = this.hooks.getRemotePlayer();
      if (seeker && seeker.floor === local.floor) flash = seeker;
      // 躲藏方自身一圈微光，便于看清自己
      const me = this.hooks.worldToScreen(local.x, local.y, 22);
      const mr = Math.round(26 * zoom);
      layers.push(
        `radial-gradient(circle at ${Math.round(me.x)}px ${Math.round(me.y)}px, rgba(255,226,170,0.16) 0px, rgba(255,226,170,0) ${mr}px)`
      );
    }
    if (flash) {
      const p = this.hooks.worldToScreen(flash.x, flash.y, 22);
      const R = Math.max(120, Math.round(64 * zoom));
      layers.push(
        `radial-gradient(circle at ${Math.round(p.x)}px ${Math.round(p.y)}px, rgba(255,244,210,0.10) 0px, rgba(255,244,210,0.04) ${Math.round(R * 0.5)}px, rgba(18,26,62,0.40) ${R}px, rgba(14,20,50,0.64) ${Math.round(R * 1.7)}px)`
      );
    } else {
      layers.push('linear-gradient(rgba(14,20,50,0.62), rgba(14,20,50,0.62))');
    }
    this.darkEl.style.background = layers.join(',');
  }

  // ===================== Rendering =====================

  private renderAll(): void {
    this.renderPanel();
    this.renderCurtain();
    if (!this.isActive()) {
      this.markersEl.classList.add('hidden');
      this.darkEl.classList.add('hidden');
      this.glowEl.style.opacity = '0';
    }
    this.lastTimerSec = -1;
    this.updateTimerText(performance.now());
  }

  private renderPanel(): void {
    if (!this.isActive() || !this.cfg) {
      this.panelEl.classList.add('hidden');
      this.panelEl.innerHTML = '';
      return;
    }
    this.panelEl.classList.remove('hidden');
    const phaseLabel = this.phase === 'hiding' ? '闭眼躲藏期' : '搜寻与线索期';
    const roleLabel = this.localIsHider ? '🤫 躲藏方' : '🔍 寻找方';
    const spot = getHsSpot(this.hiddenSpotId);
    let status = '';
    let buttons = '';
    if (this.localIsHider) {
      if (this.phase === 'hiding') {
        status = spot
          ? `已躲进 <b>${spot.icon} ${spot.label}</b>`
          : '走近带图标的藏身点，按交互键「🤫 躲在这里」';
        buttons = spot
          ? `<button type="button" class="hs-chip-btn" data-hs="unhide">↩️ 换个地方</button>
             <button type="button" class="hs-chip-btn primary" data-hs="ready">✅ 藏好了</button>`
          : '';
      } else {
        status = `躲在 <b>${spot ? `${spot.icon} ${spot.label}` : '神秘角落'}</b> · 对方扑空 ${this.hiderMisses} 次`;
        buttons = `<button type="button" class="hs-chip-btn ${this.noiseUsed ? 'used' : 'primary'}" data-hs="noise" ${this.noiseUsed ? 'disabled' : ''}>🔔 发出小动静${this.noiseUsed ? '（已用）' : '（1 次）'}</button>`;
      }
    } else if (this.phase === 'hiding') {
      status = this.partnerHidden ? '✅ 对方已经藏好了' : '对方正在偷偷躲藏…';
    } else {
      status = `掀开 ${this.seekerChecks} 处 · 扑空 ${this.seekerMisses} 次 · <span data-hs-nexthint></span>`;
    }
    const hintsHtml =
      !this.localIsHider && this.hints.length
        ? `<div class="hs-hints">${this.hints
            .map((h, i) => (h ? `<span class="hs-hint-chip">💡${i + 1} ${this.esc(h)}</span>` : ''))
            .join('')}</div>`
        : '';
    this.panelEl.innerHTML = `
      <div class="hs-panel-row">
        <span class="hs-badge">🙈 捉迷藏 · ${phaseLabel}</span>
        <span class="hs-timer" data-hs-timer>--</span>
        <span class="hs-role">${roleLabel}</span>
        ${this.cfg.blackout ? '<span class="hs-role">🕯️ 停电</span>' : ''}
        <button type="button" class="hs-chip-btn ghost" data-hs="exit" title="退出捉迷藏">✖</button>
      </div>
      <div class="hs-panel-row small">${status}</div>
      ${buttons ? `<div class="hs-panel-row">${buttons}</div>` : ''}
      ${hintsHtml}
    `;
  }

  private onPanelClick(e: MouseEvent): void {
    const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-hs]');
    if (!btn) return;
    switch (btn.dataset.hs) {
      case 'exit':
        this.exitGame();
        break;
      case 'ready':
        if (this.localIsHider && this.phase === 'hiding' && this.hiddenSpotId) this.startSeeking();
        break;
      case 'unhide':
        this.unlockSpot();
        break;
      case 'noise':
        this.makeNoise();
        break;
    }
  }

  private makeNoise(): void {
    if (!this.cfg || !this.localIsHider || this.phase !== 'seeking' || this.noiseUsed) return;
    this.noiseUsed = true;
    const sound: 'meow' | 'musicbox' = Math.random() < 0.5 ? 'meow' : 'musicbox';
    const seeker = this.hooks.getRemotePlayer();
    const spot = getHsSpot(this.hiddenSpotId);
    const sameFloor = Boolean(seeker && spot && seeker.floor === spot.floor);
    this.hooks.send({ k: 'noise', gameId: this.cfg.gameId, sound, sameFloor }, true);
    if (sound === 'meow') this.hooks.playMeow();
    else this.hooks.playMusicBox();
    this.hooks.toast(sound === 'meow' ? '🐱 你学了一声猫叫「喵～」干扰对方！' : '🎶 你拧响了一段八音盒旋律干扰对方！');
    this.renderPanel();
    this.lastTimerSec = -1;
  }

  private renderCurtain(): void {
    const show = this.phase === 'hiding' && !this.localIsHider;
    this.curtainEl.classList.toggle('hidden', !show);
    if (!show) {
      this.curtainEl.innerHTML = '';
      return;
    }
    this.curtainEl.innerHTML = `
      <div class="hs-curtain-inner">
        <div class="hs-curtain-emoji">🙈</div>
        <div class="hs-curtain-title">闭上眼睛数数中…</div>
        <div class="hs-curtain-timer" data-hs-curtain-timer>20</div>
        <div class="hs-curtain-status ${this.partnerHidden ? 'ready' : ''}">${
          this.partnerHidden ? '✅ 对方已经藏好了，马上开始找！' : '🤫 对方正在偷偷寻找藏身之处…'
        }</div>
        <div class="hs-curtain-tip">本局范围：${this.cfg ? this.zonesText(this.cfg.zones) : ''}${
          this.cfg?.blackout ? ' · 🕯️ 烛光停电模式' : ''
        }</div>
        <button type="button" class="hs-btn ghost small" data-hs="exit">退出捉迷藏</button>
      </div>
    `;
  }

  private showHintPop(title: string, text: string): void {
    this.hintPopEl.innerHTML = `<div class="hs-hint-pop-title">${this.esc(title)}</div><div>${this.esc(text)}</div>`;
    this.hintPopEl.classList.remove('hidden');
    this.hintPopEl.classList.remove('show');
    void this.hintPopEl.offsetWidth;
    this.hintPopEl.classList.add('show');
    window.clearTimeout((this.hintPopEl as unknown as { _t?: number })._t);
    (this.hintPopEl as unknown as { _t?: number })._t = window.setTimeout(() => {
      this.hintPopEl.classList.add('hidden');
    }, 5200);
  }

  private burstConfetti(): void {
    const colors = ['#f28c6b', '#f6c85f', '#7cb686', '#83b8d6', '#e68fb4', '#fff3d6'];
    const frag = document.createDocumentFragment();
    for (let i = 0; i < 60; i++) {
      const p = document.createElement('i');
      p.className = 'hs-confetti-piece';
      p.style.left = `${Math.random() * 100}vw`;
      p.style.background = colors[i % colors.length];
      p.style.animationDelay = `${Math.random() * 0.6}s`;
      p.style.animationDuration = `${2.2 + Math.random() * 1.6}s`;
      p.style.setProperty('--drift', `${(Math.random() - 0.5) * 160}px`);
      p.style.setProperty('--rot', `${Math.round(Math.random() * 720 - 360)}deg`);
      frag.appendChild(p);
    }
    this.confettiEl.appendChild(frag);
    window.setTimeout(() => {
      this.confettiEl.innerHTML = '';
    }, 4600);
  }

  private esc(s: string): string {
    return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);
  }
}
