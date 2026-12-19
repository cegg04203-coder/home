import { getAppLang as getLang } from '../i18n';
import {
  compressCanvasToPolaroidJpeg,
  downloadPolaroidPng,
  formatPolaroidDate,
} from '../systems/polaroid';
import type { PolaroidPhoto } from '../types';

export interface PolaroidCallbacks {
  onPinPhoto: (photo: PolaroidPhoto) => void;
  onDeletePhoto: (photoId: string) => void;
  onToast: (msg: string) => void;
}

const STYLE_ID = 'polaroid-system-styles';

function ensureStyles(): void {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    .polaroid-flash {
      position: fixed;
      inset: 0;
      background: #fffdf7;
      opacity: 0;
      pointer-events: none;
      z-index: 9999;
      transition: opacity 0.42s ease-out;
    }
    .polaroid-flash.active {
      opacity: 0.88;
      transition: opacity 0.05s ease-in;
    }
    .polaroid-overlay {
      position: fixed;
      inset: 0;
      background: rgba(24, 15, 9, 0.72);
      backdrop-filter: blur(4px);
      display: flex;
      align-items: center;
      justify-content: center;
      z-index: 1200;
      padding: 16px;
    }
    .polaroid-overlay.hidden { display: none; }
    .polaroid-preview-card {
      background: #faf2e1;
      border-radius: 6px;
      padding: 18px 18px 20px;
      width: min(380px, 94vw);
      box-shadow: 0 22px 60px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255,255,255,0.85);
      border: 1px solid rgba(130, 96, 62, 0.35);
      display: flex;
      flex-direction: column;
      gap: 12px;
      color: #462e1e;
    }
    .polaroid-photo-frame {
      background: #2b1d14;
      border-radius: 3px;
      padding: 4px;
      aspect-ratio: 4 / 3;
      overflow: hidden;
    }
    .polaroid-photo-frame img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }
    .polaroid-meta-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      font-size: 13px;
      color: #7d593a;
      padding: 0 2px;
    }
    .polaroid-date {
      font-family: "Georgia", "Kaiti SC", "STKaiti", serif;
      font-weight: 700;
      font-size: 15px;
      color: #4a3121;
    }
    .polaroid-note-input {
      width: 100%;
      box-sizing: border-box;
      border: 1px dashed rgba(138, 98, 66, 0.5);
      background: rgba(255, 250, 240, 0.85);
      border-radius: 6px;
      padding: 8px 10px;
      font-size: 13px;
      color: #462e1e;
      font-family: "Kaiti SC", "STKaiti", "Georgia", serif;
      outline: none;
    }
    .polaroid-note-input:focus {
      border-color: #b67c47;
      background: #fffdf8;
    }
    .polaroid-actions {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin-top: 2px;
    }
    .polaroid-btn {
      border: none;
      border-radius: 8px;
      padding: 10px 12px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      transition: transform 0.1s ease, filter 0.12s ease;
    }
    .polaroid-btn:active { transform: scale(0.97); }
    .polaroid-btn.primary {
      background: linear-gradient(135deg, #c67d46, #a35e2e);
      color: #fff9ef;
      box-shadow: 0 4px 12px rgba(140, 74, 30, 0.35);
    }
    .polaroid-btn.secondary {
      background: #efe0c5;
      color: #4e331f;
      border: 1px solid rgba(130, 96, 62, 0.3);
    }
    .polaroid-btn.ghost {
      background: transparent;
      color: #7d593a;
    }
    .polaroid-row-2 {
      display: grid;
      grid-template-columns: 1fr auto;
      gap: 8px;
    }
    /* Album modal */
    .polaroid-album-panel {
      background: #f6ead4;
      border: 2px solid #9d7146;
      border-radius: 14px;
      width: min(760px, 95vw);
      max-height: 88vh;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      box-shadow: 0 24px 64px rgba(0, 0, 0, 0.55);
      color: #432b1b;
    }
    .pa-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 12px 16px;
      background: #e9d3b0;
      border-bottom: 1px solid rgba(122, 84, 48, 0.3);
    }
    .pa-title { font-weight: 700; font-size: 15px; }
    .pa-close {
      background: rgba(90, 56, 30, 0.14);
      border: none;
      border-radius: 8px;
      padding: 6px 10px;
      cursor: pointer;
      color: #432b1b;
      font-weight: 600;
    }
    .pa-body {
      padding: 16px;
      overflow-y: auto;
      flex: 1;
    }
    .pa-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
      gap: 14px;
    }
    .pa-tile {
      background: #fff8ea;
      padding: 8px 8px 12px;
      border-radius: 4px;
      box-shadow: 0 6px 16px rgba(56, 34, 16, 0.18);
      border: 1px solid rgba(130, 96, 62, 0.22);
      cursor: pointer;
      transition: transform 0.15s ease;
    }
    .pa-tile:hover { transform: translateY(-2px) rotate(-0.8deg); }
    .pa-tile img {
      width: 100%;
      aspect-ratio: 4 / 3;
      object-fit: cover;
      border-radius: 2px;
      display: block;
    }
    .pa-tile-date {
      font-size: 11px;
      color: #7b5638;
      margin-top: 6px;
      font-family: "Georgia", serif;
      font-weight: 600;
    }
    .pa-tile-loc {
      font-size: 11px;
      color: #967150;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .pa-empty {
      text-align: center;
      padding: 44px 16px;
      color: #846041;
      font-size: 14px;
    }
    .pa-lightbox {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
    }
    .pa-nav-row {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
      justify-content: center;
    }
  `;
  document.head.appendChild(style);
}

export class PolaroidController {
  private cb: PolaroidCallbacks;
  private flashEl: HTMLDivElement;
  private previewOverlay: HTMLDivElement;
  private albumOverlay: HTMLDivElement;

  private draftPhoto: PolaroidPhoto | null = null;
  private albumPhotos: PolaroidPhoto[] = [];
  private activeIdx: number | null = null;

  constructor(cb: PolaroidCallbacks) {
    this.cb = cb;
    ensureStyles();

    this.flashEl = document.createElement('div');
    this.flashEl.className = 'polaroid-flash';
    document.body.appendChild(this.flashEl);

    this.previewOverlay = document.createElement('div');
    this.previewOverlay.className = 'polaroid-overlay hidden';
    document.body.appendChild(this.previewOverlay);

    this.albumOverlay = document.createElement('div');
    this.albumOverlay.className = 'polaroid-overlay hidden';
    document.body.appendChild(this.albumOverlay);

    this.previewOverlay.addEventListener('click', (e) => {
      if (e.target === this.previewOverlay) this.closePreview();
    });
    this.albumOverlay.addEventListener('click', (e) => {
      if (e.target === this.albumOverlay) this.closeAlbum();
    });

    window.addEventListener('keydown', (e) => {
      if (!this.albumOverlay.classList.contains('hidden')) {
        if (e.key === 'Escape') {
          if (this.activeIdx !== null) {
            this.activeIdx = null;
            this.renderAlbum();
          } else {
            this.closeAlbum();
          }
        } else if (e.key === 'ArrowLeft' && this.activeIdx !== null) {
          this.activeIdx = (this.activeIdx - 1 + this.albumPhotos.length) % this.albumPhotos.length;
          this.renderAlbum();
        } else if (e.key === 'ArrowRight' && this.activeIdx !== null) {
          this.activeIdx = (this.activeIdx + 1) % this.albumPhotos.length;
          this.renderAlbum();
        }
      } else if (!this.previewOverlay.classList.contains('hidden') && e.key === 'Escape') {
        this.closePreview();
      }
    });
  }

  public triggerFlash(): void {
    this.flashEl.classList.add('active');
    window.setTimeout(() => {
      this.flashEl.classList.remove('active');
    }, 90);
  }

  public captureAndPreview(
    sourceCanvas: HTMLCanvasElement,
    location: string,
    author: string
  ): void {
    this.triggerFlash();
    let dataUrl = '';
    try {
      dataUrl = compressCanvasToPolaroidJpeg(sourceCanvas);
    } catch {
      this.cb.onToast(getLang() === 'id' ? 'Gagal mengambil foto' : '拍照失败，请重试');
      return;
    }

    const now = Date.now();
    this.draftPhoto = {
      id: `pol-${now}-${Math.random().toString(36).slice(2, 7)}`,
      imageDataUrl: dataUrl,
      dateStr: formatPolaroidDate(now),
      location,
      author,
      note: '',
      createdAt: now,
    };
    this.renderPreview();
    this.previewOverlay.classList.remove('hidden');
  }

  private closePreview(): void {
    this.previewOverlay.classList.add('hidden');
    this.draftPhoto = null;
  }

  private renderPreview(): void {
    const p = this.draftPhoto;
    if (!p) return;
    const isId = getLang() === 'id';
    this.previewOverlay.innerHTML = `
      <div class="polaroid-preview-card">
        <div class="polaroid-photo-frame">
          <img src="${p.imageDataUrl}" alt="polaroid" />
        </div>
        <div class="polaroid-meta-row">
          <span class="polaroid-date">${p.dateStr}</span>
          <span>📍 ${escapeHtml(p.location)}</span>
        </div>
        <input
          type="text"
          class="polaroid-note-input"
          id="pol-note-input"
          maxlength="42"
          placeholder="${isId ? 'Tulis catatan singkat kenangan ini...' : '写一句简短的纪念备注（可留空）...'}"
          value="${escapeHtml(p.note)}"
        />
        <div class="polaroid-actions">
          <button type="button" class="polaroid-btn primary" id="pol-pin-btn">
            ${isId ? '📌 Tempel ke Dinding (Sinkron)' : '📌 贴上照片墙（并同步给伙伴）'}
          </button>
          <div class="polaroid-row-2">
            <button type="button" class="polaroid-btn secondary" id="pol-save-btn">
              ${isId ? '💾 Simpan ke Galeri HP' : '💾 保存到手机相册'}
            </button>
            <button type="button" class="polaroid-btn ghost" id="pol-retake-btn">
              ${isId ? '🗑️ Ulang' : '🗑️ 重拍'}
            </button>
          </div>
        </div>
      </div>
    `;

    const noteInput = this.previewOverlay.querySelector<HTMLInputElement>('#pol-note-input')!;
    noteInput.addEventListener('input', () => {
      if (this.draftPhoto) this.draftPhoto.note = noteInput.value.slice(0, 42);
    });

    this.previewOverlay.querySelector('#pol-pin-btn')!.addEventListener('click', () => {
      if (!this.draftPhoto) return;
      this.draftPhoto.note = noteInput.value.trim().slice(0, 42);
      this.cb.onPinPhoto({ ...this.draftPhoto });
      this.closePreview();
    });

    this.previewOverlay.querySelector('#pol-save-btn')!.addEventListener('click', async () => {
      if (!this.draftPhoto) return;
      this.draftPhoto.note = noteInput.value.trim().slice(0, 42);
      await downloadPolaroidPng(this.draftPhoto);
      this.cb.onToast(isId ? 'PNG disimpan ke perangkat!' : '高清拍立得 PNG 已保存 💾');
    });

    this.previewOverlay.querySelector('#pol-retake-btn')!.addEventListener('click', () => {
      this.closePreview();
    });
  }

  public openAlbum(photos: PolaroidPhoto[]): void {
    this.albumPhotos = [...photos];
    this.activeIdx = null;
    this.renderAlbum();
    this.albumOverlay.classList.remove('hidden');
  }

  public syncAlbumPhotos(photos: PolaroidPhoto[]): void {
    if (this.albumOverlay.classList.contains('hidden')) return;
    this.albumPhotos = [...photos];
    if (this.activeIdx !== null && this.activeIdx >= this.albumPhotos.length) {
      this.activeIdx = this.albumPhotos.length > 0 ? this.albumPhotos.length - 1 : null;
    }
    this.renderAlbum();
  }

  public closeAlbum(): void {
    this.albumOverlay.classList.add('hidden');
    this.activeIdx = null;
  }

  private renderAlbum(): void {
    const isId = getLang() === 'id';
    const title = isId ? '📖 Album Kenangan Villa' : '📖 暖木双人时光相册';
    let bodyHtml = '';

    if (this.albumPhotos.length === 0) {
      bodyHtml = `<div class="pa-empty">${
        isId
          ? 'Belum ada foto Polaroid. Ketuk 📷 di kanan atas untuk mulai memotret!'
          : '还没有拍立得照片哦，点击右上角 📷 拍下第一张暖木回忆吧～'
      }</div>`;
    } else if (this.activeIdx !== null && this.albumPhotos[this.activeIdx]) {
      const p = this.albumPhotos[this.activeIdx];
      bodyHtml = `
        <div class="pa-lightbox">
          <div class="polaroid-preview-card" style="width:min(420px, 90vw)">
            <div class="polaroid-photo-frame">
              <img src="${p.imageDataUrl}" alt="polaroid" />
            </div>
            <div class="polaroid-meta-row">
              <span class="polaroid-date">${escapeHtml(p.dateStr)}</span>
              <span>📍 ${escapeHtml(p.location)}</span>
            </div>
            <div style="text-align:center;font-size:14px;color:#5a3d2a;font-family:'Kaiti SC','Georgia',serif;min-height:20px;">
              ${escapeHtml(p.note || (isId ? 'Momen hangat bersama' : '暖木别墅里的温柔瞬间'))}
            </div>
            <div style="text-align:center;font-size:11px;color:#9b7857;">📷 ${escapeHtml(p.author)} (${this.activeIdx + 1}/${this.albumPhotos.length})</div>
          </div>
          <div class="pa-nav-row">
            <button type="button" class="polaroid-btn secondary" id="pa-back-grid">
              ${isId ? '← Kembali' : '← 返回网格'}
            </button>
            <button type="button" class="polaroid-btn secondary" id="pa-prev">◀</button>
            <button type="button" class="polaroid-btn secondary" id="pa-next">▶</button>
            <button type="button" class="polaroid-btn primary" id="pa-export">
              ${isId ? '💾 Simpan PNG' : '💾 导出高清 PNG'}
            </button>
            <button type="button" class="polaroid-btn ghost" id="pa-delete">
              ${isId ? '🗑️ Hapus' : '🗑️ 删除'}
            </button>
          </div>
        </div>
      `;
    } else {
      bodyHtml = `<div class="pa-grid">${this.albumPhotos
        .map(
          (p, idx) => `
          <div class="pa-tile" data-idx="${idx}">
            <img src="${p.imageDataUrl}" alt="polaroid" />
            <div class="pa-tile-date">${escapeHtml(p.dateStr)}</div>
            <div class="pa-tile-loc">📍 ${escapeHtml(p.location)}</div>
          </div>
        `
        )
        .join('')}</div>`;
    }

    this.albumOverlay.innerHTML = `
      <div class="polaroid-album-panel">
        <div class="pa-header">
          <div class="pa-title">${title} (${this.albumPhotos.length}/24)</div>
          <button type="button" class="pa-close" id="pa-close-btn">✕</button>
        </div>
        <div class="pa-body">${bodyHtml}</div>
      </div>
    `;

    this.albumOverlay.querySelector('#pa-close-btn')?.addEventListener('click', () => this.closeAlbum());

    this.albumOverlay.querySelectorAll<HTMLDivElement>('.pa-tile').forEach((tile) => {
      tile.addEventListener('click', () => {
        const idx = Number(tile.dataset.idx);
        if (Number.isFinite(idx)) {
          this.activeIdx = idx;
          this.renderAlbum();
        }
      });
    });

    this.albumOverlay.querySelector('#pa-back-grid')?.addEventListener('click', () => {
      this.activeIdx = null;
      this.renderAlbum();
    });
    this.albumOverlay.querySelector('#pa-prev')?.addEventListener('click', () => {
      if (this.activeIdx === null || !this.albumPhotos.length) return;
      this.activeIdx = (this.activeIdx - 1 + this.albumPhotos.length) % this.albumPhotos.length;
      this.renderAlbum();
    });
    this.albumOverlay.querySelector('#pa-next')?.addEventListener('click', () => {
      if (this.activeIdx === null || !this.albumPhotos.length) return;
      this.activeIdx = (this.activeIdx + 1) % this.albumPhotos.length;
      this.renderAlbum();
    });
    this.albumOverlay.querySelector('#pa-export')?.addEventListener('click', async () => {
      if (this.activeIdx === null || !this.albumPhotos[this.activeIdx]) return;
      await downloadPolaroidPng(this.albumPhotos[this.activeIdx]);
      this.cb.onToast(isId ? 'PNG disimpan ke perangkat!' : '高清拍立得 PNG 已保存 💾');
    });
    this.albumOverlay.querySelector('#pa-delete')?.addEventListener('click', () => {
      if (this.activeIdx === null || !this.albumPhotos[this.activeIdx]) return;
      const target = this.albumPhotos[this.activeIdx];
      this.cb.onDeletePhoto(target.id);
    });
  }
}

function escapeHtml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
