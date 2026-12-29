import { MEMORY_DECKS, renderMemoryCardIconHtml } from '../data/memoryDecks';
import { PARTY_TEXT, tx } from '../i18n';
import type {
  CharacterId,
  CostumeId,
  EmoteId,
  MemoryGameState,
  MemoryGridSize,
  MemoryThemeId,
  OutfitParts,
  PlayerState,
  WorldSyncState,
} from '../types';
import { TabletopLounge } from './tabletopLounge';

export interface MemoryTabletopHooks {
  getRole: () => 'solo' | 'host' | 'guest';
  getLocalPlayer: () => PlayerState;
  getRemotePlayer: () => PlayerState | null;
  getWorld: () => WorldSyncState;
  getPreviewSpriteCanvas: (character: CharacterId, costume: CostumeId, parts?: OutfitParts) => HTMLCanvasElement;
  getMemory: () => MemoryGameState;
  createFreshGame: (
    theme: MemoryThemeId,
    gridSize: MemoryGridSize,
    turnMode: 'bonus_turn' | 'alternate',
    round: number
  ) => MemoryGameState;
  onMemoryChange: (next: MemoryGameState) => void;
  onMemoryFlip?: (index: number, seq: number, round: number, role: 'host' | 'guest') => void;
  onMemoryLocalSync?: (next: MemoryGameState) => void;
  onEmote: (emote: EmoteId) => void;
  onToast: (msg: string) => void;
  onPlayPop: (pitch?: number) => void;
  onPlayComboChord?: (combo: number) => void;
  onPlayCelebration: () => void;
  onClose?: () => void;
}

/**
 * 1st-Person Face-to-Face Card Table View for Cozy 3D Memory Cards.
 * Reuses the Dining Room face-to-face window/partner scene on top,
 * with a vintage dark-emerald velvet mat + CSS 3D perspective card matrix in front.
 */
export class MemoryTabletopView {
  private static readonly REMOTE_FLIP_REVIEW_MS = 900;

  private hooks: MemoryTabletopHooks;
  private lounge: TabletopLounge;

  private themeSelect: HTMLSelectElement;
  private gridSelect: HTMLSelectElement;
  private modeSelect: HTMLSelectElement;
  private newGameBtn: HTMLButtonElement;

  private tableWrap: HTMLDivElement;
  private boardEl: HTMLDivElement;
  private winBannerEl: HTMLDivElement;
  private bottomStatusEl: HTMLDivElement;

  private isOpen = false;
  private boardSignature = '';
  private mismatchTimer: number | null = null;
  private reviewTimer: number | null = null;
  private remoteFlipPair: { round: number; indices: number[]; shownAt: number } | null = null;
  private pendingTurnChange: MemoryGameState | null = null;
  private lastRemoteFlipSeq = 0;
  private seenMatchAt = 0;
  private vanishedUids = new Set<number>();
  private vanishingUids = new Set<number>();
  private resizeObserver: ResizeObserver | null = null;
  private onWindowResize = () => this.layoutBoardGrid();

  constructor(hooks: MemoryTabletopHooks) {
    this.hooks = hooks;

    this.lounge = new TabletopLounge({
      id: 'memory-tabletop-overlay',
      title: PARTY_TEXT.memTabletopTitle(),
      perspective: 'board',
      extraClass: 'tl-memory',
      onExit: () => this.close(),
      onEmote: (em) => this.hooks.onEmote(em),
      getLocalPlayer: () => this.hooks.getLocalPlayer(),
      getRemotePlayer: () => this.hooks.getRemotePlayer(),
      getPreviewSpriteCanvas: (character, costume, parts) =>
        this.hooks.getPreviewSpriteCanvas(character, costume, parts ?? undefined),
    });

    this.lounge.topActionsEl.innerHTML = `
      <select id="mem-tt-theme" class="tl-glass-select" title="主题卡组">
        <option value="chinese_culture">🏮 中国文化</option>
        <option value="indonesian_culture">🌺 印尼文化</option>
        <option value="bakery">🍰 烘焙下午茶</option>
        <option value="pets">🐱 萌宠小动物</option>
        <option value="botanical">🌿 森系植物</option>
        <option value="villa">🛋️ 别墅日常</option>
        <option value="camping">🌌 星空露营</option>
        <option value="gym">💪 健身房</option>
      </select>
      <select id="mem-tt-grid" class="tl-glass-select" title="棋盘规格">
        <option value="4x6">4×6</option>
        <option value="5x6" selected>5×6</option>
        <option value="6x6">6×6 (36张)</option>
      </select>
      <select id="mem-tt-mode" class="tl-glass-select" title="回合规则">
        <option value="bonus_turn">✨ 连翻</option>
        <option value="alternate">🔄 轮流</option>
      </select>
      <button type="button" class="tl-glass-btn primary" id="mem-tt-new">🃏 ${PARTY_TEXT.memNewGame()}</button>
    `;

    this.boardEl = document.createElement('div');
    this.boardEl.id = 'mem-tt-board';
    this.boardEl.className = 'memory-board-grid grid-5x6 tabletop-3d-grid';
    this.lounge.boardSlotEl.appendChild(this.boardEl);

    this.themeSelect = this.lounge.topActionsEl.querySelector('#mem-tt-theme') as HTMLSelectElement;
    this.gridSelect = this.lounge.topActionsEl.querySelector('#mem-tt-grid') as HTMLSelectElement;
    this.modeSelect = this.lounge.topActionsEl.querySelector('#mem-tt-mode') as HTMLSelectElement;
    this.newGameBtn = this.lounge.topActionsEl.querySelector('#mem-tt-new') as HTMLButtonElement;
    this.tableWrap = this.lounge.tableWrapEl;
    this.winBannerEl = this.lounge.winBannerEl;
    this.bottomStatusEl = this.lounge.bottomStatusEl;

    const startNewGame = () => {
      const role = this.hooks.getRole();
      if (role === 'guest') {
        this.hooks.onToast(tx('联机模式下由房主洗牌发牌，同步保证双方牌面完全一致～', 'Host yang mengocok kartu saat mode online 1v1~'));
        this.render();
        return;
      }
      this.clearTimers();
      const prev = this.hooks.getMemory();
      const theme = this.themeSelect.value as MemoryThemeId;
      const gridSize = this.gridSelect.value as MemoryGridSize;
      const turnMode = this.modeSelect.value as 'bonus_turn' | 'alternate';
      const next = this.hooks.createFreshGame(theme, gridSize, turnMode, prev.round + 1);
      this.hooks.onPlayPop(640);
      this.hooks.onMemoryChange(next);
    };

    this.newGameBtn.addEventListener('click', startNewGame);
    this.themeSelect.addEventListener('change', startNewGame);
    this.gridSelect.addEventListener('change', startNewGame);
    this.modeSelect.addEventListener('change', () => {
      const role = this.hooks.getRole();
      if (role === 'guest') {
        this.hooks.onToast(tx('由房主切换回合模式～', 'Host yang mengubah mode giliran~'));
        this.render();
        return;
      }
      const cur = this.hooks.getMemory();
      this.hooks.onMemoryChange({
        ...cur,
        turnMode: this.modeSelect.value as 'bonus_turn' | 'alternate',
      });
    });
  }

  public get openState(): boolean {
    return this.isOpen;
  }

  public open(): void {
    if (!this.isOpen) {
      this.isOpen = true;
      this.lounge.open();
      this.attachResizeHandlers();
    }
    this.refreshLanguageLabels();
    this.render();
    requestAnimationFrame(() => this.layoutBoardGrid());
  }

  public openWithTheme(theme: MemoryThemeId): void {
    const cur = this.hooks.getMemory();
    const role = this.hooks.getRole();
    if (cur.theme !== theme || cur.phase === 'finished') {
      if (role !== 'guest') {
        this.clearTimers();
        const next = this.hooks.createFreshGame(theme, cur.gridSize, cur.turnMode, cur.round + 1);
        this.hooks.onPlayPop(680);
        this.hooks.onMemoryChange(next);
      } else {
        this.hooks.onToast('💪 已打开翻牌记忆牌桌，联机时由房主切换主题牌组～');
      }
    }
    this.open();
  }

  public close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.detachResizeHandlers();
    this.lounge.close();
    this.clearTimers();
    this.hooks.onClose?.();
  }

  private attachResizeHandlers(): void {
    window.addEventListener('resize', this.onWindowResize);
    if (typeof ResizeObserver !== 'undefined' && !this.resizeObserver) {
      this.resizeObserver = new ResizeObserver(() => this.layoutBoardGrid());
      this.resizeObserver.observe(this.lounge.feltSurfaceEl);
    }
  }

  private detachResizeHandlers(): void {
    window.removeEventListener('resize', this.onWindowResize);
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
  }

  /**
   * Computes exact grid columns, rows, gap, and square card size so ALL cards
   * (4x4, 4x5, 4x6, 5x6, 6x6) fit inside the felt surface with ZERO vertical scrolling.
   */
  private layoutBoardGrid(): void {
    if (!this.isOpen) return;
    const m = this.hooks.getMemory();
    const total = m.cards.length;
    if (total === 0) return;

    const felt = this.lounge.feltSurfaceEl;
    const style = window.getComputedStyle(felt);
    const padX = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
    const padY = (parseFloat(style.paddingTop) || 0) + (parseFloat(style.paddingBottom) || 0);
    const availW = Math.max(120, felt.clientWidth - padX);
    const availH = Math.max(120, felt.clientHeight - padY);

    let a: number;
    let b: number;
    if (total === 16) {
      a = 4;
      b = 4;
    } else if (total === 20) {
      a = 4;
      b = 5;
    } else if (total === 24) {
      a = 4;
      b = 6;
    } else if (total === 30) {
      a = 5;
      b = 6;
    } else if (total === 36) {
      a = 6;
      b = 6;
    } else {
      a = Math.floor(Math.sqrt(total));
      b = Math.ceil(total / Math.max(1, a));
    }

    const isPortrait = availH > availW * 1.04;
    const cols = isPortrait ? Math.min(a, b) : Math.max(a, b);
    const rows = isPortrait ? Math.max(a, b) : Math.min(a, b);

    const gap =
      total >= 36 && (availW < 420 || availH < 440)
        ? 3
        : availW < 340 || availH < 340
          ? 4
          : availW < 540 || availH < 440
            ? 5
            : 7;
    const maxW = (availW - gap * (cols - 1)) / cols;
    const maxH = (availH - gap * (rows - 1)) / rows;
    // Slight safety factor for subtle 3D perspective on desktop
    const tiltFactor = window.innerWidth <= 640 ? 0.99 : 0.96;
    const cardSize = Math.floor(Math.max(22, Math.min(maxW * tiltFactor, maxH * tiltFactor, 108)));

    this.boardEl.style.setProperty('--mem-cols', String(cols));
    this.boardEl.style.setProperty('--mem-rows', String(rows));
    this.boardEl.style.setProperty('--mem-gap', `${gap}px`);
    this.boardEl.style.setProperty('--mem-card-size', `${cardSize}px`);
    this.boardEl.dataset.cols = String(cols);
    this.boardEl.dataset.rows = String(rows);
  }

  public refreshLanguageLabels(): void {
    this.lounge.setTitle(PARTY_TEXT.memTabletopTitle());
    this.lounge.refreshLabels();
    this.newGameBtn.textContent = `🃏 ${PARTY_TEXT.memNewGame()}`;
  }

  private clearReviewState(): void {
    if (this.reviewTimer !== null) {
      clearTimeout(this.reviewTimer);
      this.reviewTimer = null;
    }
    this.remoteFlipPair = null;
    this.pendingTurnChange = null;
  }

  private clearTimers(): void {
    if (this.mismatchTimer !== null) {
      clearTimeout(this.mismatchTimer);
      this.mismatchTimer = null;
    }
    this.clearReviewState();
  }

  /** 对端每次翻牌事件（QoS 1）：即时在本端翻开对应卡片并记录展示时间 */
  public handleRemoteFlip(index: number, seq: number, round: number, fromRole: 'host' | 'guest'): void {
    const m = this.hooks.getMemory();
    if (m.round !== round || m.phase !== 'playing') return;
    if (fromRole === this.hooks.getRole()) return;
    if (seq <= this.lastRemoteFlipSeq) return;
    const card = m.cards[index];
    if (!card || card.matched) return;

    this.lastRemoteFlipSeq = seq;
    const nextCards = m.cards.map((c, i) => (i === index ? { ...c, flipped: true } : c));
    const nextRevealed = m.revealedIndices.includes(index) ? m.revealedIndices : [...m.revealedIndices, index].slice(-2);

    const prevPair = this.remoteFlipPair;
    if (prevPair && prevPair.round === round && prevPair.indices.length === 1 && prevPair.indices[0] !== index) {
      this.remoteFlipPair = { round, indices: [prevPair.indices[0], index], shownAt: Date.now() };
    } else {
      this.remoteFlipPair = { round, indices: [index], shownAt: Date.now() };
    }

    this.hooks.onPlayPop(540 + nextRevealed.length * 80);
    this.hooks.onMemoryLocalSync?.({
      ...m,
      cards: nextCards,
      revealedIndices: nextRevealed,
      flipSeq: Math.max(m.flipSeq ?? 0, seq),
    });
    if (this.isOpen) this.render();
  }

  /** 对端状态同步：在切换回己方回合前，强制保留对方翻开的两张牌展示至少 900ms */
  public handleRemoteUpdate(incoming: MemoryGameState): void {
    const current = this.hooks.getMemory();
    const localRole = this.hooks.getRole();

    if (incoming.round !== current.round) {
      this.clearReviewState();
      this.lastRemoteFlipSeq = incoming.flipSeq ?? 0;
      this.hooks.onMemoryLocalSync?.(incoming);
      if (this.isOpen) this.render();
      return;
    }

    if (typeof incoming.flipSeq === 'number') {
      this.lastRemoteFlipSeq = Math.max(this.lastRemoteFlipSeq, incoming.flipSeq);
    }

    if (incoming.revealedIndices.length === 2 && localRole !== 'solo' && incoming.turnRole !== localRole) {
      if (this.reviewTimer !== null) {
        clearTimeout(this.reviewTimer);
        this.reviewTimer = null;
      }
      this.pendingTurnChange = null;
      const prev = this.remoteFlipPair;
      const samePair =
        prev &&
        prev.round === incoming.round &&
        prev.indices.length === 2 &&
        prev.indices.every((idx) => incoming.revealedIndices.includes(idx));
      this.remoteFlipPair = {
        round: incoming.round,
        indices: [...incoming.revealedIndices],
        shownAt: samePair ? prev.shownAt : Date.now(),
      };
      this.hooks.onMemoryLocalSync?.(incoming);
      if (this.isOpen) this.render();
      return;
    }

    const isMismatchTurnChange =
      localRole !== 'solo' &&
      incoming.phase === 'playing' &&
      incoming.turnRole === localRole &&
      incoming.revealedIndices.length === 0 &&
      incoming.lastMatchedAt === current.lastMatchedAt &&
      (current.turnRole !== localRole || this.remoteFlipPair !== null || (incoming.lastMismatchIndices?.length ?? 0) === 2);

    if (isMismatchTurnChange) {
      const pairFromTracked =
        this.remoteFlipPair && this.remoteFlipPair.round === incoming.round && this.remoteFlipPair.indices.length === 2
          ? this.remoteFlipPair
          : null;
      const fallbackIndices =
        current.revealedIndices.length === 2
          ? current.revealedIndices
          : incoming.lastMismatchIndices && incoming.lastMismatchIndices.length === 2
            ? incoming.lastMismatchIndices
            : null;
      const reviewIndices = pairFromTracked?.indices ?? fallbackIndices;

      if (reviewIndices && reviewIndices.length === 2) {
        const shownAt = pairFromTracked ? pairFromTracked.shownAt : Date.now();
        const elapsed = Date.now() - shownAt;
        const waitMs = MemoryTabletopView.REMOTE_FLIP_REVIEW_MS - elapsed;
        if (waitMs > 40) {
          this.remoteFlipPair = { round: incoming.round, indices: [...reviewIndices], shownAt };
          this.pendingTurnChange = incoming;
          const [a, b] = reviewIndices;
          const previewCards = incoming.cards.map((c, i) =>
            i === a || i === b ? { ...c, flipped: true } : c
          );
          const opponentRole: 'host' | 'guest' = localRole === 'host' ? 'guest' : 'host';
          this.hooks.onMemoryLocalSync?.({
            ...incoming,
            cards: previewCards,
            revealedIndices: [a, b],
            turnRole: opponentRole,
            lockUntil: Date.now() + waitMs,
          });
          if (this.isOpen) this.render();
          if (this.reviewTimer !== null) clearTimeout(this.reviewTimer);
          this.reviewTimer = window.setTimeout(() => {
            this.reviewTimer = null;
            const pending = this.pendingTurnChange;
            this.pendingTurnChange = null;
            this.remoteFlipPair = null;
            if (pending && this.hooks.getMemory().round === pending.round) {
              this.hooks.onMemoryLocalSync?.(pending);
              if (this.isOpen) this.render();
            }
          }, waitMs);
          return;
        }
      }
      this.clearReviewState();
    } else if (incoming.revealedIndices.length === 1 && localRole !== 'solo' && incoming.turnRole !== localRole) {
      this.remoteFlipPair = { round: incoming.round, indices: [...incoming.revealedIndices], shownAt: Date.now() };
    } else if (incoming.lastMatchedAt > current.lastMatchedAt || incoming.phase === 'finished') {
      this.clearReviewState();
    }

    this.hooks.onMemoryLocalSync?.(incoming);
    if (this.isOpen) this.render();
  }

  private canFlipCard(): boolean {
    if (this.pendingTurnChange !== null) return false;
    const m = this.hooks.getMemory();
    if (m.phase !== 'playing') return false;
    if (Date.now() < m.lockUntil) return false;
    if (m.revealedIndices.length >= 2) return false;
    const role = this.hooks.getRole();
    if (role === 'solo') return true;
    return m.turnRole === role;
  }

  private handleCardClick(index: number): void {
    const m = this.hooks.getMemory();
    if (!this.canFlipCard()) {
      const role = this.hooks.getRole();
      if (role !== 'solo' && m.turnRole !== role && m.phase === 'playing') {
        this.hooks.onToast(tx('现在是伙伴的翻牌回合，稍等一下哦～', 'Giliran partner sekarang, tunggu sebentar ya~'));
      }
      return;
    }
    const card = m.cards[index];
    if (!card || card.flipped || card.matched) return;

    const nextSeq = (m.flipSeq ?? 0) + 1;
    const role = this.hooks.getRole();
    if (role === 'host' || role === 'guest') {
      this.hooks.onMemoryFlip?.(index, nextSeq, m.round, role);
    }

    const nextCards = m.cards.map((c, i) => (i === index ? { ...c, flipped: true } : c));
    const nextRevealed = [...m.revealedIndices, index];
    this.hooks.onPlayPop(540 + nextRevealed.length * 80);

    if (nextRevealed.length < 2) {
      this.hooks.onMemoryChange({
        ...m,
        cards: nextCards,
        revealedIndices: nextRevealed,
        flipSeq: nextSeq,
        lastMismatchIndices: undefined,
      });
      return;
    }

    const [idxA, idxB] = nextRevealed;
    const cardA = nextCards[idxA];
    const cardB = nextCards[idxB];
    const scorerRole: 'host' | 'guest' = role === 'guest' ? 'guest' : 'host';
    const nextMoves = m.moves + 1;

    if (cardA.pairKey === cardB.pairKey) {
      const nowMatched = Date.now();
      const matchedCards = nextCards.map((c, i) =>
        i === idxA || i === idxB
          ? { ...c, flipped: true, matched: true, matchedAt: nowMatched, matchedBy: role }
          : c
      );
      const nextCombo = m.combo + 1;
      const nextMaxCombo = Math.max(m.maxCombo, nextCombo);
      const nextScores = {
        host: m.scores.host + (scorerRole === 'host' ? 1 : 0),
        guest: m.scores.guest + (scorerRole === 'guest' ? 1 : 0),
      };
      const allMatched = matchedCards.every((c) => c.matched);
      const nextTurn: 'host' | 'guest' =
        m.turnMode === 'bonus_turn'
          ? m.turnRole
          : m.turnRole === 'host'
            ? 'guest'
            : 'host';

      if (this.hooks.onPlayComboChord) {
        this.hooks.onPlayComboChord(nextCombo);
      } else {
        this.hooks.onPlayPop(680 + Math.min(4, nextCombo) * 70);
      }
      if (allMatched) {
        this.hooks.onPlayCelebration();
      }

      this.hooks.onMemoryChange({
        ...m,
        cards: matchedCards,
        revealedIndices: [],
        turnRole: nextTurn,
        scores: nextScores,
        combo: nextCombo,
        maxCombo: nextMaxCombo,
        moves: nextMoves,
        lastMatchedName: '',
        lastMatchedIcon: cardA.icon,
        lastMatchedAt: nowMatched,
        phase: allMatched ? 'finished' : 'playing',
        flipSeq: nextSeq,
        lastMismatchIndices: undefined,
      });
    } else {
      const lockUntil = Date.now() + 950;
      this.hooks.onMemoryChange({
        ...m,
        cards: nextCards,
        revealedIndices: nextRevealed,
        moves: nextMoves,
        combo: 0,
        lockUntil,
        flipSeq: nextSeq,
        lastMismatchIndices: undefined,
      });

      if (this.mismatchTimer !== null) clearTimeout(this.mismatchTimer);
      this.mismatchTimer = window.setTimeout(() => {
        this.mismatchTimer = null;
        const latest = this.hooks.getMemory();
        if (latest.revealedIndices.length !== 2) return;
        const [a, b] = latest.revealedIndices;
        const resetCards = latest.cards.map((c, i) =>
          i === a || i === b ? { ...c, flipped: false } : c
        );
        const nextTurn: 'host' | 'guest' = latest.turnRole === 'host' ? 'guest' : 'host';
        this.hooks.onMemoryChange({
          ...latest,
          cards: resetCards,
          revealedIndices: [],
          turnRole: nextTurn,
          lockUntil: 0,
          flipSeq: (latest.flipSeq ?? nextSeq) + 1,
          lastMismatchIndices: [a, b],
        });
      }, 950);
    }
  }

  private spawnGoldDust(cardIcon: string, combo: number): void {
    const toast = document.createElement('div');
    toast.className = `mem-gold-toast${combo >= 3 ? ' combo-high' : combo >= 2 ? ' combo-mid' : ''}`;
    if (combo >= 4) {
      toast.textContent = `🔥 ${cardIcon} Combo x${combo} MAX! ✨`;
    } else if (combo === 3) {
      toast.textContent = `🔥 ${cardIcon} Combo x3!!`;
    } else if (combo === 2) {
      toast.textContent = `✨ ${cardIcon} Combo x2!`;
    } else {
      toast.textContent = `✨ ${cardIcon} ${tx('配对成功!', 'Cocok!')}`;
    }
    this.tableWrap.appendChild(toast);
    window.setTimeout(() => toast.remove(), 1150);

    if (combo >= 3) {
      this.tableWrap.classList.remove('combo-glow');
      void this.tableWrap.offsetWidth;
      this.tableWrap.classList.add('combo-glow');
      window.setTimeout(() => this.tableWrap.classList.remove('combo-glow'), 920);
    }

    const rect = this.tableWrap.getBoundingClientRect();
    const cx = rect.width * 0.5;
    const cy = rect.height * 0.5;
    const sparkCount = Math.min(28, 12 + combo * 4);
    const palette = ['#ffd86b', '#ff9e64', '#f76b8a', '#7bd389', '#70c1ff', '#ffeaa7'];
    for (let i = 0; i < sparkCount; i++) {
      const spark = document.createElement('span');
      spark.className = `mem-gold-spark${combo >= 2 ? ' confetti' : ''}`;
      const angle = (Math.PI * 2 * i) / sparkCount + Math.random() * 0.35;
      const dist = 46 + Math.random() * (68 + combo * 14);
      spark.style.left = `${cx}px`;
      spark.style.top = `${cy}px`;
      spark.style.setProperty('--dx', `${Math.round(Math.cos(angle) * dist)}px`);
      spark.style.setProperty('--dy', `${Math.round(Math.sin(angle) * dist)}px`);
      if (combo >= 2) {
        spark.style.background = palette[i % palette.length];
      }
      this.tableWrap.appendChild(spark);
      window.setTimeout(() => spark.remove(), 920);
    }
  }

  public render(): void {
    if (!this.isOpen) return;
    const m = this.hooks.getMemory();
    const role = this.hooks.getRole();
    const deck = MEMORY_DECKS[m.theme] ?? MEMORY_DECKS.villa;

    if (this.themeSelect.value !== m.theme) this.themeSelect.value = m.theme;
    if (this.gridSelect.value !== m.gridSize) this.gridSelect.value = m.gridSize;
    if (this.modeSelect.value !== m.turnMode) this.modeSelect.value = m.turnMode;

    // Update opposite partner presence capsule
    const remoteP = this.hooks.getRemotePlayer();
    const oppName = remoteP?.name || PARTY_TEXT.memPracticePartner();
    const isPartnerTurn = role !== 'solo' && m.phase === 'playing' && m.turnRole !== role;
    if (m.phase === 'finished') {
      this.lounge.setOpponent(oppName, 'happy', tx('🎉 玩得真开心！', '🎉 Seru banget!'));
    } else if (isPartnerTurn) {
      this.lounge.setOpponent(oppName, 'thinking', PARTY_TEXT.partnerThinking());
    } else if (role === 'solo') {
      this.lounge.setOpponent(oppName, 'idle', tx('✨ 加油翻牌哦～', '✨ Semangat ya~'));
    } else {
      this.lounge.setOpponent(oppName, 'idle', PARTY_TEXT.loungeReady());
    }

    const sig = `${m.round}:${m.theme}:${m.gridSize}:${m.cards.map((c) => c.uid).join(',')}`;
    if (sig !== this.boardSignature) {
      this.boardSignature = sig;
      this.vanishedUids.clear();
      this.vanishingUids.clear();
      const gridCls = m.cards.length === 20 ? 'grid-4x5' : `grid-${m.gridSize}`;
      this.boardEl.className = `memory-board-grid ${gridCls} tabletop-3d-grid`;
      this.boardEl.innerHTML = '';

      m.cards.forEach((card, idx) => {
        const slot = document.createElement('button');
        slot.type = 'button';
        slot.className = 'mem-card-slot';
        slot.dataset.idx = String(idx);
        const visualHtml = renderMemoryCardIconHtml(card.pairKey, card.icon);
        const backEmblem =
          deck.id === 'chinese_culture'
            ? '🏮'
            : deck.id === 'indonesian_culture'
              ? '🌺'
              : deck.id === 'gym'
                ? '💪'
                : '✦';
        slot.innerHTML = `
          <div class="mem-card-inner">
            <div class="mem-card-face mem-card-back" style="background:${deck.backBg};">
              <span class="mem-back-emblem">${backEmblem}</span>
            </div>
            <div class="mem-card-face mem-card-front pure-icon" style="border-color:${card.accent};">
              <span class="mem-card-icon">${visualHtml}</span>
            </div>
          </div>
        `;
        slot.addEventListener('click', () => this.handleCardClick(idx));
        this.boardEl.appendChild(slot);

        if (card.matched) {
          this.vanishedUids.add(card.uid);
        }
      });
    }

    this.layoutBoardGrid();

    const canAct = this.canFlipCard();
    const slots = this.boardEl.querySelectorAll<HTMLButtonElement>('.mem-card-slot');
    m.cards.forEach((card, idx) => {
      const slot = slots[idx];
      if (!slot) return;
      slot.classList.toggle('flipped', card.flipped);
      slot.classList.toggle('matched', card.matched);
      slot.classList.toggle('locked', !canAct && !card.flipped && !card.matched);

      if (card.matched) {
        if (!this.vanishedUids.has(card.uid) && !this.vanishingUids.has(card.uid)) {
          this.vanishingUids.add(card.uid);
          slot.classList.add('combo-pop', 'vanishing');
          slot.disabled = true;
          const capturedSig = this.boardSignature;
          const uid = card.uid;
          window.setTimeout(() => {
            if (this.boardSignature !== capturedSig) return;
            this.vanishingUids.delete(uid);
            this.vanishedUids.add(uid);
            slot.classList.remove('combo-pop', 'vanishing');
            slot.classList.add('vanished');
            slot.setAttribute('aria-hidden', 'true');
          }, 520);
        } else if (this.vanishedUids.has(card.uid)) {
          slot.classList.remove('combo-pop', 'vanishing');
          slot.classList.add('vanished');
          slot.disabled = true;
          slot.setAttribute('aria-hidden', 'true');
        }
      } else {
        slot.classList.remove('combo-pop', 'vanishing', 'vanished');
        slot.disabled = false;
        slot.removeAttribute('aria-hidden');
      }
    });

    // Trigger gold-dust + partner reaction once per new matched pair
    if (m.lastMatchedAt > this.seenMatchAt && (m.lastMatchedIcon || m.lastMatchedName)) {
      this.seenMatchAt = m.lastMatchedAt;
      this.spawnGoldDust(m.lastMatchedIcon || '✨', m.combo);
      this.lounge.spawnBurst('gold', m.combo >= 2 ? 22 : 14);
      if (m.combo >= 2) this.lounge.flashSpotlight('gold', 720);

      const latestMatchedCard = m.cards.find((c) => c.matchedAt === m.lastMatchedAt);
      const matchedByPartner =
        role !== 'solo' && latestMatchedCard?.matchedBy && latestMatchedCard.matchedBy !== role;
      if (matchedByPartner) {
        const msg =
          m.combo >= 2
            ? tx(`🔥 连击 x${m.combo}！太顺手啦！`, `🔥 Combo x${m.combo}! Keren!`)
            : tx(`😊 翻中一对啦！`, `😊 Cocok satu pasang!`);
        this.lounge.triggerReaction('happy', msg, 2400);
      } else if (m.combo >= 2) {
        this.lounge.triggerReaction('happy', tx(`👏 厉害！Combo x${m.combo}！`, `👏 Hebat! Combo x${m.combo}!`), 2000);
      } else if (role === 'solo') {
        this.lounge.triggerReaction('happy', tx('😊 翻得真准！', '😊 Tepat sekali!'), 1600);
      }
    }

    // Minimalist bottom status bar
    const matchedPairs = m.cards.filter((c) => c.matched).length / 2;
    const totalPairs = m.cards.length / 2;
    const turnLabel =
      this.pendingTurnChange !== null
        ? tx('👀 回看对方翻牌…', '👀 Melihat kartu lawan…')
        : role === 'solo'
          ? tx(`已配对 ${matchedPairs}/${totalPairs} · ${m.moves} 步`, `Cocok ${matchedPairs}/${totalPairs} · ${m.moves} langkah`)
          : m.turnRole === role
            ? PARTY_TEXT.yourTurn()
            : tx(`⏳ ${m.turnRole === 'host' ? '房主' : '访客'}回合`, `⏳ Giliran ${m.turnRole === 'host' ? 'Host' : 'Tamu'}`);
    const scoreHtml =
      role === 'solo'
        ? tx(`最高连击 ${m.maxCombo}`, `Max Combo ${m.maxCombo}`)
        : `${tx('房主', 'Host')} <strong>${m.scores.host}</strong> : <strong>${m.scores.guest}</strong> ${tx('访客', 'Tamu')}`;
    const comboHtml =
      m.combo >= 2 ? `<span class="memory-combo-pill">🔥 x${m.combo}</span>` : '';

    this.bottomStatusEl.innerHTML = `
      <span class="tt-status-turn">${turnLabel}</span>
      ${comboHtml}
      <span class="tt-status-score">${scoreHtml}</span>
    `;

    // Completion banner
    if (m.phase === 'finished') {
      this.winBannerEl.classList.remove('hidden');
      const summary =
        role === 'solo'
          ? tx(
              `🎉 全部 ${totalPairs} 对配对完成！共 ${m.moves} 步，最高连击 ${m.maxCombo} ✨`,
              `🎉 Semua ${totalPairs} pasang selesai! ${m.moves} langkah, Max Combo ${m.maxCombo} ✨`
            )
          : `${
              m.scores.host > m.scores.guest
                ? tx('🏆 房主获胜！', '🏆 Host Menang!')
                : m.scores.guest > m.scores.host
                  ? tx('🏆 访客获胜！', '🏆 Tamu Menang!')
                  : tx('🤝 平分秋色！', '🤝 Seri!')
            } ${m.scores.host} : ${m.scores.guest}`;
      this.winBannerEl.innerHTML = `
        <div class="tt-win-text">${summary}</div>
        <div class="tt-win-actions">
          <button type="button" class="btn-primary tabletop-btn" data-mem-rematch>${PARTY_TEXT.playAgain()}</button>
          <button type="button" class="btn-secondary tabletop-btn" data-mem-leave>${PARTY_TEXT.exitTabletop()}</button>
        </div>
      `;
      this.winBannerEl.querySelector('[data-mem-rematch]')?.addEventListener('click', () => {
        this.newGameBtn.click();
      });
      this.winBannerEl.querySelector('[data-mem-leave]')?.addEventListener('click', () => {
        this.close();
      });
    } else {
      this.winBannerEl.classList.add('hidden');
    }
  }
}
