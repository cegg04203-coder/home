import { PARTY_TEXT, tx } from '../../i18n';
import { TabletopLounge } from '../../ui/tabletopLounge';
import type { GobbletPiece, GobbletSize, PartyGameHooks, PartyGameMsg, PartySlot } from './types';

const WIN_LINES = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

function createInitialTrays(): { host: GobbletPiece[]; guest: GobbletPiece[] } {
  const makeFor = (owner: PartySlot): GobbletPiece[] => [
    { id: `${owner}_3a`, owner, size: 3 },
    { id: `${owner}_3b`, owner, size: 3 },
    { id: `${owner}_2a`, owner, size: 2 },
    { id: `${owner}_2b`, owner, size: 2 },
    { id: `${owner}_1a`, owner, size: 1 },
    { id: `${owner}_1b`, owner, size: 1 },
  ];
  return { host: makeFor('host'), guest: makeFor('guest') };
}

function getTopPiece(stack: GobbletPiece[]): GobbletPiece | null {
  return stack.length > 0 ? stack[stack.length - 1] : null;
}

function evaluateBoardWinner(
  board: GobbletPiece[][],
  mover: PartySlot
): { winner: PartySlot | 'draw' | null; winLine: number[] } {
  const other: PartySlot = mover === 'host' ? 'guest' : 'host';
  let moverLine: number[] | null = null;
  let otherLine: number[] | null = null;

  for (const line of WIN_LINES) {
    const tops = line.map((idx) => getTopPiece(board[idx]));
    if (tops.every((p) => p && p.owner === mover)) moverLine = line;
    if (tops.every((p) => p && p.owner === other)) otherLine = line;
  }

  if (moverLine && otherLine) {
    // Lifting a piece revealed opponent's 3-in-a-row simultaneously -> draw or opponent wins; standard Gobblet gives win if both line up simultaneously -> mover wins unless only other has line
    return { winner: mover, winLine: moverLine };
  }
  if (moverLine) return { winner: mover, winLine: moverLine };
  if (otherLine) return { winner: other, winLine: otherLine };
  return { winner: null, winLine: [] };
}

function sizeLabel(size: GobbletSize): string {
  return size === 3 ? PARTY_TEXT.gobbletLarge() : size === 2 ? PARTY_TEXT.gobbletMid() : PARTY_TEXT.gobbletSmall();
}

export class GobbletGame {
  private hooks: PartyGameHooks;
  private lounge: TabletopLounge;
  private cardEl: HTMLDivElement;
  private isOpen = false;

  private gameId = '';
  private startedOnline = false;
  private phase: 'lobby' | 'playing' | 'finished' = 'lobby';
  private moveSeq = 0;
  private board: GobbletPiece[][] = Array.from({ length: 9 }, () => []);
  private trays: { host: GobbletPiece[]; guest: GobbletPiece[] } = createInitialTrays();
  private turn: PartySlot = 'host';
  private winner: PartySlot | 'draw' | null = null;
  private winLine: number[] = [];
  private selected: { kind: 'tray'; pieceId: string } | { kind: 'cell'; index: number } | null = null;
  private aiTimer: number | null = null;

  constructor(hooks: PartyGameHooks) {
    this.hooks = hooks;
    this.lounge = new TabletopLounge({
      id: 'party-gobblet-modal',
      title: PARTY_TEXT.gobbletTitle(),
      perspective: 'board',
      extraClass: 'tl-gobblet',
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

  private clearAiTimer(): void {
    if (this.aiTimer !== null) {
      window.clearTimeout(this.aiTimer);
      this.aiTimer = null;
    }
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
        game: 'gobblet',
        k: 'exit',
        gameId: this.gameId,
        byName: this.hooks.getLocalName(),
      });
    }
    this.clearAiTimer();
    this.isOpen = false;
    this.lounge.close();
  }

  public refreshConnectionState(): void {
    if (this.isOpen) this.render();
  }

  public refreshLanguage(): void {
    this.lounge.setTitle(PARTY_TEXT.gobbletTitle());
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
        game: 'gobblet',
        k: 'sync',
        gameId: this.gameId,
        moveSeq: this.moveSeq,
        board: this.board.map((s) => s.map((p) => ({ ...p }))),
        trays: {
          host: this.trays.host.map((p) => ({ ...p })),
          guest: this.trays.guest.map((p) => ({ ...p })),
        },
        turn: this.turn,
        winner: this.winner,
        winLine: [...this.winLine],
      });
    } else {
      this.hooks.sendPacket({ game: 'gobblet', k: 'sync_req', gameId: this.gameId });
    }
  }

  private startNewGame(): void {
    this.clearAiTimer();
    const online = this.isOnline();
    this.startedOnline = online;
    this.gameId = `gb_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    this.phase = 'playing';
    this.moveSeq = 0;
    this.board = Array.from({ length: 9 }, () => []);
    this.trays = createInitialTrays();
    this.turn = this.getMySlot();
    this.winner = null;
    this.winLine = [];
    this.selected = null;

    this.hooks.onPlayPop(640);
    if (online) {
      this.hooks.sendPacket({
        game: 'gobblet',
        k: 'start',
        gameId: this.gameId,
        firstTurn: this.turn,
        starterName: this.hooks.getLocalName(),
      });
      this.hooks.onSystemChat(`⭕ ${this.hooks.getLocalName()} 发起了「套娃井字棋（Gobblet）」！`);
    }
    this.render();
  }

  private getSelectedPiece(): GobbletPiece | null {
    if (!this.selected) return null;
    const slot = this.turn;
    if (this.selected.kind === 'tray') {
      return this.trays[slot].find((p) => p.id === this.selected!.kind && false) ??
        this.trays[slot].find((p) => this.selected?.kind === 'tray' && p.id === this.selected.pieceId) ??
        null;
    }
    const top = getTopPiece(this.board[this.selected.index]);
    return top && top.owner === slot ? top : null;
  }

  private canPlaceOnCell(piece: GobbletPiece, toCell: number, fromCell?: number): boolean {
    if (fromCell !== undefined && fromCell === toCell) return false;
    const targetTop = getTopPiece(this.board[toCell]);
    if (!targetTop) return true;
    return piece.size > targetTop.size;
  }

  private executeMove(
    slot: PartySlot,
    from: { kind: 'tray'; pieceId: string } | { kind: 'cell'; index: number },
    toCell: number,
    moveSeq: number,
    broadcast: boolean
  ): boolean {
    if (this.phase !== 'playing' || this.turn !== slot) return false;
    let piece: GobbletPiece | null = null;
    if (from.kind === 'tray') {
      const idx = this.trays[slot].findIndex((p) => p.id === from.pieceId);
      if (idx < 0) return false;
      piece = this.trays[slot][idx];
      if (!this.canPlaceOnCell(piece, toCell)) return false;
      this.trays[slot].splice(idx, 1);
    } else {
      const stack = this.board[from.index];
      const top = getTopPiece(stack);
      if (!top || top.owner !== slot) return false;
      if (!this.canPlaceOnCell(top, toCell, from.index)) return false;
      piece = stack.pop()!;
    }

    const gobbled = this.board[toCell].length > 0;
    this.board[toCell].push(piece);
    this.moveSeq = moveSeq;
    this.selected = null;

    if (broadcast && this.startedOnline) {
      this.hooks.sendPacket({
        game: 'gobblet',
        k: 'move',
        gameId: this.gameId,
        moveSeq,
        slot,
        from,
        toCell,
        byName: this.getSlotName(slot),
      });
    }

    const res = evaluateBoardWinner(this.board, slot);
    if (res.winner) {
      this.winner = res.winner;
      this.winLine = res.winLine;
      this.phase = 'finished';
      this.hooks.onPlayCelebration();
      this.hooks.onCelebrationBurst();
      if (res.winner !== 'draw') {
        this.hooks.onSystemChat(`🏆 ${this.getSlotName(res.winner)} 赢得「套娃井字棋」胜利！`, true);
      }
    } else {
      this.turn = slot === 'host' ? 'guest' : 'host';
      if (gobbled) this.hooks.onPlayComboChord(2);
      else this.hooks.onPlayPop(580 + piece.size * 60);
    }

    this.render();

    // Solo AI move (strictly disabled when startedOnline!)
    if (!this.startedOnline && this.phase === 'playing' && this.turn !== this.getMySlot()) {
      this.aiTimer = window.setTimeout(() => {
        this.aiTimer = null;
        this.playSoloAiMove();
      }, 620);
    }
    return true;
  }

  private playSoloAiMove(): void {
    if (this.startedOnline || this.phase !== 'playing') return;
    const aiSlot = this.turn;
    const candidates: Array<{
      from: { kind: 'tray'; pieceId: string } | { kind: 'cell'; index: number };
      toCell: number;
      score: number;
    }> = [];

    const consider = (
      piece: GobbletPiece,
      from: { kind: 'tray'; pieceId: string } | { kind: 'cell'; index: number },
      fromIdx?: number
    ) => {
      for (let cell = 0; cell < 9; cell++) {
        if (!this.canPlaceOnCell(piece, cell, fromIdx)) continue;
        // Simulate
        const simBoard = this.board.map((s) => [...s]);
        if (fromIdx !== undefined) simBoard[fromIdx].pop();
        const hadOpp = getTopPiece(simBoard[cell])?.owner && getTopPiece(simBoard[cell])?.owner !== aiSlot;
        simBoard[cell].push(piece);
        const evalRes = evaluateBoardWinner(simBoard, aiSlot);
        let score = Math.random() * 6;
        if (evalRes.winner === aiSlot) score += 1000;
        else if (evalRes.winner && evalRes.winner !== aiSlot) score -= 900;
        if (hadOpp) score += 45;
        if (cell === 4) score += 18;
        if (from.kind === 'tray') score += 10;
        candidates.push({ from, toCell: cell, score });
      }
    };

    const seenSizes = new Set<number>();
    for (const p of this.trays[aiSlot]) {
      if (seenSizes.has(p.size)) continue;
      seenSizes.add(p.size);
      consider(p, { kind: 'tray', pieceId: p.id });
    }
    for (let i = 0; i < 9; i++) {
      const top = getTopPiece(this.board[i]);
      if (top && top.owner === aiSlot) {
        consider(top, { kind: 'cell', index: i }, i);
      }
    }

    if (candidates.length === 0) return;
    candidates.sort((a, b) => b.score - a.score);
    const best = candidates[0];
    this.executeMove(aiSlot, best.from, best.toCell, this.moveSeq + 1, false);
  }

  public handleMessage(msg: Extract<PartyGameMsg, { game: 'gobblet' }>): void {
    switch (msg.k) {
      case 'start': {
        this.clearAiTimer();
        this.startedOnline = true;
        this.gameId = msg.gameId;
        this.phase = 'playing';
        this.moveSeq = 0;
        this.board = Array.from({ length: 9 }, () => []);
        this.trays = createInitialTrays();
        this.turn = msg.firstTurn;
        this.winner = null;
        this.winLine = [];
        this.selected = null;
        this.open();
        this.hooks.onPlayPop(680);
        this.hooks.onToast(`⭕ ${msg.starterName} 邀请你来一局「套娃井字棋」！`);
        break;
      }
      case 'move': {
        if (msg.gameId !== this.gameId || msg.moveSeq <= this.moveSeq) return;
        this.executeMove(msg.slot, msg.from, msg.toCell, msg.moveSeq, false);
        break;
      }
      case 'sync': {
        if (msg.gameId !== this.gameId || msg.moveSeq < this.moveSeq) return;
        this.clearAiTimer();
        this.moveSeq = msg.moveSeq;
        this.board = msg.board.map((s) => s.map((p) => ({ ...p })));
        this.trays = {
          host: msg.trays.host.map((p) => ({ ...p })),
          guest: msg.trays.guest.map((p) => ({ ...p })),
        };
        this.turn = msg.turn;
        this.winner = msg.winner;
        this.winLine = [...msg.winLine];
        this.phase = msg.winner ? 'finished' : 'playing';
        this.selected = null;
        this.render();
        break;
      }
      case 'sync_req': {
        if (msg.gameId !== this.gameId) return;
        this.hooks.sendPacket({
          game: 'gobblet',
          k: 'sync',
          gameId: this.gameId,
          moveSeq: this.moveSeq,
          board: this.board.map((s) => s.map((p) => ({ ...p }))),
          trays: {
            host: this.trays.host.map((p) => ({ ...p })),
            guest: this.trays.guest.map((p) => ({ ...p })),
          },
          turn: this.turn,
          winner: this.winner,
          winLine: [...this.winLine],
        });
        break;
      }
      case 'exit': {
        if (msg.gameId && msg.gameId !== this.gameId) return;
        this.hooks.onToast(`⭕ ${msg.byName} 退出了套娃井字棋`);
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

  private renderTrayHtml(slot: PartySlot, interactive: boolean): string {
    const pieces = this.trays[slot];
    return pieces
      .map((p) => {
        const isSel = this.selected?.kind === 'tray' && this.selected.pieceId === p.id;
        return `
          <button type="button" class="gb-tray-btn ${slot} sz-${p.size}${isSel ? ' selected' : ''}" data-gb-tray="${p.id}" ${!interactive ? 'disabled' : ''}>
            <span class="gb-disc ${slot} sz-${p.size}">${sizeLabel(p.size)}</span>
          </button>
        `;
      })
      .join('');
  }

  private render(): void {
    const mySlot = this.getMySlot();
    const oppSlot: PartySlot = mySlot === 'host' ? 'guest' : 'host';
    const oppName = this.getSlotName(oppSlot);
    const isMyTurn = this.phase === 'playing' && this.turn === mySlot;
    const selPiece = isMyTurn ? this.getSelectedPiece() : null;
    const selFromCell = this.selected?.kind === 'cell' ? this.selected.index : undefined;

    this.lounge.topCenterEl.innerHTML = this.renderStatusTag();
    if (this.phase === 'finished') {
      this.lounge.setOpponent(
        oppName,
        this.winner === mySlot ? 'shock' : 'happy',
        this.winner === mySlot ? tx('👏 棋高一着！', '👏 Hebat!') : tx('🏆 三连达成！', '🏆 Menang!')
      );
    } else if (this.phase === 'playing') {
      this.lounge.setOpponent(
        oppName,
        isMyTurn ? 'idle' : 'thinking',
        isMyTurn ? tx('👀 等你落子…', '👀 Giliranmu…') : PARTY_TEXT.partnerThinking()
      );
    } else {
      this.lounge.setOpponent(oppName, 'idle', PARTY_TEXT.loungeReady());
    }

    if (this.phase === 'lobby') {
      this.lounge.bottomStatusEl.innerHTML = '';
      this.cardEl.innerHTML = `
        <p class="modal-desc">${PARTY_TEXT.gobbletSub()}</p>
        <div class="pg-lobby-box">
          <div class="gb-preview-row">
            <span class="gb-disc host sz-3">${PARTY_TEXT.gobbletLarge()}</span>
            <span class="gb-disc host sz-2">${PARTY_TEXT.gobbletMid()}</span>
            <span class="gb-disc host sz-1">${PARTY_TEXT.gobbletSmall()}</span>
            <span style="font-weight:800; color:#e5c07b;">VS</span>
            <span class="gb-disc guest sz-1">${PARTY_TEXT.gobbletSmall()}</span>
            <span class="gb-disc guest sz-2">${PARTY_TEXT.gobbletMid()}</span>
            <span class="gb-disc guest sz-3">${PARTY_TEXT.gobbletLarge()}</span>
          </div>
          <div class="pg-rule-note">${PARTY_TEXT.gobbletRule()}</div>
          <button type="button" class="tl-glass-btn primary full-w" id="gb-start-btn">${PARTY_TEXT.startMatch()}</button>
        </div>
      `;
    } else {
      const cellsHtml = this.board
        .map((stack, idx) => {
          const top = getTopPiece(stack);
          const isWinCell = this.winLine.includes(idx);
          const isSelectedCell = this.selected?.kind === 'cell' && this.selected.index === idx;
          const canDrop = selPiece ? this.canPlaceOnCell(selPiece, idx, selFromCell) : false;
          const hiddenCount = Math.max(0, stack.length - 1);
          return `
            <button type="button" class="gb-cell${isWinCell ? ' win' : ''}${isSelectedCell ? ' selected' : ''}${canDrop ? ' droppable' : ''}" data-gb-cell="${idx}">
              ${
                top
                  ? `<span class="gb-disc ${top.owner} sz-${top.size}">${sizeLabel(top.size)}</span>`
                  : '<span class="gb-empty-dot"></span>'
              }
              ${hiddenCount > 0 ? `<span class="gb-stack-badge">+${hiddenCount}</span>` : ''}
            </button>
          `;
        })
        .join('');

      const resultHtml =
        this.phase === 'finished'
          ? `
            <div class="pg-result-banner">
              <div class="pg-result-title">
                ${
                  this.winner === 'draw'
                    ? PARTY_TEXT.drawTitle()
                    : this.winner === mySlot
                      ? PARTY_TEXT.youWin()
                      : PARTY_TEXT.partnerWin(this.getSlotName(this.winner!))
                }
              </div>
              <div class="pg-result-actions">
                <button type="button" class="tl-glass-btn primary" id="gb-rematch">${PARTY_TEXT.playAgain()}</button>
                <button type="button" class="tl-glass-btn" data-gb-exit>${PARTY_TEXT.exitTabletop()}</button>
              </div>
            </div>
          `
          : '';

      this.lounge.bottomStatusEl.innerHTML =
        this.phase === 'playing'
          ? `<span>${isMyTurn ? PARTY_TEXT.yourTurn() : PARTY_TEXT.waitingPartner()}</span>`
          : '';

      this.cardEl.innerHTML = `
        <div class="gb-tray-section">
          <div class="gb-tray-label">${oppSlot === 'host' ? '🔴' : '🟢'} ${this.esc(oppName)} (${this.trays[oppSlot].length})</div>
          <div class="gb-tray-row">${this.renderTrayHtml(oppSlot, false)}</div>
        </div>

        <div class="gb-board">${cellsHtml}</div>

        <div class="gb-tray-section mine">
          <div class="gb-tray-label">${mySlot === 'host' ? '🔴' : '🟢'} ${this.esc(this.getSlotName(mySlot))} (${this.trays[mySlot].length})</div>
          <div class="gb-tray-row">${this.renderTrayHtml(mySlot, isMyTurn)}</div>
        </div>

        ${this.phase === 'playing' ? `<div class="pg-rule-note" style="margin-top:4px;">${PARTY_TEXT.gobbletRule()}</div>` : resultHtml}
      `;
    }

    this.cardEl.querySelector('[data-gb-close]')?.addEventListener('click', () => this.close(false));
    this.cardEl.querySelectorAll('[data-gb-exit]').forEach((el) =>
      el.addEventListener('click', () => this.close(true))
    );
    this.cardEl.querySelector('#gb-start-btn')?.addEventListener('click', () => this.startNewGame());
    this.cardEl.querySelector('#gb-rematch')?.addEventListener('click', () => this.startNewGame());

    this.cardEl.querySelectorAll<HTMLButtonElement>('[data-gb-tray]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!isMyTurn) return;
        const pid = btn.dataset.gbTray!;
        if (this.selected?.kind === 'tray' && this.selected.pieceId === pid) {
          this.selected = null;
        } else {
          this.selected = { kind: 'tray', pieceId: pid };
          this.hooks.onPlayPop(520);
        }
        this.render();
      });
    });

    this.cardEl.querySelectorAll<HTMLButtonElement>('[data-gb-cell]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!isMyTurn) return;
        const idx = Number(btn.dataset.gbCell);
        const curSel = this.getSelectedPiece();
        if (curSel && this.selected) {
          if (this.selected.kind === 'cell' && this.selected.index === idx) {
            this.selected = null;
            this.render();
            return;
          }
          if (this.canPlaceOnCell(curSel, idx, this.selected.kind === 'cell' ? this.selected.index : undefined)) {
            this.executeMove(mySlot, this.selected, idx, this.moveSeq + 1, true);
            return;
          }
        }
        // Otherwise try picking up own top piece from this cell
        const top = getTopPiece(this.board[idx]);
        if (top && top.owner === mySlot) {
          this.selected = { kind: 'cell', index: idx };
          this.hooks.onPlayPop(540);
          this.render();
        } else if (curSel) {
          this.hooks.onPlayLowThud();
          this.hooks.onToast(tx('只能落在空格或吞噬比当前棋子更小的棋子哦～', 'Hanya bisa diletakkan di kotak kosong atau menelan bidak lebih kecil!'));
        }
      });
    });
  }

  private esc(s: string): string {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
}
