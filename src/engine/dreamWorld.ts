import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { tx } from '../i18n';
import type { CharacterId } from '../types';
import { DreamAudioSynth } from '../systems/dreamAudio';
import type { DreamEventPacket, DreamStatePacket } from '../systems/dreamTypes';
import {
  applySpiritPalette,
  buildCloudIslandsAndHorizon,
  buildGlassJellyfishPod,
  createDreamSkyDome,
  createDreamTextureBank,
  createLightSpiritEntity,
  createMirrorLakeFloor,
  pickDistinctSpiritPalettes,
  resetSpiritTrail,
  SPIRIT_PALETTES,
  updateGlassJellyfishPod,
  updateSpiritVisuals,
  type DreamPlatform,
  type DreamTextureBank,
  type JellyfishEntity,
  type LightSpiritEntity,
} from './dreamSceneBuilder';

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

const DREAM_WORLD_MAX_RADIUS = 44;
const MOVE_MAX_SPEED = 5.4;
const LOW_GRAV_UP = -5.6;
const LOW_GRAV_DOWN = -3.9; // extra feather-soft Dreamcore descent!
const JUMP_VELOCITY = 5.35;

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

  // Transition overlay (1.5s enter mist & morning white wake light)
  private portalOverlayEl!: HTMLDivElement;
  private transitioning = false;

  // Dream DOM & HUD
  private rootEl!: HTMLDivElement;
  private canvasContainerEl!: HTMLDivElement;
  private hudEl!: HTMLDivElement;
  private partnerBadgeEl!: HTMLSpanElement;
  private muteBtnEl!: HTMLButtonElement;
  private hideHudBtnEl!: HTMLButtonElement;
  private restoreHudBtnEl!: HTMLButtonElement;
  private wakeBtnEl!: HTMLButtonElement;
  private wishBtnEl!: HTMLButtonElement;
  private jumpBtnEl!: HTMLButtonElement;
  private wishPopoverEl!: HTMLDivElement;
  private wishInputEl!: HTMLInputElement;
  private wishQuickRowEl!: HTMLDivElement;
  private joyZoneEl!: HTMLDivElement;
  private joyKnobEl!: HTMLDivElement;
  private dreamHudHidden = false;
  private wishModalOpen = false;

  // Three.js Independent Engine
  private initialized3D = false;
  private active = false;
  private currentSessionId = '';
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

  // Rising micro-bubbles & shooting stars
  private microBubblesPoints: THREE.Points | null = null;
  private microBubbleBaseXZ: Float32Array | null = null;
  private microBubbleSpeeds: Float32Array | null = null;
  private shootingStars: ActiveShootingStar[] = [];
  private nextShootingStarIn = 2.4;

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
      <div class="dream-portal-wake"></div>
    `;
    document.body.appendChild(this.portalOverlayEl);

    // 4. Independent 3D Dreamcore Canvas + Glassmorphism HUD Root
    this.rootEl = document.createElement('div');
    this.rootEl.id = 'dream-world-root';
    this.rootEl.className = 'dream-world-root hidden';
    this.rootEl.innerHTML = `
      <div class="dream-canvas-wrap" id="dream-canvas-wrap"></div>

      <div class="dream-hud" id="dream-hud">
        <div class="dream-hud-top">
          <div class="dream-title-pill">
            <span class="dream-title-moon">🌙</span>
            <div class="dream-title-texts">
              <strong>${tx('云端镜湖 & 玻璃水母海', 'Danau Cermin Awan & Laut Ubur-ubur Kaca')}</strong>
              <span id="dream-partner-badge">✨ 梦境漫游中</span>
            </div>
          </div>

          <div class="dream-top-actions">
            <button type="button" class="dream-pill-btn" id="dream-mute-btn" title="切换空灵风铃与梦境白噪音">🔔 梦音</button>
            <button type="button" class="dream-pill-btn" id="dream-hide-hud-btn" title="一键隐藏所有 HUD 纯享观景">👁️ 隐藏 HUD</button>
            <button type="button" class="dream-pill-btn wake" id="dream-wake-btn" title="醒来返回现实别墅卧室">☀️ 醒来</button>
          </div>
        </div>

        <div class="dream-joy-zone" id="dream-joy-zone">
          <div class="dream-joy-knob" id="dream-joy-knob"></div>
        </div>

        <div class="dream-bottom-right">
          <button type="button" class="dream-wish-trigger-btn" id="dream-wish-btn">✨ 放飞气泡</button>
          <button type="button" class="dream-jump-btn" id="dream-jump-btn" title="低重力跳跃 (Space)">
            <span class="dream-jump-icon">🫧</span>
            <span class="dream-jump-text">轻跃</span>
          </button>
        </div>

        <div class="dream-pc-hint">${tx('WASD 漫步镜湖 · 空格低重力轻跃 · 拖拽环视星空', 'WASD Jalan · Spasi Lompat Ringan · Geser Kamera')}</div>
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
    this.partnerBadgeEl = this.rootEl.querySelector('#dream-partner-badge')!;
    this.muteBtnEl = this.rootEl.querySelector('#dream-mute-btn')!;
    this.hideHudBtnEl = this.rootEl.querySelector('#dream-hide-hud-btn')!;
    this.restoreHudBtnEl = this.rootEl.querySelector('#dream-restore-hud-btn')!;
    this.wakeBtnEl = this.rootEl.querySelector('#dream-wake-btn')!;
    this.wishBtnEl = this.rootEl.querySelector('#dream-wish-btn')!;
    this.jumpBtnEl = this.rootEl.querySelector('#dream-jump-btn')!;
    this.wishPopoverEl = this.rootEl.querySelector('#dream-wish-popover')!;
    this.wishInputEl = this.rootEl.querySelector('#dream-wish-input')!;
    this.wishQuickRowEl = this.rootEl.querySelector('#dream-wish-quick')!;
    this.joyZoneEl = this.rootEl.querySelector('#dream-joy-zone')!;
    this.joyKnobEl = this.rootEl.querySelector('#dream-joy-knob')!;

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

    this.jumpBtnEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.triggerJump();
    });

    this.wishBtnEl.addEventListener('click', () => {
      this.openWishPopover();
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
      e.stopPropagation();
      this.joyPointerId = e.pointerId;
      this.joyZoneEl.setPointerCapture(e.pointerId);
      updateDreamJoy(e.clientX, e.clientY);
    });
    this.joyZoneEl.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.joyPointerId) return;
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

    // Camera orbit & pinch-zoom on canvas wrap
    this.canvasContainerEl.addEventListener('pointerdown', (e) => {
      if (!this.active || this.wishModalOpen) return;
      this.activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.activePointers.size === 1) {
        this.dragPointerId = e.pointerId;
      } else if (this.activePointers.size === 2) {
        this.dragPointerId = null;
        const pts = Array.from(this.activePointers.values());
        this.pinchStartDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        this.pinchStartCamDist = this.camDist;
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (!this.active || !this.activePointers.has(e.pointerId)) return;
      const prev = this.activePointers.get(e.pointerId)!;
      const curr = { x: e.clientX, y: e.clientY };
      this.activePointers.set(e.pointerId, curr);

      if (this.activePointers.size === 1 && this.dragPointerId === e.pointerId) {
        const dx = curr.x - prev.x;
        const dy = curr.y - prev.y;
        this.camYaw -= dx * 0.0065;
        this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * 0.0052, 0.09, 1.12);
      } else if (this.activePointers.size === 2 && this.pinchStartDist > 12) {
        const pts = Array.from(this.activePointers.values());
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        const ratio = this.pinchStartDist / Math.max(12, dist);
        this.camDist = THREE.MathUtils.clamp(this.pinchStartCamDist * ratio, 4.2, 18.5);
      }
    });

    const clearCanvasPointer = (e: PointerEvent) => {
      this.activePointers.delete(e.pointerId);
      if (this.dragPointerId === e.pointerId) {
        this.dragPointerId = null;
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
        this.camDist = THREE.MathUtils.clamp(this.camDist * factor, 4.2, 18.5);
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
    if (this.remoteSpirit) {
      this.remoteSpirit.group.visible = false;
      this.remoteSpirit.trailMesh.visible = false;
    }
    if (this.active) {
      this.partnerBadgeEl.textContent = `🌙 ${tx('独梦漫游中', 'Menjelajah Mimpi')}`;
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
    }
  }

  public handleNetworkState(st: DreamStatePacket): void {
    if (!this.active && !this.transitioning) return;
    const wasEmpty = this.remoteLastSeenAt === 0;
    const wasJumping = this.remoteJumping;

    this.remoteTargetPos.set(st.x, st.y, st.z);
    this.remoteYaw = st.yaw;
    this.remoteJumping = st.jumping;
    this.remoteName = st.name;
    this.remoteOutfit = st.outfit;
    this.remoteLastSeenAt = performance.now();

    if (wasEmpty) {
      this.remoteRenderPos.set(st.x, st.y, st.z);
      if (this.remoteSpirit) {
        resetSpiritTrail(this.remoteSpirit, this.remoteRenderPos);
      }
    } else if (wasJumping && !st.jumping && this.active) {
      // Partner landed from low-gravity jump -> spawn glowing landing ripples!
      const col = this.remoteSpirit?.palette.rippleHex ?? 0xffb8ea;
      this.spawnConcentricLandingRipples(st.x, st.y + 0.03, st.z, col);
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
    this.closeWishPopover();

    if (broadcastToPeer && this.cb.isOnlineConnected()) {
      const me = this.cb.getLocalProfile();
      this.cb.sendDreamEvent({
        kind: 'wake',
        sessionId: this.currentSessionId,
        byId: me.id,
        byName: me.name,
      });
    }

    this.audio.playWakeTransitionOut();
    this.portalOverlayEl.className = 'dream-portal-overlay wake-fade-in';

    // At peak morning white light (~660ms): completely pause & tear down Dream 3D RAF loop & return to villa bed
    window.setTimeout(() => {
      this.deactivateDreamWorld3D();
      this.cb.onWakeBackToVilla(wokenByName);
      this.portalOverlayEl.classList.add('wake-fade-out');
    }, 660);

    window.setTimeout(() => {
      this.portalOverlayEl.className = 'dream-portal-overlay hidden';
      this.transitioning = false;
    }, 1340);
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
    renderer.toneMappingExposure = 1.06;
    renderer.domElement.id = 'dream-3d-canvas';
    this.canvasContainerEl.appendChild(renderer.domElement);
    this.renderer = renderer;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0xdcc9f2);
    // Gentle exponential Dreamcore fog melting mirror water into twilight sky
    scene.fog = new THREE.FogExp2(0xdcc9f2, 0.0105);
    this.scene = scene;

    const camera = new THREE.PerspectiveCamera(
      48,
      Math.max(1, window.innerWidth) / Math.max(1, window.innerHeight),
      0.2,
      240
    );
    this.camera = camera;

    // Gentle low-intensity UnrealBloomPass (never harsh or blinding)
    try {
      const composer = new EffectComposer(renderer);
      const renderPass = new RenderPass(scene, camera);
      composer.addPass(renderPass);

      const bloomPass = new UnrealBloomPass(
        new THREE.Vector2(window.innerWidth, window.innerHeight),
        0.34, // gentle ethereal bloom strength
        0.62, // soft radius
        0.78  // high threshold so only luminous cores/ripples/stars bloom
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

    // Soft pastel Dreamcore lighting rig
    const ambient = new THREE.AmbientLight(0xf6e6ff, 0.95);
    scene.add(ambient);

    const hemi = new THREE.HemisphereLight(0xd8f2ff, 0xd9b8f4, 0.78);
    hemi.position.set(0, 28, 0);
    scene.add(hemi);

    const duskDir = new THREE.DirectionalLight(0xffe6d4, 1.05);
    duskDir.position.set(18, 16, -34);
    scene.add(duskDir);

    // Texture bank (smooth procedural fallback + Nano Banana async upgrade)
    this.texBank = createDreamTextureBank((kind, tex) => {
      if (kind === 'water' && this.waterUniforms) {
        this.waterUniforms.uWaterTex.value = tex;
      } else if (kind === 'cloud' && this.skyUniforms) {
        this.skyUniforms.uCloudTex.value = tex;
      }
    });

    // 1. Twilight Gradient Sky Dome
    const sky = createDreamSkyDome(this.texBank.cloudVeilTex);
    this.skyUniforms = sky.uniforms;
    scene.add(sky.mesh);

    // 2. Mirror Shallow Lake Floor
    const lake = createMirrorLakeFloor(this.texBank.waterRippleTex);
    this.waterUniforms = lake.uniforms;
    scene.add(lake.group);

    // 3. Smooth Floating Cloud Islands & Giant Horizon Cumulonimbus Clouds
    const clouds = buildCloudIslandsAndHorizon();
    this.platforms = clouds.platforms;
    this.horizonCloudsGroup = clouds.horizonCloudsGroup;
    scene.add(clouds.islandsGroup);
    scene.add(clouds.horizonCloudsGroup);

    // 4. Translucent 3D Glass Jellyfish Pod
    const pod = buildGlassJellyfishPod();
    this.jellyfish = pod.jellyfish;
    scene.add(pod.group);

    // 5. Rising Stardust & Micro-Light Bubbles (260 soft particles)
    this.buildRisingMicroBubbles(scene, this.texBank.radialGlowTex);

    // 6. Water Ripple Ring Pool (32 reusable glowing meshes)
    const ripGeo = new THREE.PlaneGeometry(1, 1);
    ripGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 32; i++) {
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

    // 7. Local & Remote Minimalist 3D Light-Spirit Avatars + Trails
    this.localSpirit = createLightSpiritEntity(SPIRIT_PALETTES.cyan, this.texBank.radialGlowTex);
    scene.add(this.localSpirit.group);
    scene.add(this.localSpirit.trailMesh);

    this.remoteSpirit = createLightSpiritEntity(SPIRIT_PALETTES.rose, this.texBank.radialGlowTex);
    this.remoteSpirit.group.visible = false;
    this.remoteSpirit.trailMesh.visible = false;
    scene.add(this.remoteSpirit.group);
    scene.add(this.remoteSpirit.trailMesh);
  }

  private buildRisingMicroBubbles(scene: THREE.Scene, glowTex: THREE.Texture): void {
    const count = 260;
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
      speeds[i] = 0.25 + Math.random() * 0.48;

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
      size: 0.34,
      map: glowTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.76,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    this.microBubblesPoints = new THREE.Points(geo, mat);
    this.microBubbleBaseXZ = baseXZ;
    this.microBubbleSpeeds = speeds;
    scene.add(this.microBubblesPoints);
  }

  private activateDreamWorld3D(): void {
    this.ensure3DInitialized();
    this.active = true;
    this.setDreamHudHidden(false);
    this.syncMuteButtonLabel();
    this.rootEl.classList.remove('hidden');

    const me = this.cb.getLocalProfile();
    const partner = this.cb.getRemoteProfile();
    const onlineWithPartner = this.cb.isOnlineConnected() && Boolean(partner);
    const palettes = pickDistinctSpiritPalettes(me.outfit, partner?.outfit ?? null);

    if (this.localSpirit) {
      applySpiritPalette(this.localSpirit, palettes.local);
    }
    if (this.remoteSpirit) {
      applySpiritPalette(this.remoteSpirit, palettes.remote);
      this.remoteSpirit.group.visible = false;
      this.remoteSpirit.trailMesh.visible = false;
    }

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

    this.partnerBadgeEl.textContent =
      onlineWithPartner && partner
        ? `✨ ${tx(`与 ${partner.name} 共梦中`, `Bermimpi bersama ${partner.name}`)}`
        : `🌙 ${tx('独梦漫游中', 'Menjelajah Mimpi')}`;

    this.spawnConcentricLandingRipples(
      this.localPos.x,
      0.03,
      this.localPos.z,
      palettes.local.rippleHex
    );

    this.resize(window.innerWidth, window.innerHeight);
    this.audio.start();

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
    this.clearTransientDreamEntities();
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
    }
    this.wishBubbles = [];
    this.shootingStars = [];
    this.seenWishIds.clear();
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
    if (!this.active || this.wishModalOpen) return;
    if (this.localOnGround || this.localPos.y <= this.localSurfaceY + 0.14) {
      this.localVel.y = JUMP_VELOCITY;
      this.localOnGround = false;
      this.audio.playLowGravJump();
      const col = this.localSpirit?.palette.rippleHex ?? 0x8ef0ff;
      this.spawnRipple(this.localPos.x, this.localSurfaceY + 0.03, this.localPos.z, col, 0.35, 2.4, 0.65, 1.1);
    }
  }

  private getSupportSurfaceY(x: number, z: number, prevY: number): number {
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
    this.updateEnvironmentAnimations(dt);
    this.updateCameraRig(dt);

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
    let ix = this.joyVec.x;
    let iy = this.joyVec.y;
    if (!this.wishModalOpen) {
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

    // Gentle radial boundary so players never wander lost beyond the jellyfish mirror sea
    const rDist = Math.hypot(this.localPos.x, this.localPos.z);
    if (rDist > DREAM_WORLD_MAX_RADIUS) {
      const scale = DREAM_WORLD_MAX_RADIUS / rDist;
      this.localPos.x *= scale;
      this.localPos.z *= scale;
    }

    // Low-gravity vertical arc (higher jump, feather-soft slow fall)
    const supportY = this.getSupportSurfaceY(this.localPos.x, this.localPos.z, prevY);
    this.localSurfaceY = supportY;

    if (!this.localOnGround || this.localPos.y > supportY + 0.005) {
      const g = this.localVel.y >= 0 ? LOW_GRAV_UP : LOW_GRAV_DOWN;
      this.localVel.y = Math.max(-5.2, this.localVel.y + g * dt);
      this.localPos.y += this.localVel.y * dt;

      if (this.localPos.y <= supportY) {
        const impactSpeed = Math.abs(this.localVel.y);
        this.localPos.y = supportY;
        this.localVel.y = 0;
        this.localOnGround = true;
        if (impactSpeed > 0.85) {
          this.audio.playWaterRipple(true);
          const col = this.localSpirit?.palette.rippleHex ?? 0x8ef0ff;
          this.spawnConcentricLandingRipples(this.localPos.x, supportY + 0.03, this.localPos.z, col);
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
    if (movedXZ > 0.003) {
      const desiredYaw = Math.atan2(this.localPos.x - prevX, this.localPos.z - prevZ);
      let diff = desiredYaw - this.localYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.localYaw += diff * (1 - Math.exp(-14 * dt));

      // Spawn gentle glowing water ripples while gliding on the mirror shallow water
      if (this.localOnGround && supportY <= 0.05) {
        this.localRippleAccum += movedXZ;
        if (this.localRippleAccum >= 0.44) {
          this.localRippleAccum = 0;
          const col = this.localSpirit?.palette.rippleHex ?? 0x8ef0ff;
          this.spawnRipple(this.localPos.x, 0.025, this.localPos.z, col, 0.25, 2.1, 0.52, 1.35);
          if (Math.random() < 0.35) {
            this.audio.playWaterRipple(false);
          }
        }
      }
    }

    const me = this.cb.getLocalProfile();
    if (this.localSpirit) {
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

    // 2. Remote Light-Spirit smooth interpolation + water ripples
    if (this.remoteSpirit) {
      const partner = this.cb.getRemoteProfile();
      const online = this.cb.isOnlineConnected() && this.remoteLastSeenAt > 0 && nowMs - this.remoteLastSeenAt < 12000;
      this.remoteSpirit.group.visible = online;
      this.remoteSpirit.trailMesh.visible = online;

      if (online) {
        const palettes = pickDistinctSpiritPalettes(me.outfit, this.remoteOutfit || partner?.outfit);
        applySpiritPalette(this.remoteSpirit, palettes.remote);

        const prevRx = this.remoteRenderPos.x;
        const prevRz = this.remoteRenderPos.z;
        const k = 1 - Math.exp(-13 * dt);
        this.remoteRenderPos.lerp(this.remoteTargetPos, k);

        const rMoved = Math.hypot(this.remoteRenderPos.x - prevRx, this.remoteRenderPos.z - prevRz);
        if (rMoved > 0.002 && this.remoteRenderPos.y <= 0.08) {
          this.remoteRippleAccum += rMoved;
          if (this.remoteRippleAccum >= 0.48) {
            this.remoteRippleAccum = 0;
            this.spawnRipple(
              this.remoteRenderPos.x,
              0.025,
              this.remoteRenderPos.z,
              this.remoteSpirit.palette.rippleHex,
              0.25,
              2.0,
              0.48,
              1.3
            );
          }
        }

        const rSurface = this.getSupportSurfaceY(
          this.remoteRenderPos.x,
          this.remoteRenderPos.z,
          this.remoteRenderPos.y + 0.1
        );
        updateSpiritVisuals(
          this.remoteSpirit,
          this.remoteRenderPos,
          this.remoteYaw,
          this.remoteName || partner?.name || '伙伴',
          this.elapsedSec,
          dt,
          rSurface
        );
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
        t: Date.now(),
      });
    }
  }

  private updateEnvironmentAnimations(dt: number): void {
    const t = this.elapsedSec;

    if (this.skyUniforms) this.skyUniforms.uTime.value = t;
    if (this.waterUniforms) this.waterUniforms.uTime.value = t;

    if (this.horizonCloudsGroup) {
      this.horizonCloudsGroup.rotation.y = t * 0.0045;
    }

    // 1. Update 3D Glass Jellyfish pod pulsing & tentacle waves
    updateGlassJellyfishPod(this.jellyfish, t);

    // 2. Update rising micro-light bubbles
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

    // 3. Update expanding glowing water ripples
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

    // 4. Random glowing shooting stars across the upper twilight dome
    this.nextShootingStarIn -= dt;
    if (this.nextShootingStarIn <= 0 && this.scene) {
      this.nextShootingStarIn = 3.6 + Math.random() * 4.6;
      this.spawnShootingStar(this.scene);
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
      ss.mat.opacity = Math.sin(p * Math.PI) * 0.95;
    }

    // 5. Update ascending 3D Glowing Wish Bubbles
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
      });
    }
    this.cb.onToast(tx('🫧 心愿已化作发光泡泡升向水母星空～', '🫧 Harapan berubah menjadi gelembung bercahaya~'));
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
