import type { BadmintonShotType, PartySlot } from './types';
import {
  COURT_HALF_LEN,
  COURT_HALF_WID,
  NET_HEIGHT,
  SHORT_SERVICE_X,
  WALK_MAX_X,
  WALK_MAX_Y,
  WALK_MIN_X,
  ZONE_FRONT_MAX_X,
  ZONE_MID_MAX_X,
  type BadmintonPlayer3D,
  type BadmintonShuttle3D,
} from './badmintonTypes';

/**
 * Pure 3D Badminton Physics & Ballistic Shot Engine (meters & seconds).
 * Strictly decoupled from canvas/UI rendering so the exact same physics can later drive a 3D renderer.
 *
 * Aerodynamics:
 *   a = (0, 0, -G) - DRAG_K * |v| * v
 * Produces the iconic feather shuttlecock trajectory:
 *   blistering initial speed off the strings -> sharp aerodynamic deceleration past the net -> steep vertical drop.
 */
export const SHUTTLE_GRAVITY = 9.65; // m/s^2
export const SHUTTLE_DRAG_K = 0.215; // 1/m (terminal velocity sqrt(9.65/0.215) ≈ 6.70 m/s)
export const PLAYER_GRAVITY = 22.0; // m/s^2 (snappy athletic jump arc)
export const PLAYER_JUMP_VZ = 6.95; // m/s -> peak jump height ~1.10m
export const PLAYER_BASE_SPEED = 5.45; // m/s base footwork speed
export const PLAYER_STAMINA_MAX = 100;

export type BadmintonInputButton = 'light' | 'far' | 'smash';

export interface ShuttleStepResult {
  hitGround: boolean;
  groundX: number;
  groundY: number;
  netCollision: 'none' | 'tape_over' | 'net_block';
  netImpactY: number;
  netImpactDir: 1 | -1;
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Advances a 3D shuttlecock state by dt using semi-implicit quadratic drag integration.
 * Uses substeps <= 1/180s for deterministic trajectory accuracy regardless of display refresh rate.
 */
export function stepShuttlePhysics3D(
  s: { x: number; y: number; z: number; vx: number; vy: number; vz: number; netTouchedThisFlight: boolean },
  dt: number
): ShuttleStepResult {
  const result: ShuttleStepResult = {
    hitGround: false,
    groundX: s.x,
    groundY: s.y,
    netCollision: 'none',
    netImpactY: s.y,
    netImpactDir: s.vx >= 0 ? 1 : -1,
  };
  if (dt <= 0) return result;

  const substeps = Math.max(1, Math.ceil(dt / (1 / 180)));
  const h = dt / substeps;

  for (let i = 0; i < substeps; i++) {
    const prevX = s.x;
    const prevY = s.y;
    const prevZ = s.z;

    const speed = Math.hypot(s.vx, s.vy, s.vz);
    const dragFactor = SHUTTLE_DRAG_K * speed;

    s.vx += -dragFactor * s.vx * h;
    s.vy += -dragFactor * s.vy * h;
    s.vz += (-SHUTTLE_GRAVITY - dragFactor * s.vz) * h;

    s.x += s.vx * h;
    s.y += s.vy * h;
    s.z += s.vz * h;

    // Check crossing the net plane (x = 0)
    if (!s.netTouchedThisFlight && ((prevX < 0 && s.x >= 0) || (prevX > 0 && s.x <= 0))) {
      const denom = s.x - prevX;
      const frac = Math.abs(denom) > 1e-6 ? clamp((0 - prevX) / denom, 0, 1) : 0.5;
      const crossY = prevY + (s.y - prevY) * frac;
      const crossZ = prevZ + (s.z - prevZ) * frac;

      if (Math.abs(crossY) <= COURT_HALF_WID + 0.35) {
        if (crossZ < NET_HEIGHT - 0.08) {
          // Solidly caught in net mesh — falls straight down on hitter's side
          s.netTouchedThisFlight = true;
          const dir: 1 | -1 = prevX < 0 ? 1 : -1;
          s.x = -dir * 0.09;
          s.y = crossY;
          s.z = Math.max(0.15, crossZ);
          s.vx = -dir * 0.85;
          s.vy *= 0.25;
          s.vz = -1.2;
          result.netCollision = 'net_block';
          result.netImpactY = crossY;
          result.netImpactDir = dir;
        } else if (crossZ <= NET_HEIGHT + 0.06) {
          // Net cord tape graze! Elastic tumble & slowdown (classic thrilling net cord)
          s.netTouchedThisFlight = true;
          const dir: 1 | -1 = prevX < 0 ? 1 : -1;
          result.netCollision = 'tape_over';
          result.netImpactY = crossY;
          result.netImpactDir = dir;
          s.z = NET_HEIGHT + 0.06;
          s.vx *= 0.62;
          s.vy *= 0.72;
          // Give gentle upward kick so a tape graze tumbles unpredictably right over the net
          s.vz = Math.max(s.vz * 0.45, 1.35);
        }
      }
    }

    // Check ground impact (z <= 0.04)
    if (s.z <= 0.04) {
      const denom = prevZ - s.z;
      const frac = denom > 1e-5 ? clamp((prevZ - 0.04) / denom, 0, 1) : 1;
      result.hitGround = true;
      result.groundX = prevX + (s.x - prevX) * frac;
      result.groundY = prevY + (s.y - prevY) * frac;
      s.x = result.groundX;
      s.y = result.groundY;
      s.z = 0.04;
      s.vx = 0;
      s.vy = 0;
      s.vz = 0;
      return result;
    }
  }

  return result;
}

export function isPointInSinglesCourt(x: number, y: number, margin = 0.05): boolean {
  return Math.abs(x) <= COURT_HALF_LEN + margin && Math.abs(y) <= COURT_HALF_WID + margin;
}

/**
 * Predicts exact ground landing coordinate by forward-integrating the same quadratic drag physics.
 */
export function predictShuttleLanding3D(shuttle: BadmintonShuttle3D): {
  x: number;
  y: number;
  inBounds: boolean;
  timeLeft: number;
} {
  if (!shuttle.inPlay || shuttle.waitingServe) {
    return {
      x: shuttle.x,
      y: shuttle.y,
      inBounds: isPointInSinglesCourt(shuttle.x, shuttle.y),
      timeLeft: 0,
    };
  }
  const sim = {
    x: shuttle.x,
    y: shuttle.y,
    z: shuttle.z,
    vx: shuttle.vx,
    vy: shuttle.vy,
    vz: shuttle.vz,
    netTouchedThisFlight: shuttle.netTouchedThisFlight,
  };
  const step = 1 / 60;
  let elapsed = 0;
  for (let i = 0; i < 210; i++) {
    elapsed += step;
    const res = stepShuttlePhysics3D(sim, step);
    if (res.hitGround) {
      return {
        x: res.groundX,
        y: res.groundY,
        inBounds: isPointInSinglesCourt(res.groundX, res.groundY),
        timeLeft: elapsed,
      };
    }
  }
  return {
    x: sim.x,
    y: sim.y,
    inBounds: isPointInSinglesCourt(sim.x, sim.y),
    timeLeft: elapsed,
  };
}

/**
 * Determines the smart tactical shot type from player position, airborne state, and button pressed.
 */
export function resolveSmartShotType(
  player: BadmintonPlayer3D,
  btn: BadmintonInputButton,
  isServe: boolean
): BadmintonShotType {
  if (isServe) {
    if (btn === 'light') return 'serve_short';
    if (btn === 'smash') return 'serve_flick';
    return 'serve_high';
  }

  const airborne = player.z > 0.16;
  const distFromNet = Math.abs(player.x);

  if (airborne) {
    if (btn === 'smash') return 'jump_smash';
    if (btn === 'light') return 'jump_slice';
    return 'attack_clear';
  }

  if (btn === 'smash') {
    return 'smash';
  }

  // Front court (网前)
  if (distFromNet < ZONE_FRONT_MAX_X) {
    return btn === 'light' ? 'net_drop' : 'lift';
  }
  // Mid court (中场)
  if (distFromNet <= ZONE_MID_MAX_X) {
    return btn === 'light' ? 'soft_block' : 'drive';
  }
  // Rear court (后场)
  return btn === 'light' ? 'drop' : 'clear';
}

export interface HitReachEvaluation {
  canHit: boolean;
  isLunge: boolean;
  isSweetSpot: boolean;
  quality: number; // 0.5 .. 1.0
  dist3D: number;
}

/**
 * Evaluates whether the player's racket can connect with the shuttle and checks Sweet Spot!
 * Sweet Spot rewards hitting the shuttle cleanly near the body at comfortable striking height.
 */
export function evaluatePlayerHitReach(
  player: BadmintonPlayer3D,
  shuttle: BadmintonShuttle3D,
  btn: BadmintonInputButton
): HitReachEvaluation {
  if (!shuttle.inPlay || shuttle.waitingServe) {
    return { canHit: false, isLunge: false, isSweetSpot: false, quality: 0, dist3D: 99 };
  }
  // Cannot hit the shuttle twice in a row on your own shot
  if (shuttle.lastHitter === player.slot) {
    return { canHit: false, isLunge: false, isSweetSpot: false, quality: 0, dist3D: 99 };
  }
  // Must be on or approaching the player's half of the court (allow slight over-net reach near tape)
  const onMySide = player.slot === 'host' ? shuttle.x <= 0.22 : shuttle.x >= -0.22;
  if (!onMySide) {
    return { canHit: false, isLunge: false, isSweetSpot: false, quality: 0, dist3D: 99 };
  }

  // Racket contact center sits slightly forward and up from feet
  const strikeX = player.x + player.facing * 0.42;
  const strikeY = player.y;
  const strikeZ = player.z + (btn === 'smash' ? 1.82 : 1.38);

  const dx = shuttle.x - strikeX;
  const dy = shuttle.y - strikeY;
  const dz = shuttle.z - strikeZ;

  // Ellipsoidal comfortable striking zone vs stretched lunge zone
  const normNormal = Math.hypot(dx / 1.28, dy / 1.08, dz / 1.25);
  const normLunge = Math.hypot(dx / 1.92, dy / 1.62, dz / 1.52);

  if (normLunge > 1.0 || shuttle.z < 0.08) {
    return { canHit: false, isLunge: false, isSweetSpot: false, quality: 0, dist3D: Math.hypot(dx, dy, dz) };
  }

  const isLunge = normNormal > 1.0;

  // Sweet Spot: shuttle is well-positioned near the upper-side comfort zone, not a desperate low scrape or lunge!
  const idealHeightLo = player.z + (btn === 'light' ? 0.85 : 1.12);
  const idealHeightHi = player.z + 2.55;
  const heightGood = shuttle.z >= idealHeightLo && shuttle.z <= idealHeightHi;
  const spacingGood = Math.hypot(dx / 0.86, dy / 0.72) <= 1.0;
  const staminaOk = player.stamina >= 14;
  const isSweetSpot = !isLunge && heightGood && spacingGood && staminaOk;

  const quality = clamp(1.05 - normNormal * 0.36, 0.52, 1.0);
  return {
    canHit: true,
    isLunge,
    isSweetSpot,
    quality,
    dist3D: Math.hypot(dx, dy, dz),
  };
}

export interface ComputedShotVelocity {
  vx: number;
  vy: number;
  vz: number;
  shotType: BadmintonShotType;
  targetX: number;
  targetY: number;
  isDiagonal: boolean;
}

/**
 * Deterministic 3D ballistic solver under real quadratic air drag!
 * Given start (x0, y0, z0), target landing (tx, ty), and shot flight profile (apex/angle),
 * iteratively solves exact initial (vx, vy, vz) so the shuttle follows real quadratic drag
 * while landing crisply in the intended tactical zone and clearing the net cleanly.
 */
function solveBallisticQuadraticDrag(
  x0: number,
  y0: number,
  z0: number,
  tx: number,
  ty: number,
  launchAngleDeg: number,
  minSpeed: number,
  maxSpeed: number,
  minNetClearance: number
): { vx: number; vy: number; vz: number } {
  const dx = tx - x0;
  const dy = ty - y0;
  const horizDist = Math.max(0.4, Math.hypot(dx, dy));
  const ux = dx / horizDist;
  const uy = dy / horizDist;

  const simulateFor = (speed: number, angleDeg: number) => {
    const rad = (angleDeg * Math.PI) / 180;
    const vh = speed * Math.cos(rad);
    const vz = speed * Math.sin(rad);
    const sim = {
      x: x0,
      y: y0,
      z: z0,
      vx: ux * vh,
      vy: uy * vh,
      vz,
      netTouchedThisFlight: false,
    };
    let netZ = 99;
    let prevX = x0;
    let prevZ = z0;
    const step = 1 / 90;
    for (let i = 0; i < 260; i++) {
      prevX = sim.x;
      prevZ = sim.z;
      const res = stepShuttlePhysics3D(sim, step);
      if ((prevX < 0 && sim.x >= 0) || (prevX > 0 && sim.x <= 0)) {
        const denom = sim.x - prevX;
        const f = Math.abs(denom) > 1e-5 ? clamp(-prevX / denom, 0, 1) : 0.5;
        netZ = prevZ + (sim.z - prevZ) * f;
      }
      if (res.hitGround) {
        const travel = (res.groundX - x0) * ux + (res.groundY - y0) * uy;
        return { travel, netZ, blocked: res.netCollision === 'net_block' };
      }
    }
    const travel = (sim.x - x0) * ux + (sim.y - y0) * uy;
    return { travel, netZ, blocked: false };
  };

  let angle = launchAngleDeg;
  let bestSpeed = (minSpeed + maxSpeed) * 0.5;

  // First ensure angle clears net comfortably (up to 3 gentle angle lifts if starting low)
  for (let attempt = 0; attempt < 4; attempt++) {
    let lo = minSpeed;
    let hi = maxSpeed;
    for (let it = 0; it < 10; it++) {
      const mid = (lo + hi) * 0.5;
      const probe = simulateFor(mid, angle);
      if (probe.blocked || probe.travel < horizDist) {
        lo = mid;
      } else {
        hi = mid;
      }
    }
    bestSpeed = (lo + hi) * 0.5;
    const check = simulateFor(bestSpeed, angle);
    if (!check.blocked && check.netZ >= NET_HEIGHT + minNetClearance) {
      break;
    }
    angle = Math.min(68, angle + 6.5);
  }

  const rad = (angle * Math.PI) / 180;
  const vh = bestSpeed * Math.cos(rad);
  return {
    vx: ux * vh,
    vy: uy * vh,
    vz: bestSpeed * Math.sin(rad),
  };
}

/**
 * Computes the complete tactical 3D launch velocity for any badminton stroke:
 * - Position-based shot type (front/mid/rear + airborne)
 * - Directional aim: pushing Up/Down (moveY) drives diagonal cross-court; neutral hits straight!
 * - Sweet Spot adds crisp extra speed & tighter placement
 * - Low stamina / desperate lunge slightly softens depth (encouraging smart footwork)
 */
export function computeBadmintonShot3D(
  player: BadmintonPlayer3D,
  shuttle: BadmintonShuttle3D,
  btn: BadmintonInputButton,
  moveY: number,
  isServe: boolean,
  isSweetSpot: boolean,
  isLunge: boolean
): ComputedShotVelocity {
  const shotType = resolveSmartShotType(player, btn, isServe);
  const toDir: 1 | -1 = player.slot === 'host' ? 1 : -1;
  const staminaFactor = player.stamina < 18 ? 0.88 : 1.0;
  const sweetBoost = isSweetSpot ? 1.0 : 0.0;

  // === Directional Y Target: Push Up/Down -> Diagonal Cross-Court, Neutral -> Straight ===
  const absMoveY = Math.abs(moveY);
  const isDiagonal = absMoveY >= 0.25;
  let targetY: number;

  if (isServe) {
    // Real badminton diagonal service box target
    const oppBoxSign = player.y >= 0 ? -1 : 1;
    if (isDiagonal) {
      targetY = moveY < 0 ? -1.85 : 1.85;
    } else {
      targetY = oppBoxSign * 1.15;
    }
  } else if (isDiagonal) {
    // Pushing Up (-1) aims far sideline; pushing Down (+1) aims near sideline.
    // If player is already on that sideline and pushes sharply, still paint the tight line;
    // pushing opposite side launches a crisp cross-court diagonal!
    const aimSign = moveY < 0 ? -1 : 1;
    const edgeDepth =
      shotType === 'net_drop' || shotType === 'jump_slice' || shotType === 'drop'
        ? 2.18
        : shotType === 'jump_smash' || shotType === 'smash'
          ? 2.12
          : 2.08;
    targetY = aimSign * edgeDepth;
  } else {
    // Neutral Y -> clean straight shot down player's current lane
    targetY = clamp(player.y, -2.15, 2.15);
  }

  // === Tactical X Depth & Flight Angle by Shot Type ===
  let targetAbsX = 4.5;
  let launchAngleDeg = 28;
  let minSpeed = 6;
  let maxSpeed = 36;
  let minNetClear = 0.22;

  switch (shotType) {
    case 'serve_short':
      targetAbsX = SHORT_SERVICE_X + 0.35;
      launchAngleDeg = 24;
      minSpeed = 5;
      maxSpeed = 20;
      minNetClear = 0.14;
      break;
    case 'serve_high':
      targetAbsX = 5.95;
      launchAngleDeg = 52;
      minSpeed = 12;
      maxSpeed = 36;
      minNetClear = 1.6;
      break;
    case 'serve_flick':
      targetAbsX = 5.55;
      launchAngleDeg = 35;
      minSpeed = 12;
      maxSpeed = 34;
      minNetClear = 0.85;
      break;
    case 'net_drop':
      // Tight rolling net tumble right over the tape
      targetAbsX = isSweetSpot ? 0.78 : 1.08;
      launchAngleDeg = shuttle.z >= NET_HEIGHT ? 8 : 30;
      minSpeed = 3.5;
      maxSpeed = 18;
      minNetClear = isSweetSpot ? 0.09 : 0.16;
      break;
    case 'lift':
      // High defensive/reset lob deep to opponent's baseline
      targetAbsX = (isLunge ? 5.15 : 6.08) * staminaFactor;
      launchAngleDeg = 54;
      minSpeed = 12;
      maxSpeed = 40;
      minNetClear = 1.85;
      break;
    case 'soft_block':
      // Cushion mid-court block dropping into forecourt
      targetAbsX = isSweetSpot ? 1.38 : 1.82;
      launchAngleDeg = shuttle.z >= NET_HEIGHT + 0.15 ? 4 : 20;
      minSpeed = 4.5;
      maxSpeed = 22;
      minNetClear = 0.14;
      break;
    case 'drive':
      // Fast flat mid-court piercing exchange
      targetAbsX = (isSweetSpot ? 5.25 : 4.75) * staminaFactor;
      launchAngleDeg = shuttle.z >= NET_HEIGHT + 0.2 ? 5 : 14;
      minSpeed = 14;
      maxSpeed = 38;
      minNetClear = 0.16;
      break;
    case 'clear':
      // Soaring back-court high clear pressing opponent's baseline
      targetAbsX = (isLunge ? 5.2 : isSweetSpot ? 6.28 : 5.92) * staminaFactor;
      launchAngleDeg = 47;
      minSpeed = 15;
      maxSpeed = 44;
      minNetClear = 1.95;
      break;
    case 'attack_clear':
      // Flatter, faster airborne attacking clear pushing opponent back
      targetAbsX = (isSweetSpot ? 6.22 : 5.85) * staminaFactor;
      launchAngleDeg = 34;
      minSpeed = 16;
      maxSpeed = 44;
      minNetClear = 1.15;
      break;
    case 'drop':
      // Rear-court smooth downward drop landing near short service line
      targetAbsX = isSweetSpot ? 1.55 : 2.02;
      launchAngleDeg = shuttle.z >= 2.0 ? 8 : 18;
      minSpeed = 8;
      maxSpeed = 28;
      minNetClear = 0.16;
      break;
    case 'jump_slice':
      // Deceptive airborne slice drop — looks like jump smash, lands tight in forecourt!
      targetAbsX = isSweetSpot ? 1.22 : 1.65;
      launchAngleDeg = -3;
      minSpeed = 7;
      maxSpeed = 26;
      minNetClear = 0.12;
      break;
    case 'smash': {
      // Grounded point/power smash — downward steep trajectory if struck above net!
      const canHitDown = shuttle.z >= NET_HEIGHT + 0.28;
      targetAbsX = (canHitDown ? (isSweetSpot ? 3.85 : 4.35) : 4.85) * staminaFactor;
      launchAngleDeg = canHitDown ? (isSweetSpot ? -8 : -4) : 13;
      minSpeed = 18;
      maxSpeed = isSweetSpot ? 46 : 41;
      minNetClear = isSweetSpot ? 0.12 : 0.18;
      break;
    }
    case 'jump_smash': {
      // Peak-height leaping power smash — steepest downward drive & blistering initial velocity!
      targetAbsX = (isSweetSpot ? 3.35 : 3.95) * staminaFactor;
      launchAngleDeg = isSweetSpot ? -15 : -11;
      minSpeed = 22;
      maxSpeed = isSweetSpot ? 52 : 46;
      minNetClear = isSweetSpot ? 0.1 : 0.16;
      break;
    }
  }

  // Slight natural placement jitter only when exhausted or desperately lunging
  if (isLunge || player.stamina < 15) {
    const jitter = (isLunge ? 0.28 : 0.18) * (Math.random() * 2 - 1);
    targetAbsX = clamp(targetAbsX + jitter, 0.85, 6.45);
  }

  const targetX = toDir * clamp(targetAbsX, 0.72, 6.42);
  const startZ = Math.max(0.32, shuttle.z);

  const solved = solveBallisticQuadraticDrag(
    shuttle.x,
    shuttle.y,
    startZ,
    targetX,
    targetY,
    launchAngleDeg,
    minSpeed,
    maxSpeed,
    minNetClear
  );

  // Sweet Spot adds a subtle crisp extra pop on flat/attacking shots without breaking landing accuracy
  if (sweetBoost > 0 && (shotType === 'smash' || shotType === 'jump_smash' || shotType === 'drive')) {
    const boost = 1.045;
    solved.vx *= boost;
    solved.vy *= boost;
  }

  return {
    vx: solved.vx,
    vy: solved.vy,
    vz: solved.vz,
    shotType,
    targetX,
    targetY,
    isDiagonal,
  };
}

/**
 * Steps player 3D movement, jumping, lunge decay, and stamina regeneration cleanly in meters.
 */
export function stepPlayerMovement3D(
  p: BadmintonPlayer3D,
  moveX: number,
  moveY: number,
  dt: number
): void {
  const lowStaminaMul = p.stamina < 20 ? 0.82 : 1.0;
  const lungeSlow = p.lungeTimer > 0 ? 0.45 : 1.0;
  const airControl = p.z > 0.02 ? 0.62 : 1.0;
  const maxSpd = PLAYER_BASE_SPEED * lowStaminaMul * lungeSlow * airControl;

  // Normalize diagonal joystick input
  const mag = Math.hypot(moveX, moveY);
  const nx = mag > 1 ? moveX / mag : moveX;
  const ny = mag > 1 ? moveY / mag : moveY;

  const targetVx = nx * maxSpd;
  const targetVy = ny * (maxSpd * 0.88);
  const accel = p.z > 0.02 ? 8.5 : 22.0;

  p.vx += (targetVx - p.vx) * Math.min(1, accel * dt);
  p.vy += (targetVy - p.vy) * Math.min(1, accel * dt);

  if (p.lungeTimer > 0) {
    p.lungeTimer = Math.max(0, p.lungeTimer - dt);
    p.x += p.lungeDirX * dt * 2.6 * (p.lungeTimer / 0.24);
    p.y += p.lungeDirY * dt * 2.2 * (p.lungeTimer / 0.24);
  }

  p.x += p.vx * dt;
  p.y += p.vy * dt;

  // Vertical jump physics
  if (p.z > 0 || p.vz > 0) {
    p.vz -= PLAYER_GRAVITY * dt;
    p.z += p.vz * dt;
    if (p.z <= 0) {
      p.z = 0;
      p.vz = 0;
      p.landSquash = 1.0;
    }
  }

  // Clamp strictly to player's half of the court + apron
  if (p.slot === 'host') {
    p.x = clamp(p.x, -WALK_MAX_X, -WALK_MIN_X);
  } else {
    p.x = clamp(p.x, WALK_MIN_X, WALK_MAX_X);
  }
  p.y = clamp(p.y, -WALK_MAX_Y, WALK_MAX_Y);

  // Walk cycle animation
  const groundSpd = Math.hypot(p.vx, p.vy);
  if (p.z <= 0.02 && groundSpd > 0.35) {
    p.walkCycle += dt * (4.8 + groundSpd * 1.15);
  } else if (p.z <= 0.02) {
    p.walkCycle = 0;
  }

  // Stamina recovery (faster when standing/recovering, slower while sprinting)
  if (p.z <= 0.02 && p.lungeTimer <= 0) {
    const regenRate = groundSpd < 0.8 ? 27 : 15;
    p.stamina = clamp(p.stamina + regenRate * dt, 0, PLAYER_STAMINA_MAX);
  }

  // Decay visual animation timers
  if (p.swingTimer > 0) {
    p.swingTimer = Math.max(0, p.swingTimer - dt);
    if (p.swingTimer === 0) {
      p.swingKind = null;
      p.swingSweet = false;
    }
  }
  if (p.landSquash > 0) {
    p.landSquash = Math.max(0, p.landSquash - dt * 5.2);
  }
}

export function getServePosition(slot: PartySlot, serverScore: number): { x: number; y: number } {
  // Real badminton rule: even score serves from server's right box, odd score from server's left box!
  const even = serverScore % 2 === 0;
  if (slot === 'host') {
    // Host faces +X, so Host's right side is +Y (near screen)
    return { x: -2.42, y: even ? 1.15 : -1.15 };
  }
  // Guest faces -X, so Guest's right side is -Y (far screen)
  return { x: 2.42, y: even ? -1.15 : 1.15 };
}

export function getReceiverPosition(slot: PartySlot, serverScore: number): { x: number; y: number } {
  // Receiver stands diagonally opposite server
  const even = serverScore % 2 === 0;
  if (slot === 'host') {
    return { x: -3.55, y: even ? 1.15 : -1.15 };
  }
  return { x: 3.55, y: even ? -1.15 : 1.15 };
}
