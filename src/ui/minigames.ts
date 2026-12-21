import type {
  GomokuState,
  MemoryCardItem,
  MemoryGameState,
  MemoryGridSize,
  Painting,
  PictionaryState,
} from '../types';
import { CHRISTMAS_PICTIONARY_WORDS, PICTIONARY_WORDS } from '../data/pictionaryWords';
import { MEMORY_DECKS, getMemoryCardNameId, renderMemoryCardIconHtml } from '../data/memoryDecks';
import { getAppLang } from '../i18n';
import type { MemoryThemeId } from '../types';
import {
  generateAiHint,
  getSynonymsForWord,
  loadAiJudgeConfig,
  saveAiJudgeConfig,
} from '../systems/pictionaryJudge';
import { isAiEnabled } from '../systems/deepseek';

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

export function createInitialGomoku(blackRole: 'host' | 'guest' = 'host', round = 1): GomokuState {
  return {
    board: new Array<number>(225).fill(0),
    turn: 1,
    blackRole,
    round,
    winner: 0,
    winLine: [],
    lastMove: -1,
  };
}

export function createInitialPictionary(drawerRole: 'host' | 'guest' = 'host', round = 1): PictionaryState {
  return {
    phase: 'idle',
    round,
    drawerRole,
    drawerName: '',
    word: '',
    synonyms: [],
    hint: '',
    extraHint: '',
    startedAt: 0,
    durationSec: 60,
    pixels: new Array<string>(1024).fill(''),
    winnerName: null,
    matchedByAi: false,
    lastSavedId: null,
    scores: { host: 0, guest: 0 },
  };
}

export function createMemoryGame(
  theme: MemoryThemeId = 'villa',
  gridSize: MemoryGridSize = '5x6',
  turnMode: 'bonus_turn' | 'alternate' = 'bonus_turn',
  round = 1
): MemoryGameState {
  const deck = MEMORY_DECKS[theme] ?? MEMORY_DECKS.villa;
  const pairCount = gridSize === '6x6' ? 18 : gridSize === '4x6' ? 12 : 15;
  // Randomly sample pairCount distinct icons from the 22-card pool every game!
  const pool = [...deck.cards];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const chosen = pool.slice(0, Math.min(pairCount, pool.length));
  const raw: MemoryCardItem[] = [];
  let uid = 0;
  for (const c of chosen) {
    for (let k = 0; k < 2; k++) {
      raw.push({
        uid: uid++,
        pairKey: c.key,
        icon: c.icon,
        name: c.name,
        nameId: c.nameId,
        accent: c.accent,
        flipped: false,
        matched: false,
      });
    }
  }
  // Fisher-Yates shuffle board positions
  for (let i = raw.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [raw[i], raw[j]] = [raw[j], raw[i]];
  }
  return {
    theme,
    gridSize,
    turnMode,
    phase: 'playing',
    cards: raw,
    revealedIndices: [],
    turnRole: round % 2 === 1 ? 'host' : 'guest',
    scores: { host: 0, guest: 0 },
    combo: 0,
    maxCombo: 0,
    moves: 0,
    lastMatchedName: '',
    lastMatchedIcon: '',
    lastMatchedAt: 0,
    lockUntil: 0,
    round,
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
  getMemory: () => MemoryGameState;
  onGomokuChange: (next: GomokuState) => void;
  onPictionaryChange: (next: PictionaryState) => void;
  onPictionaryPixel: (index: number, color: string) => void;
  onMemoryChange: (next: MemoryGameState) => void;
  onMemoryFlip?: (index: number, seq: number, round: number, role: 'host' | 'guest') => void;
  onMemoryLocalSync?: (next: MemoryGameState) => void;
  onSendChatGuess: (text: string) => void;
  onBroadcastSystemHint: (hintText: string) => void;
  onCollectPainting: (painting: Painting) => void;
  onToast: (msg: string) => void;
  onPlayPop: (pitch?: number) => void;
  onPlayCelebration: () => void;
  onOpenWordGame?: () => void;
  onOpenWordSync?: () => void;
}

export class MiniGamesModal {
  private overlay: HTMLDivElement;
  private hooks: MiniGamesModalHooks;
  private activeTab: 'gomoku' | 'pictionary' | 'memory' = 'gomoku';
  private isOpen = false;

  // Gomoku elements
  private gomokuCanvas!: HTMLCanvasElement;
  private gomokuStatusEl!: HTMLDivElement;
  private gomokuResetBtn!: HTMLButtonElement;
  private hoverCell = -1;

  // Pictionary elements
  private picCanvas!: HTMLCanvasElement;
  private picStatusEl!: HTMLDivElement;
  private picTimerEl!: HTMLSpanElement;
  private picWordEl!: HTMLDivElement;
  private picRoleLabelEl!: HTMLSpanElement;
  private picSwapBtn!: HTMLButtonElement;
  private picToolWrap!: HTMLDivElement;
  private picPaletteEl!: HTMLDivElement;
  private picControlsEl!: HTMLDivElement;
  private picGuessRow!: HTMLFormElement;
  private picGuessInput!: HTMLInputElement;
  private picCollectBtn!: HTMLButtonElement;
  private picAiHintBtn!: HTMLButtonElement;
  private customWordInput!: HTMLInputElement;
  private customHintInput!: HTMLInputElement;
  private autoHintTriggeredForStart = 0;

  private tool: 'pen' | 'eraser' | 'bucket' = 'pen';
  private color = PIXEL_PALETTE[0];
  private undoStack: string[][] = [];
  private isDrawingPointer = false;
  private lastCell: { x: number; y: number } | null = null;
  private timerInterval: number | null = null;

  // Memory Cards elements & smooth 3D DOM reconciliation state
  private memHudEl!: HTMLDivElement;
  private memTableWrap!: HTMLDivElement;
  private memBoardEl!: HTMLDivElement;
  private memWinBannerEl!: HTMLDivElement;
  private memThemeSelect!: HTMLSelectElement;
  private memGridSelect!: HTMLSelectElement;
  private memModeSelect!: HTMLSelectElement;
  private memBoardSignature = '';
  private memMismatchTimer: number | null = null;
  private memReviewTimer: number | null = null;
  private memRemoteFlipPair: { round: number; indices: number[]; shownAt: number } | null = null;
  private memPendingTurnChange: MemoryGameState | null = null;
  private memLastRemoteFlipSeq = 0;
  private seenMatchAt = 0;
  private vanishedUids = new Set<number>();
  private vanishingUids = new Set<number>();

  constructor(hooks: MiniGamesModalHooks) {
    this.hooks = hooks;
    this.overlay = document.createElement('div');
    this.overlay.className = 'modal-overlay hidden';
    this.overlay.id = 'minigames-modal';
    this.buildDom();
    document.body.appendChild(this.overlay);
  }

  private buildDom(): void {
    const aiCfg = loadAiJudgeConfig();

    this.overlay.innerHTML = `
      <div class="modal-card modal-wide">
        <div class="modal-header">
          <div class="modal-tabs" style="flex-wrap:wrap;">
            <button type="button" class="tab-btn active" data-tab="gomoku">⚫ 五子棋</button>
            <button type="button" class="tab-btn" data-tab="pictionary">🎨 像素你画我猜</button>
            <button type="button" class="tab-btn" data-tab="memory">🃏 翻牌记忆卡片</button>
            <button type="button" class="tab-btn wg-tab-launch" id="mg-open-wordgame">🕵️ 谁是词王</button>
            <button type="button" class="tab-btn ws-tab-launch" id="mg-open-wordsync">🧠 心电感应</button>
          </div>
          <button type="button" class="icon-close-btn" data-close>✕</button>
        </div>

        <!-- === TAB 1: GOMOKU === -->
        <div class="tab-panel" data-panel="gomoku">
          <div class="gomoku-layout">
            <div class="gomoku-board-wrap">
              <canvas id="gomoku-canvas" width="390" height="390"></canvas>
            </div>
            <div class="gomoku-side">
              <div class="info-box" id="gomoku-status"></div>

              <div class="rule-tip">
                <div style="font-weight:700; margin-bottom:6px; color:#382318;">开局先手选择（执黑先手）</div>
                <div class="gomoku-first-picker">
                  <button type="button" class="tool-chip" data-black="host">⚫ 房主执黑</button>
                  <button type="button" class="tool-chip" data-black="guest">⚫ 访客执黑</button>
                  <button type="button" class="tool-chip" data-black="random">🎲 随机</button>
                </div>
                <div style="margin-top:8px;">
                  • 联机时严格按黑白回合锁定落子<br/>
                  • 点击「再来一局」自动互换黑白先后手！
                </div>
              </div>

              <button type="button" class="btn-primary" id="gomoku-reset">🔄 再来一局（自动互换先后手）</button>
            </div>
          </div>
        </div>

        <!-- === TAB 2: PIXEL PICTIONARY === -->
        <div class="tab-panel hidden" data-panel="pictionary">
          <div class="pic-role-bar">
            <span id="pic-role-label" class="role-lock-banner">🎨 第 1 轮 · 执画权：房主</span>
            <div class="inline-row">
              <button type="button" class="chip-btn" id="pic-ai-hint-btn" title="给猜词伙伴发一条不剧透提示">💡 发一条提示</button>
              <button type="button" class="chip-btn" id="pic-swap-drawer">⇄ 主动交换执画权</button>
            </div>
          </div>

          <div class="pictionary-top-bar">
            <div id="pic-word-banner" class="word-banner">准备开始新一轮像素你画我猜！</div>
            <span id="pic-timer" class="timer-pill">⏱ 60s</span>
          </div>

          <div class="pictionary-layout">
            <div class="pic-canvas-col">
              <canvas id="pic-canvas" width="320" height="320" class="pixel-draw-canvas"></canvas>
              <form id="pic-guess-form" class="guess-row">
                <input type="text" id="pic-guess-input" placeholder="输入猜词（支持同义词模糊匹配与 AI 裁判）..." maxlength="30" />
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

              <details class="pic-ai-drawer">
                <summary>🤖 DeepSeek AI 智能交互设置（已默认内置开启）</summary>
                <div class="pic-ai-fields">
                  <label class="inline-row" style="font-weight:700; cursor:pointer;">
                    <input type="checkbox" id="pic-ai-enabled" ${aiCfg.enabled ? 'checked' : ''} />
                    <span>开启 DeepSeek AI（近义词裁判 / 20s 提示 / 小猫电台 / 餐桌话题）</span>
                  </label>
                  <div class="sub-line">已内置默认 DeepSeek API Key，开箱即用；也可留空使用内置 Key 或填入自定义 Key。</div>
                  <input type="password" id="pic-ai-key" placeholder="留空则使用内置默认 DeepSeek Key（可填自定义 sk-...）" value="${this.escapeAttr(aiCfg.customApiKey)}" />
                  <input type="text" id="pic-ai-url" placeholder="https://api.deepseek.com" value="${this.escapeAttr(aiCfg.baseUrl)}" />
                  <button type="button" class="btn-secondary" id="pic-ai-save">💾 保存 AI 设置</button>
                </div>
              </details>
            </div>
          </div>
        </div>

        <!-- === TAB 3: COZY 3D MEMORY CARDS === -->
        <div class="tab-panel hidden" data-panel="memory">
          <div class="memory-controls-bar">
            <div class="memory-ctrl-group">
              <select id="mem-theme-select" class="cal-select" title="主题卡组">
                <option value="christmas">🎄 圣诞冬日限定</option>
                <option value="bakery">🍰 暖木烘焙与下午茶</option>
                <option value="pets">🐱 萌宠与治愈小动物</option>
                <option value="botanical">🌿 玻璃花房与森系植物</option>
                <option value="villa">🛋️ 暖木别墅日常好物</option>
                <option value="camping">🌌 星空露营与森林探险</option>
                <option value="gym">💪 健身房（Gym Theme）</option>
              </select>
              <select id="mem-grid-select" class="cal-select" title="棋盘规格">
                <option value="4x6">4×6（24张 · 12对）</option>
                <option value="5x6" selected>5×6（30张 · 15对 · 默认）</option>
                <option value="6x6">6×6（36张 · 18对 · 挑战）</option>
              </select>
              <select id="mem-mode-select" class="cal-select" title="回合规则">
                <option value="bonus_turn">✨ 配对奖励连翻</option>
                <option value="alternate">🔄 固定轮流翻牌</option>
              </select>
            </div>
            <button type="button" class="btn-primary" id="mem-new-game" style="padding:6px 12px; font-size:12.5px;">🃏 洗牌开新局</button>
          </div>

          <div class="memory-hud-strip" id="mem-hud-strip"></div>

          <div class="memory-table-wrap" id="mem-table-wrap">
            <div class="memory-board-grid grid-5x6" id="mem-board-grid"></div>
          </div>

          <div class="memory-win-banner hidden" id="mem-win-banner"></div>
        </div>
      </div>
    `;

    this.overlay.addEventListener('click', (e) => {
      if (e.target === this.overlay) this.close();
    });
    this.overlay.querySelector('[data-close]')!.addEventListener('click', () => this.close());

    // Tabs
    this.overlay.querySelectorAll<HTMLButtonElement>('.tab-btn[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.tab as 'gomoku' | 'pictionary' | 'memory';
        this.switchTab(tab);
      });
    });
    this.overlay.querySelector('#mg-open-wordgame')?.addEventListener('click', () => {
      this.close();
      this.hooks.onOpenWordGame?.();
    });
    this.overlay.querySelector('#mg-open-wordsync')?.addEventListener('click', () => {
      this.close();
      this.hooks.onOpenWordSync?.();
    });

    // === Gomoku wiring ===
    this.gomokuCanvas = this.overlay.querySelector('#gomoku-canvas') as HTMLCanvasElement;
    this.gomokuStatusEl = this.overlay.querySelector('#gomoku-status') as HTMLDivElement;
    this.gomokuResetBtn = this.overlay.querySelector('#gomoku-reset') as HTMLButtonElement;

    this.overlay.querySelectorAll<HTMLButtonElement>('[data-black]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const choice = btn.dataset.black as 'host' | 'guest' | 'random';
        const nextBlack: 'host' | 'guest' =
          choice === 'random' ? (Math.random() < 0.5 ? 'host' : 'guest') : choice;
        const g = this.hooks.getGomoku();
        this.hooks.onPlayPop(580);
        this.hooks.onGomokuChange(createInitialGomoku(nextBlack, g.round));
        this.hooks.onToast(
          nextBlack === 'host' ? '⚫ 本局由「房主执黑先手」开局！' : '⚫ 本局由「访客执黑先手」开局！'
        );
      });
    });

    this.gomokuResetBtn.addEventListener('click', () => {
      const g = this.hooks.getGomoku();
      // Auto-swap Black/White first mover on rematch!
      const nextBlack: 'host' | 'guest' = g.blackRole === 'host' ? 'guest' : 'host';
      this.hooks.onPlayPop(540);
      this.hooks.onGomokuChange(createInitialGomoku(nextBlack, g.round + 1));
      this.hooks.onToast(
        `🔄 第 ${g.round + 1} 局已自动互换先后手：${nextBlack === 'host' ? '房主执黑先手' : '访客执黑先手'}！`
      );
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

    // === Pictionary wiring ===
    this.picCanvas = this.overlay.querySelector('#pic-canvas') as HTMLCanvasElement;
    this.picStatusEl = this.overlay.querySelector('#pic-status-box') as HTMLDivElement;
    this.picTimerEl = this.overlay.querySelector('#pic-timer') as HTMLSpanElement;
    this.picWordEl = this.overlay.querySelector('#pic-word-banner') as HTMLDivElement;
    this.picRoleLabelEl = this.overlay.querySelector('#pic-role-label') as HTMLSpanElement;
    this.picSwapBtn = this.overlay.querySelector('#pic-swap-drawer') as HTMLButtonElement;
    this.picToolWrap = this.overlay.querySelector('#pic-tool-buttons') as HTMLDivElement;
    this.picPaletteEl = this.overlay.querySelector('#pic-palette') as HTMLDivElement;
    this.picControlsEl = this.overlay.querySelector('#pic-round-controls') as HTMLDivElement;
    this.picGuessRow = this.overlay.querySelector('#pic-guess-form') as HTMLFormElement;
    this.picGuessInput = this.overlay.querySelector('#pic-guess-input') as HTMLInputElement;
    this.picCollectBtn = this.overlay.querySelector('#pic-collect-btn') as HTMLButtonElement;
    this.picAiHintBtn = this.overlay.querySelector('#pic-ai-hint-btn') as HTMLButtonElement;
    this.customWordInput = this.overlay.querySelector('#pic-custom-word') as HTMLInputElement;
    this.customHintInput = this.overlay.querySelector('#pic-custom-hint') as HTMLInputElement;

    // Swap drawer role button
    this.picSwapBtn.addEventListener('click', () => {
      const pic = this.hooks.getPictionary();
      if (pic.phase === 'drawing') {
        this.hooks.onToast('本轮正在作画中，结束后将自动轮换执画权～');
        return;
      }
      const nextDrawer: 'host' | 'guest' = pic.drawerRole === 'host' ? 'guest' : 'host';
      this.hooks.onPlayPop(600);
      this.hooks.onPictionaryChange({
        ...pic,
        drawerRole: nextDrawer,
      });
      this.hooks.onToast(
        nextDrawer === 'host' ? '⇄ 执画权已交换给「房主」' : '⇄ 执画权已交换给「访客」'
      );
    });

    // AI / Smart Hint trigger button (drawer can push a non-spoiler hint anytime)
    this.picAiHintBtn.addEventListener('click', async () => {
      const pic = this.hooks.getPictionary();
      if (pic.phase !== 'drawing' || !pic.word) {
        this.hooks.onToast('开画后就可以给猜词伙伴发送提示啦～');
        return;
      }
      if (!this.isLocalDrawer()) {
        this.hooks.onToast('只有本轮画师可以发送提示哦～');
        return;
      }
      this.picAiHintBtn.disabled = true;
      const cfg = loadAiJudgeConfig();
      const extraHint = await generateAiHint(pic.word, cfg);
      this.picAiHintBtn.disabled = false;
      const latest = this.hooks.getPictionary();
      if (latest.phase === 'drawing') {
        this.hooks.onPictionaryChange({ ...latest, extraHint });
        this.hooks.onBroadcastSystemHint(extraHint);
        this.hooks.onToast('💡 已向全房广播一条不剧透提示！');
      }
    });

    // Save AI config (built-in DeepSeek toggle + optional custom key override)
    this.overlay.querySelector('#pic-ai-save')!.addEventListener('click', () => {
      const enabled = (this.overlay.querySelector('#pic-ai-enabled') as HTMLInputElement).checked;
      const customApiKey = (this.overlay.querySelector('#pic-ai-key') as HTMLInputElement).value.trim();
      const baseUrl =
        (this.overlay.querySelector('#pic-ai-url') as HTMLInputElement).value.trim() ||
        'https://api.deepseek.com';
      saveAiJudgeConfig({ enabled, customApiKey, baseUrl, model: 'deepseek-chat' });
      this.renderPictionary();
      this.hooks.onToast(
        !enabled
          ? '已暂时关闭 AI 请求（平滑切换为本地规则与词库）'
          : customApiKey
            ? '🤖 已切换为自定义 DeepSeek API Key！'
            : '🤖 已启用内置 DeepSeek AI 智能交互！'
      );
    });

    // Palette
    PIXEL_PALETTE.forEach((hex, idx) => {
      const sw = document.createElement('button');
      sw.type = 'button';
      sw.className = `swatch-btn${idx === 0 ? ' active' : ''}`;
      sw.style.background = hex;
      sw.title = hex;
      sw.addEventListener('click', () => {
        this.color = hex;
        if (this.tool === 'eraser') this.setTool('pen');
        this.picPaletteEl.querySelectorAll('.swatch-btn').forEach((b) => b.classList.remove('active'));
        sw.classList.add('active');
      });
      this.picPaletteEl.appendChild(sw);
    });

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

    const handlePointerPaint = (e: PointerEvent, isStart: boolean) => {
      if (!this.canDrawNow()) return;
      const pt = this.getPicCellFromEvent(e);
      if (!pt) return;
      const pic = this.hooks.getPictionary();

      if (this.tool === 'bucket') {
        if (!isStart) return;
        const filled = floodFill32(pic.pixels, pt.x, pt.y, this.color);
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

    this.overlay.querySelector('#pic-start-random')!.addEventListener('click', () => {
      if (!this.isLocalDrawer()) {
        this.hooks.onToast('本轮执画权在对方手里，请点击「主动交换执画权」或等待对方出题～');
        return;
      }
      const pool = this.hooks.isChristmasActive()
        ? [...PICTIONARY_WORDS, ...CHRISTMAS_PICTIONARY_WORDS]
        : PICTIONARY_WORDS;
      const prompt = pool[Math.floor(Math.random() * pool.length)];
      this.startPictionaryRound(prompt.word, prompt.hint);
    });

    this.overlay.querySelector('#pic-start-xmas')!.addEventListener('click', () => {
      if (!this.isLocalDrawer()) {
        this.hooks.onToast('本轮执画权在对方手里哦～');
        return;
      }
      const prompt = CHRISTMAS_PICTIONARY_WORDS[Math.floor(Math.random() * CHRISTMAS_PICTIONARY_WORDS.length)];
      this.startPictionaryRound(prompt.word, `🎄 圣诞主题 · ${prompt.hint}`);
    });

    this.overlay.querySelector('#pic-start-custom')!.addEventListener('click', () => {
      if (!this.isLocalDrawer()) {
        this.hooks.onToast('本轮执画权在对方手里哦～');
        return;
      }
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

    this.picGuessRow.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = this.picGuessInput.value.trim();
      if (!text) return;
      this.picGuessInput.value = '';
      this.hooks.onSendChatGuess(text);
    });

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

    // === Memory Cards wiring ===
    this.memHudEl = this.overlay.querySelector('#mem-hud-strip') as HTMLDivElement;
    this.memTableWrap = this.overlay.querySelector('#mem-table-wrap') as HTMLDivElement;
    this.memBoardEl = this.overlay.querySelector('#mem-board-grid') as HTMLDivElement;
    this.memWinBannerEl = this.overlay.querySelector('#mem-win-banner') as HTMLDivElement;
    this.memThemeSelect = this.overlay.querySelector('#mem-theme-select') as HTMLSelectElement;
    this.memGridSelect = this.overlay.querySelector('#mem-grid-select') as HTMLSelectElement;
    this.memModeSelect = this.overlay.querySelector('#mem-mode-select') as HTMLSelectElement;

    const startNewMemory = () => {
      const role = this.hooks.getRole();
      if (role === 'guest') {
        this.hooks.onToast('联机模式下由房主洗牌发牌，同步保证双方牌面完全一致～');
        this.renderMemory();
        return;
      }
      if (this.memMismatchTimer !== null) {
        clearTimeout(this.memMismatchTimer);
        this.memMismatchTimer = null;
      }
      this.clearMemoryReviewState();
      const prev = this.hooks.getMemory();
      const theme = this.memThemeSelect.value as MemoryThemeId;
      const gridSize = this.memGridSelect.value as MemoryGridSize;
      const turnMode = this.memModeSelect.value as 'bonus_turn' | 'alternate';
      const next = createMemoryGame(theme, gridSize, turnMode, prev.round + 1);
      this.hooks.onPlayPop(640);
      this.hooks.onMemoryChange(next);
    };

    this.overlay.querySelector('#mem-new-game')!.addEventListener('click', startNewMemory);
    this.memThemeSelect.addEventListener('change', startNewMemory);
    this.memGridSelect.addEventListener('change', startNewMemory);
    this.memModeSelect.addEventListener('change', () => {
      const role = this.hooks.getRole();
      if (role === 'guest') {
        this.hooks.onToast('由房主切换回合模式～');
        this.renderMemory();
        return;
      }
      const cur = this.hooks.getMemory();
      this.hooks.onMemoryChange({
        ...cur,
        turnMode: this.memModeSelect.value as 'bonus_turn' | 'alternate',
      });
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

  private isLocalDrawer(): boolean {
    const pic = this.hooks.getPictionary();
    const role = this.hooks.getRole();
    if (role === 'solo') return true;
    return pic.drawerRole === role;
  }

  private canDrawNow(): boolean {
    const pic = this.hooks.getPictionary();
    const role = this.hooks.getRole();
    if (role === 'solo') return true;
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
    const prev = this.hooks.getPictionary();
    const role = this.hooks.getRole();
    const drawerRole: 'host' | 'guest' = role === 'solo' ? prev.drawerRole : role;
    const nextRound = prev.phase === 'round_end' ? prev.round + 1 : prev.round;
    this.undoStack = [];
    this.autoHintTriggeredForStart = 0;
    this.hooks.onPlayPop(680);
    this.hooks.onPictionaryChange({
      ...prev,
      phase: 'drawing',
      round: nextRound,
      drawerRole,
      drawerName: this.hooks.getLocalName(),
      word,
      synonyms: getSynonymsForWord(word),
      hint,
      extraHint: '',
      startedAt: Date.now(),
      durationSec: 60,
      pixels: new Array<string>(1024).fill(''),
      winnerName: null,
      matchedByAi: false,
      lastSavedId: null,
    });
  }

  public switchTab(tab: 'gomoku' | 'pictionary' | 'memory'): void {
    this.activeTab = tab;
    this.overlay.querySelectorAll<HTMLButtonElement>('.tab-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.tab === tab);
    });
    this.overlay.querySelectorAll<HTMLDivElement>('.tab-panel').forEach((p) => {
      p.classList.toggle('hidden', p.dataset.panel !== tab);
    });
    this.refresh();
  }

  public open(tab?: 'gomoku' | 'pictionary' | 'memory'): void {
    if (tab) this.activeTab = tab;
    this.isOpen = true;
    this.overlay.classList.remove('hidden');
    this.switchTab(this.activeTab);
    if (this.timerInterval) clearInterval(this.timerInterval);
    this.timerInterval = window.setInterval(() => this.tickTimer(), 300);
  }

  /** Directly launch Memory Cards with a specific theme (e.g., 4F Gym Theme shortcut) */
  public openMemoryWithTheme(theme: MemoryThemeId): void {
    const cur = this.hooks.getMemory();
    const role = this.hooks.getRole();
    if (cur.theme !== theme || cur.phase === 'finished') {
      if (role !== 'guest') {
        if (this.memMismatchTimer !== null) {
          clearTimeout(this.memMismatchTimer);
          this.memMismatchTimer = null;
        }
        this.clearMemoryReviewState();
        const next = createMemoryGame(theme, cur.gridSize, cur.turnMode, cur.round + 1);
        this.hooks.onPlayPop(680);
        this.hooks.onMemoryChange(next);
      } else {
        this.hooks.onToast('💪 已打开翻牌记忆游戏，联机时由房主切换「健身房主题」牌组～');
      }
    }
    this.open('memory');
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
    this.renderMemory();
  }

  // ==================== GOMOKU ====================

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
    if (role === 'solo') return true;
    const myStone: 1 | 2 = role === g.blackRole ? 1 : 2;
    return g.turn === myStone;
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
      ...g,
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

    ctx.fillStyle = '#dcb279';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#78502d';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, W - 4, H - 4);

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

    const stars = [3, 7, 11];
    ctx.fillStyle = '#5c3c22';
    for (const r of stars) {
      for (const c of stars) {
        ctx.beginPath();
        ctx.arc(pad + c * step, pad + r * step, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }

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

    if (this.hoverCell >= 0 && g.board[this.hoverCell] === 0 && this.canPlaceGomokuStone()) {
      const cx = pad + (this.hoverCell % 15) * step;
      const cy = pad + Math.floor(this.hoverCell / 15) * step;
      ctx.fillStyle = g.turn === 1 ? 'rgba(28, 22, 20, 0.42)' : 'rgba(255, 252, 246, 0.6)';
      ctx.beginPath();
      ctx.arc(cx, cy, 9.5, 0, Math.PI * 2);
      ctx.fill();
    }

    this.gomokuCanvas.style.cursor = this.canPlaceGomokuStone() ? 'pointer' : 'not-allowed';

    // Highlight active first-mover button
    this.overlay.querySelectorAll<HTMLButtonElement>('[data-black]').forEach((b) => {
      b.classList.toggle('active', b.dataset.black === g.blackRole);
    });

    const blackOwner = g.blackRole === 'host' ? '房主' : '访客';
    const whiteOwner = g.blackRole === 'host' ? '访客' : '房主';
    const myColor =
      role === 'solo'
        ? '双色自由练习（单人）'
        : role === g.blackRole
          ? `⚫ 黑棋先手（${blackOwner}）`
          : `⚪ 白棋后手（${whiteOwner}）`;

    if (g.winner === 1) {
      this.gomokuStatusEl.innerHTML = `<div class="status-win">🎉 黑棋（${blackOwner}）获胜！</div><div>第 ${g.round} 局 · 点击下方「再来一局」将自动互换黑白子</div>`;
    } else if (g.winner === 2) {
      this.gomokuStatusEl.innerHTML = `<div class="status-win">🎉 白棋（${whiteOwner}）获胜！</div><div>第 ${g.round} 局 · 点击下方「再来一局」将自动互换黑白子</div>`;
    } else if (g.winner === 3) {
      this.gomokuStatusEl.innerHTML = `<div class="status-win">🤝 第 ${g.round} 局和棋！</div>`;
    } else {
      const turnText = g.turn === 1 ? `⚫ 黑棋（${blackOwner}）回合` : `⚪ 白棋（${whiteOwner}）回合`;
      const yourTurn = this.canPlaceGomokuStone();
      this.gomokuStatusEl.innerHTML = `
        <div><strong>第 ${g.round} 局 · ${turnText}</strong></div>
        <div class="${yourTurn ? 'turn-ok' : 'turn-wait'}">${yourTurn ? '✨ 轮到你落子' : '⏳ 等待对方落子...'}</div>
        <div class="sub-line">你的身份：${myColor}</div>
      `;
    }
  }

  // ==================== PICTIONARY ====================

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
      this.picTimerEl.classList.remove('urgent');
      return;
    }
    const elapsed = Math.floor((Date.now() - pic.startedAt) / 1000);
    const rem = Math.max(0, pic.durationSec - elapsed);
    this.picTimerEl.textContent = `⏱ ${rem}s`;
    this.picTimerEl.classList.toggle('urgent', rem <= 10);

    const isDrawer = this.isLocalDrawer();

    // Auto humorous non-spoiler AI hint at <= 20s remaining if no one has guessed yet!
    if (isDrawer && rem <= 20 && rem > 0 && !pic.extraHint && this.autoHintTriggeredForStart !== pic.startedAt) {
      this.autoHintTriggeredForStart = pic.startedAt;
      const cfg = loadAiJudgeConfig();
      void generateAiHint(pic.word, cfg).then((extraHint) => {
        const cur = this.hooks.getPictionary();
        if (cur.phase === 'drawing' && cur.startedAt === pic.startedAt && !cur.extraHint) {
          this.hooks.onPictionaryChange({ ...cur, extraHint });
          this.hooks.onBroadcastSystemHint(`⏰ 仅剩 20 秒！${extraHint}`);
        }
      });
    }

    // Drawer settles timeout & auto-rotates drawing turn to partner for next round!
    if (rem === 0 && isDrawer) {
      const nextDrawer: 'host' | 'guest' = pic.drawerRole === 'host' ? 'guest' : 'host';
      this.hooks.onPictionaryChange({
        ...pic,
        phase: 'round_end',
        drawerRole: nextDrawer,
        winnerName: null,
      });
    }
  }

  private renderPictionary(): void {
    const pic = this.hooks.getPictionary();
    const role = this.hooks.getRole();
    const isDrawer = this.isLocalDrawer();

    const ctx = this.picCanvas.getContext('2d')!;
    const cell = 10;
    ctx.fillStyle = '#fdf6e8';
    ctx.fillRect(0, 0, 320, 320);

    for (let i = 0; i < 1024; i++) {
      const col = pic.pixels[i];
      if (!col) continue;
      ctx.fillStyle = col;
      ctx.fillRect((i % 32) * cell, Math.floor(i / 32) * cell, cell, cell);
    }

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

    const drawerText = pic.drawerRole === 'host' ? '房主' : '访客';
    this.picRoleLabelEl.textContent =
      role === 'solo'
        ? `🎨 第 ${pic.round} 轮 · 单人自由画猜体验`
        : isDrawer
          ? `🎨 第 ${pic.round} 轮 · 本轮你执画（${drawerText}画）`
          : `🔍 第 ${pic.round} 轮 · 本轮你猜词（${drawerText}执画）`;

    // Strict drawer vs guesser UI separation!
    const lockTools = role !== 'solo' && !isDrawer;
    this.picToolWrap.classList.toggle('tools-locked', lockTools);
    this.picPaletteEl.classList.toggle('tools-locked', lockTools);
    this.picControlsEl.classList.toggle('hidden', lockTools);
    this.picAiHintBtn.classList.toggle('hidden', lockTools || pic.phase !== 'drawing');
    this.picSwapBtn.disabled = pic.phase === 'drawing';

    if (pic.phase === 'drawing') {
      const extraTag = pic.extraHint ? `<div class="sub-line" style="color:#9e4f32;">💡 ${this.escapeHtml(pic.extraHint)}</div>` : '';
      if (isDrawer) {
        this.picWordEl.innerHTML = `🎨 你是画师！谜底：<strong>${this.escapeHtml(pic.word)}</strong> <span class="hint-tag">${this.escapeHtml(pic.hint)}</span>${extraTag}`;
        // In online mode, drawer hides guess input; in solo mode, keep guess input open to test!
        this.picGuessRow.classList.toggle('hidden', role !== 'solo');
      } else {
        this.picWordEl.innerHTML = `🔍 ${this.escapeHtml(pic.drawerName || drawerText)} 正在作画！提示：<strong>${this.escapeHtml(pic.hint)}</strong>${extraTag}`;
        this.picGuessRow.classList.remove('hidden');
      }
      this.picControlsEl.classList.add('dimmed');
      this.picCanvas.style.cursor = this.canDrawNow() ? 'crosshair' : 'default';
    } else if (pic.phase === 'round_end') {
      const nextDrawerLabel = pic.drawerRole === 'host' ? '房主' : '访客';
      const aiTag = pic.matchedByAi ? '（🤖 AI 语义裁判判对）' : '';
      if (pic.winnerName) {
        this.picWordEl.innerHTML = `🎉 <strong>${this.escapeHtml(pic.winnerName)}</strong> 猜中了「<strong>${this.escapeHtml(pic.word)}</strong>」${aiTag}！下一轮自动轮换为 <strong>${nextDrawerLabel}</strong> 执画～`;
      } else {
        this.picWordEl.innerHTML = `⏰ 时间到！谜底是「<strong>${this.escapeHtml(pic.word)}</strong>」，下一轮自动轮换为 <strong>${nextDrawerLabel}</strong> 执画！`;
      }
      this.picControlsEl.classList.remove('dimmed');
      this.picGuessRow.classList.add('hidden');
    } else {
      this.picWordEl.innerHTML = lockTools
        ? `⏳ 等待本轮画师（<strong>${drawerText}</strong>）出题开画，也可点击上方「主动交换执画权」～`
        : `🎨 第 ${pic.round} 轮 · 请选择随机出词、圣诞词库或自定义出题开始！`;
      this.picControlsEl.classList.remove('dimmed');
      this.picGuessRow.classList.add('hidden');
    }

    const aiOn = isAiEnabled();
    this.picStatusEl.innerHTML = `
      <div>比分 · 房主 <strong>${pic.scores.host}</strong> : <strong>${pic.scores.guest}</strong> 访客</div>
      <div class="sub-line">同义词判对已开启${aiOn ? ' · 🤖 DeepSeek AI 裁判 & 20s 趣味提示已就绪' : ' · 本地规则模式'}</div>
    `;
    this.picCollectBtn.textContent = pic.lastSavedId
      ? '✅ 已挂上二楼相框墙（可再次收藏）'
      : '🖼️ 一键收藏挂上二楼相框墙';
  }

  // ==================== COZY 3D MEMORY CARDS ====================

  private static readonly REMOTE_FLIP_REVIEW_MS = 900;

  private clearMemoryReviewState(): void {
    if (this.memReviewTimer !== null) {
      clearTimeout(this.memReviewTimer);
      this.memReviewTimer = null;
    }
    this.memRemoteFlipPair = null;
    this.memPendingTurnChange = null;
  }

  /** 对端每次翻牌事件（QoS 1）：即时在本端翻开对应卡片并记录展示时间，确保可见翻牌过程 */
  public handleRemoteMemoryFlip(index: number, seq: number, round: number, fromRole: 'host' | 'guest'): void {
    const m = this.hooks.getMemory();
    if (m.round !== round || m.phase !== 'playing') return;
    if (fromRole === this.hooks.getRole()) return;
    if (seq <= this.memLastRemoteFlipSeq) return;
    const card = m.cards[index];
    if (!card || card.matched) return;

    this.memLastRemoteFlipSeq = seq;
    const nextCards = m.cards.map((c, i) => (i === index ? { ...c, flipped: true } : c));
    const nextRevealed = m.revealedIndices.includes(index) ? m.revealedIndices : [...m.revealedIndices, index].slice(-2);

    const prevPair = this.memRemoteFlipPair;
    if (prevPair && prevPair.round === round && prevPair.indices.length === 1 && prevPair.indices[0] !== index) {
      this.memRemoteFlipPair = { round, indices: [prevPair.indices[0], index], shownAt: Date.now() };
    } else {
      this.memRemoteFlipPair = { round, indices: [index], shownAt: Date.now() };
    }

    this.hooks.onPlayPop(540 + nextRevealed.length * 80);
    this.hooks.onMemoryLocalSync?.({
      ...m,
      cards: nextCards,
      revealedIndices: nextRevealed,
      flipSeq: Math.max(m.flipSeq ?? 0, seq),
    });
    this.renderMemory();
  }

  /** 对端状态同步：在切换回己方回合（turnChange）前，强制保留对方翻开的两张牌展示至少 900ms */
  public handleRemoteMemoryUpdate(incoming: MemoryGameState): void {
    const current = this.hooks.getMemory();
    const localRole = this.hooks.getRole();

    if (incoming.round !== current.round) {
      this.clearMemoryReviewState();
      this.memLastRemoteFlipSeq = incoming.flipSeq ?? 0;
      this.hooks.onMemoryLocalSync?.(incoming);
      this.renderMemory();
      return;
    }

    if (typeof incoming.flipSeq === 'number') {
      this.memLastRemoteFlipSeq = Math.max(this.memLastRemoteFlipSeq, incoming.flipSeq);
    }

    // 对方翻开第 2 张且未配对：记录双牌完整可见的时间戳
    if (incoming.revealedIndices.length === 2 && localRole !== 'solo' && incoming.turnRole !== localRole) {
      if (this.memReviewTimer !== null) {
        clearTimeout(this.memReviewTimer);
        this.memReviewTimer = null;
      }
      this.memPendingTurnChange = null;
      const prev = this.memRemoteFlipPair;
      const samePair =
        prev &&
        prev.round === incoming.round &&
        prev.indices.length === 2 &&
        prev.indices.every((idx) => incoming.revealedIndices.includes(idx));
      this.memRemoteFlipPair = {
        round: incoming.round,
        indices: [...incoming.revealedIndices],
        shownAt: samePair ? prev.shownAt : Date.now(),
      };
      this.hooks.onMemoryLocalSync?.(incoming);
      this.renderMemory();
      return;
    }

    // 检测到对方未配对后切换回己方回合（turnChange）
    const isMismatchTurnChange =
      localRole !== 'solo' &&
      incoming.phase === 'playing' &&
      incoming.turnRole === localRole &&
      incoming.revealedIndices.length === 0 &&
      incoming.lastMatchedAt === current.lastMatchedAt &&
      (current.turnRole !== localRole || this.memRemoteFlipPair !== null || (incoming.lastMismatchIndices?.length ?? 0) === 2);

    if (isMismatchTurnChange) {
      const pairFromTracked =
        this.memRemoteFlipPair && this.memRemoteFlipPair.round === incoming.round && this.memRemoteFlipPair.indices.length === 2
          ? this.memRemoteFlipPair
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
        const waitMs = MiniGamesModal.REMOTE_FLIP_REVIEW_MS - elapsed;
        if (waitMs > 40) {
          this.memRemoteFlipPair = { round: incoming.round, indices: [...reviewIndices], shownAt };
          this.memPendingTurnChange = incoming;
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
          this.renderMemory();
          if (this.memReviewTimer !== null) clearTimeout(this.memReviewTimer);
          this.memReviewTimer = window.setTimeout(() => {
            this.memReviewTimer = null;
            const pending = this.memPendingTurnChange;
            this.memPendingTurnChange = null;
            this.memRemoteFlipPair = null;
            if (pending && this.hooks.getMemory().round === pending.round) {
              this.hooks.onMemoryLocalSync?.(pending);
              this.renderMemory();
            }
          }, waitMs);
          return;
        }
      }
      this.clearMemoryReviewState();
    } else if (incoming.revealedIndices.length === 1 && localRole !== 'solo' && incoming.turnRole !== localRole) {
      this.memRemoteFlipPair = { round: incoming.round, indices: [...incoming.revealedIndices], shownAt: Date.now() };
    } else if (incoming.lastMatchedAt > current.lastMatchedAt || incoming.phase === 'finished') {
      this.clearMemoryReviewState();
    }

    this.hooks.onMemoryLocalSync?.(incoming);
    this.renderMemory();
  }

  private canFlipMemoryCard(): boolean {
    if (this.memPendingTurnChange !== null) return false;
    const m = this.hooks.getMemory();
    if (m.phase !== 'playing') return false;
    if (Date.now() < m.lockUntil) return false;
    if (m.revealedIndices.length >= 2) return false;
    const role = this.hooks.getRole();
    if (role === 'solo') return true;
    return m.turnRole === role;
  }

  private handleMemoryCardClick(index: number): void {
    const m = this.hooks.getMemory();
    if (!this.canFlipMemoryCard()) {
      const role = this.hooks.getRole();
      if (role !== 'solo' && m.turnRole !== role && m.phase === 'playing') {
        this.hooks.onToast('现在是伙伴的翻牌回合，稍等一下哦～');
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

    // Two cards flipped -> evaluate match!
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

      this.hooks.onPlayPop(680 + Math.min(4, nextCombo) * 70);
      if (allMatched) {
        this.hooks.onPlayCelebration();
      }

      const matchedLabel = cardA.nameId ? `${cardA.name} / ${cardA.nameId}` : cardA.name;
      this.hooks.onMemoryChange({
        ...m,
        cards: matchedCards,
        revealedIndices: [],
        turnRole: nextTurn,
        scores: nextScores,
        combo: nextCombo,
        maxCombo: nextMaxCombo,
        moves: nextMoves,
        lastMatchedName: matchedLabel,
        lastMatchedIcon: cardA.icon,
        lastMatchedAt: nowMatched,
        phase: allMatched ? 'finished' : 'playing',
        flipSeq: nextSeq,
        lastMismatchIndices: undefined,
      });
    } else {
      // Mismatch -> show both for 950ms so both peers see what was flipped, then flip back!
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

      if (this.memMismatchTimer !== null) clearTimeout(this.memMismatchTimer);
      this.memMismatchTimer = window.setTimeout(() => {
        this.memMismatchTimer = null;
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

  private spawnGoldDust(cardIcon: string, combo: number, matchedLabel?: string): void {
    // Floating toast + combo banner
    const toast = document.createElement('div');
    toast.className = 'mem-gold-toast';
    const tag = matchedLabel ? `${cardIcon} ${matchedLabel}` : cardIcon;
    toast.textContent =
      combo >= 2
        ? `✨ ${tag} 配对消除 · 🔥 ${combo} 连击！`
        : `✨ ${tag} 配对消除！`;
    this.memTableWrap.appendChild(toast);
    window.setTimeout(() => toast.remove(), 1100);

    // 14 golden shimmer dust sparks radiating across velvet tabletop
    const rect = this.memTableWrap.getBoundingClientRect();
    const cx = rect.width * 0.5;
    const cy = rect.height * 0.5;
    for (let i = 0; i < 14; i++) {
      const spark = document.createElement('span');
      spark.className = 'mem-gold-spark';
      const angle = (Math.PI * 2 * i) / 14 + Math.random() * 0.3;
      const dist = 42 + Math.random() * 72;
      spark.style.left = `${cx}px`;
      spark.style.top = `${cy}px`;
      spark.style.setProperty('--dx', `${Math.round(Math.cos(angle) * dist)}px`);
      spark.style.setProperty('--dy', `${Math.round(Math.sin(angle) * dist)}px`);
      this.memTableWrap.appendChild(spark);
      window.setTimeout(() => spark.remove(), 900);
    }
  }

  private renderMemory(): void {
    const m = this.hooks.getMemory();
    const role = this.hooks.getRole();
    const deck = MEMORY_DECKS[m.theme] ?? MEMORY_DECKS.villa;

    // Sync select values without triggering events
    if (this.memThemeSelect.value !== m.theme) this.memThemeSelect.value = m.theme;
    if (this.memGridSelect.value !== m.gridSize) this.memGridSelect.value = m.gridSize;
    if (this.memModeSelect.value !== m.turnMode) this.memModeSelect.value = m.turnMode;

    // Only rebuild card DOM when a fresh deck / layout / round / lang starts -> preserves smooth 3D rotateY & vanish transitions!
    const lang = getAppLang();
    const sig = `${m.round}:${m.theme}:${m.gridSize}:${lang}:${m.cards.map((c) => c.uid).join(',')}`;
    if (sig !== this.memBoardSignature) {
      this.memBoardSignature = sig;
      this.vanishedUids.clear();
      this.vanishingUids.clear();
      const gridCls = m.cards.length === 20 ? 'grid-4x5' : `grid-${m.gridSize}`;
      this.memBoardEl.className = `memory-board-grid ${gridCls}`;
      this.memBoardEl.innerHTML = '';

      m.cards.forEach((card, idx) => {
        const slot = document.createElement('button');
        slot.type = 'button';
        slot.className = 'mem-card-slot';
        slot.dataset.idx = String(idx);
        const visualHtml = renderMemoryCardIconHtml(card.pairKey, card.icon);
        const nameId = card.nameId ?? getMemoryCardNameId(card.pairKey) ?? '';
        const showBilingual = Boolean(deck.showBilingualLabel && nameId);
        const primaryText = lang === 'id' ? nameId : card.name;
        const secondaryText = lang === 'id' ? card.name : nameId;
        const labelHtml = showBilingual
          ? `<span class="mem-card-bilingual"><span class="mem-card-zh">${this.escapeHtml(primaryText)}</span><span class="mem-card-id">${this.escapeHtml(secondaryText)}</span></span>`
          : '';
        slot.innerHTML = `
          <div class="mem-card-inner">
            <div class="mem-card-face mem-card-back" style="background:${deck.backBg};">
              <span class="mem-back-emblem">${deck.id === 'gym' ? '💪' : '✦'}</span>
            </div>
            <div class="mem-card-face mem-card-front${showBilingual ? ' has-bilingual' : ''}" style="border-color:${card.accent};">
              <span class="mem-card-icon">${visualHtml}</span>
              ${labelHtml}
            </div>
          </div>
        `;
        slot.addEventListener('click', () => this.handleMemoryCardClick(idx));
        this.memBoardEl.appendChild(slot);

        // Pre-matched cards loaded from snapshot immediately stay empty placeholders
        if (card.matched) {
          this.vanishedUids.add(card.uid);
        }
      });
    }

    // Reconcile flipped / matched / vanishing / vanished (empty slot placeholder!) cleanly in-place
    const canAct = this.canFlipMemoryCard();
    const slots = this.memBoardEl.querySelectorAll<HTMLButtonElement>('.mem-card-slot');
    m.cards.forEach((card, idx) => {
      const slot = slots[idx];
      if (!slot) return;
      slot.classList.toggle('flipped', card.flipped);
      slot.classList.toggle('matched', card.matched);
      slot.classList.toggle('locked', !canAct && !card.flipped && !card.matched);

      if (card.matched) {
        if (!this.vanishedUids.has(card.uid) && !this.vanishingUids.has(card.uid)) {
          this.vanishingUids.add(card.uid);
          slot.classList.add('vanishing');
          slot.disabled = true;
          const capturedSig = this.memBoardSignature;
          const uid = card.uid;
          window.setTimeout(() => {
            if (this.memBoardSignature !== capturedSig) return;
            this.vanishingUids.delete(uid);
            this.vanishedUids.add(uid);
            slot.classList.remove('vanishing');
            slot.classList.add('vanished');
            slot.setAttribute('aria-hidden', 'true');
          }, 460);
        } else if (this.vanishedUids.has(card.uid)) {
          slot.classList.remove('vanishing');
          slot.classList.add('vanished');
          slot.disabled = true;
          slot.setAttribute('aria-hidden', 'true');
        }
      } else {
        slot.classList.remove('vanishing', 'vanished');
        slot.disabled = false;
        slot.removeAttribute('aria-hidden');
      }
    });

    // Trigger gold-dust celebration once per new matched pair
    if (m.lastMatchedAt > this.seenMatchAt && (m.lastMatchedIcon || m.lastMatchedName)) {
      this.seenMatchAt = m.lastMatchedAt;
      this.spawnGoldDust(
        m.lastMatchedIcon || '✨',
        m.combo,
        deck.showBilingualLabel ? m.lastMatchedName : undefined
      );
    }

    // HUD strip
    const matchedPairs = m.cards.filter((c) => c.matched).length / 2;
    const totalPairs = m.cards.length / 2;
    const turnLabel =
      this.memPendingTurnChange !== null
        ? `👀 对方刚翻开两张牌，回看中…`
        : role === 'solo'
          ? `🃏 单人练习 · 已配对 ${matchedPairs}/${totalPairs} · 步数 ${m.moves}`
          : m.turnRole === role
            ? `✨ 轮到你翻牌！`
            : `⏳ 等待${m.turnRole === 'host' ? '房主' : '访客'}翻牌...`;
    const scoreHtml =
      role === 'solo'
        ? `最高连击 ${m.maxCombo}`
        : `房主 <strong>${m.scores.host}</strong> : <strong>${m.scores.guest}</strong> 访客`;
    const comboHtml =
      m.combo >= 2 ? `<span class="memory-combo-pill">🔥 ${m.combo} 连击!</span>` : '';

    this.memHudEl.innerHTML = `
      <span>${turnLabel}</span>
      <span class="inline-row" style="gap:8px;">${comboHtml}<span>${scoreHtml}</span></span>
    `;

    // Completion banner
    if (m.phase === 'finished') {
      this.memWinBannerEl.classList.remove('hidden');
      if (role === 'solo') {
        this.memWinBannerEl.textContent = `🎉 全部 ${totalPairs} 对卡片配对完成！共翻牌 ${m.moves} 步，最高连击 ${m.maxCombo} 次 ✨`;
      } else {
        const winnerText =
          m.scores.host > m.scores.guest
            ? '🏆 房主获胜！'
            : m.scores.guest > m.scores.host
              ? '🏆 访客获胜！'
              : '🤝 平分秋色！';
        this.memWinBannerEl.textContent = `${winnerText} 最终比分 房主 ${m.scores.host} : ${m.scores.guest} 访客（点击「洗牌开新局」再玩一轮）`;
      }
    } else {
      this.memWinBannerEl.classList.add('hidden');
    }
  }

  private escapeHtml(s: string): string {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  private escapeAttr(s: string): string {
    return this.escapeHtml(s).replace(/"/g, '&quot;');
  }
}
