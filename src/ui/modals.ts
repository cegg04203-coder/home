import type { Painting, RadioState, StickyNote, TimeOfDay, WeatherType } from '../types';
import { HEALING_QUOTES } from '../data/quotes';
import { PIXEL_PALETTE, floodFill32 } from './minigames';

export interface FeatureModalsHooks {
  getLocalName: () => string;
  getRadio: () => RadioState;
  getNotes: () => StickyNote[];
  getPaintings: () => Painting[];
  getEnv: () => { timeOfDay: TimeOfDay; weather: WeatherType };
  onRadioChange: (next: RadioState) => void;
  onImportAudioFile: (file: File) => Promise<void>;
  onToggleTrackPlay: () => void;
  onAddNote: (text: string, color: StickyNote['color']) => void;
  onDeleteNote: (id: string) => void;
  onSaveStudioPainting: (painting: Painting) => void;
  onDeletePainting: (id: string) => void;
  onEnvChange: (timeOfDay: TimeOfDay, weather: WeatherType) => void;
  onPageTurnSfx: () => void;
  onToast: (msg: string) => void;
}

export class VillaFeatureModals {
  private overlay: HTMLDivElement;
  private card: HTMLDivElement;
  private hooks: FeatureModalsHooks;
  private currentModal: 'none' | 'radio' | 'fridge' | 'window' | 'bookshelf' | 'gallery' | 'easel' = 'none';
  private activeGalleryIdx = 0;
  private currentQuoteIdx = 0;

  // Free-draw easel state
  private easelPixels = new Array<string>(1024).fill('');
  private easelColor = PIXEL_PALETTE[0];
  private easelTool: 'pen' | 'eraser' | 'bucket' = 'pen';
  private easelUndo: string[][] = [];

  constructor(hooks: FeatureModalsHooks) {
    this.hooks = hooks;
    this.overlay = document.createElement('div');
    this.overlay.className = 'modal-overlay hidden';
    this.overlay.id = 'feature-modal';
    this.card = document.createElement('div');
    this.card.className = 'modal-card';
    this.overlay.appendChild(this.card);
    this.overlay.addEventListener('click', (e) => {
      if (e.target === this.overlay) this.close();
    });
    document.body.appendChild(this.overlay);
  }

  public get openState(): boolean {
    return this.currentModal !== 'none';
  }

  public close(): void {
    this.currentModal = 'none';
    this.overlay.classList.add('hidden');
  }

  public refreshIfOpen(): void {
    if (this.currentModal === 'radio') this.openRadio();
    else if (this.currentModal === 'fridge') this.openFridge();
    else if (this.currentModal === 'window') this.openWindowControl();
    else if (this.currentModal === 'gallery') this.openGallerySlot(this.activeGalleryIdx);
  }

  // === 1. Retro Radio Panel ===
  public openRadio(): void {
    this.currentModal = 'radio';
    this.overlay.classList.remove('hidden');
    const r = this.hooks.getRadio();

    this.card.className = 'modal-card';
    this.card.innerHTML = `
      <div class="modal-header">
        <h3>📻 复古收音机 · 白噪音与音乐共享</h3>
        <button type="button" class="icon-close-btn" data-close>✕</button>
      </div>
      <div class="radio-body">
        <p class="modal-desc">内置 Web Audio 治愈环境音（可自由混音），还可导入本地 MP3 / WAV / OGG 并通过 WebRTC 音频流实时共享给伙伴。</p>

        <div class="slider-row">
          <label>🌧️ 窗外细雨</label>
          <input type="range" min="0" max="100" value="${Math.round(r.rain * 100)}" id="rad-rain" />
          <span>${Math.round(r.rain * 100)}%</span>
        </div>
        <div class="slider-row">
          <label>🔥 壁炉噼啪</label>
          <input type="range" min="0" max="100" value="${Math.round(r.fireplace * 100)}" id="rad-fire" />
          <span>${Math.round(r.fireplace * 100)}%</span>
        </div>
        <div class="slider-row">
          <label>📖 轻柔翻书</label>
          <input type="range" min="0" max="100" value="${Math.round(r.pages * 100)}" id="rad-pages" />
          <span>${Math.round(r.pages * 100)}%</span>
        </div>

        <div class="radio-presets">
          <button type="button" class="chip-btn" id="preset-rain-fire">🌧️+🔥 雨夜壁炉</button>
          <button type="button" class="chip-btn" id="preset-study">📖 午后书房</button>
          <button type="button" class="chip-btn" id="preset-mute">${r.masterMute ? '🔊 恢复声音' : '🔇 一键静音'}</button>
        </div>

        <div class="music-share-box">
          <div class="music-title">🎵 本地音乐共享（WebRTC 音频流同步）</div>
          <div class="music-status">
            ${
              r.trackName
                ? `正在播放：<strong>${this.escape(r.trackName)}</strong>${r.sharedBy ? `（由 ${this.escape(r.sharedBy)} 分享）` : ''}`
                : '尚未导入本地音乐文件（支持 MP3 / WAV / OGG）'
            }
          </div>
          <div class="music-actions">
            <label class="btn-primary file-label">
              📂 导入本地音频并同步
              <input type="file" accept=".mp3,.wav,.ogg,audio/*" id="rad-file-input" hidden />
            </label>
            ${
              r.trackName
                ? `<button type="button" class="btn-secondary" id="rad-toggle-play">${r.trackPlaying ? '⏸ 暂停' : '▶ 继续播放'}</button>`
                : ''
            }
          </div>
        </div>
      </div>
    `;

    this.card.querySelector('[data-close]')!.addEventListener('click', () => this.close());
    const bindSlider = (id: string, key: 'rain' | 'fireplace' | 'pages') => {
      const inp = this.card.querySelector<HTMLInputElement>(`#${id}`)!;
      inp.addEventListener('input', () => {
        const val = Number(inp.value) / 100;
        inp.nextElementSibling!.textContent = `${inp.value}%`;
        this.hooks.onRadioChange({ ...this.hooks.getRadio(), [key]: val, masterMute: false });
      });
    };
    bindSlider('rad-rain', 'rain');
    bindSlider('rad-fire', 'fireplace');
    bindSlider('rad-pages', 'pages');

    this.card.querySelector('#preset-rain-fire')!.addEventListener('click', () => {
      this.hooks.onRadioChange({ ...this.hooks.getRadio(), rain: 0.65, fireplace: 0.7, pages: 0, masterMute: false });
      this.openRadio();
    });
    this.card.querySelector('#preset-study')!.addEventListener('click', () => {
      this.hooks.onRadioChange({ ...this.hooks.getRadio(), rain: 0.25, fireplace: 0.2, pages: 0.75, masterMute: false });
      this.openRadio();
    });
    this.card.querySelector('#preset-mute')!.addEventListener('click', () => {
      const cur = this.hooks.getRadio();
      this.hooks.onRadioChange({ ...cur, masterMute: !cur.masterMute });
      this.openRadio();
    });

    const fileInput = this.card.querySelector<HTMLInputElement>('#rad-file-input')!;
    fileInput.addEventListener('change', async () => {
      const file = fileInput.files?.[0];
      if (!file) return;
      await this.hooks.onImportAudioFile(file);
      this.openRadio();
    });

    this.card.querySelector('#rad-toggle-play')?.addEventListener('click', () => {
      this.hooks.onToggleTrackPlay();
      this.openRadio();
    });
  }

  // === 2. Shared Fridge Sticky Notes Wall ===
  public openFridge(): void {
    this.currentModal = 'fridge';
    this.overlay.classList.remove('hidden');
    const notes = this.hooks.getNotes();

    this.card.className = 'modal-card modal-wide';
    this.card.innerHTML = `
      <div class="modal-header">
        <h3>🧊 冰箱双人共享便签墙</h3>
        <button type="button" class="icon-close-btn" data-close>✕</button>
      </div>
      <div class="fridge-body">
        <form id="note-form" class="note-composer">
          <textarea id="note-text" rows="2" maxlength="160" placeholder="写下一张便利贴贴在冰箱门上（自动存档并实时同步给伙伴）..."></textarea>
          <div class="note-composer-bar">
            <div class="note-colors">
              <label><input type="radio" name="ncol" value="butter" checked /><span class="nc-dot butter"></span>暖黄</label>
              <label><input type="radio" name="ncol" value="blush" /><span class="nc-dot blush"></span>樱粉</label>
              <label><input type="radio" name="ncol" value="mint" /><span class="nc-dot mint"></span>薄荷</label>
              <label><input type="radio" name="ncol" value="lavender" /><span class="nc-dot lavender"></span>淡紫</label>
            </div>
            <button type="submit" class="btn-primary">📌 贴上冰箱</button>
          </div>
        </form>

        <div class="notes-grid">
          ${
            notes.length === 0
              ? '<div class="empty-tip">冰箱门上还没有便签，快来贴第一张吧～</div>'
              : notes
                  .map(
                    (n) => `
              <div class="sticky-note ${n.color}">
                <div class="note-pin"></div>
                <p>${this.escape(n.text)}</p>
                <div class="note-meta">
                  <span>— ${this.escape(n.author)}</span>
                  <button type="button" class="note-del" data-del="${n.id}" title="撕下便签">✕</button>
                </div>
              </div>`
                  )
                  .join('')
          }
        </div>
      </div>
    `;

    this.card.querySelector('[data-close]')!.addEventListener('click', () => this.close());
    this.card.querySelector('#note-form')!.addEventListener('submit', (e) => {
      e.preventDefault();
      const ta = this.card.querySelector<HTMLTextAreaElement>('#note-text')!;
      const text = ta.value.trim();
      if (!text) return;
      const col = (this.card.querySelector<HTMLInputElement>('input[name="ncol"]:checked')?.value ||
        'butter') as StickyNote['color'];
      this.hooks.onAddNote(text, col);
      this.openFridge();
    });
    this.card.querySelectorAll<HTMLButtonElement>('[data-del]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.hooks.onDeleteNote(btn.dataset.del!);
        this.openFridge();
      });
    });
  }

  // === 3. Window Day/Night & Weather Switcher ===
  public openWindowControl(): void {
    this.currentModal = 'window';
    this.overlay.classList.remove('hidden');
    const env = this.hooks.getEnv();

    this.card.className = 'modal-card';
    this.card.innerHTML = `
      <div class="modal-header">
        <h3>🌤️ 落地窗 · 昼夜光影与窗外天气</h3>
        <button type="button" class="icon-close-btn" data-close>✕</button>
      </div>
      <div class="env-body">
        <div class="env-section">
          <div class="env-label">昼夜光影（同步影响全屋光束与氛围）</div>
          <div class="env-btn-group">
            <button type="button" class="env-choice ${env.timeOfDay === 'day' ? 'active' : ''}" data-tod="day">☀️ 暖阳白天</button>
            <button type="button" class="env-choice ${env.timeOfDay === 'dusk' ? 'active' : ''}" data-tod="dusk">🌇 橘色黄昏</button>
            <button type="button" class="env-choice ${env.timeOfDay === 'night' ? 'active' : ''}" data-tod="night">🌙 星夜月光</button>
          </div>
        </div>
        <div class="env-section">
          <div class="env-label">窗外与二楼阳台天气</div>
          <div class="env-btn-group">
            <button type="button" class="env-choice ${env.weather === 'clear' ? 'active' : ''}" data-w="clear">🌤️ 晴朗微风</button>
            <button type="button" class="env-choice ${env.weather === 'rain' ? 'active' : ''}" data-w="rain">🌧️ 细雨绵绵</button>
            <button type="button" class="env-choice ${env.weather === 'snow' ? 'active' : ''}" data-w="snow">❄️ 轻雪纷飞</button>
          </div>
        </div>
      </div>
    `;

    this.card.querySelector('[data-close]')!.addEventListener('click', () => this.close());
    this.card.querySelectorAll<HTMLButtonElement>('[data-tod]').forEach((b) => {
      b.addEventListener('click', () => {
        const cur = this.hooks.getEnv();
        this.hooks.onEnvChange(b.dataset.tod as TimeOfDay, cur.weather);
        this.openWindowControl();
      });
    });
    this.card.querySelectorAll<HTMLButtonElement>('[data-w]').forEach((b) => {
      b.addEventListener('click', () => {
        const cur = this.hooks.getEnv();
        this.hooks.onEnvChange(cur.timeOfDay, b.dataset.w as WeatherType);
        this.openWindowControl();
      });
    });
  }

  // === 4. 2F Healing Bookshelf Reader ===
  public openBookshelf(): void {
    this.currentModal = 'bookshelf';
    this.overlay.classList.remove('hidden');
    this.currentQuoteIdx = Math.floor(Math.random() * HEALING_QUOTES.length);
    this.hooks.onPageTurnSfx();
    this.renderBookQuote();
  }

  private renderBookQuote(): void {
    const q = HEALING_QUOTES[this.currentQuoteIdx];
    this.card.className = 'modal-card';
    this.card.innerHTML = `
      <div class="modal-header">
        <h3>📚 治愈系书架 · 随机书摘</h3>
        <button type="button" class="icon-close-btn" data-close>✕</button>
      </div>
      <div class="book-page">
        <span class="book-tag"># ${q.tag}</span>
        <blockquote class="book-quote">“${q.text}”</blockquote>
        <div class="book-source">—— ${q.source}</div>
        <div class="book-actions">
          <button type="button" class="btn-primary" id="book-next">📖 翻阅下一页</button>
        </div>
      </div>
    `;
    this.card.querySelector('[data-close]')!.addEventListener('click', () => this.close());
    this.card.querySelector('#book-next')!.addEventListener('click', () => {
      this.currentQuoteIdx = (this.currentQuoteIdx + 1 + Math.floor(Math.random() * (HEALING_QUOTES.length - 1))) % HEALING_QUOTES.length;
      this.hooks.onPageTurnSfx();
      this.renderBookQuote();
    });
  }

  // === 5. 2F Gallery Lightbox ===
  public openGallerySlot(slotIndex: number): void {
    this.currentModal = 'gallery';
    this.activeGalleryIdx = slotIndex;
    this.overlay.classList.remove('hidden');
    const paintings = this.hooks.getPaintings();
    const p = paintings[slotIndex];

    this.card.className = 'modal-card';
    if (!p) {
      this.card.innerHTML = `
        <div class="modal-header">
          <h3>🖼️ 回忆相框 #${slotIndex + 1}</h3>
          <button type="button" class="icon-close-btn" data-close>✕</button>
        </div>
        <div class="gallery-empty">
          <p>这个相框还空着呢～</p>
          <p class="modal-desc">可以在楼下客厅玩「像素你画我猜」一键收藏画作，或直接点击旁边的「自由画室画架」创作新画挂上来！</p>
          <button type="button" class="btn-primary" id="open-easel-now">🎨 立即前往自由画室作画</button>
        </div>
      `;
      this.card.querySelector('[data-close]')!.addEventListener('click', () => this.close());
      this.card.querySelector('#open-easel-now')!.addEventListener('click', () => this.openFreeEasel());
      return;
    }

    this.card.innerHTML = `
      <div class="modal-header">
        <h3>🖼️ ${this.escape(p.title)}</h3>
        <button type="button" class="icon-close-btn" data-close>✕</button>
      </div>
      <div class="gallery-viewer">
        <canvas id="gallery-big-canvas" width="256" height="256" class="gallery-big-canvas"></canvas>
        <div class="gallery-meta">
          作者：<strong>${this.escape(p.author)}</strong> · 收藏于 ${new Date(p.createdAt).toLocaleString()}
        </div>
        <div class="gallery-btns">
          <button type="button" class="btn-secondary" id="gallery-new">🎨 去画室再画一幅</button>
          <button type="button" class="btn-danger" id="gallery-del">🗑 取下画作</button>
        </div>
      </div>
    `;
    const c = this.card.querySelector<HTMLCanvasElement>('#gallery-big-canvas')!;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#fdf6e8';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 1024; i++) {
      if (!p.pixels[i]) continue;
      ctx.fillStyle = p.pixels[i];
      ctx.fillRect((i % 32) * 8, Math.floor(i / 32) * 8, 8, 8);
    }

    this.card.querySelector('[data-close]')!.addEventListener('click', () => this.close());
    this.card.querySelector('#gallery-new')!.addEventListener('click', () => this.openFreeEasel());
    this.card.querySelector('#gallery-del')!.addEventListener('click', () => {
      this.hooks.onDeletePainting(p.id);
      this.close();
    });
  }

  // === 6. 2F Free-Draw Pixel Studio Easel ===
  public openFreeEasel(): void {
    this.currentModal = 'easel';
    this.overlay.classList.remove('hidden');
    this.easelPixels = new Array<string>(1024).fill('');
    this.easelUndo = [];
    this.easelTool = 'pen';

    this.card.className = 'modal-card modal-wide';
    this.card.innerHTML = `
      <div class="modal-header">
        <h3>🎨 二楼自由像素画室（32×32）</h3>
        <button type="button" class="icon-close-btn" data-close>✕</button>
      </div>
      <div class="pictionary-layout">
        <div class="pic-canvas-col">
          <canvas id="easel-canvas" width="320" height="320" class="pixel-draw-canvas"></canvas>
        </div>
        <div class="pic-tools-col">
          <div class="tool-btn-row">
            <button type="button" class="tool-chip active" data-etool="pen">✏️ 画笔</button>
            <button type="button" class="tool-chip" data-etool="bucket">🪣 油漆桶</button>
            <button type="button" class="tool-chip" data-etool="eraser">🧽 橡皮</button>
            <button type="button" class="tool-chip" id="easel-undo">↩ 撤销</button>
            <button type="button" class="tool-chip" id="easel-clear">🗑 清空</button>
          </div>
          <div class="palette-grid" id="easel-palette"></div>
          <input type="text" id="easel-title" placeholder="给你的作品取个名字（如：窗边的橘猫）" maxlength="20" />
          <button type="button" class="btn-primary full-w" id="easel-save">🖼️ 装裱并挂上二楼回忆画廊</button>
        </div>
      </div>
    `;

    this.card.querySelector('[data-close]')!.addEventListener('click', () => this.close());
    const canvas = this.card.querySelector<HTMLCanvasElement>('#easel-canvas')!;
    const redraw = () => {
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#fdf6e8';
      ctx.fillRect(0, 0, 320, 320);
      for (let i = 0; i < 1024; i++) {
        if (!this.easelPixels[i]) continue;
        ctx.fillStyle = this.easelPixels[i];
        ctx.fillRect((i % 32) * 10, Math.floor(i / 32) * 10, 10, 10);
      }
      ctx.strokeStyle = 'rgba(130, 102, 74, 0.14)';
      ctx.lineWidth = 1;
      for (let i = 1; i < 32; i++) {
        ctx.beginPath(); ctx.moveTo(i * 10 + 0.5, 0); ctx.lineTo(i * 10 + 0.5, 320); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, i * 10 + 0.5); ctx.lineTo(320, i * 10 + 0.5); ctx.stroke();
      }
    };
    redraw();

    const pal = this.card.querySelector('#easel-palette')!;
    PIXEL_PALETTE.forEach((hex, idx) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `swatch-btn${idx === 0 ? ' active' : ''}`;
      b.style.background = hex;
      b.addEventListener('click', () => {
        this.easelColor = hex;
        if (this.easelTool === 'eraser') this.easelTool = 'pen';
        pal.querySelectorAll('.swatch-btn').forEach((x) => x.classList.remove('active'));
        b.classList.add('active');
      });
      pal.appendChild(b);
    });

    this.card.querySelectorAll<HTMLButtonElement>('[data-etool]').forEach((b) => {
      b.addEventListener('click', () => {
        this.easelTool = b.dataset.etool as 'pen' | 'eraser' | 'bucket';
        this.card.querySelectorAll('[data-etool]').forEach((x) => x.classList.toggle('active', x === b));
      });
    });

    this.card.querySelector('#easel-undo')!.addEventListener('click', () => {
      const prev = this.easelUndo.pop();
      if (prev) {
        this.easelPixels = prev;
        redraw();
      }
    });
    this.card.querySelector('#easel-clear')!.addEventListener('click', () => {
      this.easelUndo.push([...this.easelPixels]);
      this.easelPixels = new Array<string>(1024).fill('');
      redraw();
    });

    let drawing = false;
    const applyAt = (e: PointerEvent, isStart: boolean) => {
      const rect = canvas.getBoundingClientRect();
      const x = Math.floor(((e.clientX - rect.left) / rect.width) * 32);
      const y = Math.floor(((e.clientY - rect.top) / rect.height) * 32);
      if (x < 0 || x >= 32 || y < 0 || y >= 32) return;
      if (this.easelTool === 'bucket') {
        if (!isStart) return;
        const filled = floodFill32(this.easelPixels, x, y, this.easelColor);
        if (filled) {
          this.easelUndo.push([...this.easelPixels]);
          this.easelPixels = filled;
          redraw();
        }
        return;
      }
      if (isStart) this.easelUndo.push([...this.easelPixels]);
      this.easelPixels[y * 32 + x] = this.easelTool === 'eraser' ? '' : this.easelColor;
      redraw();
    };
    canvas.addEventListener('pointerdown', (e) => {
      drawing = true;
      canvas.setPointerCapture(e.pointerId);
      applyAt(e, true);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (drawing) applyAt(e, false);
    });
    canvas.addEventListener('pointerup', () => (drawing = false));
    canvas.addEventListener('pointercancel', () => (drawing = false));

    this.card.querySelector('#easel-save')!.addEventListener('click', () => {
      if (!this.easelPixels.some((p) => p !== '')) {
        this.hooks.onToast('画布还是空的，先画几笔再装裱吧～');
        return;
      }
      const title =
        (this.card.querySelector<HTMLInputElement>('#easel-title')!.value || '').trim() || '自由画室小画';
      this.hooks.onSaveStudioPainting({
        id: `paint-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title,
        author: this.hooks.getLocalName(),
        createdAt: Date.now(),
        pixels: [...this.easelPixels],
      });
      this.close();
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
