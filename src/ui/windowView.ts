import type { TimeOfDay, WeatherType } from '../types';

export type WindowViewScene = 'yard' | 'lake';

interface WindowViewHooks {
  getEnv: () => { timeOfDay: TimeOfDay; weather: WeatherType };
  onClose: () => void;
  onCapture?: (canvas: HTMLCanvasElement, scene: WindowViewScene) => void;
}

interface DropParticle {
  x: number;
  y: number;
  speed: number;
  size: number;
  phase: number;
}

export class WindowPanoramaView {
  private root: HTMLDivElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private statusPill: HTMLSpanElement;
  private pureBtn: HTMLButtonElement;
  private swipeHint: HTMLDivElement;
  private hooks: WindowViewHooks;

  private active = false;
  private pureMode = false;
  private scene: WindowViewScene = 'yard';
  private rafId: number | null = null;

  // Panning & inertia state (-1..1 normalized across available horizontal pan range)
  private pan = 0;
  private vel = 0;
  private dragging = false;
  private lastPointerX = 0;
  private hasDragged = false;

  private yardImg: HTMLImageElement;
  private lakeImg: HTMLImageElement;
  private particles: DropParticle[] = [];

  constructor(hooks: WindowViewHooks) {
    this.hooks = hooks;
    this.root = document.createElement('div');
    this.root.id = 'window-panorama-overlay';
    this.root.className = 'window-view-overlay hidden';
    this.root.innerHTML = `
      <canvas class="window-view-canvas"></canvas>
      <div class="window-view-hud">
        <div class="wv-left">
          <button type="button" class="wv-exit-btn" id="wv-exit-btn">✕ 离开赏景</button>
          <span class="wv-env-pill" id="wv-env-pill">☀️ 白天 · 晴朗</span>
        </div>
        <div style="display:flex;align-items:center;gap:8px;">
          <button type="button" class="wv-pure-btn" id="wv-camera-btn" title="拍立得抓拍">📷</button>
          <button type="button" class="wv-pure-btn" id="wv-pure-btn">👁️ 纯享模式</button>
        </div>
      </div>
      <div class="wv-swipe-hint" id="wv-swipe-hint">↔️ 左右滑动环视窗外全景</div>
    `;
    document.body.appendChild(this.root);

    this.canvas = this.root.querySelector<HTMLCanvasElement>('.window-view-canvas')!;
    this.ctx = this.canvas.getContext('2d')!;
    this.statusPill = this.root.querySelector<HTMLSpanElement>('#wv-env-pill')!;
    this.pureBtn = this.root.querySelector<HTMLButtonElement>('#wv-pure-btn')!;
    this.swipeHint = this.root.querySelector<HTMLDivElement>('#wv-swipe-hint')!;

    this.yardImg = new Image();
    this.yardImg.src = './assets/window_yard_panorama.png';
    this.lakeImg = new Image();
    this.lakeImg.src = './assets/window_lake_panorama.png';

    for (let i = 0; i < 65; i++) {
      this.particles.push({
        x: Math.random(),
        y: Math.random(),
        speed: 0.22 + Math.random() * 0.45,
        size: 1.5 + Math.random() * 2.5,
        phase: Math.random() * Math.PI * 2,
      });
    }

    this.bindEvents();
  }

  public get isOpen(): boolean {
    return this.active;
  }

  public open(scene: WindowViewScene): void {
    this.scene = scene;
    this.active = true;
    this.pureMode = false;
    this.pan = 0;
    this.vel = 0;
    this.hasDragged = false;
    this.root.classList.remove('hidden', 'pure-scenic');
    this.pureBtn.textContent = '👁️ 纯享模式';
    this.swipeHint.classList.remove('fade-out');
    document.body.classList.add('window-view-active');
    this.resizeCanvas();
    this.updateEnvLabel();
    this.startLoop();
  }

  public close(): void {
    if (!this.active) return;
    this.active = false;
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.root.classList.add('hidden');
    document.body.classList.remove('window-view-active');
    this.hooks.onClose();
  }

  public syncEnv(): void {
    if (this.active) this.updateEnvLabel();
  }

  private updateEnvLabel(): void {
    const { timeOfDay, weather } = this.hooks.getEnv();
    const todTxt =
      timeOfDay === 'night' ? '🌙 深夜' : timeOfDay === 'dusk' ? '🌇 黄昏' : '☀️ 白天';
    const wTxt =
      weather === 'snow' ? '❄️ 下雪' : weather === 'rain' ? '🌧️ 下雨' : '✨ 晴朗';
    const sceneTxt = this.scene === 'yard' ? '庭院花房' : '湖畔林地';
    this.statusPill.textContent = `${sceneTxt} · ${todTxt} · ${wTxt}`;
  }

  private bindEvents(): void {
    this.root.querySelector('#wv-exit-btn')!.addEventListener('click', () => this.close());
    this.root.querySelector('#wv-camera-btn')?.addEventListener('click', () => {
      this.hooks.onCapture?.(this.canvas, this.scene);
    });
    this.pureBtn.addEventListener('click', () => {
      this.pureMode = !this.pureMode;
      this.root.classList.toggle('pure-scenic', this.pureMode);
      this.pureBtn.textContent = this.pureMode ? '👁️ 恢复界面' : '👁️ 纯享模式';
    });

    const onDown = (clientX: number) => {
      this.dragging = true;
      this.lastPointerX = clientX;
      this.vel = 0;
      if (!this.hasDragged) {
        this.hasDragged = true;
        this.swipeHint.classList.add('fade-out');
      }
    };

    const onMove = (clientX: number) => {
      if (!this.dragging) return;
      const dx = clientX - this.lastPointerX;
      this.lastPointerX = clientX;
      const sensitivity = 2.1 / Math.max(320, window.innerWidth);
      const deltaPan = -dx * sensitivity;
      this.pan += deltaPan;
      this.vel = deltaPan;
    };

    const onUp = () => {
      this.dragging = false;
    };

    this.canvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.canvas.setPointerCapture(e.pointerId);
      onDown(e.clientX);
    });
    this.canvas.addEventListener('pointermove', (e) => onMove(e.clientX));
    this.canvas.addEventListener('pointerup', onUp);
    this.canvas.addEventListener('pointercancel', onUp);

    window.addEventListener('resize', () => {
      if (this.active) this.resizeCanvas();
    });

    window.addEventListener('keydown', (e) => {
      if (!this.active) return;
      if (e.key === 'Escape') {
        this.close();
      } else if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        this.vel = -0.024;
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        this.vel = 0.024;
      }
    });
  }

  private resizeCanvas(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    this.canvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
    this.canvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
  }

  private startLoop(): void {
    if (this.rafId !== null) window.cancelAnimationFrame(this.rafId);
    let lastTs = performance.now();
    const tick = (now: number) => {
      if (!this.active) return;
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      if (!this.dragging) {
        this.pan += this.vel;
        this.vel *= Math.pow(0.06, dt);
        if (Math.abs(this.vel) < 0.0002) this.vel = 0;

        // Soft edge spring bounce back into [-1, 1]
        if (this.pan < -1) {
          this.pan += (-1 - this.pan) * Math.min(1, dt * 10);
          this.vel *= 0.5;
        } else if (this.pan > 1) {
          this.pan += (1 - this.pan) * Math.min(1, dt * 10);
          this.vel *= 0.5;
        }
      } else {
        this.pan = Math.max(-1.14, Math.min(1.14, this.pan));
      }

      this.renderFrame(now / 1000, dt);
      this.rafId = window.requestAnimationFrame(tick);
    };
    this.rafId = window.requestAnimationFrame(tick);
  }

  private renderFrame(timeSec: number, dt: number): void {
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;
    const { timeOfDay, weather } = this.hooks.getEnv();

    ctx.save();
    ctx.imageSmoothingEnabled = false;

    // Layer 1: Mid-far Panorama (21:9 image or procedural pixel fallback)
    const img = this.scene === 'yard' ? this.yardImg : this.lakeImg;
    const ready = img.complete && img.naturalWidth > 0;
    const aspect = ready ? img.naturalWidth / img.naturalHeight : 21 / 9;
    const drawH = h;
    const drawW = Math.max(w * 1.38, drawH * aspect);
    const maxShift = Math.max(40, (drawW - w) * 0.5);
    const bgOffsetX = Math.round((w - drawW) * 0.5 - this.pan * maxShift);

    if (ready) {
      ctx.drawImage(img, bgOffsetX, 0, drawW, drawH);
    } else {
      this.drawProceduralFallback(ctx, bgOffsetX, drawW, drawH, timeSec);
    }

    // Layer 2: Real-Time Time-of-Day & Weather Atmosphere
    this.drawAtmosphereLayer(ctx, w, h, timeOfDay, weather, timeSec, dt, bgOffsetX, drawW);

    // Layer 3: Foreground Warm-Wood Window Frame & Glass Parallax
    this.drawWindowFrameForeground(ctx, w, h, -this.pan * maxShift * 0.14);

    ctx.restore();
  }

  private drawProceduralFallback(
    ctx: CanvasRenderingContext2D,
    ox: number,
    dw: number,
    dh: number,
    timeSec: number
  ): void {
    // Soft sky + distant hills + cozy yard/lake pixel silhouette fallback
    const sky = ctx.createLinearGradient(0, 0, 0, dh * 0.6);
    sky.addColorStop(0, '#9bd0e8');
    sky.addColorStop(1, '#f4e3b8');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, this.canvas.width, dh);

    ctx.fillStyle = '#6c9c73';
    ctx.fillRect(ox, Math.round(dh * 0.52), dw, dh * 0.48);

    if (this.scene === 'yard') {
      // Greenhouse silhouette + swing
      ctx.fillStyle = '#e7f5f2';
      ctx.fillRect(Math.round(ox + dw * 0.62), Math.round(dh * 0.38), Math.round(dw * 0.18), Math.round(dh * 0.28));
      ctx.fillStyle = '#8b5a34';
      ctx.fillRect(Math.round(ox + dw * 0.22), Math.round(dh * 0.44), Math.round(dw * 0.12), Math.round(dh * 0.22));
    } else {
      // Shimmering lake water + wooden pier
      ctx.fillStyle = '#4e8ca8';
      ctx.fillRect(ox, Math.round(dh * 0.56), dw, dh * 0.44);
      const shimmer = Math.sin(timeSec * 2.5) * 10;
      ctx.fillStyle = 'rgba(255, 240, 188, 0.45)';
      ctx.fillRect(Math.round(ox + dw * 0.48 + shimmer), Math.round(dh * 0.64), Math.round(dw * 0.14), 6);
      ctx.fillStyle = '#8b5a34';
      ctx.fillRect(Math.round(ox + dw * 0.34), Math.round(dh * 0.62), Math.round(dw * 0.18), Math.round(dh * 0.08));
    }
  }

  private drawAtmosphereLayer(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    tod: TimeOfDay,
    weather: WeatherType,
    timeSec: number,
    dt: number,
    bgOffsetX: number,
    drawW: number
  ): void {
    if (tod === 'dusk') {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, 'rgba(130, 68, 128, 0.26)');
      grad.addColorStop(0.55, 'rgba(245, 134, 78, 0.26)');
      grad.addColorStop(1, 'rgba(84, 44, 24, 0.18)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    } else if (tod === 'night') {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, 'rgba(10, 18, 48, 0.62)');
      grad.addColorStop(0.65, 'rgba(18, 28, 62, 0.48)');
      grad.addColorStop(1, 'rgba(12, 16, 36, 0.44)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Twinkling night stars in upper sky
      for (let i = 0; i < 28; i++) {
        const sx = ((i * 173) % 100) / 100 * w;
        const sy = ((i * 89) % 36) / 100 * h;
        const alpha = 0.35 + 0.65 * Math.abs(Math.sin(timeSec * 1.8 + i));
        ctx.fillStyle = `rgba(255, 248, 214, ${alpha})`;
        ctx.fillRect(Math.round(sx), Math.round(sy), 3, 3);
      }

      // Warm greenhouse string lights (yard) or floating fireflies (lake)
      if (this.scene === 'yard') {
        for (let i = 0; i < 12; i++) {
          const lx = bgOffsetX + drawW * (0.56 + i * 0.022);
          const ly = h * (0.45 + Math.sin(i * 0.7) * 0.025);
          const pulse = 0.45 + 0.45 * Math.sin(timeSec * 3.1 + i);
          ctx.fillStyle = `rgba(255, 218, 122, ${pulse * 0.42})`;
          ctx.beginPath();
          ctx.arc(lx, ly, 16, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fff3b8';
          ctx.fillRect(Math.round(lx - 2), Math.round(ly - 2), 4, 4);
        }
      } else {
        for (let i = 0; i < 18; i++) {
          const fx = bgOffsetX + drawW * (0.14 + ((i * 0.047 + Math.sin(timeSec * 0.6 + i) * 0.015)));
          const fy = h * (0.52 + Math.cos(timeSec * 1.1 + i * 1.3) * 0.08);
          const pulse = 0.35 + 0.65 * Math.abs(Math.sin(timeSec * 2.4 + i * 0.9));
          ctx.fillStyle = `rgba(255, 232, 128, ${pulse * 0.48})`;
          ctx.beginPath();
          ctx.arc(fx, fy, 11, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#fff9c4';
          ctx.fillRect(Math.round(fx - 2), Math.round(fy - 2), 4, 4);
        }
      }
    }

    // Weather particles (Rain / Snow)
    if (weather === 'rain' || weather === 'snow') {
      for (const p of this.particles) {
        p.y += p.speed * dt * (weather === 'rain' ? 2.4 : 0.42);
        p.x += (weather === 'rain' ? -0.14 : Math.sin(timeSec * 1.5 + p.phase) * 0.04) * dt;
        if (p.y > 1.05) {
          p.y = -0.05;
          p.x = Math.random();
        }
        if (p.x < -0.05) p.x = 1.05;
        if (p.x > 1.05) p.x = -0.05;

        const px = Math.round(p.x * w);
        const py = Math.round(p.y * h);
        if (weather === 'rain') {
          ctx.strokeStyle = 'rgba(204, 234, 255, 0.55)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(px, py);
          ctx.lineTo(px - 6, py + 18);
          ctx.stroke();
        } else {
          ctx.fillStyle = 'rgba(255, 255, 255, 0.88)';
          ctx.fillRect(px, py, Math.round(p.size * 2), Math.round(p.size * 2));
        }
      }
    }
  }

  private drawWindowFrameForeground(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    parallaxX: number
  ): void {
    const sillH = Math.max(26, Math.round(h * 0.055));
    const jambW = Math.max(20, Math.round(w * 0.028));
    const mulW = Math.max(12, Math.round(w * 0.012));

    // Subtle diagonal glass reflection sheen
    ctx.fillStyle = 'rgba(255, 252, 240, 0.06)';
    ctx.beginPath();
    ctx.moveTo(w * 0.14 + parallaxX * 0.5, 0);
    ctx.lineTo(w * 0.25 + parallaxX * 0.5, 0);
    ctx.lineTo(w * 0.09 + parallaxX * 0.5, h);
    ctx.lineTo(-w * 0.02 + parallaxX * 0.5, h);
    ctx.closePath();
    ctx.fill();

    // Vertical warm-wood mullions with subtle foreground parallax
    const mul1X = Math.round(w * 0.31 + parallaxX);
    const mul2X = Math.round(w * 0.69 + parallaxX);
    for (const mx of [mul1X, mul2X]) {
      ctx.fillStyle = 'rgba(58, 36, 27, 0.72)';
      ctx.fillRect(mx - mulW * 0.5 - 2, 0, mulW + 4, h - sillH);
      ctx.fillStyle = 'rgba(138, 86, 48, 0.78)';
      ctx.fillRect(mx - mulW * 0.5, 0, mulW, h - sillH);
    }

    // Outer top, left, right warm walnut window frame
    ctx.fillStyle = '#4a2b18';
    ctx.fillRect(0, 0, w, Math.round(jambW * 0.55));
    ctx.fillRect(0, 0, jambW, h);
    ctx.fillRect(w - jambW, 0, jambW, h);

    // Cozy bottom wooden windowsill
    ctx.fillStyle = '#3a241b';
    ctx.fillRect(0, h - sillH - 4, w, 4);
    ctx.fillStyle = '#8b5832';
    ctx.fillRect(0, h - sillH, w, sillH);
    ctx.fillStyle = '#b67d4c';
    ctx.fillRect(0, h - sillH, w, 6);
  }
}
