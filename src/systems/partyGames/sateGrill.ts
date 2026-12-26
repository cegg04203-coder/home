import { PARTY_TEXT, tx } from '../../i18n';
import type { PartyGameHooks, PartyGameMsg, PartySlot } from './types';

type SkewerStage = 'raw' | 'warming' | 'golden' | 'burnt';

interface SkewerSlot {
  id: number;
  progress: number; // 0..100
  speed: number; // % per second
  kind: 'chicken' | 'beef' | 'lamb' | 'shrimp';
  flash: '' | 'good' | 'early' | 'burnt';
  flashUntil: number;
}

const SKEWER_ICONS: Record<SkewerSlot['kind'], string> = {
  chicken: '🍗',
  beef: '🥩',
  lamb: '🍢',
  shrimp: '🦐',
};

const DURATION_SEC = 30;

function getStage(progress: number): SkewerStage {
  if (progress < 32) return 'raw';
  if (progress < 58) return 'warming';
  if (progress < 82) return 'golden';
  return 'burnt';
}

function createSkewer(id: number, stagger = 0): SkewerSlot {
  const kinds: SkewerSlot['kind'][] = ['chicken', 'beef', 'lamb', 'shrimp'];
  return {
    id,
    progress: stagger,
    speed: 14 + Math.random() * 11, // ~4–7s full cycle
    kind: kinds[Math.floor(Math.random() * kinds.length)],
    flash: '',
    flashUntil: 0,
  };
}

export class SateGrillGame {
  private hooks: PartyGameHooks;
  private overlay: HTMLDivElement;
  private cardEl: HTMLDivElement;
  private isOpen = false;

  private gameId = '';
  private startedOnline = false;
  private phase: 'lobby' | 'playing' | 'finished' = 'lobby';
  private timeLeftMs = DURATION_SEC * 1000;
  private skewers: SkewerSlot[] = [];

  private myScore = 0;
  private myPerfects = 0;
  private myBurnt = 0;
  private myCombo = 0;

  private partnerScore = 0;
  private partnerPerfects = 0;
  private partnerBurnt = 0;
  private partnerFinished = false;

  private rafId: number | null = null;
  private lastTickTs = 0;
  private lastScoreSyncAt = 0;

  constructor(hooks: PartyGameHooks) {
    this.hooks = hooks;
    this.overlay = document.createElement('div');
    this.overlay.className = 'modal-overlay hidden';
    this.overlay.id = 'party-sate-modal';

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

  private stopLoop(): void {
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private getMySlot(): PartySlot {
    return this.hooks.getRole() === 'guest' ? 'guest' : 'host';
  }

  private isOnline(): boolean {
    return this.hooks.isConnected() && this.hooks.getRole() !== 'solo';
  }

  public open(): void {
    this.isOpen = true;
    this.overlay.classList.remove('hidden');
    this.renderStaticShell();
  }

  public close(notify = false): void {
    if (notify && this.startedOnline && this.phase === 'playing') {
      this.hooks.sendPacket({
        game: 'sate',
        k: 'exit',
        gameId: this.gameId,
        byName: this.hooks.getLocalName(),
      });
    }
    this.stopLoop();
    this.isOpen = false;
    this.overlay.classList.add('hidden');
  }

  public refreshConnectionState(): void {
    if (this.isOpen && this.phase !== 'playing') this.renderStaticShell();
  }

  public refreshLanguage(): void {
    if (this.isOpen && this.phase !== 'playing') this.renderStaticShell();
  }

  public resyncOnReconnect(): void {
    if (!this.startedOnline || !this.gameId) return;
    if (this.phase === 'playing') {
      this.sendLiveScore(true);
    } else if (this.phase === 'finished') {
      this.hooks.sendPacket({
        game: 'sate',
        k: 'finish',
        gameId: this.gameId,
        slot: this.getMySlot(),
        score: this.myScore,
        perfects: this.myPerfects,
        burnt: this.myBurnt,
        senderName: this.hooks.getLocalName(),
      });
    }
  }

  private startNewGame(remoteStart?: { gameId: string }): void {
    this.stopLoop();
    const online = remoteStart ? true : this.isOnline();
    this.startedOnline = online;
    this.gameId = remoteStart?.gameId ?? `st_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`;
    this.phase = 'playing';
    this.timeLeftMs = DURATION_SEC * 1000;
    this.myScore = 0;
    this.myPerfects = 0;
    this.myBurnt = 0;
    this.myCombo = 0;
    this.partnerScore = 0;
    this.partnerPerfects = 0;
    this.partnerBurnt = 0;
    this.partnerFinished = false;
    this.skewers = [
      createSkewer(0, 6),
      createSkewer(1, 22),
      createSkewer(2, 38),
      createSkewer(3, 14),
    ];

    this.hooks.onPlayPop(680);
    if (!remoteStart && online) {
      this.hooks.sendPacket({
        game: 'sate',
        k: 'start',
        gameId: this.gameId,
        startedAt: Date.now(),
        durationSec: DURATION_SEC,
        starterName: this.hooks.getLocalName(),
      });
      this.hooks.onSystemChat(`🔥 ${this.hooks.getLocalName()} 在庭院开火发起「烤沙爹节奏战（30s）」！`);
    }

    this.renderStaticShell();
    this.lastTickTs = performance.now();
    this.lastScoreSyncAt = 0;
    this.rafId = window.requestAnimationFrame((ts) => this.loop(ts));
  }

  private sendLiveScore(force = false): void {
    if (!this.startedOnline) return;
    const now = performance.now();
    if (!force && now - this.lastScoreSyncAt < 350) return;
    this.lastScoreSyncAt = now;
    this.hooks.sendPacket({
      game: 'sate',
      k: 'score',
      gameId: this.gameId,
      slot: this.getMySlot(),
      score: this.myScore,
      perfects: this.myPerfects,
      burnt: this.myBurnt,
      combo: this.myCombo,
      senderName: this.hooks.getLocalName(),
    });
  }

  private tapSkewer(index: number): void {
    if (this.phase !== 'playing') return;
    const sk = this.skewers[index];
    if (!sk) return;
    const stage = getStage(sk.progress);
    const now = performance.now();

    let floatText = '';
    let floatCls = '';
    if (stage === 'golden') {
      this.myScore += 2;
      this.myPerfects += 1;
      this.myCombo += 1;
      floatText = this.myCombo >= 3 ? `+2 🥜 ×${this.myCombo}!` : '+2 ✨ 完美!';
      floatCls = 'good';
      this.hooks.onPlayComboChord(Math.min(5, this.myCombo));
    } else if (stage === 'burnt') {
      this.myScore = Math.max(0, this.myScore - 1);
      this.myBurnt += 1;
      this.myCombo = 0;
      floatText = '💀 烤糊 -1';
      floatCls = 'burnt';
      this.hooks.onPlayLowThud();
    } else {
      // Raw / warming -> +0, reset combo, slight -1s time penalty
      this.myCombo = 0;
      this.timeLeftMs = Math.max(0, this.timeLeftMs - 1000);
      floatText = tx('夹生 +0 (-1s)', 'Mentah -1d');
      floatCls = 'early';
      this.hooks.onPlayLowThud();
    }

    this.spawnFloatingPop(index, floatText, floatCls);
    // Replace skewer with fresh raw one
    const fresh = createSkewer(index, 0);
    fresh.flash = floatCls as SkewerSlot['flash'];
    fresh.flashUntil = now + 260;
    this.skewers[index] = fresh;

    this.sendLiveScore(true);
    this.updateDynamicDom(now);
  }

  private spawnFloatingPop(slotIdx: number, text: string, cls: string): void {
    const slotEl = this.cardEl.querySelector<HTMLElement>(`[data-sate-slot="${slotIdx}"]`);
    if (!slotEl) return;
    const pop = document.createElement('span');
    pop.className = `sate-float-pop ${cls}`;
    pop.textContent = text;
    slotEl.appendChild(pop);
    window.setTimeout(() => pop.remove(), 680);
  }

  private loop(now: number): void {
    if (this.phase !== 'playing') {
      this.rafId = null;
      return;
    }
    const dt = Math.min(0.08, (now - this.lastTickTs) / 1000);
    this.lastTickTs = now;

    this.timeLeftMs = Math.max(0, this.timeLeftMs - dt * 1000);

    for (let i = 0; i < this.skewers.length; i++) {
      const sk = this.skewers[i];
      sk.progress += sk.speed * dt;
      if (sk.progress >= 100) {
        // Left to burn completely -> auto-discard with burnt penalty
        this.myScore = Math.max(0, this.myScore - 1);
        this.myBurnt += 1;
        this.myCombo = 0;
        this.hooks.onPlayLowThud();
        this.spawnFloatingPop(i, '🔥 烧焦 -1', 'burnt');
        this.skewers[i] = createSkewer(i, 0);
        this.sendLiveScore(false);
      }
    }

    this.updateDynamicDom(now);

    if (this.timeLeftMs <= 0) {
      this.finishLocalRun();
      return;
    }
    this.rafId = window.requestAnimationFrame((ts) => this.loop(ts));
  }

  private finishLocalRun(): void {
    this.stopLoop();
    this.phase = 'finished';
    this.hooks.onPlayCelebration();
    if (this.myScore >= 14) this.hooks.onCelebrationBurst();
    if (this.startedOnline) {
      this.hooks.sendPacket({
        game: 'sate',
        k: 'finish',
        gameId: this.gameId,
        slot: this.getMySlot(),
        score: this.myScore,
        perfects: this.myPerfects,
        burnt: this.myBurnt,
        senderName: this.hooks.getLocalName(),
      });
    }
    this.renderStaticShell();
  }

  private updateDynamicDom(now: number): void {
    const timerEl = this.cardEl.querySelector<HTMLElement>('#sate-timer-val');
    if (timerEl) {
      const sec = Math.ceil(this.timeLeftMs / 1000);
      timerEl.textContent = `${sec}s`;
      timerEl.classList.toggle('urgent', sec <= 7);
    }
    const myScEl = this.cardEl.querySelector<HTMLElement>('#sate-my-score');
    if (myScEl) myScEl.textContent = String(this.myScore);
    const pScEl = this.cardEl.querySelector<HTMLElement>('#sate-partner-score');
    if (pScEl) pScEl.textContent = String(this.partnerScore);
    const comboEl = this.cardEl.querySelector<HTMLElement>('#sate-combo-badge');
    if (comboEl) {
      comboEl.textContent = this.myCombo >= 2 ? `🔥 Combo ×${this.myCombo}` : '';
      comboEl.classList.toggle('hidden', this.myCombo < 2);
    }

    for (let i = 0; i < this.skewers.length; i++) {
      const sk = this.skewers[i];
      const slotEl = this.cardEl.querySelector<HTMLElement>(`[data-sate-slot="${i}"]`);
      if (!slotEl) continue;
      const stage = getStage(sk.progress);
      slotEl.dataset.stage = stage;
      slotEl.classList.toggle('flash-good', sk.flash === 'good' && now < sk.flashUntil);
      slotEl.classList.toggle('flash-bad', (sk.flash === 'burnt' || sk.flash === 'early') && now < sk.flashUntil);

      const iconEl = slotEl.querySelector<HTMLElement>('.sate-meat-icon');
      if (iconEl) iconEl.textContent = SKEWER_ICONS[sk.kind];
      const barEl = slotEl.querySelector<HTMLElement>('.sate-meter-fill');
      if (barEl) barEl.style.width = `${Math.min(100, sk.progress).toFixed(1)}%`;
      const lblEl = slotEl.querySelector<HTMLElement>('.sate-stage-lbl');
      if (lblEl) {
        lblEl.textContent =
          stage === 'golden'
            ? PARTY_TEXT.sateStageGolden()
            : stage === 'burnt'
              ? PARTY_TEXT.sateStageBurnt()
              : stage === 'warming'
                ? PARTY_TEXT.sateStageWarm()
                : PARTY_TEXT.sateStageRaw();
      }
    }
  }

  public handleMessage(msg: Extract<PartyGameMsg, { game: 'sate' }>): void {
    switch (msg.k) {
      case 'start': {
        this.open();
        this.startNewGame({ gameId: msg.gameId });
        this.hooks.onToast(`🔥 ${msg.starterName} 邀请你一起庭院烤沙爹！30 秒开烤！`);
        break;
      }
      case 'score': {
        if (msg.gameId !== this.gameId || msg.slot === this.getMySlot()) return;
        this.partnerScore = msg.score;
        this.partnerPerfects = msg.perfects;
        this.partnerBurnt = msg.burnt;
        const pScEl = this.cardEl.querySelector<HTMLElement>('#sate-partner-score');
        if (pScEl) pScEl.textContent = String(this.partnerScore);
        break;
      }
      case 'finish': {
        if (msg.gameId !== this.gameId || msg.slot === this.getMySlot()) return;
        this.partnerScore = msg.score;
        this.partnerPerfects = msg.perfects;
        this.partnerBurnt = msg.burnt;
        this.partnerFinished = true;
        if (this.phase === 'finished') this.renderStaticShell();
        break;
      }
      case 'sync_req': {
        if (msg.gameId !== this.gameId) return;
        this.sendLiveScore(true);
        break;
      }
      case 'exit': {
        if (msg.gameId && msg.gameId !== this.gameId) return;
        this.hooks.onToast(`🔥 ${msg.byName} 退出了庭院烤沙爹`);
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

  private renderStaticShell(): void {
    const myName = this.hooks.getLocalName();
    const partnerName = this.hooks.getPartnerName();

    if (this.phase === 'lobby') {
      this.cardEl.innerHTML = `
        <div class="modal-header">
          <h3>${PARTY_TEXT.sateTitle()}</h3>
          <button type="button" class="icon-close-btn" data-sate-close>✕</button>
        </div>
        <div class="pg-sub-row">${this.renderStatusTag()}</div>
        <p class="modal-desc">${PARTY_TEXT.sateSub()}</p>
        <div class="pg-lobby-box">
          <div class="pg-legend-row">
            <span>🩷 ${tx('生肉/微熟：+0 (-1s)', 'Mentah: +0 (-1d)')}</span>
            <span>✨ ${tx('金黄完美：+2 刷花生酱', 'Kuning Emas: +2')}</span>
            <span>💀 ${tx('烤糊：-1', 'Gosong: -1')}</span>
          </div>
          <button type="button" class="btn-primary full-w" id="sate-start-btn">${PARTY_TEXT.sateStartBtn()}</button>
        </div>
      `;
    } else if (this.phase === 'finished') {
      let headline = tx(`🍢 本轮烤沙爹得分：${this.myScore} 分！`, `🍢 Skor Bakar Sate: ${this.myScore} poin!`);
      if (this.startedOnline) {
        if (this.myScore > this.partnerScore) headline = PARTY_TEXT.youWin();
        else if (this.myScore < this.partnerScore) headline = PARTY_TEXT.partnerWin(partnerName);
        else headline = PARTY_TEXT.drawTitle();
      }
      this.cardEl.innerHTML = `
        <div class="modal-header">
          <h3>${PARTY_TEXT.sateTitle()}</h3>
          <button type="button" class="icon-close-btn" data-sate-exit>✕</button>
        </div>
        <div class="pg-result-banner" style="margin-top:4px;">
          <div class="pg-result-title">${headline}</div>
          <div class="sate-final-grid">
            <div class="sate-final-col">
              <div class="sate-final-name">🔥 ${this.esc(myName)}</div>
              <div class="sate-final-num">${this.myScore}</div>
              <small>✨ ${tx('金黄完美', 'Sempurna')} ${this.myPerfects} · 💀 ${tx('烤糊', 'Gosong')} ${this.myBurnt}</small>
            </div>
            ${
              this.startedOnline
                ? `
              <div class="sate-final-col">
                <div class="sate-final-name">🍢 ${this.esc(partnerName)}</div>
                <div class="sate-final-num">${this.partnerScore}</div>
                <small>${this.partnerFinished ? `✨ ${this.partnerPerfects} · 💀 ${this.partnerBurnt}` : tx('等待结算同步…', 'Menyinkronkan…')}</small>
              </div>
            `
                : ''
            }
          </div>
          <div class="pg-result-actions">
            <button type="button" class="btn-primary" id="sate-rematch">${PARTY_TEXT.playAgain()}</button>
            <button type="button" class="btn-secondary" data-sate-exit>${PARTY_TEXT.exitGame()}</button>
          </div>
        </div>
      `;
    } else {
      const slotsHtml = this.skewers
        .map(
          (sk, idx) => `
          <button type="button" class="sate-skewer-slot" data-sate-slot="${idx}" data-stage="raw">
            <div class="sate-stick">
              <span class="sate-meat-icon">${SKEWER_ICONS[sk.kind]}</span>
              <span class="sate-meat-dots"><i></i><i></i><i></i></span>
            </div>
            <div class="sate-meter-track">
              <div class="sate-meter-gold-zone"></div>
              <div class="sate-meter-fill" style="width:${sk.progress}%"></div>
            </div>
            <div class="sate-stage-lbl">${PARTY_TEXT.sateStageRaw()}</div>
          </button>
        `
        )
        .join('');

      this.cardEl.innerHTML = `
        <div class="modal-header">
          <h3>${PARTY_TEXT.sateTitle()}</h3>
          <button type="button" class="icon-close-btn" data-sate-exit>✕</button>
        </div>
        <div class="sate-hud-bar">
          <div class="sate-score-pill mine">🔥 ${this.esc(myName)}：<strong id="sate-my-score">${this.myScore}</strong></div>
          <div class="sate-timer-pill" id="sate-timer-val">${Math.ceil(this.timeLeftMs / 1000)}s</div>
          ${
            this.startedOnline
              ? `<div class="sate-score-pill partner">🍢 ${this.esc(partnerName)}：<strong id="sate-partner-score">${this.partnerScore}</strong></div>`
              : `<div class="sate-score-pill solo">🥜 ${tx('刷花生酱', 'Saus Kacang')}</div>`
          }
        </div>
        <div class="sate-combo-row">
          <span class="sate-combo-badge hidden" id="sate-combo-badge"></span>
        </div>
        <div class="sate-grill-bed">
          <div class="sate-grid">${slotsHtml}</div>
          <div class="sate-coals"><span>🔥</span><span>🪵</span><span>🔥</span><span>🪵</span><span>🔥</span></div>
        </div>
        <div class="pg-rule-note" style="margin-top:8px;">
          ${tx('👆 盯着进度条进入金黄区瞬间点击肉串翻面收串刷花生酱！', '👆 Ketuk sate tepat saat masuk zona kuning keemasan untuk +2 poin!')}
        </div>
      `;
    }

    this.cardEl.querySelector('[data-sate-close]')?.addEventListener('click', () => this.close(false));
    this.cardEl.querySelectorAll('[data-sate-exit]').forEach((el) =>
      el.addEventListener('click', () => this.close(true))
    );
    this.cardEl.querySelector('#sate-start-btn')?.addEventListener('click', () => this.startNewGame());
    this.cardEl.querySelector('#sate-rematch')?.addEventListener('click', () => this.startNewGame());
    this.cardEl.querySelectorAll<HTMLButtonElement>('[data-sate-slot]').forEach((btn) => {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.tapSkewer(Number(btn.dataset.sateSlot));
      });
    });
  }

  private esc(s: string): string {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
}
