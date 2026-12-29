import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { tx } from '../i18n';
import type { CharacterId } from '../types';
import { DreamAudioSynth } from '../systems/dreamAudio';
import type {
  DaffodilBayMood,
  DreamEventPacket,
  DreamRealmId,
  DreamStatePacket,
  WandererActionState,
  WandererPaletteId,
} from '../systems/dreamTypes';
import {
  applySpiritPalette,
  buildCloudIslandsAndHorizon,
  buildDriftBottles,
  buildGlassJellyfishPod,
  buildHiddenMirrorRift,
  createDreamSkyDome,
  createDreamTextureBank,
  createLightSpiritEntity,
  createMirrorLakeFloor,
  DREAM_MEMORY_FRAGMENTS,
  pickDistinctSpiritPalettes,
  resetSpiritTrail,
  setSpiritOrbitMoteCount,
  SPIRIT_PALETTES,
  triggerJellyfishBounce,
  updateDriftBottles,
  updateGlassJellyfishPod,
  updateHiddenMirrorRift,
  updateSpiritVisuals,
  type DreamMemoryFragment,
  type DreamPlatform,
  type DreamTextureBank,
  type DriftBottleEntity,
  type HiddenRiftEntity,
  type JellyfishEntity,
  type LightSpiritEntity,
} from './dreamSceneBuilder';
import {
  buildFireflyStationRealm,
  setStationLampBright,
  triggerStarryTrainPass,
  updateFireflyStationRealm,
  type FireflyStationRealm,
} from './dreamSecondRealm';
import {
  applyTravelerPalette,
  createLanternTravelerEntity,
  pickDistinctTravelerPalettes,
  TRAVELER_PALETTES,
  updateLanternTravelerVisuals,
  type LanternTravelerEntity,
} from './dreamLanternTraveler';
import {
  buildDaffodilBayRealm,
  daffodilTerrainH,
  type DaffodilBayRealm,
} from './dreamThirdRealm';
import {
  applyWandererPalette,
  createLakeWandererEntity,
  pickDistinctWandererPalettes,
  updateLakeWandererVisuals,
  WANDERER_PALETTES,
  type LakeWandererEntity,
} from './dreamLakeWanderer';

export interface DreamWorldCallbacks {
  getLocalProfile: () => { id: string; name: string; outfit: CharacterId };
  getRemoteProfile: () => { id: string; name: string; outfit: CharacterId } | null;
  isOnlineConnected: () => boolean;
  isHostRole: () => boolean;
  sendDreamEvent: (ev: DreamEventPacket) => void;
  sendDreamState: (st: DreamStatePacket) => void;
  onEnterDreamActive: () => void;
  onWakeBackToVilla: (wokenByName?: string) => void;
  onToast: (msg: string) => void;
}

interface ActiveWaterRipple {
  mesh: THREE.Mesh;
  active: boolean;
  age: number;
  maxAge: number;
  startScale: number;
  endScale: number;
  peakOpacity: number;
}

interface ActiveWishBubble {
  id: string;
  group: THREE.Group;
  sphereMat: THREE.MeshPhysicalMaterial;
  labelMat: THREE.SpriteMaterial;
  labelTex: THREE.CanvasTexture;
  baseX: number;
  baseZ: number;
  y: number;
  age: number;
  maxAge: number;
  phase: number;
}

interface ActiveShootingStar {
  line: THREE.Line;
  positions: Float32Array;
  mat: THREE.LineBasicMaterial;
  start: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
}

interface ActiveRainbowBubble {
  mesh: THREE.Mesh;
  mat: THREE.MeshPhysicalMaterial;
  vel: THREE.Vector3;
  wobblePhase: number;
  age: number;
  maxAge: number;
  baseScale: number;
}

interface ActiveSparkleParticle {
  sprite: THREE.Sprite;
  vel: THREE.Vector3;
  age: number;
  maxAge: number;
  baseScale: number;
}

const DREAM_WORLD_MAX_RADIUS = 44;
const MOVE_MAX_SPEED = 5.4;
const LOW_GRAV_UP = -5.6;
const LOW_GRAV_DOWN = -3.9; // extra feather-soft Dreamcore descent!
const JUMP_VELOCITY = 5.35;
const RAINBOW_BUBBLE_COLORS = [0x9cf2ff, 0xffbce8, 0xd4bfff, 0xffe8a8, 0xa8ffe0];

const QUICK_DREAM_WISHES = [
  () => tx('愿今夜好梦常伴 ✨', 'Semoga mimpi indah malam ini ✨'),
  () => tx('想和你一起看遍星海 🪼', 'Ingin melihat lautan bintang bersamamu 🪼'),
  () => tx('把所有烦恼留在云朵上 🫧', 'Tinggalkan semua penat di atas awan 🫧'),
  () => tx('明天醒来也要开开心心 🌙', 'Semoga besok bangun dengan bahagia 🌙'),
];

export class DreamWorldController {
  private cb: DreamWorldCallbacks;
  private audio = new DreamAudioSynth();

  // Bedside prompt & invite UI (visible while lying on 2F villa bed)
  private bedBubbleBtn!: HTMLButtonElement;
  private inviteBannerEl!: HTMLDivElement;
  private inviteTextEl!: HTMLSpanElement;
  private pendingSessionId: string | null = null;
  private waitingPartnerConfirm = false;
  private incomingInvite: { sessionId: string; fromId: string; fromName: string } | null = null;

  // Transition overlay (1.5s enter mist & 1.4s three-stage eyelid wake transition)
  private portalOverlayEl!: HTMLDivElement;
  private wakeWhisperEl!: HTMLDivElement;
  private wakeWhisperTimer: number | null = null;
  private transitioning = false;

  // Dream DOM & HUD
  private rootEl!: HTMLDivElement;
  private canvasContainerEl!: HTMLDivElement;
  private hudEl!: HTMLDivElement;
  private realmMoonEl!: HTMLSpanElement;
  private realmTitleEl!: HTMLElement;
  private partnerBadgeEl!: HTMLSpanElement;
  private fragmentPillEl!: HTMLSpanElement;
  private muteBtnEl!: HTMLButtonElement;
  private hideHudBtnEl!: HTMLButtonElement;
  private restoreHudBtnEl!: HTMLButtonElement;
  private wakeBtnEl!: HTMLButtonElement;
  private bayControlsBarEl!: HTMLDivElement;
  private bayMoodSunnyBtnEl!: HTMLButtonElement;
  private bayMoodDuskBtnEl!: HTMLButtonElement;
  private bayViewRoamBtnEl!: HTMLButtonElement;
  private bayViewUwBtnEl!: HTMLButtonElement;
  private pcHintEl!: HTMLDivElement;
  private wishBtnEl!: HTMLButtonElement;
  private stationActionBtnEl!: HTMLButtonElement;
  private bubbleSkillBtnEl!: HTMLButtonElement;
  private jumpBtnEl!: HTMLButtonElement;
  private wishPopoverEl!: HTMLDivElement;
  private wishInputEl!: HTMLInputElement;
  private wishQuickRowEl!: HTMLDivElement;
  private joyZoneEl!: HTMLDivElement;
  private joyKnobEl!: HTMLDivElement;
  private fragmentCardEl!: HTMLDivElement;
  private fragmentCardTimer: number | null = null;
  private riftWhisperBtnEl!: HTMLButtonElement;
  private partnerWhisperEl!: HTMLDivElement;
  private partnerWhisperTimer: number | null = null;
  private realmFadeEl!: HTMLDivElement;
  private dreamHudHidden = false;
  private wishModalOpen = false;

  // Three.js Independent Engine
  private initialized3D = false;
  private active = false;
  private currentSessionId = '';
  private currentRealm: DreamRealmId = 'mirror_lake';
  private realmTransitioning = false;
  private realmEntryCooldown = 0;
  private hasDiscoveredSecondRealm = false;
  private hasDiscoveredThirdRealm = false;
  private activeWhisperTarget: DreamRealmId | null = null;
  private rafId: number | null = null;
  private lastFrameMs = 0;
  private elapsedSec = 0;

  private renderer: THREE.WebGLRenderer | null = null;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private useComposer = true;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private texBank: DreamTextureBank | null = null;
  private baseDreamLights: THREE.Light[] = [];

  // Realm 1: Cloud Mirror Lake & Glass Jellyfish Sea
  private mirrorLakeGroup: THREE.Group | null = null;
  private skyUniforms: { uTime: { value: number }; uCloudTex: { value: THREE.Texture } } | null = null;
  private waterUniforms: {
    uTime: { value: number };
    uWaterTex: { value: THREE.Texture };
    uFogColor: { value: THREE.Color };
    uFogDensity: { value: number };
  } | null = null;
  private horizonCloudsGroup: THREE.Group | null = null;
  private platforms: DreamPlatform[] = [];
  private jellyfish: JellyfishEntity[] = [];
  private driftBottles: DriftBottleEntity[] = [];
  private collectedFragmentIds = new Set<string>();
  private hiddenRift: HiddenRiftEntity | null = null;
  private riftRippleBoostTimer = 0;
  private lastRiftResonanceAt = 0;

  // Realm 2: Firefly Starry Station (🌌 萤火虫星空站台)
  private fireflyStationRealm: FireflyStationRealm | null = null;
  private stationContextAction: 'sit' | 'stand' | 'bell' | null = null;
  private lastStationMeadowResonanceAt = 0;

  // Realm 3: Lake District Daffodil Bay & Underwater World (🌼 湖湾水仙花海)
  private daffodilBayRealm: DaffodilBayRealm | null = null;
  private bayMoodTarget: DaffodilBayMood = 0;
  private bayViewMode: 'roam' | 'underwater' = 'roam';
  private uwLookTarget = new THREE.Vector3(2.2, -0.78, -2.0);
  private uwCamYaw = 0.661;
  private uwCamPitch = -0.074;
  private uwCamDist = 11.43;
  private lastDaffodilReturnResonanceAt = 0;

  // Local & Remote Lake Wanderer avatars (isolated to Lake District Daffodil Bay!)
  private localWanderer: LakeWandererEntity | null = null;
  private remoteWanderer: LakeWandererEntity | null = null;
  private localWandererAction: WandererActionState = 'idle';
  private localAdmireTimer = 0;
  private localAdmireSparkleAccum = 0;
  private localBaySitting = false;
  private localMoveSpeed = 0;
  private bayContextAction: 'admire' | 'sit' | 'stand' | null = null;
  private remoteWandererState: WandererActionState = 'idle';
  private remoteMoveSpeed = 0;
  private remotePaletteId: WandererPaletteId | null = null;
  private remoteAdmireSparkleAccum = 0;

  // Local & Remote Lantern Traveler avatars (isolated to Firefly Starry Station!)
  private localTraveler: LanternTravelerEntity | null = null;
  private remoteTraveler: LanternTravelerEntity | null = null;
  private localSitting = false;
  private localSeatIndex = 0;
  private remoteSitting = false;
  private remoteSeatIndex = 0;
  private lastTrainSummonAt = 0;

  // Rising micro-bubbles, rainbow bubbles, sparkle bursts & shooting stars
  private microBubblesPoints: THREE.Points | null = null;
  private microBubbleBaseXZ: Float32Array | null = null;
  private microBubbleSpeeds: Float32Array | null = null;
  private shootingStars: ActiveShootingStar[] = [];
  private nextShootingStarIn = 2.4;
  private rainbowBubbles: ActiveRainbowBubble[] = [];
  private rainbowBubbleGeo: THREE.SphereGeometry | null = null;
  private sparkleParticles: ActiveSparkleParticle[] = [];
  private lastBubbleSkillAt = 0;
  private seenRippleIds = new Set<string>();

  // Raycaster for tap/click interactions (jellyfish, drift bottles, hidden rift, floating books)
  private raycaster = new THREE.Raycaster();
  private pointerDownPos = new Map<number, { x: number; y: number; at: number }>();

  // Water ripples pool
  private ripplePool: ActiveWaterRipple[] = [];
  private rippleCursor = 0;

  // Wish bubbles
  private wishBubbles: ActiveWishBubble[] = [];
  private seenWishIds = new Set<string>();

  // Local & Remote Light Spirits + Low-Gravity Physics
  private localSpirit: LightSpiritEntity | null = null;
  private remoteSpirit: LightSpiritEntity | null = null;
  private localPos = new THREE.Vector3(0, 0, 2.2);
  private localVel = new THREE.Vector3(0, 0, 0);
  private localYaw = Math.PI;
  private localSurfaceY = 0;
  private localOnGround = true;
  private localRippleAccum = 0;

  private remoteTargetPos = new THREE.Vector3(1.4, 0, 2.2);
  private remoteRenderPos = new THREE.Vector3(1.4, 0, 2.2);
  private remoteYaw = Math.PI;
  private remoteJumping = false;
  private remoteName = '';
  private remoteOutfit: CharacterId = 'lin';
  private remoteRealm: DreamRealmId = 'mirror_lake';
  private remoteLastSeenAt = 0;
  private remoteRippleAccum = 0;

  // Camera spherical follow state
  private camYaw = 0;
  private camPitch = 0.34;
  private camDist = 7.4;
  private camLookTarget = new THREE.Vector3(0, 1.0, 1.5);

  // Input state
  private keys = new Set<string>();
  private joyVec = { x: 0, y: 0 };
  private joyPointerId = -1;
  private activePointers = new Map<number, { x: number; y: number }>();
  private dragPointerId: number | null = null;
  private pinchStartDist = 0;
  private pinchStartCamDist = 7.4;
  private lastNetSentAt = 0;

  constructor(cb: DreamWorldCallbacks) {
    this.cb = cb;
    this.buildDom();
    this.bindGlobalInput();
  }

  public isActive(): boolean {
    return this.active;
  }

  public isTransitioning(): boolean {
    return this.transitioning;
  }

  public isBusy(): boolean {
    return this.active || this.transitioning;
  }

  private buildDom(): void {
    // 1. Floating Bedside Glowing Prompt Bubble ("🌙 一起进入梦乡")
    this.bedBubbleBtn = document.createElement('button');
    this.bedBubbleBtn.type = 'button';
    this.bedBubbleBtn.id = 'dream-bed-prompt-bubble';
    this.bedBubbleBtn.className = 'dream-bed-bubble hidden';
    this.bedBubbleBtn.innerHTML = `<span class="dream-bed-bubble-glow"></span><span class="dream-bed-bubble-label">🌙 一起进入梦乡</span>`;
    this.bedBubbleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onClickBedDreamTrigger();
    });
    document.body.appendChild(this.bedBubbleBtn);

    // 2. Online Co-Dream Invite Confirmation Floating Card
    this.inviteBannerEl = document.createElement('div');
    this.inviteBannerEl.id = 'dream-invite-banner';
    this.inviteBannerEl.className = 'dream-invite-banner hidden';
    this.inviteBannerEl.innerHTML = `
      <div class="dream-invite-icon">🌙</div>
      <div class="dream-invite-body">
        <span class="dream-invite-text" id="dream-invite-text">伙伴邀请你一起进入梦乡</span>
        <span class="dream-invite-sub">${tx('穿越至 3D 云端镜湖与玻璃水母海', 'Masuk ke Danau Cermin Awan & Laut Ubur-ubur Kaca 3D')}</span>
      </div>
      <div class="dream-invite-actions">
        <button type="button" class="dream-invite-accept" id="dream-invite-accept">✨ ${tx('一同入梦', 'Masuk Mimpi')}</button>
        <button type="button" class="dream-invite-decline" id="dream-invite-decline">${tx('稍后', 'Nanti')}</button>
      </div>
    `;
    document.body.appendChild(this.inviteBannerEl);
    this.inviteTextEl = this.inviteBannerEl.querySelector('#dream-invite-text')!;
    this.inviteBannerEl.querySelector('#dream-invite-accept')!.addEventListener('click', () => {
      this.acceptIncomingInvite();
    });
    this.inviteBannerEl.querySelector('#dream-invite-decline')!.addEventListener('click', () => {
      this.declineIncomingInvite();
    });

    // 3. 1.5s Silky Dream Portal & Morning Wake Transition Overlay
    let starsHtml = '';
    for (let i = 0; i < 28; i++) {
      const left = (5 + ((i * 37) % 90)).toFixed(1);
      const top = (6 + ((i * 53) % 88)).toFixed(1);
      const size = (3 + (i % 4) * 2).toFixed(0);
      const delay = ((i % 7) * 0.14).toFixed(2);
      starsHtml += `<span class="dream-portal-star" style="left:${left}%;top:${top}%;width:${size}px;height:${size}px;animation-delay:${delay}s"></span>`;
    }
    this.portalOverlayEl = document.createElement('div');
    this.portalOverlayEl.id = 'dream-portal-overlay';
    this.portalOverlayEl.className = 'dream-portal-overlay hidden';
    this.portalOverlayEl.innerHTML = `
      <div class="dream-portal-dim"></div>
      <div class="dream-portal-mist">
        <div class="dream-portal-stars">${starsHtml}</div>
        <div class="dream-portal-caption" id="dream-portal-caption">🌙 正在潜入云端镜湖与玻璃水母海…</div>
      </div>
      <div class="dream-portal-wake" aria-hidden="true">
        <div class="dream-wake-glow"></div>
        <div class="dream-wake-eyelid top"></div>
        <div class="dream-wake-eyelid bottom"></div>
      </div>
    `;
    document.body.appendChild(this.portalOverlayEl);

    this.wakeWhisperEl = document.createElement('div');
    this.wakeWhisperEl.id = 'dream-wake-whisper';
    this.wakeWhisperEl.className = 'dream-wake-whisper hidden';
    this.wakeWhisperEl.setAttribute('aria-live', 'polite');
    document.body.appendChild(this.wakeWhisperEl);

    // 4. Independent 3D Dreamcore Canvas + Glassmorphism HUD Root
    this.rootEl = document.createElement('div');
    this.rootEl.id = 'dream-world-root';
    this.rootEl.className = 'dream-world-root hidden';
    this.rootEl.innerHTML = `
      <div class="dream-canvas-wrap" id="dream-canvas-wrap"></div>

      <div class="dream-hud" id="dream-hud">
        <div class="dream-hud-top">
          <div class="dream-title-pill">
            <span class="dream-title-moon" id="dream-realm-moon">🌙</span>
            <div class="dream-title-texts">
              <strong id="dream-realm-title">${tx('云端镜湖 & 玻璃水母海', 'Danau Cermin Awan & Laut Ubur-ubur Kaca')}</strong>
              <div class="dream-title-subrow">
                <span id="dream-partner-badge">✨ 梦境漫游中</span>
                <span class="dream-fragment-pill" id="dream-fragment-pill" title="${tx('已收集梦境碎片', 'Fragmen mimpi terkumpul')}">✨ 0/5</span>
              </div>
            </div>
          </div>

          <div class="dream-top-actions">
            <button type="button" class="dream-pill-btn" id="dream-mute-btn" title="切换梦境声景 (M)">🔔 梦音</button>
            <button type="button" class="dream-pill-btn" id="dream-hide-hud-btn" title="一键隐藏所有 HUD 纯享观景 (H)">👁️ 隐藏 HUD</button>
            <button type="button" class="dream-pill-btn wake" id="dream-wake-btn" title="醒来返回现实别墅卧室">☀️ 醒来</button>
          </div>
        </div>

        <div class="dream-bay-controls hidden" id="dream-bay-controls">
          <div class="dream-bay-seg" role="group" aria-label="${tx('天时氛围切换', 'Ganti Suasana Waktu')}">
            <button type="button" class="dream-bay-seg-btn active" id="dream-bay-sunny-btn">🌤️ ${tx('晴春朗日', 'Cerah')}</button>
            <button type="button" class="dream-bay-seg-btn" id="dream-bay-dusk-btn">🌅 ${tx('云影黄昏', 'Senja')}</button>
          </div>
          <div class="dream-bay-seg" role="group" aria-label="${tx('视角模式切换', 'Ganti Sudut Pandang')}">
            <button type="button" class="dream-bay-seg-btn active" id="dream-bay-roam-btn">🚶 ${tx('自由漫游', 'Jelajah')}</button>
            <button type="button" class="dream-bay-seg-btn" id="dream-bay-uw-btn">🐟 ${tx('水底世界', 'Bawah Air')}</button>
          </div>
        </div>

        <div class="dream-joy-zone" id="dream-joy-zone">
          <div class="dream-joy-knob" id="dream-joy-knob"></div>
        </div>

        <div class="dream-bottom-right">
          <button type="button" class="dream-station-action-btn hidden" id="dream-station-action-btn">🪑 ${tx('坐下歇脚', 'Duduk Santai')}</button>
          <button type="button" class="dream-wish-mini-btn" id="dream-wish-btn" title="${tx('写一句许愿气泡', 'Tulis gelembung harapan')}">✨ ${tx('许愿', 'Harapan')}</button>
          <div class="dream-action-pair">
            <button type="button" class="dream-bubble-skill-btn" id="dream-bubble-skill-btn" title="${tx('释放发光镜面涟漪与彩虹玻璃泡 (E)', 'Lepaskan riak cermin & gelembung pelangi (E)')}">
              <span class="dream-skill-icon">🫧</span>
              <span class="dream-skill-text">${tx('泡泡', 'Riak')}</span>
            </button>
            <button type="button" class="dream-jump-btn" id="dream-jump-btn" title="低重力跳跃 (Space)">
              <span class="dream-jump-icon">🪽</span>
              <span class="dream-jump-text">${tx('轻跃', 'Lompat')}</span>
            </button>
          </div>
        </div>

        <div class="dream-pc-hint" id="dream-pc-hint">${tx('WASD 漫步 · 空格轻跃 · E 气泡/互动 · 点击水母/漂流瓶/长椅/风铃', 'WASD Jalan · Spasi Lompat · E Riak/Interaksi · Ketuk Objek')}</div>
      </div>

      <button type="button" class="dream-rift-whisper hidden" id="dream-rift-whisper">……仿佛听见了另一边的风声</button>

      <div class="dream-partner-whisper hidden" id="dream-partner-whisper"></div>

      <div class="dream-fragment-card hidden" id="dream-fragment-card" role="dialog" aria-live="polite">
        <div class="dream-fragment-card-head">
          <span class="dream-fragment-tag" id="dream-fragment-tag">✨ 梦境碎片</span>
          <span class="dream-fragment-count" id="dream-fragment-count">1/5</span>
        </div>
        <p class="dream-fragment-zh" id="dream-fragment-zh"></p>
        <p class="dream-fragment-id" id="dream-fragment-id"></p>
        <span class="dream-fragment-hint">${tx('轻触收起 · 已化作身旁星光', 'Ketuk untuk tutup · Menjadi cahaya di sisimu')}</span>
      </div>

      <div class="dream-realm-fade" id="dream-realm-fade">
        <div class="dream-realm-fade-stars">${starsHtml}</div>
      </div>

      <button type="button" class="dream-restore-hud-btn hidden" id="dream-restore-hud-btn">👁️ 恢复 HUD</button>

      <div class="dream-wish-popover hidden" id="dream-wish-popover">
        <div class="dream-wish-card">
          <div class="dream-wish-header">
            <span>✨ ${tx('放飞梦境许愿气泡', 'Terbangkan Gelembung Harapan')}</span>
            <button type="button" class="dream-wish-close" id="dream-wish-close">✕</button>
          </div>
          <p class="dream-wish-desc">${tx('写下一句心愿或悄悄话，它会化作发光泡泡缓缓升入水母星空，身旁的伙伴也能看见。', 'Tulis harapan singkat, ia akan menjadi gelembung bercahaya yang naik ke langit berbintang.')}</p>
          <div class="dream-wish-quick" id="dream-wish-quick"></div>
          <form class="dream-wish-form" id="dream-wish-form">
            <input type="text" id="dream-wish-input" maxlength="40" placeholder="${tx('输入简短心愿（最多 40 字）…', 'Tulis harapan singkat...')}" autocomplete="off" />
            <button type="submit" class="dream-wish-submit">🫧 ${tx('放飞', 'Terbangkan')}</button>
          </form>
        </div>
      </div>
    `;
    document.body.appendChild(this.rootEl);

    this.canvasContainerEl = this.rootEl.querySelector('#dream-canvas-wrap')!;
    this.hudEl = this.rootEl.querySelector('#dream-hud')!;
    this.realmMoonEl = this.rootEl.querySelector('#dream-realm-moon')!;
    this.realmTitleEl = this.rootEl.querySelector('#dream-realm-title')!;
    this.partnerBadgeEl = this.rootEl.querySelector('#dream-partner-badge')!;
    this.fragmentPillEl = this.rootEl.querySelector('#dream-fragment-pill')!;
    this.muteBtnEl = this.rootEl.querySelector('#dream-mute-btn')!;
    this.hideHudBtnEl = this.rootEl.querySelector('#dream-hide-hud-btn')!;
    this.restoreHudBtnEl = this.rootEl.querySelector('#dream-restore-hud-btn')!;
    this.wakeBtnEl = this.rootEl.querySelector('#dream-wake-btn')!;
    this.bayControlsBarEl = this.rootEl.querySelector('#dream-bay-controls')!;
    this.bayMoodSunnyBtnEl = this.rootEl.querySelector('#dream-bay-sunny-btn')!;
    this.bayMoodDuskBtnEl = this.rootEl.querySelector('#dream-bay-dusk-btn')!;
    this.bayViewRoamBtnEl = this.rootEl.querySelector('#dream-bay-roam-btn')!;
    this.bayViewUwBtnEl = this.rootEl.querySelector('#dream-bay-uw-btn')!;
    this.pcHintEl = this.rootEl.querySelector('#dream-pc-hint')!;
    this.wishBtnEl = this.rootEl.querySelector('#dream-wish-btn')!;
    this.stationActionBtnEl = this.rootEl.querySelector('#dream-station-action-btn')!;
    this.bubbleSkillBtnEl = this.rootEl.querySelector('#dream-bubble-skill-btn')!;
    this.jumpBtnEl = this.rootEl.querySelector('#dream-jump-btn')!;
    this.wishPopoverEl = this.rootEl.querySelector('#dream-wish-popover')!;
    this.wishInputEl = this.rootEl.querySelector('#dream-wish-input')!;
    this.wishQuickRowEl = this.rootEl.querySelector('#dream-wish-quick')!;
    this.joyZoneEl = this.rootEl.querySelector('#dream-joy-zone')!;
    this.joyKnobEl = this.rootEl.querySelector('#dream-joy-knob')!;
    this.fragmentCardEl = this.rootEl.querySelector('#dream-fragment-card')!;
    this.riftWhisperBtnEl = this.rootEl.querySelector('#dream-rift-whisper')!;
    this.partnerWhisperEl = this.rootEl.querySelector('#dream-partner-whisper')!;
    this.realmFadeEl = this.rootEl.querySelector('#dream-realm-fade')!;

    this.syncMuteButtonLabel();

    this.muteBtnEl.addEventListener('click', () => {
      this.audio.toggleMuted();
      this.syncMuteButtonLabel();
    });

    this.hideHudBtnEl.addEventListener('click', () => this.setDreamHudHidden(true));
    this.restoreHudBtnEl.addEventListener('click', () => this.setDreamHudHidden(false));

    this.wakeBtnEl.addEventListener('click', () => {
      this.requestWakeUp(true);
    });

    this.bayMoodSunnyBtnEl.addEventListener('click', () => {
      this.setDaffodilBayMood(0, true);
    });
    this.bayMoodDuskBtnEl.addEventListener('click', () => {
      this.setDaffodilBayMood(1, true);
    });
    this.bayViewRoamBtnEl.addEventListener('click', () => {
      this.setDaffodilBayViewMode('roam');
    });
    this.bayViewUwBtnEl.addEventListener('click', () => {
      this.setDaffodilBayViewMode('underwater');
    });

    this.stationActionBtnEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (this.currentRealm === 'daffodil_bay') {
        this.handleBayContextAction();
      } else {
        this.handleStationContextAction();
      }
    });

    this.bubbleSkillBtnEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.triggerBubbleRippleSkill();
    });

    this.jumpBtnEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.triggerJump();
    });

    this.wishBtnEl.addEventListener('click', () => {
      this.openWishPopover();
    });

    this.fragmentCardEl.addEventListener('click', () => {
      this.hideFragmentCard();
    });

    this.riftWhisperBtnEl.addEventListener('click', (e) => {
      e.stopPropagation();
      if (!this.active || this.realmTransitioning) return;
      if (this.activeWhisperTarget && this.activeWhisperTarget !== this.currentRealm) {
        this.transitionToRealm(this.activeWhisperTarget, true);
      } else if (this.currentRealm === 'mirror_lake' && (this.hiddenRift?.revealAmount ?? 0) > 0.45) {
        this.transitionToRealm('starry_library', true);
      } else if (this.currentRealm === 'starry_library') {
        this.transitionToRealm('mirror_lake', true);
      } else if (this.currentRealm === 'daffodil_bay') {
        this.transitionToRealm('starry_library', true);
      }
    });

    this.rootEl.querySelector('#dream-wish-close')!.addEventListener('click', () => {
      this.closeWishPopover();
    });
    this.wishPopoverEl.addEventListener('click', (e) => {
      if (e.target === this.wishPopoverEl) this.closeWishPopover();
    });

    this.rootEl.querySelector('#dream-wish-form')!.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = this.wishInputEl.value.trim();
      if (!text) return;
      this.wishInputEl.value = '';
      this.closeWishPopover();
      this.releaseLocalWishBubble(text);
    });

    // Dream Virtual Joystick
    const updateDreamJoy = (clientX: number, clientY: number) => {
      const rect = this.joyZoneEl.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const maxR = Math.max(24, rect.width * 0.36);
      const dx = clientX - cx;
      const dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      const clamped = Math.min(dist, maxR);
      const nx = dist > 4 ? dx / dist : 0;
      const ny = dist > 4 ? dy / dist : 0;
      this.joyKnobEl.style.transform = `translate(${nx * clamped}px, ${ny * clamped}px)`;
      this.joyVec.x = nx * (clamped / maxR);
      this.joyVec.y = ny * (clamped / maxR);
    };

    this.joyZoneEl.addEventListener('pointerdown', (e) => {
      if (this.transitioning) return;
      e.stopPropagation();
      this.joyPointerId = e.pointerId;
      this.joyZoneEl.setPointerCapture(e.pointerId);
      updateDreamJoy(e.clientX, e.clientY);
    });
    this.joyZoneEl.addEventListener('pointermove', (e) => {
      if (this.transitioning || e.pointerId !== this.joyPointerId) return;
      updateDreamJoy(e.clientX, e.clientY);
    });
    const resetDreamJoy = (e: PointerEvent) => {
      if (e.pointerId !== this.joyPointerId) return;
      this.joyPointerId = -1;
      this.joyKnobEl.style.transform = 'translate(0px, 0px)';
      this.joyVec.x = 0;
      this.joyVec.y = 0;
    };
    this.joyZoneEl.addEventListener('pointerup', resetDreamJoy);
    this.joyZoneEl.addEventListener('pointercancel', resetDreamJoy);

    // Camera orbit, pinch-zoom & clean tap-to-interact raycast on canvas wrap
    this.canvasContainerEl.addEventListener('pointerdown', (e) => {
      if (!this.active || this.wishModalOpen || this.transitioning) return;
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      this.pointerDownPos.set(e.pointerId, { x: e.clientX, y: e.clientY, at: performance.now() });
      if (this.activePointers.size === 1) {
        this.dragPointerId = e.pointerId;
      } else if (this.activePointers.size === 2) {
        this.dragPointerId = null;
        const pts = Array.from(this.activePointers.values());
        this.pinchStartDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        this.pinchStartCamDist =
          this.currentRealm === 'daffodil_bay' && this.bayViewMode === 'underwater'
            ? this.uwCamDist
            : this.camDist;
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (!this.active || !this.activePointers.has(e.pointerId)) return;
      const prev = this.activePointers.get(e.pointerId)!;
      const curr = { x: e.clientX, y: e.clientY };
      this.activePointers.set(e.pointerId, curr);

      const inUnderwaterView =
        this.currentRealm === 'daffodil_bay' && this.bayViewMode === 'underwater';

      if (this.activePointers.size === 1 && this.dragPointerId === e.pointerId) {
        const dx = curr.x - prev.x;
        const dy = curr.y - prev.y;
        if (inUnderwaterView) {
          this.uwCamYaw -= dx * 0.0065;
          this.uwCamPitch = THREE.MathUtils.clamp(this.uwCamPitch + dy * 0.0052, -0.74, 0.56);
        } else {
          this.camYaw -= dx * 0.0065;
          this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.0052, 0.08, 1.12);
        }
      } else if (this.activePointers.size === 2 && this.pinchStartDist > 12) {
        const pts = Array.from(this.activePointers.values());
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        const ratio = this.pinchStartDist / Math.max(12, dist);
        if (inUnderwaterView) {
          this.uwCamDist = THREE.MathUtils.clamp(this.pinchStartCamDist * ratio, 3.0, 18.5);
        } else {
          const maxD = this.currentRealm === 'daffodil_bay' ? 21.5 : 18.5;
          this.camDist = THREE.MathUtils.clamp(this.pinchStartCamDist * ratio, 3.8, maxD);
        }
      }
    });

    const clearCanvasPointer = (e: PointerEvent) => {
      const startInfo = this.pointerDownPos.get(e.pointerId);
      this.pointerDownPos.delete(e.pointerId);
      const wasSingleTap =
        e.type === 'pointerup' &&
        startInfo &&
        this.activePointers.size === 1 &&
        performance.now() - startInfo.at < 360 &&
        Math.hypot(e.clientX - startInfo.x, e.clientY - startInfo.y) < 12;

      this.activePointers.delete(e.pointerId);
      if (this.dragPointerId === e.pointerId) {
        this.dragPointerId = null;
      }

      if (wasSingleTap && this.active && !this.wishModalOpen && !this.realmTransitioning) {
        this.handleCanvasTap(e.clientX, e.clientY);
      }
    };
    window.addEventListener('pointerup', clearCanvasPointer);
    window.addEventListener('pointercancel', clearCanvasPointer);

    this.canvasContainerEl.addEventListener(
      'wheel',
      (e) => {
        if (!this.active || this.wishModalOpen) return;
        e.preventDefault();
        const factor = e.deltaY > 0 ? 1.08 : 0.92;
        if (this.currentRealm === 'daffodil_bay' && this.bayViewMode === 'underwater') {
          this.uwCamDist = THREE.MathUtils.clamp(this.uwCamDist * factor, 3.0, 18.5);
        } else {
          const maxD = this.currentRealm === 'daffodil_bay' ? 21.5 : 18.5;
          this.camDist = THREE.MathUtils.clamp(this.camDist * factor, 3.8, maxD);
        }
      },
      { passive: false }
    );
  }

  private bindGlobalInput(): void {
    // Capture-phase listener while Dream World is active so WASD / Space never wake or stand the villa character!
    window.addEventListener(
      'keydown',
      (e) => {
        if (!this.active && !this.transitioning) return;
        const target = e.target as HTMLElement | null;
        const inInput = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');

        if (e.key === 'Escape') {
          e.stopPropagation();
          if (this.wishModalOpen) {
            this.closeWishPopover();
          } else if (this.dreamHudHidden) {
            this.setDreamHudHidden(false);
          }
          return;
        }

        if (inInput) {
          e.stopPropagation();
          return;
        }

        e.stopPropagation();
        if (this.transitioning || this.wishModalOpen) return;

        const k = e.key.toLowerCase();
        if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) {
          e.preventDefault();
          this.keys.add(k);
        } else if (e.key === ' ' || e.code === 'Space') {
          e.preventDefault();
          this.triggerJump();
        } else if (k === 'e' || k === 'f') {
          e.preventDefault();
          if (this.currentRealm === 'starry_library' && this.stationContextAction) {
            this.handleStationContextAction();
          } else if (this.currentRealm === 'daffodil_bay' && this.bayContextAction) {
            this.handleBayContextAction();
          } else {
            this.triggerBubbleRippleSkill();
          }
        } else if (k === 't' && this.currentRealm === 'starry_library') {
          e.preventDefault();
          this.summonStarryTrainViaBell();
        } else if (k === 'h') {
          e.preventDefault();
          this.setDreamHudHidden(!this.dreamHudHidden);
        } else if (k === 'm') {
          e.preventDefault();
          this.audio.toggleMuted();
          this.syncMuteButtonLabel();
        } else if (e.key === 'Enter') {
          e.preventDefault();
          this.openWishPopover();
        }
      },
      true
    );

    window.addEventListener(
      'keyup',
      (e) => {
        if (!this.active && !this.transitioning) return;
        this.keys.delete(e.key.toLowerCase());
      },
      true
    );

    window.addEventListener('blur', () => {
      this.keys.clear();
      this.joyVec.x = 0;
      this.joyVec.y = 0;
    });
  }

  private syncMuteButtonLabel(): void {
    const muted = this.audio.isMuted();
    this.muteBtnEl.textContent = muted
      ? `🔕 ${tx('已静音', 'Bisu')}`
      : `🔔 ${tx('梦音', 'Suara')}`;
    this.muteBtnEl.classList.toggle('muted', muted);
  }

  private setDreamHudHidden(hidden: boolean): void {
    this.dreamHudHidden = hidden;
    this.hudEl.classList.toggle('hidden', hidden);
    this.restoreHudBtnEl.classList.toggle('hidden', !hidden);
  }

  private openWishPopover(): void {
    if (!this.active) return;
    this.wishModalOpen = true;
    this.keys.clear();
    this.wishQuickRowEl.innerHTML = '';
    for (const getLabel of QUICK_DREAM_WISHES) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'dream-wish-chip';
      const txt = getLabel();
      chip.textContent = txt;
      chip.addEventListener('click', () => {
        this.wishInputEl.value = txt;
        this.wishInputEl.focus();
      });
      this.wishQuickRowEl.appendChild(chip);
    }
    this.wishPopoverEl.classList.remove('hidden');
    window.setTimeout(() => this.wishInputEl.focus(), 40);
  }

  private closeWishPopover(): void {
    this.wishModalOpen = false;
    this.wishPopoverEl.classList.add('hidden');
    this.wishInputEl.blur();
  }

  // =========================================================================
  // Bedside Glowing Prompt Bubble & Online Co-Dream Invite Sync
  // =========================================================================

  /**
   * Updates the world-anchored glowing headboard prompt `🌙 一起进入梦乡` above the 2F villa bed.
   */
  public updateBedsidePrompt(opts: {
    eligibleToDream: boolean;
    localSleepingOnBed: boolean;
    screenX: number;
    screenY: number;
    hudHidden: boolean;
  }): void {
    // Auto-cancel pending invite if local player got out of bed
    if (!opts.localSleepingOnBed && (this.waitingPartnerConfirm || this.incomingInvite)) {
      if (this.waitingPartnerConfirm && this.pendingSessionId) {
        this.cb.sendDreamEvent({
          kind: 'cancel',
          sessionId: this.pendingSessionId,
          fromId: this.cb.getLocalProfile().id,
        });
      }
      this.waitingPartnerConfirm = false;
      this.pendingSessionId = null;
      this.incomingInvite = null;
      this.inviteBannerEl.classList.add('hidden');
    }

    if (this.active || this.transitioning || !opts.eligibleToDream || opts.hudHidden) {
      this.bedBubbleBtn.classList.add('hidden');
      return;
    }

    const labelEl = this.bedBubbleBtn.querySelector('.dream-bed-bubble-label')!;
    if (this.incomingInvite) {
      labelEl.textContent = `🌙 ${tx('点击与伙伴一同入梦', 'Klik untuk Masuk Mimpi Bersama')}`;
      this.bedBubbleBtn.classList.add('incoming');
    } else if (this.waitingPartnerConfirm) {
      labelEl.textContent = `🌙 ${tx('等待伙伴入梦确认…', 'Menunggu pasangan...')}`;
      this.bedBubbleBtn.classList.remove('incoming');
    } else {
      labelEl.textContent = `🌙 ${tx('一起进入梦乡', 'Masuk ke Alam Mimpi')}`;
      this.bedBubbleBtn.classList.remove('incoming');
    }

    const padX = 115;
    const padY = 64;
    const clampedX = Math.max(padX, Math.min(window.innerWidth - padX, opts.screenX));
    const clampedY = Math.max(padY, Math.min(window.innerHeight - 96, opts.screenY));
    this.bedBubbleBtn.style.left = `${Math.round(clampedX)}px`;
    this.bedBubbleBtn.style.top = `${Math.round(clampedY)}px`;
    this.bedBubbleBtn.classList.remove('hidden');
  }

  /**
   * Triggered when user clicks `🌙 一起进入梦乡` (either headboard glowing bubble or dock shortcut).
   */
  public onClickBedDreamTrigger(): void {
    if (this.active || this.transitioning) return;

    // Solo mode -> enter solo Dreamcore experience immediately!
    if (!this.cb.isOnlineConnected() || !this.cb.getRemoteProfile()) {
      const soloSession = `dream-${Date.now().toString(36)}`;
      this.startEnterDreamTransition(soloSession);
      return;
    }

    // If partner already sent an invite -> clicking headboard bubble immediately confirms & sync-triggers!
    if (this.incomingInvite) {
      this.acceptIncomingInvite();
      return;
    }

    // Toggle cancel if already waiting
    if (this.waitingPartnerConfirm && this.pendingSessionId) {
      this.cb.sendDreamEvent({
        kind: 'cancel',
        sessionId: this.pendingSessionId,
        fromId: this.cb.getLocalProfile().id,
      });
      this.waitingPartnerConfirm = false;
      this.pendingSessionId = null;
      this.cb.onToast(tx('🌙 已撤回入梦邀请', '🌙 Undangan mimpi dibatalkan'));
      return;
    }

    // Send invite to online partner lying beside us on the bed
    const me = this.cb.getLocalProfile();
    const sessionId = `dream-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    this.pendingSessionId = sessionId;
    this.waitingPartnerConfirm = true;
    this.audio.playDreamTransitionIn();
    this.cb.sendDreamEvent({
      kind: 'invite',
      sessionId,
      fromId: me.id,
      fromName: me.name,
      at: Date.now(),
    });
    this.cb.onToast(
      tx(
        '🌙 已向枕边伙伴发出入梦邀请，对方确认后将同步进入梦乡～',
        '🌙 Undangan mimpi terkirim, menunggu konfirmasi pasangan~'
      )
    );
  }

  private acceptIncomingInvite(): void {
    if (!this.incomingInvite || this.active || this.transitioning) return;
    const inv = this.incomingInvite;
    this.incomingInvite = null;
    this.waitingPartnerConfirm = false;
    this.pendingSessionId = null;
    this.inviteBannerEl.classList.add('hidden');

    const me = this.cb.getLocalProfile();
    this.cb.sendDreamEvent({
      kind: 'accept',
      sessionId: inv.sessionId,
      fromId: me.id,
      fromName: me.name,
      at: Date.now(),
    });
    this.startEnterDreamTransition(inv.sessionId);
  }

  private declineIncomingInvite(): void {
    if (!this.incomingInvite) return;
    const inv = this.incomingInvite;
    this.incomingInvite = null;
    this.inviteBannerEl.classList.add('hidden');
    this.cb.sendDreamEvent({
      kind: 'cancel',
      sessionId: inv.sessionId,
      fromId: this.cb.getLocalProfile().id,
    });
  }

  public handlePeerDisconnected(): void {
    this.waitingPartnerConfirm = false;
    this.pendingSessionId = null;
    this.incomingInvite = null;
    this.inviteBannerEl.classList.add('hidden');
    this.remoteLastSeenAt = 0;
    this.remoteRealm = 'mirror_lake';
    this.remoteSitting = false;
    this.remoteWandererState = 'idle';
    this.remoteMoveSpeed = 0;
    this.remotePaletteId = null;
    if (this.remoteSpirit) {
      this.remoteSpirit.group.visible = false;
      this.remoteSpirit.trailMesh.visible = false;
    }
    if (this.remoteTraveler) {
      this.remoteTraveler.group.visible = false;
    }
    if (this.remoteWanderer) {
      this.remoteWanderer.group.visible = false;
    }
    if (this.active) {
      this.refreshPartnerBadge();
    }
  }

  public handleNetworkEvent(ev: DreamEventPacket): void {
    switch (ev.kind) {
      case 'invite': {
        if (this.active || this.transitioning) return;
        // If both clicked invite simultaneously, auto-accept deterministically!
        if (this.waitingPartnerConfirm) {
          this.waitingPartnerConfirm = false;
          const sid = ev.sessionId;
          this.pendingSessionId = null;
          const me = this.cb.getLocalProfile();
          this.cb.sendDreamEvent({
            kind: 'accept',
            sessionId: sid,
            fromId: me.id,
            fromName: me.name,
            at: Date.now(),
          });
          this.startEnterDreamTransition(sid);
          return;
        }
        this.incomingInvite = {
          sessionId: ev.sessionId,
          fromId: ev.fromId,
          fromName: ev.fromName,
        };
        this.inviteTextEl.textContent = `🌙 ${ev.fromName} ${tx('邀请你一起进入梦乡', 'mengajakmu masuk ke alam mimpi')}`;
        this.inviteBannerEl.classList.remove('hidden');
        this.audio.playDreamTransitionIn();
        break;
      }
      case 'accept': {
        if (this.active || this.transitioning) return;
        this.waitingPartnerConfirm = false;
        this.pendingSessionId = null;
        this.incomingInvite = null;
        this.inviteBannerEl.classList.add('hidden');
        this.startEnterDreamTransition(ev.sessionId);
        break;
      }
      case 'cancel': {
        if (this.waitingPartnerConfirm && (!ev.sessionId || ev.sessionId === this.pendingSessionId)) {
          this.waitingPartnerConfirm = false;
          this.pendingSessionId = null;
          this.cb.onToast(tx('🌙 伙伴暂时想在床上再休息一会儿～', '🌙 Pasangan ingin istirahat sebentar lagi~'));
        }
        if (this.incomingInvite && (!ev.sessionId || ev.sessionId === this.incomingInvite.sessionId)) {
          this.incomingInvite = null;
          this.inviteBannerEl.classList.add('hidden');
        }
        break;
      }
      case 'wake': {
        if (this.active && !this.transitioning) {
          this.requestWakeUp(false, ev.byName);
        }
        break;
      }
      case 'wish_bubble': {
        if (!this.active || this.seenWishIds.has(ev.id)) return;
        if (ev.realm && ev.realm !== this.currentRealm) return;
        this.seenWishIds.add(ev.id);
        this.audio.playWishBubbleFly();
        this.spawnWishBubbleMesh(
          ev.id,
          ev.authorName,
          ev.text,
          new THREE.Vector3(ev.x, ev.y, ev.z),
          ev.outfit === 'lin' ? 0xffa8e2 : 0x86ecff
        );
        this.cb.onToast(`🫧 ${ev.authorName} ${tx('放飞了梦境气泡', 'menerbangkan gelembung mimpi')}：「${ev.text}」`);
        break;
      }
      case 'ripple_pulse': {
        if (!this.active || this.seenRippleIds.has(ev.id)) return;
        this.seenRippleIds.add(ev.id);
        const targetRealm = ev.realm ?? 'mirror_lake';
        if (targetRealm !== this.currentRealm) return;
        const origin = new THREE.Vector3(ev.x, ev.y, ev.z);
        this.spawnMirrorRippleSkillEffects(origin, ev.tintHex);
        this.applyRippleWavePush(origin, 8.8);
        this.audio.playWaterRipple(true);
        break;
      }
      case 'jellyfish_bounce': {
        if (!this.active || this.currentRealm !== 'mirror_lake') return;
        const jf = this.jellyfish[ev.index];
        if (jf) {
          this.interactWithJellyfish(jf, false);
        }
        break;
      }
      case 'realm_shift': {
        this.remoteRealm = ev.toRealm;
        if (!this.active) return;
        this.refreshPartnerBadge();
        if (ev.toRealm === this.currentRealm) {
          this.showPartnerShimmerWhisper(
            tx(
              `✨ ${ev.fromName} 循着微风与星光也来到了这里`,
              `✨ ${ev.fromName} mengikuti angin dan cahaya bintang tiba di sini`
            )
          );
        } else if (ev.toRealm === 'daffodil_bay') {
          this.showPartnerShimmerWhisper(
            tx(
              `🌼 ${ev.fromName} 穿过铁轨尽头的微光，走进了一片湖湾花海…`,
              `🌼 ${ev.fromName} melangkah ke balik cahaya rel menuju teluk bunga bakung…`
            )
          );
          this.audio.playRiftResonance();
        } else if (ev.toRealm === 'starry_library' && this.currentRealm === 'daffodil_bay') {
          this.showPartnerShimmerWhisper(
            tx(
              `🌌 ${ev.fromName} 沿着古树后的微光回到了萤火虫站台`,
              `🌌 ${ev.fromName} kembali perlahan ke Stasiun Bintang Kunang-kunang`
            )
          );
        } else if (ev.toRealm === 'starry_library' && this.currentRealm === 'mirror_lake') {
          this.showPartnerShimmerWhisper(
            tx(
              '✨ 你的伙伴在梦境深处发现了一道光…',
              '✨ Pasanganmu menemukan seberkas cahaya di kedalaman mimpi…'
            )
          );
          this.audio.playRiftResonance();
        } else if (ev.toRealm === 'mirror_lake' && this.currentRealm === 'starry_library') {
          this.showPartnerShimmerWhisper(
            tx(
              `✨ ${ev.fromName} 轻轻回到了云端镜湖`,
              `✨ ${ev.fromName} kembali perlahan ke Danau Cermin Awan`
            )
          );
        }
        break;
      }
      case 'station_lamp_toggle': {
        if (!this.active || this.currentRealm !== 'starry_library' || !this.fireflyStationRealm) return;
        const lamp = this.fireflyStationRealm.lamps[ev.index];
        if (lamp) {
          setStationLampBright(lamp, ev.bright);
          this.audio.playRailwayChime(ev.bright);
          this.spawnRipple(lamp.position.x, lamp.position.y + 0.03, lamp.position.z, 0xffd678, 0.3, 3.4, 0.65, 1.3);
          this.spawnSparkleBurst(new THREE.Vector3(lamp.position.x, lamp.position.y + 2.75, lamp.position.z - 0.5), 0xffe494, 10);
        }
        break;
      }
      case 'star_train': {
        if (!this.active || this.currentRealm !== 'starry_library' || !this.fireflyStationRealm) return;
        this.launchStarryTrain(false, ev.summoned ? ev.fromName : undefined);
        break;
      }
      case 'daffodil_mood': {
        this.setDaffodilBayMood(ev.mood, false, ev.fromName);
        break;
      }
      case 'wanderer_act': {
        if (!this.active || this.currentRealm !== 'daffodil_bay') return;
        if (ev.action === 'admire') {
          this.remoteWandererState = 'admire';
          this.spawnSparkleBurst(
            new THREE.Vector3(ev.x + Math.sin(ev.yaw) * 0.45, ev.y + 0.48, ev.z + Math.cos(ev.yaw) * 0.45),
            0xffe47a,
            8
          );
        } else if (ev.action === 'sit') {
          this.remoteWandererState = 'sit';
          this.spawnSparkleBurst(new THREE.Vector3(ev.x, ev.y + 0.55, ev.z), 0xffefb0, 6);
        } else if (ev.action === 'stand') {
          this.remoteWandererState = 'idle';
        }
        break;
      }
    }
  }

  public handleNetworkState(st: DreamStatePacket): void {
    if (!this.active && !this.transitioning) return;
    const wasEmpty = this.remoteLastSeenAt === 0;
    const wasJumping = this.remoteJumping;
    const prevRealm = this.remoteRealm;

    this.remoteTargetPos.set(st.x, st.y, st.z);
    this.remoteYaw = st.yaw;
    this.remoteJumping = st.jumping;
    this.remoteName = st.name;
    this.remoteOutfit = st.outfit;
    this.remoteRealm = st.realm ?? 'mirror_lake';
    this.remoteSitting = Boolean(st.sitting);
    this.remoteSeatIndex = st.seatIndex ?? 0;
    this.remoteWandererState = st.wandererState ?? (st.sitting ? 'sit' : 'idle');
    this.remoteMoveSpeed = typeof st.moveSpeed === 'number' ? st.moveSpeed : 0;
    if (st.paletteId && WANDERER_PALETTES[st.paletteId]) {
      this.remotePaletteId = st.paletteId;
    }
    this.remoteLastSeenAt = performance.now();

    if (
      st.realm === 'daffodil_bay' &&
      (st.bayMood === 0 || st.bayMood === 1) &&
      this.currentRealm !== 'daffodil_bay' &&
      st.bayMood !== this.bayMoodTarget
    ) {
      this.bayMoodTarget = st.bayMood;
      this.syncBayControlsUi();
      this.daffodilBayRealm?.setMood(st.bayMood, true);
    }

    if (prevRealm !== this.remoteRealm && this.active) {
      this.refreshPartnerBadge();
    }

    if (wasEmpty || prevRealm !== this.remoteRealm) {
      this.remoteRenderPos.set(st.x, st.y, st.z);
      if (this.remoteSpirit) {
        resetSpiritTrail(this.remoteSpirit, this.remoteRenderPos);
      }
    } else if (wasJumping && !st.jumping && this.active && this.remoteRealm === this.currentRealm) {
      // Partner landed from low-gravity jump -> spawn glowing landing ripples (or golden pollen sparkles on sloped grass)!
      if (this.currentRealm === 'daffodil_bay' && st.y > 0.12) {
        this.spawnSparkleBurst(new THREE.Vector3(st.x, st.y + 0.22, st.z), 0xffe896, 6);
      } else {
        const col =
          this.currentRealm === 'mirror_lake'
            ? this.remoteSpirit?.palette.rippleHex ?? 0xffb8ea
            : 0xffd67a;
        this.spawnConcentricLandingRipples(st.x, st.y + 0.03, st.z, col);
      }
    }
  }

  // =========================================================================
  // 1.5s Enter-Dream Portal Transition & White-Light Wake Transition
  // =========================================================================

  private startEnterDreamTransition(sessionId: string): void {
    if (this.transitioning || this.active) return;
    this.transitioning = true;
    this.currentSessionId = sessionId;
    this.waitingPartnerConfirm = false;
    this.pendingSessionId = null;
    this.incomingInvite = null;
    this.bedBubbleBtn.classList.add('hidden');
    this.inviteBannerEl.classList.add('hidden');

    const captionEl = this.portalOverlayEl.querySelector('#dream-portal-caption')!;
    captionEl.textContent = tx(
      '🌙 房间灯光渐暗，正在潜入云端镜湖…',
      '🌙 Lampu meredup, menyelam ke Danau Cermin Awan...'
    );

    this.audio.playDreamTransitionIn();
    this.portalOverlayEl.className = 'dream-portal-overlay';
    // Force reflow before adding stage classes
    void this.portalOverlayEl.offsetWidth;
    this.portalOverlayEl.classList.add('enter-dim');

    // 320ms: Soft pink-purple-white mist & starlight motes rise across screen
    window.setTimeout(() => {
      this.portalOverlayEl.classList.add('enter-mist');
    }, 320);

    // 1060ms (at peak mist): Switch cleanly to independent 3D Dreamcore layer & start audio/render loop
    window.setTimeout(() => {
      this.activateDreamWorld3D();
      this.cb.onEnterDreamActive();
    }, 1060);

    // 1160ms ~ 1620ms: Fade out pink-purple-white mist smoothly to unveil 3D Dreamcore world
    window.setTimeout(() => {
      this.portalOverlayEl.classList.add('enter-reveal');
    }, 1160);

    window.setTimeout(() => {
      this.portalOverlayEl.className = 'dream-portal-overlay hidden';
      this.transitioning = false;
    }, 1640);
  }

  public requestWakeUp(broadcastToPeer: boolean, wokenByName?: string): void {
    if (!this.active || this.transitioning) return;
    this.transitioning = true;
    this.wakeBtnEl.disabled = true;
    this.closeWishPopover();

    // Immediately lock joystick, keyboard & movement inputs during wake transition
    this.keys.clear();
    this.joyPointerId = -1;
    this.joyVec.x = 0;
    this.joyVec.y = 0;
    this.joyKnobEl.style.transform = 'translate(0px, 0px)';
    this.activePointers.clear();
    this.dragPointerId = null;

    if (broadcastToPeer && this.cb.isOnlineConnected()) {
      const me = this.cb.getLocalProfile();
      this.cb.sendDreamEvent({
        kind: 'wake',
        sessionId: this.currentSessionId,
        byId: me.id,
        byName: me.name,
      });
    }

    // Stage 1 (0 ~ 0.45s): Smoothly fade out dream ambient audio + soft-focus dream + close eyelids
    this.audio.fadeOutAmbient(0.45);
    this.rootEl.classList.add('dream-waking-out');
    this.portalOverlayEl.className = 'dream-portal-overlay';
    void this.portalOverlayEl.offsetWidth;
    this.portalOverlayEl.classList.add('wake-closing');

    // Stage 2 (0.45s): At peak eyelid closure, silently tear down dream scene & restore villa + outfit
    window.setTimeout(() => {
      this.deactivateDreamWorld3D();
      this.rootEl.classList.remove('dream-waking-out');
      this.cb.onWakeBackToVilla(wokenByName);
      this.audio.playWakeTransitionOut();

      // Stage 3 (0.45 ~ 1.4s): Gentle blink-open eyelids + blur-to-sharp focus + fading warm dawn glow
      document.body.classList.remove('dream-villa-waking');
      void document.body.offsetWidth;
      document.body.classList.add('dream-villa-waking');

      this.portalOverlayEl.classList.remove('wake-closing');
      void this.portalOverlayEl.offsetWidth;
      this.portalOverlayEl.classList.add('wake-opening');
    }, 450);

    // Subtle non-obstructive whisper near end of waking, auto-fades out after 1.5s
    window.setTimeout(() => {
      this.showWakeWhisper(wokenByName);
    }, 1160);

    // Complete (~1.4s): Remove overlay & unlock controls cleanly
    window.setTimeout(() => {
      this.portalOverlayEl.className = 'dream-portal-overlay hidden';
      document.body.classList.remove('dream-villa-waking');
      this.wakeBtnEl.disabled = false;
      this.transitioning = false;
    }, 1400);
  }

  private showWakeWhisper(wokenByName?: string): void {
    if (this.wakeWhisperTimer !== null) {
      window.clearTimeout(this.wakeWhisperTimer);
      this.wakeWhisperTimer = null;
    }
    this.wakeWhisperEl.textContent = wokenByName
      ? tx(
          `✦ 醒来了，${wokenByName} 轻声唤你回到暖木小屋`,
          `✦ Terbangun, ${wokenByName} membawamu kembali ke pondok kayu hangat`
        )
      : tx('✦ 醒来了，回到暖木小屋', '✦ Terbangun, kembali ke pondok kayu hangat');
    this.wakeWhisperEl.className = 'dream-wake-whisper';
    void this.wakeWhisperEl.offsetWidth;
    this.wakeWhisperEl.classList.add('visible');

    this.wakeWhisperTimer = window.setTimeout(() => {
      this.wakeWhisperEl.classList.remove('visible');
      this.wakeWhisperTimer = window.setTimeout(() => {
        this.wakeWhisperEl.className = 'dream-wake-whisper hidden';
        this.wakeWhisperTimer = null;
      }, 480);
    }, 1500);
  }

  // =========================================================================
  // Three.js Independent 3D Dreamcore World Setup & Render Loop
  // =========================================================================

  private ensure3DInitialized(): void {
    if (this.initialized3D) return;
    this.initialized3D = true;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.94;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.id = 'dream-3d-canvas';
    this.canvasContainerEl.appendChild(renderer.domElement);
    this.renderer = renderer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x221a3e);
    // Restrained dusk violet-indigo fog (no overexposed white haze!)
    scene.fog = new THREE.FogExp2(0x281e46, 0.0082);
    this.scene = scene;

    const camera = new THREE.PerspectiveCamera(
      48,
      Math.max(1, window.innerWidth) / Math.max(1, window.innerHeight),
      0.2,
      240
    );
    this.camera = camera;

    // Subtle low-glare UnrealBloomPass (crisp silhouettes, zero white-out)
    try {
      const composer = new EffectComposer(renderer);
      const renderPass = new RenderPass(scene, camera);
      composer.addPass(renderPass);

      const bloomPass = new UnrealBloomPass(
        new THREE.Vector2(window.innerWidth, window.innerHeight),
        0.2,  // restrained dreamy bloom strength
        0.48, // crisp soft radius
        0.86  // high threshold so characters & names stay razor sharp
      );
      composer.addPass(bloomPass);
      composer.addPass(new OutputPass());
      this.composer = composer;
      this.bloomPass = bloomPass;
      this.useComposer = true;
    } catch (err) {
      console.warn('DreamWorld postprocessing fallback to direct render:', err);
      this.useComposer = false;
    }

    // Layered Dusk Violet -> Deep Indigo lighting rig
    const ambient = new THREE.AmbientLight(0xcabef0, 0.54);
    scene.add(ambient);

    const hemi = new THREE.HemisphereLight(0x90a8e6, 0x3b2a5e, 0.52);
    hemi.position.set(0, 28, 0);
    scene.add(hemi);

    const duskDir = new THREE.DirectionalLight(0xffd4c2, 0.74);
    duskDir.position.set(18, 16, -34);
    scene.add(duskDir);
    this.baseDreamLights = [ambient, hemi, duskDir];

    // Texture bank (smooth procedural fallback + Nano Banana async upgrade)
    this.texBank = createDreamTextureBank((kind, tex) => {
      if (kind === 'water' && this.waterUniforms) {
        this.waterUniforms.uWaterTex.value = tex;
      } else if (kind === 'cloud' && this.skyUniforms) {
        this.skyUniforms.uCloudTex.value = tex;
      }
    });

    // Realm 1 container: Cloud Mirror Lake & Glass Jellyfish Sea
    const lakeRealmGroup = new THREE.Group();
    this.mirrorLakeGroup = lakeRealmGroup;
    scene.add(lakeRealmGroup);

    // 1. Dusk Violet -> Deep Indigo Sky Dome
    const sky = createDreamSkyDome(this.texBank.cloudVeilTex);
    this.skyUniforms = sky.uniforms;
    lakeRealmGroup.add(sky.mesh);

    // 2. High-Contrast Mirror Shallow Lake Floor
    const lake = createMirrorLakeFloor(this.texBank.waterRippleTex);
    this.waterUniforms = lake.uniforms;
    lakeRealmGroup.add(lake.group);

    // 3. Smooth Floating Cloud Islands & Giant Horizon Cumulonimbus Clouds
    const clouds = buildCloudIslandsAndHorizon();
    this.platforms = clouds.platforms;
    this.horizonCloudsGroup = clouds.horizonCloudsGroup;
    lakeRealmGroup.add(clouds.islandsGroup);
    lakeRealmGroup.add(clouds.horizonCloudsGroup);

    // 4. Interactive Translucent 3D Glass Jellyfish Pod
    const pod = buildGlassJellyfishPod();
    this.jellyfish = pod.jellyfish;
    lakeRealmGroup.add(pod.group);

    // 5. 5 Luminous Floating Drift Bottles (Bilingual Memory Fragments)
    const bottleSet = buildDriftBottles(this.texBank.radialGlowTex, this.texBank.rippleRingTex);
    this.driftBottles = bottleSet.bottles;
    lakeRealmGroup.add(bottleSet.group);

    // 6. Tucked-away Hidden Reflection Arch Rift (Proximity / Ripple Revealed)
    this.hiddenRift = buildHiddenMirrorRift(this.texBank.radialGlowTex, this.texBank.rippleRingTex);
    lakeRealmGroup.add(this.hiddenRift.group);

    // 7. Rising Stardust & Micro-Light Bubbles (220 soft particles)
    this.buildRisingMicroBubbles(lakeRealmGroup, this.texBank.radialGlowTex);

    // Realm 2 container: Firefly Starry Station (🌌 萤火虫星空站台, hidden until discovered!)
    this.fireflyStationRealm = buildFireflyStationRealm(
      this.texBank.radialGlowTex,
      this.texBank.rippleRingTex
    );
    this.fireflyStationRealm.group.visible = false;
    scene.add(this.fireflyStationRealm.group);

    this.rainbowBubbleGeo = new THREE.SphereGeometry(0.24, 18, 14);

    // 8. Water Ripple Ring Pool (40 reusable glowing meshes shared across realms)
    const ripGeo = new THREE.PlaneGeometry(1, 1);
    ripGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 40; i++) {
      const mat = new THREE.MeshBasicMaterial({
        map: this.texBank.rippleRingTex,
        color: 0x96f2ff,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(ripGeo, mat);
      mesh.visible = false;
      mesh.renderOrder = 4;
      scene.add(mesh);
      this.ripplePool.push({
        mesh,
        active: false,
        age: 0,
        maxAge: 1.5,
        startScale: 0.4,
        endScale: 3.2,
        peakOpacity: 0.7,
      });
    }

    // 9a. Local & Remote Mirror Lake Spirit Avatars (with snug foot mirror-ripple & twin silk ribbons)
    this.localSpirit = createLightSpiritEntity(
      SPIRIT_PALETTES.cyan,
      this.texBank.radialGlowTex,
      this.texBank.rippleRingTex
    );
    scene.add(this.localSpirit.group);
    scene.add(this.localSpirit.trailMesh);

    this.remoteSpirit = createLightSpiritEntity(
      SPIRIT_PALETTES.rose,
      this.texBank.radialGlowTex,
      this.texBank.rippleRingTex
    );
    this.remoteSpirit.group.visible = false;
    this.remoteSpirit.trailMesh.visible = false;
    scene.add(this.remoteSpirit.group);
    scene.add(this.remoteSpirit.trailMesh);

    // 9b. Local & Remote Exclusive Lantern Traveler Avatars (isolated to Firefly Starry Station!)
    this.localTraveler = createLanternTravelerEntity(
      TRAVELER_PALETTES.amber,
      this.texBank.radialGlowTex
    );
    this.localTraveler.group.visible = false;
    scene.add(this.localTraveler.group);

    this.remoteTraveler = createLanternTravelerEntity(
      TRAVELER_PALETTES.crimson,
      this.texBank.radialGlowTex
    );
    this.remoteTraveler.group.visible = false;
    scene.add(this.remoteTraveler.group);
  }

  private ensureDaffodilBayInitialized(): DaffodilBayRealm | null {
    if (this.daffodilBayRealm) return this.daffodilBayRealm;
    if (!this.renderer || !this.scene || !this.texBank) return null;
    const bay = buildDaffodilBayRealm(
      this.renderer,
      this.texBank.radialGlowTex,
      this.texBank.rippleRingTex
    );
    bay.setMood(this.bayMoodTarget, true);
    bay.group.visible = false;
    this.scene.add(bay.group);
    this.daffodilBayRealm = bay;

    // Lazily create Lake Wanderer avatars bound directly to the Daffodil Bay wind & sun uniforms
    if (!this.localWanderer || !this.remoteWanderer) {
      const me = this.cb.getLocalProfile();
      const partner = this.cb.getRemoteProfile();
      const wPalettes = pickDistinctWandererPalettes(
        me.id,
        me.outfit,
        partner?.id ?? null,
        partner?.outfit ?? null
      );
      const sharedUniforms = {
        uWindTime: bay.windTimeUniform,
        uSunDir: bay.sunDirUniform,
        uMoodMix: bay.moodMixUniform,
      };
      if (!this.localWanderer) {
        this.localWanderer = createLakeWandererEntity(wPalettes.local, sharedUniforms);
        this.localWanderer.group.visible = false;
        this.scene.add(this.localWanderer.group);
      }
      if (!this.remoteWanderer) {
        this.remoteWanderer = createLakeWandererEntity(wPalettes.remote, sharedUniforms);
        this.remoteWanderer.group.visible = false;
        this.scene.add(this.remoteWanderer.group);
      }
    }
    return bay;
  }

  private setDaffodilBayMood(
    mood: DaffodilBayMood,
    broadcast: boolean,
    changedByName?: string
  ): void {
    const next: DaffodilBayMood = mood ? 1 : 0;
    this.bayMoodTarget = next;
    this.syncBayControlsUi();
    this.daffodilBayRealm?.setMood(next, false);

    if (this.active && this.currentRealm === 'daffodil_bay') {
      if (changedByName) {
        this.showPartnerShimmerWhisper(
          next === 0
            ? tx(
                `🌤️ ${changedByName} 唤来了湖湾的晴春朗日`,
                `🌤️ ${changedByName} menghadirkan langit musim semi cerah`
              )
            : tx(
                `🌅 ${changedByName} 将湖湾染作云影黄昏`,
                `🌅 ${changedByName} mengubah langit menjadi senja keemasan`
              )
        );
      } else if (broadcast) {
        this.showPartnerShimmerWhisper(
          next === 0
            ? tx('🌤️ 晴春朗日 · 湖湾万朵水仙迎风轻舞', '🌤️ Musim Semi Cerah · Ribuan bakung menari')
            : tx('🌅 云影黄昏 · 琥珀暮色洒落湖面与远山', '🌅 Senja Keemasan · Cahaya hangat menyelimuti danau')
        );
      }
    }

    if (broadcast && this.cb.isOnlineConnected()) {
      const me = this.cb.getLocalProfile();
      this.cb.sendDreamEvent({
        kind: 'daffodil_mood',
        mood: next,
        fromId: me.id,
        fromName: me.name,
      });
    }
  }

  private setDaffodilBayViewMode(mode: 'roam' | 'underwater'): void {
    if (this.bayViewMode === mode) return;
    this.bayViewMode = mode;
    this.syncBayControlsUi();

    if (mode === 'underwater' && this.daffodilBayRealm) {
      this.uwLookTarget.copy(this.daffodilBayRealm.underwaterDefaultTarget);
      this.uwCamYaw = 0.661;
      this.uwCamPitch = -0.074;
      this.uwCamDist = 11.43;
      this.localVel.set(0, 0, 0);
      this.showPartnerShimmerWhisper(
        tx(
          '🐟 潜入清澈湖底 · 向上拖动视角可仰望水面 Snell 折射亮窗',
          '🐟 Menyelam ke dasar danau · Geser ke atas untuk melihat jendela bias Snell'
        )
      );
    } else if (mode === 'roam') {
      this.showPartnerShimmerWhisper(
        tx('🚶 回到湖湾草坡自由漫游', '🚶 Kembali menjelajah padang bunga di tepi danau')
      );
    }
  }

  private syncBayControlsUi(): void {
    this.bayMoodSunnyBtnEl?.classList.toggle('active', this.bayMoodTarget === 0);
    this.bayMoodDuskBtnEl?.classList.toggle('active', this.bayMoodTarget === 1);
    this.bayViewRoamBtnEl?.classList.toggle('active', this.bayViewMode === 'roam');
    this.bayViewUwBtnEl?.classList.toggle('active', this.bayViewMode === 'underwater');
  }

  private buildRisingMicroBubbles(parent: THREE.Object3D, glowTex: THREE.Texture): void {
    const count = 210;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const baseXZ = new Float32Array(count * 2);
    const speeds = new Float32Array(count);

    const c1 = new THREE.Color(0x9ef2ff);
    const c2 = new THREE.Color(0xffb8ec);
    const c3 = new THREE.Color(0xffe9ad);

    for (let i = 0; i < count; i++) {
      const r = 2 + Math.sqrt(Math.random()) * 42;
      const ang = Math.random() * Math.PI * 2;
      const x = Math.cos(ang) * r;
      const z = Math.sin(ang) * r;
      const y = Math.random() * 17;

      baseXZ[i * 2] = x;
      baseXZ[i * 2 + 1] = z;
      speeds[i] = 0.22 + Math.random() * 0.42;

      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;

      const pick = i % 3 === 0 ? c1 : i % 3 === 1 ? c2 : c3;
      colors[i * 3] = pick.r;
      colors[i * 3 + 1] = pick.g;
      colors[i * 3 + 2] = pick.b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
      size: 0.28,
      map: glowTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.56,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.microBubblesPoints = new THREE.Points(geo, mat);
    this.microBubbleBaseXZ = baseXZ;
    this.microBubbleSpeeds = speeds;
    parent.add(this.microBubblesPoints);
  }

  private activateDreamWorld3D(): void {
    this.ensure3DInitialized();
    this.active = true;
    this.currentRealm = 'mirror_lake';
    this.remoteRealm = 'mirror_lake';
    this.localSitting = false;
    this.remoteSitting = false;
    this.localBaySitting = false;
    this.localAdmireTimer = 0;
    this.localAdmireSparkleAccum = 0;
    this.localWandererAction = 'idle';
    this.localMoveSpeed = 0;
    this.bayContextAction = null;
    this.remoteWandererState = 'idle';
    this.remoteMoveSpeed = 0;
    this.remotePaletteId = null;
    this.stationContextAction = null;
    this.stationActionBtnEl.classList.add('hidden');
    this.realmTransitioning = false;
    this.realmEntryCooldown = 1.5;
    this.riftRippleBoostTimer = 0;
    this.hasDiscoveredSecondRealm = false;
    this.hasDiscoveredThirdRealm = false;
    this.activeWhisperTarget = null;
    this.bayMoodTarget = 0;
    this.bayViewMode = 'roam';
    this.syncBayControlsUi();
    this.setDreamHudHidden(false);
    this.hideFragmentCard();
    this.riftWhisperBtnEl.classList.add('hidden');
    this.partnerWhisperEl.classList.add('hidden');
    this.realmFadeEl.classList.remove('visible');
    this.syncMuteButtonLabel();
    this.rootEl.classList.remove('hidden');

    // Reset drift bottles cleanly back to 0/5 for every dream session
    this.resetDriftBottles();

    const me = this.cb.getLocalProfile();
    const partner = this.cb.getRemoteProfile();
    const onlineWithPartner = this.cb.isOnlineConnected() && Boolean(partner);
    const palettes = pickDistinctSpiritPalettes(me.outfit, partner?.outfit ?? null);
    const travelerPalettes = pickDistinctTravelerPalettes(me.outfit, partner?.outfit ?? null);

    if (this.localSpirit) {
      applySpiritPalette(this.localSpirit, palettes.local);
      setSpiritOrbitMoteCount(this.localSpirit, 0);
    }
    if (this.remoteSpirit) {
      applySpiritPalette(this.remoteSpirit, palettes.remote);
      setSpiritOrbitMoteCount(this.remoteSpirit, 0);
      this.remoteSpirit.group.visible = false;
      this.remoteSpirit.trailMesh.visible = false;
    }
    if (this.localTraveler) {
      applyTravelerPalette(this.localTraveler, travelerPalettes.local);
      this.localTraveler.group.visible = false;
    }
    if (this.remoteTraveler) {
      applyTravelerPalette(this.remoteTraveler, travelerPalettes.remote);
      this.remoteTraveler.group.visible = false;
    }
    if (this.localWanderer || this.remoteWanderer) {
      const wPalettes = pickDistinctWandererPalettes(
        me.id,
        me.outfit,
        partner?.id ?? null,
        partner?.outfit ?? null
      );
      if (this.localWanderer) {
        applyWandererPalette(this.localWanderer, wPalettes.local);
        this.localWanderer.group.visible = false;
      }
      if (this.remoteWanderer) {
        applyWandererPalette(this.remoteWanderer, wPalettes.remote);
        this.remoteWanderer.group.visible = false;
      }
    }

    // Apply Mirror Lake realm visuals
    this.applyRealmSceneState('mirror_lake');

    // Place host & guest side-by-side facing the central floating island & jellyfish horizon
    const sideOffset = onlineWithPartner ? (this.cb.isHostRole() ? -1.15 : 1.15) : 0;
    this.localPos.set(sideOffset, 0, 2.8);
    this.localVel.set(0, 0, 0);
    this.localYaw = Math.PI;
    this.localSurfaceY = 0;
    this.localOnGround = true;
    this.localRippleAccum = 0;
    this.remoteLastSeenAt = 0;

    if (this.localSpirit) {
      resetSpiritTrail(this.localSpirit, this.localPos);
    }

    this.camYaw = 0;
    this.camPitch = 0.32;
    this.camDist = 7.2;
    this.camLookTarget.set(sideOffset, 1.0, 2.0);

    this.refreshPartnerBadge();

    this.spawnConcentricLandingRipples(
      this.localPos.x,
      0.03,
      this.localPos.z,
      palettes.local.rippleHex
    );

    this.resize(window.innerWidth, window.innerHeight);
    this.audio.start();
    this.audio.setRealmMood('mirror_lake');

    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
    }
    this.lastFrameMs = performance.now();
    this.rafId = requestAnimationFrame((t) => this.renderLoop(t));
  }

  /**
   * Completely pauses/stops the Dream Three.js RAF loop, audio synth, and transient objects
   * so mobile devices stay completely cool & lag-free after returning to reality villa!
   */
  public deactivateDreamWorld3D(): void {
    this.active = false;
    this.keys.clear();
    this.joyVec.x = 0;
    this.joyVec.y = 0;
    this.activePointers.clear();
    this.dragPointerId = null;

    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    this.audio.stop();
    this.localSitting = false;
    this.remoteSitting = false;
    this.localBaySitting = false;
    this.localAdmireTimer = 0;
    this.localAdmireSparkleAccum = 0;
    this.localWandererAction = 'idle';
    this.localMoveSpeed = 0;
    this.bayContextAction = null;
    this.remoteWandererState = 'idle';
    this.remoteMoveSpeed = 0;
    this.remotePaletteId = null;
    this.stationContextAction = null;
    this.activeWhisperTarget = null;
    this.bayViewMode = 'roam';
    this.stationActionBtnEl.classList.add('hidden');
    this.bayControlsBarEl.classList.add('hidden');
    this.hideFragmentCard();
    this.resetDriftBottles();
    this.riftWhisperBtnEl.classList.add('hidden');
    this.partnerWhisperEl.classList.add('hidden');
    this.clearTransientDreamEntities();
    this.rootEl.classList.remove('dream-waking-out');
    this.wakeBtnEl.disabled = false;
    this.rootEl.classList.add('hidden');
  }

  private clearTransientDreamEntities(): void {
    for (const r of this.ripplePool) {
      r.active = false;
      r.mesh.visible = false;
    }
    if (this.scene) {
      for (const wb of this.wishBubbles) {
        this.scene.remove(wb.group);
        wb.sphereMat.dispose();
        wb.labelMat.dispose();
        wb.labelTex.dispose();
      }
      for (const ss of this.shootingStars) {
        this.scene.remove(ss.line);
        ss.line.geometry.dispose();
        ss.mat.dispose();
      }
      for (const rb of this.rainbowBubbles) {
        this.scene.remove(rb.mesh);
        rb.mat.dispose();
      }
      for (const sp of this.sparkleParticles) {
        this.scene.remove(sp.sprite);
        (sp.sprite.material as THREE.SpriteMaterial).dispose();
      }
    }
    this.wishBubbles = [];
    this.shootingStars = [];
    this.rainbowBubbles = [];
    this.sparkleParticles = [];
    this.seenWishIds.clear();
    this.seenRippleIds.clear();
  }

  public resize(width: number, height: number): void {
    if (!this.renderer || !this.camera) return;
    const w = Math.max(1, Math.round(width));
    const h = Math.max(1, Math.round(height));
    const maxDpr = w < 768 ? 1.5 : 1.75;
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);

    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();

    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = `${w}px`;
    this.renderer.domElement.style.height = `${h}px`;

    if (this.composer) {
      this.composer.setPixelRatio(dpr);
      this.composer.setSize(w, h);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(w, h);
    }
  }

  // =========================================================================
  // Frame Update: Low-Gravity Physics, Ripples, Jellyfish, Shooting Stars & Wish Bubbles
  // =========================================================================

  private triggerJump(): void {
    if (!this.active || this.wishModalOpen || this.transitioning) return;
    if (this.currentRealm === 'daffodil_bay' && this.bayViewMode === 'underwater') {
      this.setDaffodilBayViewMode('roam');
      return;
    }
    if (this.localSitting) {
      this.standUpFromBench();
      return;
    }
    if (this.localBaySitting) {
      this.standUpFromBayRest();
      return;
    }
    if (this.localAdmireTimer > 0) {
      this.localAdmireTimer = 0;
    }
    if (this.localOnGround || this.localPos.y <= this.localSurfaceY + 0.14) {
      this.localVel.y = JUMP_VELOCITY;
      this.localOnGround = false;
      this.audio.playLowGravJump();
      const col =
        this.currentRealm === 'mirror_lake'
          ? this.localSpirit?.palette.rippleHex ?? 0x8ef0ff
          : 0xffd67a;
      if (this.currentRealm !== 'daffodil_bay' || this.localSurfaceY <= 0.12) {
        this.spawnRipple(
          this.localPos.x,
          this.localSurfaceY + 0.03,
          this.localPos.z,
          col,
          0.35,
          2.4,
          0.65,
          1.1
        );
      }
    }
  }

  private getActiveMaxRadius(): number {
    if (this.currentRealm === 'starry_library' && this.fireflyStationRealm) {
      return this.fireflyStationRealm.maxRadius;
    }
    return DREAM_WORLD_MAX_RADIUS;
  }

  private getSupportSurfaceY(x: number, z: number, prevY: number): number {
    if (this.currentRealm === 'daffodil_bay') {
      return daffodilTerrainH(x, z);
    }
    if (this.currentRealm === 'starry_library' && this.fireflyStationRealm) {
      return this.fireflyStationRealm.getSupportY(x, z, prevY);
    }
    let bestY = 0;
    for (const p of this.platforms) {
      const dist = Math.hypot(x - p.x, z - p.z);
      if (dist <= p.radius && prevY >= p.topY - 0.24) {
        if (p.topY > bestY) bestY = p.topY;
      }
    }
    return bestY;
  }

  private renderLoop(nowMs: number): void {
    if (!this.active) {
      this.rafId = null;
      return;
    }

    const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;
    this.elapsedSec += dt;

    this.updatePhysicsAndSpirits(dt, nowMs);
    this.updateCameraRig(dt);
    this.updateEnvironmentAnimations(dt);

    if (this.scene && this.camera && this.renderer) {
      if (this.useComposer && this.composer) {
        this.composer.render();
      } else {
        this.renderer.render(this.scene, this.camera);
      }
    }

    this.rafId = requestAnimationFrame((t) => this.renderLoop(t));
  }

  private updatePhysicsAndSpirits(dt: number, nowMs: number): void {
    // 1. Local Light-Spirit horizontal movement relative to 3D camera yaw
    let ix = this.transitioning ? 0 : this.joyVec.x;
    let iy = this.transitioning ? 0 : this.joyVec.y;
    if (!this.wishModalOpen && !this.transitioning) {
      if (this.keys.has('w') || this.keys.has('arrowup')) iy -= 1;
      if (this.keys.has('s') || this.keys.has('arrowdown')) iy += 1;
      if (this.keys.has('a') || this.keys.has('arrowleft')) ix -= 1;
      if (this.keys.has('d') || this.keys.has('arrowright')) ix += 1;
    }

    const inputLen = Math.hypot(ix, iy);
    if (inputLen > 1) {
      ix /= inputLen;
      iy /= inputLen;
    }

    // Moving smoothly stands the traveler/wanderer up or ends flower admiring
    if (this.localSitting && inputLen > 0.22) {
      this.standUpFromBench();
    }
    if (this.localBaySitting && inputLen > 0.22) {
      this.standUpFromBayRest();
    }
    if (this.localAdmireTimer > 0 && inputLen > 0.22) {
      this.localAdmireTimer = 0;
    }

    if (
      this.currentRealm === 'daffodil_bay' &&
      this.bayViewMode === 'underwater' &&
      this.daffodilBayRealm
    ) {
      // In Underwater World view, WASD / virtual joystick gently swims the underwater observation point
      if (inputLen > 0.02) {
        const uwFwdX = -Math.sin(this.uwCamYaw);
        const uwFwdZ = -Math.cos(this.uwCamYaw);
        const uwRightX = Math.cos(this.uwCamYaw);
        const uwRightZ = -Math.sin(this.uwCamYaw);
        const swimSpeed = 3.6;
        const nextX = this.uwLookTarget.x + (ix * uwRightX - iy * uwFwdX) * swimSpeed * dt;
        const nextZ = this.uwLookTarget.z + (ix * uwRightZ - iy * uwFwdZ) * swimSpeed * dt;
        const clampedUw = this.daffodilBayRealm.clampUnderwaterTarget(
          nextX,
          this.uwLookTarget.y,
          nextZ
        );
        this.uwLookTarget.copy(clampedUw);
      }
      this.localVel.set(0, 0, 0);
      this.localMoveSpeed = 0;
      this.localOnGround = true;
    } else if (this.localBaySitting && this.currentRealm === 'daffodil_bay') {
      this.localVel.set(0, 0, 0);
      this.localMoveSpeed = 0;
      this.localOnGround = true;
    } else if (this.localSitting && this.fireflyStationRealm) {
      const seat = this.fireflyStationRealm.bench.seats[this.localSeatIndex] ?? this.fireflyStationRealm.bench.seats[0];
      this.localPos.set(seat.x, seat.y, seat.z);
      this.localVel.set(0, 0, 0);
      this.localMoveSpeed = 0;
      this.localYaw = seat.yaw;
      this.localSurfaceY = this.fireflyStationRealm.bench.position.y;
      this.localOnGround = true;
    } else {
      // Camera forward vector on XZ plane (camera sits at +sin(camYaw), +cos(camYaw) relative to target)
      const fwdX = -Math.sin(this.camYaw);
      const fwdZ = -Math.cos(this.camYaw);
      const rightX = Math.cos(this.camYaw);
      const rightZ = -Math.sin(this.camYaw);

      const targetVx = (ix * rightX - iy * fwdX) * MOVE_MAX_SPEED;
      const targetVz = (ix * rightZ - iy * fwdZ) * MOVE_MAX_SPEED;

      const accel = this.localOnGround ? 11.5 : 5.8;
      const blend = 1 - Math.exp(-accel * dt);
      this.localVel.x += (targetVx - this.localVel.x) * blend;
      this.localVel.z += (targetVz - this.localVel.z) * blend;

      const prevX = this.localPos.x;
      const prevY = this.localPos.y;
      const prevZ = this.localPos.z;

      this.localPos.x += this.localVel.x * dt;
      this.localPos.z += this.localVel.z * dt;

      let supportY = 0;
      if (this.currentRealm === 'daffodil_bay' && this.daffodilBayRealm) {
        // Clamp to Lake District meadow & pebble beach (prevent deep water & tree/boulder OBSTACLES)
        const clampedLand = this.daffodilBayRealm.clampLandPosition(
          this.localPos.x,
          this.localPos.z,
          0.36
        );
        this.localPos.x = clampedLand.x;
        this.localPos.z = clampedLand.z;
        supportY = clampedLand.y;
      } else {
        // Gentle radial boundary so players never wander lost beyond the active realm
        const maxRadius = this.getActiveMaxRadius();
        const rDist = Math.hypot(this.localPos.x, this.localPos.z);
        if (rDist > maxRadius) {
          const scale = maxRadius / rDist;
          this.localPos.x *= scale;
          this.localPos.z *= scale;
        }
        supportY = this.getSupportSurfaceY(this.localPos.x, this.localPos.z, prevY);
      }

      this.localSurfaceY = supportY;

      // Slope-aware vertical physics: hug undulating meadow slopes smoothly unless jumping or stepping off a ledge
      const stepDropTolerance = this.currentRealm === 'daffodil_bay' ? 0.38 : 0.005;
      if (!this.localOnGround || this.localPos.y > supportY + stepDropTolerance) {
        const g = this.localVel.y >= 0 ? LOW_GRAV_UP : LOW_GRAV_DOWN;
        this.localVel.y = Math.max(-5.2, this.localVel.y + g * dt);
        this.localPos.y += this.localVel.y * dt;

        if (this.localPos.y <= supportY) {
          const impactSpeed = Math.abs(this.localVel.y);
          this.localPos.y = supportY;
          this.localVel.y = 0;
          this.localOnGround = true;
          if (impactSpeed > 0.85) {
            if (this.currentRealm !== 'daffodil_bay' || supportY <= 0.12) {
              this.audio.playWaterRipple(true);
              const col =
                this.currentRealm === 'mirror_lake'
                  ? this.localSpirit?.palette.rippleHex ?? 0x8ef0ff
                  : 0xffd67a;
              this.spawnConcentricLandingRipples(
                this.localPos.x,
                supportY + 0.03,
                this.localPos.z,
                col
              );
            } else {
              this.spawnSparkleBurst(
                new THREE.Vector3(this.localPos.x, supportY + 0.22, this.localPos.z),
                0xffe896,
                6
              );
            }
          }
        } else {
          this.localOnGround = false;
        }
      } else {
        this.localPos.y = supportY;
        this.localVel.y = 0;
        this.localOnGround = true;
      }

      const movedXZ = Math.hypot(this.localPos.x - prevX, this.localPos.z - prevZ);
      this.localMoveSpeed = dt > 0.0001 ? Math.min(7.5, movedXZ / dt) : 0;
      if (movedXZ > 0.003) {
        const desiredYaw = Math.atan2(this.localPos.x - prevX, this.localPos.z - prevZ);
        let diff = desiredYaw - this.localYaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.localYaw += diff * (1 - Math.exp(-14 * dt));

        // Spawn gentle glowing water ripples while gliding on shallow water or wet lake shoreline
        if (this.localOnGround && supportY <= 0.06) {
          this.localRippleAccum += movedXZ;
          if (this.localRippleAccum >= 0.44) {
            this.localRippleAccum = 0;
            const col =
              this.currentRealm === 'mirror_lake'
                ? this.localSpirit?.palette.rippleHex ?? 0x8ef0ff
                : 0xffd47a;
            this.spawnRipple(this.localPos.x, 0.025, this.localPos.z, col, 0.25, 2.0, 0.48, 1.3);
            if (Math.random() < 0.32) {
              this.audio.playWaterRipple(false);
            }
          }
        }
      }
    }

    const me = this.cb.getLocalProfile();
    const partner = this.cb.getRemoteProfile();
    const useTravelerAvatar = this.currentRealm === 'starry_library';
    const useWandererAvatar = this.currentRealm === 'daffodil_bay';
    const useSpiritAvatar = !useTravelerAvatar && !useWandererAvatar;

    // Tick local admire timer & warm golden flower sparkles
    if (this.localAdmireTimer > 0) {
      this.localAdmireTimer = Math.max(0, this.localAdmireTimer - dt);
      if (useWandererAvatar) {
        this.localAdmireSparkleAccum += dt;
        if (this.localAdmireSparkleAccum >= 0.32) {
          this.localAdmireSparkleAccum = 0;
          const fx = this.localPos.x + Math.sin(this.localYaw) * 0.46;
          const fz = this.localPos.z + Math.cos(this.localYaw) * 0.46;
          this.spawnSparkleBurst(new THREE.Vector3(fx, this.localPos.y + 0.38, fz), 0xffe47a, 3);
        }
      }
    }

    if (useWandererAvatar) {
      if (this.localBaySitting) {
        this.localWandererAction = 'sit';
      } else if (this.localAdmireTimer > 0) {
        this.localWandererAction = 'admire';
      } else if (this.localMoveSpeed > 0.14) {
        this.localWandererAction = 'walk';
      } else {
        this.localWandererAction = 'idle';
      }
    } else {
      this.localWandererAction = 'idle';
    }

    if (this.localSpirit) {
      this.localSpirit.group.visible = useSpiritAvatar;
      this.localSpirit.trailMesh.visible = useSpiritAvatar;
      if (useSpiritAvatar) {
        updateSpiritVisuals(
          this.localSpirit,
          this.localPos,
          this.localYaw,
          me.name,
          this.elapsedSec,
          dt,
          this.localSurfaceY
        );
      }
    }
    if (this.localTraveler) {
      this.localTraveler.group.visible = useTravelerAvatar;
      if (useTravelerAvatar) {
        updateLanternTravelerVisuals(
          this.localTraveler,
          this.localPos,
          this.localYaw,
          me.name,
          this.elapsedSec,
          dt,
          this.localSurfaceY,
          this.localSitting,
          1.0
        );
      }
    }
    if (this.localWanderer) {
      this.localWanderer.group.visible = useWandererAvatar;
      if (useWandererAvatar && this.daffodilBayRealm) {
        const wPalettes = pickDistinctWandererPalettes(
          me.id,
          me.outfit,
          partner?.id ?? null,
          partner?.outfit ?? null
        );
        applyWandererPalette(this.localWanderer, wPalettes.local);
        updateLakeWandererVisuals({
          entity: this.localWanderer,
          pos: this.localPos,
          yaw: this.localYaw,
          name: me.name,
          actionState: this.localWandererAction,
          timeSec: this.elapsedSec,
          dt,
          surfaceY: this.localSurfaceY,
          terrainNormal: this.daffodilBayRealm.terrainNormal(this.localPos.x, this.localPos.z),
          explicitSpeed: this.localMoveSpeed,
        });
      }
    }

    // 2. Remote Avatar smooth interpolation (Mirror Spirit / Lantern Traveler / Lake Wanderer)
    const online =
      this.cb.isOnlineConnected() &&
      this.remoteLastSeenAt > 0 &&
      nowMs - this.remoteLastSeenAt < 12000;
    const visibleInRealm = online && this.remoteRealm === this.currentRealm;

    if (this.remoteSpirit) {
      this.remoteSpirit.group.visible = visibleInRealm && useSpiritAvatar;
      this.remoteSpirit.trailMesh.visible = visibleInRealm && useSpiritAvatar;
    }
    if (this.remoteTraveler) {
      this.remoteTraveler.group.visible = visibleInRealm && useTravelerAvatar;
    }
    if (this.remoteWanderer) {
      this.remoteWanderer.group.visible = visibleInRealm && useWandererAvatar;
    }

    if (visibleInRealm) {
      const prevRx = this.remoteRenderPos.x;
      const prevRz = this.remoteRenderPos.z;
      const k = 1 - Math.exp(-13 * dt);
      this.remoteRenderPos.lerp(this.remoteTargetPos, k);

      const rMoved = Math.hypot(this.remoteRenderPos.x - prevRx, this.remoteRenderPos.z - prevRz);
      if (rMoved > 0.002 && this.remoteRenderPos.y <= 0.08 && !this.remoteSitting && this.remoteWandererState !== 'sit') {
        this.remoteRippleAccum += rMoved;
        if (this.remoteRippleAccum >= 0.48) {
          this.remoteRippleAccum = 0;
          const rCol = useTravelerAvatar
            ? this.remoteTraveler?.palette.lanternHex ?? 0xffcc70
            : useWandererAvatar
              ? 0xe8f6ff
              : this.remoteSpirit?.palette.rippleHex ?? 0xffb8ea;
          this.spawnRipple(
            this.remoteRenderPos.x,
            0.025,
            this.remoteRenderPos.z,
            rCol,
            0.25,
            1.9,
            0.44,
            1.25
          );
        }
      }

      const rSurface = this.getSupportSurfaceY(
        this.remoteRenderPos.x,
        this.remoteRenderPos.z,
        this.remoteRenderPos.y + 0.12
      );
      const rName = this.remoteName || partner?.name || '伙伴';

      if (useSpiritAvatar && this.remoteSpirit) {
        const palettes = pickDistinctSpiritPalettes(me.outfit, this.remoteOutfit || partner?.outfit);
        applySpiritPalette(this.remoteSpirit, palettes.remote);
        updateSpiritVisuals(
          this.remoteSpirit,
          this.remoteRenderPos,
          this.remoteYaw,
          rName,
          this.elapsedSec,
          dt,
          rSurface
        );
      } else if (useTravelerAvatar && this.remoteTraveler) {
        const tPalettes = pickDistinctTravelerPalettes(
          me.outfit,
          this.remoteOutfit || partner?.outfit
        );
        applyTravelerPalette(this.remoteTraveler, tPalettes.remote);
        updateLanternTravelerVisuals(
          this.remoteTraveler,
          this.remoteRenderPos,
          this.remoteYaw,
          rName,
          this.elapsedSec,
          dt,
          rSurface,
          this.remoteSitting,
          1.0
        );
      } else if (useWandererAvatar && this.remoteWanderer && this.daffodilBayRealm) {
        const wPalettes = pickDistinctWandererPalettes(
          me.id,
          me.outfit,
          partner?.id ?? null,
          this.remoteOutfit || partner?.outfit || null
        );
        const remotePalette =
          this.remotePaletteId && WANDERER_PALETTES[this.remotePaletteId]
            ? WANDERER_PALETTES[this.remotePaletteId]
            : wPalettes.remote;
        applyWandererPalette(this.remoteWanderer, remotePalette);

        const inferredSpeed = dt > 0.0001 ? Math.min(7.5, rMoved / dt) : 0;
        const rSpeed = Math.max(this.remoteMoveSpeed, inferredSpeed);
        const rAction: WandererActionState =
          this.remoteWandererState === 'sit' || this.remoteWandererState === 'admire'
            ? this.remoteWandererState
            : rSpeed > 0.14
              ? 'walk'
              : 'idle';

        updateLakeWandererVisuals({
          entity: this.remoteWanderer,
          pos: this.remoteRenderPos,
          yaw: this.remoteYaw,
          name: rName,
          actionState: rAction,
          timeSec: this.elapsedSec,
          dt,
          surfaceY: rSurface,
          terrainNormal: this.daffodilBayRealm.terrainNormal(
            this.remoteRenderPos.x,
            this.remoteRenderPos.z
          ),
          explicitSpeed: rSpeed,
        });

        if (rAction === 'admire') {
          this.remoteAdmireSparkleAccum += dt;
          if (this.remoteAdmireSparkleAccum >= 0.38) {
            this.remoteAdmireSparkleAccum = 0;
            const fx = this.remoteRenderPos.x + Math.sin(this.remoteYaw) * 0.45;
            const fz = this.remoteRenderPos.z + Math.cos(this.remoteYaw) * 0.45;
            this.spawnSparkleBurst(
              new THREE.Vector3(fx, this.remoteRenderPos.y + 0.38, fz),
              0xffe47a,
              3
            );
          }
        }
      }
    }

    // 3. Broadcast local 3D dream state (~15Hz QoS 0) over villia-relay
    if (this.cb.isOnlineConnected() && nowMs - this.lastNetSentAt >= 66) {
      this.lastNetSentAt = nowMs;
      this.cb.sendDreamState({
        x: Number(this.localPos.x.toFixed(3)),
        y: Number(this.localPos.y.toFixed(3)),
        z: Number(this.localPos.z.toFixed(3)),
        vy: Number(this.localVel.y.toFixed(2)),
        yaw: Number(this.localYaw.toFixed(3)),
        jumping: !this.localOnGround,
        outfit: me.outfit,
        name: me.name,
        realm: this.currentRealm,
        sitting: this.currentRealm === 'daffodil_bay' ? this.localBaySitting : this.localSitting,
        seatIndex: this.localSeatIndex,
        bayMood: this.bayMoodTarget,
        wandererState: useWandererAvatar ? this.localWandererAction : undefined,
        moveSpeed: Number(this.localMoveSpeed.toFixed(2)),
        paletteId: useWandererAvatar ? this.localWanderer?.palette.id : undefined,
        t: Date.now(),
      });
    }
  }

  private updateEnvironmentAnimations(dt: number): void {
    const t = this.elapsedSec;
    const nowMs = performance.now();

    if (this.realmEntryCooldown > 0) {
      this.realmEntryCooldown = Math.max(0, this.realmEntryCooldown - dt);
    }

    if (this.currentRealm === 'mirror_lake') {
      if (this.skyUniforms) this.skyUniforms.uTime.value = t;
      if (this.waterUniforms) this.waterUniforms.uTime.value = t;
      if (this.horizonCloudsGroup) {
        this.horizonCloudsGroup.rotation.y = t * 0.0045;
      }

      // 1. Update 3D Glass Jellyfish pod pulsing, squishy bounce & tentacle waves
      updateGlassJellyfishPod(this.jellyfish, t, dt);

      // 2. Update Drift Bottles floating & ripple push damping
      updateDriftBottles(this.driftBottles, t, dt);

      // 3. Proximity triggers for Jellyfish, Drift Bottles & Hidden Reflection Arch Rift
      this.updateMirrorLakeInteractions(dt, nowMs);

      // 4. Update rising micro-light bubbles
      if (this.microBubblesPoints && this.microBubbleBaseXZ && this.microBubbleSpeeds) {
        const posAttr = this.microBubblesPoints.geometry.attributes.position as THREE.BufferAttribute;
        const arr = posAttr.array as Float32Array;
        const count = this.microBubbleSpeeds.length;
        for (let i = 0; i < count; i++) {
          let ny = arr[i * 3 + 1] + this.microBubbleSpeeds[i] * dt;
          if (ny > 18) ny = 0.05;
          const bx = this.microBubbleBaseXZ[i * 2];
          const bz = this.microBubbleBaseXZ[i * 2 + 1];
          arr[i * 3] = bx + Math.sin(t * 0.6 + i) * 0.35;
          arr[i * 3 + 1] = ny;
          arr[i * 3 + 2] = bz + Math.cos(t * 0.55 + i * 1.3) * 0.35;
        }
        posAttr.needsUpdate = true;
      }
    } else if (this.currentRealm === 'starry_library' && this.fireflyStationRealm) {
      const bothSeated =
        this.localSitting &&
        this.remoteSitting &&
        this.remoteRealm === 'starry_library' &&
        this.cb.isOnlineConnected() &&
        nowMs - this.remoteLastSeenAt < 12000;

      const {
        returnRiftDist,
        returnRiftReveal,
        meadowRiftDist,
        meadowRiftReveal,
        nearBench,
        nearTrainBell,
      } = updateFireflyStationRealm(
        this.fireflyStationRealm,
        this.localPos,
        bothSeated,
        t,
        dt,
        () => {
          // Auto-triggered Starry Glass Train pass (broadcast if host or solo)
          this.audio.boostTrainTrackAudio(15.5);
          this.showPartnerShimmerWhisper(
            tx(
              '🌌 远方铁轨传来微响，一列玻璃星空列车正缓缓驶过…',
              '🌌 Di kejauhan, kereta bintang kaca melintas membawa debu emas…'
            )
          );
          if (this.cb.isOnlineConnected() && this.cb.isHostRole()) {
            const me = this.cb.getLocalProfile();
            this.cb.sendDreamEvent({
              kind: 'star_train',
              fromId: me.id,
              fromName: me.name,
              summoned: false,
            });
          }
        }
      );

      // Update contextual station action button (Bench sit/stand or Railway Bell summon)
      if (this.localSitting) {
        this.stationContextAction = 'stand';
        this.stationActionBtnEl.textContent = `🚶 ${tx('起身漫步', 'Berdiri')}`;
        this.stationActionBtnEl.classList.remove('hidden');
      } else if (nearBench) {
        this.stationContextAction = 'sit';
        this.stationActionBtnEl.textContent = `🪑 ${tx('坐下歇脚', 'Duduk di Bangku')}`;
        this.stationActionBtnEl.classList.remove('hidden');
      } else if (nearTrainBell) {
        this.stationContextAction = 'bell';
        this.stationActionBtnEl.textContent = `🔔 ${tx('摇响风铃 · 唤列车', 'Bunyikan Lonceng Kereta')}`;
        this.stationActionBtnEl.classList.remove('hidden');
      } else {
        this.stationContextAction = null;
        this.stationActionBtnEl.classList.add('hidden');
      }

      if (meadowRiftReveal >= 0.36 && nowMs - this.lastStationMeadowResonanceAt > 9500) {
        this.lastStationMeadowResonanceAt = nowMs;
        this.audio.playRiftResonance();
      }

      // Forward trackside meadow rift vs western quiet puddle return rift whispers
      if (meadowRiftReveal > 0.38 && meadowRiftReveal >= returnRiftReveal && !this.realmTransitioning) {
        this.activeWhisperTarget = 'daffodil_bay';
        this.riftWhisperBtnEl.textContent = tx(
          '🌼 老旧站牌后吹来水仙微风 · 轻触或走近步入',
          '🌼 Angin bunga bakung di balik papan tua · Ketuk atau dekati untuk masuk'
        );
        this.riftWhisperBtnEl.classList.remove('hidden');
        if (meadowRiftDist < 1.72 && this.realmEntryCooldown <= 0) {
          this.transitionToRealm('daffodil_bay', true);
        }
      } else if (returnRiftReveal > 0.45 && !this.realmTransitioning) {
        this.activeWhisperTarget = 'mirror_lake';
        this.riftWhisperBtnEl.textContent = tx(
          '……积水倒影里泛起了镜湖的微光',
          '……bayangan genangan air memantulkan cahaya Danau Cermin'
        );
        this.riftWhisperBtnEl.classList.remove('hidden');
        if (returnRiftDist < 1.65 && this.realmEntryCooldown <= 0) {
          this.transitionToRealm('mirror_lake', true);
        }
      } else {
        this.activeWhisperTarget = null;
        this.riftWhisperBtnEl.classList.add('hidden');
      }
    } else if (
      this.currentRealm === 'daffodil_bay' &&
      this.daffodilBayRealm &&
      this.scene &&
      this.renderer &&
      this.camera
    ) {
      const { returnRiftDist, returnRiftReveal } = this.daffodilBayRealm.update({
        timeSec: t,
        dt,
        playerPos: this.localPos,
        cameraPos: this.camera.position,
        scene: this.scene,
        renderer: this.renderer,
        bloomPass: this.bloomPass,
      });

      if (returnRiftReveal >= 0.36 && nowMs - this.lastDaffodilReturnResonanceAt > 9500) {
        this.lastDaffodilReturnResonanceAt = nowMs;
        this.audio.playRiftResonance();
      }

      if (
        this.bayViewMode === 'roam' &&
        returnRiftReveal > 0.45 &&
        !this.realmTransitioning
      ) {
        this.activeWhisperTarget = 'starry_library';
        this.riftWhisperBtnEl.textContent = tx(
          '……古树影后隐约传来星空站台的风铃与铁轨微响',
          '……di balik pohon ek tua terdengar lonceng angin Stasiun Bintang'
        );
        this.riftWhisperBtnEl.classList.remove('hidden');
        if (returnRiftDist < 1.72 && this.realmEntryCooldown <= 0) {
          this.transitionToRealm('starry_library', true);
        }
      } else {
        this.activeWhisperTarget = null;
        this.riftWhisperBtnEl.classList.add('hidden');
      }

      // Update contextual Lake Wanderer interaction button (Admire Daffodils / Sit by Lakeside)
      if (this.bayViewMode === 'roam' && !this.realmTransitioning) {
        if (this.localBaySitting) {
          this.bayContextAction = 'stand';
          this.stationActionBtnEl.textContent = `🚶 ${tx('起身漫步', 'Berdiri')}`;
          this.stationActionBtnEl.classList.remove('hidden');
        } else {
          const ld = this.daffodilBayRealm.landDist(this.localPos.x, this.localPos.z);
          const nearBoulder = this.daffodilBayRealm.boulders.some(
            (b) => Math.hypot(this.localPos.x - b.x, this.localPos.z - b.z) < b.r + 1.55
          );
          if (ld < 3.6 || nearBoulder) {
            this.bayContextAction = 'sit';
            this.stationActionBtnEl.textContent = `🪨 ${tx('湖边静坐远眺', 'Duduk di Tepi Danau')}`;
          } else {
            this.bayContextAction = 'admire';
            this.stationActionBtnEl.textContent = `🌼 ${tx('弯腰赏花', 'Nikmati Bunga Bakung')}`;
          }
          this.stationActionBtnEl.classList.remove('hidden');
        }
      } else {
        this.bayContextAction = null;
        this.stationActionBtnEl.classList.add('hidden');
      }
    }

    // 5. Update expanding glowing water ripples
    for (const r of this.ripplePool) {
      if (!r.active) continue;
      r.age += dt;
      if (r.age >= r.maxAge) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      const p = r.age / r.maxAge;
      const ease = 1 - Math.pow(1 - p, 2.2);
      const s = r.startScale + (r.endScale - r.startScale) * ease;
      r.mesh.scale.set(s, s, s);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = r.peakOpacity * (1 - p) * (1 - p * 0.5);
    }

    // 6. Update translucent iridescent rainbow glass bubbles
    for (let i = this.rainbowBubbles.length - 1; i >= 0; i--) {
      const rb = this.rainbowBubbles[i];
      rb.age += dt;
      if (rb.age >= rb.maxAge) {
        this.scene?.remove(rb.mesh);
        rb.mat.dispose();
        this.rainbowBubbles.splice(i, 1);
        continue;
      }
      rb.vel.x *= Math.exp(-1.1 * dt);
      rb.vel.z *= Math.exp(-1.1 * dt);
      rb.mesh.position.x += (rb.vel.x + Math.sin(t * 2.2 + rb.wobblePhase) * 0.25) * dt;
      rb.mesh.position.y += rb.vel.y * dt;
      rb.mesh.position.z += (rb.vel.z + Math.cos(t * 1.9 + rb.wobblePhase) * 0.25) * dt;

      const p = rb.age / rb.maxAge;
      const grow = Math.min(1, rb.age / 0.28);
      const wobble = 1 + Math.sin(t * 5 + rb.wobblePhase) * 0.08;
      rb.mesh.scale.setScalar(rb.baseScale * grow * wobble);
      rb.mat.opacity = 0.56 * grow * (p > 0.72 ? Math.max(0, (1 - p) / 0.28) : 1);
    }

    // 7. Update upward shimmering sparkle bursts (jellyfish bounce & bottle collect)
    for (let i = this.sparkleParticles.length - 1; i >= 0; i--) {
      const sp = this.sparkleParticles[i];
      sp.age += dt;
      if (sp.age >= sp.maxAge) {
        this.scene?.remove(sp.sprite);
        (sp.sprite.material as THREE.SpriteMaterial).dispose();
        this.sparkleParticles.splice(i, 1);
        continue;
      }
      sp.sprite.position.addScaledVector(sp.vel, dt);
      sp.vel.x *= Math.exp(-1.8 * dt);
      sp.vel.z *= Math.exp(-1.8 * dt);
      const p = sp.age / sp.maxAge;
      const fade = Math.sin(Math.min(1, p) * Math.PI);
      (sp.sprite.material as THREE.SpriteMaterial).opacity = fade * 0.88;
      const sc = sp.baseScale * (0.65 + 0.55 * fade);
      sp.sprite.scale.set(sc, sc, 1);
    }

    // 8. Random glowing shooting stars across the upper twilight/starry dome (not during daytime spring sky)
    if (this.currentRealm !== 'daffodil_bay') {
      this.nextShootingStarIn -= dt;
      if (this.nextShootingStarIn <= 0 && this.scene) {
        this.nextShootingStarIn = 3.6 + Math.random() * 4.6;
        this.spawnShootingStar(this.scene);
      }
    }

    for (let i = this.shootingStars.length - 1; i >= 0; i--) {
      const ss = this.shootingStars[i];
      ss.age += dt;
      if (ss.age >= ss.maxAge) {
        this.scene?.remove(ss.line);
        ss.line.geometry.dispose();
        ss.mat.dispose();
        this.shootingStars.splice(i, 1);
        continue;
      }
      const headT = ss.age;
      const SEG = 10;
      for (let s = 0; s < SEG; s++) {
        const lagT = Math.max(0, headT - s * 0.022);
        ss.positions[s * 3] = ss.start.x + ss.vel.x * lagT;
        ss.positions[s * 3 + 1] = ss.start.y + ss.vel.y * lagT - 0.8 * lagT * lagT;
        ss.positions[s * 3 + 2] = ss.start.z + ss.vel.z * lagT;
      }
      (ss.line.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      const p = ss.age / ss.maxAge;
      ss.mat.opacity = Math.sin(p * Math.PI) * 0.9;
    }

    // 9. Update ascending 3D Glowing Wish Bubbles
    for (let i = this.wishBubbles.length - 1; i >= 0; i--) {
      const wb = this.wishBubbles[i];
      wb.age += dt;
      if (wb.age >= wb.maxAge) {
        this.scene?.remove(wb.group);
        wb.sphereMat.dispose();
        wb.labelMat.dispose();
        wb.labelTex.dispose();
        this.wishBubbles.splice(i, 1);
        continue;
      }
      wb.y += 0.64 * dt;
      const swirl = wb.age * 0.9 + wb.phase;
      wb.group.position.set(
        wb.baseX + Math.sin(swirl) * (0.35 + wb.age * 0.03),
        wb.y,
        wb.baseZ + Math.cos(swirl * 0.85) * (0.35 + wb.age * 0.03)
      );
      const pulse = 1 + Math.sin(wb.age * 2.8 + wb.phase) * 0.05;
      wb.group.scale.setScalar(pulse);

      const fadeIn = Math.min(1, wb.age / 0.45);
      const fadeOut = wb.age > wb.maxAge - 3 ? Math.max(0, (wb.maxAge - wb.age) / 3) : 1;
      wb.sphereMat.opacity = 0.56 * fadeIn * fadeOut;
      wb.labelMat.opacity = 0.96 * fadeIn * fadeOut;
    }
  }

  private updateCameraRig(dt: number): void {
    if (!this.camera) return;

    if (this.currentRealm === 'daffodil_bay') {
      if (this.bayViewMode === 'underwater') {
        this.camLookTarget.lerp(this.uwLookTarget, 1 - Math.exp(-6.5 * dt));
        const horizDist = Math.cos(this.uwCamPitch) * this.uwCamDist;
        const camX = this.camLookTarget.x + Math.sin(this.uwCamYaw) * horizDist;
        const camZ = this.camLookTarget.z + Math.cos(this.uwCamYaw) * horizDist;
        const rawCamY = this.camLookTarget.y + Math.sin(this.uwCamPitch) * this.uwCamDist;
        const localBed = Math.max(
          daffodilTerrainH(camX, camZ),
          daffodilTerrainH(camX + 0.55, camZ),
          daffodilTerrainH(camX - 0.55, camZ),
          daffodilTerrainH(camX, camZ + 0.55),
          daffodilTerrainH(camX, camZ - 0.55)
        );
        const minCamY = localBed + 0.52;
        const maxCamY = -0.22;
        const camY =
          minCamY < maxCamY
            ? THREE.MathUtils.clamp(rawCamY, minCamY, maxCamY)
            : Math.max(minCamY, rawCamY);
        this.camera.position.set(camX, camY, camZ);
        this.camera.lookAt(this.camLookTarget);
        return;
      }

      const desiredLook = new THREE.Vector3(
        this.localPos.x,
        this.localPos.y + 1.08,
        this.localPos.z
      );
      this.camLookTarget.lerp(desiredLook, 1 - Math.exp(-8 * dt));

      const horizDist = Math.cos(this.camPitch) * this.camDist;
      const camX = this.camLookTarget.x + Math.sin(this.camYaw) * horizDist;
      const camZ = this.camLookTarget.z + Math.cos(this.camYaw) * horizDist;
      const rawCamY = this.camLookTarget.y + Math.sin(this.camPitch) * this.camDist;
      const localBed = Math.max(
        daffodilTerrainH(camX, camZ),
        daffodilTerrainH(camX + 0.55, camZ),
        daffodilTerrainH(camX - 0.55, camZ),
        daffodilTerrainH(camX, camZ + 0.55),
        daffodilTerrainH(camX, camZ - 0.55)
      );
      const camY = Math.max(rawCamY, localBed + 0.52, 0.28);

      this.camera.position.set(camX, camY, camZ);
      this.camera.lookAt(this.camLookTarget);
      return;
    }

    const desiredLook = new THREE.Vector3(
      this.localPos.x,
      this.localPos.y * 0.65 + 1.05,
      this.localPos.z
    );
    this.camLookTarget.lerp(desiredLook, 1 - Math.exp(-8 * dt));

    const horizDist = Math.cos(this.camPitch) * this.camDist;
    const camX = this.camLookTarget.x + Math.sin(this.camYaw) * horizDist;
    const camY = Math.max(0.55, this.camLookTarget.y + Math.sin(this.camPitch) * this.camDist);
    const camZ = this.camLookTarget.z + Math.cos(this.camYaw) * horizDist;

    this.camera.position.set(camX, camY, camZ);
    this.camera.lookAt(this.camLookTarget);
  }

  // =========================================================================
  // Spawners: Glowing Water Ripples, Shooting Stars & 3D Wish Bubbles
  // =========================================================================

  private spawnRipple(
    x: number,
    y: number,
    z: number,
    colorHex: number,
    startScale: number,
    endScale: number,
    peakOpacity: number,
    maxAge: number
  ): void {
    const slot = this.ripplePool[this.rippleCursor];
    this.rippleCursor = (this.rippleCursor + 1) % this.ripplePool.length;

    slot.active = true;
    slot.age = 0;
    slot.maxAge = maxAge;
    slot.startScale = startScale;
    slot.endScale = endScale;
    slot.peakOpacity = peakOpacity;

    const mat = slot.mesh.material as THREE.MeshBasicMaterial;
    mat.color.setHex(colorHex);
    mat.opacity = peakOpacity;
    slot.mesh.position.set(x, y, z);
    slot.mesh.scale.set(startScale, startScale, startScale);
    slot.mesh.visible = true;
  }

  private spawnConcentricLandingRipples(x: number, y: number, z: number, colorHex: number): void {
    this.spawnRipple(x, y, z, colorHex, 0.35, 3.6, 0.85, 1.45);
    this.spawnRipple(x, y + 0.004, z, 0xffffff, 0.18, 2.2, 0.65, 1.05);
  }

  private spawnShootingStar(scene: THREE.Scene): void {
    const SEG = 10;
    const positions = new Float32Array(SEG * 3);
    const ang = Math.random() * Math.PI * 2;
    const dist = 62 + Math.random() * 35;
    const start = new THREE.Vector3(
      Math.cos(ang) * dist,
      28 + Math.random() * 20,
      Math.sin(ang) * dist
    );
    const tangent = new THREE.Vector3(-Math.sin(ang), -0.28 - Math.random() * 0.2, Math.cos(ang)).normalize();
    const speed = 34 + Math.random() * 16;
    const vel = tangent.multiplyScalar(speed);

    for (let i = 0; i < SEG; i++) {
      positions[i * 3] = start.x;
      positions[i * 3 + 1] = start.y;
      positions[i * 3 + 2] = start.z;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.LineBasicMaterial({
      color: Math.random() < 0.5 ? 0xfff3d1 : 0xd6f6ff,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const line = new THREE.Line(geo, mat);
    line.frustumCulled = false;
    scene.add(line);

    this.shootingStars.push({
      line,
      positions,
      mat,
      start,
      vel,
      age: 0,
      maxAge: 1.25 + Math.random() * 0.45,
    });
  }

  private releaseLocalWishBubble(text: string): void {
    if (!this.active) return;
    const me = this.cb.getLocalProfile();
    const id = `wb-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    this.seenWishIds.add(id);

    const bx = this.localPos.x + Math.sin(this.localYaw) * 0.75;
    const by = this.localPos.y + 1.25;
    const bz = this.localPos.z + Math.cos(this.localYaw) * 0.75;

    this.audio.playWishBubbleFly();
    const tint = me.outfit === 'lin' ? 0xffa8e2 : 0x86ecff;
    this.spawnWishBubbleMesh(id, me.name, text, new THREE.Vector3(bx, by, bz), tint);
    this.spawnRipple(bx, this.localSurfaceY + 0.03, bz, tint, 0.25, 2.2, 0.65, 1.2);

    if (this.cb.isOnlineConnected()) {
      this.cb.sendDreamEvent({
        kind: 'wish_bubble',
        id,
        authorId: me.id,
        authorName: me.name,
        outfit: me.outfit,
        text,
        x: Number(bx.toFixed(2)),
        y: Number(by.toFixed(2)),
        z: Number(bz.toFixed(2)),
        realm: this.currentRealm,
      });
    }
    this.cb.onToast(tx('🫧 心愿已化作发光泡泡升向水母星空～', '🫧 Harapan berubah menjadi gelembung bercahaya~'));
  }

  // =========================================================================
  // Light Dream Interactions: Jellyfish Bounce, Drift Bottles, Bubble Ripple Skill & Hidden Rift
  // =========================================================================

  private updateMirrorLakeInteractions(dt: number, nowMs: number): void {
    const px = this.localPos.x;
    const py = this.localPos.y + 0.78;
    const pz = this.localPos.z;

    // 1. Proximity touch for Glass Jellyfish
    for (const jf of this.jellyfish) {
      if (nowMs - jf.lastTriggeredAt < 680) continue;
      const dx = px - jf.group.position.x;
      const dy = py - jf.group.position.y;
      const dz = pz - jf.group.position.z;
      const touchDist = 1.65 * jf.baseScale;
      if (dx * dx + dy * dy + dz * dz <= touchDist * touchDist) {
        this.interactWithJellyfish(jf, true);
      }
    }

    // 2. Proximity collect for Floating Drift Bottles
    for (const b of this.driftBottles) {
      if (b.collected) continue;
      const distXZ = Math.hypot(px - b.posX, pz - b.posZ);
      if (distXZ <= 1.85 && this.localPos.y < 1.35) {
        this.collectDriftBottle(b);
      }
    }

    // 3. Hidden Reflection Arch Rift (Proximity Reveal + Ripple Sweep Reveal)
    if (this.hiddenRift) {
      if (this.riftRippleBoostTimer > 0) {
        this.riftRippleBoostTimer = Math.max(0, this.riftRippleBoostTimer - dt);
      }
      const rDist = Math.hypot(px - this.hiddenRift.position.x, pz - this.hiddenRift.position.z);
      const proxReveal = rDist < 10.5 ? THREE.MathUtils.clamp((10.5 - rDist) / 5.4, 0, 1) : 0;
      const rippleReveal = this.riftRippleBoostTimer > 0 ? Math.min(1, this.riftRippleBoostTimer / 2.2) : 0;
      const targetReveal = Math.max(proxReveal, rippleReveal);

      const prevReveal = this.hiddenRift.revealAmount;
      updateHiddenMirrorRift(this.hiddenRift, targetReveal, this.elapsedSec, dt);

      if (prevReveal < 0.36 && this.hiddenRift.revealAmount >= 0.36 && nowMs - this.lastRiftResonanceAt > 9000) {
        this.lastRiftResonanceAt = nowMs;
        this.audio.playRiftResonance();
      }

      if (this.hiddenRift.revealAmount > 0.35 && !this.realmTransitioning) {
        this.activeWhisperTarget = 'starry_library';
        this.riftWhisperBtnEl.textContent = tx(
          '✨ 萤火虫微光缝隙 · 轻触或走近步入另一侧',
          '✨ Celah cahaya kunang-kunang · Ketuk atau dekati untuk melangkah masuk'
        );
        this.riftWhisperBtnEl.classList.remove('hidden');

        // Smooth walk-in entry into the Second Dream
        if (rDist < 1.85 && this.realmEntryCooldown <= 0) {
          this.transitionToRealm('starry_library', true);
        }
      } else {
        this.activeWhisperTarget = null;
        this.riftWhisperBtnEl.classList.add('hidden');
      }
    }
  }

  private handleCanvasTap(clientX: number, clientY: number): void {
    if (!this.camera || !this.renderer) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndcX = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    const ndcY = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;

    this.raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), this.camera);

    const targets: THREE.Object3D[] = [];
    if (this.currentRealm === 'mirror_lake') {
      if (this.hiddenRift && this.hiddenRift.revealAmount > 0.42) {
        targets.push(this.hiddenRift.hitMesh);
      }
      for (const b of this.driftBottles) {
        if (!b.collected) targets.push(b.hitMesh);
      }
      for (const jf of this.jellyfish) {
        targets.push(jf.hitMesh);
      }
    } else if (this.currentRealm === 'starry_library' && this.fireflyStationRealm) {
      if (this.fireflyStationRealm.returnRift.revealAmount > 0.35) {
        targets.push(this.fireflyStationRealm.returnRift.hitMesh);
      }
      if (this.fireflyStationRealm.meadowRift.revealAmount > 0.35) {
        targets.push(this.fireflyStationRealm.meadowRift.hitMesh);
      }
      targets.push(this.fireflyStationRealm.bench.hitMesh);
      targets.push(this.fireflyStationRealm.trainBell.hitMesh);
      for (const lamp of this.fireflyStationRealm.lamps) {
        targets.push(lamp.hitMesh);
      }
    } else if (this.currentRealm === 'daffodil_bay' && this.daffodilBayRealm) {
      if (this.daffodilBayRealm.returnRift.revealAmount > 0.35) {
        targets.push(this.daffodilBayRealm.returnRift.hitMesh);
      }
    }

    const hits = this.raycaster.intersectObjects(targets, false);
    if (hits.length === 0) return;

    const data = hits[0].object.userData as { interactType?: string; index?: number };
    if (data.interactType === 'rift' && this.currentRealm === 'mirror_lake') {
      this.transitionToRealm('starry_library', true);
    } else if (data.interactType === 'return_rift' && this.currentRealm === 'starry_library') {
      this.transitionToRealm('mirror_lake', true);
    } else if (data.interactType === 'meadow_rift' && this.currentRealm === 'starry_library') {
      this.transitionToRealm('daffodil_bay', true);
    } else if (data.interactType === 'daffodil_return_rift' && this.currentRealm === 'daffodil_bay') {
      this.transitionToRealm('starry_library', true);
    } else if (data.interactType === 'bottle' && typeof data.index === 'number') {
      const bottle = this.driftBottles[data.index];
      if (bottle && !bottle.collected) {
        this.collectDriftBottle(bottle);
      }
    } else if (data.interactType === 'jellyfish' && typeof data.index === 'number') {
      const jf = this.jellyfish[data.index];
      if (jf) {
        this.interactWithJellyfish(jf, true);
      }
    } else if (data.interactType === 'station_bench' && this.currentRealm === 'starry_library') {
      if (this.localSitting) {
        this.standUpFromBench();
      } else {
        this.sitOnStationBench();
      }
    } else if (data.interactType === 'train_bell' && this.currentRealm === 'starry_library') {
      this.summonStarryTrainViaBell();
    } else if (
      data.interactType === 'station_lamp' &&
      typeof data.index === 'number' &&
      this.fireflyStationRealm
    ) {
      const lamp = this.fireflyStationRealm.lamps[data.index];
      if (lamp) {
        const nextBright = !lamp.bright;
        setStationLampBright(lamp, nextBright);
        this.audio.playRailwayChime(nextBright);
        this.spawnRipple(lamp.position.x, lamp.position.y + 0.03, lamp.position.z, 0xffd678, 0.3, 3.4, 0.65, 1.3);
        this.spawnSparkleBurst(
          new THREE.Vector3(lamp.position.x, lamp.position.y + 2.75, lamp.position.z - 0.5),
          0xffe494,
          10
        );
        if (this.cb.isOnlineConnected()) {
          this.cb.sendDreamEvent({
            kind: 'station_lamp_toggle',
            index: lamp.index,
            bright: nextBright,
            fromId: this.cb.getLocalProfile().id,
          });
        }
      }
    }
  }

  private handleStationContextAction(): void {
    if (this.currentRealm !== 'starry_library') return;
    if (this.stationContextAction === 'sit') {
      this.sitOnStationBench();
    } else if (this.stationContextAction === 'stand') {
      this.standUpFromBench();
    } else if (this.stationContextAction === 'bell') {
      this.summonStarryTrainViaBell();
    }
  }

  private handleBayContextAction(): void {
    if (this.currentRealm !== 'daffodil_bay' || this.bayViewMode !== 'roam') return;
    if (this.bayContextAction === 'stand' || this.localBaySitting) {
      this.standUpFromBayRest();
    } else if (this.bayContextAction === 'sit') {
      this.sitByDaffodilLakeside();
    } else if (this.bayContextAction === 'admire') {
      this.admireDaffodils();
    }
  }

  private admireDaffodils(): void {
    if (this.currentRealm !== 'daffodil_bay') return;
    this.localBaySitting = false;
    this.localAdmireTimer = 3.8;
    this.localAdmireSparkleAccum = 0;
    this.localVel.set(0, 0, 0);
    this.audio.playWaterRipple(false);
    const fx = this.localPos.x + Math.sin(this.localYaw) * 0.46;
    const fz = this.localPos.z + Math.cos(this.localYaw) * 0.46;
    this.spawnSparkleBurst(new THREE.Vector3(fx, this.localPos.y + 0.42, fz), 0xffe47a, 9);
    if (this.cb.isOnlineConnected()) {
      const me = this.cb.getLocalProfile();
      this.cb.sendDreamEvent({
        kind: 'wanderer_act',
        action: 'admire',
        fromId: me.id,
        fromName: me.name,
        x: Number(this.localPos.x.toFixed(3)),
        y: Number(this.localPos.y.toFixed(3)),
        z: Number(this.localPos.z.toFixed(3)),
        yaw: Number(this.localYaw.toFixed(3)),
      });
    }
  }

  private sitByDaffodilLakeside(): void {
    if (this.currentRealm !== 'daffodil_bay') return;
    this.localAdmireTimer = 0;
    this.localBaySitting = true;
    this.localVel.set(0, 0, 0);
    // Gently face toward the shimmering lake water (+X direction)
    this.localYaw = Math.PI * 0.5;
    this.audio.playWaterRipple(false);
    this.spawnSparkleBurst(
      new THREE.Vector3(this.localPos.x, this.localPos.y + 0.55, this.localPos.z),
      0xffefb0,
      7
    );
    if (this.cb.isOnlineConnected()) {
      const me = this.cb.getLocalProfile();
      this.cb.sendDreamEvent({
        kind: 'wanderer_act',
        action: 'sit',
        fromId: me.id,
        fromName: me.name,
        x: Number(this.localPos.x.toFixed(3)),
        y: Number(this.localPos.y.toFixed(3)),
        z: Number(this.localPos.z.toFixed(3)),
        yaw: Number(this.localYaw.toFixed(3)),
      });
    }
  }

  private standUpFromBayRest(): void {
    if (!this.localBaySitting) return;
    this.localBaySitting = false;
    if (this.cb.isOnlineConnected()) {
      const me = this.cb.getLocalProfile();
      this.cb.sendDreamEvent({
        kind: 'wanderer_act',
        action: 'stand',
        fromId: me.id,
        fromName: me.name,
        x: Number(this.localPos.x.toFixed(3)),
        y: Number(this.localPos.y.toFixed(3)),
        z: Number(this.localPos.z.toFixed(3)),
        yaw: Number(this.localYaw.toFixed(3)),
      });
    }
  }

  private sitOnStationBench(): void {
    if (!this.fireflyStationRealm || this.currentRealm !== 'starry_library') return;
    const bench = this.fireflyStationRealm.bench;
    // Automatically pick the open side-by-side seat if partner is already seated!
    let slot = this.localPos.x < 0 ? 0 : 1;
    const partnerSeated =
      this.remoteSitting &&
      this.remoteRealm === 'starry_library' &&
      this.cb.isOnlineConnected() &&
      performance.now() - this.remoteLastSeenAt < 12000;
    if (partnerSeated) {
      slot = this.remoteSeatIndex === 0 ? 1 : 0;
    }
    const seat = bench.seats[slot] ?? bench.seats[0];
    this.localSitting = true;
    this.localSeatIndex = slot;
    this.localPos.set(seat.x, seat.y, seat.z);
    this.localVel.set(0, 0, 0);
    this.localYaw = seat.yaw;
    this.localSurfaceY = bench.position.y;
    this.localOnGround = true;
    this.audio.playWaterRipple(false);
    this.spawnSparkleBurst(new THREE.Vector3(seat.x, seat.y + 0.85, seat.z), 0xffe49c, 8);
  }

  private standUpFromBench(): void {
    if (!this.localSitting) return;
    this.localSitting = false;
    // Gently step forward onto the station deck in front of the bench
    this.localPos.set(this.localPos.x, 0.28, -1.42);
    this.localSurfaceY = 0.28;
    this.localOnGround = true;
  }

  private summonStarryTrainViaBell(): void {
    if (!this.fireflyStationRealm || this.currentRealm !== 'starry_library') return;
    const bell = this.fireflyStationRealm.trainBell;
    bell.ringTimer = 2.4;
    this.audio.playRailwayChime(true);
    this.spawnSparkleBurst(
      new THREE.Vector3(bell.position.x - 0.68, bell.position.y + 1.95, bell.position.z),
      0xffe496,
      12
    );
    this.spawnRipple(bell.position.x - 0.4, bell.position.y + 0.03, bell.position.z, 0xffe08a, 0.3, 4.2, 0.7, 1.4);

    const nowMs = performance.now();
    if (nowMs - this.lastTrainSummonAt < 4000) return;
    this.lastTrainSummonAt = nowMs;

    if (this.fireflyStationRealm.starryTrain.active) {
      this.showPartnerShimmerWhisper(
        tx('✨ 星空列车已在远方星轨上缓缓驶过…', '✨ Kereta bintang sedang melintas di cakrawala…')
      );
      return;
    }
    this.launchStarryTrain(true, this.cb.getLocalProfile().name);
  }

  private launchStarryTrain(broadcast: boolean, summonedByName?: string): void {
    if (!this.fireflyStationRealm) return;
    if (!triggerStarryTrainPass(this.fireflyStationRealm)) return;
    this.fireflyStationRealm.trainBell.ringTimer = 2.4;
    this.audio.boostTrainTrackAudio(this.fireflyStationRealm.starryTrain.durationSec);

    if (summonedByName) {
      this.showPartnerShimmerWhisper(
        tx(
          `🌌 ${summonedByName} 摇响了风铃，玻璃星空列车带着金色星屑缓缓驶来…`,
          `🌌 ${summonedByName} membunyikan lonceng, kereta bintang kaca melintas dengan debu emas…`
        )
      );
    } else {
      this.showPartnerShimmerWhisper(
        tx(
          '🌌 远方铁轨传来轻响，一列玻璃星空列车缓缓驶过天际…',
          '🌌 Di kejauhan, kereta bintang kaca melintas perlahan di cakrawala…'
        )
      );
    }

    if (broadcast && this.cb.isOnlineConnected()) {
      const me = this.cb.getLocalProfile();
      this.cb.sendDreamEvent({
        kind: 'star_train',
        fromId: me.id,
        fromName: me.name,
        summoned: Boolean(summonedByName),
      });
    }
  }

  private interactWithJellyfish(jf: JellyfishEntity, broadcast: boolean): void {
    const nowMs = performance.now();
    triggerJellyfishBounce(jf, nowMs);
    this.audio.playJellyfishDroplet(jf.index);
    this.spawnSparkleBurst(jf.group.position, jf.glowHex, 12);

    if (jf.group.position.y < 3.6) {
      this.spawnRipple(jf.group.position.x, 0.03, jf.group.position.z, jf.glowHex, 0.35, 2.8, 0.58, 1.3);
    }

    if (broadcast && this.cb.isOnlineConnected()) {
      this.cb.sendDreamEvent({
        kind: 'jellyfish_bounce',
        index: jf.index,
        fromId: this.cb.getLocalProfile().id,
      });
    }
  }

  private resetDriftBottles(): void {
    this.collectedFragmentIds.clear();
    for (const b of this.driftBottles) {
      b.collected = false;
      b.collectFade = 1;
      b.posX = b.homeX;
      b.posZ = b.homeZ;
      b.velX = 0;
      b.velZ = 0;
      b.group.position.set(b.homeX, 0.1, b.homeZ);
      b.group.rotation.set(0, 0, 0);
      b.group.scale.setScalar(1);
      b.group.visible = true;
      (b.glowSprite.material as THREE.SpriteMaterial).opacity = 0.52;
      (b.haloMesh.material as THREE.MeshBasicMaterial).opacity = 0.36;
    }
    if (this.localSpirit) {
      setSpiritOrbitMoteCount(this.localSpirit, 0);
    }
    this.updateFragmentCounterUi();
  }

  private collectDriftBottle(bottle: DriftBottleEntity): void {
    if (bottle.collected) return;
    bottle.collected = true;
    this.collectedFragmentIds.add(bottle.fragment.id);

    const collectedCount = this.collectedFragmentIds.size;
    if (this.localSpirit) {
      setSpiritOrbitMoteCount(this.localSpirit, collectedCount);
    }
    this.updateFragmentCounterUi();

    this.audio.playFragmentCollect();
    const pos = new THREE.Vector3(bottle.posX, 0.35, bottle.posZ);
    this.spawnSparkleBurst(pos, 0xffe6a0, 16);
    this.spawnConcentricLandingRipples(bottle.posX, 0.03, bottle.posZ, 0xffe49e);

    this.showFragmentCard(bottle.fragment, collectedCount, DREAM_MEMORY_FRAGMENTS.length);
  }

  private updateFragmentCounterUi(): void {
    const total = DREAM_MEMORY_FRAGMENTS.length;
    const count = this.collectedFragmentIds.size;
    this.fragmentPillEl.textContent = `✨ ${count}/${total}`;
  }

  private showFragmentCard(fragment: DreamMemoryFragment, count: number, total: number): void {
    if (this.fragmentCardTimer !== null) {
      window.clearTimeout(this.fragmentCardTimer);
      this.fragmentCardTimer = null;
    }
    const tagEl = this.fragmentCardEl.querySelector('#dream-fragment-tag')!;
    const countEl = this.fragmentCardEl.querySelector('#dream-fragment-count')!;
    const zhEl = this.fragmentCardEl.querySelector('#dream-fragment-zh')!;
    const idEl = this.fragmentCardEl.querySelector('#dream-fragment-id')!;

    tagEl.textContent = `🫙 ${fragment.tagZh} · ${fragment.tagId}`;
    countEl.textContent = `✨ ${count}/${total}`;
    zhEl.textContent = `「${fragment.zh}」`;
    idEl.textContent = `“${fragment.idText}”`;

    this.fragmentCardEl.classList.remove('hidden');
    this.fragmentCardTimer = window.setTimeout(() => {
      this.hideFragmentCard();
    }, 7600);
  }

  private hideFragmentCard(): void {
    if (this.fragmentCardTimer !== null) {
      window.clearTimeout(this.fragmentCardTimer);
      this.fragmentCardTimer = null;
    }
    this.fragmentCardEl.classList.add('hidden');
  }

  private triggerBubbleRippleSkill(): void {
    if (!this.active || this.wishModalOpen || this.realmTransitioning) return;
    const nowMs = performance.now();
    if (nowMs - this.lastBubbleSkillAt < 620) return;
    this.lastBubbleSkillAt = nowMs;

    const me = this.cb.getLocalProfile();
    const tint =
      this.currentRealm === 'starry_library'
        ? 0xffe498
        : this.localSpirit?.palette.rippleHex ?? 0x9cf2ff;
    const origin = new THREE.Vector3(this.localPos.x, this.localSurfaceY + 0.035, this.localPos.z);

    this.audio.playBubbleRippleSkill();
    this.spawnMirrorRippleSkillEffects(origin, tint);
    this.applyRippleWavePush(origin, 9.0);

    // Sweeping a bubble ripple near the hidden Mirror Lake rift softly unveils it!
    if (this.currentRealm === 'mirror_lake' && this.hiddenRift) {
      const distToRift = Math.hypot(
        origin.x - this.hiddenRift.position.x,
        origin.z - this.hiddenRift.position.z
      );
      if (distToRift < 11.8) {
        this.riftRippleBoostTimer = 14.0;
        if (nowMs - this.lastRiftResonanceAt > 6000) {
          this.lastRiftResonanceAt = nowMs;
          this.audio.playRiftResonance();
        }
      }
    }

    if (this.cb.isOnlineConnected()) {
      const id = `rp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      this.seenRippleIds.add(id);
      this.cb.sendDreamEvent({
        kind: 'ripple_pulse',
        id,
        fromId: me.id,
        fromName: me.name,
        x: Number(origin.x.toFixed(2)),
        y: Number(origin.y.toFixed(2)),
        z: Number(origin.z.toFixed(2)),
        tintHex: tint,
        realm: this.currentRealm,
      });
    }
  }

  private spawnMirrorRippleSkillEffects(origin: THREE.Vector3, tintHex: number): void {
    // On flat shallow water / shoreline, expand triple luminous concentric mirror waves; on sloped grass, burst golden pollen sparkles
    if (this.currentRealm !== 'daffodil_bay' || origin.y <= 0.15) {
      this.spawnRipple(origin.x, origin.y, origin.z, tintHex, 0.45, 9.2, 0.86, 1.75);
      this.spawnRipple(origin.x, origin.y + 0.004, origin.z, 0xffc2ee, 0.28, 6.4, 0.62, 1.35);
      this.spawnRipple(origin.x, origin.y + 0.008, origin.z, 0xfff0c4, 0.16, 3.6, 0.56, 0.95);
    } else {
      this.spawnSparkleBurst(
        new THREE.Vector3(origin.x, origin.y + 0.35, origin.z),
        0xffe892,
        10
      );
    }

    // Spawn 8 translucent iridescent rainbow glass bubbles floating gracefully upward
    if (!this.scene || !this.rainbowBubbleGeo) return;
    const count = 8;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.45;
      const col = RAINBOW_BUBBLE_COLORS[i % RAINBOW_BUBBLE_COLORS.length];
      const mat = new THREE.MeshPhysicalMaterial({
        color: col,
        emissive: col,
        emissiveIntensity: 0.36,
        roughness: 0.05,
        metalness: 0.12,
        transparent: true,
        opacity: 0.54,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(this.rainbowBubbleGeo, mat);
      const rOff = 0.4 + Math.random() * 0.7;
      mesh.position.set(
        origin.x + Math.cos(ang) * rOff,
        origin.y + 0.35 + Math.random() * 0.6,
        origin.z + Math.sin(ang) * rOff
      );
      this.scene.add(mesh);

      const speedOut = 1.2 + Math.random() * 1.4;
      this.rainbowBubbles.push({
        mesh,
        mat,
        vel: new THREE.Vector3(
          Math.cos(ang) * speedOut,
          0.62 + Math.random() * 0.55,
          Math.sin(ang) * speedOut
        ),
        wobblePhase: Math.random() * Math.PI * 2,
        age: 0,
        maxAge: 3.6 + Math.random() * 1.8,
        baseScale: 0.55 + Math.random() * 0.72,
      });
    }
  }

  private applyRippleWavePush(origin: THREE.Vector3, radius: number): void {
    if (this.currentRealm !== 'mirror_lake') return;

    // Gently push nearby floating drift bottles outward
    for (const b of this.driftBottles) {
      if (b.collected) continue;
      const dx = b.posX - origin.x;
      const dz = b.posZ - origin.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.05 && dist < radius) {
        const strength = (1 - dist / radius) * 3.1;
        b.velX += (dx / dist) * strength;
        b.velZ += (dz / dist) * strength;
      }
    }

    // Gently nudge nearby glass jellyfish outward & give them a soft sparkle
    for (const jf of this.jellyfish) {
      const dx = jf.group.position.x - origin.x;
      const dz = jf.group.position.z - origin.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.05 && dist < radius + 1.5) {
        const strength = (1 - dist / (radius + 1.5)) * 2.4;
        jf.pushVel.x += (dx / dist) * strength;
        jf.pushVel.z += (dz / dist) * strength;
        jf.pushVel.y += 0.55 * (1 - dist / (radius + 1.5));
      }
    }
  }

  private spawnSparkleBurst(origin: THREE.Vector3, colorHex: number, count: number): void {
    if (!this.scene || !this.texBank) return;
    for (let i = 0; i < count; i++) {
      const mat = new THREE.SpriteMaterial({
        map: this.texBank.radialGlowTex,
        color: i % 3 === 0 ? 0xffffff : colorHex,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sprite = new THREE.Sprite(mat);
      const ang = Math.random() * Math.PI * 2;
      const r = Math.random() * 0.45;
      sprite.position.set(
        origin.x + Math.cos(ang) * r,
        origin.y + (Math.random() - 0.2) * 0.4,
        origin.z + Math.sin(ang) * r
      );
      const baseScale = 0.18 + Math.random() * 0.22;
      sprite.scale.set(baseScale, baseScale, 1);
      this.scene.add(sprite);

      this.sparkleParticles.push({
        sprite,
        vel: new THREE.Vector3(
          Math.cos(ang) * (0.4 + Math.random() * 0.8),
          0.95 + Math.random() * 1.15,
          Math.sin(ang) * (0.4 + Math.random() * 0.8)
        ),
        age: 0,
        maxAge: 0.95 + Math.random() * 0.55,
        baseScale,
      });
    }
  }

  private showPartnerShimmerWhisper(message: string): void {
    if (this.partnerWhisperTimer !== null) {
      window.clearTimeout(this.partnerWhisperTimer);
      this.partnerWhisperTimer = null;
    }
    this.partnerWhisperEl.textContent = message;
    this.partnerWhisperEl.classList.remove('hidden');
    this.partnerWhisperTimer = window.setTimeout(() => {
      this.partnerWhisperEl.classList.add('hidden');
      this.partnerWhisperTimer = null;
    }, 5200);
  }

  private refreshPartnerBadge(): void {
    const partner = this.cb.getRemoteProfile();
    const onlineWithPartner = this.cb.isOnlineConnected() && Boolean(partner);
    if (!onlineWithPartner || !partner) {
      if (this.currentRealm === 'daffodil_bay') {
        this.partnerBadgeEl.textContent = `🌼 ${tx('湖湾花海漫步中', 'Menjelajah Teluk Bakung')}`;
      } else if (this.currentRealm === 'starry_library') {
        this.partnerBadgeEl.textContent = `🌌 ${tx('萤火虫站台漫步中', 'Menjelajah Stasiun Kunang-kunang')}`;
      } else {
        this.partnerBadgeEl.textContent = `🌙 ${tx('独梦漫游中', 'Menjelajah Mimpi')}`;
      }
      return;
    }
    if (this.remoteRealm === this.currentRealm) {
      this.partnerBadgeEl.textContent = `✨ ${tx(`与 ${partner.name} 共梦中`, `Bermimpi bersama ${partner.name}`)}`;
    } else if (this.remoteRealm === 'daffodil_bay') {
      this.partnerBadgeEl.textContent = `🌼 ${tx(`${partner.name} 在湖湾花海`, `${partner.name} di Teluk Bakung`)}`;
    } else if (this.remoteRealm === 'starry_library') {
      this.partnerBadgeEl.textContent = `🌌 ${tx(`${partner.name} 在萤火虫站台`, `${partner.name} di Stasiun Kunang-kunang`)}`;
    } else {
      this.partnerBadgeEl.textContent = `🌙 ${tx(`${partner.name} 在云端镜湖`, `${partner.name} di Danau Cermin`)}`;
    }
  }

  private applyRealmSceneState(realm: DreamRealmId): void {
    this.currentRealm = realm;
    this.localSitting = false;
    this.localBaySitting = false;
    this.localAdmireTimer = 0;
    this.localWandererAction = 'idle';
    this.stationContextAction = null;
    this.bayContextAction = null;
    this.activeWhisperTarget = null;
    this.stationActionBtnEl.classList.add('hidden');

    if (realm === 'daffodil_bay') {
      this.ensureDaffodilBayInitialized();
      this.bayViewMode = 'roam';
      this.syncBayControlsUi();
    }

    const useTraveler = realm === 'starry_library';
    const useWanderer = realm === 'daffodil_bay';
    const useSpirit = !useTraveler && !useWanderer;

    if (this.mirrorLakeGroup) {
      this.mirrorLakeGroup.visible = realm === 'mirror_lake';
    }
    if (this.fireflyStationRealm) {
      this.fireflyStationRealm.group.visible = realm === 'starry_library';
    }
    if (this.daffodilBayRealm) {
      this.daffodilBayRealm.group.visible = realm === 'daffodil_bay';
    }
    for (const light of this.baseDreamLights) {
      light.visible = realm !== 'daffodil_bay';
    }

    if (this.localSpirit) {
      this.localSpirit.group.visible = useSpirit;
      this.localSpirit.trailMesh.visible = useSpirit;
    }
    if (this.localTraveler) {
      this.localTraveler.group.visible = useTraveler;
    }
    if (this.localWanderer) {
      this.localWanderer.group.visible = useWanderer;
    }
    if (this.remoteWanderer && !useWanderer) {
      this.remoteWanderer.group.visible = false;
    }

    if (this.camera) {
      this.camera.far = realm === 'daffodil_bay' ? 900 : 240;
      this.camera.updateProjectionMatrix();
    }

    if (this.scene && this.renderer) {
      if (realm === 'daffodil_bay' && this.daffodilBayRealm) {
        this.daffodilBayRealm.setMood(this.bayMoodTarget, true);
        this.daffodilBayRealm.syncSceneAtmosphere(this.scene, this.renderer, this.bloomPass);
      } else {
        this.scene.environment = null;
        this.renderer.toneMappingExposure = 0.94;
        if (this.bloomPass) {
          this.bloomPass.strength = 0.2;
          this.bloomPass.radius = 0.48;
          this.bloomPass.threshold = 0.86;
        }
        if (realm === 'starry_library' && this.fireflyStationRealm) {
          this.scene.background = new THREE.Color(this.fireflyStationRealm.backgroundHex);
          this.scene.fog = new THREE.FogExp2(
            this.fireflyStationRealm.fogHex,
            this.fireflyStationRealm.fogDensity
          );
        } else {
          this.scene.background = new THREE.Color(0x221a3e);
          this.scene.fog = new THREE.FogExp2(0x281e46, 0.0082);
        }
      }
    }

    if (realm === 'daffodil_bay') {
      this.realmMoonEl.textContent = '🌼';
      this.realmTitleEl.textContent = tx('湖湾水仙花海', 'Teluk Bakung & Danau');
      this.fragmentPillEl.classList.add('hidden');
      this.bayControlsBarEl.classList.remove('hidden');
      this.pcHintEl.textContent = tx(
        'WASD 漫步湖湾草坡 · 空格轻跃 · E 赏花/湖边静坐 · 拖拽旋转视角',
        'WASD Jalan · Spasi Lompat · E Nikmati Bunga/Duduk · Geser Kamera'
      );
    } else if (realm === 'starry_library') {
      this.realmMoonEl.textContent = '🌌';
      this.realmTitleEl.textContent = tx('萤火虫星空站台', 'Stasiun Bintang Kunang-kunang');
      this.fragmentPillEl.classList.add('hidden');
      this.bayControlsBarEl.classList.add('hidden');
      this.pcHintEl.textContent = tx(
        'WASD 漫步 · 空格轻跃 · E 气泡/互动 · 点击长椅/风铃/街灯',
        'WASD Jalan · Spasi Lompat · E Interaksi · Ketuk Bangku/Lonceng'
      );
    } else {
      this.realmMoonEl.textContent = '🌙';
      this.realmTitleEl.textContent = tx('云端镜湖 & 玻璃水母海', 'Danau Cermin Awan & Laut Ubur-ubur Kaca');
      this.fragmentPillEl.classList.remove('hidden');
      this.bayControlsBarEl.classList.add('hidden');
      this.pcHintEl.textContent = tx(
        'WASD 漫步 · 空格轻跃 · E 气泡/互动 · 点击水母/漂流瓶/长椅/风铃',
        'WASD Jalan · Spasi Lompat · E Riak/Interaksi · Ketuk Objek'
      );
    }

    this.audio.setRealmMood(realm);
    this.refreshPartnerBadge();
  }

  private transitionToRealm(targetRealm: DreamRealmId, broadcast: boolean): void {
    if (!this.active || this.realmTransitioning || this.currentRealm === targetRealm) return;
    const prevRealm = this.currentRealm;
    this.realmTransitioning = true;
    this.localSitting = false;
    this.keys.clear();
    this.joyVec.x = 0;
    this.joyVec.y = 0;
    this.activeWhisperTarget = null;
    this.riftWhisperBtnEl.classList.add('hidden');
    this.stationActionBtnEl.classList.add('hidden');
    this.hideFragmentCard();

    let firstDiscovery = false;
    if (targetRealm === 'starry_library' && !this.hasDiscoveredSecondRealm) {
      firstDiscovery = true;
      this.hasDiscoveredSecondRealm = true;
    } else if (targetRealm === 'daffodil_bay' && !this.hasDiscoveredThirdRealm) {
      firstDiscovery = true;
      this.hasDiscoveredThirdRealm = true;
    }

    // Begin smooth Web Audio crossfade immediately (e.g. fading out train cadence & fading in lake breeze/birdsong)
    this.audio.setRealmMood(targetRealm);
    this.audio.playRealmTransition();
    this.realmFadeEl.classList.toggle('spring-mist', targetRealm === 'daffodil_bay');
    this.realmFadeEl.classList.add('visible');

    window.setTimeout(() => {
      if (!this.active) return;
      this.clearTransientDreamEntities();
      this.applyRealmSceneState(targetRealm);

      if (targetRealm === 'daffodil_bay' && this.daffodilBayRealm) {
        const onlineWithPartner =
          this.cb.isOnlineConnected() && Boolean(this.cb.getRemoteProfile());
        const sideOffset = onlineWithPartner ? (this.cb.isHostRole() ? -0.65 : 0.65) : 0;
        const clamped = this.daffodilBayRealm.clampLandPosition(
          this.daffodilBayRealm.spawnPos.x + sideOffset,
          this.daffodilBayRealm.spawnPos.z,
          0.36
        );
        this.localPos.set(clamped.x, clamped.y, clamped.z);
        this.localSurfaceY = clamped.y;
        this.localYaw = Math.PI - 0.38;
        this.camYaw = -0.38;
        this.camPitch = 0.26;
        this.camDist = 7.6;
      } else if (targetRealm === 'starry_library' && this.fireflyStationRealm) {
        if (prevRealm === 'daffodil_bay') {
          this.localPos.copy(this.fireflyStationRealm.returnFromMeadowPos);
          this.localSurfaceY = this.fireflyStationRealm.returnFromMeadowPos.y;
          this.localYaw = -Math.PI * 0.5;
          this.camYaw = Math.PI * 0.5;
        } else {
          this.localPos.copy(this.fireflyStationRealm.spawnPos);
          this.localSurfaceY = this.fireflyStationRealm.spawnPos.y;
          this.localYaw = Math.PI;
          this.camYaw = 0;
        }
        this.camPitch = 0.32;
        this.camDist = 7.2;
      } else {
        // Return calmly a few steps away from the Mirror Lake hidden rift so player doesn't re-trigger immediately
        this.localPos.set(-18.5, 0, -16.2);
        this.localSurfaceY = 0;
        this.localYaw = Math.PI * 0.25;
        this.camYaw = Math.PI * 0.25;
        this.camPitch = 0.32;
        this.camDist = 7.2;
      }
      this.localVel.set(0, 0, 0);
      this.localOnGround = true;
      this.realmEntryCooldown = 2.6;

      if (this.localSpirit) {
        resetSpiritTrail(this.localSpirit, this.localPos);
      }
      this.camLookTarget.set(this.localPos.x, this.localPos.y + 1.05, this.localPos.z);

      if (broadcast && this.cb.isOnlineConnected()) {
        const me = this.cb.getLocalProfile();
        this.cb.sendDreamEvent({
          kind: 'realm_shift',
          fromId: me.id,
          fromName: me.name,
          toRealm: targetRealm,
          discovered: firstDiscovery,
        });
      }

      window.setTimeout(() => {
        this.realmFadeEl.classList.remove('visible');
        this.realmTransitioning = false;
      }, 60);
    }, 390);
  }

  private spawnWishBubbleMesh(
    id: string,
    authorName: string,
    text: string,
    origin: THREE.Vector3,
    tintHex: number
  ): void {
    if (!this.scene) return;
    const group = new THREE.Group();
    group.position.copy(origin);

    // Iridescent glowing 3D bubble sphere
    const sphereGeo = new THREE.SphereGeometry(0.42, 24, 20);
    const sphereMat = new THREE.MeshPhysicalMaterial({
      color: tintHex,
      emissive: tintHex,
      emissiveIntensity: 0.48,
      roughness: 0.06,
      metalness: 0.1,
      transparent: true,
      opacity: 0.56,
      depthWrite: false,
    });
    const sphere = new THREE.Mesh(sphereGeo, sphereMat);
    group.add(sphere);

    // Inner bright starlight pearl
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    group.add(core);

    // Floating soft-glow wish text billboard above the bubble
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 96;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, 512, 96);

    const displayLine = `✨ ${authorName.slice(0, 10)}：${text.slice(0, 28)}`;
    ctx.font = '600 22px "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
    const tw = Math.min(456, ctx.measureText(displayLine).width);
    const pw = tw + 40;
    const ph = 52;
    const px = (512 - pw) * 0.5;
    const py = 22;

    ctx.fillStyle = 'rgba(28, 18, 52, 0.56)';
    ctx.strokeStyle = tintHex === 0xffa8e2 ? 'rgba(255, 182, 232, 0.92)' : 'rgba(154, 240, 255, 0.92)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(px, py, pw, ph, 26);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(displayLine, 256, py + ph * 0.52);

    const labelTex = new THREE.CanvasTexture(canvas);
    labelTex.minFilter = THREE.LinearFilter;
    labelTex.magFilter = THREE.LinearFilter;
    labelTex.colorSpace = THREE.SRGBColorSpace;

    const labelMat = new THREE.SpriteMaterial({
      map: labelTex,
      transparent: true,
      depthTest: false,
    });
    const labelSprite = new THREE.Sprite(labelMat);
    labelSprite.scale.set(3.4, 0.64, 1);
    labelSprite.position.y = 0.78;
    labelSprite.renderOrder = 18;
    group.add(labelSprite);

    this.scene.add(group);
    this.wishBubbles.push({
      id,
      group,
      sphereMat,
      labelMat,
      labelTex,
      baseX: origin.x,
      baseZ: origin.z,
      y: origin.y,
      age: 0,
      maxAge: 24,
      phase: Math.random() * Math.PI * 2,
    });
  }
}
