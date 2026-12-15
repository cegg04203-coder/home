import type { GomokuState, Painting, PictionaryState } from '../types';
import { CHRISTMAS_PICTIONARY_WORDS, PICTIONARY_WORDS } from '../data/pictionaryWords';

export const PIXEL_PALETTE = [
  '#3a241b', // Warm dark outline
  '#fdf6e8', // Paper cream
  '#e06b50', // Terracotta
  '#f09a4e', // Tabby orange
  '#f4cf65', // Butter yellow
  '#82ad76', // Sage green
  '#4e7452', // Deep moss
  '#7cb6d9', // Sky blue
  '#455c8c', // Night indigo
  '#e898b2', // Blush pink
  '#c94d58', // Berry red
  '#a68ac4', // Soft lavender
  '#b57c4e', // Honey oak
  '#7d5438', // Walnut
  '#a8a39d', // Stone gray
  '#222026', // Charcoal
];

export function createInitialGomoku(): GomokuState {
  return {
    board: new Array<number>(225).fill(0),
    turn: 1,
    winner: 0,
    winLine: [],
    lastMove: -1,
  };
}

export function createInitialPictionary(): PictionaryState {
  return {
    phase: 'idle',
    drawerRole: 'host',
    drawerName: '',
    word: '',
    hint: '',
    startedAt: 0,
    durationSec: 60,
    pixels: new Array<string>(1024).fill(''),
    winnerName: null,
    lastSavedId: null,
    scores: { host: 0, guest: 0 },
  };
}

export function checkGomokuWinner(board: number[], idx: number): { winner: 0 | 1 | 2 | 3; line: number[] } {
  const stone = board[idx];
  if (!stone) return { winner: 0, line: [] };
  const r0 = Math.floor(idx / 15);
  const c0 = idx % 15;
  const dirs: Array<[number, number]> = [
    [1, 0],
    [0, 1],
    [1, 1],
    [1, -1],
  ];

  for (const [dr, dc] of dirs) {
    const line: number[] = [idx];
    for (const sign of [-1, 1]) {
      let r = r0 + dr * sign;
      let c = c0 + dc * sign;
      while (r >= 0 && r < 15 && c >= 0 && c < 15 && board[r * 15 + c] === stone) {
        line.push(r * 15 + c);
        r += dr * sign;
        c += dc * sign;
      }
    }
    if (line.length >= 5) {
      return { winner: stone as 1 | 2, line };
    }
  }
  if (board.every((cell) => cell !== 0)) {
    return { winner: 3, line: [] };
  }
  return { winner: 0, line: [] };
}

export function floodFill32(pixels: string[], startX: number, startY: number, newColor: string): string[] | null {
  if (startX < 0 || startX >= 32 || startY < 0 || startY >= 32) return null;
  const targetColor = pixels[startY * 32 + startX];
  if (targetColor === newColor) return null;

  const next = [...pixels];
  const stack: number[] = [startY * 32 + startX];
  const visited = new Uint8Array(1024);

  while (stack.length > 0) {
    const idx = stack.pop()!;
    if (visited[idx]) continue;
    visited[idx] = 1;
    if (next[idx] !== targetColor) continue;
    next[idx] = newColor;
    const x = idx % 32;
    const y = (idx - x) / 32;
    if (x > 0) stack.push(idx - 1);
    if (x < 31) stack.push(idx + 1);
    if (y > 0) stack.push(idx - 32);
    if (y < 31) stack.push(idx + 32);
  }
  return next;
}

export interface MiniGamesModalHooks {
  getRole: () => 'solo' | 'host' | 'guest';
  getLocalName: () => string;
  isChristmasActive: () => boolean;
  getGomoku: () => GomokuState;
  getPictionary: () => PictionaryState;
  onGomokuChange: (next: GomokuState) => void;
  onPictionaryChange: (next: PictionaryState) => void;
  onPictionaryPixel: (index: number, color: string) => void;
  onSendChatGuess: (text: string) => void;
  onCollectPainting: (painting: Painting) => void;
  onToast: (msg: string) => void;
  onPlayPop: (pitch?: number) => void;
}

export class MiniGamesModal {
  private overlay: HTMLDivElement;
  private hooks: MiniGamesModalHooks;
  private activeTab: 'gomoku' | 'pictionary' = 'gomoku';
  private isOpen = false;

  // Gomoku elements
  private gomokuCanvas!: HTMLCanvasElement;
  private gomokuStatusEl!: HTMLDivElement;
  private hoverCell = -1;

  // Pictionary elements
  private picCanvas!: HTMLCanvasElement;
  private picStatusEl!: HTMLDivElement;
  private picTimerEl!: HTMLSpanElement;
  private picWordEl!: HTMLDivElement;
  private picControlsEl!: HTMLDivElement;
  private picGuessRow!: HTMLFormElement;
  private picGuessInput!: HTMLInputElement;
  private picCollectBtn!: HTMLButtonElement;
  private customWordInput!: HTMLInputElement;
  private customHintInput!: HTMLInputElement;

  private tool: 'pen' | 'eraser' | 'bucket' = 'pen';
  private color = PIXEL_PALETTE[0];
  private undoStack: string[][] = [];
  private isDrawingPointer = false;
  private lastCell: { x: number; y: number } | null = null;
  private timerInterval: number | null = null;

  constructor(hooks: MiniGamesModalHooks) {
    this.hooks = hooks;
    this.overlay = document.createElement('div');
    this.overlay.className = 'modal-overlay hidden';
    this.overlay.id = 'minigames-modal';
    this.buildDom();
    document.body.appendChild(this.overlay);
  }

  private buildDom(): void {
    this.overlay.innerHTML = `
      <div class="modal-card modal-wide">
        <div class="modal-header">
          <div class="modal-tabs">
            <button type="button" class="tab-btn active" data-tab="gomoku">⚫ 五子棋</button>
            <button type="button" class="tab-btn" data-tab="pictionary">🎨 像素你画我猜</button>
          </div>
          <button type="button" class="icon-close-btn" data-close>✕</button>
        </div>

        <div class="tab-panel" data-panel="gomoku">
          <div class="gomoku-layout">
            <div class="gomoku-board-wrap">
              <canvas id="gomoku-canvas" width="390" height="390"></canvas>
            </div>
            <div class="gomoku-side">
              <div class="info-box" id="gomoku-status"></div>
              <div class="rule-tip">
                <strong>联机规则：</strong><br/>
                • 房主强制执 <strong>黑棋（先手）</strong><br/>
                • 访客强制执 <strong>白棋（后手）</strong><br/>
                • 非自己回合锁定禁止落子，实时同步！
              </div>
              <button type="button" class="btn-primary" id="gomoku-reset">🔄 重新开局</button>
            </div>
          </div>
        </div>

        <div class="tab-panel hidden" data-panel="pictionary">
          <div class="pictionary-top-bar">
            <div id="pic-word-banner" class="word-banner">准备开始新一轮像素你画我猜！</div>
            <span id="pic-timer" class="timer-pill">⏱ 60s</span>
          </div>

          <div class="pictionary-layout">
            <div class="pic-canvas-col">
              <canvas id="pic-canvas" width="320" height="320" class="pixel-draw-canvas"></canvas>
              <form id="pic-guess-form" class="guess-row">
                <input type="text" id="pic-guess-input" placeholder="在这里输入猜词（同步到聊天框自动判分）..." maxlength="30" />
                <button type="submit" class="btn-accent">猜词</button>
              </form>
            </div>

            <div class="pic-tools-col">
              <div id="pic-status-box" class="info-box compact"></div>

              <div class="tool-btn-row" id="pic-tool-buttons">
                <button type="button" class="tool-chip active" data-tool="pen">✏️ 画笔</button>
                <button type="button" class="tool-chip" data-tool="bucket">🎨 油漆桶</button>
                <button type="button" class="tool-chip" data-tool="eraser">🧽 橡皮</button>
                <button type="button" class="tool-chip" id="pic-undo">↩ 撤销</button>
                <button type="button" class="tool-chip" id="pic-clear">🗑 清空</button>
              </div>

              <div class="palette-grid" id="pic-palette"></div>

              <div class="round-setup-box" id="pic-round-controls">
                <div class="setup-row" style="display:grid; grid-template-columns:1fr 1fr; gap:6px;">
                  <button type="button" class="btn-primary full-w" id="pic-start-random">🎲 随机出词 (60s)</button>
                  <button type="button" class="btn-warm full-w" id="pic-start-xmas">🎄 圣诞词库 (60s)</button>
                </div>
                <div class="divider-label">或自定义出题</div>
                <div class="custom-word-grid">
                  <input type="text" id="pic-custom-word" placeholder="输入谜底词 (如: 蓝莓派)" maxlength="12" />
                  <input type="text" id="pic-custom-hint" placeholder="提示 (可选, 如: 甜点)" maxlength="20" />
                </div>
                <button type="button" class="btn-secondary full-w" id="pic-start-custom">✨ 自定义题目开画</button>
              </div>

              <button type="button" class="btn-warm full-w" id="pic-collect-btn">🖼️ 一键收藏挂上二楼相框墙</button>
            </div>
          </div>
        </div>
      </div>
    `;

    this.overlay.addEventListener('click', (e) => {
      if (e.target === this.overlay) this.close();
    });
    this.overlay.querySelector('[data-close]')!.addEventListener('click', () => this.close());

    // Tabs
    this.overlay.querySelectorAll<HTMLButtonElement>('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.tab as 'gomoku' | 'pictionary';
        this.switchTab(tab);
      });
    });

    // Gomoku setup
    this.gomokuCanvas = this.overlay.querySelector('#gomoku-canvas') as HTMLCanvasElement;
    this.gomokuStatusEl = this.overlay.querySelector('#gomoku-status') as HTMLDivElement;
    this.overlay.querySelector('#gomoku-reset')!.addEventListener('click', () => {
      this.hooks.onPlayPop(540);
      this.hooks.onGomokuChange(createInitialGomoku());
    });

    this.gomokuCanvas.addEventListener('pointermove', (e) => {
      const cell = this.getGomokuCellFromEvent(e);
      if (cell !== this.hoverCell) {
        this.hoverCell = cell;
        this.renderGomoku();
      }
    });
    this.gomokuCanvas.addEventListener('pointerleave', () => {
      this.hoverCell = -1;
      this.renderGomoku();
    });
    this.gomokuCanvas.addEventListener('click', (e) => {
      const cell = this.getGomokuCellFromEvent(e);
      if (cell >= 0) this.tryPlaceStone(cell);
    });

    // Pictionary setup
    this.picCanvas = this.overlay.querySelector('#pic-canvas') as HTMLCanvasElement;
    this.picStatusEl = this.overlay.querySelector('#pic-status-box') as HTMLDivElement;
    this.picTimerEl = this.overlay.querySelector('#pic-timer') as HTMLSpanElement;
    this.picWordEl = this.overlay.querySelector('#pic-word-banner') as HTMLDivElement;
    this.picControlsEl = this.overlay.querySelector('#pic-round-controls') as HTMLDivElement;
    this.picGuessRow = this.overlay.querySelector('#pic-guess-form') as HTMLFormElement;
    this.picGuessInput = this.overlay.querySelector('#pic-guess-input') as HTMLInputElement;
    this.picCollectBtn = this.overlay.querySelector('#pic-collect-btn') as HTMLButtonElement;
    this.customWordInput = this.overlay.querySelector('#pic-custom-word') as HTMLInputElement;
    this.customHintInput = this.overlay.querySelector('#pic-custom-hint') as HTMLInputElement;

    // Palette
    const palEl = this.overlay.querySelector('#pic-palette')!;
    PIXEL_PALETTE.forEach((hex, idx) => {
      const sw = document.createElement('button');
      sw.type = 'button';
      sw.className = `swatch-btn${idx === 0 ? ' active' : ''}`;
      sw.style.background = hex;
      sw.title = hex;
      sw.addEventListener('click', () => {
        this.color = hex;
        if (this.tool === 'eraser') this.setTool('pen');
        palEl.querySelectorAll('.swatch-btn').forEach((b) => b.classList.remove('active'));
        sw.classList.add('active');
      });
      palEl.appendChild(sw);
    });

    // Drawing tool buttons
    this.overlay.querySelectorAll<HTMLButtonElement>('[data-tool]').forEach((btn) => {
      btn.addEventListener('click', () => this.setTool(btn.dataset.tool as 'pen' | 'eraser' | 'bucket'));
    });

    this.overlay.querySelector('#pic-undo')!.addEventListener('click', () => {
      if (!this.canDrawNow()) return;
      const prev = this.undoStack.pop();
      if (!prev) return;
      const pic = this.hooks.getPictionary();
      this.hooks.onPictionaryChange({ ...pic, pixels: prev });
    });

    this.overlay.querySelector('#pic-clear')!.addEventListener('click', () => {
      if (!this.canDrawNow()) return;
      const pic = this.hooks.getPictionary();
      this.pushUndo(pic.pixels);
      this.hooks.onPictionaryChange({ ...pic, pixels: new Array<string>(1024).fill('') });
    });

    // Canvas pointer painting
    const handlePointerPaint = (e: PointerEvent, isStart: boolean) => {
      if (!this.canDrawNow()) return;
      const pt = this.getPicCellFromEvent(e);
      if (!pt) return;
      const pic = this.hooks.getPictionary();

      if (this.tool === 'bucket') {
        if (!isStart) return;
        const fillCol = this.color;
        const filled = floodFill32(pic.pixels, pt.x, pt.y, fillCol);
        if (filled) {
          this.pushUndo(pic.pixels);
          this.hooks.onPictionaryChange({ ...pic, pixels: filled });
          this.hooks.onPlayPop(500);
        }
        return;
      }

      if (isStart) {
        this.pushUndo(pic.pixels);
        this.isDrawingPointer = true;
        this.lastCell = pt;
      }

      const paintColor = this.tool === 'eraser' ? '' : this.color;
      const from = this.lastCell ?? pt;
      this.paintLine(from.x, from.y, pt.x, pt.y, paintColor);
      this.lastCell = pt;
    };

    this.picCanvas.addEventListener('pointerdown', (e) => {
      this.picCanvas.setPointerCapture(e.pointerId);
      handlePointerPaint(e, true);
    });
    this.picCanvas.addEventListener('pointermove', (e) => {
      if (!this.isDrawingPointer) return;
      handlePointerPaint(e, false);
    });
    const endPaint = () => {
      this.isDrawingPointer = false;
      this.lastCell = null;
    };
    this.picCanvas.addEventListener('pointerup', endPaint);
    this.picCanvas.addEventListener('pointercancel', endPaint);

    // Round start controls
    this.overlay.querySelector('#pic-start-random')!.addEventListener('click', () => {
      const pool = this.hooks.isChristmasActive()
        ? [...PICTIONARY_WORDS, ...CHRISTMAS_PICTIONARY_WORDS]
        : PICTIONARY_WORDS;
      const prompt = pool[Math.floor(Math.random() * pool.length)];
      this.startPictionaryRound(prompt.word, prompt.hint);
    });

    this.overlay.querySelector('#pic-start-xmas')!.addEventListener('click', () => {
      const prompt = CHRISTMAS_PICTIONARY_WORDS[Math.floor(Math.random() * CHRISTMAS_PICTIONARY_WORDS.length)];
      this.startPictionaryRound(prompt.word, `🎄 圣诞主题 · ${prompt.hint}`);
    });

    this.overlay.querySelector('#pic-start-custom')!.addEventListener('click', () => {
      const word = this.customWordInput.value.trim();
      if (!word) {
        this.hooks.onToast('请先输入自定义谜底词～');
        return;
      }
      const hint = this.customHintInput.value.trim() || `${word.length}个字 · 伙伴自定义题目`;
      this.customWordInput.value = '';
      this.customHintInput.value = '';
      this.startPictionaryRound(word, hint);
    });

    // Quick guess form -> feeds straight into chat so auto-match works identically!
    this.picGuessRow.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = this.picGuessInput.value.trim();
      if (!text) return;
      this.picGuessInput.value = '';
      this.hooks.onSendChatGuess(text);
    });

    // Collect painting to 2F gallery wall!
    this.picCollectBtn.addEventListener('click', () => {
      const pic = this.hooks.getPictionary();
      const hasContent = pic.pixels.some((p) => p !== '');
      if (!hasContent) {
        this.hooks.onToast('画板还是空的哦，先画一点内容再收藏吧 🎨');
        return;
      }
      const title = pic.word || '客厅灵感画作';
      const painting: Painting = {
        id: `paint-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title,
        author: pic.drawerName || this.hooks.getLocalName(),
        createdAt: Date.now(),
        pixels: [...pic.pixels],
      };
      this.hooks.onCollectPainting(painting);
      this.hooks.onPictionaryChange({ ...pic, lastSavedId: painting.id });
    });
  }

  private setTool(t: 'pen' | 'eraser' | 'bucket'): void {
    this.tool = t;
    this.overlay.querySelectorAll<HTMLButtonElement>('[data-tool]').forEach((b) => {
      b.classList.toggle('active', b.dataset.tool === t);
    });
  }

  private pushUndo(pixels: string[]): void {
    this.undoStack.push([...pixels]);
    if (this.undoStack.length > 40) this.undoStack.shift();
  }

  private canDrawNow(): boolean {
    const pic = this.hooks.getPictionary();
    const role = this.hooks.getRole();
    if (role === 'solo') return true;
    if (pic.phase !== 'drawing') return true;
    return pic.drawerRole === role;
  }

  private paintLine(x0: number, y0: number, x1: number, y1: number, color: string): void {
    let cx = x0;
    let cy = y0;
    const dx = Math.abs(x1 - x0);
    const dy = Math.abs(y1 - y0);
    const sx = x0 < x1 ? 1 : -1;
    const sy = y0 < y1 ? 1 : -1;
    let err = dx - dy;

    while (true) {
      if (cx >= 0 && cx < 32 && cy >= 0 && cy < 32) {
        const idx = cy * 32 + cx;
        const pic = this.hooks.getPictionary();
        if (pic.pixels[idx] !== color) {
          this.hooks.onPictionaryPixel(idx, color);
        }
      }
      if (cx === x1 && cy === y1) break;
      const e2 = 2 * err;
      if (e2 > -dy) {
        err -= dy;
        cx += sx;
      }
      if (e2 < dx) {
        err += dx;
        cy += sy;
      }
    }
  }

  private startPictionaryRound(word: string, hint: string): void {
    const role = this.hooks.getRole();
    const drawerRole = role === 'guest' ? 'guest' : 'host';
    const prev = this.hooks.getPictionary();
    this.undoStack = [];
    this.hooks.onPlayPop(680);
    this.hooks.onPictionaryChange({
      ...prev,
      phase: 'drawing',
      drawerRole,
      drawerName: this.hooks.getLocalName(),
      word,
      hint,
      startedAt: Date.now(),
      durationSec: 60,
      pixels: new Array<string>(1024).fill(''),
      winnerName: null,
      lastSavedId: null,
    });
  }

  public switchTab(tab: 'gomoku' | 'pictionary'): void {
    this.activeTab = tab;
    this.overlay.querySelectorAll<HTMLButtonElement>('.tab-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.tab === tab);
    });
    this.overlay.querySelectorAll<HTMLDivElement>('.tab-panel').forEach((p) => {
      p.classList.toggle('hidden', p.dataset.panel !== tab);
    });
    this.refresh();
  }

  public open(tab?: 'gomoku' | 'pictionary'): void {
    if (tab) this.activeTab = tab;
    this.isOpen = true;
    this.overlay.classList.remove('hidden');
    this.switchTab(this.activeTab);
    if (this.timerInterval) clearInterval(this.timerInterval);
    this.timerInterval = window.setInterval(() => this.tickTimer(), 300);
  }

  public close(): void {
    this.isOpen = false;
    this.overlay.classList.add('hidden');
    if (this.timerInterval) {
      clearInterval(this.timerInterval);
      this.timerInterval = null;
    }
  }

  public get openState(): boolean {
    return this.isOpen;
  }

  public refresh(): void {
    if (!this.isOpen) return;
    this.renderGomoku();
    this.renderPictionary();
  }

  private getGomokuCellFromEvent(e: MouseEvent): number {
    const rect = this.gomokuCanvas.getBoundingClientRect();
    const scaleX = this.gomokuCanvas.width / rect.width;
    const scaleY = this.gomokuCanvas.height / rect.height;
    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;
    const pad = 21;
    const step = 24.85;
    const col = Math.round((x - pad) / step);
    const row = Math.round((y - pad) / step);
    if (col < 0 || col >= 15 || row < 0 || row >= 15) return -1;
    return row * 15 + col;
  }

  private canPlaceGomokuStone(): boolean {
    const g = this.hooks.getGomoku();
    if (g.winner !== 0) return false;
    const role = this.hooks.getRole();
    if (role === 'host') return g.turn === 1;
    if (role === 'guest') return g.turn === 2;
    return true; // solo local practice
  }

  private tryPlaceStone(idx: number): void {
    const g = this.hooks.getGomoku();
    if (g.winner !== 0 || g.board[idx] !== 0) return;
    if (!this.canPlaceGomokuStone()) {
      this.hooks.onToast('现在是对方回合，请等待对方落子～');
      return;
    }
    const nextBoard = [...g.board];
    nextBoard[idx] = g.turn;
    const { winner, line } = checkGomokuWinner(nextBoard, idx);
    this.hooks.onPlayPop(g.turn === 1 ? 420 : 540);
    this.hooks.onGomokuChange({
      board: nextBoard,
      turn: g.turn === 1 ? 2 : 1,
      winner,
      winLine: line,
      lastMove: idx,
    });
  }

  private renderGomoku(): void {
    const g = this.hooks.getGomoku();
    const role = this.hooks.getRole();
    const ctx = this.gomokuCanvas.getContext('2d')!;
    const W = this.gomokuCanvas.width;
    const H = this.gomokuCanvas.height;
    const pad = 21;
    const step = 24.85;

    // Warm oak board surface
    ctx.fillStyle = '#dcb279';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#78502d';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, W - 4, H - 4);

    // Grid lines
    ctx.strokeStyle = '#6f4b2b';
    ctx.lineWidth = 1;
    for (let i = 0; i < 15; i++) {
      const p = Math.round(pad + i * step) + 0.5;
      ctx.beginPath();
      ctx.moveTo(pad, p);
      ctx.lineTo(pad + 14 * step, p);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(p, pad);
      ctx.lineTo(p, pad + 14 * step);
      ctx.stroke();
    }

    // Star points
    const stars = [3, 7, 11];
    ctx.fillStyle = '#5c3c22';
    for (const r of stars) {
      for (const c of stars) {
        ctx.beginPath();
        ctx.arc(pad + c * step, pad + r * step, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Stones
    for (let i = 0; i < 225; i++) {
      const v = g.board[i];
      if (!v) continue;
      const r = Math.floor(i / 15);
      const c = i % 15;
      const cx = pad + c * step;
      const cy = pad + r * step;

      ctx.fillStyle = 'rgba(40, 24, 12, 0.25)';
      ctx.beginPath();
      ctx.arc(cx + 1.5, cy + 2, 10.5, 0, Math.PI * 2);
      ctx.fill();

      const grad = ctx.createRadialGradient(cx - 3, cy - 3, 1.5, cx, cy, 11);
      if (v === 1) {
        grad.addColorStop(0, '#5a524e');
        grad.addColorStop(1, '#1d1816');
      } else {
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(1, '#dfd6c5');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, 10.2, 0, Math.PI * 2);
      ctx.fill();

      if (i === g.lastMove) {
        ctx.fillStyle = v === 1 ? '#f5cf7a' : '#d9654b';
        ctx.beginPath();
        ctx.arc(cx, cy, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Win line highlight
    if (g.winLine.length >= 5) {
      ctx.strokeStyle = '#ffdf6b';
      ctx.lineWidth = 3;
      for (const idx of g.winLine) {
        const cx = pad + (idx % 15) * step;
        const cy = pad + Math.floor(idx / 15) * step;
        ctx.beginPath();
        ctx.arc(cx, cy, 11.5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Hover preview stone
    if (this.hoverCell >= 0 && g.board[this.hoverCell] === 0 && this.canPlaceGomokuStone()) {
      const cx = pad + (this.hoverCell % 15) * step;
      const cy = pad + Math.floor(this.hoverCell / 15) * step;
      ctx.fillStyle = g.turn === 1 ? 'rgba(28, 22, 20, 0.42)' : 'rgba(255, 252, 246, 0.6)';
      ctx.beginPath();
      ctx.arc(cx, cy, 9.5, 0, Math.PI * 2);
      ctx.fill();
    }

    this.gomokuCanvas.style.cursor = this.canPlaceGomokuStone() ? 'pointer' : 'not-allowed';

    // Status text
    const myColor = role === 'host' ? '黑棋（房主）' : role === 'guest' ? '白棋（访客）' : '双色练习（单人）';
    if (g.winner === 1) {
      this.gomokuStatusEl.innerHTML = `<div class="status-win">🎉 黑棋（房主）获胜！</div><div>你的身份：${myColor}</div>`;
    } else if (g.winner === 2) {
      this.gomokuStatusEl.innerHTML = `<div class="status-win">🎉 白棋（访客）获胜！</div><div>你的身份：${myColor}</div>`;
    } else if (g.winner === 3) {
      this.gomokuStatusEl.innerHTML = `<div class="status-win">🤝 棋逢对手，和棋！</div>`;
    } else {
      const turnText = g.turn === 1 ? '⚫ 黑棋（房主）回合' : '⚪ 白棋（访客）回合';
      const yourTurn = this.canPlaceGomokuStone();
      this.gomokuStatusEl.innerHTML = `
        <div><strong>${turnText}</strong></div>
        <div class="${yourTurn ? 'turn-ok' : 'turn-wait'}">${yourTurn ? '✨ 轮到你落子' : '⏳ 等待对方落子...'}</div>
        <div class="sub-line">你的身份：${myColor}</div>
      `;
    }
  }

  private getPicCellFromEvent(e: PointerEvent): { x: number; y: number } | null {
    const rect = this.picCanvas.getBoundingClientRect();
    const x = Math.floor(((e.clientX - rect.left) / rect.width) * 32);
    const y = Math.floor(((e.clientY - rect.top) / rect.height) * 32);
    if (x < 0 || x >= 32 || y < 0 || y >= 32) return null;
    return { x, y };
  }

  private tickTimer(): void {
    const pic = this.hooks.getPictionary();
    if (pic.phase !== 'drawing') {
      this.picTimerEl.textContent = '⏱ 60s';
      return;
    }
    const elapsed = Math.floor((Date.now() - pic.startedAt) / 1000);
    const rem = Math.max(0, pic.durationSec - elapsed);
    this.picTimerEl.textContent = `⏱ ${rem}s`;
    this.picTimerEl.classList.toggle('urgent', rem <= 10);

    // Drawer ends round cleanly when countdown hits 0
    const role = this.hooks.getRole();
    const isDrawer = role === 'solo' || pic.drawerRole === role;
    if (rem === 0 && isDrawer) {
      this.hooks.onPictionaryChange({
        ...pic,
        phase: 'round_end',
        winnerName: null,
      });
    }
  }

  private renderPictionary(): void {
    const pic = this.hooks.getPictionary();
    const role = this.hooks.getRole();
    const isDrawer = role === 'solo' || pic.drawerRole === role;

    // Render 32x32 pixel grid
    const ctx = this.picCanvas.getContext('2d')!;
    const cell = 10; // 32 * 10 = 320
    ctx.fillStyle = '#fdf6e8';
    ctx.fillRect(0, 0, 320, 320);

    for (let i = 0; i < 1024; i++) {
      const col = pic.pixels[i];
      if (!col) continue;
      ctx.fillStyle = col;
      ctx.fillRect((i % 32) * cell, Math.floor(i / 32) * cell, cell, cell);
    }

    // Subtle crisp pixel grid lines
    ctx.strokeStyle = 'rgba(130, 102, 74, 0.14)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 32; i++) {
      const p = i * cell + 0.5;
      ctx.beginPath();
      ctx.moveTo(p, 0);
      ctx.lineTo(p, 320);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, p);
      ctx.lineTo(320, p);
      ctx.stroke();
    }

    this.tickTimer();

    if (pic.phase === 'drawing') {
      if (isDrawer) {
        this.picWordEl.innerHTML = `🎨 你是画手！题目：<strong>${pic.word}</strong> <span class="hint-tag">${pic.hint}</span>`;
      } else {
        this.picWordEl.innerHTML = `🔍 ${pic.drawerName || '伙伴'} 正在作画！提示：<strong>${pic.hint}</strong>`;
      }
      this.picControlsEl.classList.add('dimmed');
      this.picGuessRow.classList.remove('hidden');
      this.picCanvas.style.cursor = this.canDrawNow() ? 'crosshair' : 'default';
    } else if (pic.phase === 'round_end') {
      if (pic.winnerName) {
        this.picWordEl.innerHTML = `🎉 <strong>${pic.winnerName}</strong> 猜中了「<strong>${pic.word}</strong>」！可一键收藏到二楼相框墙～`;
      } else {
        this.picWordEl.innerHTML = `⏰ 时间到！本轮谜底是「<strong>${pic.word}</strong>」，再来一局吧～`;
      }
      this.picControlsEl.classList.remove('dimmed');
      this.picGuessRow.classList.add('hidden');
    } else {
      this.picWordEl.textContent = '🎨 32×32 像素你画我猜 · 选择随机出词或自定义出题开始！';
      this.picControlsEl.classList.remove('dimmed');
      this.picGuessRow.classList.add('hidden');
    }

    this.picStatusEl.innerHTML = `
      <div>比分 · 房主 <strong>${pic.scores.host}</strong> : <strong>${pic.scores.guest}</strong> 访客</div>
      <div class="sub-line">猜词发在聊天框或下方输入框都会自动判分 ✨</div>
    `;
    this.picCollectBtn.textContent = pic.lastSavedId
      ? '✅ 已挂上二楼相框墙（可再次收藏）'
      : '🖼️ 一键收藏挂上二楼相框墙';
  }
}
