import {
  TONGXIN_LEVELS,
  TX_ROPE_FREE_LENGTH,
  TX_ROPE_MAX_STRETCH,
  TX_ROPE_SEGMENTS,
  TX_ROPE_TENSION_START,
  type TxAirSwitch,
  type TxFragileTile,
  type TxGate,
  type TxLevelDef,
  type TxOrbSpawner,
  type TxPlatform,
  type TxPressurePlate,
  type TxRelayDoor,
  type TxSeesaw,
  type TxStar,
  type TxUpdraft,
  type TongxinAiMode,
  type TongxinAiPhase,
  type TongxinPlayerId,
} from './tongxinLevels';

export interface TxInput {
  left: boolean;
  right: boolean;
  jumpHeld: boolean;
  jumpPressed: boolean;
  anchor: boolean;
}

export function emptyTxInput(): TxInput {
  return { left: false, right: false, jumpHeld: false, jumpPressed: false, anchor: false };
}

export interface TxScarfNode {
  x: number;
  y: number;
  px: number;
  py: number;
}

export interface TxPlayer {
  id: TongxinPlayerId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  facing: 1 | -1;
  grounded: boolean;
  anchored: boolean;
  dangling: boolean;
  inUpdraft: boolean;
  isKiting: boolean;
  inMist: boolean;
  onGoal: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  shoulderCooldown: number;
  squashX: number;
  squashY: number;
  runPhase: number;
  lean: number;
  anchorGlow: number;
  rescueFlash: number;
  emote: string;
  emoteTimer: number;
  lastSafeX: number;
  lastSafeY: number;
  colorPrimary: string;
  colorGlow: string;
  scarf: TxScarfNode[];
}

export interface TxRopeNode {
  x: number;
  y: number;
  px: number;
  py: number;
}

export interface TxRope {
  nodes: TxRopeNode[];
  restLength: number;
  tensionStart: number;
  maxStretch: number;
  segmentCount: number;
  distance: number;
  tension: number;
  taut: boolean;
  pulsePhase: number;
  lastTwangTime: number;
}

export interface TxOrb {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  kind: 'stone' | 'firefly';
  color: 'amber' | 'jade' | 'gold';
  bounces: number;
  hitCooldown: number;
  rotation: number;
  vRot: number;
  life: number;
  glow: number;
}

export interface TxParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  life: number;
  maxLife: number;
  color: string;
  alpha: number;
  gravity: number;
  additive?: boolean;
  square?: boolean;
}

export interface TxFirefly {
  x: number;
  y: number;
  baseX: number;
  baseY: number;
  phase: number;
  speed: number;
  ampX: number;
  ampY: number;
  r: number;
  hue: 'gold' | 'jade';
}

export interface TxStats {
  elapsed: number;
  rescues: number;
  deflects: number;
  shoulderBoosts: number;
  starsCollected: number;
  won: boolean;
  winTimer: number;
}

export interface TxSoundCallbacks {
  onJump: (isP2: boolean, boost?: boolean) => void;
  onLand: (intensity: number) => void;
  onAnchor: (active: boolean) => void;
  onRopeTwang: (tension: number) => void;
  onOrbBounce: (combo: number) => void;
  onSwitchHit: () => void;
  onPlateToggle: (pressed: boolean) => void;
  onGateOpen: () => void;
  onTileCrack: () => void;
  onTileBreak: () => void;
  onStarCollect: (count: number) => void;
  onRescue: () => void;
  onSeesawLaunch: () => void;
  onVictory: () => void;
}

const GRAVITY = 1280;
const MOVE_SPEED = 295;
const GROUND_ACCEL = 2450;
const GROUND_FRICTION = 2200;
const AIR_ACCEL = 1600;
const AIR_DRAG = 145;
const JUMP_VEL = -565;
const SHOULDER_BOOST_VEL = -745;
const SEESAW_LAUNCH_VEL = -785;
const COYOTE_TIME = 0.12;
const JUMP_BUFFER = 0.11;
const PLAYER_W = 28;
const PLAYER_H = 48;
const HARNESS_OFFSET_Y = 24;
const MAX_DT = 0.05;
const SUBSTEP_DT = 1 / 120;

const PROGRESS_STORAGE_KEY = 'villa150_tongxin_stars_v1';

export function loadTongxinStars(): Record<string, number> {
  try {
    const raw = localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, number>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveTongxinStars(levelId: string, stars: number): void {
  try {
    const cur = loadTongxinStars();
    if (stars > (cur[levelId] ?? 0)) {
      cur[levelId] = Math.min(3, Math.max(0, stars));
      localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(cur));
    }
  } catch {
    // ignore storage errors
  }
}

function createScarf(x: number, y: number): TxScarfNode[] {
  const nodes: TxScarfNode[] = [];
  for (let i = 0; i < 6; i++) {
    nodes.push({ x: x - i * 6, y: y - 30, px: x - i * 6, py: y - 30 });
  }
  return nodes;
}

function createPlayer(id: TongxinPlayerId, x: number, y: number): TxPlayer {
  const isP1 = id === 'p1';
  return {
    id,
    x,
    y,
    vx: 0,
    vy: 0,
    w: PLAYER_W,
    h: PLAYER_H,
    facing: 1,
    grounded: true,
    anchored: false,
    dangling: false,
    inUpdraft: false,
    isKiting: false,
    inMist: false,
    onGoal: false,
    coyoteTimer: 0,
    jumpBufferTimer: 0,
    shoulderCooldown: 0,
    squashX: 1,
    squashY: 1,
    runPhase: 0,
    lean: 0,
    anchorGlow: 0,
    rescueFlash: 0,
    emote: '',
    emoteTimer: 0,
    lastSafeX: x,
    lastSafeY: y,
    colorPrimary: isP1 ? '#f5b84f' : '#4ad9b3',
    colorGlow: isP1 ? 'rgba(255, 206, 108, 0.92)' : 'rgba(98, 244, 205, 0.92)',
    scarf: createScarf(x, y),
  };
}

function createRope(p1: TxPlayer, p2: TxPlayer): TxRope {
  const nodes: TxRopeNode[] = [];
  const ax = p1.x;
  const ay = p1.y - HARNESS_OFFSET_Y;
  const bx = p2.x;
  const by = p2.y - HARNESS_OFFSET_Y;
  for (let i = 0; i <= TX_ROPE_SEGMENTS; i++) {
    const t = i / TX_ROPE_SEGMENTS;
    const x = ax + (bx - ax) * t;
    const y = ay + (by - ay) * t + Math.sin(t * Math.PI) * 28;
    nodes.push({ x, y, px: x, py: y });
  }
  return {
    nodes,
    restLength: TX_ROPE_FREE_LENGTH,
    tensionStart: TX_ROPE_TENSION_START,
    maxStretch: TX_ROPE_MAX_STRETCH,
    segmentCount: TX_ROPE_SEGMENTS,
    distance: Math.hypot(bx - ax, by - ay),
    tension: 0,
    taut: false,
    pulsePhase: 0,
    lastTwangTime: -10,
  };
}

function createFireflies(level: TxLevelDef): TxFirefly[] {
  const list: TxFirefly[] = [];
  for (let i = 0; i < 32; i++) {
    const baseX = Math.random() * level.width;
    const baseY = 95 + Math.random() * (level.mistY - 90);
    list.push({
      x: baseX,
      y: baseY,
      baseX,
      baseY,
      phase: Math.random() * Math.PI * 2,
      speed: 0.45 + Math.random() * 0.9,
      ampX: 14 + Math.random() * 32,
      ampY: 12 + Math.random() * 24,
      r: 1.5 + Math.random() * 2.2,
      hue: i % 3 === 0 ? 'jade' : 'gold',
    });
  }
  return list;
}

export class TongxinWorld {
  public level: TxLevelDef;
  public readonly sfx: TxSoundCallbacks;

  public p1!: TxPlayer;
  public p2!: TxPlayer;
  public rope!: TxRope;
  public fragileTiles: TxFragileTile[] = [];
  public plates: TxPressurePlate[] = [];
  public gates: TxGate[] = [];
  public updrafts: TxUpdraft[] = [];
  public relayDoors: TxRelayDoor[] = [];
  public seesaws: TxSeesaw[] = [];
  public switches: TxAirSwitch[] = [];
  public stars: TxStar[] = [];
  public spawners: TxOrbSpawner[] = [];
  public orbs: TxOrb[] = [];
  public particles: TxParticle[] = [];
  public fireflies: TxFirefly[] = [];
  public stats!: TxStats;

  public time = 0;
  public shake = 0;
  public hitstop = 0;
  public nextOrbId = 1;
  private accumulator = 0;
  private rescueCooldown = 0;

  public p1DangleHint = false;
  public p2DangleHint = false;
  public lampsLit = { amber: false, jade: false };

  // AI state
  private aiJumpCooldown = 0;
  public aiMode: TongxinAiMode = 'smart';
  public aiPhase: TongxinAiPhase = 'escort';
  private aiActive = false;

  // Event callback hooks for online authority sync
  public onWorldEvent?: (ev: {
    kind: 'star' | 'switch' | 'tile_break' | 'victory';
    id?: string;
    stars?: number;
  }) => void;

  constructor(levelIndex: number, sfx: TxSoundCallbacks) {
    this.sfx = sfx;
    this.level = TONGXIN_LEVELS[Math.max(0, Math.min(TONGXIN_LEVELS.length - 1, levelIndex))];
    this.loadLevel(this.level.index);
  }

  public loadLevel(levelIndex: number): void {
    const idx = Math.max(0, Math.min(TONGXIN_LEVELS.length - 1, levelIndex));
    this.level = TONGXIN_LEVELS[idx];
    this.p1 = createPlayer('p1', this.level.spawnP1.x, this.level.spawnP1.y);
    this.p2 = createPlayer('p2', this.level.spawnP2.x, this.level.spawnP2.y);
    this.rope = createRope(this.p1, this.p2);
    this.fireflies = createFireflies(this.level);

    this.fragileTiles = this.level.fragileTiles.map((ft) => ({
      ...ft,
      state: 'solid',
      timer: 0,
      shakePhase: 0,
    }));
    this.plates = this.level.plates.map((pl) => ({
      ...pl,
      pressed: false,
      pressAnim: 0,
    }));
    this.gates = this.level.gates.map((g) => ({
      ...g,
      open: false,
      openAnim: 0,
    }));
    this.updrafts = this.level.updrafts.map((u) => ({
      ...u,
      active: !u.cyclePeriod || u.cyclePeriod <= 0,
      intensity: !u.cyclePeriod || u.cyclePeriod <= 0 ? 1 : 0,
    }));
    this.relayDoors = this.level.relayDoors.map((rd) => ({
      id: rd.id,
      x: rd.x,
      y: rd.y,
      w: rd.w,
      h: rd.h,
      liftHeight: rd.liftHeight,
      graceDelay: rd.graceDelay ?? 2.0,
      color: rd.color,
      pads: [
        { ...rd.pads[0], pressed: false, pressAnim: 0 },
        { ...rd.pads[1], pressed: false, pressAnim: 0 },
      ],
      open: false,
      openAnim: 0,
      graceTimer: 0,
      anyPressed: false,
    }));
    this.seesaws = this.level.seesaws.map((ss) => ({
      ...ss,
      angle: 0,
      angVel: 0,
      launchCooldown: 0,
    }));
    this.switches = this.level.switches.map((sw) => ({
      ...sw,
      activated: false,
      hitFlash: 0,
    }));
    this.stars = this.level.stars.map((st, i) => ({
      ...st,
      collected: false,
      collectAnim: 0,
      bobPhase: i * 1.4,
    }));
    this.spawners = this.level.orbSpawners.map((sp) => ({ ...sp }));
    this.orbs = [];
    this.particles = [];
    this.lampsLit = { amber: false, jade: false };
    this.stats = {
      elapsed: 0,
      rescues: 0,
      deflects: 0,
      shoulderBoosts: 0,
      starsCollected: 0,
      won: false,
      winTimer: 0,
    };
    this.shake = 0;
    this.hitstop = 0;
    this.rescueCooldown = 0;
    this.accumulator = 0;
    this.spawnDustBurst(this.p1.x, this.p1.y, '#ffda8c', 10);
    this.spawnDustBurst(this.p2.x, this.p2.y, '#8ef5d7', 10);
  }

  public showEmote(p: TxPlayer, emoji: string, duration = 1.25): void {
    p.emote = emoji;
    p.emoteTimer = duration;
  }

  public getP2Badge(): string {
    if (!this.aiActive) return 'P2';
    if (this.aiMode === 'anchor') return 'P2 · ⚓';
    if (this.aiMode === 'follow') return 'P2 · 🪂';
    if (this.aiPhase === 'shoulder_wait') return 'P2 · 垫脚';
    if (this.aiPhase === 'rescue_pull' || this.aiPhase === 'anchor_support') return 'P2 · ⚓';
    if (this.aiPhase === 'plate_hold') return 'P2 · 压板';
    if (this.aiPhase === 'relay_hold') return 'P2 · 守门';
    if (this.aiPhase === 'orb_string') return 'P2 · 拉弦';
    return 'P2 · 🤖';
  }

  public spawnOrb(sp: TxOrbSpawner): void {
    this.orbs.push({
      id: this.nextOrbId++,
      x: sp.x + (Math.random() - 0.5) * 18,
      y: sp.y,
      vx: (Math.random() - 0.5) * 26,
      vy: 38,
      r: sp.kind === 'stone' ? 16 : 14,
      kind: sp.kind,
      color: sp.color,
      bounces: 0,
      hitCooldown: 0,
      rotation: Math.random() * Math.PI * 2,
      vRot: (Math.random() - 0.5) * 2.2,
      life: 14,
      glow: 1,
    });
    if (this.orbs.length > 6) this.orbs.shift();
    const sparkColor = sp.color === 'jade' ? '#7ef9d6' : sp.color === 'amber' ? '#ffcc66' : '#ffe69e';
    this.spawnSparkBurst(sp.x, sp.y + 6, sparkColor, 7);
  }

  public step(
    rawDt: number,
    in1: TxInput,
    in2: TxInput,
    opts?: {
      remotePlayer?: TongxinPlayerId | null;
      aiFor?: TongxinPlayerId | null;
      aiMode?: TongxinAiMode;
      isAuthority?: boolean;
    }
  ): void {
    const dt = Math.min(MAX_DT, Math.max(0, rawDt));
    const isAuthority = opts?.isAuthority ?? true;
    this.time += dt;
    this.aiMode = opts?.aiMode ?? 'smart';
    this.aiActive = Boolean(opts?.aiFor);

    this.updateFireflies(dt);
    this.updateParticles(dt);
    this.shake = Math.max(0, this.shake - dt * 28);
    this.rescueCooldown = Math.max(0, this.rescueCooldown - dt);

    for (const p of [this.p1, this.p2]) {
      if (p.emoteTimer > 0) p.emoteTimer = Math.max(0, p.emoteTimer - dt);
      p.shoulderCooldown = Math.max(0, p.shoulderCooldown - dt);
    }

    if (this.hitstop > 0) {
      this.hitstop = Math.max(0, this.hitstop - dt);
      return;
    }

    if (!this.stats.won) {
      this.stats.elapsed += dt;
    } else {
      this.stats.winTimer += dt;
    }

    // Spawners (host-authoritative)
    if (isAuthority && !this.stats.won) {
      for (const sp of this.spawners) {
        sp.cooldown -= dt;
        const near = Math.abs(this.p1.x - sp.x) < 430 || Math.abs(this.p2.x - sp.x) < 430;
        if (sp.cooldown <= 0 && near && this.orbs.length < 4) {
          this.spawnOrb(sp);
          sp.cooldown = sp.interval;
        }
      }
    }

    this.accumulator += dt;
    let firstSub = true;
    while (this.accumulator >= SUBSTEP_DT) {
      const sub1: TxInput =
        opts?.aiFor === 'p1'
          ? this.computeAiInput(this.p1, this.p2, SUBSTEP_DT)
          : { ...in1, jumpPressed: firstSub ? in1.jumpPressed : false };
      const sub2: TxInput =
        opts?.aiFor === 'p2'
          ? this.computeAiInput(this.p2, this.p1, SUBSTEP_DT)
          : { ...in2, jumpPressed: firstSub ? in2.jumpPressed : false };

      this.substep(SUBSTEP_DT, sub1, sub2, opts?.remotePlayer ?? null, isAuthority);
      this.accumulator -= SUBSTEP_DT;
      firstSub = false;
    }

    this.updateScarf(this.p1, dt);
    this.updateScarf(this.p2, dt);

    // Diegetic dangle rescue hints
    this.p1DangleHint = !this.p1.grounded && this.p1.y > this.level.mistY - 65;
    this.p2DangleHint = !this.p2.grounded && this.p2.y > this.level.mistY - 65;

    if (isAuthority) {
      this.checkVictory();
    }
  }

  private substep(
    dt: number,
    in1: TxInput,
    in2: TxInput,
    remotePlayer: TongxinPlayerId | null,
    isAuthority: boolean
  ): void {
    const p1Remote = remotePlayer === 'p1';
    const p2Remote = remotePlayer === 'p2';

    if (!p1Remote) this.integratePlayer(this.p1, in1, dt);
    if (!p2Remote) this.integratePlayer(this.p2, in2, dt);

    // Morning mist updrafts (buoyancy, damping & kite hover)
    this.updateUpdrafts(dt);
    if (!p1Remote) this.applyUpdrafts(this.p1, this.p2, dt);
    if (!p2Remote) this.applyUpdrafts(this.p2, this.p1, dt);

    // Rope coupling & active anchor pull (plus kite tether synergy)
    this.solveRopeCoupling(dt, in1, in2, p1Remote, p2Remote);

    // Update fragile tiles, plates, gates, relay doors, seesaws
    this.updateFragileTiles(dt);
    this.updatePlatesAndGates(dt);
    this.updateRelayDoors(dt);
    this.updateSeesaws(dt, p1Remote, p2Remote);

    // Platform collisions (solid platforms + open bridges + solid/shaking fragile tiles)
    if (!p1Remote) this.resolveWorldCollisions(this.p1);
    if (!p2Remote) this.resolveWorldCollisions(this.p2);

    // Shoulder boost (踩肩垫脚): falling onto an anchored/stationary teammate launches upward!
    if (!p1Remote) this.checkShoulderBoost(this.p1, this.p2);
    if (!p2Remote) this.checkShoulderBoost(this.p2, this.p1);

    // Mist soft catch / rescue
    if (!p1Remote) this.handleMistRecovery(this.p1, this.p2);
    if (!p2Remote) this.handleMistRecovery(this.p2, this.p1);

    this.clampHorizontal(this.p1);
    this.clampHorizontal(this.p2);

    this.updateRopeVerlet(dt);
    this.updateOrbsAndSwitches(dt, isAuthority);
    this.updateStars(dt, isAuthority);

    for (const p of [this.p1, this.p2]) {
      p.squashX += (1 - p.squashX) * Math.min(1, dt * 16);
      p.squashY += (1 - p.squashY) * Math.min(1, dt * 16);
      p.anchorGlow += ((p.anchored ? 1 : 0) - p.anchorGlow) * Math.min(1, dt * 12);
      p.rescueFlash = Math.max(0, p.rescueFlash - dt * 1.9);
      const targetLean = Math.max(-0.24, Math.min(0.24, p.vx / 1150));
      p.lean += (targetLean - p.lean) * Math.min(1, dt * 12);
    }
  }

  private integratePlayer(p: TxPlayer, input: TxInput, dt: number): void {
    const prevAnchor = p.anchored;
    p.anchored = input.anchor && (p.grounded || p.coyoteTimer > 0.02);
    if (p.anchored !== prevAnchor) {
      this.sfx.onAnchor(p.anchored);
      if (p.anchored) {
        p.squashX = 1.24;
        p.squashY = 0.78;
        this.spawnDustBurst(p.x, p.y, p.colorPrimary, 6);
      }
    }

    if (p.grounded) p.coyoteTimer = COYOTE_TIME;
    else p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);

    if (input.jumpPressed) p.jumpBufferTimer = JUMP_BUFFER;
    else p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);

    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (dir !== 0) p.facing = dir > 0 ? 1 : -1;

    if (p.anchored) {
      p.vx *= Math.pow(0.002, dt);
      if (Math.abs(p.vx) < 2) p.vx = 0;
    } else if (p.grounded) {
      const accel = dir !== 0 ? GROUND_ACCEL : GROUND_FRICTION;
      const target = dir * MOVE_SPEED;
      if (p.vx < target) p.vx = Math.min(target, p.vx + accel * dt);
      else if (p.vx > target) p.vx = Math.max(target, p.vx - accel * dt);
    } else {
      if (dir !== 0) {
        p.vx += dir * AIR_ACCEL * dt;
        const maxAir = p.dangling ? 415 : 350;
        if (Math.abs(p.vx) > maxAir) {
          p.vx += (Math.sign(p.vx) * maxAir - p.vx) * Math.min(1, dt * 8);
        }
      } else {
        p.vx *= Math.max(0, 1 - (AIR_DRAG / 1000) * dt);
      }
    }

    if (p.jumpBufferTimer > 0 && p.coyoteTimer > 0) {
      p.vy = JUMP_VEL;
      p.grounded = false;
      p.anchored = false;
      p.coyoteTimer = 0;
      p.jumpBufferTimer = 0;
      p.squashX = 0.78;
      p.squashY = 1.28;
      if (Math.abs(p.vx) > 220) p.vx *= 1.07;
      this.sfx.onJump(p.id === 'p2', false);
      this.spawnDustBurst(p.x, p.y, p.colorPrimary, 7);
    }

    if (!input.jumpHeld && p.vy < -175) {
      p.vy += GRAVITY * 0.92 * dt;
    }

    p.vy += GRAVITY * dt;
    if (p.vy > 880) p.vy = 880;

    if (p.grounded && Math.abs(p.vx) > 18 && !p.anchored) {
      p.runPhase += dt * Math.abs(p.vx) * 0.048;
    } else if (!p.grounded) {
      p.runPhase += dt * 4.5;
    }

    p.x += p.vx * dt;
    p.y += p.vy * dt;
  }

  private solveRopeCoupling(
    dt: number,
    in1: TxInput,
    in2: TxInput,
    p1Remote: boolean,
    p2Remote: boolean
  ): void {
    const p1 = this.p1;
    const p2 = this.p2;
    const ax = p1.x;
    const ay = p1.y - HARNESS_OFFSET_Y;
    const bx = p2.x;
    const by = p2.y - HARNESS_OFFSET_Y;
    const dx = bx - ax;
    const dy = by - ay;
    const dist = Math.hypot(dx, dy) || 0.0001;
    const nx = dx / dist;
    const ny = dy / dist;

    this.rope.distance = dist;
    const wasTaut = this.rope.taut;
    this.rope.taut = dist >= TX_ROPE_TENSION_START;
    this.rope.tension = Math.max(0, Math.min(1, (dist - TX_ROPE_FREE_LENGTH) / 170));
    this.rope.pulsePhase += dt * (2.6 + this.rope.tension * 7.2);

    p1.dangling =
      !p1.grounded &&
      !p1.inUpdraft &&
      dist > TX_ROPE_TENSION_START * 0.92 &&
      (p2.grounded || p2.anchored) &&
      p1.y > 495;
    p2.dangling =
      !p2.grounded &&
      !p2.inUpdraft &&
      dist > TX_ROPE_TENSION_START * 0.92 &&
      (p1.grounded || p1.anchored) &&
      p2.y > 495;

    if (this.rope.taut && !wasTaut && this.time - this.rope.lastTwangTime > 0.28) {
      this.rope.lastTwangTime = this.time;
      this.sfx.onRopeTwang(Math.max(0.35, this.rope.tension));
      this.spawnSparkBurst((ax + bx) * 0.5, (ay + by) * 0.5, '#ffe69c', 5);
    }

    const invM1 = p1Remote ? 0 : p1.anchored ? 0.04 : p1.grounded ? 0.42 : 0.72;
    const invM2 = p2Remote ? 0 : p2.anchored ? 0.04 : p2.grounded ? 0.42 : 0.72;
    const sumInv = invM1 + invM2;
    if (sumInv <= 0) return;

    if (dist > TX_ROPE_TENSION_START) {
      const stretch = dist - TX_ROPE_TENSION_START;
      const k = 28 + stretch * 0.22;
      const pullAccel = stretch * k;

      const rvx = p2.vx - p1.vx;
      const rvy = p2.vy - p1.vy;
      const relAlong = rvx * nx + rvy * ny;
      const damping = relAlong > 0 ? relAlong * 7.5 : relAlong * 2.1;

      const impulse = (pullAccel + damping) * dt;
      const w1 = invM1 / sumInv;
      const w2 = invM2 / sumInv;

      // Kite synergy: when a player floats inside an updraft while partner anchors,
      // soften downward vertical tether pull so they hover effortlessly like a kite!
      const p1KiteLift = p1.isKiting && ny > 0 ? 0.2 : 1.0;
      const p2KiteLift = p2.isKiting && ny < 0 ? 0.2 : 1.0;

      p1.vx += nx * impulse * w1;
      p1.vy += ny * impulse * w1 * p1KiteLift;
      p2.vx -= nx * impulse * w2;
      p2.vy -= ny * impulse * w2 * p2KiteLift;

      if (dist > TX_ROPE_MAX_STRETCH) {
        const excess = dist - TX_ROPE_MAX_STRETCH;
        p1.x += nx * excess * w1;
        p1.y += ny * excess * w1 * p1KiteLift;
        p2.x -= nx * excess * w2;
        p2.y -= ny * excess * w2 * p2KiteLift;
      }

      if (Math.random() < 0.14 + this.rope.tension * 0.2) {
        const t = Math.random();
        this.particles.push({
          x: ax + dx * t,
          y: ay + dy * t,
          vx: (Math.random() - 0.5) * 38,
          vy: -18 - Math.random() * 42,
          r: 1.5 + Math.random() * 2,
          life: 0.34,
          maxLife: 0.34,
          color: t < 0.5 ? '#ffd984' : '#7ef3d1',
          alpha: 0.9,
          gravity: -20,
          additive: true,
        });
      }
    }

    const reelFromP1 = p1.anchored && !p2Remote && (in1.left || in1.right || p2.dangling);
    const reelFromP2 = p2.anchored && !p1Remote && (in2.left || in2.right || p1.dangling);

    if (reelFromP1 && dist > 64) {
      const pullDirX = (in1.right ? 1 : 0) - (in1.left ? 1 : 0);
      const manualBoost = pullDirX !== 0 && Math.sign(pullDirX) !== Math.sign(dx) ? 1.55 : pullDirX !== 0 ? 1.2 : 0.78;
      const force = 860 * manualBoost;
      p2.vx -= nx * force * dt;
      p2.vy -= ny * force * dt;
      if (p2.y > p1.y + 8) p2.vy -= 490 * manualBoost * dt;
      if (Math.random() < 0.22) this.spawnSparkBurst(p1.x, p1.y - 16, '#ffd27a', 1);
    }

    if (reelFromP2 && dist > 64) {
      const pullDirX = (in2.right ? 1 : 0) - (in2.left ? 1 : 0);
      const manualBoost = pullDirX !== 0 && Math.sign(pullDirX) !== Math.sign(-dx) ? 1.55 : pullDirX !== 0 ? 1.2 : 0.78;
      const force = 860 * manualBoost;
      p1.vx += nx * force * dt;
      p1.vy += ny * force * dt;
      if (p1.y > p2.y + 8) p1.vy -= 490 * manualBoost * dt;
      if (Math.random() < 0.22) this.spawnSparkBurst(p2.x, p2.y - 16, '#84f7d8', 1);
    }
  }

  private getSolidRects(): Array<{ x: number; y: number; w: number; h: number; safeSave: boolean; tile?: TxFragileTile; isDoor?: boolean }> {
    const rects: Array<{ x: number; y: number; w: number; h: number; safeSave: boolean; tile?: TxFragileTile; isDoor?: boolean }> = [];
    for (const p of this.level.platforms) {
      rects.push({ x: p.x, y: p.y, w: p.w, h: p.h, safeSave: true });
    }
    for (const g of this.gates) {
      if (g.kind === 'bridge' && g.openAnim > 0.55) {
        rects.push({ x: g.x, y: g.y, w: g.w, h: g.h, safeSave: false });
      }
    }
    for (const rd of this.relayDoors) {
      // Only block once door is lower than ~72% open so players can walk freely underneath
      if (rd.openAnim < 0.72) {
        const curY = rd.y - rd.openAnim * rd.liftHeight;
        rects.push({ x: rd.x, y: curY, w: rd.w, h: rd.h, safeSave: false, isDoor: true });
      }
    }
    for (const ft of this.fragileTiles) {
      if (ft.state !== 'broken') {
        rects.push({ x: ft.x, y: ft.y, w: ft.w, h: ft.h, safeSave: false, tile: ft });
      }
    }
    return rects;
  }

  private resolveWorldCollisions(p: TxPlayer): void {
    const wasGrounded = p.grounded;
    const prevVy = p.vy;
    const prevX = p.x;
    const halfW = p.w * 0.5;
    p.grounded = false;

    const solids = this.getSolidRects();
    for (const plat of solids) {
      const withinX = p.x + halfW > plat.x + 2 && p.x - halfW < plat.x + plat.w - 2;
      if (!withinX) continue;

      const prevBottom = p.y - p.vy * SUBSTEP_DT;

      if (p.vy >= 0 && prevBottom <= plat.y + 18 && p.y >= plat.y) {
        p.y = plat.y;
        p.vy = 0;
        p.grounded = true;
        if (plat.tile && plat.tile.state === 'solid') {
          plat.tile.state = 'shaking';
          plat.tile.timer = 0.8;
          this.sfx.onTileCrack();
          this.showEmote(p, '⚠️', 0.7);
        }
        if (plat.safeSave && p.x > plat.x + 18 && p.x < plat.x + plat.w - 18) {
          p.lastSafeX = p.x;
          p.lastSafeY = plat.y;
        }
        if (!wasGrounded && prevVy > 110) {
          const intensity = Math.min(1, prevVy / 680);
          p.squashX = 1 + intensity * 0.28;
          p.squashY = 1 - intensity * 0.25;
          this.sfx.onLand(intensity);
          this.spawnDustBurst(p.x, p.y, '#c8bfa4', 4 + Math.round(intensity * 5));
        }
        if ((p.dangling || p.inMist) && this.rescueCooldown <= 0) {
          this.triggerRescueCelebration(p);
        }
        p.inMist = false;
        continue;
      }

      if (p.y > plat.y && p.y <= plat.y + 14 && p.vy > -120) {
        p.y = plat.y;
        p.vy = Math.min(p.vy, 0);
        p.grounded = true;
        if (plat.tile && plat.tile.state === 'solid') {
          plat.tile.state = 'shaking';
          plat.tile.timer = 0.8;
          this.sfx.onTileCrack();
        }
        continue;
      }

      if (plat.h > 26 && p.y > plat.y + 16 && p.y - p.h < plat.y + plat.h) {
        if (plat.isDoor && p.y - p.h > plat.y + plat.h - 26) {
          // Gentle safety nudge if a closing relay door touches top of head
          const doorMid = plat.x + plat.w * 0.5;
          p.x = p.x < doorMid ? plat.x - halfW : plat.x + plat.w + halfW;
          continue;
        }
        const distLeft = Math.abs(p.x + halfW - plat.x);
        const distRight = Math.abs(p.x - halfW - (plat.x + plat.w));
        if (distLeft < distRight && prevX <= plat.x + halfW) {
          p.x = plat.x - halfW;
          if (p.vx > 0) p.vx = 0;
        } else {
          p.x = plat.x + plat.w + halfW;
          if (p.vx < 0) p.vx = 0;
        }
      }
    }

    // Seesaw surface collision
    for (const ss of this.seesaws) {
      const dx = p.x - ss.pivotX;
      if (Math.abs(dx) > ss.halfLen + 8) continue;
      const surfaceY = ss.pivotY + Math.sin(ss.angle) * dx - ss.thickness * 0.5;
      const prevBottom = p.y - p.vy * SUBSTEP_DT;
      if (p.vy >= -40 && prevBottom <= surfaceY + 20 && p.y >= surfaceY - 4 && p.y <= surfaceY + 26) {
        p.y = surfaceY;
        if (p.vy > 180) {
          // Dropping heavily onto one side slams the seesaw down & launches partner on opposite end!
          const impactTorque = (dx / ss.halfLen) * Math.min(1.4, p.vy / 420);
          ss.angVel += impactTorque * 5.6;
          this.triggerSeesawLaunch(ss, p);
        }
        p.vy = 0;
        p.grounded = true;
      }
    }
  }

  private checkShoulderBoost(jumper: TxPlayer, base: TxPlayer): void {
    if (jumper.shoulderCooldown > 0) return;
    if (!base.grounded) return;
    // Teammate must be mostly still or anchored to act as a reliable stepping stone
    if (!base.anchored && Math.abs(base.vx) > 55) return;

    const headTop = base.y - base.h + 4;
    const withinX = Math.abs(jumper.x - base.x) < 34;
    const fallingOntoHead = jumper.vy >= 40 && jumper.y >= headTop - 10 && jumper.y <= headTop + 26;

    if (withinX && fallingOntoHead) {
      jumper.y = headTop - 2;
      jumper.vy = SHOULDER_BOOST_VEL;
      jumper.grounded = false;
      jumper.coyoteTimer = 0;
      jumper.shoulderCooldown = 0.32;
      jumper.squashX = 0.72;
      jumper.squashY = 1.38;

      base.squashX = 1.34;
      base.squashY = 0.68;

      this.stats.shoulderBoosts += 1;
      this.hitstop = 0.025;
      this.shake = Math.max(this.shake, 3.2);
      this.sfx.onJump(jumper.id === 'p2', true);
      this.showEmote(jumper, '⬆️', 0.9);
      this.showEmote(base, '🤝', 0.9);
      this.spawnSparkBurst(base.x, headTop, '#ffe59c', 12);
    }
  }

  private triggerSeesawLaunch(ss: TxSeesaw, slammer: TxPlayer): void {
    if (ss.launchCooldown > 0) return;
    const partner = slammer.id === 'p1' ? this.p2 : this.p1;
    const sDx = slammer.x - ss.pivotX;
    const pDx = partner.x - ss.pivotX;
    // Partner must be on the opposite half of the seesaw
    if (Math.abs(sDx) < 28 || Math.abs(pDx) < 24 || Math.sign(sDx) === Math.sign(pDx)) return;
    const surfaceY = ss.pivotY + Math.sin(ss.angle) * pDx - ss.thickness * 0.5;
    if (Math.abs(partner.y - surfaceY) > 42) return;

    partner.vy = SEESAW_LAUNCH_VEL;
    partner.vx += Math.sign(pDx) * 145;
    partner.grounded = false;
    partner.anchored = false;
    partner.squashX = 0.72;
    partner.squashY = 1.4;
    ss.launchCooldown = 0.5;
    this.shake = Math.max(this.shake, 5.2);
    this.sfx.onSeesawLaunch();
    this.showEmote(partner, '🚀', 1.1);
    this.spawnSparkBurst(partner.x, partner.y, '#ffd87c', 14);
  }

  private updateFragileTiles(dt: number): void {
    for (const ft of this.fragileTiles) {
      if (ft.state === 'shaking') {
        ft.timer -= dt;
        ft.shakePhase += dt * 48;
        if (ft.timer <= 0) {
          ft.state = 'broken';
          ft.timer = 3.0;
          this.sfx.onTileBreak();
          this.spawnDustBurst(ft.x + ft.w * 0.5, ft.y + ft.h * 0.5, '#b8ab92', 14, true);
          this.onWorldEvent?.({ kind: 'tile_break', id: ft.id });
        }
      } else if (ft.state === 'broken') {
        ft.timer -= dt;
        if (ft.timer <= 0) {
          ft.state = 'solid';
          ft.timer = 0;
          this.spawnSparkBurst(ft.x + ft.w * 0.5, ft.y + ft.h * 0.5, '#e8dfb8', 6);
        }
      }
    }
  }

  private updatePlatesAndGates(dt: number): void {
    for (const pl of this.plates) {
      const wasPressed = pl.pressed;
      const p1On =
        this.p1.grounded &&
        Math.abs(this.p1.y - pl.y) < 10 &&
        this.p1.x >= pl.x - 10 &&
        this.p1.x <= pl.x + pl.w + 10;
      const p2On =
        this.p2.grounded &&
        Math.abs(this.p2.y - pl.y) < 10 &&
        this.p2.x >= pl.x - 10 &&
        this.p2.x <= pl.x + pl.w + 10;
      pl.pressed = p1On || p2On;
      pl.pressAnim += ((pl.pressed ? 1 : 0) - pl.pressAnim) * Math.min(1, dt * 16);
      if (pl.pressed !== wasPressed) {
        this.sfx.onPlateToggle(pl.pressed);
        if (pl.pressed) {
          this.spawnSparkBurst(pl.x + pl.w * 0.5, pl.y - 4, pl.color === 'jade' ? '#7ff7d4' : '#ffd26b', 6);
        }
      }
    }

    for (const g of this.gates) {
      const wasOpen = g.open;
      const linkedPlates = this.plates.filter((pl) => g.requiredPlateIds.includes(pl.id));
      const linkedSwitches = this.switches.filter((sw) => g.requiredSwitchIds.includes(sw.id));

      const conditionsMet =
        g.mode === 'all'
          ? linkedPlates.every((pl) => pl.pressed) && linkedSwitches.every((sw) => sw.activated)
          : linkedPlates.some((pl) => pl.pressed) || linkedSwitches.some((sw) => sw.activated);

      if (conditionsMet) {
        g.open = true;
      } else if (!g.latch) {
        g.open = false;
      }

      if (g.open && !wasOpen) {
        this.sfx.onGateOpen();
        this.shake = Math.max(this.shake, 4.0);
        this.spawnSparkBurst(g.x + g.w * 0.5, g.y, '#ffe696', 14);
      }

      g.openAnim += ((g.open ? 1 : 0) - g.openAnim) * Math.min(1, dt * 4.5);
    }
  }

  private updateUpdrafts(dt: number): void {
    for (const u of this.updrafts) {
      if (!u.cyclePeriod || u.cyclePeriod <= 0) {
        u.active = true;
      } else {
        const offset = u.phaseOffset ?? 0;
        const phase = (((this.time + offset) % u.cyclePeriod) + u.cyclePeriod) % u.cyclePeriod;
        const ratio = u.activeRatio ?? 0.72;
        u.active = phase < u.cyclePeriod * ratio;
      }
      const target = u.active ? 1 : 0;
      u.intensity += (target - u.intensity) * Math.min(1, dt * (u.active ? 5.5 : 3.5));
    }
  }

  private applyUpdrafts(p: TxPlayer, partner: TxPlayer, dt: number): void {
    let activeLift = 0;
    const bodyCy = p.y - p.h * 0.5;
    for (const u of this.updrafts) {
      if (u.intensity <= 0.12) continue;
      const inX = p.x + p.w * 0.4 > u.x && p.x - p.w * 0.4 < u.x + u.w;
      const inY = bodyCy >= u.y && bodyCy <= u.y + u.h;
      if (inX && inY) {
        activeLift = Math.max(activeLift, u.strength * u.intensity);
      }
    }

    p.inUpdraft = activeLift > 0;
    p.isKiting = p.inUpdraft && !p.grounded && partner.anchored;

    if (!p.inUpdraft) return;

    // Buoyant upward lift against gravity
    p.vy -= activeLift * dt;

    // Slight horizontal air damping inside the golden mist column (still easily steerable)
    p.vx *= Math.max(0, 1 - 0.92 * dt);

    if (p.isKiting) {
      // Kite cooperative hover: stabilizes vertical velocity near mid-air so teammate can grab high stars
      if (p.vy > -35) {
        p.vy -= 260 * dt;
      }
      p.vy *= Math.pow(0.42, dt);
      if (Math.random() < 0.08) {
        this.particles.push({
          x: p.x + (Math.random() - 0.5) * 26,
          y: p.y - 6,
          vx: (Math.random() - 0.5) * 22,
          vy: -60 - Math.random() * 55,
          r: 2 + Math.random() * 1.8,
          life: 0.42,
          maxLife: 0.42,
          color: '#fff0a8',
          alpha: 0.85,
          gravity: -40,
          additive: true,
        });
      }
    }

    // Smooth terminal upward float cap so players rise gracefully instead of rocketing out of view
    const maxRise = p.isKiting ? -235 : -275;
    if (p.vy < maxRise) {
      p.vy += (maxRise - p.vy) * Math.min(1, dt * 6);
    }

    // Occasional golden mist trail while buoyed upward
    if (!p.grounded && Math.random() < 0.05) {
      this.particles.push({
        x: p.x + (Math.random() - 0.5) * 22,
        y: p.y - Math.random() * 24,
        vx: (Math.random() - 0.5) * 18,
        vy: -85 - Math.random() * 65,
        r: 1.6 + Math.random() * 1.8,
        life: 0.36,
        maxLife: 0.36,
        color: '#ffe594',
        alpha: 0.72,
        gravity: -50,
        additive: true,
      });
    }
  }

  private updateRelayDoors(dt: number): void {
    for (const rd of this.relayDoors) {
      let anyPressed = false;
      for (const pad of rd.pads) {
        const was = pad.pressed;
        const p1On =
          this.p1.grounded &&
          Math.abs(this.p1.y - pad.y) < 12 &&
          this.p1.x >= pad.x - 12 &&
          this.p1.x <= pad.x + pad.w + 12;
        const p2On =
          this.p2.grounded &&
          Math.abs(this.p2.y - pad.y) < 12 &&
          this.p2.x >= pad.x - 12 &&
          this.p2.x <= pad.x + pad.w + 12;
        pad.pressed = p1On || p2On;
        pad.pressAnim += ((pad.pressed ? 1 : 0) - pad.pressAnim) * Math.min(1, dt * 16);
        if (pad.pressed !== was) {
          this.sfx.onPlateToggle(pad.pressed);
          if (pad.pressed) {
            this.spawnSparkBurst(
              pad.x + pad.w * 0.5,
              pad.y - 6,
              rd.color === 'jade' ? '#7ff7d4' : '#ffd26b',
              7
            );
          }
        }
        if (pad.pressed) anyPressed = true;
      }

      const wasOpen = rd.open;
      rd.anyPressed = anyPressed;
      if (anyPressed) {
        rd.graceTimer = rd.graceDelay;
        rd.open = true;
      } else if (rd.graceTimer > 0) {
        rd.graceTimer = Math.max(0, rd.graceTimer - dt);
        rd.open = true;
      } else {
        rd.open = false;
      }

      if (rd.open && !wasOpen) {
        this.sfx.onGateOpen();
        this.shake = Math.max(this.shake, 2.8);
        this.spawnSparkBurst(rd.x + rd.w * 0.5, rd.y + rd.h * 0.5, '#ffe696', 10);
      }

      // Smooth lift upward (~4.2/s), gentle slow descent (~1.25/s) after 2.0s grace delay
      const target = rd.open ? 1 : 0;
      const rate = rd.open ? 4.2 : 1.25;
      if (rd.openAnim < target) {
        rd.openAnim = Math.min(target, rd.openAnim + rate * dt);
      } else if (rd.openAnim > target) {
        rd.openAnim = Math.max(target, rd.openAnim - rate * dt);
      }
    }
  }

  private updateSeesaws(dt: number, _p1Remote: boolean, _p2Remote: boolean): void {
    for (const ss of this.seesaws) {
      ss.launchCooldown = Math.max(0, ss.launchCooldown - dt);
      let torque = -ss.angle * 9.5; // gentle spring return to horizontal
      for (const p of [this.p1, this.p2]) {
        const dx = p.x - ss.pivotX;
        if (Math.abs(dx) <= ss.halfLen + 8) {
          const surfaceY = ss.pivotY + Math.sin(ss.angle) * dx - ss.thickness * 0.5;
          if (Math.abs(p.y - surfaceY) < 16 && p.grounded) {
            torque += (dx / ss.halfLen) * 14.0;
          }
        }
      }
      ss.angVel += torque * dt;
      ss.angVel *= Math.pow(0.06, dt);
      ss.angle += ss.angVel * dt;
      if (ss.angle > ss.maxAngle) {
        ss.angle = ss.maxAngle;
        ss.angVel = Math.min(0, ss.angVel * -0.2);
      } else if (ss.angle < -ss.maxAngle) {
        ss.angle = -ss.maxAngle;
        ss.angVel = Math.max(0, ss.angVel * -0.2);
      }
    }
  }

  private handleMistRecovery(p: TxPlayer, partner: TxPlayer): void {
    if (p.y > this.level.mistY + 24 && !p.grounded) {
      p.inMist = true;
      if (partner.grounded) {
        const dist = Math.hypot(partner.x - p.x, partner.y - p.y);
        if (p.y > this.level.killY - 40 && dist < TX_ROPE_MAX_STRETCH + 45) {
          p.y = this.level.killY - 40;
          p.vy = -320;
          this.showEmote(p, '💦', 0.9);
          this.spawnDustBurst(p.x, this.level.mistY + 28, '#e8eadf', 8);
          this.sfx.onRopeTwang(0.6);
          return;
        }
      }
    }

    if (p.y > this.level.killY + 28) {
      p.x = partner.grounded
        ? Math.max(48, Math.min(this.level.width - 48, partner.x - partner.facing * 38))
        : p.lastSafeX;
      p.y = partner.grounded ? partner.y - 44 : p.lastSafeY - 30;
      p.vx = 0;
      p.vy = -120;
      p.inMist = false;
      p.rescueFlash = 0.85;
      this.showEmote(p, '💦', 1.1);
      this.spawnSparkBurst(p.x, p.y, p.colorPrimary, 14);
      this.sfx.onRescue();
    }
  }

  private triggerRescueCelebration(p: TxPlayer): void {
    this.stats.rescues += 1;
    this.rescueCooldown = 1.4;
    p.rescueFlash = 0.9;
    this.sfx.onRescue();
    this.showEmote(p, '✨', 1.2);
    this.spawnSparkBurst(p.x, p.y - 24, '#ffe28f', 14);
    this.shake = Math.max(this.shake, 4.0);
  }

  private clampHorizontal(p: TxPlayer): void {
    const pad = 22;
    if (p.x < pad) {
      p.x = pad;
      if (p.vx < 0) p.vx = 0;
    } else if (p.x > this.level.width - pad) {
      p.x = this.level.width - pad;
      if (p.vx > 0) p.vx = 0;
    }
  }

  private updateRopeVerlet(dt: number): void {
    const r = this.rope;
    const nodes = r.nodes;
    const n = nodes.length - 1;
    const ax = this.p1.x;
    const ay = this.p1.y - HARNESS_OFFSET_Y;
    const bx = this.p2.x;
    const by = this.p2.y - HARNESS_OFFSET_Y;

    nodes[0].x = ax;
    nodes[0].y = ay;
    nodes[0].px = ax;
    nodes[0].py = ay;
    nodes[n].x = bx;
    nodes[n].y = by;
    nodes[n].px = bx;
    nodes[n].py = by;

    const damping = this.rope.taut ? 0.92 : 0.968;
    const ropeGravity = this.rope.taut ? 180 : 920;

    for (let i = 1; i < n; i++) {
      const node = nodes[i];
      const vx = (node.x - node.px) * damping;
      const vy = (node.y - node.py) * damping;
      node.px = node.x;
      node.py = node.y;
      node.x += vx;
      node.y += vy + ropeGravity * dt * dt;
    }

    const totalLen =
      this.rope.distance < this.rope.tensionStart
        ? Math.max(this.rope.distance * 1.045, this.rope.restLength * 0.96)
        : this.rope.distance * 0.996;
    const segLen = totalLen / this.rope.segmentCount;

    for (let iter = 0; iter < 12; iter++) {
      nodes[0].x = ax;
      nodes[0].y = ay;
      nodes[n].x = bx;
      nodes[n].y = by;

      for (let i = 0; i < n; i++) {
        const a = nodes[i];
        const b = nodes[i + 1];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 0.0001;
        const diff = (d - segLen) / d;
        const ox = dx * diff;
        const oy = dy * diff;

        if (i === 0) {
          b.x -= ox;
          b.y -= oy;
        } else if (i + 1 === n) {
          a.x += ox;
          a.y += oy;
        } else {
          a.x += ox * 0.5;
          a.y += oy * 0.5;
          b.x -= ox * 0.5;
          b.y -= oy * 0.5;
        }
      }

      for (let i = 1; i < n; i++) {
        const node = nodes[i];
        for (const plat of this.level.platforms) {
          if (node.x >= plat.x && node.x <= plat.x + plat.w && node.y > plat.y - 3 && node.y < plat.y + 34) {
            node.y = plat.y - 3;
          }
        }
      }
    }
  }

  private updateOrbsAndSwitches(dt: number, isAuthority: boolean): void {
    const nodes = this.rope.nodes;
    const ropeActive = this.rope.distance >= 95;

    for (const sw of this.switches) {
      sw.hitFlash = Math.max(0, sw.hitFlash - dt * 2.2);
    }

    for (let i = this.orbs.length - 1; i >= 0; i--) {
      const orb = this.orbs[i];
      orb.life -= dt;
      orb.hitCooldown = Math.max(0, orb.hitCooldown - dt);
      orb.glow = Math.max(0, orb.glow - dt * 1.4);

      const grav = orb.kind === 'stone' ? 620 : 340;
      orb.vy += grav * dt;
      orb.x += orb.vx * dt;
      orb.y += orb.vy * dt;
      orb.rotation += orb.vRot * dt;

      if (orb.x < orb.r + 12) {
        orb.x = orb.r + 12;
        orb.vx = Math.abs(orb.vx) * 0.8;
      } else if (orb.x > this.level.width - orb.r - 12) {
        orb.x = this.level.width - orb.r - 12;
        orb.vx = -Math.abs(orb.vx) * 0.8;
      }

      for (const plat of this.level.platforms) {
        if (
          orb.x + orb.r > plat.x &&
          orb.x - orb.r < plat.x + plat.w &&
          orb.y + orb.r >= plat.y &&
          orb.y - orb.r < plat.y + 24 &&
          orb.vy > 0
        ) {
          orb.y = plat.y - orb.r;
          orb.vy = -Math.max(155, orb.vy * 0.56);
          orb.vx *= 0.9;
          this.spawnDustBurst(orb.x, plat.y, '#c9b896', 3);
        }
      }

      // Check airborne switch hit!
      if (isAuthority) {
        for (const sw of this.switches) {
          if (Math.hypot(orb.x - sw.x, orb.y - sw.y) <= orb.r + sw.r + 6) {
            if (!sw.activated) {
              sw.activated = true;
              sw.hitFlash = 1.0;
              if (sw.exitLamp === 'amber') this.lampsLit.amber = true;
              if (sw.exitLamp === 'jade') this.lampsLit.jade = true;
              this.sfx.onSwitchHit();
              this.shake = Math.max(this.shake, 6.0);
              this.spawnSparkBurst(
                sw.x,
                sw.y,
                sw.color === 'jade' ? '#7ef9d6' : sw.color === 'amber' ? '#ffd066' : '#fff0a0',
                22
              );
              this.showEmote(this.p1, '✨', 1.2);
              this.showEmote(this.p2, '✨', 1.2);
              this.onWorldEvent?.({ kind: 'switch', id: sw.id });
            } else {
              sw.hitFlash = 0.6;
            }
            // Gently consume orb on hit for crisp feedback
            orb.life = 0;
            break;
          }
        }
      }

      // Rope slingshot deflection!
      if (ropeActive && orb.hitCooldown <= 0 && orb.life > 0) {
        let bestDist = Infinity;
        let hitX = 0;
        let hitY = 0;
        let segNx = 0;
        let segNy = -1;

        for (let s = 0; s < nodes.length - 1; s++) {
          const a = nodes[s];
          const b = nodes[s + 1];
          const abx = b.x - a.x;
          const aby = b.y - a.y;
          const lenSq = abx * abx + aby * aby || 1;
          const t = Math.max(0, Math.min(1, ((orb.x - a.x) * abx + (orb.y - a.y) * aby) / lenSq));
          const cx = a.x + abx * t;
          const cy = a.y + aby * t;
          const d = Math.hypot(orb.x - cx, orb.y - cy);
          if (d < bestDist) {
            bestDist = d;
            hitX = cx;
            hitY = cy;
            const dSafe = d || 0.001;
            segNx = (orb.x - cx) / dSafe;
            segNy = (orb.y - cy) / dSafe;
          }
        }

        const hitRadius = orb.r + (this.rope.taut ? 13 : 9);
        if (bestDist <= hitRadius) {
          // Generous aim assist toward the closest unlit airborne switch above!
          const unlit = this.switches
            .filter((sw) => !sw.activated && sw.y < hitY)
            .sort((a, b) => Math.hypot(a.x - hitX, a.y - hitY) - Math.hypot(b.x - hitX, b.y - hitY))[0];

          if (unlit && Math.abs(unlit.x - hitX) < 165) {
            const tx = unlit.x - hitX;
            const ty = unlit.y - hitY;
            const dist = Math.hypot(tx, ty) || 1;
            const speed = Math.max(540, Math.min(720, dist * 2.5));
            orb.vx = (tx / dist) * speed;
            orb.vy = Math.min(-480, (ty / dist) * speed - 90);
          } else {
            if (segNy > 0.25) segNy = -Math.abs(segNy);
            const boost = this.rope.taut ? 1.28 : 0.96;
            const launchSpeed = Math.max(460, Math.hypot(orb.vx, orb.vy) * 1.18) * boost;
            orb.vx = segNx * launchSpeed * 0.56 + (Math.random() - 0.5) * 40;
            orb.vy = -Math.max(450, Math.abs(segNy) * launchSpeed + 185);
          }

          orb.y = hitY - hitRadius - 2;
          orb.vRot = (Math.random() - 0.5) * 10;
          orb.bounces += 1;
          orb.hitCooldown = 0.22;
          orb.glow = 1.6;
          this.stats.deflects += 1;

          for (let s = 2; s < nodes.length - 2; s++) {
            const dn = Math.abs(nodes[s].x - hitX);
            if (dn < 85) nodes[s].y += (1 - dn / 85) * 18;
          }

          this.hitstop = 0.026;
          this.shake = Math.max(this.shake, 5.0);
          this.sfx.onOrbBounce(orb.bounces);
          this.spawnSparkBurst(hitX, hitY, orb.color === 'jade' ? '#8affde' : '#ffe59c', 13);
        }
      }

      if (orb.y > this.level.killY + 60 || orb.life <= 0) {
        this.orbs.splice(i, 1);
      }
    }
  }

  private updateStars(dt: number, isAuthority: boolean): void {
    for (const st of this.stars) {
      st.bobPhase += dt * 2.8;
      if (st.collected) {
        st.collectAnim = Math.min(1, st.collectAnim + dt * 3);
        continue;
      }
      if (!isAuthority) continue;
      for (const p of [this.p1, this.p2]) {
        if (Math.hypot(p.x - st.x, p.y - 24 - st.y) < 34) {
          st.collected = true;
          st.collectAnim = 0;
          this.stats.starsCollected += 1;
          this.sfx.onStarCollect(this.stats.starsCollected);
          this.showEmote(p, '⭐', 1.0);
          this.spawnSparkBurst(st.x, st.y, '#ffe57a', 18);
          this.onWorldEvent?.({ kind: 'star', id: st.id, stars: this.stats.starsCollected });
          break;
        }
      }
    }
  }

  private findPlatformUnder(p: TxPlayer): TxPlatform | null {
    for (const plat of this.level.platforms) {
      if (p.x >= plat.x - 10 && p.x <= plat.x + plat.w + 10 && Math.abs(p.y - plat.y) < 12) {
        return plat;
      }
    }
    return null;
  }

  private computeAiInput(me: TxPlayer, partner: TxPlayer, dt: number): TxInput {
    this.aiJumpCooldown = Math.max(0, this.aiJumpCooldown - dt);
    const input = emptyTxInput();
    const myPlat = this.findPlatformUnder(me);
    const partnerPlat = this.findPlatformUnder(partner);

    // 1. Fixed Anchor Mode
    if (this.aiMode === 'anchor') {
      this.aiPhase = 'anchor_support';
      if (me.grounded) {
        input.anchor = true;
        if (!partner.grounded && partner.y > me.y + 12) {
          const safeCenter = myPlat ? myPlat.x + myPlat.w * 0.5 : me.x;
          if (partner.x > me.x && me.x > safeCenter - 22) input.left = true;
          else if (partner.x < me.x && me.x < safeCenter + 22) input.right = true;
        }
      } else if (me.dangling) {
        input.jumpPressed = true;
        input.jumpHeld = true;
      }
      return input;
    }

    // 2. Active Follow Mode
    if (this.aiMode === 'follow') {
      this.aiPhase = 'follow_jump';
      const targetX = partner.x - partner.facing * 66;
      const dx = targetX - me.x;
      if (dx > 14) input.right = true;
      else if (dx < -14) input.left = true;
      if (me.grounded && myPlat && this.aiJumpCooldown <= 0) {
        const atRightEdge = input.right && me.x > myPlat.x + myPlat.w - 30;
        const atLeftEdge = input.left && me.x < myPlat.x + 30;
        const partnerJumped = !partner.grounded && partner.vy < -150 && Math.abs(partner.x - me.x) < 250;
        if (atRightEdge || atLeftEdge || partnerJumped || partner.y < me.y - 54) {
          input.jumpPressed = true;
          input.jumpHeld = true;
          this.aiJumpCooldown = 0.28;
        }
      } else if (!me.grounded && me.vy < 0) {
        input.jumpHeld = true;
      }
      return input;
    }

    // 3. Smart Co-op State Machine
    // (a) Rescue Pull if partner is falling/dangling into mist
    if (!partner.grounded && (partner.inMist || partner.dangling || partner.y > this.level.mistY - 58) && me.grounded) {
      this.aiPhase = 'rescue_pull';
      input.anchor = true;
      if (myPlat) {
        const innerX = partner.x > me.x ? myPlat.x + 28 : myPlat.x + myPlat.w - 28;
        if (partner.x > me.x && me.x > innerX) input.left = true;
        else if (partner.x < me.x && me.x < innerX) input.right = true;
      } else if (partner.x > me.x) input.left = true;
      else input.right = true;
      return input;
    }

    // (b) Shoulder boost cooperation: walk to standX and crouch-anchor when partner is near high ledge
    if (this.level.shoulderHintZones && !this.stats.won) {
      for (const z of this.level.shoulderHintZones) {
        const partnerNeedsBoost = partner.y > z.targetY + 50 && Math.abs(partner.x - z.standX) < 180;
        const meOnBase = Math.abs(me.y - z.standY) < 16;
        if (partnerNeedsBoost && meOnBase) {
          this.aiPhase = 'shoulder_wait';
          const dx = z.standX - me.x;
          if (Math.abs(dx) > 12) {
            if (dx > 0) input.right = true;
            else input.left = true;
          } else {
            input.anchor = true;
          }
          return input;
        }
      }
    }

    // (c) Pressure plate holding: if partner reached upper deck or plate is unpressed nearby
    const unpressedPlate = this.plates.find((pl) => !pl.pressed && Math.abs(pl.y - me.y) < 18);
    if (unpressedPlate && this.gates.some((g) => !g.open && g.requiredPlateIds.includes(unpressedPlate.id))) {
      this.aiPhase = 'plate_hold';
      const targetX = unpressedPlate.x + unpressedPlate.w * 0.5;
      const dx = targetX - me.x;
      if (Math.abs(dx) > 14) {
        if (dx > 0) input.right = true;
        else input.left = true;
      } else {
        input.anchor = true;
      }
      return input;
    }

    // (c2) Relay door cooperation: hold outside stone drum pad while partner crosses through,
    // then release once partner reaches the far side (AI walks through during the 2.0s grace delay).
    for (const rd of this.relayDoors) {
      const doorCenterX = rd.x + rd.w * 0.5;
      const leftPad = rd.pads.find((p) => p.side === 'left') ?? rd.pads[0];
      const rightPad = rd.pads.find((p) => p.side === 'right') ?? rd.pads[1];
      const sameElevation = Math.abs(me.y - leftPad.y) < 18 && Math.abs(partner.y - leftPad.y) < 88;
      if (!sameElevation) continue;

      const meOnLeft = me.x < doorCenterX;
      if (meOnLeft) {
        // Partner approaching/crossing left -> right, hasn't arrived past rightPad yet
        const partnerCrossing =
          partner.x > leftPad.x - 90 &&
          partner.x < rightPad.x + rightPad.w * 0.5 &&
          (partner.x > me.x - 36 || rd.open || partner.vx > 20);
        const closeToDoor = Math.abs(me.x - (leftPad.x + leftPad.w * 0.5)) < 170;
        if (partnerCrossing && closeToDoor) {
          this.aiPhase = 'relay_hold';
          const tx = leftPad.x + leftPad.w * 0.5;
          const dx = tx - me.x;
          if (Math.abs(dx) > 12) {
            if (dx > 0) input.right = true;
            else input.left = true;
          } else {
            input.anchor = true;
          }
          return input;
        }
      } else {
        // Mirror: partner crossing right -> left, hasn't arrived past leftPad yet
        const partnerCrossing =
          partner.x < rightPad.x + rightPad.w + 90 &&
          partner.x > leftPad.x + leftPad.w * 0.5 &&
          (partner.x < me.x + 36 || rd.open || partner.vx < -20);
        const closeToDoor = Math.abs(me.x - (rightPad.x + rightPad.w * 0.5)) < 170;
        if (partnerCrossing && closeToDoor) {
          this.aiPhase = 'relay_hold';
          const tx = rightPad.x + rightPad.w * 0.5;
          const dx = tx - me.x;
          if (Math.abs(dx) > 12) {
            if (dx > 0) input.right = true;
            else input.left = true;
          } else {
            input.anchor = true;
          }
          return input;
        }
      }
    }

    // (d) Orb string cooperation: spread rope horizontally under falling orb
    const activeOrb = this.orbs.find((o) => o.y < 430 && o.vy > 0);
    if (activeOrb && this.switches.some((sw) => !sw.activated) && me.grounded && Math.abs(partner.x - activeOrb.x) < 220) {
      this.aiPhase = 'orb_string';
      const targetX = activeOrb.x + (activeOrb.x >= partner.x ? 115 : -115);
      const safeMin = myPlat ? myPlat.x + 28 : 40;
      const safeMax = myPlat ? myPlat.x + myPlat.w - 28 : this.level.width - 40;
      const clamped = Math.max(safeMin, Math.min(safeMax, targetX));
      const dx = clamped - me.x;
      if (dx > 16) input.right = true;
      else if (dx < -16) input.left = true;
      else input.anchor = true;
      return input;
    }

    // (e) Auto-anchor fulcrum while partner is kiting in an updraft, swinging, or airborne far away
    if (
      !partner.grounded &&
      me.grounded &&
      myPlat !== null &&
      (partner.inUpdraft || this.rope.distance > TX_ROPE_FREE_LENGTH * 0.9 || partner.y < me.y - 36)
    ) {
      this.aiPhase = 'anchor_support';
      input.anchor = true;
      if (this.rope.taut && !partner.inUpdraft) {
        if (partner.x > me.x) input.left = true;
        else input.right = true;
      }
      return input;
    }

    // (f) Safe Escort
    this.aiPhase = 'escort';
    let targetX = partner.x - partner.facing * 88;
    if (partner.onGoal || Math.hypot(partner.x - this.level.stele.x, partner.y - this.level.stele.y) < 110) {
      targetX = this.level.stele.x + 22;
    }

    const partnerOnOtherPlatform =
      partnerPlat !== null && myPlat !== null && partnerPlat.id !== myPlat.id;

    if (me.grounded && myPlat && !partnerOnOtherPlatform && !partner.anchored) {
      targetX = Math.max(myPlat.x + 28, Math.min(myPlat.x + myPlat.w - 28, targetX));
    }

    const dx = targetX - me.x;
    if (dx > 16) input.right = true;
    else if (dx < -16) input.left = true;

    let shouldJump = false;
    if (me.grounded && myPlat && this.aiJumpCooldown <= 0) {
      const atRightEdge = input.right && me.x > myPlat.x + myPlat.w - 32;
      const atLeftEdge = input.left && me.x < myPlat.x + 32;
      if (partnerOnOtherPlatform && (atRightEdge || atLeftEdge)) shouldJump = true;
      else if (partner.anchored && Math.abs(partner.x - me.x) > 84 && (atRightEdge || atLeftEdge)) shouldJump = true;
      else if (partnerPlat && partnerPlat.id === myPlat.id && partner.y < me.y - 62) shouldJump = true;
      else if (me.dangling) shouldJump = true;
    }
    if (shouldJump) {
      input.jumpPressed = true;
      input.jumpHeld = true;
      this.aiJumpCooldown = 0.28;
    } else if (!me.grounded && me.vy < 0) {
      input.jumpHeld = true;
    }
    return input;
  }

  private checkVictory(): void {
    const s = this.level.stele;
    const lampsReady = !s.requiresLamps || (this.lampsLit.amber && this.lampsLit.jade);
    const p1In = Math.hypot(this.p1.x - s.x, this.p1.y - s.y) < s.radius && this.p1.grounded;
    const p2In = Math.hypot(this.p2.x - s.x, this.p2.y - s.y) < s.radius && this.p2.grounded;
    this.p1.onGoal = p1In;
    this.p2.onGoal = p2In;

    if (p1In && p2In && lampsReady && !this.stats.won) {
      this.stats.won = true;
      this.stats.winTimer = 0;
      this.sfx.onVictory();
      this.shake = 7;
      saveTongxinStars(this.level.id, this.stats.starsCollected);
      this.showEmote(this.p1, '🎉', 2.4);
      this.showEmote(this.p2, '🎉', 2.4);
      for (let i = 0; i < 48; i++) {
        const angle = (Math.PI * 2 * i) / 48 + Math.random() * 0.2;
        const speed = 110 + Math.random() * 240;
        this.particles.push({
          x: s.x,
          y: s.y - 60,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 120,
          r: 2.5 + Math.random() * 3.5,
          life: 1.4 + Math.random() * 0.8,
          maxLife: 2.2,
          color: i % 2 === 0 ? '#ffe18f' : '#7ef4d1',
          alpha: 1,
          gravity: 120,
          additive: true,
        });
      }
      this.onWorldEvent?.({ kind: 'victory', stars: this.stats.starsCollected });
    }
  }

  private updateScarf(p: TxPlayer, dt: number): void {
    const anchorX = p.x - p.facing * 5;
    const anchorY = p.y - 31;
    const nodes = p.scarf;
    nodes[0].x = anchorX;
    nodes[0].y = anchorY;

    const wind = Math.sin(this.time * 2.4 + (p.id === 'p1' ? 0 : 1.8)) * 26 - p.facing * 30;
    for (let i = 1; i < nodes.length; i++) {
      const n = nodes[i];
      const vx = (n.x - n.px) * 0.9;
      const vy = (n.y - n.py) * 0.9;
      n.px = n.x;
      n.py = n.y;
      n.x += vx + wind * dt * 0.92;
      n.y += vy + 220 * dt * dt + Math.sin(this.time * 5 + i * 0.9) * 0.35;
    }
    const segLen = 6.2;
    for (let iter = 0; iter < 5; iter++) {
      nodes[0].x = anchorX;
      nodes[0].y = anchorY;
      for (let i = 0; i < nodes.length - 1; i++) {
        const a = nodes[i];
        const b = nodes[i + 1];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy) || 0.001;
        const diff = (d - segLen) / d;
        b.x -= dx * diff;
        b.y -= dy * diff;
      }
    }
  }

  private updateFireflies(dt: number): void {
    for (const f of this.fireflies) {
      f.phase += dt * f.speed;
      f.x = f.baseX + Math.sin(f.phase) * f.ampX;
      f.y = f.baseY + Math.cos(f.phase * 0.78) * f.ampY;
    }
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      pt.vy += pt.gravity * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
    }
  }

  public spawnDustBurst(x: number, y: number, color: string, count: number, square = false): void {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 16,
        y: y - 2,
        vx: (Math.random() - 0.5) * 125,
        vy: -25 - Math.random() * 90,
        r: square ? 3 + Math.random() * 4 : 2 + Math.random() * 3,
        life: 0.4 + Math.random() * 0.3,
        maxLife: 0.7,
        color,
        alpha: 0.8,
        gravity: square ? 420 : 160,
        square,
      });
    }
  }

  public spawnSparkBurst(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 45 + Math.random() * 190;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 35,
        r: 1.8 + Math.random() * 2.6,
        life: 0.32 + Math.random() * 0.34,
        maxLife: 0.66,
        color,
        alpha: 0.95,
        gravity: 120,
        additive: true,
      });
    }
  }

  /** Apply remote authoritative orb snapshot on guest */
  public applyOrbSync(
    orbs: Array<{
      id: number;
      x: number;
      y: number;
      vx: number;
      vy: number;
      r: number;
      kind: 'stone' | 'firefly';
      color: 'amber' | 'jade' | 'gold';
      bounces: number;
      rotation: number;
      vRot: number;
      life: number;
    }>
  ): void {
    this.orbs = orbs.map((item) => {
      const existing = this.orbs.find((o) => o.id === item.id);
      if (existing) {
        return {
          ...existing,
          x: existing.x + (item.x - existing.x) * 0.45,
          y: existing.y + (item.y - existing.y) * 0.45,
          vx: item.vx,
          vy: item.vy,
          bounces: item.bounces,
          rotation: item.rotation,
          vRot: item.vRot,
          life: item.life,
        };
      }
      return { ...item, hitCooldown: 0, glow: 1 };
    });
  }
}
