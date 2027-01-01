import { tx } from '../i18n';
import {
  drawRandomFortune,
  isLunarFestival,
  type ActiveFestival,
  type BeijingCountdown,
  type FestivalMode,
  type NewYearFortune,
  type NewYearWish,
  type PendingAngpao,
} from '../systems/newYear';

export interface NewYearUiCallbacks {
  getMode: () => FestivalMode;
  getActiveFestival: () => ActiveFestival;
  isActive: () => boolean;
  getPlayerName: () => string;
  getWishes: () => NewYearWish[];
  onSetMode: (mode: FestivalMode) => void;
  onStartSim10s: () => void;
  onLaunchFirework: () => void;
  onReplayMidnightShow: (kind: 'new_year' | 'spring_festival') => void;
  onCheers: () => void;
  onSendAngpao: () => void;
  onOpenAngpao: (angpao: PendingAngpao) => void;
  onQuickServeFeast: () => void;
  onAddWish: (text: string) => void;
  onToggleLikeWish: (wishId: string) => void;
  onFortuneShakeSfx: () => void;
  onShareFortuneBubble: (text: string) => void;
}

type ActiveNyModal = 'none' | 'hub' | 'wish_jar' | 'fortune_tube' | 'angpao_receive' | 'angpao_opened';

export function getFestivalDisplayName(f: ActiveFestival): string {
  switch (f) {
    case 'new_year':
      return tx('元旦模式', 'Mode Tahun Baru');
    case 'lunar_eve':
      return tx('除夕模式', 'Mode Malam Imlek');
    case 'spring_festival':
      return tx('春节模式', 'Mode Imlek');
    default:
      return tx('日常模式', 'Mode Harian');
  }
}

export class VillaNewYearUi {
  private cb: NewYearUiCallbacks;
  private countdownPill: HTMLButtonElement;
  private cheersEmoteBtn: HTMLButtonElement | null = null;
  private angpaoEmoteBtn: HTMLButtonElement | null = null;
  private overlay: HTMLDivElement;
  private card: HTMLDivElement;
  private celebrationCard: HTMLDivElement;
  private activeModal: ActiveNyModal = 'none';
  private currentFortune: NewYearFortune | null = null;
  private currentAngpao: PendingAngpao | null = null;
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
      '点击打开节日活动小站（主题切换 / 红包 / 许愿瓶 / 签筒 / 10秒预览）',
      'Ketuk untuk panel Festival (Tema / Angpao / Harapan / Ramalan / Preview)'
    );
    this.countdownPill.addEventListener('click', () => this.openHub());
    hudRoot.appendChild(this.countdownPill);

    // 2. Quick 「🥂 干杯」 & 「🧧 发红包」 buttons inside the emote bar when any festival theme is active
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

      const angBtn = document.createElement('button');
      angBtn.type = 'button';
      angBtn.className = 'emote-btn ny-angpao-emote-btn hidden';
      angBtn.id = 'ny-angpao-emote-btn';
      angBtn.textContent = '🧧';
      angBtn.title = tx('发送趣味像素红包 (Angpao)', 'Kirim Angpao Piksel!');
      angBtn.addEventListener('click', () => this.cb.onSendAngpao());
      emoteBar.appendChild(angBtn);
      this.angpaoEmoteBtn = angBtn;
    }

    // 3. Modal overlay for Festival Hub / Wish Jar / Fortune Tube / Angpao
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

    // 4. Floating Midnight Celebration Card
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

  public updateCountdown(cd: BeijingCountdown, activeFestival: ActiveFestival): void {
    this.lastCountdown = cd;
    const active = activeFestival !== 'normal';
    this.countdownPill.classList.toggle('hidden', !active);
    if (this.cheersEmoteBtn) {
      this.cheersEmoteBtn.classList.toggle('hidden', !active);
      this.cheersEmoteBtn.title = tx('干杯！', 'Bersulang!');
    }
    if (this.angpaoEmoteBtn) {
      this.angpaoEmoteBtn.classList.toggle('hidden', !active);
      this.angpaoEmoteBtn.title = tx('发送趣味像素红包 (Angpao)', 'Kirim Angpao Piksel!');
    }
    if (!active) return;

    const isSim = cd.isSimulating;
    this.countdownPill.classList.toggle('ny-last-ten', cd.isLastTen);

    if (activeFestival === 'spring_festival' && !isSim) {
      this.countdownPill.innerHTML = `<span class="ny-cd-icon">🏮</span><span class="ny-cd-label">${tx('新春快乐', 'Selamat Imlek', ' / ')}</span><span class="ny-cd-time">2027</span>`;
      return;
    }

    const isLunar = activeFestival === 'lunar_eve' || cd.kind === 'spring_festival';
    const icon = isLunar ? '🏮' : '🎆';
    const prefix = isLunar
      ? tx('距春节', 'Menuju Imlek', ' / ')
      : tx('距跨年', 'Hitung Mundur', ' / ');
    const simTag = isSim ? `<span class="ny-sim-tag">${tx('预览', 'Preview')}</span>` : '';
    const timeStr = isSim ? cd.formattedHHMMSS : cd.formattedDisplay;
    this.countdownPill.innerHTML = `<span class="ny-cd-icon">${icon}</span><span class="ny-cd-label">${prefix}</span><span class="ny-cd-time">${timeStr}</span>${simTag}`;
  }

  public showCelebrationCard(year = 2027, kind: 'new_year' | 'spring_festival' = 'new_year'): void {
    const y = Math.max(2027, year);
    const isSpring = kind === 'spring_festival';
    const titleZh = isSpring ? `${y} 新春快乐！` : `${y} 元旦快乐！`;
    const titleId = isSpring ? 'Selamat Tahun Baru Imlek!' : `Selamat Tahun Baru ${y}!`;
    const desc = isSpring
      ? tx(
          '红灯高挂、爆竹辞旧，愿暖木小屋的新一年阖家团圆、大吉大利！',
          'Semoga tahun baru Imlek di vila kayu hangat penuh rezeki, damai & kebahagiaan!'
        )
      : tx(
          '愿暖木小屋的新一年平安喜乐、好运连连！',
          'Semoga tahun baru di vila kayu hangat penuh kebahagiaan & keberuntungan!'
        );

    this.celebrationCard.innerHTML = `
      <div class="ny-cel-badge">${isSpring ? '🏮' : '✨'} UTC+8 · ${y} ${isSpring ? '🏮' : '✨'}</div>
      <div class="ny-cel-title">${titleZh}</div>
      <div class="ny-cel-sub">${titleId}</div>
      <div class="ny-cel-desc">${desc}</div>
      <div class="ny-cel-actions">
        <button type="button" class="btn-warm" id="ny-cel-replay">🎇 ${tx('再放一次', 'Lagi')}</button>
        ${isSpring ? `<button type="button" class="btn-primary" id="ny-cel-angpao">🧧 ${tx('发红包', 'Angpao')}</button>` : ''}
        <button type="button" class="btn-primary" id="ny-cel-cheers">🥂 ${tx('干杯', 'Bersulang')}</button>
        <button type="button" class="btn-secondary" id="ny-cel-close">✕ ${tx('关闭', 'Tutup')}</button>
      </div>
    `;
    this.celebrationCard.classList.remove('hidden');
    this.celebrationCard.querySelector('#ny-cel-replay')?.addEventListener('click', () => {
      this.cb.onReplayMidnightShow(kind);
    });
    this.celebrationCard.querySelector('#ny-cel-angpao')?.addEventListener('click', () => {
      this.cb.onSendAngpao();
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

  public showIncomingAngpao(angpao: PendingAngpao): void {
    this.currentAngpao = angpao;
    this.activeModal = 'angpao_receive';
    this.overlay.classList.remove('hidden');

    this.card.className = 'modal-card ny-modal-card ny-angpao-card';
    this.card.innerHTML = `
      <div class="modal-header">
        <h3>🧧 ${tx('收到一个新春像素红包！', 'Kamu Menerima Angpao Piksel!')}</h3>
        <button type="button" class="icon-close-btn" data-close>✕</button>
      </div>
      <div class="ny-angpao-body">
        <div class="ny-angpao-envelope">
          <div class="ny-angpao-from">${tx(`来自「${angpao.fromName}」的祝福`, `Dari ${angpao.fromName}`)}</div>
          <button type="button" class="ny-angpao-seal" id="ny-angpao-open-btn">
            <span>開</span>
            <small>${tx('点击拆开', 'Buka')}</small>
          </button>
          <div class="ny-angpao-sub">${tx('恭喜发财 · 大吉大利', 'Gong Xi Fa Cai · Penuh Hoki')}</div>
        </div>
      </div>
    `;
    this.card.querySelector('[data-close]')?.addEventListener('click', () => this.closeModal());
    this.card.querySelector('#ny-angpao-open-btn')?.addEventListener('click', () => {
      if (!this.currentAngpao) return;
      this.cb.onOpenAngpao(this.currentAngpao);
      this.showOpenedAngpao(this.currentAngpao);
    });
  }

  private showOpenedAngpao(angpao: PendingAngpao): void {
    this.activeModal = 'angpao_opened';
    this.overlay.classList.remove('hidden');
    const r = angpao.reward;

    this.card.className = 'modal-card ny-modal-card ny-angpao-card';
    this.card.innerHTML = `
      <div class="modal-header">
        <h3>🧧 ${tx('红包已拆开！', 'Angpao Terbuka!')}</h3>
        <button type="button" class="icon-close-btn" data-close>✕</button>
      </div>
      <div class="ny-angpao-reward">
        <div class="ny-angpao-reward-icon">${r.icon}</div>
        <div class="ny-angpao-reward-title">${this.escape(r.titleZh)}</div>
        <div class="ny-angpao-reward-title-id">${this.escape(r.titleId)}</div>
        <div class="ny-angpao-reward-blessing">
          <div>${this.escape(r.blessingZh)}</div>
          <div class="ny-angpao-reward-blessing-id">${this.escape(r.blessingId)}</div>
        </div>
        <div class="ny-angpao-bonus-pill">✨ ${this.escape(r.bonusZh)} · ${this.escape(r.bonusId)}</div>
        <div class="ny-angpao-actions">
          <button type="button" class="btn-warm" id="ny-angpao-return">🧧 ${tx('回发一个红包', 'Balas Angpao')}</button>
          <button type="button" class="btn-primary" data-close>${tx('开心收下', 'Terima Hoki!')}</button>
        </div>
      </div>
    `;
    this.card.querySelectorAll('[data-close]').forEach((el) => {
      el.addEventListener('click', () => this.closeModal());
    });
    this.card.querySelector('#ny-angpao-return')?.addEventListener('click', () => {
      this.closeModal();
      this.cb.onSendAngpao();
    });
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
    const activeFestival = this.cb.getActiveFestival();
    const lunar = isLunarFestival(activeFestival);
    const cd = this.lastCountdown;
    const wishesCount = this.cb.getWishes().length;

    const clockLabel =
      activeFestival === 'lunar_eve'
        ? tx('北京时间 · 距 2027 春节零点 (UTC+8)', 'Waktu Beijing · Menuju Imlek 2027 (UTC+8)')
        : activeFestival === 'spring_festival'
          ? tx('北京时间 · 2027 新春佳节 (UTC+8)', 'Waktu Beijing · Tahun Baru Imlek 2027 (UTC+8)')
          : tx('北京时间统一倒计时 (UTC+8)', 'Hitung Mundur Waktu Beijing (UTC+8)');
    const clockVal =
      activeFestival === 'spring_festival' && !cd?.isSimulating
        ? tx('🏮 新春大吉', '🏮 Selamat Imlek')
        : cd
          ? cd.isSimulating
            ? cd.formattedHHMMSS
            : cd.formattedDisplay
          : '--:--:--';

    this.card.className = 'modal-card ny-modal-card';
    this.card.innerHTML = `
      <div class="modal-header">
        <h3>${lunar ? '🏮' : '🎆'} ${tx('暖木节日活动小站', 'Sudut Festival Vila')} · ${getFestivalDisplayName(activeFestival)}</h3>
        <button type="button" class="icon-close-btn" data-close>✕</button>
      </div>
      <div class="ny-hub-body">
        <div class="ny-hub-clock-box">
          <div class="ny-hub-tz">🇨🇳 ${clockLabel}</div>
          <div class="ny-hub-time">${clockVal}</div>
        </div>

        <div class="ny-hub-grid">
          <button type="button" class="ny-action-tile" id="ny-hub-angpao">
            <span class="ny-tile-icon">🧧</span>
            <strong>${tx('发像素红包', 'Kirim Angpao')}</strong>
            <small>${tx('双语吉祥祝福 + 好运 Buff', 'Berkah & buff hoki sync')}</small>
          </button>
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
            <strong>${lunar ? tx('新春上上签', 'Ramalan Imlek') : tx('幸运签筒', 'Tabung Ramalan')}</strong>
            <small>${tx('摇出 2027 双语好运签', 'Kocok ramalan hoki 2027')}</small>
          </button>
          <button type="button" class="ny-action-tile" id="ny-hub-fw">
            <span class="ny-tile-icon">🎇</span>
            <strong>${tx('燃放像素烟花', 'Kembang Api')}</strong>
            <small>${tx('同步绽放红金烟花', 'Nyalakan kembang api sync')}</small>
          </button>
          <button type="button" class="ny-action-tile" id="ny-hub-feast">
            <span class="ny-tile-icon">${lunar ? '🥟' : '🍜'}</span>
            <strong>${lunar ? tx('一键上齐年夜饭', 'Hidangkan Jamuan') : tx('一键上齐元旦餐', 'Hidangkan Menu')}</strong>
            <small>${tx('摆上 1F 餐桌一起品尝', 'Sajikan di meja makan 1F')}</small>
          </button>
        </div>

        <div class="ny-hub-mode-row">
          <div class="ny-hub-mode-label">${tx('统一节日主题模式（UTC+8 自动：元旦 12/31~1/3 · 除夕 2/5 · 春节 2/6~2/20）', 'Mode Tema Festival (Otomatis UTC+8)')}</div>
          <div class="env-btn-group ny-mode-grid">
            <button type="button" class="env-choice ${mode === 'auto' ? 'active' : ''}" data-ny-mode="auto">🗓️ ${tx('自动', 'Auto')}</button>
            <button type="button" class="env-choice ${mode === 'normal' ? 'active' : ''}" data-ny-mode="normal">🏡 ${tx('日常', 'Harian')}</button>
            <button type="button" class="env-choice ${mode === 'new_year' ? 'active' : ''}" data-ny-mode="new_year">🎆 ${tx('元旦', 'Thn Baru')}</button>
            <button type="button" class="env-choice ${mode === 'lunar_eve' ? 'active' : ''}" data-ny-mode="lunar_eve">🏮 ${tx('除夕', 'Mlm Imlek')}</button>
            <button type="button" class="env-choice ${mode === 'spring_festival' ? 'active' : ''}" data-ny-mode="spring_festival">🧧 ${tx('春节', 'Imlek')}</button>
          </div>
          <button type="button" class="btn-warm full-w" id="ny-hub-sim10" style="margin-top:8px;">
            ⏱️ ${tx('模拟最后 10 秒倒计时（预览零点烟花）', 'Simulasi 10 Detik Terakhir (Preview Kembang Api)')}
          </button>
        </div>
      </div>
    `;

    this.card.querySelector('[data-close]')?.addEventListener('click', () => this.closeModal());
    this.card.querySelector('#ny-hub-angpao')?.addEventListener('click', () => {
      this.closeModal();
      this.cb.onSendAngpao();
    });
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
    this.card.querySelector('#ny-hub-feast')?.addEventListener('click', () => {
      this.cb.onQuickServeFeast();
      this.closeModal();
    });
    this.card.querySelector('#ny-hub-sim10')?.addEventListener('click', () => {
      this.closeModal();
      this.cb.onStartSim10s();
    });
    this.card.querySelectorAll<HTMLButtonElement>('[data-ny-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onSetMode(btn.dataset.nyMode as FestivalMode);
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
    const activeFestival = this.cb.getActiveFestival();
    const lunar = isLunarFestival(activeFestival);

    this.card.className = 'modal-card ny-modal-card';
    this.card.innerHTML = `
      <div class="modal-header">
        <h3>🎋 ${lunar ? tx('新春上上签筒', 'Tabung Ramalan Imlek') : tx('新年幸运签筒', 'Tabung Ramalan Tahun Baru')}</h3>
        <button type="button" class="icon-close-btn" data-close>✕</button>
      </div>
      <div class="ny-fortune-body">
        <div class="ny-fortune-stage ${this.shaking ? 'shaking' : ''}" id="ny-fortune-stage">
          <div class="ny-tube-icon">🎋</div>
          <div class="ny-tube-hint">${lunar ? tx('诚心摇一摇，抽一张 2027 新春上上签！', 'Kocok tabung untuk ramalan hoki Imlek 2027!') : tx('诚心摇一摇，抽一张 2027 轻松好运签！', 'Kocok tabung untuk ramalan seru Tahun Baru 2027!')}</div>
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
        this.currentFortune = drawRandomFortune(this.currentFortune?.id, this.cb.getActiveFestival());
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
