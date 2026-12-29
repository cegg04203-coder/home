import { PARTY_TEXT, tx } from '../../i18n';
import { TabletopLounge } from '../../ui/tabletopLounge';
import type { PartyGameHooks, PartyGameMsg, PartySlot } from './types';

type BombPhase = 'planting' | 'flipping' | 'finished';

interface DualCellResult {
  isMine: boolean;
  snackIcon: string;
}

const SAFE_SNACK_ICONS = ['🍢', '🧋', '🍰', '🍡', '☕', '🍍', '🥭', '🍪', '🍵'];
const MAX_HP = 3;
const BOMBS_PER_BOARD = 3;
const SAFE_CELLS_PER_BOARD = 9 - BOMBS_PER_BOARD; // 6

/**
 * Dual Independent 3×3 Minefield Game (双棋盘盲埋雷):
 * - Planting Phase: Each player secretly plants 3 mines on the 3×3 board that their opponent will walk on.
 * - Stepping Phase: Players take turns stepping on their OWN 3×3 board (which contains the 3 mines planted by the opponent),
 *   while watching a live mini-view of the opponent stepping across the board they planted!
 * - Strictly zero-knowledge over villia-relay: mine sets are NEVER transmitted until stepped on or game end.
 */
export class BombGridGame {
  private hooks: PartyGameHooks;
  private lounge: TabletopLounge;

  private hpSelfEl: HTMLSpanElement;
  private hpOppEl: HTMLSpanElement;
  private rematchTopBtn: HTMLButtonElement;

  private stageEl: HTMLDivElement;
  private phaseBannerEl: HTMLDivElement;
  private winBannerEl: HTMLDivElement;
  private bottomStatusEl: HTMLDivElement;

  private isOpen = false;
  private gameId = '';
  private phase: BombPhase = 'planting';
  private turn: PartySlot = 'host';
  private hp: { host: number; guest: number } = { host: MAX_HP, guest: MAX_HP };
  private stepSeq = 0;
  private pendingStepCell: number | null = null;

  /** Mines I planted for my opponent's 3x3 board (strictly local until stepped on or game over) */
  private myPlantedForOpp = new Set<number>();
  /** Opponent's planted mines on MY board (revealed ONLY at game end in online mode) */
  private oppPlantedForMeRevealed = new Set<number>();
  /** Solo AI's planted mines on player's 3x3 board */
  private soloAiPlantedForPlayer = new Set<number>();

  /** Cells revealed on MY 3x3 board (where I step) */
  private myBoardRevealed = new Map<number, DualCellResult>();
  /** Cells revealed on OPPONENT'S 3x3 board (where opponent steps) */
  private oppBoardRevealed = new Map<number, DualCellResult>();

  private readyState: { host: boolean; guest: boolean } = { host: false, guest: false };
  private winner: PartySlot | 'draw' | null = null;
  private winReason = '';

  private aiTimer: number | null = null;
  private stepFallbackTimer: number | null = null;

  constructor(hooks: PartyGameHooks) {
    this.hooks = hooks;

    // Use flat perspective so CSS 3D rotateX + overflow-y never breaks button hit-testing!
    this.lounge = new TabletopLounge({
      id: 'bombgrid-tabletop-overlay',
      title: tx('💣 双棋盘盲埋雷', '💣 Tebak Bom 2 Papan'),
      perspective: 'flat',
      extraClass: 'tl-bombgrid',
      onExit: () => this.close(),
      onEmote: (em) => this.hooks.onEmote?.(em),
    });

    this.lounge.topCenterEl.innerHTML = `
      <div class="bg-hp-strip">
        <span class="bg-hp-pill self" id="bg-hp-self"></span>
        <span class="bg-hp-vs">VS</span>
        <span class="bg-hp-pill opp" id="bg-hp-opp"></span>
      </div>
    `;
    this.lounge.topActionsEl.innerHTML = `
      <button type="button" class="tl-glass-btn" id="bg-restart-btn">🔄 ${tx('重开', 'Ulang')}</button>
    `;

    this.phaseBannerEl = document.createElement('div');
    this.phaseBannerEl.className = 'tl-banner-pill';
    this.phaseBannerEl.id = 'bg-phase-banner';
    this.lounge.bannerSlotEl.appendChild(this.phaseBannerEl);

    this.stageEl = document.createElement('div');
    this.stageEl.className = 'bg-dual-stage';
    this.stageEl.id = 'bg-dual-stage';
    this.lounge.boardSlotEl.appendChild(this.stageEl);

    this.hpSelfEl = this.lounge.topCenterEl.querySelector('#bg-hp-self') as HTMLSpanElement;
    this.hpOppEl = this.lounge.topCenterEl.querySelector('#bg-hp-opp') as HTMLSpanElement;
    this.rematchTopBtn = this.lounge.topActionsEl.querySelector('#bg-restart-btn') as HTMLButtonElement;
    this.winBannerEl = this.lounge.winBannerEl;
    this.bottomStatusEl = this.lounge.bottomStatusEl;

    this.rematchTopBtn.addEventListener('click', () => {
      this.startNewMatch(true);
    });

    // Event delegation on stageEl guarantees reliable click handling on every cell & button!
    this.stageEl.addEventListener('click', (ev) => {
      const target = ev.target as HTMLElement | null;
      if (!target) return;
      const cellBtn = target.closest<HTMLButtonElement>('[data-bg-cell]');
      if (cellBtn) {
        const idx = Number(cellBtn.dataset.bgCell);
        if (Number.isInteger(idx) && idx >= 0 && idx < 9) {
          this.handleCellClick(idx);
        }
        return;
      }
      if (target.closest('#bg-clear-mines-btn')) {
        this.clearPlantedMines();
        return;
      }
      if (target.closest('#bg-confirm-mines-btn')) {
        this.confirmPlanting();
      }
    });
  }

  public get openState(): boolean {
    return this.isOpen;
  }

  public isActiveMatch(): boolean {
    return this.isOpen && this.phase !== 'finished';
  }

  private getMySlot(): PartySlot {
    return this.hooks.getRole() === 'guest' ? 'guest' : 'host';
  }

  private getOppSlot(): PartySlot {
    return this.getMySlot() === 'host' ? 'guest' : 'host';
  }

  private isOnline(): boolean {
    return this.hooks.isSessionLive() && this.hooks.getRole() !== 'solo';
  }

  private clearTimers(): void {
    if (this.aiTimer !== null) {
      clearTimeout(this.aiTimer);
      this.aiTimer = null;
    }
    if (this.stepFallbackTimer !== null) {
      clearTimeout(this.stepFallbackTimer);
      this.stepFallbackTimer = null;
    }
  }

  public open(): void {
    const needInit = !this.isOpen && !this.gameId;
    this.isOpen = true;
    this.lounge.open();
    if (needInit) {
      this.startNewMatch(true);
    } else {
      this.render();
    }
  }

  public close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.lounge.close();
    this.clearTimers();
    if (this.isOnline() && this.gameId) {
      this.hooks.sendPacket({
        game: 'bombgrid',
        k: 'exit',
        gameId: this.gameId,
        byName: this.hooks.getLocalName(),
      });
    }
    this.gameId = '';
  }

  public refreshConnectionState(): void {
    if (this.isOpen) this.render();
  }

  public refreshLanguage(): void {
    this.lounge.setTitle(tx('💣 双棋盘盲埋雷', '💣 Tebak Bom 2 Papan'));
    this.lounge.refreshLabels();
    this.rematchTopBtn.textContent = `🔄 ${tx('重开', 'Ulang')}`;
    if (this.isOpen) this.render();
  }

  public resyncOnReconnect(): void {
    if (!this.isOpen || !this.isOnline() || !this.gameId) return;
    const mySlot = this.getMySlot();
    if (this.phase === 'planting' && this.readyState[mySlot]) {
      this.hooks.sendPacket({
        game: 'bombgrid',
        k: 'ready',
        gameId: this.gameId,
        slot: mySlot,
        ready: true,
        senderName: this.hooks.getLocalName(),
      });
    }
    this.hooks.sendPacket({
      game: 'bombgrid',
      k: 'sync_req',
      gameId: this.gameId,
      slot: mySlot,
    });
  }

  private startNewMatch(broadcast: boolean): void {
    this.clearTimers();
    this.gameId = `bg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    this.phase = 'planting';
    this.turn = this.isOnline() ? (Math.random() < 0.5 ? 'host' : 'guest') : 'host';
    this.hp = { host: MAX_HP, guest: MAX_HP };
    this.stepSeq = 0;
    this.pendingStepCell = null;
    this.myPlantedForOpp.clear();
    this.oppPlantedForMeRevealed.clear();
    this.soloAiPlantedForPlayer.clear();
    this.myBoardRevealed.clear();
    this.oppBoardRevealed.clear();
    this.readyState = { host: false, guest: false };
    this.winner = null;
    this.winReason = '';

    if (!this.isOnline()) {
      this.generateSoloAiMines();
    } else if (broadcast) {
      this.hooks.sendPacket({
        game: 'bombgrid',
        k: 'start',
        gameId: this.gameId,
        firstTurn: this.turn,
        starterName: this.hooks.getLocalName(),
      });
    }

    this.hooks.onPlayPop(600);
    this.lounge.feltSurfaceEl.scrollTop = 0;
    this.render();
  }

  private generateSoloAiMines(): void {
    this.soloAiPlantedForPlayer.clear();
    const pool = [0, 1, 2, 3, 4, 5, 6, 7, 8];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    for (let i = 0; i < BOMBS_PER_BOARD; i++) {
      this.soloAiPlantedForPlayer.add(pool[i]);
    }
  }

  private clearPlantedMines(): void {
    if (this.phase !== 'planting') return;
    const mySlot = this.getMySlot();
    if (this.readyState[mySlot]) return;
    this.myPlantedForOpp.clear();
    this.hooks.onPlayPop(420);
    this.render();
  }

  private handleCellClick(cell: number): void {
    const mySlot = this.getMySlot();

    if (this.phase === 'planting') {
      if (this.readyState[mySlot]) {
        this.hooks.onToast(tx('已锁定雷位，正在等待对方埋雷完成…', 'Bom sudah dikunci, menunggu lawan…'));
        return;
      }
      if (this.myPlantedForOpp.has(cell)) {
        this.myPlantedForOpp.delete(cell);
        this.hooks.onPlayPop(430);
      } else {
        if (this.myPlantedForOpp.size >= BOMBS_PER_BOARD) {
          this.hooks.onToast(
            tx('已放满 3 颗地雷！可点击已埋雷格子取消重选，或点击「确认埋雷」～', 'Sudah 3 bom! Ketuk petak bom untuk batal, atau Konfirmasi~')
          );
          return;
        }
        this.myPlantedForOpp.add(cell);
        this.hooks.onPlayPop(600 + this.myPlantedForOpp.size * 65);
      }
      this.render();
      return;
    }

    if (this.phase === 'flipping') {
      if (this.myBoardRevealed.has(cell)) return;
      if (this.pendingStepCell !== null) return;
      if (this.turn !== mySlot) {
        this.hooks.onToast(tx('现在是对方排雷回合，稍等一下哦～', 'Giliran lawan sekarang, tunggu sebentar~'));
        return;
      }

      this.stepSeq += 1;
      if (!this.isOnline()) {
        const isMine = this.soloAiPlantedForPlayer.has(cell);
        this.resolveStepOutcome(mySlot, cell, isMine);
      } else {
        this.pendingStepCell = cell;
        this.hooks.onPlayPop(520);
        this.hooks.sendPacket({
          game: 'bombgrid',
          k: 'step_req',
          gameId: this.gameId,
          seq: this.stepSeq,
          slot: mySlot,
          cell,
          senderName: this.hooks.getLocalName(),
        });
        this.render();
        if (this.stepFallbackTimer !== null) clearTimeout(this.stepFallbackTimer);
        this.stepFallbackTimer = window.setTimeout(() => {
          this.stepFallbackTimer = null;
          if (this.pendingStepCell === cell) {
            this.pendingStepCell = null;
            this.hooks.onToast(tx('网络响应稍慢，请再点击一次确认翻格～', 'Jaringan lambat, ketuk sekali lagi~'));
            this.render();
          }
        }, 3800);
      }
    }
  }

  private confirmPlanting(): void {
    if (this.phase !== 'planting') return;
    const mySlot = this.getMySlot();
    if (this.readyState[mySlot]) return;
    if (this.myPlantedForOpp.size !== BOMBS_PER_BOARD) {
      this.hooks.onToast(
        tx(`请先放满 ${BOMBS_PER_BOARD} 颗地雷（当前 ${this.myPlantedForOpp.size}/${BOMBS_PER_BOARD}）！`, `Tanam ${BOMBS_PER_BOARD} bom dulu (${this.myPlantedForOpp.size}/${BOMBS_PER_BOARD})!`)
      );
      return;
    }

    this.readyState[mySlot] = true;
    this.hooks.onPlayPop(780);

    if (!this.isOnline()) {
      this.readyState.guest = true;
      this.enterFlipPhase();
    } else {
      this.hooks.sendPacket({
        game: 'bombgrid',
        k: 'ready',
        gameId: this.gameId,
        slot: mySlot,
        ready: true,
        senderName: this.hooks.getLocalName(),
      });
      if (this.readyState.host && this.readyState.guest) {
        this.enterFlipPhase();
      } else {
        this.hooks.onToast(tx('✅ 已锁定 3 颗地雷，等待伙伴确认…', '✅ 3 bom dikunci, menunggu partner…'));
        this.render();
      }
    }
  }

  private enterFlipPhase(): void {
    this.phase = 'flipping';
    this.pendingStepCell = null;
    this.hooks.onPlayComboChord(2);
    this.lounge.triggerReaction(
      'happy',
      tx('💣 双方埋雷完毕！开始轮流排雷！', '💣 Semua bom siap! Giliran buka petak!'),
      2000
    );
    this.lounge.feltSurfaceEl.scrollTop = 0;
    this.render();
    this.maybeScheduleSoloAiTurn();
  }

  private countSafeCleared(board: Map<number, DualCellResult>): number {
    let n = 0;
    board.forEach((v) => {
      if (!v.isMine) n += 1;
    });
    return n;
  }

  private resolveStepOutcome(actorSlot: PartySlot, cell: number, isMine: boolean): void {
    if (this.phase !== 'flipping') return;
    const mySlot = this.getMySlot();
    const isMyAction = actorSlot === mySlot;
    const targetBoard = isMyAction ? this.myBoardRevealed : this.oppBoardRevealed;
    if (targetBoard.has(cell)) return;

    if (isMyAction) {
      if (this.stepFallbackTimer !== null) {
        clearTimeout(this.stepFallbackTimer);
        this.stepFallbackTimer = null;
      }
      this.pendingStepCell = null;
    }

    const actorName = isMyAction ? this.hooks.getLocalName() : this.hooks.getPartnerName();
    targetBoard.set(cell, {
      isMine,
      snackIcon: SAFE_SNACK_ICONS[cell % SAFE_SNACK_ICONS.length],
    });

    if (isMine) {
      this.hp[actorSlot] = Math.max(0, this.hp[actorSlot] - 1);
      if (this.hooks.onPlayBombExplosion) {
        this.hooks.onPlayBombExplosion();
      } else {
        this.hooks.onPlayLowThud();
      }
      this.lounge.flashSpotlight('red', 820);
      this.lounge.shakeTable(480);
      this.lounge.spawnBurst('boom', 22);
      this.hooks.onToast(
        isMyAction
          ? tx(`💥 你踩中了对方埋的雷！-1❤️（剩余 ${this.hp[actorSlot]}❤️）`, `💥 Kamu menginjak bom lawan! -1❤️`)
          : tx(`💥 ${actorName} 踩中了你埋的雷！-1❤️`, `💥 ${actorName} menginjak bommu! -1❤️`)
      );
      if (isMyAction) {
        this.lounge.triggerReaction('smirk', PARTY_TEXT.bombSmirk(), 2200);
      } else {
        this.lounge.triggerReaction('shock', PARTY_TEXT.bombShock(), 2200);
      }
    } else {
      this.hooks.onPlayPop(760);
      if (isMyAction) {
        this.lounge.triggerReaction('happy', tx('😅 躲过去了！', '😅 Lolos!'), 1200);
      } else {
        this.lounge.triggerReaction('smirk', tx('✨ 安全过关～', '✨ Aman~'), 1200);
      }
    }

    // Check victory / finish conditions:
    // 1. Someone stepped on all 3 mines (HP == 0)
    // 2. Someone safely cleared all 6 safe tiles on their board!
    const actorSafeCleared = this.countSafeCleared(targetBoard);
    if (this.hp.host <= 0 || this.hp.guest <= 0) {
      const loser: PartySlot = this.hp.host <= 0 ? 'host' : 'guest';
      const winSlot: PartySlot = loser === 'host' ? 'guest' : 'host';
      this.finishMatch(
        winSlot,
        tx('对方已踩爆全部 3 颗地雷！', 'Lawan menginjak semua 3 bom!')
      );
      return;
    }

    if (actorSafeCleared >= SAFE_CELLS_PER_BOARD) {
      this.finishMatch(
        actorSlot,
        tx(`${actorName} 率先排完全部 6 个安全格！`, `${actorName} membuka semua 6 petak aman!`)
      );
      return;
    }

    // Switch turn
    this.turn = actorSlot === 'host' ? 'guest' : 'host';
    this.render();
    this.maybeScheduleSoloAiTurn();
  }

  private finishMatch(winner: PartySlot | 'draw', reason: string): void {
    this.clearTimers();
    this.phase = 'finished';
    this.winner = winner;
    this.winReason = reason;

    if (!this.isOnline()) {
      this.oppPlantedForMeRevealed = new Set(this.soloAiPlantedForPlayer);
    } else {
      this.hooks.sendPacket({
        game: 'bombgrid',
        k: 'reveal_all',
        gameId: this.gameId,
        slot: this.getMySlot(),
        bombs: Array.from(this.myPlantedForOpp),
      });
    }

    const mySlot = this.getMySlot();
    if (this.winner === mySlot) {
      this.hooks.onPlayCelebration();
      this.hooks.onCelebrationBurst();
      this.lounge.triggerReaction('shock', tx('😵 输给你啦！再来一局！', '😵 Kamu menang! Main lagi!'), 4000);
      this.lounge.flashSpotlight('gold', 900);
      this.lounge.spawnBurst('gold', 24);
      this.hooks.onSystemChat(`💣 ${this.hooks.getLocalName()} 在双棋盘盲埋雷中获胜！`, true);
    } else if (this.winner === 'draw') {
      this.hooks.onPlayPop(660);
      this.lounge.triggerReaction('happy', tx('🤝 势均力敌！平局！', '🤝 Seri!'), 4000);
    } else {
      this.hooks.onPlayLowThud();
      this.lounge.triggerReaction('smirk', tx('🏆 嘿嘿，我赢啦！', '🏆 Hehe, aku menang!'), 4000);
    }

    this.render();
  }

  private maybeScheduleSoloAiTurn(): void {
    if (this.isOnline() || this.phase !== 'flipping') return;
    if (this.turn !== 'guest') return;
    if (this.aiTimer !== null) clearTimeout(this.aiTimer);
    this.aiTimer = window.setTimeout(() => {
      this.aiTimer = null;
      if (this.phase !== 'flipping' || this.turn !== 'guest') return;
      const available: number[] = [];
      for (let i = 0; i < 9; i++) {
        if (!this.oppBoardRevealed.has(i)) available.push(i);
      }
      if (available.length === 0) return;
      const pick = available[Math.floor(Math.random() * available.length)];
      const isMine = this.myPlantedForOpp.has(pick);
      this.resolveStepOutcome('guest', pick, isMine);
    }, 900);
  }

  public handleMessage(msg: Extract<PartyGameMsg, { game: 'bombgrid' }>): void {
    const mySlot = this.getMySlot();
    switch (msg.k) {
      case 'start': {
        this.clearTimers();
        this.gameId = msg.gameId;
        this.phase = 'planting';
        this.turn = msg.firstTurn;
        this.hp = { host: MAX_HP, guest: MAX_HP };
        this.stepSeq = 0;
        this.pendingStepCell = null;
        this.myPlantedForOpp.clear();
        this.oppPlantedForMeRevealed.clear();
        this.myBoardRevealed.clear();
        this.oppBoardRevealed.clear();
        this.readyState = { host: false, guest: false };
        this.winner = null;
        this.winReason = '';

        if (!this.isOpen) {
          this.isOpen = true;
          this.lounge.open();
        }
        this.hooks.onPlayPop(660);
        this.hooks.onToast(
          tx(
            `💣 ${msg.starterName} 发起了「双棋盘盲埋雷」，快在对方棋盘上秘密埋 3 颗雷！`,
            `💣 ${msg.starterName} memulai Tebak Bom! Tanam 3 bom untuk papan lawan!`
          )
        );
        this.render();
        break;
      }
      case 'ready': {
        if (msg.gameId !== this.gameId) return;
        this.readyState[msg.slot] = msg.ready;
        this.hooks.onPlayPop(640);
        if (this.readyState.host && this.readyState.guest && this.phase === 'planting') {
          this.enterFlipPhase();
        } else {
          this.lounge.triggerReaction('happy', tx('✅ 我埋好 3 颗雷啦！等你哦～', '✅ 3 bomku siap!'), 2000);
          this.render();
        }
        break;
      }
      case 'step_req': {
        if (msg.gameId !== this.gameId || this.phase !== 'flipping') return;
        if (msg.slot === mySlot) return;
        // Strictly check ONLY whether the stepped cell has OUR planted mine for the opponent!
        const isMine = this.myPlantedForOpp.has(msg.cell);
        this.hooks.sendPacket({
          game: 'bombgrid',
          k: 'step_res',
          gameId: this.gameId,
          seq: msg.seq,
          actorSlot: msg.slot,
          cell: msg.cell,
          isMine,
          responderSlot: mySlot,
        });
        this.resolveStepOutcome(msg.slot, msg.cell, isMine);
        break;
      }
      case 'step_res': {
        if (msg.gameId !== this.gameId || this.phase !== 'flipping') return;
        this.resolveStepOutcome(msg.actorSlot, msg.cell, msg.isMine);
        break;
      }
      case 'reveal_all': {
        if (msg.gameId !== this.gameId) return;
        if (msg.slot !== mySlot) {
          this.oppPlantedForMeRevealed = new Set(msg.bombs);
          this.render();
        }
        break;
      }
      case 'sync_req': {
        if (msg.gameId !== this.gameId) return;
        if (this.phase === 'planting' && this.readyState[mySlot]) {
          this.hooks.sendPacket({
            game: 'bombgrid',
            k: 'ready',
            gameId: this.gameId,
            slot: mySlot,
            ready: true,
            senderName: this.hooks.getLocalName(),
          });
        } else if (this.phase === 'finished') {
          this.hooks.sendPacket({
            game: 'bombgrid',
            k: 'reveal_all',
            gameId: this.gameId,
            slot: mySlot,
            bombs: Array.from(this.myPlantedForOpp),
          });
        }
        break;
      }
      case 'exit': {
        if (msg.gameId && msg.gameId !== this.gameId) return;
        this.hooks.onToast(tx(`💣 ${msg.byName} 离开了盲埋雷牌桌`, `💣 ${msg.byName} keluar dari Tebak Bom`));
        break;
      }
    }
  }

  private formatHearts(count: number): string {
    return '❤️'.repeat(Math.max(0, count)) + '🖤'.repeat(Math.max(0, MAX_HP - count));
  }

  private renderPlantingHtml(myReady: boolean, oppName: string): string {
    const count = this.myPlantedForOpp.size;
    const isFull = count === BOMBS_PER_BOARD;

    const cellsHtml = Array.from({ length: 9 }, (_, idx) => {
      const planted = this.myPlantedForOpp.has(idx);
      return `
        <button
          type="button"
          class="bg-cell-btn${planted ? ' planted' : ''}"
          data-bg-cell="${idx}"
          ${myReady ? 'disabled' : ''}
        >
          <span class="bg-cell-idx">${idx + 1}</span>
          <span class="bg-cell-ico">${planted ? '💣' : '✦'}</span>
          <span class="bg-cell-lbl">${planted ? tx('已埋雷', 'Bom') : tx('点此埋雷', 'Tanam')}</span>
        </button>
      `;
    }).join('');

    return `
      <div class="bg-plant-box">
        <div class="bg-board-caption">🎯 ${tx(`给 ${oppName} 埋雷的 3×3 棋盘`, `Papan 3×3 untuk ${oppName}`)}</div>
        <div class="bg-board-subcaption">${tx('点击格子埋下 3 颗秘密地雷（对方不可见，再次点击可取消重选）', 'Ketuk petak untuk menanam 3 bom rahasia (ketuk lagi untuk batal)')}</div>
        <div class="bg-grid-3x3">${cellsHtml}</div>
        <div class="bg-plant-controls">
          <span class="bg-count-pill${isFull ? ' full' : ''}">💣 ${tx('已埋', 'Bom')} ${count} / ${BOMBS_PER_BOARD}</span>
          ${
            !myReady
              ? `
            <button type="button" class="tl-glass-btn" id="bg-clear-mines-btn" ${count === 0 ? 'disabled' : ''}>🔄 ${tx('清空重选', 'Reset')}</button>
            <button type="button" class="tl-glass-btn primary" id="bg-confirm-mines-btn" ${isFull ? '' : 'disabled'}>✅ ${tx('确认埋雷', 'Konfirmasi')} (${count}/${BOMBS_PER_BOARD})</button>
          `
              : `<span class="bg-count-pill full">🔒 ${tx('已锁定！等待对方完成埋雷…', 'Terkunci! Menunggu lawan…')}</span>`
          }
        </div>
      </div>
    `;
  }

  private renderSteppingHtml(mySlot: PartySlot, oppName: string): string {
    const isMyTurn = this.phase === 'flipping' && this.turn === mySlot && this.pendingStepCell === null;
    const mySafe = this.countSafeCleared(this.myBoardRevealed);
    const oppSafe = this.countSafeCleared(this.oppBoardRevealed);

    // 1. Primary board: MY 3x3 board (opponent planted 3 mines here; I step on it!)
    const myCellsHtml = Array.from({ length: 9 }, (_, idx) => {
      const rev = this.myBoardRevealed.get(idx);
      const isChecking = this.pendingStepCell === idx;
      const revealEndMine = this.phase === 'finished' && !rev && this.oppPlantedForMeRevealed.has(idx);
      let cls = 'bg-cell-btn';
      let ico = '❓';
      let lbl = isMyTurn ? tx('翻开', 'Buka') : tx('未翻', 'Tutup');

      if (rev) {
        if (rev.isMine) {
          cls += ' boom';
          ico = '💥';
          lbl = 'BOOM -1❤️';
        } else {
          cls += ' safe';
          ico = rev.snackIcon;
          lbl = tx('✓ 安全', '✓ Aman');
        }
      } else if (revealEndMine) {
        cls += ' unrevealed-mine';
        ico = '💣';
        lbl = tx('暗雷', 'Bom');
      } else if (isChecking) {
        cls += ' checking';
        ico = '⏳';
        lbl = tx('判定中', 'Cek…');
      }

      const disabled = this.phase !== 'flipping' || !isMyTurn || Boolean(rev);
      return `
        <button type="button" class="${cls}" data-bg-cell="${idx}" ${disabled ? 'disabled' : ''}>
          <span class="bg-cell-idx">${idx + 1}</span>
          <span class="bg-cell-ico">${ico}</span>
          <span class="bg-cell-lbl">${lbl}</span>
        </button>
      `;
    }).join('');

    // 2. Side Mini-Board: OPPONENT'S 3x3 board (I planted 3 mines here; opponent steps on it!)
    const oppCellsHtml = Array.from({ length: 9 }, (_, idx) => {
      const rev = this.oppBoardRevealed.get(idx);
      const iPlantedMine = this.myPlantedForOpp.has(idx);
      let cls = 'bg-cell-btn mini';
      let ico = iPlantedMine ? '💣' : '·';
      let lbl = iPlantedMine ? tx('我方雷', 'Bomku') : '';

      if (rev) {
        if (rev.isMine) {
          cls += ' boom';
          ico = '💥';
          lbl = tx('中雷!', 'Kena!');
        } else {
          cls += ' safe';
          ico = rev.snackIcon;
          lbl = tx('安全', 'Aman');
        }
      } else if (iPlantedMine) {
        cls += ' planted';
      }

      return `
        <div class="${cls}">
          <span class="bg-cell-idx">${idx + 1}</span>
          <span class="bg-cell-ico">${ico}</span>
          <span class="bg-cell-lbl">${lbl}</span>
        </div>
      `;
    }).join('');

    return `
      <div class="bg-dual-play-grid">
        <div class="bg-board-panel${isMyTurn ? ' primary-turn' : ''}">
          <div class="bg-board-caption">🦶 ${tx('我脚下的 3×3 棋盘（点格排雷）', 'Papanku 3×3 (Ketuk untuk buka)')}</div>
          <div class="bg-grid-3x3">${myCellsHtml}</div>
          <div class="bg-panel-stat">${tx(`安全排雷 ${mySafe}/${SAFE_CELLS_PER_BOARD} · 剩余 ${this.hp[mySlot]}❤️`, `Aman ${mySafe}/${SAFE_CELLS_PER_BOARD} · ${this.hp[mySlot]}❤️`)}</div>
        </div>

        <div class="bg-board-panel mini">
          <div class="bg-board-caption">👀 ${tx(`${oppName} 的棋盘（我埋的 3 颗雷）`, `Papan ${oppName} (3 Bomku)`)}</div>
          <div class="bg-grid-3x3 mini">${oppCellsHtml}</div>
          <div class="bg-panel-stat">${tx(`对方安全 ${oppSafe}/${SAFE_CELLS_PER_BOARD} · 剩余 ${this.hp[this.getOppSlot()]}❤️`, `Aman ${oppSafe}/${SAFE_CELLS_PER_BOARD} · ${this.hp[this.getOppSlot()]}❤️`)}</div>
        </div>
      </div>
    `;
  }

  private render(): void {
    if (!this.isOpen) return;
    const mySlot = this.getMySlot();
    const oppSlot = this.getOppSlot();
    const myName = this.hooks.getLocalName();
    const oppName = this.isOnline() ? this.hooks.getPartnerName() : PARTY_TEXT.memPracticePartner();

    this.hpSelfEl.textContent = `${myName.slice(0, 6)} ${this.formatHearts(this.hp[mySlot])}`;
    this.hpOppEl.textContent = `${oppName.slice(0, 6)} ${this.formatHearts(this.hp[oppSlot])}`;

    // Update opponent presence
    if (this.phase === 'planting') {
      if (this.readyState[oppSlot]) {
        this.lounge.setOpponent(oppName, 'locked', tx('✅ 已埋好 3 颗雷', '✅ 3 bom siap'));
      } else {
        this.lounge.setOpponent(oppName, 'thinking', tx('🕵️ 正在给你埋雷…', '🕵️ Menanam bom…'));
      }
    } else if (this.phase === 'flipping') {
      if (this.turn !== mySlot) {
        this.lounge.setOpponent(oppName, 'thinking', tx('🦶 正在翻你的棋盘…', '🦶 Membuka petak…'));
      } else {
        this.lounge.setOpponent(oppName, 'idle', tx('👀 看你踩哪一格…', '👀 Menunggumu…'));
      }
    } else {
      this.lounge.setOpponent(oppName, 'idle', PARTY_TEXT.bombPhaseEnd());
    }

    // Phase banner
    if (this.phase === 'planting') {
      this.phaseBannerEl.innerHTML = `<strong>${tx('阶段一 · 双棋盘埋雷', 'Tahap 1 · Tanam Bom')}</strong> · ${tx(`请给对方埋 ${BOMBS_PER_BOARD} 颗雷（已选 ${this.myPlantedForOpp.size}/${BOMBS_PER_BOARD}）`, `Tanam ${BOMBS_PER_BOARD} bom (${this.myPlantedForOpp.size}/${BOMBS_PER_BOARD})`)}`;
    } else if (this.phase === 'flipping') {
      const turnText =
        this.pendingStepCell !== null
          ? tx('⏳ 正在判定格位…', '⏳ Memeriksa petak…')
          : this.turn === mySlot
            ? tx('✨ 轮到你啦！在左盘选一格排雷', '✨ Giliranmu! Pilih petak di papanmu')
            : tx(`⏳ 等待 ${oppName} 翻格…`, `⏳ Menunggu ${oppName}…`);
      this.phaseBannerEl.innerHTML = `<strong>${tx('阶段二 · 轮流排雷', 'Tahap 2 · Buka Petak')}</strong> · ${turnText}`;
    } else {
      this.phaseBannerEl.innerHTML = `<strong>${PARTY_TEXT.bombPhaseEnd()}</strong> · ${this.winReason || tx('已揭晓双方所有隐藏雷位', 'Semua bom telah dibuka')}`;
    }

    // Main stage HTML
    const myReady = this.readyState[mySlot];
    if (this.phase === 'planting') {
      this.stageEl.innerHTML = this.renderPlantingHtml(myReady, oppName);
    } else {
      this.stageEl.innerHTML = this.renderSteppingHtml(mySlot, oppName);
    }

    // Bottom status bar
    if (this.phase === 'planting') {
      this.bottomStatusEl.innerHTML = myReady
        ? `<span>⏳ ${PARTY_TEXT.waitingPartner()}</span>`
        : `<span>💣 ${tx('已埋雷', 'Bom')} ${this.myPlantedForOpp.size} / ${BOMBS_PER_BOARD}</span>`;
    } else if (this.phase === 'flipping') {
      this.bottomStatusEl.innerHTML = `
        <span class="tt-status-turn">${this.turn === mySlot ? PARTY_TEXT.yourTurn() : PARTY_TEXT.waitingPartner()}</span>
        <span class="tt-status-score">${tx(`排完 6 个安全格直接获胜`, `Buka 6 petak aman untuk menang`)}</span>
      `;
    } else {
      this.bottomStatusEl.innerHTML = `<span>${PARTY_TEXT.bombPhaseEnd()}</span>`;
    }

    // Win settlement banner
    if (this.phase === 'finished') {
      this.winBannerEl.classList.remove('hidden');
      const resultText =
        this.winner === mySlot
          ? PARTY_TEXT.youWin()
          : this.winner === 'draw'
            ? PARTY_TEXT.drawTitle()
            : PARTY_TEXT.partnerWin(oppName);
      this.winBannerEl.innerHTML = `
        <div class="tt-win-text">${resultText}</div>
        <div style="font-size:13px; color:#f2deb6; opacity:0.9;">${this.winReason}</div>
        <div class="tt-win-actions">
          <button type="button" class="btn-primary tabletop-btn" data-bg-rematch>${PARTY_TEXT.playAgain()}</button>
          <button type="button" class="btn-secondary tabletop-btn" data-bg-exit>${PARTY_TEXT.exitTabletop()}</button>
        </div>
      `;
      this.winBannerEl.querySelector('[data-bg-rematch]')?.addEventListener('click', () => {
        this.startNewMatch(true);
      });
      this.winBannerEl.querySelector('[data-bg-exit]')?.addEventListener('click', () => {
        this.close();
      });
    } else {
      this.winBannerEl.classList.add('hidden');
    }
  }
}
