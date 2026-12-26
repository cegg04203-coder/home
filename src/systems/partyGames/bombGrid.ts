import { PARTY_TEXT, tx } from '../../i18n';
import type { EmoteId } from '../../types';
import { TabletopBackdropCanvas } from '../../ui/tabletopBackdrop';
import type { PartyGameHooks, PartyGameMsg, PartySlot } from './types';

type BombPhase = 'planting' | 'flipping' | 'finished';

interface RevealedCellInfo {
  outcome: 'safe' | 'own_safe' | 'boom';
  flippedBy: PartySlot;
  snackIcon: string;
  hitOpponentBomb: boolean;
  hitOwnBomb: boolean;
}

const SAFE_SNACK_ICONS = ['🍢', '🧋', '🍰', '🍡', '☕', '🍍', '🥭', '🍪', '🍵'];
const MAX_HP = 3;
const BOMBS_PER_PLAYER = 3;

export class BombGridGame {
  private hooks: PartyGameHooks;
  private overlay: HTMLDivElement;
  private backdropCanvas: HTMLCanvasElement;
  private backdrop: TabletopBackdropCanvas | null = null;

  private titleEl: HTMLDivElement;
  private hpSelfEl: HTMLSpanElement;
  private hpOppEl: HTMLSpanElement;
  private modeBtn: HTMLButtonElement;
  private exitBtn: HTMLButtonElement;

  private tableWrap: HTMLDivElement;
  private boardEl: HTMLDivElement;
  private phaseBannerEl: HTMLDivElement;
  private winBannerEl: HTMLDivElement;
  private bottomStatusEl: HTMLDivElement;
  private confirmBtn: HTMLButtonElement;

  private isOpen = false;
  private gameId = '';
  private phase: BombPhase = 'planting';
  private friendlyFire = false;
  private turn: PartySlot = 'host';
  private hp: { host: number; guest: number } = { host: MAX_HP, guest: MAX_HP };
  private flipSeq = 0;
  private pendingFlipCell: number | null = null;

  /** Strictly local secret bombs — NEVER transmitted until a cell is flipped or game finishes */
  private myBombs = new Set<number>();
  /** Solo AI bombs (or revealed opponent bombs ONLY at game end) */
  private oppBombsRevealed = new Set<number>();
  private soloAiBombs = new Set<number>();

  private readyState: { host: boolean; guest: boolean } = { host: false, guest: false };
  private revealedCells = new Map<number, RevealedCellInfo>();
  private winner: PartySlot | 'draw' | null = null;

  private aiTimer: number | null = null;
  private flipFallbackTimer: number | null = null;

  constructor(hooks: PartyGameHooks) {
    this.hooks = hooks;

    this.overlay = document.createElement('div');
    this.overlay.id = 'bombgrid-tabletop-overlay';
    this.overlay.className = 'tabletop-fp-overlay hidden';
    this.overlay.innerHTML = `
      <div class="tabletop-fp-top">
        <div class="tabletop-fp-title" id="bg-tt-title">${PARTY_TEXT.bombTitle()}</div>
        <div class="bg-hp-strip">
          <span class="bg-hp-pill self" id="bg-hp-self"></span>
          <span class="bg-hp-vs">VS</span>
          <span class="bg-hp-pill opp" id="bg-hp-opp"></span>
        </div>
        <div class="tabletop-fp-controls">
          <button type="button" class="btn-secondary tabletop-btn" id="bg-mode-btn"></button>
          <button type="button" class="btn-primary tabletop-btn" id="bg-exit-btn">${PARTY_TEXT.exitTabletop()}</button>
        </div>
      </div>

      <div class="tabletop-partner-stage">
        <canvas id="bg-tt-backdrop"></canvas>
      </div>

      <div class="tabletop-velvet-stage">
        <div class="bg-phase-banner" id="bg-phase-banner"></div>
        <div class="tabletop-velvet-mat bombgrid-velvet-mat" id="bg-tt-wrap">
          <div class="tabletop-perspective-plane bombgrid-perspective">
            <div class="bombgrid-board tabletop-3d-grid" id="bg-board"></div>
          </div>
          <div class="tabletop-win-banner hidden" id="bg-win-banner"></div>
        </div>
      </div>

      <div class="tabletop-fp-bottom">
        <div class="tabletop-emotes">
          <button type="button" class="emote-btn" data-bg-emote="heart" title="爱心">❤️</button>
          <button type="button" class="emote-btn" data-bg-emote="happy" title="开心">😊</button>
          <button type="button" class="emote-btn" data-bg-emote="coffee" title="干杯">☕</button>
          <button type="button" class="emote-btn" data-bg-emote="music" title="哼歌">🎵</button>
        </div>
        <div class="tabletop-bottom-status" id="bg-bottom-status"></div>
        <button type="button" class="btn-primary tabletop-btn hidden" id="bg-confirm-btn">${PARTY_TEXT.bombConfirmBtn()}</button>
      </div>
    `;

    this.backdropCanvas = this.overlay.querySelector('#bg-tt-backdrop') as HTMLCanvasElement;
    this.titleEl = this.overlay.querySelector('#bg-tt-title') as HTMLDivElement;
    this.hpSelfEl = this.overlay.querySelector('#bg-hp-self') as HTMLSpanElement;
    this.hpOppEl = this.overlay.querySelector('#bg-hp-opp') as HTMLSpanElement;
    this.modeBtn = this.overlay.querySelector('#bg-mode-btn') as HTMLButtonElement;
    this.exitBtn = this.overlay.querySelector('#bg-exit-btn') as HTMLButtonElement;
    this.tableWrap = this.overlay.querySelector('#bg-tt-wrap') as HTMLDivElement;
    this.boardEl = this.overlay.querySelector('#bg-board') as HTMLDivElement;
    this.phaseBannerEl = this.overlay.querySelector('#bg-phase-banner') as HTMLDivElement;
    this.winBannerEl = this.overlay.querySelector('#bg-win-banner') as HTMLDivElement;
    this.bottomStatusEl = this.overlay.querySelector('#bg-bottom-status') as HTMLDivElement;
    this.confirmBtn = this.overlay.querySelector('#bg-confirm-btn') as HTMLButtonElement;

    if (
      hooks.getLocalPlayer &&
      hooks.getRemotePlayer &&
      hooks.getWorld &&
      hooks.getPreviewSpriteCanvas
    ) {
      this.backdrop = new TabletopBackdropCanvas(this.backdropCanvas, {
        getLocalPlayer: () => hooks.getLocalPlayer!(),
        getRemotePlayer: () => hooks.getRemotePlayer!(),
        getWorld: () => hooks.getWorld!(),
        getPreviewSpriteCanvas: (c, cs, p) => hooks.getPreviewSpriteCanvas!(c, cs, p),
      });
    }

    this.exitBtn.addEventListener('click', () => this.close());
    this.modeBtn.addEventListener('click', () => this.toggleFriendlyFire());
    this.confirmBtn.addEventListener('click', () => this.confirmPlanting());

    this.overlay.querySelectorAll<HTMLButtonElement>('[data-bg-emote]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const em = btn.dataset.bgEmote as EmoteId;
        this.hooks.onEmote?.(em);
        this.backdrop?.spawnEmoteHeart();
      });
    });

    document.body.appendChild(this.overlay);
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
    if (this.flipFallbackTimer !== null) {
      clearTimeout(this.flipFallbackTimer);
      this.flipFallbackTimer = null;
    }
  }

  public open(): void {
    const firstOpen = !this.isOpen;
    this.isOpen = true;
    this.overlay.classList.remove('hidden');
    this.backdrop?.start();
    if (firstOpen && !this.gameId) {
      this.startNewMatch(true);
    } else {
      this.render();
    }
  }

  public close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.overlay.classList.add('hidden');
    this.backdrop?.stop();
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
    this.titleEl.textContent = PARTY_TEXT.bombTitle();
    this.exitBtn.textContent = PARTY_TEXT.exitTabletop();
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
    this.turn = Math.random() < 0.5 ? 'host' : 'guest';
    this.hp = { host: MAX_HP, guest: MAX_HP };
    this.flipSeq = 0;
    this.pendingFlipCell = null;
    this.myBombs.clear();
    this.oppBombsRevealed.clear();
    this.soloAiBombs.clear();
    this.readyState = { host: false, guest: false };
    this.revealedCells.clear();
    this.winner = null;

    if (!this.isOnline()) {
      this.turn = 'host';
      this.generateSoloAiBombs();
    } else if (broadcast) {
      this.hooks.sendPacket({
        game: 'bombgrid',
        k: 'start',
        gameId: this.gameId,
        firstTurn: this.turn,
        friendlyFire: this.friendlyFire,
        starterName: this.hooks.getLocalName(),
      });
    }

    this.hooks.onPlayPop(600);
    this.render();
  }

  private generateSoloAiBombs(): void {
    this.soloAiBombs.clear();
    const pool = [0, 1, 2, 3, 4, 5, 6, 7, 8];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    for (let i = 0; i < BOMBS_PER_PLAYER; i++) {
      this.soloAiBombs.add(pool[i]);
    }
  }

  private toggleFriendlyFire(): void {
    if (this.phase !== 'planting') {
      this.hooks.onToast(tx('翻牌阶段已开始，下局可在埋雷阶段切换规则～', 'Fase buka kartu sudah mulai, ubah mode di ronde berikutnya~'));
      return;
    }
    this.friendlyFire = !this.friendlyFire;
    this.hooks.onPlayPop(540);
    if (this.isOnline() && this.gameId) {
      this.hooks.sendPacket({
        game: 'bombgrid',
        k: 'mode',
        gameId: this.gameId,
        friendlyFire: this.friendlyFire,
      });
    }
    this.render();
  }

  private handleCellClick(cell: number): void {
    if (this.phase === 'planting') {
      const mySlot = this.getMySlot();
      if (this.readyState[mySlot]) return;
      if (this.myBombs.has(cell)) {
        this.myBombs.delete(cell);
        this.hooks.onPlayPop(440);
      } else {
        if (this.myBombs.size >= BOMBS_PER_PLAYER) {
          this.hooks.onToast(tx('最多埋 3 颗炸弹，点击已选牌可取消重选～', 'Maksimal 3 bom, ketuk kartu terpilih untuk batal~'));
          return;
        }
        this.myBombs.add(cell);
        this.hooks.onPlayPop(620 + this.myBombs.size * 55);
      }
      this.render();
      return;
    }

    if (this.phase === 'flipping') {
      if (this.revealedCells.has(cell)) return;
      if (this.pendingFlipCell !== null) return;
      const mySlot = this.getMySlot();
      if (this.turn !== mySlot) {
        this.hooks.onToast(tx('现在是伙伴的翻牌回合哦～', 'Giliran partner sekarang~'));
        return;
      }

      this.flipSeq += 1;
      const actorHasBomb = this.myBombs.has(cell);

      if (!this.isOnline()) {
        const hitOpp = this.soloAiBombs.has(cell);
        this.resolveFlipOutcome(mySlot, cell, hitOpp, actorHasBomb);
      } else {
        this.pendingFlipCell = cell;
        this.hooks.onPlayPop(520);
        this.hooks.sendPacket({
          game: 'bombgrid',
          k: 'flip_req',
          gameId: this.gameId,
          seq: this.flipSeq,
          slot: mySlot,
          cell,
          actorHasBomb,
          senderName: this.hooks.getLocalName(),
        });
        this.render();
        if (this.flipFallbackTimer !== null) clearTimeout(this.flipFallbackTimer);
        this.flipFallbackTimer = window.setTimeout(() => {
          this.flipFallbackTimer = null;
          if (this.pendingFlipCell === cell) {
            this.pendingFlipCell = null;
            this.hooks.onToast(tx('网络稍有波动，请再点一次确认翻牌～', 'Jaringan agak lambat, ketuk sekali lagi~'));
            this.render();
          }
        }, 4000);
      }
    }
  }

  private confirmPlanting(): void {
    if (this.phase !== 'planting') return;
    if (this.myBombs.size !== BOMBS_PER_PLAYER) {
      this.hooks.onToast(tx('请先选满 3 张牌埋雷哦！', 'Pilih 3 kartu untuk menanam bom dulu!'));
      return;
    }
    const mySlot = this.getMySlot();
    if (this.readyState[mySlot]) return;
    this.readyState[mySlot] = true;
    this.hooks.onPlayPop(760);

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
        this.render();
      }
    }
  }

  private enterFlipPhase(): void {
    this.phase = 'flipping';
    this.pendingFlipCell = null;
    this.hooks.onPlayComboChord(2);
    this.backdrop?.triggerReaction('happy', tx('🃏 双方就绪！开始博弈！', '🃏 Semua siap! Mulai!'), 1800);
    this.render();
    this.maybeScheduleSoloAiTurn();
  }

  private resolveFlipOutcome(
    actorSlot: PartySlot,
    cell: number,
    hitOpponentBomb: boolean,
    hitOwnBomb: boolean
  ): void {
    if (this.revealedCells.has(cell) || this.phase !== 'flipping') return;
    if (this.flipFallbackTimer !== null) {
      clearTimeout(this.flipFallbackTimer);
      this.flipFallbackTimer = null;
    }
    this.pendingFlipCell = null;

    const mySlot = this.getMySlot();
    const isMyAction = actorSlot === mySlot;
    const actorName = isMyAction ? this.hooks.getLocalName() : this.hooks.getPartnerName();

    const takesDamage = this.friendlyFire ? hitOpponentBomb || hitOwnBomb : hitOpponentBomb;
    const outcome: RevealedCellInfo['outcome'] = takesDamage
      ? 'boom'
      : hitOwnBomb
        ? 'own_safe'
        : 'safe';

    this.revealedCells.set(cell, {
      outcome,
      flippedBy: actorSlot,
      snackIcon: SAFE_SNACK_ICONS[cell % SAFE_SNACK_ICONS.length],
      hitOpponentBomb,
      hitOwnBomb,
    });

    if (outcome === 'boom') {
      this.hp[actorSlot] = Math.max(0, this.hp[actorSlot] - 1);
      if (this.hooks.onPlayBombExplosion) {
        this.hooks.onPlayBombExplosion();
      } else {
        this.hooks.onPlayLowThud();
      }
      this.triggerTableShakeAndExplosion(cell);
      this.hooks.onToast(PARTY_TEXT.bombHitBoom(actorName));
      if (isMyAction) {
        this.backdrop?.triggerReaction('smirk', PARTY_TEXT.bombSmirk(), 2400);
      } else {
        this.backdrop?.triggerReaction('shock', PARTY_TEXT.bombShock(), 2400);
      }
    } else if (outcome === 'own_safe') {
      this.hooks.onPlayPop(580);
      if (isMyAction) {
        this.hooks.onToast(PARTY_TEXT.bombOwnSafeToast());
      } else {
        this.backdrop?.triggerReaction('happy', PARTY_TEXT.bombNice(), 1600);
      }
    } else {
      this.hooks.onPlayPop(760);
      if (!isMyAction) {
        this.backdrop?.triggerReaction('happy', PARTY_TEXT.bombNice(), 1400);
      }
    }

    // Check game end
    if (this.hp.host <= 0 || this.hp.guest <= 0 || this.revealedCells.size >= 9) {
      this.finishMatch();
      return;
    }

    // Switch turn
    this.turn = actorSlot === 'host' ? 'guest' : 'host';
    this.render();
    this.maybeScheduleSoloAiTurn();
  }

  private finishMatch(): void {
    this.clearTimers();
    this.phase = 'finished';
    if (this.hp.host > this.hp.guest) {
      this.winner = 'host';
    } else if (this.hp.guest > this.hp.host) {
      this.winner = 'guest';
    } else {
      this.winner = 'draw';
    }

    if (!this.isOnline()) {
      this.oppBombsRevealed = new Set(this.soloAiBombs);
    } else {
      // Now that the game is over, safely broadcast our planted bombs so both sides see all remaining bombs!
      this.hooks.sendPacket({
        game: 'bombgrid',
        k: 'reveal_all',
        gameId: this.gameId,
        slot: this.getMySlot(),
        bombs: Array.from(this.myBombs),
      });
    }

    const mySlot = this.getMySlot();
    if (this.winner === mySlot) {
      this.hooks.onPlayCelebration();
      this.hooks.onCelebrationBurst();
      this.backdrop?.triggerReaction('shock', tx('😵 输给你啦！再来一局！', '😵 Kamu menang! Main lagi!'), 4000);
      this.hooks.onSystemChat(`💣 ${this.hooks.getLocalName()} 在九宫格盲埋雷中获胜！`, true);
    } else if (this.winner === 'draw') {
      this.hooks.onPlayPop(660);
      this.backdrop?.triggerReaction('happy', tx('🤝 势均力敌！平局！', '🤝 Seri! Hebat!'), 4000);
    } else {
      this.hooks.onPlayLowThud();
      this.backdrop?.triggerReaction('smirk', tx('🏆 嘿嘿，我赢啦！', '🏆 Hehe, aku menang!'), 4000);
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
        if (!this.revealedCells.has(i)) available.push(i);
      }
      if (available.length === 0) return;
      // In friendlyFire mode AI avoids its own bombs when possible
      const smartPool = this.friendlyFire
        ? available.filter((c) => !this.soloAiBombs.has(c))
        : available;
      const pool = smartPool.length > 0 ? smartPool : available;
      const pick = pool[Math.floor(Math.random() * pool.length)];
      const hitPlayerBomb = this.myBombs.has(pick);
      const hitAiOwnBomb = this.soloAiBombs.has(pick);
      this.resolveFlipOutcome('guest', pick, hitPlayerBomb, hitAiOwnBomb);
    }, 950);
  }

  private triggerTableShakeAndExplosion(cell: number): void {
    this.tableWrap.classList.remove('bomb-shake');
    void this.tableWrap.offsetWidth;
    this.tableWrap.classList.add('bomb-shake');
    window.setTimeout(() => this.tableWrap.classList.remove('bomb-shake'), 480);

    const slotEl = this.boardEl.querySelector<HTMLElement>(`[data-bg-cell="${cell}"]`);
    const wrapRect = this.tableWrap.getBoundingClientRect();
    let cx = wrapRect.width * 0.5;
    let cy = wrapRect.height * 0.5;
    if (slotEl) {
      const r = slotEl.getBoundingClientRect();
      cx = r.left - wrapRect.left + r.width * 0.5;
      cy = r.top - wrapRect.top + r.height * 0.5;
    }

    const colors = ['#ff5733', '#ff9f1c', '#ffe066', '#4a4a4a', '#b83227'];
    for (let i = 0; i < 20; i++) {
      const p = document.createElement('span');
      p.className = i % 3 === 0 ? 'bg-smoke-particle' : 'bg-flame-particle';
      const angle = (Math.PI * 2 * i) / 20 + Math.random() * 0.3;
      const dist = 36 + Math.random() * 68;
      p.style.left = `${cx}px`;
      p.style.top = `${cy}px`;
      p.style.setProperty('--dx', `${Math.round(Math.cos(angle) * dist)}px`);
      p.style.setProperty('--dy', `${Math.round(Math.sin(angle) * dist)}px`);
      if (i % 3 !== 0) p.style.background = colors[i % colors.length];
      this.tableWrap.appendChild(p);
      window.setTimeout(() => p.remove(), 760);
    }
  }

  public handleMessage(msg: Extract<PartyGameMsg, { game: 'bombgrid' }>): void {
    const mySlot = this.getMySlot();
    switch (msg.k) {
      case 'start': {
        this.clearTimers();
        this.gameId = msg.gameId;
        this.phase = 'planting';
        this.turn = msg.firstTurn;
        this.friendlyFire = msg.friendlyFire;
        this.hp = { host: MAX_HP, guest: MAX_HP };
        this.flipSeq = 0;
        this.pendingFlipCell = null;
        this.myBombs.clear();
        this.oppBombsRevealed.clear();
        this.readyState = { host: false, guest: false };
        this.revealedCells.clear();
        this.winner = null;

        if (!this.isOpen) {
          this.isOpen = true;
          this.overlay.classList.remove('hidden');
          this.backdrop?.start();
        }
        this.hooks.onPlayPop(660);
        this.hooks.onToast(
          tx(`💣 ${msg.starterName} 发起了「九宫格盲埋雷」，快秘密选 3 张牌埋雷！`, `💣 ${msg.starterName} memulai Tebak Bom! Tanam 3 bom rahasia!`)
        );
        this.render();
        break;
      }
      case 'mode': {
        if (msg.gameId !== this.gameId) return;
        this.friendlyFire = msg.friendlyFire;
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
          this.backdrop?.triggerReaction('happy', tx('✅ 我埋好雷啦！等你哦～', '✅ Bomku sudah siap!'), 2000);
          this.render();
        }
        break;
      }
      case 'flip_req': {
        if (msg.gameId !== this.gameId || this.phase !== 'flipping') return;
        if (msg.slot === mySlot) return;
        // Strict local evaluation: check ONLY whether the clicked cell has OUR bomb, never send our full bomb set!
        const hitMyBomb = this.myBombs.has(msg.cell);
        this.hooks.sendPacket({
          game: 'bombgrid',
          k: 'flip_res',
          gameId: this.gameId,
          seq: msg.seq,
          actorSlot: msg.slot,
          cell: msg.cell,
          hitOpponentBomb: hitMyBomb,
          hitOwnBomb: msg.actorHasBomb,
          responderSlot: mySlot,
        });
        this.resolveFlipOutcome(msg.slot, msg.cell, hitMyBomb, msg.actorHasBomb);
        break;
      }
      case 'flip_res': {
        if (msg.gameId !== this.gameId || this.phase !== 'flipping') return;
        this.resolveFlipOutcome(msg.actorSlot, msg.cell, msg.hitOpponentBomb, msg.hitOwnBomb);
        break;
      }
      case 'reveal_all': {
        if (msg.gameId !== this.gameId) return;
        if (msg.slot !== mySlot) {
          this.oppBombsRevealed = new Set(msg.bombs);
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
            bombs: Array.from(this.myBombs),
          });
        }
        break;
      }
      case 'exit': {
        if (msg.gameId && msg.gameId !== this.gameId) return;
        this.hooks.onToast(tx(`💣 ${msg.byName} 离开了盲埋雷牌桌`, `💣 ${msg.byName} keluar dari meja Tebak Bom`));
        break;
      }
    }
  }

  private formatHearts(count: number): string {
    return '❤️'.repeat(Math.max(0, count)) + '🖤'.repeat(Math.max(0, MAX_HP - count));
  }

  private render(): void {
    if (!this.isOpen) return;
    const mySlot = this.getMySlot();
    const oppSlot = this.getOppSlot();
    const myName = this.hooks.getLocalName();
    const oppName = this.isOnline() ? this.hooks.getPartnerName() : PARTY_TEXT.memPracticePartner();

    this.hpSelfEl.textContent = `${myName.slice(0, 6)} ${this.formatHearts(this.hp[mySlot])}`;
    this.hpOppEl.textContent = `${oppName.slice(0, 6)} ${this.formatHearts(this.hp[oppSlot])}`;
    this.modeBtn.textContent = this.friendlyFire ? PARTY_TEXT.bombModeAllHurt() : PARTY_TEXT.bombModeOppOnly();
    this.modeBtn.disabled = this.phase !== 'planting';

    // Update backdrop partner base mood
    if (this.phase === 'planting') {
      if (this.readyState[oppSlot]) {
        this.backdrop?.setBaseStatus('happy', tx('✅ 我布置好啦！', '✅ Aku sudah siap!'));
      } else {
        this.backdrop?.setBaseStatus('thinking', tx('🕵️ 正在偷偷埋雷…', '🕵️ Menanam bom…'));
      }
    } else if (this.phase === 'flipping') {
      if (this.turn !== mySlot) {
        this.backdrop?.setBaseStatus('thinking', PARTY_TEXT.partnerThinking());
      } else {
        this.backdrop?.setBaseStatus('idle', tx('👀 你会翻哪张呢？', '👀 Pilih yang mana?'));
      }
    }

    // Phase banner
    if (this.phase === 'planting') {
      this.phaseBannerEl.innerHTML = `<strong>${PARTY_TEXT.bombPhasePlant()}</strong> · ${PARTY_TEXT.bombPickHint(this.myBombs.size)}`;
    } else if (this.phase === 'flipping') {
      const turnText =
        this.pendingFlipCell !== null
          ? tx('⏳ 正在揭晓牌面…', '⏳ Membuka kartu…')
          : this.turn === mySlot
            ? PARTY_TEXT.yourTurn()
            : tx(`⏳ 等待 ${oppName} 翻牌…`, `⏳ Menunggu ${oppName}…`);
      this.phaseBannerEl.innerHTML = `<strong>${PARTY_TEXT.bombPhaseFlip()}</strong> · ${turnText}`;
    } else {
      this.phaseBannerEl.innerHTML = `<strong>${PARTY_TEXT.bombPhaseEnd()}</strong> · ${tx('已亮出所有剩余炸弹位置', 'Semua posisi bom telah dibuka')}`;
    }

    // Render 3x3 Board
    this.boardEl.innerHTML = '';
    const myReady = this.readyState[mySlot];
    for (let idx = 0; idx < 9; idx++) {
      const rev = this.revealedCells.get(idx);
      const isMyBomb = this.myBombs.has(idx);
      const isOppBombRevealed = this.phase === 'finished' && this.oppBombsRevealed.has(idx);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bg-card-slot';
      btn.dataset.bgCell = String(idx);

      const isFlipped = Boolean(rev) || this.phase === 'finished';
      if (isFlipped) btn.classList.add('flipped');
      if (this.phase === 'planting' && isMyBomb) btn.classList.add('planted');
      if (this.pendingFlipCell === idx) btn.classList.add('checking');
      if (rev?.outcome === 'boom') btn.classList.add('boom');
      if (rev?.outcome === 'safe') btn.classList.add('safe');
      if (rev?.outcome === 'own_safe') btn.classList.add('own-safe');

      let frontHtml = '';
      if (rev) {
        if (rev.outcome === 'boom') {
          frontHtml = `<span class="bg-card-emoji">💥</span><span class="bg-card-tag boom">BOOM -1❤️</span>`;
        } else if (rev.outcome === 'own_safe') {
          frontHtml = `<span class="bg-card-emoji">😅</span><span class="bg-card-tag own-safe">${tx('自雷安全', 'Bom Sendiri')}</span>`;
        } else {
          frontHtml = `<span class="bg-card-emoji">${rev.snackIcon}</span><span class="bg-card-tag safe">✓ ${tx('安全', 'Aman')}</span>`;
        }
      } else if (this.phase === 'finished') {
        if (isMyBomb && isOppBombRevealed) {
          frontHtml = `<span class="bg-card-emoji">💣</span><span class="bg-card-tag boom">${tx('双重雷', 'Bom Ganda')}</span>`;
        } else if (isOppBombRevealed) {
          frontHtml = `<span class="bg-card-emoji">💣</span><span class="bg-card-tag boom">${tx('对方雷', 'Bom Lawan')}</span>`;
        } else if (isMyBomb) {
          frontHtml = `<span class="bg-card-emoji">💣</span><span class="bg-card-tag own-safe">${tx('己方雷', 'Bommu')}</span>`;
        } else {
          frontHtml = `<span class="bg-card-emoji">${SAFE_SNACK_ICONS[idx]}</span><span class="bg-card-tag safe">${tx('安全牌', 'Aman')}</span>`;
        }
      }

      const backBadge =
        (this.phase === 'planting' || this.phase === 'flipping') && isMyBomb && !rev
          ? `<span class="bg-secret-mine" title="${tx('你埋下的秘密炸弹（对方不可见）', 'Bom rahasiamu (tersembunyi dari lawan)')}">💣</span>`
          : '';

      btn.innerHTML = `
        <div class="bg-card-inner">
          <div class="bg-card-face bg-card-back">
            <span class="bg-card-num">${idx + 1}</span>
            ${backBadge}
          </div>
          <div class="bg-card-face bg-card-front">
            ${frontHtml}
          </div>
        </div>
      `;

      const locked =
        (this.phase === 'planting' && myReady) ||
        (this.phase === 'flipping' && (this.turn !== mySlot || Boolean(rev) || this.pendingFlipCell !== null)) ||
        this.phase === 'finished';
      btn.classList.toggle('locked', locked);
      btn.addEventListener('click', () => this.handleCellClick(idx));
      this.boardEl.appendChild(btn);
    }

    // Bottom status & confirm button
    if (this.phase === 'planting') {
      this.confirmBtn.classList.remove('hidden');
      this.confirmBtn.disabled = myReady || this.myBombs.size !== BOMBS_PER_PLAYER;
      this.confirmBtn.textContent = myReady ? PARTY_TEXT.bombConfirmedBtn() : PARTY_TEXT.bombConfirmBtn();
      this.bottomStatusEl.innerHTML = myReady
        ? `<span>${PARTY_TEXT.waitingPartner()}</span>`
        : `<span>💣 ${this.myBombs.size}/${BOMBS_PER_PLAYER}</span>`;
    } else if (this.phase === 'flipping') {
      this.confirmBtn.classList.add('hidden');
      this.bottomStatusEl.innerHTML = `
        <span class="tt-status-turn">${this.turn === mySlot ? PARTY_TEXT.yourTurn() : PARTY_TEXT.waitingPartner()}</span>
        <span class="tt-status-score">${tx(`剩余未翻 ${9 - this.revealedCells.size} 张`, `Sisa ${9 - this.revealedCells.size} kartu`)}</span>
      `;
    } else {
      this.confirmBtn.classList.add('hidden');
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
