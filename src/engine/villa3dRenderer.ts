import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GAME_HALL_BY_ID, GAME_HALL_CATALOG, type GameHallLaunchId } from '../data/gameHallCatalog';
import { getFloorMap, isPointInPool } from '../data/villaMaps';
import { isChristmasActive } from '../systems/calendar';
import type { ActiveFestival } from '../systems/newYear';
import { tx } from '../i18n';
import type { LoadedAssets } from './assetLoader';
import { CostumeSpriteBaker, drawPixelHat, resolveOutfitParts } from './costumeBaker';
import { drawPixelFood } from './foodRenderer';
import { drawNpcHeldProp } from './gameRoomRenderer';
import { drawMiniPiglet, drawPigSniffMound } from './pigletRenderer';
import {
  buildRoom3D,
  createVilla3DTextureBank,
  getWindowGlassColor,
  type BuiltRoom3D,
  type Villa3DTextureBank,
} from './villa3dBuilder';
import type {
  Dir8,
  EmoteId,
  FloorId,
  FurnitureInstance,
  PlayerState,
  TimeOfDay,
  Vec2,
  WorldSyncState,
} from '../types';

export type Camera3DMode = 'sandbox' | 'follow';

export interface Villa3DFrameState {
  timeSec: number;
  viewFloor: FloorId;
  localPlayer: PlayerState;
  remotePlayer: PlayerState | null;
  world: WorldSyncState;
  nearestFurniture: FurnitureInstance | null;
  hoveredFurnitureId: string | null;
  clickTarget: { x: number; y: number } | null;
  isMobileUi: boolean;
  localPropType: string | null;
  localPropFlip: boolean;
  localHideLabel: boolean;
  remotePropType: string | null;
  remotePropFlip: boolean;
  remoteHideLabel: boolean;
  newYearActive?: boolean;
  activeFestival?: ActiveFestival;
}

export interface Villa3DCallbacks {
  onClickGameNpc: (gameId: GameHallLaunchId) => void;
  onHoverGameNpc: (furnitureId: string | null) => void;
  onClickFurniture: (furnitureId: string) => void;
  onClickPartner: () => void;
  onClickPiglet: () => void;
  onClickSniffSpot: () => void;
  onClickFloor: (tx: number, ty: number) => void;
  getPropPreviewDataUrl?: (propType: string) => string;
}

const EMOTE_EMOJI: Record<EmoteId, string> = {
  heart: '❤️',
  happy: '😊',
  coffee: '☕',
  sleepy: '💤',
  music: '🎵',
};

/** World-space angle atan2(dx, dz) for each 2D isometric Dir8 */
const DIR8_WORLD_ANGLE: Record<Dir8, number> = {
  SW: 0,
  S: Math.PI * 0.25,
  SE: Math.PI * 0.5,
  E: Math.PI * 0.75,
  NE: Math.PI,
  N: -Math.PI * 0.75,
  NW: -Math.PI * 0.5,
  W: -Math.PI * 0.25,
};

interface PlayerEntity3D {
  group: THREE.Group;
  plane: THREE.Mesh;
  shadowDisc: THREE.Mesh;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  tex: THREE.CanvasTexture;
  lastSpriteSig: string;
  labelSprite: THREE.Sprite;
  labelCanvas: HTMLCanvasElement;
  labelCtx: CanvasRenderingContext2D;
  labelTex: THREE.CanvasTexture;
  lastLabelSig: string;
}

interface GameNpcEntity3D {
  gameId: GameHallLaunchId;
  furnitureId: string;
  group: THREE.Group;
  plane: THREE.Mesh;
  shadowDisc: THREE.Mesh;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  tex: THREE.CanvasTexture;
  lastBodyBucket: number;
  signSprite: THREE.Sprite;
  signCanvas: HTMLCanvasElement;
  signCtx: CanvasRenderingContext2D;
  signTex: THREE.CanvasTexture;
  lastSignSig: string;
}

function roundRect2D(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export class Villa3DRenderer {
  private container: HTMLDivElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private assets: LoadedAssets;
  private cb: Villa3DCallbacks;
  private costumeBaker = new CostumeSpriteBaker();
  private textures: Villa3DTextureBank;

  private ambientLight: THREE.AmbientLight;
  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private roomWarmFill: THREE.PointLight;
  private dustPoints: THREE.Points;

  private active = false;
  private rafId: number | null = null;
  private lastFrameMs = 0;
  private cameraMode: Camera3DMode = 'sandbox';
  private latestState: Villa3DFrameState | null = null;

  private builtRoom: BuiltRoom3D | null = null;
  private builtFloor: FloorId | null = null;
  private builtXmas = false;
  private builtFestival: ActiveFestival = 'normal';
  private builtTableSig = '';
  private builtPaintingSig = '';

  private localEntity: PlayerEntity3D;
  private remoteEntity: PlayerEntity3D;
  private npcEntities = new Map<GameHallLaunchId, GameNpcEntity3D>();

  private pigGroup: THREE.Group;
  private pigPlane: THREE.Mesh;
  private pigCanvas: HTMLCanvasElement;
  private pigCtx: CanvasRenderingContext2D;
  private pigTex: THREE.CanvasTexture;
  private sniffGroup: THREE.Group;
  private sniffPlane: THREE.Mesh;
  private sniffCanvas: HTMLCanvasElement;
  private sniffCtx: CanvasRenderingContext2D;
  private sniffTex: THREE.CanvasTexture;

  private promptSprite: THREE.Sprite;
  private promptCanvas: HTMLCanvasElement;
  private promptCtx: CanvasRenderingContext2D;
  private promptTex: THREE.CanvasTexture;
  private lastPromptSig = '';

  private clickRing: THREE.Mesh;
  private propImgCache = new Map<string, HTMLImageElement>();

  // Follow-camera spherical state
  private followYaw = Math.PI * 0.25;
  private followPitch = 0.42;
  private followDist = 5.6;
  private followTarget = new THREE.Vector3(12, 1.15, 12);
  private prevPlayerPos: Vec2 | null = null;

  // Pointer & Raycaster interaction state
  private raycaster = new THREE.Raycaster();
  private pointerDownMap = new Map<number, { x: number; y: number; t: number; moved: boolean }>();
  private followDragPointerId: number | null = null;
  private followDragLast = { x: 0, y: 0 };
  private pinchStartDist = 0;
  private pinchStartFollowDist = 5.6;

  constructor(hostParent: HTMLElement, assets: LoadedAssets, cb: Villa3DCallbacks) {
    this.assets = assets;
    this.cb = cb;

    this.container = document.createElement('div');
    this.container.id = 'villa-3d-container';
    this.container.className = 'villa-3d-container hidden';
    hostParent.insertBefore(this.container, hostParent.firstChild);

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.domElement.id = 'villa-3d-canvas';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x231914);
    this.scene.fog = new THREE.FogExp2(0x231914, 0.011);

    this.camera = new THREE.PerspectiveCamera(
      34,
      Math.max(1, window.innerWidth) / Math.max(1, window.innerHeight),
      0.25,
      140
    );
    this.camera.position.set(27.5, 16.5, 27.5);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.085;
    this.controls.minDistance = 8.0;
    this.controls.maxDistance = 38.0;
    this.controls.minPolarAngle = 0.26;
    this.controls.maxPolarAngle = Math.PI * 0.455;
    this.controls.screenSpacePanning = true;
    this.controls.target.set(12, 0.7, 12);
    this.controls.enabled = false;

    // === Warm HD-2D Indoor Lighting Rig + Soft Shadows ===
    this.ambientLight = new THREE.AmbientLight(0xffe9cc, 0.72);
    this.scene.add(this.ambientLight);

    this.hemiLight = new THREE.HemisphereLight(0xfff2dc, 0x6e482e, 0.58);
    this.hemiLight.position.set(12, 16, 12);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffdfb8, 1.35);
    this.sunLight.position.set(21, 22, 19);
    this.sunLight.target.position.set(11, 0, 11);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(1024, 1024);
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 56;
    this.sunLight.shadow.camera.left = -16.5;
    this.sunLight.shadow.camera.right = 16.5;
    this.sunLight.shadow.camera.top = 16.5;
    this.sunLight.shadow.camera.bottom = -16.5;
    this.sunLight.shadow.bias = -0.0007;
    this.sunLight.shadow.radius = 2.8;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Central warm yellow indoor ceiling point light
    this.roomWarmFill = new THREE.PointLight(0xffbd6a, 1.45, 28, 1.35);
    this.roomWarmFill.position.set(12, 4.6, 12);
    this.scene.add(this.roomWarmFill);

    // Cozy floating warm dust motes in the room air
    this.dustPoints = this.createWarmDustMotes();
    this.scene.add(this.dustPoints);

    this.textures = createVilla3DTextureBank(() => {
      // Force room rebuild when Nano Banana textures finish async loading
      this.builtFloor = null;
    });

    this.localEntity = this.createPlayerEntity(false);
    this.remoteEntity = this.createPlayerEntity(true);
    this.remoteEntity.group.visible = false;
    this.scene.add(this.localEntity.group);
    this.scene.add(this.remoteEntity.group);

    // Mini Piglet & Truffle Sniff Spot billboards
    const pigSetup = this.createDynamicCutoutEntity(96, 96, 1.35, 1.35, 'piglet');
    this.pigGroup = pigSetup.group;
    this.pigPlane = pigSetup.plane;
    this.pigCanvas = pigSetup.canvas;
    this.pigCtx = pigSetup.ctx;
    this.pigTex = pigSetup.tex;
    this.scene.add(this.pigGroup);

    const sniffSetup = this.createDynamicCutoutEntity(64, 64, 0.95, 0.95, 'sniff');
    this.sniffGroup = sniffSetup.group;
    this.sniffPlane = sniffSetup.plane;
    this.sniffCanvas = sniffSetup.canvas;
    this.sniffCtx = sniffSetup.ctx;
    this.sniffTex = sniffSetup.tex;
    this.sniffGroup.visible = false;
    this.scene.add(this.sniffGroup);

    // Nearest Interactive Furniture Floating Prompt Bubble
    this.promptCanvas = document.createElement('canvas');
    this.promptCanvas.width = 384;
    this.promptCanvas.height = 72;
    this.promptCtx = this.promptCanvas.getContext('2d')!;
    this.promptTex = new THREE.CanvasTexture(this.promptCanvas);
    this.promptTex.colorSpace = THREE.SRGBColorSpace;
    this.promptSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: this.promptTex, transparent: true, depthTest: false })
    );
    this.promptSprite.renderOrder = 20;
    this.promptSprite.visible = false;
    this.scene.add(this.promptSprite);

    // Floor tap-to-walk target indicator ring
    this.clickRing = new THREE.Mesh(
      new THREE.RingGeometry(0.26, 0.38, 24),
      new THREE.MeshBasicMaterial({
        color: 0xffe082,
        transparent: true,
        opacity: 0.85,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.clickRing.rotation.x = -Math.PI / 2;
    this.clickRing.position.y = 0.035;
    this.clickRing.visible = false;
    this.scene.add(this.clickRing);

    this.bindPointerAndOrientationEvents();
    this.resize(window.innerWidth, window.innerHeight);
  }

  public getCanvas(): HTMLCanvasElement {
    return this.renderer.domElement;
  }

  public isActive(): boolean {
    return this.active;
  }

  public getCameraMode(): Camera3DMode {
    return this.cameraMode;
  }

  public setCameraMode(mode: Camera3DMode): void {
    this.cameraMode = mode;
    const p = this.latestState?.localPlayer;
    if (mode === 'sandbox') {
      this.camera.fov = 34;
      this.camera.updateProjectionMatrix();
      this.controls.enabled = this.active;
      const tx = p ? THREE.MathUtils.clamp(p.x, 5.5, 18.5) : 12;
      const tz = p ? THREE.MathUtils.clamp(p.y, 5.5, 18.5) : 12;
      this.controls.target.set(tx, 0.7, tz);
      this.camera.position.set(tx + 15.8, 15.4, tz + 15.8);
      this.controls.update();
    } else {
      this.controls.enabled = false;
      this.camera.fov = 48;
      this.camera.updateProjectionMatrix();
      if (p) {
        // Position camera behind the character's current facing direction (or toward room center near front edge)
        const facingAngle = DIR8_WORLD_ANGLE[p.dir] ?? Math.PI * 0.5;
        this.followYaw =
          p.floor === 'gameroom' && p.x > 15 && p.y > 15
            ? Math.PI * 0.25 // look grandly down the central Hypixel arcade carpet!
            : facingAngle + Math.PI;
        this.followPitch = 0.4;
        this.followDist = 5.4;
        this.followTarget.set(p.x, 1.2, p.y);
        this.applyFollowCameraImmediate();
      }
    }
  }

  public resetCameraView(): void {
    this.setCameraMode(this.cameraMode);
  }

  /**
   * Projects screen-space input (sx right, sy down from WASD or mobile joystick)
   * onto the active 3D camera's horizontal ground vectors so movement always matches what the player sees!
   */
  public screenDirToTileDelta(screenDx: number, screenDy: number): Vec2 {
    const len = Math.hypot(screenDx, screenDy);
    if (len < 1e-4) return { x: 0, y: 0 };
    const nx = screenDx / len;
    const ny = screenDy / len;

    const fwd = new THREE.Vector3();
    this.camera.getWorldDirection(fwd);
    fwd.y = 0;
    if (fwd.lengthSq() < 1e-5) {
      fwd.set(-1, 0, -1);
    }
    fwd.normalize();

    // Right vector on ground: fwd × up(0,1,0) = (-fwd.z, 0, fwd.x)
    const rx = -fwd.z;
    const rz = fwd.x;

    // Screen +X moves right (+r), Screen -Y (W/Up) moves forward (+fwd)
    const tx = nx * rx - ny * fwd.x;
    const ty = nx * rz - ny * fwd.z;
    const tLen = Math.hypot(tx, ty);
    if (tLen < 1e-5) return { x: 0, y: 0 };
    return { x: tx / tLen, y: ty / tLen };
  }

  /**
   * Projects a 3D tile position `(tx, liftY, ty)` to 2D viewport pixel coordinates (used e.g. for partner edge indicator).
   */
  public worldToScreen(tx: number, ty: number, liftY = 1.2): { x: number; y: number; inFront: boolean } {
    const v = new THREE.Vector3(tx, liftY, ty).project(this.camera);
    return {
      x: (v.x * 0.5 + 0.5) * window.innerWidth,
      y: (-v.y * 0.5 + 0.5) * window.innerHeight,
      inFront: v.z <= 1,
    };
  }

  public activate(initialState?: Villa3DFrameState): void {
    if (initialState) {
      this.latestState = initialState;
    }
    this.container.style.opacity = '';
    this.container.classList.remove('hidden');
    requestAnimationFrame(() => this.container.classList.add('visible'));
    this.active = true;
    this.resize(window.innerWidth, window.innerHeight);

    if (this.latestState) {
      this.prevPlayerPos = { x: this.latestState.localPlayer.x, y: this.latestState.localPlayer.y };
      this.ensureRoomBuilt(this.latestState);
    }
    this.setCameraMode(this.cameraMode);

    if (this.rafId === null) {
      this.lastFrameMs = performance.now();
      this.rafId = requestAnimationFrame((t) => this.renderLoop(t));
    }
  }

  /**
   * Pauses the 3D `requestAnimationFrame` loop completely when switching back to 2D to save mobile battery & heat.
   */
  public deactivate(): void {
    this.active = false;
    this.controls.enabled = false;
    this.pointerDownMap.clear();
    this.followDragPointerId = null;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.container.style.opacity = '';
    this.container.classList.remove('visible');
    this.container.classList.add('hidden');
  }

  public syncState(state: Villa3DFrameState): void {
    this.latestState = state;
  }

  public resize(width: number, height: number): void {
    const w = Math.max(1, Math.round(width));
    const h = Math.max(1, Math.round(height));
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    this.renderer.domElement.style.width = `${w}px`;
    this.renderer.domElement.style.height = `${h}px`;
  }

  /**
   * Renders a fresh 3D frame and returns a snapshot canvas for `📷` Polaroid photo check-ins!
   */
  public captureSnapshotCanvas(): HTMLCanvasElement {
    if (this.latestState) {
      this.updateSceneForFrame(0.016, this.latestState);
      this.renderer.render(this.scene, this.camera);
    }
    const src = this.renderer.domElement;
    const out = document.createElement('canvas');
    out.width = src.width;
    out.height = src.height;
    const ctx = out.getContext('2d')!;
    ctx.drawImage(src, 0, 0);
    return out;
  }

  private renderLoop(nowMs: number): void {
    if (!this.active) {
      this.rafId = null;
      return;
    }
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
    this.lastFrameMs = nowMs;

    if (this.latestState) {
      this.updateSceneForFrame(dt, this.latestState);
      this.renderer.render(this.scene, this.camera);
    }

    this.rafId = requestAnimationFrame((t) => this.renderLoop(t));
  }

  private ensureRoomBuilt(state: Villa3DFrameState): void {
    const xmas = isChristmasActive(state.world.christmasMode);
    const festival: ActiveFestival =
      state.activeFestival ?? (state.newYearActive ? 'new_year' : 'normal');
    const tableSig =
      state.viewFloor === 1
        ? state.world.tableItems.map((t) => `${t.slotIndex}:${t.item}:${t.bitesLeft}`).join('|')
        : '';
    const paintingSig =
      state.viewFloor === 2 ? state.world.paintings.map((p) => p.id).join('|') : '';

    if (
      this.builtRoom &&
      this.builtFloor === state.viewFloor &&
      this.builtXmas === xmas &&
      this.builtFestival === festival &&
      this.builtTableSig === tableSig &&
      this.builtPaintingSig === paintingSig
    ) {
      return;
    }

    const floorChanged = this.builtFloor !== state.viewFloor;
    if (this.builtRoom) {
      this.scene.remove(this.builtRoom.root);
      this.builtRoom.dispose();
      this.builtRoom = null;
    }
    this.clearNpcEntities();

    const map = getFloorMap(state.viewFloor);
    this.builtRoom = buildRoom3D(map, state.world, this.assets, this.textures, xmas, festival);
    this.builtFloor = state.viewFloor;
    this.builtXmas = xmas;
    this.builtFestival = festival;
    this.builtTableSig = tableSig;
    this.builtPaintingSig = paintingSig;
    this.scene.add(this.builtRoom.root);

    if (state.viewFloor === 'gameroom') {
      this.buildGameRoomNpcEntities();
    }

    if (floorChanged) {
      this.prevPlayerPos = { x: state.localPlayer.x, y: state.localPlayer.y };
      this.setCameraMode(this.cameraMode);
    }
  }

  private buildGameRoomNpcEntities(): void {
    for (const entry of GAME_HALL_CATALOG) {
      const furnitureId = `game_npc_${entry.id}`;
      const group = new THREE.Group();
      // Pedestal top height is y = 0.34
      group.position.set(entry.tx, 0.34, entry.ty);

      const canvas = document.createElement('canvas');
      canvas.width = 96;
      canvas.height = 104;
      const ctx = canvas.getContext('2d')!;
      ctx.imageSmoothingEnabled = false;

      const tex = new THREE.CanvasTexture(canvas);
      tex.magFilter = THREE.NearestFilter;
      tex.minFilter = THREE.NearestFilter;
      tex.generateMipmaps = false;
      tex.colorSpace = THREE.SRGBColorSpace;

      const geo = new THREE.PlaneGeometry(1.75, 1.9);
      geo.translate(0, 0.95, 0);
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        alphaTest: 0.45,
        roughness: 0.85,
        metalness: 0.02,
        side: THREE.DoubleSide,
      });
      const plane = new THREE.Mesh(geo, mat);
      plane.castShadow = true;
      plane.receiveShadow = true;
      plane.customDepthMaterial = new THREE.MeshDepthMaterial({
        depthPacking: THREE.RGBADepthPacking,
        map: tex,
        alphaTest: 0.45,
      });
      plane.userData.gameNpcId = entry.id;
      plane.userData.furnitureId = furnitureId;
      group.add(plane);

      const shadowDisc = new THREE.Mesh(
        new THREE.CircleGeometry(0.36, 18),
        new THREE.MeshBasicMaterial({
          color: 0x160d18,
          transparent: true,
          opacity: 0.36,
          depthWrite: false,
        })
      );
      shadowDisc.rotation.x = -Math.PI / 2;
      shadowDisc.position.y = 0.012;
      group.add(shadowDisc);

      // Floating Hypixel Hologram Signboard Sprite above NPC
      const signCanvas = document.createElement('canvas');
      signCanvas.width = 320;
      signCanvas.height = 132;
      const signCtx = signCanvas.getContext('2d')!;
      const signTex = new THREE.CanvasTexture(signCanvas);
      signTex.colorSpace = THREE.SRGBColorSpace;
      const signSprite = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: signTex, transparent: true, depthWrite: false })
      );
      signSprite.scale.set(2.45, 1.02, 1);
      signSprite.position.set(0, 2.38, 0);
      signSprite.renderOrder = 12;
      signSprite.userData.gameNpcId = entry.id;
      signSprite.userData.furnitureId = furnitureId;
      group.add(signSprite);

      this.scene.add(group);
      this.npcEntities.set(entry.id, {
        gameId: entry.id,
        furnitureId,
        group,
        plane,
        shadowDisc,
        canvas,
        ctx,
        tex,
        lastBodyBucket: -1,
        signSprite,
        signCanvas,
        signCtx,
        signTex,
        lastSignSig: '',
      });
    }
  }

  private clearNpcEntities(): void {
    for (const ent of this.npcEntities.values()) {
      this.scene.remove(ent.group);
      ent.plane.geometry.dispose();
      (ent.plane.material as THREE.Material).dispose();
      ent.plane.customDepthMaterial?.dispose();
      ent.shadowDisc.geometry.dispose();
      (ent.shadowDisc.material as THREE.Material).dispose();
      (ent.signSprite.material as THREE.Material).dispose();
      ent.tex.dispose();
      ent.signTex.dispose();
    }
    this.npcEntities.clear();
  }

  private updateSceneForFrame(dt: number, state: Villa3DFrameState): void {
    this.ensureRoomBuilt(state);
    this.updateCameraRig(dt, state);
    this.updateLightingAndWalls(state);

    const camAzimuth = Math.atan2(
      this.camera.position.x - (this.cameraMode === 'sandbox' ? this.controls.target.x : this.followTarget.x),
      this.camera.position.z - (this.cameraMode === 'sandbox' ? this.controls.target.z : this.followTarget.z)
    );

    // 1. Local & Remote Pixel Players
    const showLocal = state.localPlayer.floor === state.viewFloor;
    this.localEntity.group.visible = showLocal;
    if (showLocal) {
      this.updatePlayerEntity(
        this.localEntity,
        state.localPlayer,
        true,
        camAzimuth,
        state.timeSec,
        state.localPropType,
        state.localPropFlip,
        state.localHideLabel
      );
    }

    const showRemote = Boolean(state.remotePlayer && state.remotePlayer.floor === state.viewFloor);
    this.remoteEntity.group.visible = showRemote;
    if (showRemote && state.remotePlayer) {
      this.updatePlayerEntity(
        this.remoteEntity,
        state.remotePlayer,
        false,
        camAzimuth,
        state.timeSec,
        state.remotePropType,
        state.remotePropFlip,
        state.remoteHideLabel
      );
    }

    // 2. Game Room 17 NPCs + Stepped Pedestal Halos
    if (state.viewFloor === 'gameroom') {
      this.updateGameRoomNpcs(state, camAzimuth);
    }

    // 3. Pet Piglet & Truffle Sniff Mound
    const pig = state.world.piglet;
    if (pig.floor === state.viewFloor) {
      this.pigGroup.visible = true;
      this.pigGroup.position.set(pig.x, 0.02, pig.y);
      this.pigPlane.rotation.y = camAzimuth;
      this.pigCtx.clearRect(0, 0, 96, 96);
      const pigFestival: ActiveFestival =
        state.activeFestival ?? (state.newYearActive ? 'new_year' : 'normal');
      drawMiniPiglet(
        this.pigCtx,
        pig,
        { x: 48, y: 82 },
        state.nearestFurniture?.interaction === 'piglet',
        state.timeSec,
        pigFestival
      );
      this.pigTex.needsUpdate = true;
    } else {
      this.pigGroup.visible = false;
    }

    if (pig.sniffSpot?.active && pig.sniffSpot.floor === state.viewFloor) {
      this.sniffGroup.visible = true;
      this.sniffGroup.position.set(pig.sniffSpot.x, 0.02, pig.sniffSpot.y);
      this.sniffPlane.rotation.y = camAzimuth;
      this.sniffCtx.clearRect(0, 0, 64, 64);
      drawPigSniffMound(this.sniffCtx, { x: 32, y: 48 }, state.timeSec);
      this.sniffTex.needsUpdate = true;
    } else {
      this.sniffGroup.visible = false;
    }

    // 4. Nearest Interactive Furniture Floating Prompt (for non-NPC furniture; Game NPCs have their own golden [进入] bubble)
    this.updateNearestPromptSprite(state);

    // 5. Floor Tap-to-Walk Target Ring & Floating Dust Motes
    if (state.clickTarget && state.localPlayer.floor === state.viewFloor) {
      this.clickRing.visible = true;
      this.clickRing.position.set(state.clickTarget.x, 0.036, state.clickTarget.y);
      const pulse = 0.88 + Math.sin(state.timeSec * 7) * 0.14;
      this.clickRing.scale.setScalar(pulse);
    } else {
      this.clickRing.visible = false;
    }

    this.dustPoints.rotation.y = state.timeSec * 0.02;
    this.dustPoints.position.y = Math.sin(state.timeSec * 0.6) * 0.12;
  }

  private updateCameraRig(dt: number, state: Villa3DFrameState): void {
    const p = state.localPlayer;
    if (!this.prevPlayerPos) {
      this.prevPlayerPos = { x: p.x, y: p.y };
    }
    const moveDx = p.x - this.prevPlayerPos.x;
    const moveDz = p.y - this.prevPlayerPos.y;
    this.prevPlayerPos.x = p.x;
    this.prevPlayerPos.y = p.y;

    if (this.cameraMode === 'sandbox') {
      // Gently glide sandbox target along with walking player while preserving OrbitControls angle & zoom
      if (Math.hypot(moveDx, moveDz) > 1e-4 && Math.hypot(moveDx, moveDz) < 4) {
        this.controls.target.x = THREE.MathUtils.clamp(this.controls.target.x + moveDx * 0.72, 2.5, 21.5);
        this.controls.target.z = THREE.MathUtils.clamp(this.controls.target.z + moveDz * 0.72, 2.5, 21.5);
        this.camera.position.x += moveDx * 0.72;
        this.camera.position.z += moveDz * 0.72;
      }
      this.controls.update();
    } else {
      // Smooth 3rd-person Follow Camera behind player
      const smoothK = 1 - Math.exp(-10 * dt);
      this.followTarget.x += (p.x - this.followTarget.x) * smoothK;
      this.followTarget.z += (p.y - this.followTarget.z) * smoothK;
      this.followTarget.y += (1.22 - this.followTarget.y) * smoothK;

      // Gentle lazy camera alignment when walking sideways (only while user is not manually swiping camera)
      if (this.followDragPointerId === null && Math.hypot(moveDx, moveDz) > 0.002) {
        const rightX = Math.cos(this.followYaw);
        const rightZ = -Math.sin(this.followYaw);
        const lateral = moveDx * rightX + moveDz * rightZ;
        this.followYaw -= lateral * 0.42;
      }

      const horizDist = Math.cos(this.followPitch) * this.followDist;
      const desiredX = this.followTarget.x + Math.sin(this.followYaw) * horizDist;
      const desiredZ = this.followTarget.z + Math.cos(this.followYaw) * horizDist;
      const desiredY = this.followTarget.y + Math.sin(this.followPitch) * this.followDist;

      this.camera.position.x += (desiredX - this.camera.position.x) * smoothK;
      this.camera.position.y += (desiredY - this.camera.position.y) * smoothK;
      this.camera.position.z += (desiredZ - this.camera.position.z) * smoothK;
      this.camera.lookAt(this.followTarget);
    }
  }

  private applyFollowCameraImmediate(): void {
    const horizDist = Math.cos(this.followPitch) * this.followDist;
    this.camera.position.set(
      this.followTarget.x + Math.sin(this.followYaw) * horizDist,
      this.followTarget.y + Math.sin(this.followPitch) * this.followDist,
      this.followTarget.z + Math.cos(this.followYaw) * horizDist
    );
    this.camera.lookAt(this.followTarget);
  }

  private updateLightingAndWalls(state: Villa3DFrameState): void {
    const tod: TimeOfDay = state.world.timeOfDay;
    const floor = state.viewFloor;
    const isGameRoom = floor === 'gameroom';
    const isCellar = floor === 0;

    let bgHex = 0x241a14;
    if (isGameRoom) {
      bgHex = 0x171024;
      this.ambientLight.color.setHex(0xffe6cc);
      this.ambientLight.intensity = 0.78;
      this.sunLight.color.setHex(0xffe1b8);
      this.sunLight.intensity = 1.15;
      this.roomWarmFill.color.setHex(0xffbe6b);
      this.roomWarmFill.intensity = 1.65;
    } else if (isCellar) {
      bgHex = 0x18110e;
      this.ambientLight.color.setHex(0xffd2a1);
      this.ambientLight.intensity = 0.56;
      this.sunLight.color.setHex(0xffba75);
      this.sunLight.intensity = 0.85;
      this.roomWarmFill.color.setHex(0xffa44f);
      this.roomWarmFill.intensity = 1.75;
    } else if (tod === 'night') {
      bgHex = 0x121826;
      this.ambientLight.color.setHex(0xc8d8ff);
      this.ambientLight.intensity = 0.48;
      this.sunLight.color.setHex(0x9fbaff);
      this.sunLight.intensity = 0.72;
      this.roomWarmFill.color.setHex(0xffb45e);
      this.roomWarmFill.intensity = 1.85;
    } else if (tod === 'dusk') {
      bgHex = 0x2b1b1c;
      this.ambientLight.color.setHex(0xffd4b2);
      this.ambientLight.intensity = 0.68;
      this.sunLight.color.setHex(0xffa86b);
      this.sunLight.intensity = 1.25;
      this.roomWarmFill.color.setHex(0xffb963);
      this.roomWarmFill.intensity = 1.45;
    } else {
      bgHex = 0x2a2019;
      this.ambientLight.color.setHex(0xfff1dc);
      this.ambientLight.intensity = 0.84;
      this.sunLight.color.setHex(0xffe6c4);
      this.sunLight.intensity = 1.42;
      this.roomWarmFill.color.setHex(0xffc97d);
      this.roomWarmFill.intensity = 1.15;
    }

    (this.scene.background as THREE.Color).setHex(bgHex);
    (this.scene.fog as THREE.FogExp2).color.setHex(bgHex);

    const room = this.builtRoom;
    if (!room) return;

    // Window pane day/dusk/night tint
    const winCol = getWindowGlassColor(tod);
    for (const pm of room.windowPanes) {
      pm.color.setHex(winCol.color);
      pm.emissive.setHex(winCol.emissive);
      pm.emissiveIntensity = winCol.intensity;
    }

    // Dynamic Cutaway Fade when camera orbits behind NW (X < 1.2) or NE (Z < 1.2) double-sided walls
    const fadeLeft = this.camera.position.x < 1.2 ? 0.16 : 1.0;
    for (const m of room.wallFadeMaterialsLeft) {
      const wantTrans = fadeLeft < 0.99;
      if (m.transparent !== wantTrans || Math.abs(m.opacity - fadeLeft) > 0.01) {
        m.transparent = wantTrans;
        m.opacity = fadeLeft;
        m.depthWrite = !wantTrans;
        m.needsUpdate = true;
      }
    }

    const fadeRight = this.camera.position.z < 1.2 ? 0.16 : 1.0;
    for (const m of room.wallFadeMaterialsRight) {
      const wantTrans = fadeRight < 0.99;
      if (m.transparent !== wantTrans || Math.abs(m.opacity - fadeRight) > 0.01) {
        m.transparent = wantTrans;
        m.opacity = fadeRight;
        m.depthWrite = !wantTrans;
        m.needsUpdate = true;
      }
    }

    // Water gentle wave shimmer + Marquee blinking bulbs + Lamp/Fireplace point lights
    if (room.waterMesh) {
      room.waterMesh.position.y = (floor === 4 ? 0.15 : 0.025) + Math.sin(state.timeSec * 2.4) * 0.012;
    }

    if (room.marqueeBulbs.length > 0) {
      const step = Math.floor(state.timeSec * 3.2);
      room.marqueeBulbs.forEach((bm, idx) => {
        bm.emissiveIntensity = (step + idx) % 2 === 0 ? 1.2 : 0.25;
      });
    }

    const nightBoost = tod === 'night' || isCellar ? 1.35 : tod === 'dusk' ? 1.12 : 0.78;
    const camAz = Math.atan2(
      this.camera.position.x - (this.cameraMode === 'sandbox' ? this.controls.target.x : this.followTarget.x),
      this.camera.position.z - (this.cameraMode === 'sandbox' ? this.controls.target.z : this.followTarget.z)
    );
    for (const entry of room.furnitureEntries.values()) {
      for (const child of entry.group.children) {
        if (child.userData?.billboardY) {
          child.rotation.y = camAz;
        }
      }
      if (entry.pointLight) {
        if (entry.lightKind === 'left') {
          entry.pointLight.visible = state.world.bedsideLamps.left;
          entry.pointLight.intensity = 1.45 * nightBoost;
        } else if (entry.lightKind === 'right') {
          entry.pointLight.visible = state.world.bedsideLamps.right;
          entry.pointLight.intensity = 1.45 * nightBoost;
        } else if (entry.lightKind === 'fireplace') {
          const flicker = 0.9 + Math.sin(state.timeSec * 13.5) * 0.08 + Math.cos(state.timeSec * 21) * 0.04;
          entry.pointLight.intensity = 2.25 * flicker * nightBoost;
          if (entry.fireEmberMesh) {
            entry.fireEmberMesh.scale.y = 0.88 + Math.sin(state.timeSec * 15) * 0.14;
          }
        } else {
          entry.pointLight.intensity = 1.25 * nightBoost;
        }
      }
    }
  }

  private updateGameRoomNpcs(state: Villa3DFrameState, camAzimuth: number): void {
    const room = this.builtRoom;
    const animBucket = Math.floor(state.timeSec * 8);

    for (const entry of GAME_HALL_CATALOG) {
      const ent = this.npcEntities.get(entry.id);
      if (!ent) continue;

      const isHovered = state.hoveredFurnitureId === ent.furnitureId;
      const isNearest = state.nearestFurniture?.id === ent.furnitureId;
      const highlighted = isHovered || isNearest;

      // Update 3D pedestal glowing halo & ring intensity
      const furnEntry = room?.furnitureEntries.get(ent.furnitureId);
      if (furnEntry?.pedestalHalo) {
        const hm = furnEntry.pedestalHalo.material as THREE.MeshBasicMaterial;
        const pulse = 0.68 + 0.32 * Math.sin(state.timeSec * 6.5);
        hm.opacity = highlighted ? 0.85 * pulse : 0;
      }
      if (furnEntry?.pedestalRing) {
        const rm = furnEntry.pedestalRing.material as THREE.MeshStandardMaterial;
        rm.emissiveIntensity = highlighted ? 1.55 : 0.72;
      }

      // Vertical standing pixel NPC faces camera cleanly
      const phase = (entry.tx * 1.7 + entry.ty * 2.3) % (Math.PI * 2);
      const breathe = Math.sin(state.timeSec * 2.7 + phase);
      ent.plane.rotation.y = camAzimuth;
      ent.plane.scale.set(1 - breathe * 0.012, 1 + breathe * 0.02, 1);

      if (ent.lastBodyBucket !== animBucket) {
        ent.lastBodyBucket = animBucket;
        const ctx = ent.ctx;
        ctx.clearRect(0, 0, 96, 104);
        ctx.imageSmoothingEnabled = false;

        const rawWalk = this.assets.charWalk[entry.npcChar];
        const parts = resolveOutfitParts(entry.npcCostume, { hat: entry.npcHat });
        if (rawWalk) {
          const sheet = this.costumeBaker.getSheet(entry.npcChar, entry.npcCostume, 'walk', rawWalk, parts);
          // Front welcoming row 0
          ctx.drawImage(sheet, 0, 0, 64, 80, 16, 20, 64, 80);
          if (parts.hat !== 'none') {
            drawPixelHat(ctx, parts.hat, 48, 31, 1);
          }
        }
        drawNpcHeldProp(ctx, entry.propKind, 69, 72, state.timeSec, entry.pedestalAccent);
        ent.tex.needsUpdate = true;
      }

      // Floating Hypixel signboard + proximity/hover "[点击进入]" bubble
      ent.signSprite.position.y = 2.36 + Math.sin(state.timeSec * 2.3 + phase) * 0.06;
      const titleText = `${entry.icon} ${entry.name()}`;
      const badgeText = entry.categoryBadge();
      const signSig = `${titleText}|${badgeText}|${highlighted ? 1 : 0}|${isNearest ? 1 : 0}|${state.isMobileUi ? 1 : 0}`;
      if (ent.lastSignSig !== signSig) {
        ent.lastSignSig = signSig;
        const sctx = ent.signCtx;
        sctx.clearRect(0, 0, 320, 132);

        // Optional bright golden "[进入]" prompt pill at top when nearest or hovered
        if (highlighted) {
          const enterTxt = isNearest
            ? state.isMobileUi
              ? tx('▶ 点击进入游戏', '▶ Ketuk Masuk')
              : tx('▶ 点击或按 [E] 进入', '▶ Klik / [E] Masuk')
            : tx('▶ 点击立即游玩', '▶ Klik Main');
          sctx.font = '900 18px "PingFang SC", "Microsoft YaHei", sans-serif';
          const pw = Math.min(296, Math.ceil(sctx.measureText(enterTxt).width + 32));
          const px = Math.round(160 - pw * 0.5);
          sctx.fillStyle = '#ffe169';
          sctx.strokeStyle = '#5c3110';
          sctx.lineWidth = 3;
          roundRect2D(sctx, px, 4, pw, 36, 18);
          sctx.fill();
          sctx.stroke();
          sctx.fillStyle = '#3b1c08';
          sctx.textAlign = 'center';
          sctx.textBaseline = 'middle';
          sctx.fillText(enterTxt, 160, 23);
        }

        // Main dark-velvet Hypixel nameplate plaque
        const by = 48;
        const bh = 74;
        const bw = 296;
        const bx = 12;
        sctx.fillStyle = highlighted ? 'rgba(38, 24, 52, 0.96)' : 'rgba(20, 14, 30, 0.86)';
        sctx.strokeStyle = highlighted ? '#ffe066' : 'rgba(246, 212, 146, 0.65)';
        sctx.lineWidth = highlighted ? 3.5 : 2;
        roundRect2D(sctx, bx, by, bw, bh, 14);
        sctx.fill();
        sctx.stroke();

        sctx.textAlign = 'center';
        sctx.textBaseline = 'middle';
        sctx.font = '900 22px "PingFang SC", "Microsoft YaHei", sans-serif';
        sctx.fillStyle = '#fffaf0';
        sctx.fillText(titleText, 160, by + 26);

        // Category pill
        sctx.font = '800 16px "PingFang SC", "Microsoft YaHei", sans-serif';
        const cw = Math.ceil(sctx.measureText(badgeText).width + 24);
        sctx.fillStyle = entry.categoryColor;
        roundRect2D(sctx, 160 - cw * 0.5, by + 45, cw, 22, 8);
        sctx.fill();
        sctx.fillStyle = '#ffffff';
        sctx.fillText(badgeText, 160, by + 56.5);

        ent.signTex.needsUpdate = true;
      }
    }
  }

  private updatePlayerEntity(
    ent: PlayerEntity3D,
    player: PlayerState,
    isLocal: boolean,
    camAzimuth: number,
    timeSec: number,
    propType: string | null,
    propFlip: boolean,
    hideLabel: boolean
  ): void {
    const inPool = !player.inBath && (Boolean(player.inPool) || isPointInPool(player.floor, player.x, player.y));
    const seatLift =
      player.pose === 'sleep'
        ? 0.55
        : player.pose === 'sit'
          ? 0.26
          : inPool
            ? -0.18
            : 0.01;

    ent.group.position.set(player.x, seatLift, player.y);
    ent.plane.rotation.y = camAzimuth;
    ent.shadowDisc.visible = player.pose !== 'sleep' && !inPool;
    ent.shadowDisc.position.y = 0.015 - seatLift;

    // Camera-relative 8-direction row selection for authentic HD-2D 360-degree view!
    const worldAngle = DIR8_WORLD_ANGLE[player.dir] ?? Math.PI * 0.5;
    const relAngle = worldAngle - camAzimuth;
    const camRelRow = (((Math.round(-relAngle / (Math.PI * 0.25)) % 8) + 8) % 8);

    const isWorkingOut = Boolean(player.workoutUntil && Date.now() < player.workoutUntil);
    const walkCol =
      player.pose === 'walk'
        ? Math.floor(player.walkPhase) % 4
        : isWorkingOut && player.workoutKind === 'treadmill'
          ? Math.floor(timeSec * 12) % 4
          : 0;

    const resolvedParts = player.wearingBathrobe
      ? resolveOutfitParts('white_bathrobe')
      : resolveOutfitParts(player.costume || 'casual_hoodie', player.outfitParts);

    const spriteSig = `${propType ?? ''}|${propFlip ? 1 : 0}|${player.outfit}|${resolvedParts.hat},${resolvedParts.top},${resolvedParts.bottom},${resolvedParts.shoes}|${player.pose}|${camRelRow}|${walkCol}|${player.heldItem}|${inPool ? 1 : 0}|${player.inBath ? 1 : 0}`;

    if (ent.lastSpriteSig !== spriteSig) {
      ent.lastSpriteSig = spriteSig;
      const ctx = ent.ctx;
      ctx.clearRect(0, 0, 96, 112);
      ctx.imageSmoothingEnabled = false;

      if (propType && this.cb.getPropPreviewDataUrl) {
        let img = this.propImgCache.get(propType);
        if (!img) {
          img = new Image();
          img.onload = () => {
            ent.lastSpriteSig = ''; // trigger redraw once cached dataURL decodes
          };
          img.src = this.cb.getPropPreviewDataUrl(propType);
          this.propImgCache.set(propType, img);
        }
        if (img.complete && img.naturalWidth > 0) {
          ctx.save();
          if (propFlip) {
            ctx.translate(96, 0);
            ctx.scale(-1, 1);
          }
          ctx.drawImage(img, 8, 24, 80, 80);
          ctx.restore();
        }
      } else {
        const manifest = this.assets.manifest.characters[player.outfit];
        const rawWalk = this.assets.charWalk[player.outfit];
        const rawPoses = this.assets.charPoses[player.outfit];
        if (manifest && rawWalk && rawPoses) {
          const costume = player.costume || 'casual_hoodie';
          if (player.pose === 'sit' || player.pose === 'sleep') {
            const posesSheet = this.costumeBaker.getSheet(player.outfit, costume, 'poses', rawPoses, resolvedParts);
            let col = 0;
            if (player.pose === 'sleep') col = 5;
            else if (camRelRow === 1 || camRelRow === 2) col = 1;
            else if (camRelRow === 0) col = 2;
            else if (camRelRow === 4 || camRelRow === 5) col = 3;
            else if (camRelRow === 3) col = 4;
            const cw = manifest.poseCellW;
            const ch = manifest.poseCellH;
            const clipH = player.inBath ? Math.round(ch * 0.64) : ch;
            ctx.drawImage(posesSheet, col * cw, 0, cw, clipH, 8, 28, cw, clipH);
          } else {
            const walkSheet = this.costumeBaker.getSheet(player.outfit, costume, 'walk', rawWalk, resolvedParts);
            const cw = manifest.cellW;
            const ch = manifest.cellH;
            const clipH = inPool ? Math.round(ch * 0.68) : ch;
            ctx.drawImage(walkSheet, walkCol * cw, camRelRow * ch, cw, clipH, 16, 28, cw, clipH);
          }

          if (resolvedParts.hat !== 'none' && player.pose !== 'sleep') {
            const sitDrop = player.pose === 'sit' ? 7 : 0;
            drawPixelHat(ctx, resolvedParts.hat, 48, 39 + sitDrop, 1);
          }

          if (player.heldItem !== 'none' && player.pose !== 'sleep') {
            drawPixelFood(ctx, player.heldItem, 68, 76, timeSec, {
              bitesLeft: 3,
              scale: 0.95,
              showPlaceSetting: false,
            });
          }
        }
      }
      ent.tex.needsUpdate = true;
    }

    // Subtle idle / workout vertical bounce
    let bounceY = 0;
    if (isWorkingOut) {
      bounceY = Math.abs(Math.sin(timeSec * 7)) * 0.14;
    } else if (player.pose === 'idle') {
      bounceY = Math.sin(timeSec * 3.1) * 0.015;
    }
    ent.plane.position.y = bounceY;

    // Overhead Nickname, Emote & Chat Bubble Sprite
    if (hideLabel) {
      ent.labelSprite.visible = false;
      return;
    }
    ent.labelSprite.visible = true;
    const now = Date.now();
    const activeEmote = player.emote && now < player.emoteUntil ? player.emote : null;
    const activeBubble = player.bubbleText && now < player.bubbleUntil ? player.bubbleText : '';
    const labelName = player.name || (isLocal ? '我' : '伙伴');
    const labelSig = `${labelName}|${isLocal ? 1 : 0}|${activeEmote ?? ''}|${activeBubble}`;

    if (ent.lastLabelSig !== labelSig) {
      ent.lastLabelSig = labelSig;
      const lctx = ent.labelCtx;
      lctx.clearRect(0, 0, 384, 144);
      lctx.textAlign = 'center';
      lctx.textBaseline = 'middle';

      // Bottom pill: Player Nickname
      lctx.font = 'bold 20px "PingFang SC", "Microsoft YaHei", sans-serif';
      const nw = Math.ceil(lctx.measureText(labelName).width + 26);
      lctx.fillStyle = isLocal ? 'rgba(54, 34, 22, 0.86)' : 'rgba(58, 92, 62, 0.9)';
      lctx.strokeStyle = isLocal ? 'rgba(246, 212, 152, 0.7)' : 'rgba(176, 240, 182, 0.8)';
      lctx.lineWidth = 2;
      roundRect2D(lctx, 192 - nw * 0.5, 104, nw, 32, 12);
      lctx.fill();
      lctx.stroke();
      lctx.fillStyle = '#fff7e6';
      lctx.fillText(labelName, 192, 120.5);

      // Middle / Top: Speech Bubble & Emote
      if (activeBubble) {
        const short = activeBubble.length > 22 ? `${activeBubble.slice(0, 22)}…` : activeBubble;
        lctx.font = 'bold 19px "PingFang SC", "Microsoft YaHei", sans-serif';
        const bw = Math.min(368, Math.max(84, Math.ceil(lctx.measureText(short).width + 30)));
        const by = activeEmote ? 8 : 52;
        lctx.fillStyle = 'rgba(255, 251, 242, 0.97)';
        lctx.strokeStyle = '#5c3c24';
        lctx.lineWidth = 2.5;
        roundRect2D(lctx, 192 - bw * 0.5, by, bw, 40, 14);
        lctx.fill();
        lctx.stroke();
        lctx.fillStyle = '#3b2416';
        lctx.fillText(short, 192, by + 20.5);
      }

      if (activeEmote) {
        const ey = activeBubble ? 74 : 72;
        lctx.fillStyle = 'rgba(255, 250, 238, 0.96)';
        lctx.strokeStyle = '#5c3c24';
        lctx.lineWidth = 2.2;
        lctx.beginPath();
        lctx.arc(192, ey, 22, 0, Math.PI * 2);
        lctx.fill();
        lctx.stroke();
        lctx.font = '24px serif';
        lctx.fillText(EMOTE_EMOJI[activeEmote], 192, ey + 2);
      }

      ent.labelTex.needsUpdate = true;
    }
  }

  private updateNearestPromptSprite(state: Villa3DFrameState): void {
    const near = state.nearestFurniture;
    if (!near || near.interaction === 'game_npc' || state.localPlayer.seatId) {
      this.promptSprite.visible = false;
      this.promptSprite.userData.furnitureId = undefined;
      return;
    }
    this.promptSprite.visible = true;
    this.promptSprite.userData.furnitureId = near.id;
    this.promptSprite.position.set(
      near.x,
      2.18 + Math.sin(state.timeSec * 4.5) * 0.06,
      near.y
    );
    this.promptSprite.scale.set(3.2, 0.6, 1);

    const prefix = state.isMobileUi ? '✨ 点击' : '[E]';
    const text = `${prefix} ${near.label.split('（')[0]}`;
    if (this.lastPromptSig !== text) {
      this.lastPromptSig = text;
      const ctx = this.promptCtx;
      ctx.clearRect(0, 0, 384, 72);
      ctx.font = 'bold 21px "PingFang SC", "Microsoft YaHei", sans-serif';
      const w = Math.min(372, Math.ceil(ctx.measureText(text).width + 36));
      const x = Math.round(192 - w * 0.5);
      ctx.fillStyle = 'rgba(46, 28, 17, 0.92)';
      ctx.strokeStyle = '#f5d28c';
      ctx.lineWidth = 2.6;
      roundRect2D(ctx, x, 12, w, 46, 16);
      ctx.fill();
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff5dc';
      ctx.fillText(text, 192, 35.5);
      this.promptTex.needsUpdate = true;
    }
  }

  private createPlayerEntity(isRemote: boolean): PlayerEntity3D {
    const group = new THREE.Group();

    const canvas = document.createElement('canvas');
    canvas.width = 96;
    canvas.height = 112;
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;

    const tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;

    const geo = new THREE.PlaneGeometry(1.78, 2.08);
    geo.translate(0, 1.04, 0);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      alphaTest: 0.48,
      roughness: 0.86,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    const plane = new THREE.Mesh(geo, mat);
    plane.castShadow = true;
    plane.receiveShadow = true;
    plane.customDepthMaterial = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      map: tex,
      alphaTest: 0.48,
    });
    if (isRemote) {
      plane.userData.isRemotePlayer = true;
    }
    group.add(plane);

    const shadowDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.38, 20),
      new THREE.MeshBasicMaterial({
        color: 0x1c1008,
        transparent: true,
        opacity: 0.32,
        depthWrite: false,
      })
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.016;
    group.add(shadowDisc);

    const labelCanvas = document.createElement('canvas');
    labelCanvas.width = 384;
    labelCanvas.height = 144;
    const labelCtx = labelCanvas.getContext('2d')!;
    const labelTex = new THREE.CanvasTexture(labelCanvas);
    labelTex.colorSpace = THREE.SRGBColorSpace;
    const labelSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: labelTex, transparent: true, depthTest: false })
    );
    labelSprite.scale.set(2.9, 1.08, 1);
    labelSprite.position.set(0, 2.38, 0);
    labelSprite.renderOrder = 18;
    if (isRemote) {
      labelSprite.userData.isRemotePlayer = true;
    }
    group.add(labelSprite);

    return {
      group,
      plane,
      shadowDisc,
      canvas,
      ctx,
      tex,
      lastSpriteSig: '',
      labelSprite,
      labelCanvas,
      labelCtx,
      labelTex,
      lastLabelSig: '',
    };
  }

  private createDynamicCutoutEntity(
    cw: number,
    ch: number,
    worldW: number,
    worldH: number,
    tag: 'piglet' | 'sniff'
  ) {
    const group = new THREE.Group();
    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d')!;
    ctx.imageSmoothingEnabled = false;

    const tex = new THREE.CanvasTexture(canvas);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.colorSpace = THREE.SRGBColorSpace;

    const geo = new THREE.PlaneGeometry(worldW, worldH);
    geo.translate(0, worldH * 0.5, 0);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      alphaTest: 0.45,
      roughness: 0.88,
      side: THREE.DoubleSide,
    });
    const plane = new THREE.Mesh(geo, mat);
    plane.castShadow = tag === 'piglet';
    plane.customDepthMaterial = new THREE.MeshDepthMaterial({
      depthPacking: THREE.RGBADepthPacking,
      map: tex,
      alphaTest: 0.45,
    });
    if (tag === 'piglet') plane.userData.isPiglet = true;
    if (tag === 'sniff') plane.userData.isSniffSpot = true;
    group.add(plane);

    return { group, plane, canvas, ctx, tex };
  }

  private createWarmDustMotes(): THREE.Points {
    const count = 68;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = 2 + Math.random() * 20;
      positions[i * 3 + 1] = 0.6 + Math.random() * 3.4;
      positions[i * 3 + 2] = 2 + Math.random() * 20;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xffe8b0,
      size: 0.085,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    return new THREE.Points(geo, mat);
  }

  private bindPointerAndOrientationEvents(): void {
    const dom = this.renderer.domElement;

    dom.addEventListener('pointerdown', (e) => {
      if (!this.active) return;
      this.pointerDownMap.set(e.pointerId, {
        x: e.clientX,
        y: e.clientY,
        t: performance.now(),
        moved: false,
      });

      if (this.cameraMode === 'follow') {
        if (this.pointerDownMap.size === 1) {
          this.followDragPointerId = e.pointerId;
          this.followDragLast = { x: e.clientX, y: e.clientY };
        } else if (this.pointerDownMap.size === 2) {
          const pts = Array.from(this.pointerDownMap.values());
          this.pinchStartDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
          this.pinchStartFollowDist = this.followDist;
          this.followDragPointerId = null;
        }
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (!this.active) return;
      const rec = this.pointerDownMap.get(e.pointerId);
      if (rec) {
        if (Math.hypot(e.clientX - rec.x, e.clientY - rec.y) > 9) {
          rec.moved = true;
        }
      }

      if (this.cameraMode === 'follow' && this.pointerDownMap.has(e.pointerId)) {
        if (this.pointerDownMap.size === 2 && rec) {
          rec.x = e.clientX;
          rec.y = e.clientY;
          rec.moved = true;
          const pts = Array.from(this.pointerDownMap.values());
          const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
          if (this.pinchStartDist > 12 && dist > 12) {
            const ratio = this.pinchStartDist / dist;
            this.followDist = THREE.MathUtils.clamp(this.pinchStartFollowDist * ratio, 3.0, 11.5);
          }
          return;
        }
        if (this.followDragPointerId === e.pointerId) {
          const dx = e.clientX - this.followDragLast.x;
          const dy = e.clientY - this.followDragLast.y;
          this.followDragLast = { x: e.clientX, y: e.clientY };
          this.followYaw -= dx * 0.0065;
          this.followPitch = THREE.MathUtils.clamp(this.followPitch + dy * 0.0045, 0.16, 0.96);
          return;
        }
      }

      // Hover highlight for Game Room NPCs & interactive furniture on desktop pointer move
      if (this.pointerDownMap.size === 0 && e.pointerType === 'mouse' && e.target === dom) {
        this.handleHoverRaycast(e.clientX, e.clientY);
      }
    });

    const finishPointer = (e: PointerEvent, allowTap: boolean) => {
      const rec = this.pointerDownMap.get(e.pointerId);
      this.pointerDownMap.delete(e.pointerId);
      if (this.followDragPointerId === e.pointerId) {
        this.followDragPointerId = null;
      }
      if (!this.active || !allowTap || !rec) return;

      const elapsed = performance.now() - rec.t;
      const dist = Math.hypot(e.clientX - rec.x, e.clientY - rec.y);
      if (!rec.moved && dist <= 9 && elapsed < 520) {
        this.handleTapRaycast(e.clientX, e.clientY);
      }
    };

    dom.addEventListener('pointerup', (e) => finishPointer(e, true));
    window.addEventListener('pointercancel', (e) => finishPointer(e, false));

    dom.addEventListener(
      'wheel',
      (e) => {
        if (!this.active || this.cameraMode !== 'follow') return;
        e.preventDefault();
        const factor = e.deltaY > 0 ? 1.09 : 0.92;
        this.followDist = THREE.MathUtils.clamp(this.followDist * factor, 3.0, 11.5);
      },
      { passive: false }
    );

    // Ensure mobile portrait/landscape rotation always resizes 3D viewport accurately
    window.addEventListener('orientationchange', () => {
      window.setTimeout(() => {
        if (this.active) {
          this.resize(window.innerWidth, window.innerHeight);
        }
      }, 140);
    });
  }

  private setRayFromClient(clientX: number, clientY: number): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
      -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1
    );
    this.raycaster.setFromCamera(ndc, this.camera);
  }

  private getNpcHitTargets(): THREE.Object3D[] {
    const targets: THREE.Object3D[] = [];
    for (const ent of this.npcEntities.values()) {
      targets.push(ent.plane, ent.signSprite);
      const furn = this.builtRoom?.furnitureEntries.get(ent.furnitureId);
      if (furn) targets.push(furn.group);
    }
    return targets;
  }

  private handleHoverRaycast(clientX: number, clientY: number): void {
    if (!this.latestState) return;
    if (this.latestState.viewFloor !== 'gameroom') {
      if (this.latestState.hoveredFurnitureId !== null) {
        this.cb.onHoverGameNpc(null);
      }
      this.renderer.domElement.style.cursor = '';
      return;
    }

    this.setRayFromClient(clientX, clientY);
    const hits = this.raycaster.intersectObjects(this.getNpcHitTargets(), true);
    let hitFurnId: string | null = null;
    for (const h of hits) {
      const fid = this.findUserDataUp(h.object, 'furnitureId') as string | undefined;
      if (fid) {
        hitFurnId = fid;
        break;
      }
    }
    this.renderer.domElement.style.cursor = hitFurnId ? 'pointer' : '';
    if (hitFurnId !== this.latestState.hoveredFurnitureId) {
      this.cb.onHoverGameNpc(hitFurnId);
    }
  }

  private handleTapRaycast(clientX: number, clientY: number): void {
    const room = this.builtRoom;
    const state = this.latestState;
    if (!room || !state) return;

    this.setRayFromClient(clientX, clientY);

    // 1. Priority 1: Game Room 3D Pedestals, Pixel NPCs & Floating Signboards!
    if (state.viewFloor === 'gameroom') {
      const npcHits = this.raycaster.intersectObjects(this.getNpcHitTargets(), true);
      for (const h of npcHits) {
        const gameId = this.findUserDataUp(h.object, 'gameNpcId') as GameHallLaunchId | undefined;
        if (gameId && GAME_HALL_BY_ID[gameId]) {
          this.cb.onClickGameNpc(gameId);
          return;
        }
      }
    }

    // 2. Priority 2: Floating Nearest Prompt Bubble, Online Partner, Piglet & Sniff Mound
    const specialTargets: THREE.Object3D[] = [];
    if (this.promptSprite.visible) specialTargets.push(this.promptSprite);
    if (this.remoteEntity.group.visible) specialTargets.push(this.remoteEntity.plane, this.remoteEntity.labelSprite);
    if (this.sniffGroup.visible) specialTargets.push(this.sniffPlane);
    if (this.pigGroup.visible) specialTargets.push(this.pigPlane);

    if (specialTargets.length > 0) {
      const spHits = this.raycaster.intersectObjects(specialTargets, true);
      for (const h of spHits) {
        if (h.object === this.promptSprite && this.promptSprite.userData.furnitureId) {
          this.cb.onClickFurniture(this.promptSprite.userData.furnitureId as string);
          return;
        }
        if (this.findUserDataUp(h.object, 'isRemotePlayer')) {
          this.cb.onClickPartner();
          return;
        }
        if (this.findUserDataUp(h.object, 'isSniffSpot')) {
          this.cb.onClickSniffSpot();
          return;
        }
        if (this.findUserDataUp(h.object, 'isPiglet')) {
          this.cb.onClickPiglet();
          return;
        }
      }
    }

    // 3. Priority 3: Interactive 3D Furniture Meshes
    if (room.interactiveMeshes.length > 0) {
      const furnHits = this.raycaster.intersectObjects(room.interactiveMeshes, true);
      for (const h of furnHits) {
        const gameId = this.findUserDataUp(h.object, 'gameNpcId') as GameHallLaunchId | undefined;
        if (gameId && GAME_HALL_BY_ID[gameId]) {
          this.cb.onClickGameNpc(gameId);
          return;
        }
        const fid = this.findUserDataUp(h.object, 'furnitureId') as string | undefined;
        if (fid) {
          this.cb.onClickFurniture(fid);
          return;
        }
      }
    }

    // 4. Priority 4: Walkable 3D Floor Surface
    const floorHits = this.raycaster.intersectObjects(room.floorClickMeshes, true);
    if (floorHits.length > 0) {
      const pt = floorHits[0].point;
      this.cb.onClickFloor(pt.x, pt.z);
    }
  }

  private findUserDataUp(obj: THREE.Object3D | null, key: string): unknown {
    let cur: THREE.Object3D | null = obj;
    while (cur) {
      if (cur.userData && cur.userData[key] !== undefined) {
        return cur.userData[key];
      }
      cur = cur.parent;
    }
    return undefined;
  }
}
