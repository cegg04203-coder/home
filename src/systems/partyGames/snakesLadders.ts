import { PARTY_TEXT, tx } from '../../i18n';
import { TabletopLounge } from '../../ui/tabletopLounge';
import type { PartyGameHooks, PartyGameMsg, PartySlot, SnakesBoardSize } from './types';

interface JumpEdge {
  from: number;
  to: number;
  kind: 'ladder' | 'snake';
}

const JUMPS_6X6: JumpEdge[] = [
  // Ladders (up)
  { from: 3, to: 16, kind: 'ladder' },
  { from: 8, to: 21, kind: 'ladder' },
  { from: 15, to: 26, kind: 'ladder' },
  { from: 22, to: 33, kind: 'ladder' },
  // Snakes (down)
  { from: 17, to: 6, kind: 'snake' },
  { from: 24, to: 11, kind: 'snake' },
  { from: 31, to: 19, kind: 'snake' },
  { from: 35, to: 23, kind: 'snake' },
];

const JUMPS_8X8: JumpEdge[] = [
  // Ladders (up)
  { from: 4, to: 22, kind: 'ladder' },
  { from: 11, to: 29, kind: 'ladder' },
  { from: 19, to: 38, kind: 'ladder' },
  { from: 27, to: 46, kind: 'ladder' },
  { from: 35, to: 54, kind: 'ladder' },
  { from: 43, to: 60, kind: 'ladder' },
  // Snakes (down)
  { from: 21, to: 7, kind: 'snake' },
  { from: 33, to: 15, kind: 'snake' },
  { from: 44, to: 25, kind: 'snake' },
  { from: 52, to: 31, kind: 'snake' },
  { from: 58, to: 39, kind: 'snake' },
  { from: 63, to: 47, kind: 'snake' },
];

const DICE_FACES = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];

function getJumps(size: SnakesBoardSize): JumpEdge[] {
  return size === 8 ? JUMPS_8X8 : JUMPS_6X6;
}

/** Convert 1-based tile number (1..N*N) to center (x, y) in 0..100 SVG coordinates */
function tileToSvgCenter(tile: number, size: SnakesBoardSize): { x: number; y: number } {
  const zero = Math.max(0, Math.min(size * size - 1, tile - 1));
  const rowFromBottom = Math.floor(zero / size);
  const colInRow = zero % size;
  const col = rowFromBottom % 2 === 0 ? colInRow : size - 1 - colInRow;
  const rowFromTop = size - 1 - rowFromBottom;
  const step = 100 / size;
  return {
    x: (col + 0.5) * step,
    y: (rowFromTop + 0.5) * step,
  };
}

function buildBoardCells(size: SnakesBoardSize): number[] {
  const cells: number[] = [];
  for (let rowFromTop = 0; rowFromTop < size; rowFromTop++) {
    const rowFromBottom = size - 1 - rowFromTop;
    for (let col = 0; col < size; col++) {
      const idxInRow = rowFromBottom % 2 === 0 ? col : size - 1 - col;
      cells.push(rowFromBottom * size + idxInRow + 1);
    }
  }
  return cells;
}

function renderJumpsSvg(size: SnakesBoardSize): string {
  const jumps = getJumps(size);
  const lines: string[] = [];
  for (const j of jumps) {
    const a = tileToSvgCenter(j.from, size);
    const b = tileToSvgCenter(j.to, size);
    if (j.kind === 'ladder') {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = (-dy / len) * 1.45;
      const ny = (dx / len) * 1.45;
      const rungs = Math.max(4, Math.round(len / 5.2));
      let rungSvg = '';
      for (let i = 1; i < rungs; i++) {
        const t = i / rungs;
        const rx = a.x + dx * t;
        const ry = a.y + dy * t;
        rungSvg += `<line x1="${(rx - nx).toFixed(2)}" y1="${(ry - ny).toFixed(2)}" x2="${(rx + nx).toFixed(2)}" y2="${(ry + ny).toFixed(2)}" stroke="#d99b4e" stroke-width="1.15" stroke-linecap="round"/>`;
      }
      lines.push(`
        <g opacity="0.88">
          <line x1="${(a.x - nx).toFixed(2)}" y1="${(a.y - ny).toFixed(2)}" x2="${(b.x - nx).toFixed(2)}" y2="${(b.y - ny).toFixed(2)}" stroke="#7a481f" stroke-width="1.45" stroke-linecap="round"/>
          <line x1="${(a.x + nx).toFixed(2)}" y1="${(a.y + ny).toFixed(2)}" x2="${(b.x + nx).toFixed(2)}" y2="${(b.y + ny).toFixed(2)}" stroke="#7a481f" stroke-width="1.45" stroke-linecap="round"/>
          ${rungSvg}
          <circle cx="${a.x.toFixed(2)}" cy="${a.y.toFixed(2)}" r="1.5" fill="#5aa864" stroke="#fff" stroke-width="0.5"/>
        </g>
      `);
    } else {
      const mx = (a.x + b.x) * 0.5;
      const my = (a.y + b.y) * 0.5;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = (-dy / len) * 6.5;
      const ny = (dx / len) * 6.5;
      const c1x = a.x + dx * 0.3 + nx;
      const c1y = a.y + dy * 0.3 + ny;
      const c2x = a.x + dx * 0.7 - nx;
      const c2y = a.y + dy * 0.7 - ny;
      lines.push(`
        <g opacity="0.86">
          <path d="M ${a.x.toFixed(2)} ${a.y.toFixed(2)} C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${b.x.toFixed(2)} ${b.y.toFixed(2)}" fill="none" stroke="#c95248" stroke-width="2.4" stroke-linecap="round"/>
          <path d="M ${a.x.toFixed(2)} ${a.y.toFixed(2)} C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${b.x.toFixed(2)} ${b.y.toFixed(2)}" fill="none" stroke="#f7c873" stroke-width="1.0" stroke-dasharray="2.2 2.4" stroke-linecap="round"/>
          <circle cx="${a.x.toFixed(2)}" cy="${a.y.toFixed(2)}" r="2.2" fill="#b83b32" stroke="#fff4e6" stroke-width="0.55"/>
          <circle cx="${(a.x - 0.6).toFixed(2)}" cy="${(a.y - 0.5).toFixed(2)}" r="0.45" fill="#fff"/>
          <circle cx="${(a.x + 0.6).toFixed(2)}" cy="${(a.y - 0.5).toFixed(2)}" r="0.45" fill="#fff"/>
          <circle cx="${b.x.toFixed(2)}" cy="${b.y.toFixed(2)}" r="1.1" fill="#d96b5c"/>
        </g>
      `);
    }
  }
  return `<svg class="sl-overlay-svg" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${lines.join('')}</svg>`;
}

export class SnakesLaddersGame {
  private hooks: PartyGameHooks;
  private lounge: TabletopLounge;
  private cardEl: HTMLDivElement;
  private isOpen = false;

  private gameId = '';
  private startedOnline = false;
  private phase: 'lobby' | 'playing' | 'finished' = 'lobby';
  private boardSize: SnakesBoardSize = 6;
  private turnSeq = 0;
  private positions: { host: number; guest: number } = { host: 1, guest: 1 };
  private turn: PartySlot = 'host';
  private winner: PartySlot | null = null;
  private lastDice: number | null = null;
  private rollingDiceDisplay: number | null = null;
  private lastNote = '';
  private animating = false;
  private timers: number[] = [];

  constructor(hooks: PartyGameHooks) {
    this.hooks = hooks;
    this.lounge = new TabletopLounge({
      id: 'party-snakes-modal',
      title: PARTY_TEXT.snakesTitle(),
      perspective: 'board',
      extraClass: 'tl-snakes',
      onExit: () => this.close(this.phase === 'playing'),
      onEmote: (em) => this.hooks.onEmote?.(em),
    });
    this.cardEl = document.createElement('div');
    this.cardEl.className = 'tl-lounge-panel';
    this.lounge.boardSlotEl.appendChild(this.cardEl);
  }

  public get openState(): boolean {
    return this.isOpen;
  }

  public isActiveMatch(): boolean {
    return this.phase === 'playing';
  }

  private clearTimers(): void {
    for (const id of this.timers) window.clearTimeout(id);
    this.timers = [];
  }

  private schedule(fn: () => void, ms: number): void {
    const id = window.setTimeout(() => {
      this.timers = this.timers.filter((t) => t !== id);
      fn();
    }, ms);
    this.timers.push(id);
  }

  private getMySlot(): PartySlot {
    return this.hooks.getRole() === 'guest' ? 'guest' : 'host';
  }

  private isOnline(): boolean {
    return this.hooks.isConnected() && this.hooks.getRole() !== 'solo';
  }

  private getSlotName(slot: PartySlot): string {
    const mine = this.getMySlot();
    if (slot === mine) return this.hooks.getLocalName();
    if (this.startedOnline || this.isOnline()) return this.hooks.getPartnerName();
    return tx('暖木小助手', 'Bot Vila');
  }

  public open(): void {
    this.isOpen = true;
    this.lounge.open();
    this.render();
  }

  public close(notify = false): void {
    if (notify && this.startedOnline && this.phase === 'playing') {
      this.hooks.sendPacket({
        game: 'snakes',
        k: 'exit',
        gameId: this.gameId,
        byName: this.hooks.getLocalName(),
      });
    }
    this.clearTimers();
    this.animating = false;
    this.isOpen = false;
    this.lounge.close();
  }

  public refreshConnectionState(): void {
    if (this.isOpen) this.render();
  }

  public refreshLanguage(): void {
    this.lounge.setTitle(PARTY_TEXT.snakesTitle());
    this.lounge.refreshLabels();
    if (this.isOpen) this.render();
  }

  public resyncOnReconnect(): void {
    if (!this.startedOnline || !this.gameId || this.phase === 'lobby') {
      this.refreshConnectionState();
      return;
    }
    if (this.hooks.getRole() === 'host') {
      this.hooks.sendPacket({
        game: 'snakes',
        k: 'sync',
        gameId: this.gameId,
        boardSize: this.boardSize,
        turnSeq: this.turnSeq,
        positions: { ...this.positions },
        turn: this.turn,
        winner: this.winner,
        lastDice: this.lastDice,
        lastNote: this.lastNote,
      });
    } else {
      this.hooks.sendPacket({ game: 'snakes', k: 'sync_req', gameId: this.gameId });
    }
  }

  private startNewGame(size: SnakesBoardSize): void {
    this.clearTimers();
    this.animating = false;
    const online = this.isOnline();
    this.startedOnline = online;
    this.gameId = `sl_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    this.boardSize = size;
    this.phase = 'playing';
    this.turnSeq = 0;
    this.positions = { host: 1, guest: 1 };
    this.turn = this.getMySlot();
    this.winner = null;
    this.lastDice = null;
    this.rollingDiceDisplay = null;
    this.lastNote = tx('🎲 棋局开始，点击「掷骰子」出发吧！', '🎲 Permainan dimulai! Lempar dadumu!');

    this.hooks.onPlayPop(640);
    if (online) {
      this.hooks.sendPacket({
        game: 'snakes',
        k: 'start',
        gameId: this.gameId,
        boardSize: this.boardSize,
        firstTurn: this.turn,
        starterName: this.hooks.getLocalName(),
      });
      this.hooks.onSystemChat(`🎲 ${this.hooks.getLocalName()} 发起了「经典蛇梯棋（${size}×${size}）」！`);
    }
    this.render();
  }

  private performRoll(slot: PartySlot): void {
    if (this.phase !== 'playing' || this.animating || this.turn !== slot) return;
    const goal = this.boardSize * this.boardSize;
    const dice = Math.floor(Math.random() * 6) + 1;
    const fromPos = this.positions[slot];
    let rawPos = fromPos + dice;
    if (rawPos > goal) {
      // Bounce back gently from finish tile
      rawPos = goal - (rawPos - goal);
    }
    const jump = getJumps(this.boardSize).find((j) => j.from === rawPos);
    const finalPos = jump ? jump.to : rawPos;
    const jumpKind: 'none' | 'ladder' | 'snake' = jump ? jump.kind : 'none';
    const winner: PartySlot | null = finalPos >= goal ? slot : null;
    const nextTurn: PartySlot = winner ? slot : slot === 'host' ? 'guest' : 'host';
    const nextSeq = this.turnSeq + 1;

    if (this.startedOnline) {
      this.hooks.sendPacket({
        game: 'snakes',
        k: 'roll',
        gameId: this.gameId,
        turnSeq: nextSeq,
        slot,
        dice,
        fromPos,
        rawPos,
        finalPos,
        jumpKind,
        nextTurn,
        winner,
        rollerName: this.getSlotName(slot),
      });
    }

    this.animateRollMove({
      turnSeq: nextSeq,
      slot,
      dice,
      fromPos,
      rawPos,
      finalPos,
      jumpKind,
      nextTurn,
      winner,
      rollerName: this.getSlotName(slot),
    });
  }

  private animateRollMove(data: {
    turnSeq: number;
    slot: PartySlot;
    dice: number;
    fromPos: number;
    rawPos: number;
    finalPos: number;
    jumpKind: 'none' | 'ladder' | 'snake';
    nextTurn: PartySlot;
    winner: PartySlot | null;
    rollerName: string;
  }): void {
    if (data.turnSeq <= this.turnSeq) return;
    this.turnSeq = data.turnSeq;
    this.animating = true;
    const goal = this.boardSize * this.boardSize;

    // 1. Tumbling dice animation (4 ticks)
    let ticks = 0;
    const tumble = () => {
      ticks++;
      this.rollingDiceDisplay = ((ticks * 2 + Math.floor(Math.random() * 6)) % 6) + 1;
      this.hooks.onPlayPop(440 + ticks * 55);
      this.render();
      if (ticks < 5) {
        this.schedule(tumble, 75);
      } else {
        this.rollingDiceDisplay = null;
        this.lastDice = data.dice;
        this.lastNote = tx(
          `🎲 ${data.rollerName} 掷出了 ${data.dice} 点！`,
          `🎲 ${data.rollerName} melempar angka ${data.dice}!`
        );
        this.render();
        this.animateSteps(data, goal);
      }
    };
    tumble();
  }

  private animateSteps(
    data: {
      slot: PartySlot;
      dice: number;
      fromPos: number;
      rawPos: number;
      finalPos: number;
      jumpKind: 'none' | 'ladder' | 'snake';
      nextTurn: PartySlot;
      winner: PartySlot | null;
      rollerName: string;
    },
    goal: number
  ): void {
    const path: number[] = [];
    let cur = data.fromPos;
    let dir = 1;
    for (let s = 0; s < data.dice; s++) {
      if (cur === goal) dir = -1;
      cur += dir;
      path.push(cur);
    }

    let idx = 0;
    const hop = () => {
      if (idx < path.length) {
        this.positions[data.slot] = path[idx];
        idx++;
        this.hooks.onPlayPop(540 + idx * 35);
        this.render();
        this.schedule(hop, 145);
        return;
      }

      // Check ladder / snake jump
      if (data.jumpKind !== 'none' && data.finalPos !== data.rawPos) {
        this.schedule(() => {
          this.positions[data.slot] = data.finalPos;
          if (data.jumpKind === 'ladder') {
            this.hooks.onPlayComboChord(3);
            this.lastNote = PARTY_TEXT.snakesLadderHit(data.rawPos, data.finalPos);
          } else {
            this.hooks.onPlayLowThud();
            this.lastNote = PARTY_TEXT.snakesSnakeHit(data.rawPos, data.finalPos);
          }
          this.finalizeTurn(data);
        }, 240);
      } else {
        this.finalizeTurn(data);
      }
    };
    hop();
  }

  private finalizeTurn(data: {
    slot: PartySlot;
    nextTurn: PartySlot;
    winner: PartySlot | null;
    rollerName: string;
  }): void {
    this.animating = false;
    this.turn = data.nextTurn;
    if (data.winner) {
      this.winner = data.winner;
      this.phase = 'finished';
      this.hooks.onPlayCelebration();
      this.hooks.onCelebrationBurst();
      this.hooks.onSystemChat(`🏆 ${data.rollerName} 率先登顶，赢得「经典蛇梯棋」胜利！`, true);
    }
    this.render();

    // Solo AI opponent turn (ONLY if started offline — strictly forbidden when startedOnline!)
    if (!this.startedOnline && this.phase === 'playing' && this.turn !== this.getMySlot()) {
      this.schedule(() => {
        if (!this.startedOnline && this.phase === 'playing' && this.turn !== this.getMySlot()) {
          this.performRoll(this.turn);
        }
      }, 650);
    }
  }

  public handleMessage(msg: Extract<PartyGameMsg, { game: 'snakes' }>): void {
    switch (msg.k) {
      case 'start': {
        this.clearTimers();
        this.animating = false;
        this.startedOnline = true;
        this.gameId = msg.gameId;
        this.boardSize = msg.boardSize;
        this.phase = 'playing';
        this.turnSeq = 0;
        this.positions = { host: 1, guest: 1 };
        this.turn = msg.firstTurn;
        this.winner = null;
        this.lastDice = null;
        this.rollingDiceDisplay = null;
        this.lastNote = tx(
          `🎲 ${msg.starterName} 发起了蛇梯棋，开局啦！`,
          `🎲 ${msg.starterName} memulai Ular Tangga!`
        );
        this.open();
        this.hooks.onPlayPop(680);
        this.hooks.onToast(`🎲 ${msg.starterName} 邀请你一起玩「经典蛇梯棋」！`);
        break;
      }
      case 'roll': {
        if (msg.gameId !== this.gameId) return;
        this.animateRollMove(msg);
        break;
      }
      case 'sync': {
        if (msg.gameId !== this.gameId) return;
        if (msg.turnSeq < this.turnSeq) return;
        this.clearTimers();
        this.animating = false;
        this.boardSize = msg.boardSize;
        this.turnSeq = msg.turnSeq;
        this.positions = { ...msg.positions };
        this.turn = msg.turn;
        this.winner = msg.winner;
        this.phase = msg.winner ? 'finished' : 'playing';
        this.lastDice = msg.lastDice;
        this.lastNote = msg.lastNote;
        this.render();
        break;
      }
      case 'sync_req': {
        if (msg.gameId !== this.gameId) return;
        this.hooks.sendPacket({
          game: 'snakes',
          k: 'sync',
          gameId: this.gameId,
          boardSize: this.boardSize,
          turnSeq: this.turnSeq,
          positions: { ...this.positions },
          turn: this.turn,
          winner: this.winner,
          lastDice: this.lastDice,
          lastNote: this.lastNote,
        });
        break;
      }
      case 'exit': {
        if (msg.gameId && msg.gameId !== this.gameId) return;
        this.hooks.onToast(`🎲 ${msg.byName} 退出了蛇梯棋`);
        if (this.phase === 'playing') {
          this.phase = 'lobby';
          this.render();
        }
        break;
      }
    }
  }

  private renderStatusTag(): string {
    if (this.hooks.isReconnecting()) return `<span class="pg-status-pill warn">${PARTY_TEXT.reconnectingTag()}</span>`;
    if (this.startedOnline || this.isOnline()) {
      return `<span class="pg-status-pill online">${PARTY_TEXT.onlineTag(this.hooks.getPartnerName())}</span>`;
    }
    return `<span class="pg-status-pill solo">${PARTY_TEXT.soloTag()}</span>`;
  }

  private render(): void {
    const mySlot = this.getMySlot();
    const oppSlot: PartySlot = mySlot === 'host' ? 'guest' : 'host';
    const oppName = this.getSlotName(oppSlot);
    const goal = this.boardSize * this.boardSize;
    const isMyTurn = this.phase === 'playing' && this.turn === mySlot && !this.animating;
    const diceNum = this.rollingDiceDisplay ?? this.lastDice;
    const diceFace = diceNum ? DICE_FACES[diceNum - 1] : '🎲';

    this.lounge.setTitle(
      this.phase === 'lobby'
        ? PARTY_TEXT.snakesTitle()
        : `${PARTY_TEXT.snakesTitle()} (${this.boardSize}×${this.boardSize})`
    );
    this.lounge.topCenterEl.innerHTML = this.renderStatusTag();

    if (this.phase === 'finished' && this.winner) {
      this.lounge.setOpponent(
        oppName,
        this.winner === mySlot ? 'shock' : 'happy',
        this.winner === mySlot ? tx('👏 你赢啦！', '👏 Kamu menang!') : tx('🏆 我先登顶啦！', '🏆 Aku menang!')
      );
    } else if (this.phase === 'playing') {
      this.lounge.setOpponent(
        oppName,
        this.turn === oppSlot ? 'thinking' : 'idle',
        this.turn === oppSlot ? PARTY_TEXT.partnerThinking() : tx(`第 #${this.positions[oppSlot]} 格`, `Kotak #${this.positions[oppSlot]}`)
      );
    } else {
      this.lounge.setOpponent(oppName, 'idle', PARTY_TEXT.loungeReady());
    }

    if (this.phase === 'lobby') {
      this.lounge.bottomStatusEl.innerHTML = '';
      this.cardEl.innerHTML = `
        <p class="modal-desc">${PARTY_TEXT.snakesSub()}</p>
        <div class="pg-lobby-box">
          <div class="pg-option-row">
            <button type="button" class="pg-choice-pill ${this.boardSize === 6 ? 'active' : ''}" data-sl-size="6">${PARTY_TEXT.snakesBoard6()}</button>
            <button type="button" class="pg-choice-pill ${this.boardSize === 8 ? 'active' : ''}" data-sl-size="8">${PARTY_TEXT.snakesBoard8()}</button>
          </div>
          <div class="pg-legend-row">
            <span>🪜 ${tx('木梯上升', 'Tangga Naik')}</span>
            <span>🐍 ${tx('小蛇滑落', 'Ular Turun')}</span>
            <span>🏁 ${tx(`终点 ${goal}`, `Finis ${goal}`)}</span>
          </div>
          <button type="button" class="tl-glass-btn primary full-w" id="sl-start-btn">${PARTY_TEXT.startMatch()}</button>
        </div>
      `;
    } else {
      const cells = buildBoardCells(this.boardSize);
      const jumps = getJumps(this.boardSize);
      const jumpMap = new Map<number, JumpEdge>();
      jumps.forEach((j) => jumpMap.set(j.from, j));

      const cellsHtml = cells
        .map((num) => {
          const isHostHere = this.positions.host === num;
          const isGuestHere = this.positions.guest === num;
          const j = jumpMap.get(num);
          const cls = [
            'sl-cell',
            num % 2 === 0 ? 'alt' : '',
            num === 1 ? 'start' : '',
            num === goal ? 'goal' : '',
            j?.kind === 'ladder' ? 'has-ladder' : '',
            j?.kind === 'snake' ? 'has-snake' : '',
          ]
            .filter(Boolean)
            .join(' ');
          const tokens = [
            isHostHere ? `<span class="sl-token host" title="${this.esc(this.getSlotName('host'))}">🔴</span>` : '',
            isGuestHere ? `<span class="sl-token guest" title="${this.esc(this.getSlotName('guest'))}">🟢</span>` : '',
          ].join('');
          return `
            <div class="${cls}">
              <span class="sl-num">${num === goal ? '👑' : num}</span>
              <div class="sl-tokens">${tokens}</div>
            </div>
          `;
        })
        .join('');

      const winBanner =
        this.phase === 'finished' && this.winner
          ? `
            <div class="pg-result-banner">
              <div class="pg-result-title">${this.winner === mySlot ? PARTY_TEXT.youWin() : PARTY_TEXT.partnerWin(this.getSlotName(this.winner))}</div>
              <div class="pg-result-actions">
                <button type="button" class="tl-glass-btn primary" id="sl-rematch">${PARTY_TEXT.playAgain()}</button>
                <button type="button" class="tl-glass-btn" data-sl-exit>${PARTY_TEXT.exitTabletop()}</button>
              </div>
            </div>
          `
          : '';

      this.lounge.bottomStatusEl.innerHTML = `<span>${this.esc(this.lastNote || (isMyTurn ? PARTY_TEXT.yourTurn() : PARTY_TEXT.waitingPartner()))}</span>`;

      this.cardEl.innerHTML = `
        <div class="sl-players-bar">
          <div class="sl-player-chip host ${this.turn === 'host' && this.phase === 'playing' ? 'active' : ''}">
            🔴 ${this.esc(this.getSlotName('host'))} <strong>#${this.positions.host}/${goal}</strong>
          </div>
          <div class="sl-player-chip guest ${this.turn === 'guest' && this.phase === 'playing' ? 'active' : ''}">
            🟢 ${this.esc(this.getSlotName('guest'))} <strong>#${this.positions.guest}/${goal}</strong>
          </div>
        </div>

        <div class="sl-board-wrap">
          <div class="sl-board size-${this.boardSize}">${cellsHtml}</div>
          ${renderJumpsSvg(this.boardSize)}
        </div>

        ${
          this.phase === 'playing'
            ? `
          <div class="sl-control-row">
            <div class="sl-dice-box ${this.rollingDiceDisplay ? 'rolling' : ''}">${diceFace}</div>
            <button type="button" class="tl-glass-btn primary sl-roll-btn" id="sl-roll-btn" ${!isMyTurn ? 'disabled' : ''}>
              ${this.rollingDiceDisplay ? PARTY_TEXT.snakesRolling() : isMyTurn ? PARTY_TEXT.snakesRoll() : PARTY_TEXT.waitingPartner()}
            </button>
          </div>
        `
            : winBanner
        }
      `;
    }

    this.cardEl.querySelector('[data-sl-close]')?.addEventListener('click', () => this.close(false));
    this.cardEl.querySelectorAll('[data-sl-exit]').forEach((el) =>
      el.addEventListener('click', () => this.close(true))
    );
    this.cardEl.querySelectorAll<HTMLButtonElement>('[data-sl-size]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.boardSize = Number(btn.dataset.slSize) === 8 ? 8 : 6;
        this.hooks.onPlayPop(560);
        this.render();
      });
    });
    this.cardEl.querySelector('#sl-start-btn')?.addEventListener('click', () => this.startNewGame(this.boardSize));
    this.cardEl.querySelector('#sl-rematch')?.addEventListener('click', () => this.startNewGame(this.boardSize));
    this.cardEl.querySelector('#sl-roll-btn')?.addEventListener('click', () => this.performRoll(mySlot));
  }

  private esc(s: string): string {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
}
