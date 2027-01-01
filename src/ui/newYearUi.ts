import { tx } from '../i18n';
import {
  drawRandomFortune,
  type BeijingCountdown,
  type NewYearFortune,
  type NewYearMode,
  type NewYearWish,
} from '../systems/newYear';

export interface NewYearUiCallbacks {
  getMode: () => NewYearMode;
  isActive: () => boolean;
  getPlayerName: () => string;
  getWishes: () => NewYearWish[];
  onSetMode: (mode: NewYearMode) => void;
  onStartSim10s: () => void;
  onLaunchFirework: () => void;
  onReplayMidnightShow: () => void;
  onCheers: () => void;
  onAddWish: (text: string) => void;
  onToggleLikeWish: (wishId: string) => void;
  onFortuneShakeSfx: () => void;
  onShareFortuneBubble: (text: string) => void;
}

type ActiveNyModal = 'none' | 'hub' | 'wish_jar' | 'fortune_tube';

export class VillaNewYearUi {
  private cb: NewYearUiCallbacks;
  private countdownPill: HTMLButtonElement;
  private cheersEmoteBtn: HTMLButtonElement | null = null;
  private overlay: HTMLDivElement;
  private card: HTMLDivElement;
  private celebrationCard: HTMLDivElement;
  private activeModal: ActiveNyModal = 'none';
  private currentFortune: NewYearFortune | null = null;
  private shaking = false;
  private lastCountdown: BeijingCountdown | null = null;

  constructor(hudRoot: HTMLElement, cb: NewYearUiCallbacks) {
    this.cb = cb;

    // 1. Lightweight top Beijing countdown capsule inside #hud-root (hides automatically in scenic HUD mode)
    this.countdownPill = document.createElement('button');
    this.countdownPill.type = 'button';
    this.countdownPill.id = 'ny-countdown-pill';
    this.countdownPill.className = 'ny-countdown-pill hidden';
    this.countdownPill.title = tx(
      '点击打开 2027 元旦活动面板（许愿瓶 / 签筒 / 干杯 / 10秒预览）',
      'Ketuk untuk panel Tahun Baru 2027 (Harapan / Ramalan / Bersulang / Preview)'
    );
    this.countdownPill.addEventListener('click', () => this.openHub());
    hudRoot.appendChild(this.countdownPill);

    // 2. Quick 「🥂 干杯 / Bersulang」 button inside the emote bar when New Year theme is active
    const emoteBar = hudRoot.querySelector('#emote-bar');
    if (emoteBar) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'emote-btn ny-cheers-emote-btn hidden';
      btn.id = 'ny-cheers-emote-btn';
      btn.textContent = '🥂';
      btn.title = tx('干杯！', 'Bersulang!');
      btn.addEventListener('click', () => this.cb.onCheers());
      emoteBar.appendChild(btn);
      this.cheersEmoteBtn = btn;
    }

    // 3. Modal overlay for Wish Jar / Fortune Tube / New Year Hub
    this.overlay = document.createElement('div');
    this.overlay.className = 'modal-overlay hidden';
    this.overlay.id = 'ny-modal-overlay';
    this.card = document.createElement('div');
    this.card.className = 'modal-card ny-modal-card';
    this.overlay.appendChild(this.card);
    this.overlay.addEventListener('click', (e) => {
      if (e.target === this.overlay) this.closeModal();
    });
    document.body.appendChild(this.overlay);

    // 4. Floating Midnight Celebration Card ("2027 元旦快乐！/ Selamat Tahun Baru!")
    this.celebrationCard = document.createElement('div');
    this.celebrationCard.className = 'ny-celebration-card hidden';
    this.celebrationCard.id = 'ny-celebration-card';
    document.body.appendChild(this.celebrationCard);
  }

  public isModalOpen(): boolean {
    return this.activeModal !== 'none';
  }

  public isTextInputActive(): boolean {
    const el = document.activeElement;
    if (!el || !this.overlay.contains(el)) return false;
    return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA';
  }

  public closeModal(): void {
    this.activeModal = 'none';
    this.overlay.classList.add('hidden');
  }

  public updateCountdown(cd: BeijingCountdown, active: boolean): void {
    this.lastCountdown = cd;
    this.countdownPill.classList.toggle('hidden', !active);
    if (this.cheersEmoteBtn) {
      this.cheersEmoteBtn.classList.toggle('hidden', !active);
      this.cheersEmoteBtn.title = tx('干杯！', 'Bersulang!');
    }
    if (!active) return;

    this.countdownPill.classList.toggle('ny-last-ten', cd.isLastTen);
    const prefix = tx('距跨年', 'Hitung Mundur', ' / ');
    const simTag = cd.isSimulating ? `<span class="ny-sim-tag">${tx('预览', 'Preview')}</span>` : '';
    const timeStr = cd.isSimulating ? cd.formattedHHMMSS : cd.formattedDisplay;
    this.countdownPill.innerHTML = `<span class="ny-cd-icon">🎆</span><span class="ny-cd-label">${prefix}</span><span class="ny-cd-time">${timeStr}</span>${simTag}`;
  }

  public showCelebrationCard(year = 2027): void {
    const y = Math.max(2027, year);
    this.celebrationCard.innerHTML = `
      <div class="ny-cel-badge">✨ UTC+8 · ${y} ✨</div>
      <div class="ny-cel-title">${y} 元旦快乐！</div>
      <div class="ny-cel-sub">Selamat Tahun Baru ${y}!</div>
      <div class="ny-cel-desc">${tx('愿暖木小屋的新一年平安喜乐、好运连连！', 'Semoga tahun baru di vila kayu hangat penuh kebahagiaan & keberuntungan!')}</div>
      <div class="ny-cel-actions">
        <button type="button" class="btn-warm" id="ny-cel-replay">🎇 ${tx('再放一次', 'Lagi')}</button>
        <button type="button" class="btn-primary" id="ny-cel-cheers">🥂 ${tx('干杯', 'Bersulang')}</button>
        <button type="button" class="btn-secondary" id="ny-cel-close">✕ ${tx('关闭', 'Tutup')}</button>
      </div>
    `;
    this.celebrationCard.classList.remove('hidden');
    this.celebrationCard.querySelector('#ny-cel-replay')?.addEventListener('click', () => {
      this.cb.onReplayMidnightShow();
    });
    this.celebrationCard.querySelector('#ny-cel-cheers')?.addEventListener('click', () => {
      this.cb.onCheers();
    });
    this.celebrationCard.querySelector('#ny-cel-close')?.addEventListener('click', () => {
      this.hideCelebrationCard();
    });
  }

  public hideCelebrationCard(): void {
    this.celebrationCard.classList.add('hidden');
  }

  public refreshIfOpen(): void {
    if (this.activeModal === 'hub') this.openHub();
    else if (this.activeModal === 'wish_jar') this.openWishJar();
    else if (this.activeModal === 'fortune_tube') this.openFortuneTube();
  }

  public openHub(): void {
    this.activeModal = 'hub';
    this.overlay.classList.remove('hidden');
    const mode = this.cb.getMode();
    const cd = this.lastCountdown;
    const wishesCount = this.cb.getWishes().length;

    this.card.className = 'modal-card ny-modal-card';
    this.card.innerHTML = `
      <div class="modal-header">
        <h3>🎆 ${tx('2027 元旦跨年小站', 'Sudut Tahun Baru 2027')}</h3>
        <button type="button" class="icon-close-btn" data-close>✕</button>
      </div>
      <div class="ny-hub-body">
        <div class="ny-hub-clock-box">
          <div class="ny-hub-tz">🇨🇳 ${tx('北京时间统一倒计时 (UTC+8)', 'Hitung Mundur Waktu Beijing (UTC+8)')}</div>
          <div class="ny-hub-time">${cd ? (cd.isSimulating ? cd.formattedHHMMSS : cd.formattedDisplay) : '--:--:--'}</div>
        </div>

        <div class="ny-hub-grid">
          <button type="button" class="ny-action-tile" id="ny-hub-cheers">
            <span class="ny-tile-icon">🥂</span>
            <strong>${tx('双人干杯', 'Bersulang')}</strong>
            <small>${tx('碰杯气泡 + 音效同步', 'Gelembung & suara sync')}</small>
          </button>
          <button type="button" class="ny-action-tile" id="ny-hub-wish">
            <span class="ny-tile-icon">🫙</span>
            <strong>${tx('新年许愿瓶', 'Botol Harapan')} (${wishesCount})</strong>
            <small>${tx('写愿望 · 给对方点小红心', 'Tulis harapan & beri ❤️')}</small>
          </button>
          <button type="button" class="ny-action-tile" id="ny-hub-fortune">
            <span class="ny-tile-icon">🎋</span>
            <strong>${tx('幸运签筒', 'Tabung Ramalan')}</strong>
            <small>${tx('摇出 2027 趣味运势签', 'Kocok ramalan hoki 2027')}</small>
          </button>
          <button type="button" class="ny-action-tile" id="ny-hub-fw">
            <span class="ny-tile-icon">🎇</span>
            <strong>${tx('燃放像素烟花', 'Kembang Api')}</strong>
            <small>${tx('同步绽放暖色烟花', 'Nyalakan kembang api sync')}</small>
          </button>
        </div>

        <div class="ny-hub-mode-row">
          <div class="ny-hub-mode-label">${tx('元旦主题模式（12/31 ~ 1/3 自动开启）', 'Mode Tema Tahun Baru (Otomatis 31 Des – 3 Jan)')}</div>
          <div class="env-btn-group">
            <button type="button" class="env-choice ${mode === 'auto' ? 'active' : ''}" data-ny-mode="auto">🗓️ ${tx('自动', 'Otomatis')}</button>
            <button type="button" class="env-choice ${mode === 'on' ? 'active' : ''}" data-ny-mode="on">✨ ${tx('开启预览', 'Preview')}</button>
            <button type="button" class="env-choice ${mode === 'off' ? 'active' : ''}" data-ny-mode="off">🌙 ${tx('关闭', 'Nonaktif')}</button>
          </div>
          <button type="button" class="btn-warm full-w" id="ny-hub-sim10" style="margin-top:8px;">
            ⏱️ ${tx('模拟最后 10 秒倒计时（预览零点烟花）', 'Simulasi 10 Detik Terakhir (Preview Kembang Api)')}
          </button>
        </div>
      </div>
    `;

    this.card.querySelector('[data-close]')?.addEventListener('click', () => this.closeModal());
    this.card.querySelector('#ny-hub-cheers')?.addEventListener('click', () => {
      this.cb.onCheers();
      this.closeModal();
    });
    this.card.querySelector('#ny-hub-wish')?.addEventListener('click', () => this.openWishJar());
    this.card.querySelector('#ny-hub-fortune')?.addEventListener('click', () => this.openFortuneTube());
    this.card.querySelector('#ny-hub-fw')?.addEventListener('click', () => {
      this.cb.onLaunchFirework();
      this.closeModal();
    });
    this.card.querySelector('#ny-hub-sim10')?.addEventListener('click', () => {
      this.closeModal();
      this.cb.onStartSim10s();
    });
    this.card.querySelectorAll<HTMLButtonElement>('[data-ny-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onSetMode(btn.dataset.nyMode as NewYearMode);
        this.openHub();
      });
    });
  }

  public openWishJar(): void {
    this.activeModal = 'wish_jar';
    this.overlay.classList.remove('hidden');
    const wishes = this.cb.getWishes();
    const myName = this.cb.getPlayerName();

    this.card.className = 'modal-card ny-modal-card';
    this.card.innerHTML = `
      <div class="modal-header">
        <h3>🫙 ${tx('客厅 · 新年许愿瓶', 'Ruang Tamu · Botol Harapan Tahun Baru')}</h3>
        <button type="button" class="icon-close-btn" data-close>✕</button>
      </div>
      <div class="ny-wish-body">
        <div class="ny-wish-intro">
          ${tx('写下一句 2027 新年愿望，本地保存并同步给联机队友查看，还可以给对方的愿望点小红心 ❤️', 'Tulis harapan singkat untuk 2027! Tersimpan lokal & tersinkron ke partner, lalu beri ❤️ pada harapan mereka!')}
        </div>
        <form id="ny-wish-form" class="ny-wish-form">
          <input type="text" id="ny-wish-input" maxlength="80" autocomplete="off" placeholder="${this.escape(tx('写下你的 2027 新年愿望…（最多 80 字）', 'Tulis harapan Tahun Baru 2027… (maks 80 karakter)'))}" />
          <button type="submit" class="btn-primary">${tx('放进瓶中 ✨', 'Simpan ✨')}</button>
        </form>
        <div class="ny-wish-list">
          ${
            wishes.length === 0
              ? `<div class="ny-wish-empty">✨ ${tx('许愿瓶还空空的，快放进第一颗 2027 愿望星吧！', 'Botol masih kosong, masukkan bintang harapan pertama untuk 2027!')}</div>`
              : wishes
                  .map((w) => {
                    const liked = w.likedBy.includes(myName);
                    return `
                      <div class="ny-wish-item">
                        <div class="ny-wish-main">
                          <div class="ny-wish-text">“${this.escape(w.text)}”</div>
                          <div class="ny-wish-meta">— ${this.escape(w.author)}</div>
                        </div>
                        <button type="button" class="ny-like-btn ${liked ? 'liked' : ''}" data-wish-like="${this.escape(w.id)}" title="${tx('点亮小红心', 'Beri hati')}">
                          <span>${liked ? '❤️' : '🤍'}</span>
                          <span>${w.likedBy.length}</span>
                        </button>
                      </div>
                    `;
                  })
                  .join('')
          }
        </div>
        <div class="ny-wish-footer">
          <button type="button" class="btn-warm" id="ny-wish-cheers">🥂 ${tx('干杯 / Bersulang', 'Bersulang')}</button>
          <button type="button" class="btn-secondary" id="ny-wish-to-fortune">🎋 ${tx('去摇幸运签', 'Tabung Ramalan')}</button>
        </div>
      </div>
    `;

    this.card.querySelector('[data-close]')?.addEventListener('click', () => this.closeModal());
    this.card.querySelector('#ny-wish-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      const inp = this.card.querySelector<HTMLInputElement>('#ny-wish-input');
      const text = inp?.value.trim() ?? '';
      if (!text) return;
      this.cb.onAddWish(text);
      this.openWishJar();
    });
    this.card.querySelectorAll<HTMLButtonElement>('[data-wish-like]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.wishLike;
        if (id) {
          this.cb.onToggleLikeWish(id);
          this.openWishJar();
        }
      });
    });
    this.card.querySelector('#ny-wish-cheers')?.addEventListener('click', () => this.cb.onCheers());
    this.card.querySelector('#ny-wish-to-fortune')?.addEventListener('click', () => this.openFortuneTube());
  }

  public openFortuneTube(): void {
    this.activeModal = 'fortune_tube';
    this.overlay.classList.remove('hidden');
    const f = this.currentFortune;

    this.card.className = 'modal-card ny-modal-card';
    this.card.innerHTML = `
      <div class="modal-header">
        <h3>🎋 ${tx('元旦幸运签筒', 'Tabung Ramalan Tahun Baru')}</h3>
        <button type="button" class="icon-close-btn" data-close>✕</button>
      </div>
      <div class="ny-fortune-body">
        <div class="ny-fortune-stage ${this.shaking ? 'shaking' : ''}" id="ny-fortune-stage">
          <div class="ny-tube-icon">🎋</div>
          <div class="ny-tube-hint">${tx('诚心摇一摇，抽一张 2027 轻松好运签！', 'Kocok tabung untuk ramalan seru Tahun Baru 2027!')}</div>
        </div>
        ${
          f
            ? `
          <div class="ny-fortune-slip">
            <div class="ny-slip-top">
              <span class="ny-slip-level">${f.icon} ${tx(f.levelZh, f.levelId, ' · ')}</span>
              <span class="ny-slip-tag">${tx(f.tagZh, f.tagId, ' / ')}</span>
            </div>
            <div class="ny-slip-text-zh">${this.escape(f.textZh)}</div>
            <div class="ny-slip-text-id">${this.escape(f.textId)}</div>
            <div class="ny-slip-tip">✨ ${tx(f.tipZh, f.tipId, ' · ')}</div>
          </div>
        `
            : ''
        }
        <div class="ny-fortune-actions">
          <button type="button" class="btn-primary" id="ny-shake-btn" ${this.shaking ? 'disabled' : ''}>
            🎋 ${f ? tx('再摇一签', 'Kocok Lagi') : tx('摇一摇抽签', 'Kocok Ramalan')}
          </button>
          ${
            f
              ? `<button type="button" class="btn-warm" id="ny-share-fortune">💬 ${tx('晒到头顶气泡', 'Bagikan ke Gelembung')}</button>`
              : ''
          }
        </div>
      </div>
    `;

    this.card.querySelector('[data-close]')?.addEventListener('click', () => this.closeModal());
    this.card.querySelector('#ny-shake-btn')?.addEventListener('click', () => {
      if (this.shaking) return;
      this.shaking = true;
      this.cb.onFortuneShakeSfx();
      this.openFortuneTube();
      window.setTimeout(() => {
        this.shaking = false;
        this.currentFortune = drawRandomFortune(this.currentFortune?.id);
        if (this.activeModal === 'fortune_tube') {
          this.openFortuneTube();
        }
      }, 420);
    });
    this.card.querySelector('#ny-share-fortune')?.addEventListener('click', () => {
      if (!this.currentFortune) return;
      const line = `${this.currentFortune.icon} ${tx(this.currentFortune.levelZh, this.currentFortune.levelId)} · ${tx(this.currentFortune.textZh, this.currentFortune.textId, ' / ').slice(0, 44)}`;
      this.cb.onShareFortuneBubble(line);
      this.closeModal();
    });
  }

  private escape(s: string): string {
    return s
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
}
