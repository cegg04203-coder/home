import {
  formatFloorCode,
  type CharacterId,
  type CostumeId,
  type FloorId,
  type Painting,
  type RadioState,
  type StickyNote,
  type TimeOfDay,
  type WeatherType,
} from '../types';
import { HEALING_QUOTES } from '../data/quotes';
import { ALL_FLOOR_MAPS } from '../data/villaMaps';
import { COSTUME_CATALOG } from '../engine/costumeBaker';
import { formatLocalClock, getSystemTimeOfDay, getTimeOfDayMeta } from '../systems/timeOfDay';
import { PIXEL_PALETTE, floodFill32 } from './minigames';

interface CellarCurio {
  id: string;
  icon: string;
  name: string;
  tag: string;
  story: string;
}

const CELLAR_CURIOS: CellarCurio[] = [
  {
    id: 'vinyl',
    icon: '💿',
    name: '初版暖木黑胶唱片',
    tag: '声音记忆',
    story: '背面写着一行小字：“雨天播放 A 面第 3 首，适合配一杯刚拉好花的热拿铁。”',
  },
  {
    id: 'starjar',
    icon: '✨',
    name: '三楼收集的星光玻璃瓶',
    tag: '夜空珍藏',
    story: '装满了一点点三楼观星露台的微风与流星余晖，在地下室的暖灯下会悄悄发亮。',
  },
  {
    id: 'polaroid',
    icon: '📷',
    name: '泛黄的双人拍立得',
    tag: '小屋纪念',
    story: '定格了第一天搬进这栋 150㎡ 四层暖木大别墅的傍晚，橘猫正懒洋洋趴在窗边。',
  },
  {
    id: 'whisker',
    icon: '🐱',
    name: '小橘猫掉落的幸运胡须',
    tag: '萌宠彩蛋',
    story: '据说捡到猫咪自然掉落的胡须并好好收在珍藏柜里，会带来一整年的温柔好运。',
  },
  {
    id: 'candle',
    icon: '🕯️',
    name: '雪松与琥珀香薰蜡烛',
    tag: '私密氛围',
    story: '点亮后空气里弥漫着淡淡的旧木头、雨后苔藓与温热红茶的静谧气息。',
  },
  {
    id: 'mug',
    icon: '🏺',
    name: '手作粗陶双耳杯',
    tag: '生活器物',
    story: '杯身留有微微不规则的手捏指印，是某个安静周末一起揉泥烧制出来的孤品。',
  },
];

interface ConstellationDef {
  name: string;
  latin: string;
  desc: string;
  stars: Array<[number, number]>; // normalized 0.15..0.85
  edges: Array<[number, number]>;
}

const CONSTELLATIONS: ConstellationDef[] = [
  {
    name: '猎户座',
    latin: 'Orion',
    desc: '冬夜最温暖耀眼的星座，腰带上的三颗星像小屋里三盏并排亮起的暖黄壁灯。',
    stars: [[0.32, 0.24], [0.66, 0.28], [0.43, 0.50], [0.50, 0.49], [0.57, 0.48], [0.35, 0.76], [0.68, 0.72]],
    edges: [[0, 2], [1, 4], [2, 3], [3, 4], [2, 5], [4, 6], [0, 1], [5, 6]],
  },
  {
    name: '仙后座',
    latin: 'Cassiopeia',
    desc: '在北天静静舒展的“W”形星链，无论季节更迭，总会温柔守望在屋顶之上。',
    stars: [[0.20, 0.42], [0.36, 0.62], [0.50, 0.44], [0.66, 0.60], [0.80, 0.36]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4]],
  },
  {
    name: '天琴座',
    latin: 'Lyra',
    desc: '织女星散发着清澈银蓝微光，仿佛晚风里轻轻拨动的一首安静小夜曲。',
    stars: [[0.34, 0.28], [0.48, 0.38], [0.60, 0.42], [0.56, 0.66], [0.44, 0.62]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 1]],
  },
  {
    name: '天鹅座',
    latin: 'Cygnus',
    desc: '展开双翼掠过银河的北十字星，愿今晚的梦境也像羽毛一样轻盈松软。',
    stars: [[0.50, 0.22], [0.50, 0.48], [0.50, 0.76], [0.24, 0.44], [0.76, 0.52]],
    edges: [[0, 1], [1, 2], [3, 1], [1, 4]],
  },
  {
    name: '小熊座',
    latin: 'Ursa Minor',
    desc: '尾端的北极星永远指向归途，走得再远，推开门依然有人为你留着一盏灯。',
    stars: [[0.76, 0.26], [0.64, 0.36], [0.54, 0.45], [0.46, 0.55], [0.30, 0.52], [0.26, 0.68], [0.42, 0.70]],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 3]],
  },
];

export interface FeatureModalsHooks {
  getLocalName: () => string;
  getLocalFloor: () => FloorId;
  getPartnerFloorInfo: () => { connected: boolean; floor: FloorId; name: string };
  getPlayerAppearance: () => { character: CharacterId; costume: CostumeId };
  getPreviewSpriteCanvas: (character: CharacterId, costume: CostumeId) => HTMLCanvasElement;
  getRadio: () => RadioState;
  getNotes: () => StickyNote[];
  getPaintings: () => Painting[];
  getEnv: () => { timeOfDay: TimeOfDay; weather: WeatherType; autoTimeOfDay: boolean };
  onSelectFloor: (floor: FloorId) => void;
  onElevatorClose: () => void;
  onSelectCharacter: (character: CharacterId) => void;
  onSelectCostume: (costume: CostumeId) => void;
  onCraftComplete: (item: 'coffee' | 'cake') => void;
  onCraftStepSfx: (kind: 'grind' | 'steam' | 'mix' | 'bake') => void;
  onStarWish: (wishText: string, constellationName: string) => void;
  onRadioChange: (next: RadioState) => void;
  onImportAudioFile: (file: File) => Promise<void>;
  onToggleTrackPlay: () => void;
  onAddNote: (text: string, color: StickyNote['color']) => void;
  onDeleteNote: (id: string) => void;
  onSaveStudioPainting: (painting: Painting) => void;
  onDeletePainting: (id: string) => void;
  onEnvChange: (timeOfDay: TimeOfDay, weather: WeatherType, autoTimeOfDay: boolean) => void;
  onPageTurnSfx: () => void;
  onToast: (msg: string) => void;
}

export class VillaFeatureModals {
  private overlay: HTMLDivElement;
  private card: HTMLDivElement;
  private hooks: FeatureModalsHooks;
  private currentModal:
    | 'none'
    | 'radio'
    | 'fridge'
    | 'window'
    | 'bookshelf'
    | 'gallery'
    | 'easel'
    | 'elevator'
    | 'wardrobe'
    | 'craft'
    | 'telescope'
    | 'cabinet' = 'none';
  private activeGalleryIdx = 0;
  private currentQuoteIdx = 0;
  private currentConstellationIdx = 0;
  private activeCurioId = CELLAR_CURIOS[0].id;

  // Free-draw easel state
  private easelPixels = new Array<string>(1024).fill('');
  private easelColor = PIXEL_PALETTE[0];
  private easelTool: 'pen' | 'eraser' | 'bucket' = 'pen';
  private easelUndo: string[][] = [];

  // Step-by-step crafting state
  private craftKind: 'coffee' | 'cake' = 'coffee';
  private craftStep: 0 | 1 | 2 = 0; // 0 = ready for step1, 1 = step1 done / ready for step2, 2 = finished!
  private craftBusy = false;
  private craftTimer: number | null = null;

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
    const wasElevator = this.currentModal === 'elevator';
    if (this.craftTimer !== null) {
      clearInterval(this.craftTimer);
      this.craftTimer = null;
    }
    this.craftBusy = false;
    this.currentModal = 'none';
    this.overlay.classList.add('hidden');
    if (wasElevator) {
      this.hooks.onElevatorClose();
    }
  }

  public refreshIfOpen(): void {
    if (this.currentModal === 'radio') this.openRadio();
    else if (this.currentModal === 'fridge') this.openFridge();
    else if (this.currentModal === 'window') this.openWindowControl();
    else if (this.currentModal === 'gallery') this.openGallerySlot(this.activeGalleryIdx);
    else if (this.currentModal === 'elevator') this.openElevator();
    else if (this.currentModal === 'wardrobe') this.openWardrobe();
    else if (this.currentModal === 'cabinet') this.openCollectionCabinet();
  }

  // === A. 4-Floor Villa Elevator Panel (B1 / 1F / 2F / 3F) ===
  public openElevator(): void {
    this.currentModal = 'elevator';
    this.overlay.classList.remove('hidden');
    const curFloor = this.hooks.getLocalFloor();
    const partner = this.hooks.getPartnerFloorInfo();

    const floorsTopDown = [...ALL_FLOOR_MAPS].sort((a, b) => b.floor - a.floor);

    this.card.className = 'modal-card';
    this.card.innerHTML = `
      <div class="modal-header">
        <h3>⬆️ 四层暖木别墅电梯（B1 / 1F / 2F / 3F）</h3>
        <button type="button" class="icon-close-btn" data-close>✕</button>
      </div>
      <p class="modal-desc">请选择目标楼层，电梯门将缓缓合上并平稳送达（联机伙伴将实时看到你所在楼层）。</p>
      <div class="elevator-panel">
        ${floorsTopDown
          .map((m) => {
            const code = formatFloorCode(m.floor);
            const isHere = m.floor === curFloor;
            const partnerHere = partner.connected && partner.floor === m.floor;
            return `
              <button type="button" class="elevator-floor-btn ${isHere ? 'current' : ''} ${m.isBasement ? 'basement' : ''}" data-floor="${m.floor}">
                <span class="elev-num">${code}</span>
                <span class="elev-info">
                  <strong>${m.title}</strong>
                  <small>${m.subtitle}</small>
                </span>
                <span class="elev-badges">
                  ${isHere ? '<span class="elev-tag here">当前楼层</span>' : '<span class="elev-tag go">前往 ▶</span>'}
                  ${partnerHere ? `<span class="elev-tag partner">伙伴在此层</span>` : ''}
                </span>
              </button>
            `;
          })
          .join('')}
      </div>
    `;

    this.card.querySelector('[data-close]')!.addEventListener('click', () => this.close());
    this.card.querySelectorAll<HTMLButtonElement>('[data-floor]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetFloor = Number(btn.dataset.floor) as FloorId;
        if (targetFloor === curFloor) {
          this.hooks.onToast(`您目前就在 ${formatFloorCode(curFloor)} 哦～`);
          this.close();
          return;
        }
        this.currentModal = 'none';
        this.overlay.classList.add('hidden');
        this.hooks.onSelectFloor(targetFloor);
      });
    });
  }

  // === A2. B1 Underground Collection & Curio Display Cabinet ===
  public openCollectionCabinet(): void {
    this.currentModal = 'cabinet';
    this.overlay.classList.remove('hidden');
    const notes = this.hooks.getNotes();
    const paintings = this.hooks.getPaintings();
    const selected = CELLAR_CURIOS.find((c) => c.id === this.activeCurioId) ?? CELLAR_CURIOS[0];

    this.card.className = 'modal-card modal-wide';
    this.card.innerHTML = `
      <div class="modal-header">
        <h3>🏺 B1 暖木时光珍藏柜 · 收藏展示区</h3>
        <button type="button" class="icon-close-btn" data-close>✕</button>
      </div>
      <div class="cabinet-stats-row">
        <div class="cab-stat"><span>🖼️ 像素画收藏</span><strong>${paintings.length} 幅</strong></div>
        <div class="cab-stat"><span>📌 共享便签</span><strong>${notes.length} 张</strong></div>
        <div class="cab-stat"><span>👗 衣帽间套装</span><strong>${COSTUME_CATALOG.length} 套</strong></div>
      </div>

      <div class="cabinet-grid">
        ${CELLAR_CURIOS.map(
          (c) => `
            <button type="button" class="curio-card ${c.id === selected.id ? 'active' : ''}" data-curio="${c.id}">
              <span class="curio-icon">${c.icon}</span>
              <span class="curio-name">${c.name}</span>
              <span class="curio-tag">${c.tag}</span>
            </button>
          `
        ).join('')}
      </div>

      <div class="curio-story-box">
        <div class="curio-story-head">${selected.icon} <strong>${selected.name}</strong> <span class="book-tag" style="margin:0 0 0 6px;"># ${selected.tag}</span></div>
        <p>${selected.story}</p>
      </div>
    `;

    this.card.querySelector('[data-close]')!.addEventListener('click', () => this.close());
    this.card.querySelectorAll<HTMLButtonElement>('[data-curio]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeCurioId = btn.dataset.curio!;
        this.hooks.onPageTurnSfx();
        this.openCollectionCabinet();
      });
    });
  }

  // === B. Decoupled Wardrobe Modal (Character Identity vs 5 Costumes + Live Pixel Preview) ===
  public openWardrobe(): void {
    this.currentModal = 'wardrobe';
    this.overlay.classList.remove('hidden');
    const app = this.hooks.getPlayerAppearance();

    this.card.className = 'modal-card modal-wide';
    this.card.innerHTML = `
      <div class="modal-header">
        <h3>👗 暖木衣帽间 · 角色形象与自由换装</h3>
        <button type="button" class="icon-close-btn" data-close>✕</button>
      </div>
      <div class="wardrobe-layout">
        <div class="wardrobe-preview-col">
          <div class="wardrobe-stage">
            <canvas id="wardrobe-preview-canvas" width="144" height="168"></canvas>
          </div>
          <div class="wardrobe-preview-note">
            当前形象：<strong>${app.character === 'milo' ? 'Milo（栗色短发）' : 'Lin（黑茶齐肩发）'}</strong><br/>
            当前穿搭：<strong>${COSTUME_CATALOG.find((c) => c.id === app.costume)?.name ?? ''}</strong>
          </div>
          <div class="char-switch-box">
            <div class="sub-section-title">角色形象（发型独立保留）</div>
            <div class="char-toggle-row">
              <button type="button" class="char-pill ${app.character === 'milo' ? 'active' : ''}" data-char="milo">👦 Milo 栗色短发</button>
              <button type="button" class="char-pill ${app.character === 'lin' ? 'active' : ''}" data-char="lin">👧 Lin 黑茶齐肩发</button>
            </div>
          </div>
        </div>

        <div class="wardrobe-list-col">
          <div class="sub-section-title">服装造型（保留原发型 · 联机实时同步）</div>
          <div class="costume-grid">
            ${COSTUME_CATALOG.map(
              (c) => `
                <button type="button" class="costume-card ${app.costume === c.id ? 'active' : ''}" data-costume="${c.id}">
                  <div class="costume-top">
                    <span class="costume-name">${c.name}</span>
                    <span class="costume-tag">${c.tag}</span>
                  </div>
                  <div class="costume-swatches">
                    ${c.swatch.map((hex) => `<span class="c-dot" style="background:${hex}"></span>`).join('')}
                  </div>
                  <div class="costume-desc">${c.desc}</div>
                </button>
              `
            ).join('')}
          </div>
        </div>
      </div>
    `;

    // Render crisp live pixel preview (Front S + 3/4 SE side-by-side)
    const previewCanvas = this.card.querySelector<HTMLCanvasElement>('#wardrobe-preview-canvas')!;
    const pctx = previewCanvas.getContext('2d')!;
    pctx.imageSmoothingEnabled = false;
    pctx.clearRect(0, 0, previewCanvas.width, previewCanvas.height);
    const sheet = this.hooks.getPreviewSpriteCanvas(app.character, app.costume);
    // Draw SE idle frame scaled 2x cleanly in center
    pctx.drawImage(sheet, 0, 7 * 80, 64, 80, 8, 4, 128, 160);

    this.card.querySelector('[data-close]')!.addEventListener('click', () => this.close());
    this.card.querySelectorAll<HTMLButtonElement>('[data-char]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.hooks.onSelectCharacter(btn.dataset.char as CharacterId);
        this.openWardrobe();
      });
    });
    this.card.querySelectorAll<HTMLButtonElement>('[data-costume]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.hooks.onSelectCostume(btn.dataset.costume as CostumeId);
        this.openWardrobe();
      });
    });
  }

  // === C. Step-by-Step Coffee & Strawberry Cake Crafting Modal ===
  public openCraft(kind: 'coffee' | 'cake'): void {
    this.currentModal = 'craft';
    this.craftKind = kind;
    this.craftStep = 0;
    this.craftBusy = false;
    if (this.craftTimer !== null) {
      clearInterval(this.craftTimer);
      this.craftTimer = null;
    }
    this.overlay.classList.remove('hidden');
    this.renderCraftModal();
  }

  private renderCraftModal(progressPct = 0, progressNote = ''): void {
    const isCoffee = this.craftKind === 'coffee';
    const title = isCoffee ? '☕ 意式咖啡吧 · 手冲热拿铁' : '🍰 甜品烘焙台 · 制作草莓蛋糕';
    const step1 = isCoffee
      ? {
          title: '步骤 1 · 研磨咖啡豆与意式萃取',
          desc: '现磨深烘咖啡豆，9Bar 压力萃取香气四溢的浓缩 Espresso。',
          btn: '☕ 开始研磨与萃取',
          doing: '正在细磨咖啡豆并萃取金色浓缩油脂...',
          sfx: 'grind' as const,
        }
      : {
          title: '步骤 1 · 准备海绵面糊与鲜切草莓',
          desc: '打发鸡蛋牛奶面糊，挑选饱满香甜的新鲜草莓切片备用。',
          btn: '🥣 搅拌面糊并切草莓',
          doing: '正在轻柔搅拌海绵面糊并切好草莓片...',
          sfx: 'mix' as const,
        };
    const step2 = isCoffee
      ? {
          title: '步骤 2 · 加热牛奶与丝滑拉花',
          desc: '蒸汽棒打发出绵密微泡热奶，缓缓注入浓缩咖啡勾勒爱心拉花。',
          btn: '🥛 加热鲜奶并拉花',
          doing: '蒸汽滋滋作响，绵密热奶正在融合拉花...',
          sfx: 'steam' as const,
        }
      : {
          title: '步骤 2 · 暖炉烘烤与抹奶油装饰',
          desc: '送入烤箱烘烤出松软戚风胚，厚涂动物淡奶油并点缀整颗大草莓。',
          btn: '🎂 烘烤并抹奶油装饰',
          doing: '烤箱散发出暖甜香气，正在抹平奶油装饰草莓...',
          sfx: 'bake' as const,
        };

    this.card.className = 'modal-card';
    this.card.innerHTML = `
      <div class="modal-header">
        <h3>${title}</h3>
        <button type="button" class="icon-close-btn" data-close>✕</button>
      </div>

      <div class="craft-steps">
        <div class="craft-step-card ${this.craftStep >= 1 ? 'done' : 'active'}">
          <div class="craft-step-head">
            <span class="craft-badge">${this.craftStep >= 1 ? '✓' : '1'}</span>
            <strong>${step1.title}</strong>
          </div>
          <p>${step1.desc}</p>
          ${
            this.craftStep === 0
              ? `<button type="button" class="btn-primary full-w" id="craft-do-1" ${this.craftBusy ? 'disabled' : ''}>${step1.btn}</button>`
              : '<div class="craft-done-tag">✅ 已完成第一步</div>'
          }
        </div>

        <div class="craft-step-card ${this.craftStep >= 2 ? 'done' : this.craftStep === 1 ? 'active' : 'locked'}">
          <div class="craft-step-head">
            <span class="craft-badge">${this.craftStep >= 2 ? '✓' : '2'}</span>
            <strong>${step2.title}</strong>
          </div>
          <p>${step2.desc}</p>
          ${
            this.craftStep === 1
              ? `<button type="button" class="btn-warm full-w" id="craft-do-2" ${this.craftBusy ? 'disabled' : ''}>${step2.btn}</button>`
              : this.craftStep >= 2
                ? '<div class="craft-done-tag">✅ 装饰完成，香气扑鼻！</div>'
                : '<div class="craft-lock-tag">请先完成步骤 1</div>'
          }
        </div>

        ${
          this.craftBusy
            ? `
          <div class="craft-progress-box">
            <div class="craft-progress-label">${progressNote} (${Math.round(progressPct)}%)</div>
            <div class="craft-progress-track">
              <div class="craft-progress-fill" style="width:${progressPct}%"></div>
            </div>
          </div>
        `
            : ''
        }

        ${
          this.craftStep === 2
            ? `
          <div class="craft-finish-box">
            <div class="craft-finish-icon">${isCoffee ? '☕✨' : '🍰🍓'}</div>
            <div class="craft-finish-text">${isCoffee ? '一杯带着爱心拉花的热拿铁做好啦！' : '一块松软香甜的草莓奶油蛋糕做好啦！'}</div>
            <button type="button" class="btn-primary full-w" id="craft-pickup">
              ${isCoffee ? '☕ 端起热拿铁（走到餐桌按 E 放下）' : '🍰 端起草莓蛋糕（走到餐桌按 E 放下）'}
            </button>
          </div>
        `
            : ''
        }
      </div>
    `;

    this.card.querySelector('[data-close]')!.addEventListener('click', () => this.close());

    const runStep = (targetStep: 1 | 2, note: string, sfx: 'grind' | 'steam' | 'mix' | 'bake') => {
      if (this.craftBusy) return;
      this.craftBusy = true;
      this.hooks.onCraftStepSfx(sfx);
      const start = performance.now();
      const durationMs = 1200;
      this.renderCraftModal(5, note);

      this.craftTimer = window.setInterval(() => {
        const pct = Math.min(100, ((performance.now() - start) / durationMs) * 100);
        const fill = this.card.querySelector<HTMLDivElement>('.craft-progress-fill');
        const label = this.card.querySelector<HTMLDivElement>('.craft-progress-label');
        if (fill) fill.style.width = `${pct}%`;
        if (label) label.textContent = `${note} (${Math.round(pct)}%)`;

        if (pct >= 100) {
          if (this.craftTimer !== null) {
            clearInterval(this.craftTimer);
            this.craftTimer = null;
          }
          this.craftBusy = false;
          this.craftStep = targetStep;
          this.renderCraftModal();
        }
      }, 45);
    };

    this.card.querySelector('#craft-do-1')?.addEventListener('click', () => runStep(1, step1.doing, step1.sfx));
    this.card.querySelector('#craft-do-2')?.addEventListener('click', () => runStep(2, step2.doing, step2.sfx));
    this.card.querySelector('#craft-pickup')?.addEventListener('click', () => {
      const item = this.craftKind;
      this.close();
      this.hooks.onCraftComplete(item);
    });
  }

  // === D. 3F Stargazing Telescope Modal ===
  public openTelescope(): void {
    this.currentModal = 'telescope';
    this.overlay.classList.remove('hidden');
    this.renderTelescopeModal();
  }

  private renderTelescopeModal(): void {
    const c = CONSTELLATIONS[this.currentConstellationIdx];
    this.card.className = 'modal-card';
    this.card.innerHTML = `
      <div class="modal-header">
        <h3>🔭 3F 观星露台 · 黄铜天文望远镜</h3>
        <button type="button" class="icon-close-btn" data-close>✕</button>
      </div>
      <div class="telescope-body">
        <canvas id="telescope-canvas" width="240" height="240" class="telescope-lens"></canvas>
        <div class="constellation-title">✨ ${c.name} <small>${c.latin}</small></div>
        <p class="modal-desc" style="text-align:center;">${c.desc}</p>
        <div class="inline-row" style="width:100%; margin-bottom:10px;">
          <input type="text" id="star-wish-input" placeholder="写下今晚的小小心愿（可选）..." maxlength="40" />
          <button type="button" class="btn-primary" id="star-wish-btn">🌠 放飞流星许愿</button>
        </div>
        <button type="button" class="btn-secondary full-w" id="star-next-btn">🔭 转动镜筒观测下一个星座</button>
      </div>
    `;

    const canvas = this.card.querySelector<HTMLCanvasElement>('#telescope-canvas')!;
    const ctx = canvas.getContext('2d')!;
    const drawLens = (meteorT = -1) => {
      ctx.clearRect(0, 0, 240, 240);
      ctx.save();
      ctx.beginPath();
      ctx.arc(120, 120, 114, 0, Math.PI * 2);
      ctx.clip();

      const grad = ctx.createRadialGradient(120, 120, 16, 120, 120, 118);
      grad.addColorStop(0, '#1e2f5e');
      grad.addColorStop(1, '#0b1024');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 240, 240);

      // Background faint pixel stars
      for (let i = 0; i < 48; i++) {
        const sx = (i * 53 + 19) % 220 + 10;
        const sy = (i * 37 + 29) % 220 + 10;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(255,244,210,0.65)' : 'rgba(185,215,255,0.45)';
        ctx.fillRect(sx, sy, 2, 2);
      }

      // Constellation golden connecting lines
      ctx.strokeStyle = 'rgba(246, 212, 132, 0.65)';
      ctx.lineWidth = 1.6;
      for (const [a, b] of c.edges) {
        const p1 = c.stars[a];
        const p2 = c.stars[b];
        ctx.beginPath();
        ctx.moveTo(p1[0] * 240, p1[1] * 240);
        ctx.lineTo(p2[0] * 240, p2[1] * 240);
        ctx.stroke();
      }

      // Bright constellation stars
      for (const [nx, ny] of c.stars) {
        const x = nx * 240;
        const y = ny * 240;
        ctx.fillStyle = 'rgba(255, 232, 158, 0.35)';
        ctx.beginPath();
        ctx.arc(x, y, 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff9de';
        ctx.fillRect(Math.round(x - 2), Math.round(y - 2), 4, 4);
      }

      // Animated shooting star across eyepiece if triggered
      if (meteorT >= 0 && meteorT <= 1) {
        const mx = 220 - meteorT * 200;
        const my = 35 + meteorT * 130;
        ctx.strokeStyle = 'rgba(255, 250, 210, 0.95)';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(mx, my);
        ctx.lineTo(mx + 34, my - 22);
        ctx.stroke();
      }
      ctx.restore();

      // Brass eyepiece rim
      ctx.strokeStyle = '#c89b4b';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(120, 120, 114, 0, Math.PI * 2);
      ctx.stroke();
    };
    drawLens();

    this.card.querySelector('[data-close]')!.addEventListener('click', () => this.close());
    this.card.querySelector('#star-next-btn')!.addEventListener('click', () => {
      this.currentConstellationIdx = (this.currentConstellationIdx + 1) % CONSTELLATIONS.length;
      this.renderTelescopeModal();
    });
    this.card.querySelector('#star-wish-btn')!.addEventListener('click', () => {
      const inp = this.card.querySelector<HTMLInputElement>('#star-wish-input')!;
      const wishText = inp.value.trim() || '愿我们永远拥有温暖的好天气';
      inp.value = '';
      this.hooks.onStarWish(wishText, c.name);
      // Animate shooting star in eyepiece
      const t0 = performance.now();
      const anim = (now: number) => {
        const p = (now - t0) / 650;
        if (p <= 1 && this.currentModal === 'telescope') {
          drawLens(p);
          requestAnimationFrame(anim);
        } else if (this.currentModal === 'telescope') {
          drawLens(-1);
        }
      };
      requestAnimationFrame(anim);
    });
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

  // === 3. Window Day/Night & Weather Switcher (with System Time Auto Mode!) ===
  public openWindowControl(): void {
    this.currentModal = 'window';
    this.overlay.classList.remove('hidden');
    const env = this.hooks.getEnv();
    const sysTod = getSystemTimeOfDay();
    const sysMeta = getTimeOfDayMeta(sysTod);
    const clock = formatLocalClock();

    this.card.className = 'modal-card';
    this.card.innerHTML = `
      <div class="modal-header">
        <h3>🌤️ 昼夜光影与窗外天气</h3>
        <button type="button" class="icon-close-btn" data-close>✕</button>
      </div>
      <div class="env-body">
        <div class="auto-time-banner ${env.autoTimeOfDay ? 'is-auto' : 'is-manual'}">
          <div>
            <strong>${env.autoTimeOfDay ? '🕒 当前：自动跟随系统时间' : '✋ 当前：手动定格昼夜模式'}</strong>
            <div class="sub-line">
              设备时钟 ${clock}（对应 ${sysMeta.icon} ${sysMeta.label}）· 06:00 白天 / 17:00 黄昏 / 19:30 深夜
            </div>
          </div>
          <button type="button" class="${env.autoTimeOfDay ? 'btn-warm' : 'btn-primary'}" id="btn-auto-time">
            ${env.autoTimeOfDay ? '✓ 已开启自动' : '🕒 跟随系统时间'}
          </button>
        </div>

        <div class="env-section">
          <div class="env-label">手动切换昼夜光影（B1 地下室将始终保留低照度私密暖灯氛围）</div>
          <div class="env-btn-group">
            <button type="button" class="env-choice ${!env.autoTimeOfDay && env.timeOfDay === 'day' ? 'active' : ''}" data-tod="day">☀️ 暖阳白天</button>
            <button type="button" class="env-choice ${!env.autoTimeOfDay && env.timeOfDay === 'dusk' ? 'active' : ''}" data-tod="dusk">🌇 橘色黄昏</button>
            <button type="button" class="env-choice ${!env.autoTimeOfDay && env.timeOfDay === 'night' ? 'active' : ''}" data-tod="night">🌙 星夜月光</button>
          </div>
        </div>
        <div class="env-section">
          <div class="env-label">窗外、二楼阳台与三楼露台天气</div>
          <div class="env-btn-group">
            <button type="button" class="env-choice ${env.weather === 'clear' ? 'active' : ''}" data-w="clear">🌤️ 晴朗微风</button>
            <button type="button" class="env-choice ${env.weather === 'rain' ? 'active' : ''}" data-w="rain">🌧️ 细雨绵绵</button>
            <button type="button" class="env-choice ${env.weather === 'snow' ? 'active' : ''}" data-w="snow">❄️ 轻雪纷飞</button>
          </div>
        </div>
      </div>
    `;

    this.card.querySelector('[data-close]')!.addEventListener('click', () => this.close());
    this.card.querySelector('#btn-auto-time')!.addEventListener('click', () => {
      const cur = this.hooks.getEnv();
      const targetTod = getSystemTimeOfDay();
      this.hooks.onEnvChange(targetTod, cur.weather, true);
      this.openWindowControl();
    });
    this.card.querySelectorAll<HTMLButtonElement>('[data-tod]').forEach((b) => {
      b.addEventListener('click', () => {
        const cur = this.hooks.getEnv();
        this.hooks.onEnvChange(b.dataset.tod as TimeOfDay, cur.weather, false);
        this.openWindowControl();
      });
    });
    this.card.querySelectorAll<HTMLButtonElement>('[data-w]').forEach((b) => {
      b.addEventListener('click', () => {
        const cur = this.hooks.getEnv();
        this.hooks.onEnvChange(cur.timeOfDay, b.dataset.w as WeatherType, cur.autoTimeOfDay);
        this.openWindowControl();
      });
    });
  }

  // === 4. Healing Bookshelf Reader ===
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
      this.currentQuoteIdx =
        (this.currentQuoteIdx + 1 + Math.floor(Math.random() * (HEALING_QUOTES.length - 1))) % HEALING_QUOTES.length;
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
          <p class="modal-desc">可以在一楼客厅玩「像素你画我猜」一键收藏画作，或点击画架创作新画挂上来！</p>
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

  // === 6. Free-Draw Pixel Studio Easel ===
  public openFreeEasel(): void {
    this.currentModal = 'easel';
    this.overlay.classList.remove('hidden');
    this.easelPixels = new Array<string>(1024).fill('');
    this.easelUndo = [];
    this.easelTool = 'pen';

    this.card.className = 'modal-card modal-wide';
    this.card.innerHTML = `
      <div class="modal-header">
        <h3>🎨 自由像素画室（32×32）</h3>
        <button type="button" class="icon-close-btn" data-close>✕</button>
      </div>
      <div class="pictionary-layout">
        <div class="pic-canvas-col">
          <canvas id="easel-canvas" width="320" height="320" class="pixel-draw-canvas"></canvas>
        </div>
        <div class="pic-tools-col">
          <div class="tool-btn-row">
            <button type="button" class="tool-chip active" data-etool="pen">✏️ 画笔</button>
            <button type="button" class="tool-chip" data-etool="bucket">🎨 油漆桶</button>
            <button type="button" class="tool-chip" data-etool="eraser">🧽 橡皮</button>
            <button type="button" class="tool-chip" id="easel-undo">↩ 撤销</button>
            <button type="button" class="tool-chip" id="easel-clear">🗑 清空</button>
          </div>
          <div class="palette-grid" id="easel-palette"></div>
          <input type="text" id="easel-title" placeholder="给你的作品取个名字（如：三楼的星空）" maxlength="20" />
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
        ctx.beginPath();
        ctx.moveTo(i * 10 + 0.5, 0);
        ctx.lineTo(i * 10 + 0.5, 320);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, i * 10 + 0.5);
        ctx.lineTo(320, i * 10 + 0.5);
        ctx.stroke();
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
