import { tx } from '../../i18n';
import { LanternAudioEngine } from './lanternAudio';
import {
  ACT1_PANTUN,
  ACT1_SOLUTION,
  ACT1_XUAN_PAPER,
  ACT2_SOLUTION,
  ALTAR_SLOTS,
  ARCHIVE_RETROSPECTIVE,
  BOOKSHELF_CHAR_OPTIONS,
  CHARACTER_CARDS,
  DIARY_FRAGMENT,
  ICON_DIAL_OPTIONS,
  LANTERN_ASSETS,
  LANTERN_KEEPSAKES,
  PUPPET_DEFS,
  escapeLanternHtml,
  formatCompletionDate,
  type LanternAct,
  type LanternDirectionId,
  type LanternIconDialId,
  type LanternKeepsakeId,
  type LanternPuppetId,
  type LanternRole,
} from './lanternData';
import type { PartyGameHooks, PartyGameMsg, PartySlot } from './types';

type ActivePanel =
  | null
  | 'clock'
  | 'xuan'
  | 'abacus'
  | 'pantun'
  | 'coffee'
  | 'teak'
  | 'wayang'
  | 'curtain'
  | 'bookshelf'
  | 'diary'
  | 'altar';

type ArchiveLang = 'zh' | 'id' | 'bi';

interface RainParticle {
  x: number;
  y: number;
  len: number;
  speed: number;
  alpha: number;
}

interface MoteParticle {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  alpha: number;
  phase: number;
}

export class LanternMansionGame {
  private hooks: PartyGameHooks;
  private audio = new LanternAudioEngine();

  private overlay: HTMLDivElement;
  private stageEl: HTMLDivElement;
  private rainCanvas: HTMLCanvasElement;
  private rainCtx: CanvasRenderingContext2D;
  private uiLayer: HTMLDivElement;
  private modalLayer: HTMLDivElement;

  private isOpen = false;
  private phase: 'lobby' | 'playing' = 'lobby';
  private startedOnline = false;
  private gameId = '';

  // Role & perspective
  private myRole: LanternRole = 'cn';
  private viewRole: LanternRole = 'cn'; // Only differs from myRole in offline/solo debug toggle
  private claimedRoles: Partial<Record<PartySlot, LanternRole>> = {};

  // Act & puzzle state (synchronized)
  private act: LanternAct = 1;
  private abacus: [number, number, number] = [0, 0, 0];
  private abacusSolved = false;
  private dialHour = 12;
  private dialMinute = 0;
  private dialIcon: LanternIconDialId = 'tea';
  private dialSolved = false;

  private puppets: Array<LanternPuppetId | null> = [null, null, null];
  private puppetsAligned = false;
  private selectedPuppetToPlace: LanternPuppetId | null = null;
  private lampClose = true;
  private bookshelfChars: [string, string, string] = ['南', '思', '暗'];
  private bookshelfSolved = false;

  private altarSlots: Partial<Record<LanternDirectionId, LanternKeepsakeId | null>> = {};
  private selectedKeepsake: LanternKeepsakeId | null = null;
  private wrongAltarDirs: string[] = [];
  private completedAt: number | null = null;

  // UI overlays & effects
  private activePanel: ActivePanel = null;
  private showHint = false;
  private showGlossary = false;
  private silenceCaption: string | null = null;
  private silenceFrozen = false;
  private silenceTimer: number | null = null;
  private thirdHandActive = false;
  private thirdHandTimer: number | null = null;
  private transitionTimer: number | null = null;

  // Archive folio state
  private archiveOpen = false;
  private archivePage: 0 | 1 | 2 = 0;
  private archiveLang: ArchiveLang = 'bi';
  private archiveAutoTimer: number | null = null;

  // Rain & golden motes RAF loop
  private rafId: number | null = null;
  private lastRafMs = 0;
  private raindrops: RainParticle[] = [];
  private motes: MoteParticle[] = [];
  private canvasW = 1280;
  private canvasH = 720;
  private resizeHandler: () => void;

  constructor(hooks: PartyGameHooks) {
    this.hooks = hooks;

    this.overlay = document.createElement('div');
    this.overlay.className = 'lm-overlay hidden';
    this.overlay.id = 'lantern-mansion-modal';

    this.stageEl = document.createElement('div');
    this.stageEl.className = 'lm-stage';
    this.overlay.appendChild(this.stageEl);

    this.rainCanvas = document.createElement('canvas');
    this.rainCanvas.className = 'lm-rain-canvas';
    this.stageEl.appendChild(this.rainCanvas);
    this.rainCtx = this.rainCanvas.getContext('2d')!;

    this.uiLayer = document.createElement('div');
    this.uiLayer.className = 'lm-ui-layer';
    this.stageEl.appendChild(this.uiLayer);

    this.modalLayer = document.createElement('div');
    this.modalLayer.className = 'lm-modal-layer hidden';
    this.stageEl.appendChild(this.modalLayer);

    this.modalLayer.addEventListener('click', (e) => {
      if (e.target === this.modalLayer && !this.archiveOpen) {
        this.activePanel = null;
        this.showHint = false;
        this.renderModal();
      }
    });

    this.resizeHandler = () => this.resizeCanvas();
    document.body.appendChild(this.overlay);
    this.seedParticles();
  }

  public get openState(): boolean {
    return this.isOpen;
  }

  public isActiveMatch(): boolean {
    return this.isOpen && this.phase === 'playing' && this.act < 4;
  }

  private getMySlot(): PartySlot {
    return this.hooks.getRole() === 'guest' ? 'guest' : 'host';
  }

  private isOnline(): boolean {
    return this.hooks.isConnected() && this.hooks.getRole() !== 'solo';
  }

  private isSoloDebugAllowed(): boolean {
    return !this.isOnline();
  }

  private getPartnerName(): string {
    return this.isOnline() ? this.hooks.getPartnerName() : tx('单人调试', 'Mode Solo');
  }

  private getRoleLabel(role: LanternRole): string {
    return role === 'cn' ? tx('中式正堂 · 林砚秋', 'Ruang Tengah · Lin Yanqiu') : tx('爪哇后廊 · 拉蒂', 'Veranda Jawa · Ratri');
  }

  private ensureGameId(): string {
    if (!this.gameId) {
      this.gameId = `lm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    }
    return this.gameId;
  }

  public open(): void {
    this.isOpen = true;
    this.overlay.classList.remove('hidden');
    window.addEventListener('resize', this.resizeHandler);
    this.resizeCanvas();
    this.startRaf();
    this.audio.unlock();
    if (this.act === 4) this.audio.switchToMorningHarmony();
    else this.audio.start();

    if (this.isOnline() && this.gameId) {
      this.hooks.sendPacket({ game: 'lantern', k: 'sync_req', gameId: this.gameId });
    }
    this.render();
  }

  public close(notify = true): void {
    if (!this.isOpen) return;
    if (notify && this.startedOnline && this.phase === 'playing') {
      this.hooks.sendPacket({
        game: 'lantern',
        k: 'exit',
        gameId: this.gameId || null,
        byName: this.hooks.getLocalName(),
      });
    }
    this.isOpen = false;
    this.overlay.classList.add('hidden');
    this.activePanel = null;
    this.archiveOpen = false;
    this.stopRaf();
    this.clearTimers();
    this.audio.stop();
    window.removeEventListener('resize', this.resizeHandler);
  }

  public refreshConnectionState(): void {
    if (this.isOnline()) {
      // Strictly keep player locked to their assigned perspective once connected online
      this.viewRole = this.myRole;
    }
    if (this.isOpen) this.render();
  }

  public refreshLanguage(): void {
    if (this.isOpen) this.render();
  }

  public resyncOnReconnect(): void {
    if (!this.isOnline() || !this.gameId) return;
    this.hooks.sendPacket({ game: 'lantern', k: 'sync_req', gameId: this.gameId });
    if (this.phase === 'playing') {
      this.sendFullSync();
    }
  }

  private clearTimers(): void {
    if (this.silenceTimer !== null) window.clearTimeout(this.silenceTimer);
    if (this.thirdHandTimer !== null) window.clearTimeout(this.thirdHandTimer);
    if (this.transitionTimer !== null) window.clearTimeout(this.transitionTimer);
    if (this.archiveAutoTimer !== null) window.clearTimeout(this.archiveAutoTimer);
    this.silenceTimer = null;
    this.thirdHandTimer = null;
    this.transitionTimer = null;
    this.archiveAutoTimer = null;
  }

  private resetGameState(keepRoles = false): void {
    this.clearTimers();
    this.act = 1;
    this.abacus = [0, 0, 0];
    this.abacusSolved = false;
    this.dialHour = 12;
    this.dialMinute = 0;
    this.dialIcon = 'tea';
    this.dialSolved = false;

    this.puppets = [null, null, null];
    this.puppetsAligned = false;
    this.selectedPuppetToPlace = null;
    this.lampClose = true;
    this.bookshelfChars = ['南', '思', '暗'];
    this.bookshelfSolved = false;

    this.altarSlots = {};
    this.selectedKeepsake = null;
    this.wrongAltarDirs = [];
    this.completedAt = null;

    this.activePanel = null;
    this.showHint = false;
    this.showGlossary = false;
    this.silenceCaption = null;
    this.silenceFrozen = false;
    this.thirdHandActive = false;
    this.archiveOpen = false;
    this.archivePage = 0;

    if (!keepRoles) {
      this.claimedRoles = {};
    }
  }

  private pickLobbyRole(role: LanternRole): void {
    this.audio.unlock();
    this.audio.playWoodClick(560);
    this.myRole = role;
    this.viewRole = role;
    const slot = this.getMySlot();
    this.claimedRoles[slot] = role;
    this.ensureGameId();

    if (this.isOnline()) {
      this.hooks.sendPacket({
        game: 'lantern',
        k: 'role_pick',
        gameId: this.gameId,
        role,
        slot,
        senderName: this.hooks.getLocalName(),
      });
    }
    this.render();
  }

  private startGame(): void {
    this.audio.unlock();
    this.audio.playBrassChime(440);
    this.startedOnline = this.isOnline();
    this.gameId = this.ensureGameId();
    this.resetGameState(true);
    this.phase = 'playing';
    this.viewRole = this.myRole;
    this.claimedRoles[this.getMySlot()] = this.myRole;
    this.audio.start();

    if (this.startedOnline) {
      this.hooks.sendPacket({
        game: 'lantern',
        k: 'start',
        gameId: this.gameId,
        role: this.myRole,
        starterName: this.hooks.getLocalName(),
      });
      this.hooks.onSystemChat(`🕯️ ${this.hooks.getLocalName()} 点亮了《雨夜守灯 · Penjaga Lentera》的旧宅油灯，邀你共破百年之谜。`);
    }
    this.render();
  }

  private sendFullSync(): void {
    if (!this.isOnline() || !this.gameId) return;
    this.hooks.sendPacket({
      game: 'lantern',
      k: 'sync',
      gameId: this.gameId,
      act: this.act,
      abacus: [...this.abacus] as [number, number, number],
      abacusSolved: this.abacusSolved,
      dialHour: this.dialHour,
      dialMinute: this.dialMinute,
      dialIcon: this.dialIcon,
      dialSolved: this.dialSolved,
      puppets: [...this.puppets],
      puppetsAligned: this.puppetsAligned,
      bookshelfChars: [...this.bookshelfChars] as [string, string, string],
      bookshelfSolved: this.bookshelfSolved,
      altarSlots: { ...this.altarSlots },
      completedAt: this.completedAt,
      roles: { ...this.claimedRoles },
    });
  }

  public handleMessage(msg: PartyGameMsg): void {
    if (msg.game !== 'lantern') return;
    switch (msg.k) {
      case 'role_pick': {
        this.gameId = msg.gameId || this.gameId;
        this.claimedRoles[msg.slot] = msg.role;
        // If partner claimed the same role while still in lobby, gently nudge to the complementary side
        if (this.phase === 'lobby' && this.myRole === msg.role && msg.slot !== this.getMySlot()) {
          this.myRole = msg.role === 'cn' ? 'id' : 'cn';
          this.viewRole = this.myRole;
          this.claimedRoles[this.getMySlot()] = this.myRole;
          this.hooks.onToast(tx(`${msg.senderName} 选择了另一视角，已为你切换至互补房间`, `${msg.senderName} memilih ruang lain, peranmu disesuaikan`));
        }
        if (this.isOpen) this.render();
        break;
      }
      case 'start': {
        this.gameId = msg.gameId;
        this.startedOnline = true;
        const partnerSlot: PartySlot = this.getMySlot() === 'host' ? 'guest' : 'host';
        this.claimedRoles[partnerSlot] = msg.role;
        this.myRole = msg.role === 'cn' ? 'id' : 'cn';
        this.viewRole = this.myRole;
        this.claimedRoles[this.getMySlot()] = this.myRole;
        this.resetGameState(true);
        this.phase = 'playing';
        if (this.isOpen) {
          this.audio.start();
          this.render();
        } else {
          this.hooks.onToast(tx(`🕯️ ${msg.starterName} 开启了《雨夜守灯》，快来小游戏大厅赴约！`, `🕯️ ${msg.starterName} membuka Penjaga Lentera!`));
        }
        break;
      }
      case 'abacus': {
        if (msg.gameId !== this.gameId) return;
        this.abacus = [...msg.rods] as [number, number, number];
        const newlySolved = !this.abacusSolved && msg.solved;
        this.abacusSolved = this.abacusSolved || msg.solved;
        if (newlySolved) {
          this.audio.playBrassChime(587);
          this.hooks.onToast(tx('✨ 中式正堂的算盘已归位！', '✨ Sempoa ruang tengah telah terbuka!'));
        }
        this.checkAct1Completion();
        if (this.isOpen) this.render();
        break;
      }
      case 'teak_dial': {
        if (msg.gameId !== this.gameId) return;
        this.dialHour = msg.hour;
        this.dialMinute = msg.minute;
        this.dialIcon = msg.icon;
        const newlySolved = !this.dialSolved && msg.solved;
        this.dialSolved = this.dialSolved || msg.solved;
        if (newlySolved) {
          this.audio.playBrassChime(659);
          this.hooks.onToast(tx('✨ 爪哇后廊的柚木暗盒已弹开！', '✨ Kotak kayu jati di veranda telah terbuka!'));
        }
        this.checkAct1Completion();
        if (this.isOpen) this.render();
        break;
      }
      case 'puppets': {
        if (msg.gameId !== this.gameId) return;
        this.puppets = [...msg.order];
        const newlyAligned = !this.puppetsAligned && msg.aligned;
        this.puppetsAligned = msg.aligned;
        if (newlyAligned && this.isOpen) {
          this.audio.playBrassChime(523);
          if (this.viewRole === 'cn') {
            this.hooks.onToast(tx('🕯️ 白幕布上的皮影与墨迹完全拼合了！快去查看幕布。', '🕯️ Bayangan wayang menyatu sempurna di layar!'));
          }
        }
        if (this.isOpen) this.render();
        break;
      }
      case 'bookshelf': {
        if (msg.gameId !== this.gameId) return;
        this.bookshelfChars = [...msg.chars] as [string, string, string];
        if (msg.solved && !this.bookshelfSolved) {
          this.triggerAct2Complete();
        }
        if (this.isOpen) this.render();
        break;
      }
      case 'altar': {
        if (msg.gameId !== this.gameId) return;
        this.altarSlots = { ...msg.slots };
        this.wrongAltarDirs = [];
        this.audio.playWoodClick(490);
        if (this.isOpen) this.render();
        break;
      }
      case 'altar_ignite': {
        if (msg.gameId !== this.gameId) return;
        if (msg.success) {
          this.completedAt = msg.completedAt ?? Date.now();
          this.triggerEndingSequence();
        } else {
          this.wrongAltarDirs = msg.wrongDirs ?? [];
          this.audio.playMismatchSoft();
          this.hooks.onToast(tx('仍有方位与五行历法未能相应，请再核对一下。', 'Masih ada arah yang belum selaras dengan Pasaran.'));
          if (this.isOpen) this.render();
        }
        break;
      }
      case 'sync_req': {
        if (this.phase === 'playing') {
          this.sendFullSync();
        }
        break;
      }
      case 'sync': {
        if (msg.gameId && this.gameId && msg.gameId !== this.gameId) {
          // Adopt incoming active match if we are still in lobby
          if (this.phase === 'lobby') this.gameId = msg.gameId;
          else return;
        }
        this.gameId = msg.gameId || this.gameId;
        this.act = msg.act;
        this.abacus = [...msg.abacus] as [number, number, number];
        this.abacusSolved = msg.abacusSolved;
        this.dialHour = msg.dialHour;
        this.dialMinute = msg.dialMinute;
        this.dialIcon = msg.dialIcon;
        this.dialSolved = msg.dialSolved;
        this.puppets = [...msg.puppets];
        this.puppetsAligned = msg.puppetsAligned;
        this.bookshelfChars = [...msg.bookshelfChars] as [string, string, string];
        this.bookshelfSolved = msg.bookshelfSolved;
        this.altarSlots = { ...msg.altarSlots };
        this.completedAt = msg.completedAt;
        this.claimedRoles = { ...this.claimedRoles, ...msg.roles };
        if (this.isOpen) {
          if (this.act === 4) this.audio.switchToMorningHarmony();
          this.render();
        }
        break;
      }
      case 'reset': {
        this.resetGameState(true);
        this.phase = 'playing';
        this.audio.start();
        this.hooks.onToast(tx(`🔄 ${msg.starterName} 重置了《雨夜守灯》，重新点亮雨夜。`, `🔄 ${msg.starterName} mengulang kisah malam hujan.`));
        if (this.isOpen) this.render();
        break;
      }
      case 'exit': {
        this.hooks.onToast(tx(`🕯️ ${msg.byName} 暂时离开了旧宅`, `🕯️ ${msg.byName} meninggalkan rumah tua sebentar`));
        break;
      }
    }
  }

  // ===== Silence Drop & Act Transitions =====
  private triggerSilence(captionZh: string, captionId: string, durationMs = 3000, toEnding = false, after?: () => void): void {
    this.silenceFrozen = true;
    this.silenceCaption = tx(captionZh, captionId);
    this.audio.triggerSilenceDrop(durationMs, toEnding);
    this.renderHudSilence();

    if (this.silenceTimer !== null) window.clearTimeout(this.silenceTimer);
    this.silenceTimer = window.setTimeout(() => {
      this.silenceTimer = null;
      this.silenceFrozen = false;
      this.silenceCaption = null;
      this.renderHudSilence();
      after?.();
    }, durationMs);
  }

  private checkAct1Completion(): void {
    if (this.act !== 1 || !this.abacusSolved || !this.dialSolved) return;
    this.activePanel = null;
    this.showHint = false;
    this.triggerSilence(
      '……雨声与钟声骤停三秒，屏风后透出第一缕暖光……',
      '……Hujan & detak jam terhenti 3 detik, cahaya hangat menyala di balik sekat……',
      3000,
      false,
      () => {
        this.act = 2;
        this.audio.playBrassChime(440);
        this.hooks.onToast(
          tx(
            '✨ 第一幕解开！获得信物：旧怀表（正堂）& 白茉莉（后廊）。屏风幕布已开启！',
            '✨ Babak I terbuka! Ditemukan: Jam Saku & Melati Putih. Layar Wayang kini terang!'
          )
        );
        this.render();
      }
    );
    this.render();
  }

  private triggerAct2Complete(): void {
    if (this.bookshelfSolved) return;
    this.bookshelfSolved = true;
    this.thirdHandActive = true;
    this.activePanel = 'curtain';

    this.triggerSilence(
      '……雨声骤停三秒。幕布边缘，一只温柔的手将油灯往前推亮了半寸……',
      '……Hujan terhenti 3 detik. Tangan lembut mendorong lentera setengah inci lebih terang……',
      3000,
      false,
      () => {
        this.thirdHandActive = false;
        this.activePanel = 'diary';
        this.render();
      }
    );
    this.render();
  }

  private enterAct3FromDiary(): void {
    this.act = 3;
    this.activePanel = 'altar';
    this.showHint = false;
    this.audio.playBrassChime(523.25);
    this.hooks.onToast(
      tx(
        '🕯️ 隔断完全展开！五件信物齐聚，请将它们放入五行 × Pasaran 对应方位。',
        '🕯️ Sekat terbuka! Tempatkan 5 kenangan sesuai arah 五行 × Pasaran.'
      )
    );
    this.render();
  }

  private triggerEndingSequence(): void {
    if (this.act === 4) return;
    this.activePanel = null;
    this.showHint = false;
    this.act = 4;
    if (!this.completedAt) this.completedAt = Date.now();

    this.triggerSilence(
      '……五方灯火齐明。雨停了，第一道晨光洒入庭院……',
      '……Kelima lentera menyala serentak. Hujan reda, fajar keemasan tiba……',
      3000,
      true,
      () => {
        this.hooks.onCelebrationBurst();
        this.hooks.onSystemChat(
          `🌅 ${this.hooks.getLocalName()} 点亮了《雨夜守灯 · Penjaga Lentera》的百年守夜灯，迎来清晨暖阳庭院！`,
          true
        );
      }
    );
    this.render();

    if (this.archiveAutoTimer !== null) window.clearTimeout(this.archiveAutoTimer);
    this.archiveAutoTimer = window.setTimeout(() => {
      this.archiveAutoTimer = null;
      if (this.isOpen && this.act === 4) {
        this.archiveOpen = true;
        this.archivePage = 0;
        this.renderModal();
      }
    }, 4400);
  }

  // ===== Puzzle Mutation Handlers =====
  private toggleHeavenBead(rodIdx: number): void {
    if (this.abacusSolved) return;
    this.audio.playWoodClick(640);
    const val = this.abacus[rodIdx];
    const hasHeaven = val >= 5;
    const earth = val % 5;
    const next = (hasHeaven ? 0 : 5) + earth;
    this.abacus[rodIdx] = next;
    this.checkAndSyncAbacus();
  }

  private clickEarthBead(rodIdx: number, beadNum: number): void {
    if (this.abacusSolved) return;
    this.audio.playWoodClick(480 + beadNum * 40);
    const val = this.abacus[rodIdx];
    const heaven = val >= 5 ? 5 : 0;
    const curEarth = val % 5;
    // Clicking an active bead lowers from it down; clicking an inactive bead raises up to it
    const nextEarth = beadNum <= curEarth ? beadNum - 1 : beadNum;
    this.abacus[rodIdx] = heaven + nextEarth;
    this.checkAndSyncAbacus();
  }

  private checkAndSyncAbacus(): void {
    const solved =
      this.abacus[0] === ACT1_SOLUTION.abacus[0] &&
      this.abacus[1] === ACT1_SOLUTION.abacus[1] &&
      this.abacus[2] === ACT1_SOLUTION.abacus[2];
    if (solved) {
      this.abacusSolved = true;
      this.audio.playBrassChime(587.33);
    }
    if (this.isOnline()) {
      this.hooks.sendPacket({
        game: 'lantern',
        k: 'abacus',
        gameId: this.ensureGameId(),
        rods: [...this.abacus] as [number, number, number],
        solved: this.abacusSolved,
      });
    }
    if (this.abacusSolved) {
      this.hooks.onToast(tx('✨ 算盘清响落定——「5-2-7」，正堂机括已松动！', '✨ Sempoa berbunyi lembut — 5-2-7 terbuka!'));
      this.checkAct1Completion();
    }
    this.renderModal();
    this.renderUi();
  }

  private stepTeakDial(part: 'hour' | 'minute', delta: number): void {
    if (this.dialSolved) return;
    this.audio.playWoodClick(part === 'hour' ? 390 : 510);
    if (part === 'hour') {
      let h = this.dialHour + delta;
      if (h < 1) h = 12;
      if (h > 12) h = 1;
      this.dialHour = h;
    } else {
      let m = this.dialMinute + delta * 5;
      if (m < 0) m = 55;
      if (m > 55) m = 0;
      this.dialMinute = m;
    }
    this.checkAndSyncTeakDial();
  }

  private pickTeakIcon(icon: LanternIconDialId): void {
    if (this.dialSolved) return;
    this.audio.playWoodClick(600);
    this.dialIcon = icon;
    this.checkAndSyncTeakDial();
  }

  private checkAndSyncTeakDial(): void {
    const solved =
      this.dialHour === ACT1_SOLUTION.dialHour &&
      this.dialMinute === ACT1_SOLUTION.dialMinuteNine * 5 &&
      this.dialIcon === ACT1_SOLUTION.dialIcon;
    if (solved) {
      this.dialSolved = true;
      this.audio.playBrassChime(659.25);
    }
    if (this.isOnline()) {
      this.hooks.sendPacket({
        game: 'lantern',
        k: 'teak_dial',
        gameId: this.ensureGameId(),
        hour: this.dialHour,
        minute: this.dialMinute,
        icon: this.dialIcon,
        solved: this.dialSolved,
      });
    }
    if (this.dialSolved) {
      this.hooks.onToast(tx('✨ 咔哒轻响——柚木暗盒应声开启，淡淡茉莉香溢了出来！', '✨ Klik pelan — kotak jati terbuka harum melati!'));
      this.checkAct1Completion();
    }
    this.renderModal();
    this.renderUi();
  }

  private clickPuppetSlot(slotIdx: number): void {
    if (this.bookshelfSolved) return;
    this.audio.playPaperTap();
    const existing = this.puppets[slotIdx];
    if (this.selectedPuppetToPlace) {
      // Remove selected puppet from any other slot first
      const prevIdx = this.puppets.indexOf(this.selectedPuppetToPlace);
      if (prevIdx !== -1 && prevIdx !== slotIdx) {
        this.puppets[prevIdx] = existing;
      }
      this.puppets[slotIdx] = this.selectedPuppetToPlace;
      this.selectedPuppetToPlace = null;
    } else if (existing) {
      this.selectedPuppetToPlace = existing;
      this.puppets[slotIdx] = null;
    }

    this.puppetsAligned =
      this.puppets[0] === ACT2_SOLUTION.puppetOrder[0] &&
      this.puppets[1] === ACT2_SOLUTION.puppetOrder[1] &&
      this.puppets[2] === ACT2_SOLUTION.puppetOrder[2];

    if (this.puppetsAligned) {
      this.audio.playBrassChime(523.25);
    }
    if (this.isOnline()) {
      this.hooks.sendPacket({
        game: 'lantern',
        k: 'puppets',
        gameId: this.ensureGameId(),
        order: [...this.puppets],
        aligned: this.puppetsAligned,
      });
    }
    this.renderModal();
    this.renderUi();
  }

  private stepBookshelfChar(idx: number, delta: number): void {
    if (this.bookshelfSolved) return;
    this.audio.playWoodClick(440 + idx * 55);
    const list = BOOKSHELF_CHAR_OPTIONS[idx];
    const cur = list.indexOf(this.bookshelfChars[idx] as never);
    const next = ((cur === -1 ? 0 : cur) + delta + list.length) % list.length;
    this.bookshelfChars[idx] = list[next];
    this.renderModal();
  }

  private tryUnlockBookshelf(): void {
    if (this.bookshelfSolved) return;
    const solved =
      this.bookshelfChars[0] === ACT2_SOLUTION.bookshelfCode[0] &&
      this.bookshelfChars[1] === ACT2_SOLUTION.bookshelfCode[1] &&
      this.bookshelfChars[2] === ACT2_SOLUTION.bookshelfCode[2];
    if (this.isOnline()) {
      this.hooks.sendPacket({
        game: 'lantern',
        k: 'bookshelf',
        gameId: this.ensureGameId(),
        chars: [...this.bookshelfChars] as [string, string, string],
        solved,
      });
    }
    if (solved) {
      this.triggerAct2Complete();
    } else {
      this.audio.playMismatchSoft();
      this.hooks.onToast(tx('暗格纹丝未动——请再结合白幕布上的完整拼合字迹。', 'Laci belum terbuka — periksa kembali aksara di layar kelir.'));
    }
  }

  private clickAltarSlot(dir: LanternDirectionId): void {
    if (this.act !== 3) return;
    this.wrongAltarDirs = [];
    const cur = this.altarSlots[dir] ?? null;

    if (this.selectedKeepsake) {
      // Only allow moving a keepsake we own (in online mode); in solo debug allow active view's keepsakes
      const item = LANTERN_KEEPSAKES[this.selectedKeepsake];
      if (item.owner !== this.viewRole) return;

      // Remove from previous slot if already placed
      (Object.keys(this.altarSlots) as LanternDirectionId[]).forEach((k) => {
        if (this.altarSlots[k] === this.selectedKeepsake) {
          this.altarSlots[k] = null;
        }
      });
      this.altarSlots[dir] = this.selectedKeepsake;
      this.selectedKeepsake = null;
      this.audio.playWoodClick(590);
      this.syncAltarSlots();
    } else if (cur) {
      const owner = LANTERN_KEEPSAKES[cur].owner;
      if (owner === this.viewRole) {
        this.altarSlots[dir] = null;
        this.selectedKeepsake = cur;
        this.audio.playWoodClick(420);
        this.syncAltarSlots();
      } else {
        this.hooks.onToast(
          tx(
            `此信物属于${owner === 'cn' ? '林砚秋（正堂）' : '拉蒂（后廊）'}，如需挪动请告诉对方。`,
            `Kenangan ini milik ${owner === 'cn' ? 'Lin Yanqiu' : 'Ratri'}.`
          )
        );
      }
    }
    this.renderModal();
  }

  private syncAltarSlots(): void {
    if (this.isOnline()) {
      this.hooks.sendPacket({
        game: 'lantern',
        k: 'altar',
        gameId: this.ensureGameId(),
        slots: { ...this.altarSlots },
      });
    }
  }

  private tryIgniteAltar(): void {
    const wrongDirs: string[] = [];
    for (const s of ALTAR_SLOTS) {
      if (this.altarSlots[s.direction] !== s.correctKeepsake) {
        wrongDirs.push(s.direction);
      }
    }
    const success = wrongDirs.length === 0;
    const ts = success ? Date.now() : undefined;
    if (this.isOnline()) {
      this.hooks.sendPacket({
        game: 'lantern',
        k: 'altar_ignite',
        gameId: this.ensureGameId(),
        success,
        completedAt: ts,
        wrongDirs,
      });
    }
    if (success) {
      this.completedAt = ts ?? Date.now();
      this.triggerEndingSequence();
    } else {
      this.wrongAltarDirs = wrongDirs;
      this.audio.playMismatchSoft();
      this.hooks.onToast(
        tx(
          `仍有 ${wrongDirs.length} 处方位与星历未合，请与伙伴对照五行与 Pasaran 再微调。`,
          `Masih ada ${wrongDirs.length} arah yang belum selaras.`
        )
      );
      this.renderModal();
    }
  }

  // ===== Main Rendering =====
  private render(): void {
    const isEnding = this.act === 4;
    this.stageEl.dataset.act = String(this.act);
    this.stageEl.dataset.role = this.viewRole;
    this.stageEl.classList.toggle('is-ending', isEnding);
    this.stageEl.classList.toggle('is-silenced', this.silenceFrozen);
    this.stageEl.classList.toggle('is-warm-screen', this.act >= 2);
    this.renderUi();
    this.renderModal();
  }

  private renderHudSilence(): void {
    const el = this.uiLayer.querySelector('.lm-silence-banner');
    if (this.silenceCaption) {
      if (el) {
        el.textContent = this.silenceCaption;
        el.classList.remove('hidden');
      } else {
        this.renderUi();
      }
    } else if (el) {
      el.classList.add('hidden');
    }
    this.stageEl.classList.toggle('is-silenced', this.silenceFrozen);
  }

  private renderUi(): void {
    const isEnding = this.act === 4;
    const online = this.isOnline();

    // Ensure persistent background layers so crossfades dissolve smoothly without flicker
    let bgWrap = this.stageEl.querySelector<HTMLDivElement>('.lm-bg-wrap');
    if (!bgWrap) {
      bgWrap = document.createElement('div');
      bgWrap.className = 'lm-bg-wrap';
      bgWrap.innerHTML = `
        <div class="lm-bg-layer lm-bg-cn" style="background-image:url('${LANTERN_ASSETS.roomCnRain}')"></div>
        <div class="lm-bg-layer lm-bg-id" style="background-image:url('${LANTERN_ASSETS.roomIdRain}')"></div>
        <div class="lm-bg-layer lm-bg-morning" style="background-image:url('${LANTERN_ASSETS.endingMorning}')"></div>
        <div class="lm-atmosphere-vignette"></div>
        <div class="lm-lamp-glow pos-cn"></div>
      `;
      this.stageEl.insertBefore(bgWrap, this.rainCanvas);
    }
    bgWrap.querySelector('.lm-bg-cn')?.classList.toggle('active', !isEnding && this.viewRole === 'cn');
    bgWrap.querySelector('.lm-bg-id')?.classList.toggle('active', !isEnding && this.viewRole === 'id');
    bgWrap.querySelector('.lm-bg-morning')?.classList.toggle('active', isEnding);
    const glowEl = bgWrap.querySelector('.lm-lamp-glow');
    if (glowEl) {
      glowEl.classList.toggle('pos-cn', this.viewRole === 'cn');
      glowEl.classList.toggle('pos-id', this.viewRole === 'id');
    }

    if (this.phase === 'lobby') {
      this.uiLayer.innerHTML = this.buildLobbyHtml(online);
      this.bindLobbyEvents();
      return;
    }

    const actTitles: Record<LanternAct, string> = {
      1: tx('第一幕 · 停摆的雨夜', 'Babak I · Malam Hujan'),
      2: tx('第二幕 · 幕后的第三只手', 'Babak II · Tangan Ketiga'),
      3: tx('第三幕 · 百年守灯人', 'Babak III · Penjaga Lentera'),
      4: tx('清晨 · 守夜灯长明', 'Fajar · Lentera Menyala'),
    };

    const statusBadge = this.hooks.isReconnecting()
      ? `<span class="lm-pill warn">${tx('重连中…', 'Menyambung…')}</span>`
      : online
        ? `<span class="lm-pill live">🟢 ${escapeLanternHtml(this.hooks.getPartnerName())}</span>`
        : `<span class="lm-pill solo">${tx('单人体验', 'Solo')}</span>`;

    const debugSwitchHtml = this.isSoloDebugAllowed() && !isEnding
      ? `
        <button type="button" class="lm-top-btn lm-debug-switch" data-lm-swap-view title="${tx('仅未联机时显示，便于单人体验双视角', 'Hanya tampil saat offline')}">
          ⇄ ${this.viewRole === 'cn' ? tx('切至拉蒂视角', 'Ke Veranda Ratri') : tx('切至林砚秋视角', 'Ke Ruang Lin')}
        </button>
      `
      : '';

    const hotspots = isEnding ? [] : this.getHotspotsForCurrentState();
    const hotspotsHtml = hotspots
      .map(
        (h) => `
        <button type="button" class="lm-hotspot ${h.done ? 'done' : ''} ${h.glow ? 'glow' : ''}"
          style="left:${h.x}%;top:${h.y}%;" data-lm-panel="${h.panel}">
          <span class="lm-hs-dot"></span>
          <span class="lm-hs-label">${h.icon} ${h.label}${h.done ? ' ✓' : ''}</span>
        </button>`
      )
      .join('');

    const dockHtml = isEnding
      ? `
        <div class="lm-ending-dock">
          <button type="button" class="lm-btn-gold" data-lm-open-archive>📖 ${tx('翻阅「百年羁绊档案」', 'Buka Arsip Seratus Tahun')}</button>
          <button type="button" class="lm-btn-ghost" data-lm-restart>↺ ${tx('重历雨夜', 'Ulangi Kisah')}</button>
          <button type="button" class="lm-btn-ghost" data-lm-exit>${tx('返回别墅', 'Kembali ke Vila')}</button>
        </div>
      `
      : `
        <div class="lm-dock-bar">
          ${hotspots
            .map(
              (h) => `
              <button type="button" class="lm-dock-btn ${h.done ? 'done' : ''} ${h.glow ? 'glow' : ''}" data-lm-panel="${h.panel}">
                <span class="lm-dock-ico">${h.icon}</span>
                <span class="lm-dock-txt">${h.label}${h.done ? ' ✓' : ''}</span>
              </button>`
            )
            .join('')}
        </div>
      `;

    const progressTip =
      this.act === 1
        ? `${tx('正堂算盘', 'Sempoa')}: ${this.abacusSolved ? '✓' : '…'} · ${tx('柚木暗盒', 'Kotak Jati')}: ${this.dialSolved ? '✓' : '…'}`
        : this.act === 2
          ? `${tx('皮影序位', 'Wayang')}: ${this.puppetsAligned ? '✓' : '…'} · ${tx('书柜暗格', 'Laci')}: ${this.bookshelfSolved ? '✓' : '…'}`
          : this.act === 3
            ? `${tx('已置入信物', 'Kenangan')}: ${Object.values(this.altarSlots).filter(Boolean).length}/5`
            : tx('雨已停歇，暖阳洒入中爪哇旧宅庭院。', 'Hujan telah reda, matahari pagi menghangatkan halaman.');

    this.uiLayer.innerHTML = `
      <div class="lm-topbar">
        <div class="lm-top-left">
          <div class="lm-act-title">${actTitles[this.act]}</div>
          <div class="lm-top-sub">
            <span class="lm-role-chip ${this.viewRole}">${this.viewRole === 'cn' ? tx('林砚秋 · 中式正堂', 'Lin Yanqiu · Tengah') : tx('拉蒂 · 爪哇后廊', 'Ratri · Veranda')}</span>
            ${statusBadge}
          </div>
        </div>
        <div class="lm-top-right">
          ${debugSwitchHtml}
          <button type="button" class="lm-top-btn" data-lm-mute>${this.audio.isMuted() ? '🔇' : '🔊'}</button>
          <button type="button" class="lm-top-btn" data-lm-exit>✕</button>
        </div>
      </div>

      <div class="lm-progress-whisper">${progressTip}</div>

      <div class="lm-silence-banner ${this.silenceCaption ? '' : 'hidden'}">${this.silenceCaption ?? ''}</div>

      <div class="lm-hotspots-layer">${hotspotsHtml}</div>

      ${dockHtml}
    `;

    this.bindPlayingEvents();
  }

  private getHotspotsForCurrentState(): Array<{
    panel: NonNullable<ActivePanel>;
    x: number;
    y: number;
    icon: string;
    label: string;
    done?: boolean;
    glow?: boolean;
  }> {
    if (this.viewRole === 'cn') {
      if (this.act === 1) {
        return [
          { panel: 'clock', x: 36, y: 34, icon: '🕰️', label: tx('停摆挂钟', 'Jam Dinding') },
          { panel: 'xuan', x: 52, y: 63, icon: '📜', label: tx('宣纸谜笺', 'Kertas Xuan'), glow: !this.dialSolved },
          { panel: 'abacus', x: 64, y: 65, icon: '🧮', label: tx('正堂算盘', 'Sempoa'), done: this.abacusSolved, glow: !this.abacusSolved },
        ];
      }
      if (this.act === 2) {
        return [
          { panel: 'curtain', x: 73, y: 44, icon: '🕯️', label: tx('白幕投影', 'Layar Kelir'), done: this.puppetsAligned, glow: true },
          { panel: 'bookshelf', x: 92, y: 52, icon: '🗄️', label: tx('书柜暗格', 'Laci Rahasia'), done: this.bookshelfSolved, glow: this.puppetsAligned && !this.bookshelfSolved },
          { panel: 'xuan', x: 52, y: 63, icon: '📜', label: tx('宣纸回看', 'Kertas Xuan') },
        ];
      }
      return [
        { panel: 'altar', x: 62, y: 58, icon: '🧭', label: tx('五行机关台', 'Meja Lima Arah'), glow: true },
        { panel: 'diary', x: 48, y: 62, icon: '📖', label: tx('合写日记', 'Buku Harian') },
      ];
    }

    // Javanese veranda (Ratri)
    if (this.act === 1) {
      return [
        { panel: 'pantun', x: 19, y: 56, icon: '📜', label: tx('情诗笺 Pantun', 'Pantun Cinta'), glow: !this.abacusSolved },
        { panel: 'coffee', x: 41, y: 63, icon: '☕', label: tx('咖啡与茉莉', 'Kopi & Melati') },
        { panel: 'teak', x: 35, y: 74, icon: '🧰', label: tx('柚木暗盒', 'Kotak Jati'), done: this.dialSolved, glow: !this.dialSolved },
      ];
    }
    if (this.act === 2) {
      return [
        { panel: 'wayang', x: 74, y: 70, icon: '🎭', label: tx('皮影戏箱', 'Peti Wayang'), done: this.puppetsAligned, glow: !this.puppetsAligned },
        { panel: 'pantun', x: 19, y: 56, icon: '📜', label: tx('情诗回看', 'Pantun Cinta') },
      ];
    }
    return [
      { panel: 'altar', x: 55, y: 52, icon: '🧭', label: tx('Pasaran 机关台', 'Meja Pasaran'), glow: true },
      { panel: 'diary', x: 36, y: 60, icon: '📖', label: tx('合写日记', 'Buku Harian') },
    ];
  }

  private buildLobbyHtml(online: boolean): string {
    const partnerSlot: PartySlot = this.getMySlot() === 'host' ? 'guest' : 'host';
    const partnerRole = this.claimedRoles[partnerSlot];
    return `
      <div class="lm-lobby-wrap">
        <div class="lm-lobby-card">
          <div class="lm-lobby-head">
            <div>
              <div class="lm-lobby-kicker">🕯️ ${tx('双人非对称跨文化微恐解密', 'Misteri Ko-op Lintas Budaya 2 Pemain')}</div>
              <h2 class="lm-lobby-title">${tx('雨夜守灯 · Penjaga Lentera', 'Penjaga Lentera · 雨夜守灯')}</h2>
            </div>
            <div class="lm-lobby-actions-top">
              <button type="button" class="lm-top-btn" data-lm-mute>${this.audio.isMuted() ? '🔇' : '🔊'}</button>
              <button type="button" class="lm-top-btn" data-lm-exit>✕</button>
            </div>
          </div>

          <p class="lm-lobby-desc">
            ${tx(
              '1927 年南洋雨夜，一堵雕花屏风隔开两间旧屋。你们各自看到不同的线索与机关，请通过语音或聊天互通信息，零跳脸温柔解开百年之约。',
              'Malam hujan tahun 1927. Satu sekat kayu memisahkan dua ruangan dengan petunjuk berbeda. Saling berbagi informasi untuk menyalakan kembali lentera tua.'
            )}
          </p>

          <div class="lm-role-grid">
            <button type="button" class="lm-role-card ${this.myRole === 'cn' ? 'selected' : ''}" data-lm-role="cn">
              <img src="${LANTERN_ASSETS.roomCnRain}" alt="CN Parlor" />
              <div class="lm-role-meta">
                <div class="lm-role-name">🏮 ${tx('中式正堂 · 林砚秋', 'Ruang Tengah · Lin Yanqiu')}</div>
                <div class="lm-role-desc">${tx('算盘 · 宣纸拆字与十二时辰 · 白幕投影 · 五行五方', 'Sempoa · Kertas Xuan · Layar Kelir · Lima Unsur')}</div>
                ${partnerRole === 'cn' && online ? `<span class="lm-claimed-tag">${escapeLanternHtml(this.getPartnerName())} ${tx('已选', 'memilih')}</span>` : ''}
              </div>
            </button>

            <button type="button" class="lm-role-card ${this.myRole === 'id' ? 'selected' : ''}" data-lm-role="id">
              <img src="${LANTERN_ASSETS.roomIdRain}" alt="ID Veranda" />
              <div class="lm-role-meta">
                <div class="lm-role-name">🕯️ ${tx('爪哇后廊 · 拉蒂', 'Veranda Jawa · Ratri')}</div>
                <div class="lm-role-desc">${tx('Pantun 情诗 · 柚木暗盒 · Wayang 皮影 · Pasaran 五日历', 'Pantun Cinta · Kotak Jati · Wayang · Pasaran')}</div>
                ${partnerRole === 'id' && online ? `<span class="lm-claimed-tag">${escapeLanternHtml(this.getPartnerName())} ${tx('已选', 'memilih')}</span>` : ''}
              </div>
            </button>
          </div>

          <div class="lm-lobby-foot">
            <span class="lm-pill ${online ? 'live' : 'solo'}">
              ${online ? `🟢 ${tx('已连接伙伴：', 'Terhubung: ')}${escapeLanternHtml(this.hooks.getPartnerName())}` : `🏡 ${tx('单人体验模式（右上角可切换双视角调试）', 'Mode Solo (Tersedia tombol tukar ruang di kanan atas)')}`}
            </span>
            <button type="button" class="lm-btn-gold" data-lm-start>🕯️ ${tx('推门入宅 · 点灯开局', 'Masuk & Nyalakan Lentera')}</button>
          </div>
        </div>
      </div>
    `;
  }

  private bindLobbyEvents(): void {
    this.uiLayer.querySelectorAll<HTMLButtonElement>('[data-lm-role]').forEach((btn) => {
      btn.addEventListener('click', () => this.pickLobbyRole(btn.dataset.lmRole as LanternRole));
    });
    this.uiLayer.querySelector('[data-lm-start]')?.addEventListener('click', () => this.startGame());
    this.uiLayer.querySelector('[data-lm-exit]')?.addEventListener('click', () => this.close(false));
    this.uiLayer.querySelector('[data-lm-mute]')?.addEventListener('click', () => {
      this.audio.setMuted(!this.audio.isMuted());
      this.renderUi();
    });
  }

  private bindPlayingEvents(): void {
    this.uiLayer.querySelector('[data-lm-exit]')?.addEventListener('click', () => this.close(true));
    this.uiLayer.querySelector('[data-lm-mute]')?.addEventListener('click', () => {
      this.audio.setMuted(!this.audio.isMuted());
      this.renderUi();
    });
    this.uiLayer.querySelector('[data-lm-swap-view]')?.addEventListener('click', () => {
      if (!this.isSoloDebugAllowed()) return;
      this.audio.playPaperTap();
      this.viewRole = this.viewRole === 'cn' ? 'id' : 'cn';
      this.activePanel = null;
      this.showHint = false;
      this.render();
    });
    this.uiLayer.querySelectorAll<HTMLButtonElement>('[data-lm-panel]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.audio.unlock();
        this.audio.playPaperTap();
        this.activePanel = btn.dataset.lmPanel as ActivePanel;
        this.showHint = false;
        this.renderModal();
      });
    });
    this.uiLayer.querySelector('[data-lm-open-archive]')?.addEventListener('click', () => {
      this.audio.playPaperTap();
      this.archiveOpen = true;
      this.archivePage = 0;
      this.renderModal();
    });
    this.uiLayer.querySelector('[data-lm-restart]')?.addEventListener('click', () => {
      this.resetGameState(true);
      this.phase = 'playing';
      this.audio.start();
      if (this.isOnline()) {
        this.hooks.sendPacket({
          game: 'lantern',
          k: 'reset',
          gameId: this.ensureGameId(),
          starterName: this.hooks.getLocalName(),
        });
      }
      this.render();
    });
  }

  // ===== Puzzle & Archive Modals =====
  private renderModal(): void {
    if (this.archiveOpen) {
      this.modalLayer.classList.remove('hidden');
      this.modalLayer.innerHTML = this.buildArchiveModalHtml();
      this.bindArchiveEvents();
      return;
    }

    if (!this.activePanel) {
      this.modalLayer.classList.add('hidden');
      this.modalLayer.innerHTML = '';
      return;
    }

    this.modalLayer.classList.remove('hidden');
    let bodyHtml = '';
    switch (this.activePanel) {
      case 'clock':
        bodyHtml = this.buildClockPanel();
        break;
      case 'xuan':
        bodyHtml = this.buildXuanPanel();
        break;
      case 'abacus':
        bodyHtml = this.buildAbacusPanel();
        break;
      case 'pantun':
        bodyHtml = this.buildPantunPanel();
        break;
      case 'coffee':
        bodyHtml = this.buildCoffeePanel();
        break;
      case 'teak':
        bodyHtml = this.buildTeakPanel();
        break;
      case 'wayang':
        bodyHtml = this.buildWayangPanel();
        break;
      case 'curtain':
        bodyHtml = this.buildCurtainPanel();
        break;
      case 'bookshelf':
        bodyHtml = this.buildBookshelfPanel();
        break;
      case 'diary':
        bodyHtml = this.buildDiaryPanel();
        break;
      case 'altar':
        bodyHtml = this.buildAltarPanel();
        break;
    }
    this.modalLayer.innerHTML = `<div class="lm-panel-card ${this.activePanel === 'curtain' || this.activePanel === 'altar' ? 'wide' : ''}">${bodyHtml}</div>`;
    this.bindPanelEvents();
  }

  private panelHeader(title: string, badge?: string): string {
    return `
      <div class="lm-panel-head">
        <div>
          ${badge ? `<div class="lm-panel-badge">${badge}</div>` : ''}
          <h3>${title}</h3>
        </div>
        <button type="button" class="lm-panel-close" data-lm-close-panel>✕</button>
      </div>
    `;
  }

  private hintBox(text: string): string {
    return `
      <div class="lm-hint-wrap">
        <button type="button" class="lm-hint-toggle" data-lm-toggle-hint>
          💡 ${this.showHint ? tx('收起轻提示', 'Tutup Petunjuk') : tx('需要一点轻提示？', 'Butuh petunjuk kecil?')}
        </button>
        ${this.showHint ? `<div class="lm-hint-body">${text}</div>` : ''}
      </div>
    `;
  }

  private buildClockPanel(): string {
    return `
      ${this.panelHeader(tx('停摆的黄铜挂钟', 'Jam Dinding Kuningan yang Berhenti'), tx('正堂线索', 'Petunjuk Ruang Tengah'))}
      <div class="lm-flavor-art">
        <svg viewBox="0 0 180 180" class="lm-svg-clock">
          <circle cx="90" cy="90" r="74" fill="#1b1410" stroke="#c79e55" stroke-width="6"/>
          <circle cx="90" cy="90" r="64" fill="#f3e6cb" stroke="#7d5c2f" stroke-width="2"/>
          <text x="90" y="42" text-anchor="middle" fill="#3a2815" font-size="14" font-weight="700">XII</text>
          <text x="142" y="95" text-anchor="middle" fill="#3a2815" font-size="14" font-weight="700">III</text>
          <text x="90" y="148" text-anchor="middle" fill="#3a2815" font-size="14" font-weight="700">VI</text>
          <text x="38" y="95" text-anchor="middle" fill="#3a2815" font-size="14" font-weight="700">IX</text>
          <line x1="90" y1="90" x2="90" y2="128" stroke="#2f1e10" stroke-width="5" stroke-linecap="round" transform="rotate(22 90 90)"/>
          <line x1="90" y1="90" x2="46" y2="90" stroke="#2f1e10" stroke-width="3.5" stroke-linecap="round"/>
          <circle cx="90" cy="90" r="5" fill="#b48332"/>
        </svg>
      </div>
      <p class="lm-prose">${tx(
        '指针凝滞在一个雨暮时分，钟摆静止无声，但屋里依然飘荡着微弱的木质滴答回音。桌子上的宣纸笺似乎记录了对应的古时辰与拆字密码——或许该告诉后廊的拉蒂去转动她的柚木暗盒。',
        'Jarum jam berhenti di waktu senja berhujan. Kertas Xuan di meja mungkin menyimpan petunjuk waktu untuk kotak kayu jati di veranda Ratri.'
      )}</p>
    `;
  }

  private buildXuanPanel(): string {
    return `
      ${this.panelHeader(tx(ACT1_XUAN_PAPER.titleZh, ACT1_XUAN_PAPER.titleId), tx('请念给拉蒂听', 'Sampaikan ke Ratri'))}
      <div class="lm-parchment">
        ${ACT1_XUAN_PAPER.riddles
          .map(
            (r) => `
          <div class="lm-riddle-row">
            <div class="lm-riddle-label">${r.labelZh}</div>
            <div class="lm-riddle-verse">${r.verseZh}</div>
            <div class="lm-riddle-hint">${r.hintZh}</div>
          </div>`
          )
          .join('')}
      </div>
      ${this.hintBox(tx('三项谜底分别对应拉蒂柚木暗盒上的「时针（傍晚 6 点）· 分针（45 分 / IX）· 符印（油灯）」。请先口头引导对方自己猜出更有乐趣哦。', 'Tiga petunjuk mengarah ke jam 6 sore, menit 45 (IX), dan lambang lentera.'))}
    `;
  }

  private buildAbacusPanel(): string {
    const rodNames = [tx('左梁', 'Kiri'), tx('中梁', 'Tengah'), tx('右梁', 'Kanan')];
    const rodsHtml = this.abacus
      .map((val, idx) => {
        const heavenDown = val >= 5;
        const earthCount = val % 5;
        return `
          <div class="lm-rod">
            <div class="lm-rod-name">${rodNames[idx]}</div>
            <div class="lm-rod-track">
              <div class="lm-rod-bar"></div>
              <button type="button" class="lm-bead heaven ${heavenDown ? 'active' : ''}" data-lm-heaven="${idx}" title="+5 / -5"></button>
              <div class="lm-beam"></div>
              <div class="lm-earth-stack">
                ${[1, 2, 3, 4]
                  .map(
                    (b) =>
                      `<button type="button" class="lm-bead earth ${b <= earthCount ? 'active' : ''}" data-lm-earth="${idx}:${b}" title="±1"></button>`
                  )
                  .join('')}
              </div>
            </div>
            <div class="lm-rod-val">${val}</div>
          </div>
        `;
      })
      .join('');

    return `
      ${this.panelHeader(tx('八仙桌老式算盘', 'Sempoa Kayu Meja Tengah'), this.abacusSolved ? tx('✓ 已解锁', '✓ Terbuka') : tx('需要拉蒂 Pantun 线索', 'Butuh petunjuk Pantun'))}
      <p class="lm-prose-sm">${tx('梁上每珠计 5，梁下每珠计 1。点击算珠拨动；听听拉蒂那首印尼语情诗里的数字暗示吧。', 'Manik atas bernilai 5, manik bawah 1. Dengarkan petunjuk angka dari Pantun Cinta Ratri.')}</p>
      <div class="lm-abacus-frame ${this.abacusSolved ? 'solved' : ''}">
        ${rodsHtml}
      </div>
      ${this.abacusSolved ? `<div class="lm-solved-pill">✨ ${tx('机括松动 · 算盘已停在「5 · 2 · 7」', 'Sempoa terbuka di 5 · 2 · 7')}</div>` : ''}
      ${this.hintBox(tx('Pantun 中的线索：一只手的手指数（5）· 一对灯盏（2）· 一周的天数（7）。', 'Satu tangan = 5 · sepasang = 2 · sepekan = 7.'))}
    `;
  }

  private buildPantunPanel(): string {
    return `
      ${this.panelHeader(tx(ACT1_PANTUN.titleZh, ACT1_PANTUN.titleId), tx('请破译后告知林砚秋', 'Sampaikan ke Lin Yanqiu'))}
      <div class="lm-parchment id-style">
        <div class="lm-pantun-lines">
          ${ACT1_PANTUN.lines.map((l) => `<p>${escapeLanternHtml(l)}</p>`).join('')}
        </div>
        <div class="lm-pantun-margin">✎ ${escapeLanternHtml(ACT1_PANTUN.marginNote)}</div>
      </div>
      <div class="lm-glossary-wrap">
        <button type="button" class="lm-hint-toggle" data-lm-toggle-glossary>
          📖 ${this.showGlossary ? tx('收起小字典', 'Tutup Glosarium') : tx('印尼语小字典（不剧透数字）', 'Glosarium Kata (Tanpa Spoiler)')}
        </button>
        ${
          this.showGlossary
            ? `<ul class="lm-glossary-list">${ACT1_PANTUN.glossary
                .map((g) => `<li><b>${escapeLanternHtml(g.term)}</b>：${tx(g.zh, g.id)}</li>`)
                .join('')}</ul>`
            : ''
        }
      </div>
      ${this.hintBox(tx('诗中暗含三位算盘数字：一掌手指（5）、成双（2）、一周日数（7）。', 'Tiga angka untuk sempoa Lin: 5, 2, dan 7.'))}
    `;
  }

  private buildCoffeePanel(): string {
    return `
      ${this.panelHeader(tx('黑咖啡与白茉莉', 'Kopi Hitam & Melati Putih'), tx('后廊气味线索', 'Nuansa Veranda'))}
      <p class="lm-prose">${tx(
        '藤椅旁的黑咖啡还冒着微弱热气，瓷碟边缘散落着刚摘的白茉莉。夜雨顺着香蕉叶滑落，窗外看不见人影，却仿佛有人刚替你点亮了这盏黄铜油灯。',
        'Kopi hitam di meja kayu masih mengepul tipis di samping kelopak melati segar. Seolah seseorang baru saja menyalakan lentera ini sebelum hujan deras turun.'
      )}</p>
    `;
  }

  private buildTeakPanel(): string {
    const minStr = String(this.dialMinute).padStart(2, '0');
    const todWord =
      this.dialHour >= 5 && this.dialHour <= 7
        ? 'Sore / Pagi'
        : this.dialHour >= 8 && this.dialHour <= 11
          ? 'Malam / Pagi'
          : 'Siang / Tengah';
    return `
      ${this.panelHeader(tx('雕花柚木暗盒', 'Kotak Rahasia Kayu Jati'), this.dialSolved ? tx('✓ 已解锁', '✓ Terbuka') : tx('需要林砚秋宣纸线索', 'Butuh petunjuk Kertas Xuan'))}
      <p class="lm-prose-sm">${tx('听取正堂宣纸上的十二时辰与拆字谜，拨动三环黄铜刻度。', 'Putar ketiga lingkaran kuningan sesuai teka-teki Kertas Xuan dari Lin.')}</p>
      <div class="lm-teak-box ${this.dialSolved ? 'solved' : ''}">
        <div class="lm-dial-col">
          <div class="lm-dial-label">${tx('外环 · 时辰', 'Jam (1–12)')}</div>
          <button type="button" class="lm-dial-arrow" data-lm-dial="hour:1">▲</button>
          <div class="lm-dial-face">${this.dialHour}<span>${todWord}</span></div>
          <button type="button" class="lm-dial-arrow" data-lm-dial="hour:-1">▼</button>
        </div>
        <div class="lm-dial-col">
          <div class="lm-dial-label">${tx('内环 · 刻数', 'Menit (00–55)')}</div>
          <button type="button" class="lm-dial-arrow" data-lm-dial="minute:1">▲</button>
          <div class="lm-dial-face">${minStr}<span>×5m</span></div>
          <button type="button" class="lm-dial-arrow" data-lm-dial="minute:-1">▼</button>
        </div>
      </div>
      <div class="lm-dial-label center">${tx('中枢 · 符印', 'Lambang Tengah')}</div>
      <div class="lm-icon-dial-row">
        ${ICON_DIAL_OPTIONS.map(
          (opt) => `
          <button type="button" class="lm-icon-dial-btn ${this.dialIcon === opt.id ? 'active' : ''}" data-lm-dial-icon="${opt.id}">
            <span>${opt.icon}</span>
            <small>${tx(opt.zh, opt.idLabel)}</small>
          </button>`
        ).join('')}
      </div>
      ${this.dialSolved ? `<div class="lm-solved-pill">✨ ${tx('暗盒弹开 · 18:45 (酉时三刻) · 油灯符印', 'Kotak terbuka · 6 : 45 · Lentera')}</div>` : ''}
      ${this.hintBox(tx('宣纸拆字谜底：酉正（6 点）· 旭去日（九 = 45 分）· 火+丁（油灯）。', 'Petunjuk: Jam 6 · Menit 45 · Lentera.'))}
    `;
  }

  private renderWayangSvg(kind: LanternPuppetId, cls = ''): string {
    if (kind === 'gunungan') {
      return `
        <svg viewBox="0 0 120 150" class="lm-wayang-svg ${cls}">
          <path d="M60 12 L94 74 C104 94 98 118 82 128 L72 132 L72 142 L48 142 L48 132 L38 128 C22 118 16 94 26 74 Z" fill="currentColor"/>
          <path d="M60 30 L52 54 L68 54 Z M60 58 L40 86 L55 82 L60 98 L65 82 L80 86 Z" fill="rgba(255,220,145,0.42)"/>
          <circle cx="60" cy="112" r="9" fill="rgba(255,220,145,0.35)"/>
          <line x1="60" y1="142" x2="60" y2="150" stroke="currentColor" stroke-width="5"/>
        </svg>
      `;
    }
    if (kind === 'male') {
      return `
        <svg viewBox="0 0 120 150" class="lm-wayang-svg ${cls}">
          <path d="M58 18 C72 14 82 26 76 38 L84 48 L72 52 L82 64 C94 78 96 96 92 108 L78 106 L74 134 L60 134 L56 106 L40 120 L32 112 L48 92 L34 78 L42 66 L52 58 L44 46 C38 34 46 22 58 18 Z" fill="currentColor"/>
          <circle cx="62" cy="40" r="4" fill="rgba(255,220,145,0.5)"/>
          <path d="M50 72 L72 72 L64 96 Z" fill="rgba(255,220,145,0.32)"/>
          <line x1="28" y1="110" x2="22" y2="148" stroke="currentColor" stroke-width="3"/>
          <line x1="66" y1="132" x2="66" y2="150" stroke="currentColor" stroke-width="4"/>
        </svg>
      `;
    }
    return `
      <svg viewBox="0 0 120 150" class="lm-wayang-svg ${cls}">
        <path d="M62 20 C74 20 82 32 76 44 L80 56 C90 70 86 98 76 130 L64 134 L58 112 L44 132 L36 124 C46 98 46 82 40 72 L30 78 L26 68 L44 56 L50 44 C46 32 52 20 62 20 Z" fill="currentColor"/>
        <circle cx="72" cy="30" r="6" fill="rgba(255,244,214,0.65)"/>
        <circle cx="58" cy="42" r="3.5" fill="rgba(255,220,145,0.48)"/>
        <path d="M54 70 L70 70 L66 104 L52 104 Z" fill="rgba(255,220,145,0.32)"/>
        <line x1="56" y1="130" x2="56" y2="150" stroke="currentColor" stroke-width="4"/>
      </svg>
    `;
  }

  private buildWayangPanel(): string {
    const slotLabels = [tx('第 1 盏 · 开场', 'Slot 1 · Pembuka'), tx('第 2 盏 · 入幕', 'Slot 2 · Masuk'), tx('第 3 盏 · 相逢', 'Slot 3 · Pertemuan')];
    const allPuppets: LanternPuppetId[] = ['gunungan', 'male', 'female'];
    return `
      ${this.panelHeader(tx('Wayang Kulit 皮影戏箱', 'Peti Wayang Kulit'), this.puppetsAligned ? tx('✓ 影迹已对齐', '✓ Bayangan Selaras') : tx('与白幕布实时同步', 'Tersinkron ke Layar Lin'))}
      <p class="lm-prose-sm">${tx(
        '传统爪哇皮影开场必有讲究。点选下方皮影偶，依次贴近油灯摆放；你的每一次移动都会实时投影在林砚秋那边的白幕布上。',
        'Pilih wayang lalu tempatkan di depan lentera sesuai urutan tradisi. Setiap gerakmu langsung terproyeksi ke layar putih Lin.'
      )}</p>
      <div class="lm-wayang-note">
        <em>“Dalam tradisi Wayang, gunung kehidupan selalu membuka layar sebelum perjalanan dan pertemuan dimulai.”</em>
      </div>

      <div class="lm-puppet-stage ${this.lampClose ? 'lamp-near' : ''}">
        ${[0, 1, 2]
          .map((i) => {
            const p = this.puppets[i];
            return `
            <button type="button" class="lm-puppet-slot ${p ? 'filled' : ''}" data-lm-puppet-slot="${i}">
              <span class="lm-slot-tag">${slotLabels[i]}</span>
              ${p ? `${this.renderWayangSvg(p, 'in-slot')}<span class="lm-slot-name">${PUPPET_DEFS[p].shortTag}</span>` : `<span class="lm-slot-empty">${tx('点击置入', 'Ketuk')}</span>`}
            </button>`;
          })
          .join('')}
      </div>

      <div class="lm-puppet-tray">
        ${allPuppets
          .map((id) => {
            const used = this.puppets.includes(id);
            const active = this.selectedPuppetToPlace === id;
            return `
            <button type="button" class="lm-puppet-pick ${active ? 'selected' : ''} ${used ? 'placed' : ''}" data-lm-puppet-pick="${id}">
              ${this.renderWayangSvg(id, 'in-tray')}
              <span>${tx(PUPPET_DEFS[id].nameZh, PUPPET_DEFS[id].nameId)}</span>
              <small>${tx(PUPPET_DEFS[id].roleNoteZh, PUPPET_DEFS[id].roleNoteId)}</small>
            </button>`;
          })
          .join('')}
      </div>

      ${this.puppetsAligned ? `<div class="lm-solved-pill">✨ ${tx('三影已按传统序位贴近油灯！请林砚秋查看白幕布拼合出的汉字。', 'Bayangan telah selaras! Minta Lin membaca aksara di layar.')}</div>` : ''}
      ${this.hintBox(tx('正确顺序：第 1 盏 Gunungan 开场山偶 → 第 2 盏 男偶 → 第 3 盏 女偶。', 'Urutan benar: Gunungan → Wayang Pria → Wayang Wanita.'))}
    `;
  }

  private buildCurtainPanel(): string {
    const aligned = this.puppetsAligned;
    const p0 = this.puppets[0];
    const p1 = this.puppets[1];
    const p2 = this.puppets[2];
    const anyPlaced = Boolean(p0 || p1 || p2);

    const panelsHtml = [
      { p: p0, ink: '日', shadowRad: '木', full: '東', ok: p0 === 'gunungan', dir: tx('第一字', 'I') },
      { p: p1, ink: '宀', shadowRad: '寸', full: '守', ok: p1 === 'male', dir: tx('第二字', 'II') },
      { p: p2, ink: '日', shadowRad: '月', full: '明', ok: p2 === 'female', dir: tx('第三字', 'III') },
    ]
      .map((cell) => {
        const showMerged = aligned && cell.ok;
        return `
          <div class="lm-kelir-cell ${showMerged ? 'merged' : ''}">
            <div class="lm-kelir-tag">${cell.dir}</div>
            <div class="lm-kelir-figure ${cell.p ? 'lit' : ''} ${cell.p && !cell.ok ? 'skew' : ''}">
              ${cell.p ? this.renderWayangSvg(cell.p, 'shadow-cast') : `<div class="lm-kelir-wait">…</div>`}
              <span class="lm-ink-radical">${cell.ink}</span>
              ${showMerged ? `<span class="lm-merged-char">${cell.full}</span>` : cell.p && cell.ok ? `<span class="lm-shadow-radical">${cell.shadowRad}</span>` : ''}
            </div>
            <div class="lm-kelir-caption">
              ${showMerged ? tx(`墨影合为「${cell.full}」`, `Menyatu: ${cell.full}`) : cell.p ? (cell.ok ? tx('影位渐合…', 'Hampir selaras…') : tx('影迹错位', 'Belum selaras')) : tx('待皮影入幕', 'Menunggu wayang')}
            </div>
          </div>`;
      })
      .join('');

    const handSvg = this.thirdHandActive
      ? `
        <div class="lm-third-hand-overlay">
          <svg viewBox="0 0 260 120" class="lm-hand-svg">
            <path d="M260 72 C226 68 198 62 174 56 L138 46 C130 44 126 52 134 56 L160 64 L118 60 C110 59 109 68 117 70 L156 75 L126 76 C118 77 119 85 127 86 L158 86 L142 92 C136 95 139 102 146 100 L196 92 C222 92 242 96 260 100 Z" fill="rgba(28,16,9,0.78)"/>
          </svg>
          <div class="lm-lamp-push-bloom"></div>
        </div>
      `
      : '';

    return `
      ${this.panelHeader(tx('白幕布实时投影', 'Proyeksi Layar Putih (Kelir)'), aligned ? tx('✓ 拼合完成', '✓ Selaras') : tx('实时接收后廊皮影', 'Siaran Langsung Veranda'))}
      <p class="lm-prose-sm">${
        aligned
          ? tx('三影与墙上残墨彻底咬合！记下这三字密码，去打开书柜暗格吧。', 'Ketiga bayangan telah menyatu sempurna dengan tinta dinding! Buka laci rak buku.')
          : anyPlaced
            ? tx('后廊已有皮影贴近油灯，但影迹与墙墨尚未对齐，请提醒拉蒂按传统开场顺序重排。', 'Ada bayangan di layar, namun belum selaras dengan tinta. Minta Ratri mengatur ulang urutan wayang.')
            : tx('白幕布一片静谧，请提醒拉蒂在后廊打开皮影戏箱，将三偶按顺序贴近油灯。', 'Layar masih kosong. Minta Ratri menempatkan wayang di depan lentera.')
      }</p>

      <div class="lm-kelir-screen ${aligned ? 'aligned' : ''} ${this.thirdHandActive ? 'hand-moment' : ''}">
        ${panelsHtml}
        ${handSvg}
      </div>

      ${aligned && !this.bookshelfSolved ? `<div class="lm-panel-foot-cta"><button type="button" class="lm-btn-gold" data-lm-jump-panel="bookshelf">🗄️ ${tx('前往书柜暗格输入密码', 'Buka Laci Rahasia')}</button></div>` : ''}
    `;
  }

  private buildBookshelfPanel(): string {
    return `
      ${this.panelHeader(tx('书柜三字暗格锁', 'Kunci Laci Rak Buku'), this.bookshelfSolved ? tx('✓ 已打开', '✓ Terbuka') : tx('读取白幕布拼合字', 'Dari Layar Kelir'))}
      <p class="lm-prose-sm">${tx('转动三枚木轮，对齐白幕布上由皮影与残墨拼合出的三个汉字。', 'Putar roda kayu sesuai tiga aksara yang menyatu di layar kelir.')}</p>
      <div class="lm-tumbler-row">
        ${[0, 1, 2]
          .map(
            (i) => `
          <div class="lm-tumbler">
            <button type="button" class="lm-dial-arrow" data-lm-book="${i}:-1">▲</button>
            <div class="lm-tumbler-face">${this.bookshelfChars[i]}</div>
            <button type="button" class="lm-dial-arrow" data-lm-book="${i}:1">▼</button>
          </div>`
          )
          .join('')}
      </div>
      <div class="lm-panel-foot-cta">
        <button type="button" class="lm-btn-gold" data-lm-unlock-book>🔑 ${tx('轻推暗格机括', 'Buka Laci')}</button>
      </div>
      ${this.hintBox(tx('三字谜底：东 · 守 · 明（需拉蒂先按 Gunungan → 男偶 → 女偶 排好皮影）。', 'Tiga aksara: 东 · 守 · 明.'))}
    `;
  }

  private buildDiaryPanel(): string {
    return `
      ${this.panelHeader(tx(DIARY_FRAGMENT.titleZh, DIARY_FRAGMENT.titleId), tx('书柜暗格遗物', 'Temuan Laci'))}
      <div class="lm-parchment diary">
        <p class="lm-diary-cn">${DIARY_FRAGMENT.cnLine}</p>
        <p class="lm-diary-id">${escapeLanternHtml(DIARY_FRAGMENT.idLine)}</p>
        <div class="lm-diary-sign">${tx(DIARY_FRAGMENT.signZh, DIARY_FRAGMENT.signId)}</div>
      </div>
      <div class="lm-keepsake-gain">
        <span>🍵 ${tx('岩茶饼（正堂）', 'Kue Teh Batu')}</span>
        <span>🧣 ${tx('蜡染布（后廊）', 'Kain Batik')}</span>
        <span>🎭 ${tx('定制皮影（后廊）', 'Wayang Khusus')}</span>
      </div>
      ${
        this.act < 3
          ? `<div class="lm-panel-foot-cta"><button type="button" class="lm-btn-gold" data-lm-go-act3>🧭 ${tx('步入第三幕 · 中央五方机关台', 'Lanjut ke Babak III')}</button></div>`
          : ''
      }
    `;
  }

  private buildAltarPanel(): string {
    const isCn = this.viewRole === 'cn';
    const allIds = Object.keys(LANTERN_KEEPSAKES) as LanternKeepsakeId[];
    const placedValues = Object.values(this.altarSlots).filter(Boolean) as LanternKeepsakeId[];
    const myTray = allIds.filter((id) => LANTERN_KEEPSAKES[id].owner === this.viewRole);
    const filledCount = placedValues.length;

    const slotByPos = (pos: LanternDirectionId) => ALTAR_SLOTS.find((s) => s.direction === pos)!;
    const renderSlot = (pos: LanternDirectionId) => {
      const s = slotByPos(pos);
      const itemId = this.altarSlots[pos] ?? null;
      const item = itemId ? LANTERN_KEEPSAKES[itemId] : null;
      const isWrong = this.wrongAltarDirs.includes(pos);
      return `
        <button type="button" class="lm-altar-slot pos-${pos} ${item ? 'filled' : ''} ${isWrong ? 'wrong' : ''}"
          style="--slot-tint:${s.cnColorHex}" data-lm-altar-slot="${pos}">
          <span class="lm-slot-head">${isCn ? s.cnLabel : s.pasaran}</span>
          <span class="lm-slot-sub">${isCn ? s.cnSub : s.idDir}</span>
          <span class="lm-slot-item">
            ${item ? `<em>${item.icon}</em><small>${tx(item.nameZh, item.nameId)}</small>` : `<small class="muted">${tx('空槽位', 'Kosong')}</small>`}
          </span>
        </button>`;
    };

    const refScrollHtml = isCn
      ? `
        <div class="lm-ref-scroll">
          <div class="lm-ref-title">📜 ${tx('《五行五方与信物诗签》（仅正堂可见）', 'Gulungan Lima Unsur (Hanya Ruang Tengah)')}</div>
          <div class="lm-ref-grid">
            ${allIds
              .map((id) => {
                const k = LANTERN_KEEPSAKES[id];
                return `<div class="lm-ref-row">${k.icon} <b>${k.nameZh}</b> → ${k.colorZh}${k.elementZh}（${k.poemZh}）</div>`;
              })
              .join('')}
          </div>
        </div>
      `
      : `
        <div class="lm-ref-scroll">
          <div class="lm-ref-title">📜 ${tx('《Kiblat Papat Lima Pancer 古历图》（仅后廊可见）', 'Primbon Kiblat Papat Lima Pancer (Hanya Veranda)')}</div>
          <div class="lm-ref-grid">
            ${ALTAR_SLOTS.map(
              (s) => `<div class="lm-ref-row"><b>${s.pasaran}</b> → ${s.idDir}（${s.idMean}）</div>`
            ).join('')}
          </div>
        </div>
      `;

    return `
      ${this.panelHeader(
        isCn ? tx('中央五方机关台 · 五行', 'Meja Lima Arah · 五行') : tx('中央五方机关台 · Pasaran', 'Meja Lima Arah · Pasaran'),
        tx(`已置入 ${filledCount}/5`, `Terisi ${filledCount}/5`)
      )}
      <p class="lm-prose-sm">${tx(
        '双方持有各自找到的定情信物。请先点选下方信物，再轻触对应的罗盘槽位；与伙伴对照「五行五方 × Kiblat Papat Lima Pancer」归位后共同点灯！',
        'Pilih kenangan milikmu lalu ketuk slot arah yang tepat bersama partner sesuai lima unsur & kalender Pasaran!'
      )}</p>

      <div class="lm-altar-compass">
        ${renderSlot('north')}
        ${renderSlot('west')}
        ${renderSlot('center')}
        ${renderSlot('east')}
        ${renderSlot('south')}
      </div>

      <div class="lm-tray-label">${isCn ? tx('林砚秋持有的信物', 'Kenangan Lin Yanqiu') : tx('拉蒂持有的信物', 'Kenangan Ratri')}</div>
      <div class="lm-keepsake-tray">
        ${myTray
          .map((id) => {
            const k = LANTERN_KEEPSAKES[id];
            const placed = placedValues.includes(id);
            const selected = this.selectedKeepsake === id;
            return `
            <button type="button" class="lm-ks-chip ${selected ? 'selected' : ''} ${placed ? 'placed' : ''}" data-lm-ks="${id}">
              <span>${k.icon}</span>
              <b>${tx(k.nameZh, k.nameId)}</b>
              <small>${placed ? tx('已放置', 'Terpasang') : tx('点选放置', 'Pilih')}</small>
            </button>`;
          })
          .join('')}
      </div>

      ${refScrollHtml}

      <div class="lm-panel-foot-cta">
        <button type="button" class="lm-btn-gold" ${filledCount < 5 ? 'disabled' : ''} data-lm-ignite>
          🕯️ ${filledCount < 5 ? tx(`需先放满 5 件信物 (${filledCount}/5)`, `Isi 5 slot dahulu (${filledCount}/5)`) : tx('点亮五方守夜灯', 'Nyalakan Lentera Abadi')}
        </button>
      </div>

      ${this.hintBox(tx('对照：东青木·Legi=白茉莉，南赤火·Pahing=定制皮影，西白金·Pon=旧怀表，北黑水·Wage=岩茶饼，中黄土·Kliwon=蜡染布。', 'Timur/Legi=Melati, Selatan/Pahing=Wayang, Barat/Pon=Jam, Utara/Wage=Teh, Tengah/Kliwon=Batik.'))}
    `;
  }

  private buildArchiveModalHtml(): string {
    const lang = this.archiveLang;
    const pick = (zh: string, id: string) => (lang === 'zh' ? zh : lang === 'id' ? id : `${zh}<span class="lm-bi-sub">${id}</span>`);
    const dateFmt = formatCompletionDate(this.completedAt ?? Date.now());
    const p1Name = this.hooks.getLocalName();
    const p2Name = this.isOnline() ? this.hooks.getPartnerName() : tx('单人双视角全通关', 'Solo Dua Perspektif');

    let pageContent = '';
    if (this.archivePage === 0) {
      const lin = CHARACTER_CARDS.lin;
      const ratri = CHARACTER_CARDS.ratri;
      pageContent = `
        <div class="lm-id-cards-grid">
          <div class="lm-id-card">
            <div class="lm-id-photo"><img src="${lin.image}" alt="Lin Yanqiu" /></div>
            <div class="lm-id-info">
              <div class="lm-id-name">${pick(lin.nameZh, lin.nameId)}</div>
              <div class="lm-id-epithet">${pick(lin.epithetZh, lin.epithetId)}</div>
              <div class="lm-id-row"><span>${tx('籍贯', 'Asal')}</span><b>${pick(lin.originZh, lin.originId)}</b></div>
              <div class="lm-id-row"><span>${tx('信物', 'Kenangan')}</span><b>${pick(lin.keepsakesZh, lin.keepsakesId)}</b></div>
              <blockquote class="lm-id-promise">${pick(lin.promiseZh, lin.promiseId)}</blockquote>
            </div>
          </div>

          <div class="lm-id-card">
            <div class="lm-id-photo"><img src="${ratri.image}" alt="Ratri" /></div>
            <div class="lm-id-info">
              <div class="lm-id-name">${pick(ratri.nameZh, ratri.nameId)}</div>
              <div class="lm-id-epithet">${pick(ratri.epithetZh, ratri.epithetId)}</div>
              <div class="lm-id-row"><span>${tx('籍贯', 'Asal')}</span><b>${pick(ratri.originZh, ratri.originId)}</b></div>
              <div class="lm-id-row"><span>${tx('信物', 'Kenangan')}</span><b>${pick(ratri.keepsakesZh, ratri.keepsakesId)}</b></div>
              <blockquote class="lm-id-promise">${pick(ratri.promiseZh, ratri.promiseId)}</blockquote>
            </div>
          </div>
        </div>
      `;
    } else if (this.archivePage === 1) {
      pageContent = `
        <div class="lm-retro-list">
          ${ARCHIVE_RETROSPECTIVE.map(
            (item) => `
            <div class="lm-retro-item">
              <div class="lm-retro-head">
                <strong>${pick(item.actLabelZh, item.actLabelId)}</strong>
                <span class="lm-retro-code">${escapeLanternHtml(item.codeBadge)}</span>
              </div>
              <p>${pick(item.storyZh, item.storyId)}</p>
            </div>`
          ).join('')}
        </div>
      `;
    } else {
      pageContent = `
        <div class="lm-commem-page">
          <div class="lm-commem-crest">
            <svg viewBox="0 0 64 64" width="54" height="54" aria-hidden="true">
              <defs>
                <radialGradient id="lmCrestGlow" cx="50%" cy="46%" r="50%">
                  <stop offset="0%" stop-color="#ffe7a0" stop-opacity="0.95"/>
                  <stop offset="55%" stop-color="#e59e3c" stop-opacity="0.35"/>
                  <stop offset="100%" stop-color="#e59e3c" stop-opacity="0"/>
                </radialGradient>
              </defs>
              <circle cx="32" cy="30" r="26" fill="url(#lmCrestGlow)"/>
              <path d="M24 14 H40 L37 22 H27 Z" fill="#8d6229"/>
              <path d="M27 22 C21 29 21 39 26 44 H38 C43 39 43 29 37 22 Z" fill="rgba(255,244,210,0.68)" stroke="#9e6d2c" stroke-width="2"/>
              <path d="M32 27 C36 32 36 37 32 40 C28 37 28 32 32 27 Z" fill="#f3a63b"/>
              <path d="M32 31 C34 34 34 37 32 38.5 C30 37 30 34 32 31 Z" fill="#fff6cf"/>
              <rect x="23" y="44" width="18" height="6" rx="2" fill="#9c6c2d"/>
              <rect x="19" y="50" width="26" height="5" rx="2.5" fill="#6f481a"/>
            </svg>
          </div>
          <h4>${pick('雨夜终霁 · 百年重逢', 'Malam Usai · Pertemuan Seratus Tahun')}</h4>
          <p class="lm-commem-sub">${pick('谨此记录，两位守灯人于晨光中再次点亮了这座南洋旧宅。', 'Tercatat bahwa dua penjaga telah menyalakan kembali lentera rumah tua ini.')}</p>
          <div class="lm-commem-meta">
            <div><span>${tx('通关日期', 'Tanggal')}</span><b>${lang === 'id' ? dateFmt.id : lang === 'zh' ? dateFmt.zh : `${dateFmt.zh} · ${dateFmt.id}`}</b></div>
            <div><span>${tx('守灯伙伴', 'Penjaga')}</span><b>${escapeLanternHtml(p1Name)} × ${escapeLanternHtml(p2Name)}</b></div>
          </div>
          <div class="lm-wax-stamp">
            <div>已为旧宅点亮守夜灯</div>
            <small>Lentera Telah Dinyalakan · 1927</small>
          </div>
        </div>
      `;
    }

    return `
      <div class="lm-archive-folio">
        <div class="lm-archive-head">
          <div>
            <div class="lm-panel-badge">📖 ${tx('通关典藏', 'Arsip Kenangan')}</div>
            <h3>${tx('百年羁绊档案 · Arsip Ikatan Seratus Tahun', 'Arsip Ikatan Seratus Tahun')}</h3>
          </div>
          <div class="lm-archive-head-right">
            <div class="lm-lang-pills">
              <button type="button" class="${lang === 'zh' ? 'active' : ''}" data-lm-arch-lang="zh">中</button>
              <button type="button" class="${lang === 'id' ? 'active' : ''}" data-lm-arch-lang="id">ID</button>
              <button type="button" class="${lang === 'bi' ? 'active' : ''}" data-lm-arch-lang="bi">双语</button>
            </div>
            <button type="button" class="lm-panel-close" data-lm-close-archive>✕</button>
          </div>
        </div>

        <div class="lm-archive-tabs">
          <button type="button" class="${this.archivePage === 0 ? 'active' : ''}" data-lm-arch-page="0">1. ${tx('人物身份卡', 'Kartu Tokoh')}</button>
          <button type="button" class="${this.archivePage === 1 ? 'active' : ''}" data-lm-arch-page="1">2. ${tx('三幕暗号手记', 'Catatan Tiga Babak')}</button>
          <button type="button" class="${this.archivePage === 2 ? 'active' : ''}" data-lm-arch-page="2">3. ${tx('通关纪念页', 'Halaman Peringatan')}</button>
        </div>

        <div class="lm-archive-body">${pageContent}</div>

        <div class="lm-archive-foot">
          <button type="button" class="lm-btn-ghost" ${this.archivePage === 0 ? 'disabled' : ''} data-lm-arch-step="-1">← ${tx('上一页', 'Sebelumnya')}</button>
          <span class="lm-page-ind">${this.archivePage + 1} / 3</span>
          ${
            this.archivePage < 2
              ? `<button type="button" class="lm-btn-gold" data-lm-arch-step="1">${tx('下一页', 'Berikutnya')} →</button>`
              : `<button type="button" class="lm-btn-gold" data-lm-close-archive>🌅 ${tx('静赏清晨庭院', 'Nikmati Halaman Pagi')}</button>`
          }
        </div>
      </div>
    `;
  }

  private bindPanelEvents(): void {
    this.modalLayer.querySelector('[data-lm-close-panel]')?.addEventListener('click', () => {
      this.activePanel = null;
      this.showHint = false;
      this.renderModal();
    });
    this.modalLayer.querySelector('[data-lm-toggle-hint]')?.addEventListener('click', () => {
      this.showHint = !this.showHint;
      this.renderModal();
    });
    this.modalLayer.querySelector('[data-lm-toggle-glossary]')?.addEventListener('click', () => {
      this.showGlossary = !this.showGlossary;
      this.renderModal();
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-lm-heaven]').forEach((btn) => {
      btn.addEventListener('click', () => this.toggleHeavenBead(Number(btn.dataset.lmHeaven)));
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-lm-earth]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [r, b] = btn.dataset.lmEarth!.split(':').map(Number);
        this.clickEarthBead(r, b);
      });
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-lm-dial]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [part, delta] = btn.dataset.lmDial!.split(':');
        this.stepTeakDial(part as 'hour' | 'minute', Number(delta));
      });
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-lm-dial-icon]').forEach((btn) => {
      btn.addEventListener('click', () => this.pickTeakIcon(btn.dataset.lmDialIcon as LanternIconDialId));
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-lm-puppet-pick]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.audio.playPaperTap();
        const id = btn.dataset.lmPuppetPick as LanternPuppetId;
        this.selectedPuppetToPlace = this.selectedPuppetToPlace === id ? null : id;
        this.renderModal();
      });
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-lm-puppet-slot]').forEach((btn) => {
      btn.addEventListener('click', () => this.clickPuppetSlot(Number(btn.dataset.lmPuppetSlot)));
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-lm-book]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [i, d] = btn.dataset.lmBook!.split(':').map(Number);
        this.stepBookshelfChar(i, d);
      });
    });
    this.modalLayer.querySelector('[data-lm-unlock-book]')?.addEventListener('click', () => this.tryUnlockBookshelf());
    this.modalLayer.querySelector('[data-lm-jump-panel]')?.addEventListener('click', (e) => {
      const target = (e.currentTarget as HTMLButtonElement).dataset.lmJumpPanel as ActivePanel;
      this.activePanel = target;
      this.showHint = false;
      this.renderModal();
    });
    this.modalLayer.querySelector('[data-lm-go-act3]')?.addEventListener('click', () => this.enterAct3FromDiary());
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-lm-ks]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.audio.playPaperTap();
        const id = btn.dataset.lmKs as LanternKeepsakeId;
        this.selectedKeepsake = this.selectedKeepsake === id ? null : id;
        this.renderModal();
      });
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-lm-altar-slot]').forEach((btn) => {
      btn.addEventListener('click', () => this.clickAltarSlot(btn.dataset.lmAltarSlot as LanternDirectionId));
    });
    this.modalLayer.querySelector('[data-lm-ignite]')?.addEventListener('click', () => this.tryIgniteAltar());
  }

  private bindArchiveEvents(): void {
    this.modalLayer.querySelectorAll('[data-lm-close-archive]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.archiveOpen = false;
        this.renderModal();
      });
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-lm-arch-lang]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.audio.playPaperTap();
        this.archiveLang = btn.dataset.lmArchLang as ArchiveLang;
        this.renderModal();
      });
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-lm-arch-page]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.audio.playPaperTap();
        this.archivePage = Number(btn.dataset.lmArchPage) as 0 | 1 | 2;
        this.renderModal();
      });
    });
    this.modalLayer.querySelectorAll<HTMLButtonElement>('[data-lm-arch-step]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.audio.playPaperTap();
        const next = Math.max(0, Math.min(2, this.archivePage + Number(btn.dataset.lmArchStep)));
        this.archivePage = next as 0 | 1 | 2;
        this.renderModal();
      });
    });
  }

  // ===== Canvas Fine Rain & Warm Golden Motes =====
  private seedParticles(): void {
    this.raindrops = Array.from({ length: 110 }, () => ({
      x: Math.random() * 1400,
      y: Math.random() * 820,
      len: 14 + Math.random() * 24,
      speed: 440 + Math.random() * 340,
      alpha: 0.14 + Math.random() * 0.24,
    }));
    this.motes = Array.from({ length: 40 }, () => ({
      x: Math.random() * 1400,
      y: Math.random() * 820,
      r: 1.4 + Math.random() * 2.8,
      vx: (Math.random() - 0.5) * 18,
      vy: -10 - Math.random() * 18,
      alpha: 0.25 + Math.random() * 0.5,
      phase: Math.random() * Math.PI * 2,
    }));
  }

  private resizeCanvas(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvasW = Math.max(320, window.innerWidth);
    this.canvasH = Math.max(240, window.innerHeight);
    this.rainCanvas.width = Math.floor(this.canvasW * dpr);
    this.rainCanvas.height = Math.floor(this.canvasH * dpr);
    this.rainCanvas.style.width = `${this.canvasW}px`;
    this.rainCanvas.style.height = `${this.canvasH}px`;
    this.rainCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private startRaf(): void {
    if (this.rafId !== null) return;
    this.lastRafMs = performance.now();
    const tick = (now: number) => {
      if (!this.isOpen) return;
      const dt = Math.min(0.05, (now - this.lastRafMs) / 1000);
      this.lastRafMs = now;
      this.drawAtmosphere(dt, now / 1000);
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  private stopRaf(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private drawAtmosphere(dt: number, t: number): void {
    const ctx = this.rainCtx;
    ctx.clearRect(0, 0, this.canvasW, this.canvasH);
    const isEnding = this.act === 4;
    const speedScale = this.silenceFrozen ? 0.04 : 1;

    if (!isEnding) {
      ctx.save();
      ctx.lineWidth = 1.1;
      for (const drop of this.raindrops) {
        drop.x -= drop.speed * 0.22 * dt * speedScale;
        drop.y += drop.speed * dt * speedScale;
        if (drop.y > this.canvasH + 30) {
          drop.y = -30 - Math.random() * 120;
          drop.x = Math.random() * (this.canvasW + 220);
        }
        if (drop.x < -40) drop.x = this.canvasW + 40;

        ctx.strokeStyle = `rgba(195, 228, 240, ${drop.alpha * (this.silenceFrozen ? 0.45 : 1)})`;
        ctx.beginPath();
        ctx.moveTo(drop.x, drop.y);
        ctx.lineTo(drop.x - drop.len * 0.22, drop.y + drop.len);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Subtle warm lantern dust motes (or bright golden jasmine-sunlight motes in morning ending)
    ctx.save();
    for (const m of this.motes) {
      m.x += (m.vx + Math.sin(t * 0.8 + m.phase) * 8) * dt * (isEnding ? 1.1 : speedScale);
      m.y += m.vy * dt * (isEnding ? 1.3 : speedScale);
      if (m.y < -20) {
        m.y = this.canvasH + 15;
        m.x = Math.random() * this.canvasW;
      }
      if (m.x < -20) m.x = this.canvasW + 15;
      if (m.x > this.canvasW + 20) m.x = -15;

      const twinkle = 0.65 + 0.35 * Math.sin(t * 2.2 + m.phase);
      const a = m.alpha * twinkle * (isEnding ? 0.95 : 0.35);
      ctx.fillStyle = isEnding ? `rgba(255, 232, 165, ${a})` : `rgba(255, 206, 130, ${a})`;
      ctx.beginPath();
      ctx.arc(m.x, m.y, m.r * (isEnding ? 1.25 : 0.9), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}
