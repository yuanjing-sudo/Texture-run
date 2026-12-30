import type { MaterialId } from './types';
import type {
  ChasmPlatformBlueprint,
  MaterialPhysicsProfile,
  PlatformPose,
} from './ParkourTypes';

export const PARKOUR_GRAVITY = 38.0;
export const BASE_JUMP_VELOCITY = 15.6;
export const MAX_LATERAL_SPEED = 11.5;

export const MATERIAL_PHYSICS: Record<MaterialId, MaterialPhysicsProfile> = {
  sand: {
    jumpBoost: 0.98,
    bounceVelocity: 0,
    speedMult: 0.96,
    lateralDamp: 16,
    friction: 0.85,
    landingSquash: 1.05,
    deformScale: 1.2,
    traitLabel: 'Soft Grip',
  },
  slime: {
    jumpBoost: 1.06,
    bounceVelocity: 4.5,
    speedMult: 0.93,
    lateralDamp: 13,
    friction: 0.72,
    landingSquash: 1.28,
    deformScale: 1.45,
    traitLabel: 'Sticky Bounce',
  },
  foam: {
    jumpBoost: 1.17,
    bounceVelocity: 8.4,
    speedMult: 0.98,
    lateralDamp: 15,
    friction: 0.88,
    landingSquash: 1.35,
    deformScale: 1.5,
    traitLabel: 'Super Rebound',
  },
  bubblewrap: {
    jumpBoost: 1.04,
    bounceVelocity: 0,
    speedMult: 1.02,
    lateralDamp: 18,
    friction: 0.9,
    landingSquash: 1.0,
    deformScale: 1.1,
    traitLabel: 'Crisp Pop',
  },
  chrome: {
    jumpBoost: 1.03,
    bounceVelocity: 0,
    speedMult: 1.08,
    lateralDamp: 9.5,
    friction: 0.42,
    landingSquash: 0.9,
    deformScale: 1.25,
    traitLabel: 'Fast Liquid',
  },
  carpet: {
    jumpBoost: 0.97,
    bounceVelocity: 0,
    speedMult: 0.95,
    lateralDamp: 20,
    friction: 0.96,
    landingSquash: 1.12,
    deformScale: 1.15,
    traitLabel: 'Plush Grip',
  },
  jelly: {
    jumpBoost: 1.14,
    bounceVelocity: 7.4,
    speedMult: 0.97,
    lateralDamp: 12.5,
    friction: 0.68,
    landingSquash: 1.4,
    deformScale: 1.55,
    traitLabel: 'Wobble Spring',
  },
  crystal: {
    jumpBoost: 1.04,
    bounceVelocity: 0,
    speedMult: 1.05,
    lateralDamp: 15,
    friction: 0.64,
    landingSquash: 0.85,
    deformScale: 0.9,
    traitLabel: 'Sharp Fast',
  },
  water: {
    jumpBoost: 0.99,
    bounceVelocity: 0,
    speedMult: 0.96,
    lateralDamp: 11.5,
    friction: 0.56,
    landingSquash: 1.05,
    deformScale: 1.35,
    traitLabel: 'Splashy Glide',
  },
  leaves: {
    jumpBoost: 1.0,
    bounceVelocity: 0,
    speedMult: 0.99,
    lateralDamp: 16,
    friction: 0.82,
    landingSquash: 1.05,
    deformScale: 1.2,
    traitLabel: 'Crisp Rustle',
  },
  snow: {
    jumpBoost: 0.96,
    bounceVelocity: 0,
    speedMult: 0.94,
    lateralDamp: 13.5,
    friction: 0.72,
    landingSquash: 1.2,
    deformScale: 1.3,
    traitLabel: 'Deep Powder',
  },
  honey: {
    jumpBoost: 0.92,
    bounceVelocity: 0,
    speedMult: 0.84,
    lateralDamp: 21,
    friction: 1.0,
    landingSquash: 1.25,
    deformScale: 1.1,
    traitLabel: 'Viscous Sticky',
  },
  lava: {
    jumpBoost: 1.1,
    bounceVelocity: 5.8,
    speedMult: 1.12,
    lateralDamp: 16,
    friction: 0.78,
    landingSquash: 0.92,
    deformScale: 1.2,
    traitLabel: 'Hot Launch',
  },
  velvet: {
    jumpBoost: 0.98,
    bounceVelocity: 0,
    speedMult: 0.97,
    lateralDamp: 19,
    friction: 0.92,
    landingSquash: 1.1,
    deformScale: 1.1,
    traitLabel: 'Silky Soft',
  },
  moss: {
    jumpBoost: 1.02,
    bounceVelocity: 0,
    speedMult: 0.98,
    lateralDamp: 18,
    friction: 0.9,
    landingSquash: 1.18,
    deformScale: 1.2,
    traitLabel: 'Cushion Moss',
  },
  pebbles: {
    jumpBoost: 1.01,
    bounceVelocity: 0,
    speedMult: 1.03,
    lateralDamp: 16.5,
    friction: 0.84,
    landingSquash: 0.88,
    deformScale: 0.95,
    traitLabel: 'Crisp Stone',
  },
  confetti: {
    jumpBoost: 1.05,
    bounceVelocity: 0,
    speedMult: 1.04,
    lateralDamp: 14,
    friction: 0.65,
    landingSquash: 1.0,
    deformScale: 1.2,
    traitLabel: 'Foil Dash',
  },
  clay: {
    jumpBoost: 0.95,
    bounceVelocity: 0,
    speedMult: 0.94,
    lateralDamp: 20,
    friction: 0.95,
    landingSquash: 1.15,
    deformScale: 1.25,
    traitLabel: 'Heavy Grip',
  },
  ice: {
    jumpBoost: 1.02,
    bounceVelocity: 0,
    speedMult: 1.11,
    lateralDamp: 6.2,
    friction: 0.24,
    landingSquash: 0.82,
    deformScale: 0.85,
    traitLabel: 'Slippery Ice',
  },
  grass: {
    jumpBoost: 1.03,
    bounceVelocity: 0,
    speedMult: 1.01,
    lateralDamp: 18,
    friction: 0.89,
    landingSquash: 1.06,
    deformScale: 1.15,
    traitLabel: 'Spring Turf',
  },
};

export function getMaterialPhysics(id: MaterialId): MaterialPhysicsProfile {
  return MATERIAL_PHYSICS[id] ?? MATERIAL_PHYSICS.sand;
}

/**
 * Deterministic moving-platform pose evaluator.
 * Used identically by rendering, swept collision detection, checkpoint retries, and automated tests.
 */
export function evaluatePlatformPose(
  bp: ChasmPlatformBlueprint,
  elapsedSec: number
): PlatformPose {
  if (bp.moveAxis === 'x' && bp.moveAmp > 0) {
    return {
      x: bp.x + Math.sin(elapsedSec * bp.moveSpeed + bp.movePhase) * bp.moveAmp,
      y: bp.y,
      zOffset: bp.zOffset,
    };
  }
  if (bp.moveAxis === 'y' && bp.moveAmp > 0) {
    return {
      x: bp.x,
      y: bp.y + Math.sin(elapsedSec * bp.moveSpeed + bp.movePhase) * bp.moveAmp,
      zOffset: bp.zOffset,
    };
  }
  return { x: bp.x, y: bp.y, zOffset: bp.zOffset };
}

export interface PlatformCollisionCandidate {
  id: string;
  material: MaterialId;
  x: number;
  y: number;
  /** World Z center (note: track scrolls toward +Z as player runs toward -Z) */
  worldZ: number;
  width: number;
  length: number;
  active: boolean; // false once a disappearing platform has dropped away
}

export interface LandingCheckResult {
  platform: PlatformCollisionCandidate | null;
  landed: boolean;
  supportY: number;
}

/**
 * Generalized swept continuous ground-contact check.
 * Checks whether a falling/moving player crosses a platform's top surface between
 * prevY and nextY, preventing high-speed tunneling and snapping at arbitrary elevations.
 */
export function resolvePlatformContact(
  playerX: number,
  playerZ: number,
  prevY: number,
  nextY: number,
  playerVy: number,
  candidates: PlatformCollisionCandidate[],
  marginX = 0.42,
  marginZ = 0.58,
  stepUpTolerance = 0.38
): LandingCheckResult {
  let bestPlatform: PlatformCollisionCandidate | null = null;
  let bestTop = -Infinity;

  for (let i = 0; i < candidates.length; i++) {
    const p = candidates[i];
    if (!p.active) continue;

    const halfW = p.width * 0.5 + marginX;
    const halfL = p.length * 0.5 + marginZ;
    if (Math.abs(playerX - p.x) > halfW) continue;
    if (Math.abs(playerZ - p.worldZ) > halfL) continue;

    // Swept vertical interval: player must have been above (with slight step-up grace) and now at/below top
    const top = p.y;
    const fallingOrFlat = playerVy <= 0.6;
    if (fallingOrFlat && prevY >= top - stepUpTolerance && nextY <= top + 0.08) {
      if (top > bestTop) {
        bestTop = top;
        bestPlatform = p;
      }
    }
  }

  return {
    platform: bestPlatform,
    landed: bestPlatform !== null,
    supportY: bestPlatform ? bestTop : -Infinity,
  };
}

/**
 * Checks whether the player is currently standing on top of any active platform.
 */
export function findSupportingPlatform(
  playerX: number,
  playerZ: number,
  playerY: number,
  candidates: PlatformCollisionCandidate[],
  marginX = 0.44,
  marginZ = 0.62
): PlatformCollisionCandidate | null {
  let best: PlatformCollisionCandidate | null = null;
  let bestDelta = Infinity;
  for (let i = 0; i < candidates.length; i++) {
    const p = candidates[i];
    if (!p.active) continue;
    if (Math.abs(playerX - p.x) > p.width * 0.5 + marginX) continue;
    if (Math.abs(playerZ - p.worldZ) > p.length * 0.5 + marginZ) continue;
    const dy = Math.abs(playerY - p.y);
    if (dy <= 0.48 && dy < bestDelta) {
      bestDelta = dy;
      best = p;
    }
  }
  return best;
}

/**
 * Analytical jump flight duration for given vertical launch velocity, gravity, and height delta (targetY - startY).
 * Returns null if target elevation is unreachable.
 */
export function computeJumpFlightTime(
  launchVel: number,
  deltaY: number,
  gravity = PARKOUR_GRAVITY
): number | null {
  const disc = launchVel * launchVel - 2 * gravity * deltaY;
  if (disc <= 0) return null;
  const t = (launchVel + Math.sqrt(disc)) / gravity;
  return t > 0 ? t : null;
}

/**
 * Compute analytical maximum horizontal gap edge-to-edge that is fairly jumpable at a given speed & Δy.
 */
export function computeMaxJumpGap(
  forwardSpeed: number,
  deltaY: number,
  jumpBoost = 1.0,
  safetyMargin = 0.84
): number {
  const vy = BASE_JUMP_VELOCITY * jumpBoost;
  const t = computeJumpFlightTime(vy, deltaY);
  if (t === null) return 0;
  return Math.max(0, forwardSpeed * t * safetyMargin);
}
