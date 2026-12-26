import { PARTY_TEXT, tx } from '../../i18n';
import type { PartyGameHooks, PartyGameMsg, PartySlot, WordChainLangMode } from './types';

const TURN_MS = 12_000;
const INITIAL_HEARTS = 3;

const SEED_WORDS_ZH = ['苹果', '阳光', '咖啡', '温暖', '星空', '海洋', '快乐', '牛奶', '花园'];
const SEED_WORDS_ID = ['kopi', 'sate', 'danau', 'bintang', 'mangga', 'rumah', 'pantai', 'awan'];

// Built-in dictionary for Solo practice bot ONLY (never used in online matches)
const SOLO_BOT_ZH = [
  '果汁', '汁水', '水果', '果酱', '光阴', '音乐', '乐器', '开心', '心情', '晴天', '天气',
  '气球', '球场', '星光', '光明', '明天', '天空', '空气', '温暖', '暖气', '暖和', '和平',
  '平安', '安全', '花朵', '花茶', '茶叶', '叶子', '咖啡馆', '奶茶', '牛奶糖', '糖果', '海洋馆',
  '阳光房', '房间', '开心果', '动物', '物体', '体育', '雨伞', '蛋糕', '故事', '时间',
];
const SOLO_BOT_ID = [
  'ikan', 'nasi', 'ibu', 'ular', 'rumah', 'hujan', 'nanas', 'sate', 'es', 'susu', 'udang',
  'gula', 'awan', 'nyamuk', 'kopi', 'indah', 'hati', 'ayam', 'mangga', 'api', 'istana',
  'angin', 'nenek', 'kucing', 'gunung', 'garam', 'malam', 'matahari', 'itu', 'unta', 'apel',
  'laut', 'teh', 'hijau', 'uang', 'gitar', 'roti', 'emas', 'senja', 'air', 'rasa',
];

function cleanWord(raw: string, mode: WordChainLangMode): string {
  const trimmed = raw.trim();
  if (mode === 'zh') {
    return trimmed.replace(/[\s\p{P}\p{S}]+/gu, '');
  }
  return trimmed.toLowerCase().replace(/[^a-z]+/g, '');
}

function getTailChar(word: string, mode: WordChainLangMode): string {
  const cleaned = cleanWord(word, mode);
  if (!cleaned) return '';
  return cleaned[cleaned.length - 1];
}

interface ChainEntry {
  word: string;
  by: string;
  slot: PartySlot | 'seed';
}

export class WordChainGame {
  private hooks: PartyGameHooks;
  private overlay: HTMLDivElement;
  private cardEl: HTMLDivElement;
  private isOpen = false;

  private gameId = '';
  private startedOnline = false;
  private phase: 'lobby' | 'playing' | 'finished' = 'lobby';
  private mode: WordChainLangMode = 'zh';
  private stepSeq = 0;
  private chain: ChainEntry[] = [];
  private hearts: { host: number; guest: number } = { host: INITIAL_HEARTS, guest: INITIAL_HEARTS };
  private turn: PartySlot = 'host';
  private turnEndsAt = 0;
  private winner: PartySlot | null = null;
  private warningText = '';

  private tickInterval: number | null = null;
  private soloTimer: number | null = null;

  constructor(hooks: PartyGameHooks) {
    this.hooks = hooks;
    this.overlay = document.createElement('div');
    this.overlay.className = 'modal-overlay hidden';
    this.overlay.id = 'party-wordchain-modal';

    this.cardEl = document.createElement('div');
    this.cardEl.className = 'modal-card pg-card';
    this.overlay.appendChild(this.cardEl);

    this.overlay.addEventListener('click', (e) => {
      if (e.target === this.overlay) this.close();
    });
    document.body.appendChild(this.overlay);
  }

  public get openState(): boolean {
    return this.isOpen;
  }

  public isActiveMatch(): boolean {
    return this.phase === 'playing';
  }

  private stopTimers(): void {
    if (this.tickInterval !== null) {
      window.clearInterval(this.tickInterval);
      this.tickInterval = null;
    }
    if (this.soloTimer !== null) {
      window.clearTimeout(this.soloTimer);
      this.soloTimer = null;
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
    this.overlay.classList.remove('hidden');
    this.render();
  }

  public close(notify = false): void {
    if (notify && this.startedOnline && this.phase === 'playing') {
      this.hooks.sendPacket({
        game: 'wordchain',
        k: 'exit',
        gameId: this.gameId,
        byName: this.hooks.getLocalName(),
      });
    }
    this.stopTimers();
    this.isOpen = false;
    this.overlay.classList.add('hidden');
  }

  public refreshConnectionState(): void {
    if (this.isOpen) this.render();
  }

  public refreshLanguage(): void {
    if (this.isOpen) this.render();
  }

  public resyncOnReconnect(): void {
    if (!this.startedOnline || !this.gameId || this.phase === 'lobby') {
      this.refreshConnectionState();
      return;
    }
    if (this.hooks.getRole() === 'host') {
      this.hooks.sendPacket({
        game: 'wordchain',
        k: 'sync',
        gameId: this.gameId,
        mode: this.mode,
        stepSeq: this.stepSeq,
        chain: [...this.chain],
        hearts: { ...this.hearts },
        turn: this.turn,
        turnRemainingMs: Math.max(0, this.turnEndsAt - Date.now()),
        winner: this.winner,
      });
    } else {
      this.hooks.sendPacket({ game: 'wordchain', k: 'sync_req', gameId: this.gameId });
    }
  }

  private startTurnTimer(): void {
    if (this.tickInterval !== null) window.clearInterval(this.tickInterval);
    this.turnEndsAt = Date.now() + TURN_MS;
    this.tickInterval = window.setInterval(() => {
      if (this.phase !== 'playing') {
        this.stopTimers();
        return;
      }
      const remMs = Math.max(0, this.turnEndsAt - Date.now());
      const barEl = this.cardEl.querySelector<HTMLElement>('#wc-timer-fill');
      const txtEl = this.cardEl.querySelector<HTMLElement>('#wc-timer-txt');
      if (barEl) barEl.style.width = `${((remMs / TURN_MS) * 100).toFixed(1)}%`;
      if (txtEl) {
        const sec = (remMs / 1000).toFixed(1);
        txtEl.textContent = `${sec}s`;
        txtEl.classList.toggle('urgent', remMs <= 4000);
      }

      // Active turn owner settles their own timeout authoritatively
      if (remMs <= 0 && this.turn === this.getMySlot()) {
        this.applyPenalty(this.getMySlot(), 'timeout', true);
      }
    }, 100);
  }

  private startNewGame(mode: WordChainLangMode): void {
    this.stopTimers();
    const online = this.isOnline();
    this.startedOnline = online;
    this.mode = mode;
    this.gameId = `wc_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    this.phase = 'playing';
    this.stepSeq = 0;
    const seeds = mode === 'zh' ? SEED_WORDS_ZH : SEED_WORDS_ID;
    const seedWord = seeds[Math.floor(Math.random() * seeds.length)];
    this.chain = [{ word: seedWord, by: tx('起始词', 'Kata Awal'), slot: 'seed' }];
    this.hearts = { host: INITIAL_HEARTS, guest: INITIAL_HEARTS };
    this.turn = this.getMySlot();
    this.winner = null;
    this.warningText = '';

    this.hooks.onPlayPop(640);
    if (online) {
      this.hooks.sendPacket({
        game: 'wordchain',
        k: 'start',
        gameId: this.gameId,
        mode,
        firstTurn: this.turn,
        seedWord,
        starterName: this.hooks.getLocalName(),
      });
      this.hooks.onSystemChat(
        `🔤 ${this.hooks.getLocalName()} 发起了「尾字接龙（${mode === 'zh' ? '中文' : 'Bahasa Indonesia'}）」，起始词：${seedWord}！`
      );
    }
    this.startTurnTimer();
    this.render();
  }

  private getExpectedStart(): string {
    const last = this.chain[this.chain.length - 1];
    return last ? getTailChar(last.word, this.mode) : '';
  }

  private isDuplicate(cleaned: string): boolean {
    return this.chain.some((e) => cleanWord(e.word, this.mode) === cleaned);
  }

  private submitLocalWord(rawInput: string): void {
    const mySlot = this.getMySlot();
    if (this.phase !== 'playing' || this.turn !== mySlot) return;
    const cleaned = cleanWord(rawInput, this.mode);
    const need = this.getExpectedStart();

    if (this.mode === 'zh') {
      if (cleaned.length < 2 || cleaned.length > 8 || !/[\u4e00-\u9fff]/.test(cleaned)) {
        this.warningText = tx('请输入 2～8 个字的中文词语！(-1 ❤️)', 'Masukkan kata Mandarin 2~8 huruf! (-1 ❤️)');
        this.applyPenalty(mySlot, 'invalid', true);
        return;
      }
    } else {
      if (cleaned.length < 2 || cleaned.length > 24 || !/^[a-z]+$/.test(cleaned)) {
        this.warningText = tx('请输入有效的印尼语单词（2~24 字母）！(-1 ❤️)', 'Masukkan kata Bahasa Indonesia valid (2~24 huruf)! (-1 ❤️)');
        this.applyPenalty(mySlot, 'invalid', true);
        return;
      }
    }

    if (need && cleaned[0] !== need) {
      this.warningText = `${PARTY_TEXT.wcWrongStart(this.mode === 'id' ? need.toUpperCase() : need)} (-1 ❤️)`;
      this.applyPenalty(mySlot, 'invalid', true);
      return;
    }

    if (this.isDuplicate(cleaned)) {
      this.warningText = `${PARTY_TEXT.wcDupErr()} (-1 ❤️)`;
      this.applyPenalty(mySlot, 'invalid', true);
      return;
    }

    const nextTurn: PartySlot = mySlot === 'host' ? 'guest' : 'host';
    const nextSeq = this.stepSeq + 1;
    this.warningText = '';
    this.acceptWord(mySlot, cleaned, nextTurn, nextSeq, this.hooks.getLocalName(), true);
  }

  private acceptWord(
    slot: PartySlot,
    word: string,
    nextTurn: PartySlot,
    stepSeq: number,
    senderName: string,
    broadcast: boolean
  ): void {
    if (stepSeq <= this.stepSeq) return;
    this.stepSeq = stepSeq;
    this.chain.push({ word, by: senderName, slot });
    this.turn = nextTurn;
    this.warningText = '';
    this.hooks.onPlayComboChord(Math.min(4, 1 + (this.chain.length % 4)));

    if (broadcast && this.startedOnline) {
      this.hooks.sendPacket({
        game: 'wordchain',
        k: 'submit',
        gameId: this.gameId,
        stepSeq,
        slot,
        word,
        nextTurn,
        senderName,
      });
    }

    this.startTurnTimer();
    this.render();
    this.maybeTriggerSoloBot();
  }

  private applyPenalty(slot: PartySlot, reason: 'timeout' | 'invalid', broadcast: boolean): void {
    if (this.phase !== 'playing') return;
    const nextSeq = this.stepSeq + 1;
    const heartsLeft = Math.max(0, this.hearts[slot] - 1);
    const other: PartySlot = slot === 'host' ? 'guest' : 'host';
    const winner: PartySlot | null = heartsLeft <= 0 ? other : null;
    const nextTurn: PartySlot = winner ? other : reason === 'timeout' ? other : slot;

    if (broadcast && this.startedOnline) {
      this.hooks.sendPacket({
        game: 'wordchain',
        k: 'penalty',
        gameId: this.gameId,
        stepSeq: nextSeq,
        slot,
        reason,
        heartsLeft,
        nextTurn,
        winner,
        senderName: this.getSlotName(slot),
      });
    }
    this.applyPenaltyState(slot, reason, heartsLeft, nextTurn, winner, nextSeq, this.getSlotName(slot));
  }

  private applyPenaltyState(
    slot: PartySlot,
    reason: 'timeout' | 'invalid',
    heartsLeft: number,
    nextTurn: PartySlot,
    winner: PartySlot | null,
    stepSeq: number,
    senderName: string
  ): void {
    if (stepSeq <= this.stepSeq) return;
    this.stepSeq = stepSeq;
    this.hearts[slot] = heartsLeft;
    this.hooks.onPlayLowThud();

    if (reason === 'timeout') {
      this.warningText = PARTY_TEXT.wcTimeout(senderName);
    }

    if (winner) {
      this.winner = winner;
      this.phase = 'finished';
      this.stopTimers();
      this.hooks.onPlayCelebration();
      this.hooks.onCelebrationBurst();
      this.hooks.onSystemChat(
        `🏆 ${this.getSlotName(winner)} 赢得「尾字接龙」胜利！（共接龙 ${this.chain.length - 1} 词）`,
        true
      );
      this.render();
      return;
    }

    this.turn = nextTurn;
    this.startTurnTimer();
    this.render();
    this.maybeTriggerSoloBot();
  }

  private maybeTriggerSoloBot(): void {
    if (this.startedOnline || this.phase !== 'playing' || this.turn === this.getMySlot()) return;
    if (this.soloTimer !== null) window.clearTimeout(this.soloTimer);
    this.soloTimer = window.setTimeout(() => {
      this.soloTimer = null;
      if (this.startedOnline || this.phase !== 'playing' || this.turn === this.getMySlot()) return;
      const need = this.getExpectedStart();
      const pool = this.mode === 'zh' ? SOLO_BOT_ZH : SOLO_BOT_ID;
      const candidate = pool.find((w) => {
        const c = cleanWord(w, this.mode);
        return c.startsWith(need) && !this.isDuplicate(c);
      });
      if (candidate) {
        this.acceptWord(this.turn, cleanWord(candidate, this.mode), this.getMySlot(), this.stepSeq + 1, this.getSlotName(this.turn), false);
      } else {
        this.applyPenalty(this.turn, 'timeout', false);
      }
    }, 1500);
  }

  public handleMessage(msg: Extract<PartyGameMsg, { game: 'wordchain' }>): void {
    switch (msg.k) {
      case 'start': {
        this.stopTimers();
        this.startedOnline = true;
        this.gameId = msg.gameId;
        this.mode = msg.mode;
        this.phase = 'playing';
        this.stepSeq = 0;
        this.chain = [{ word: msg.seedWord, by: tx('起始词', 'Kata Awal'), slot: 'seed' }];
        this.hearts = { host: INITIAL_HEARTS, guest: INITIAL_HEARTS };
        this.turn = msg.firstTurn;
        this.winner = null;
        this.warningText = '';
        this.open();
        this.startTurnTimer();
        this.hooks.onPlayPop(680);
        this.hooks.onToast(`🔤 ${msg.starterName} 邀请你来玩「尾字接龙」！`);
        break;
      }
      case 'submit': {
        if (msg.gameId !== this.gameId) return;
        this.acceptWord(msg.slot, msg.word, msg.nextTurn, msg.stepSeq, msg.senderName, false);
        break;
      }
      case 'penalty': {
        if (msg.gameId !== this.gameId) return;
        this.applyPenaltyState(
          msg.slot,
          msg.reason,
          msg.heartsLeft,
          msg.nextTurn,
          msg.winner,
          msg.stepSeq,
          msg.senderName
        );
        break;
      }
      case 'sync': {
        if (msg.gameId !== this.gameId || msg.stepSeq < this.stepSeq) return;
        this.mode = msg.mode;
        this.stepSeq = msg.stepSeq;
        this.chain = [...msg.chain];
        this.hearts = { ...msg.hearts };
        this.turn = msg.turn;
        this.winner = msg.winner;
        this.phase = msg.winner ? 'finished' : 'playing';
        if (this.phase === 'playing') {
          this.startTurnTimer();
          this.turnEndsAt = Date.now() + Math.max(1000, msg.turnRemainingMs);
        } else {
          this.stopTimers();
        }
        this.render();
        break;
      }
      case 'sync_req': {
        if (msg.gameId !== this.gameId) return;
        this.hooks.sendPacket({
          game: 'wordchain',
          k: 'sync',
          gameId: this.gameId,
          mode: this.mode,
          stepSeq: this.stepSeq,
          chain: [...this.chain],
          hearts: { ...this.hearts },
          turn: this.turn,
          turnRemainingMs: Math.max(0, this.turnEndsAt - Date.now()),
          winner: this.winner,
        });
        break;
      }
      case 'exit': {
        if (msg.gameId && msg.gameId !== this.gameId) return;
        this.hooks.onToast(`🔤 ${msg.byName} 退出了尾字接龙`);
        if (this.phase === 'playing') {
          this.stopTimers();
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

  private renderHearts(n: number): string {
    return '❤️'.repeat(Math.max(0, n)) + '🤍'.repeat(Math.max(0, INITIAL_HEARTS - n));
  }

  private render(): void {
    const mySlot = this.getMySlot();
    const isMyTurn = this.phase === 'playing' && this.turn === mySlot;
    const need = this.getExpectedStart();

    if (this.phase === 'lobby') {
      this.cardEl.innerHTML = `
        <div class="modal-header">
          <h3>${PARTY_TEXT.wcTitle()}</h3>
          <button type="button" class="icon-close-btn" data-wc-close>✕</button>
        </div>
        <div class="pg-sub-row">${this.renderStatusTag()}</div>
        <p class="modal-desc">${PARTY_TEXT.wcSub()}</p>
        <div class="pg-lobby-box">
          <div class="pg-option-row">
            <button type="button" class="pg-choice-pill ${this.mode === 'zh' ? 'active' : ''}" data-wc-mode="zh">${PARTY_TEXT.wcModeZh()}</button>
            <button type="button" class="pg-choice-pill ${this.mode === 'id' ? 'active' : ''}" data-wc-mode="id">${PARTY_TEXT.wcModeId()}</button>
          </div>
          <div class="pg-rule-note">
            ${
              this.mode === 'zh'
                ? tx('示例：苹果 → 果汁 → 汁水（按末尾汉字续接，12s 限时，不可重复）', 'Contoh: 苹果 → 果汁 → 汁水 (12 detik, tanpa ulang)')
                : tx('示例：kopi → ikan → nasi（按最后一个字母续接，12s 限时，不可重复）', 'Contoh: kopi → ikan → nasi (sambung huruf terakhir, 12 detik)')
            }
          </div>
          <button type="button" class="btn-primary full-w" id="wc-start-btn">${PARTY_TEXT.startMatch()}</button>
        </div>
      `;
    } else {
      const chainHtml = this.chain
        .slice(-14)
        .map((c, idx, arr) => {
          const isLatest = idx === arr.length - 1;
          const tail = getTailChar(c.word, this.mode);
          const body = c.word.slice(0, -1);
          const disp = isLatest
            ? `${this.esc(body)}<mark class="wc-tail-mark">${this.esc(this.mode === 'id' ? tail.toUpperCase() : tail)}</mark>`
            : this.esc(c.word);
          return `<span class="wc-chip ${c.slot}${isLatest ? ' latest' : ''}">${disp}</span>`;
        })
        .join('<span class="wc-arrow">→</span>');

      const resultHtml =
        this.phase === 'finished' && this.winner
          ? `
            <div class="pg-result-banner">
              <div class="pg-result-title">${this.winner === mySlot ? PARTY_TEXT.youWin() : PARTY_TEXT.partnerWin(this.getSlotName(this.winner))}</div>
              <div class="pg-rule-note">${tx(`本局累计接龙 ${Math.max(0, this.chain.length - 1)} 个词语！`, `Total ${Math.max(0, this.chain.length - 1)} kata tersambung!`)}</div>
              <div class="pg-result-actions">
                <button type="button" class="btn-primary" id="wc-rematch">${PARTY_TEXT.playAgain()}</button>
                <button type="button" class="btn-secondary" data-wc-exit>${PARTY_TEXT.exitGame()}</button>
              </div>
            </div>
          `
          : '';

      this.cardEl.innerHTML = `
        <div class="modal-header">
          <h3>${PARTY_TEXT.wcTitle()} · ${this.mode === 'zh' ? '🇨🇳 中文' : '🇮🇩 ID'}</h3>
          <button type="button" class="icon-close-btn" data-wc-exit>✕</button>
        </div>
        <div class="pg-sub-row">${this.renderStatusTag()}</div>

        <div class="wc-players-bar">
          <div class="wc-player-card ${this.turn === 'host' && this.phase === 'playing' ? 'active' : ''}">
            <div class="wc-p-name">${this.esc(this.getSlotName('host'))}</div>
            <div class="wc-p-hearts">${this.renderHearts(this.hearts.host)}</div>
          </div>
          <div class="wc-player-card ${this.turn === 'guest' && this.phase === 'playing' ? 'active' : ''}">
            <div class="wc-p-name">${this.esc(this.getSlotName('guest'))}</div>
            <div class="wc-p-hearts">${this.renderHearts(this.hearts.guest)}</div>
          </div>
        </div>

        ${
          this.phase === 'playing'
            ? `
          <div class="wc-timer-wrap">
            <div class="wc-timer-track"><div class="wc-timer-fill" id="wc-timer-fill" style="width:100%"></div></div>
            <span class="wc-timer-txt" id="wc-timer-txt">12.0s</span>
          </div>
        `
            : ''
        }

        <div class="wc-chain-box" id="wc-chain-box">${chainHtml}</div>

        ${this.warningText ? `<div class="wc-warn-line">${this.esc(this.warningText)}</div>` : ''}

        ${
          this.phase === 'playing'
            ? `
          <div class="wc-prompt-banner ${isMyTurn ? 'mine' : ''}">
            ${
              isMyTurn
                ? this.mode === 'zh'
                  ? PARTY_TEXT.wcNeedStartZh(need)
                  : PARTY_TEXT.wcNeedStartId(need)
                : PARTY_TEXT.waitingPartner()
            }
          </div>
          <form class="wc-input-row" id="wc-form">
            <input
              type="text"
              id="wc-input"
              autocomplete="off"
              maxlength="${this.mode === 'zh' ? 8 : 24}"
              placeholder="${this.mode === 'zh' ? PARTY_TEXT.wcPlaceholderZh() : PARTY_TEXT.wcPlaceholderId()}"
              ${!isMyTurn ? 'disabled' : ''}
            />
            <button type="submit" class="btn-primary" ${!isMyTurn ? 'disabled' : ''}>${PARTY_TEXT.wcSubmit()}</button>
          </form>
        `
            : resultHtml
        }
      `;

      const chainBox = this.cardEl.querySelector<HTMLElement>('#wc-chain-box');
      if (chainBox) chainBox.scrollTop = chainBox.scrollHeight;
      if (isMyTurn) {
        const inp = this.cardEl.querySelector<HTMLInputElement>('#wc-input');
        inp?.focus();
      }
    }

    this.cardEl.querySelector('[data-wc-close]')?.addEventListener('click', () => this.close(false));
    this.cardEl.querySelectorAll('[data-wc-exit]').forEach((el) =>
      el.addEventListener('click', () => this.close(true))
    );
    this.cardEl.querySelectorAll<HTMLButtonElement>('[data-wc-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.mode = btn.dataset.wcMode === 'id' ? 'id' : 'zh';
        this.hooks.onPlayPop(540);
        this.render();
      });
    });
    this.cardEl.querySelector('#wc-start-btn')?.addEventListener('click', () => this.startNewGame(this.mode));
    this.cardEl.querySelector('#wc-rematch')?.addEventListener('click', () => this.startNewGame(this.mode));
    this.cardEl.querySelector('#wc-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const inp = this.cardEl.querySelector<HTMLInputElement>('#wc-input');
      if (!inp) return;
      const val = inp.value;
      inp.value = '';
      this.submitLocalWord(val);
    });
  }

  private esc(s: string): string {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
}
