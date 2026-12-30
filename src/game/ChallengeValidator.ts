import {
  BASE_JUMP_VELOCITY,
  computeJumpFlightTime,
  evaluatePlatformPose,
  getMaterialPhysics,
  MAX_LATERAL_SPEED,
  PARKOUR_GRAVITY,
} from './PlatformPhysics';
import type {
  ChasmBlueprint,
  ChasmPlatformBlueprint,
  DifficultyParams,
  DifficultyTier,
  ValidationResult,
} from './ParkourTypes';

export function getDifficultyParams(tier: DifficultyTier): DifficultyParams {
  switch (tier) {
    case 1:
      return {
        tier: 1,
        minGapZ: 3.4,
        maxGapZ: 5.2,
        maxStepUp: 1.05,
        maxStepDown: 1.8,
        minPlatformWidth: 3.4,
        maxPlatformWidth: 4.8,
        minPlatformLength: 5.4,
        maxPlatformLength: 7.4,
        platformCountMin: 4,
        platformCountMax: 5,
        moveSpeedMin: 0.9,
        moveSpeedMax: 1.3,
        moveAmpX: 1.3,
        moveAmpY: 0.65,
        disappearDelay: 1.05,
        timingTolerance: 0.9,
        routeComplexity: 0.25,
      };
    case 2:
      return {
        tier: 2,
        minGapZ: 4.0,
        maxGapZ: 6.0,
        maxStepUp: 1.35,
        maxStepDown: 2.2,
        minPlatformWidth: 3.0,
        maxPlatformWidth: 4.2,
        minPlatformLength: 4.8,
        maxPlatformLength: 6.6,
        platformCountMin: 5,
        platformCountMax: 6,
        moveSpeedMin: 1.1,
        moveSpeedMax: 1.6,
        moveAmpX: 1.6,
        moveAmpY: 0.85,
        disappearDelay: 0.94,
        timingTolerance: 0.82,
        routeComplexity: 0.45,
      };
    case 3:
      return {
        tier: 3,
        minGapZ: 4.5,
        maxGapZ: 6.8,
        maxStepUp: 1.55,
        maxStepDown: 2.6,
        minPlatformWidth: 2.6,
        maxPlatformWidth: 3.8,
        minPlatformLength: 4.4,
        maxPlatformLength: 6.0,
        platformCountMin: 6,
        platformCountMax: 7,
        moveSpeedMin: 1.25,
        moveSpeedMax: 1.85,
        moveAmpX: 1.9,
        moveAmpY: 1.05,
        disappearDelay: 0.84,
        timingTolerance: 0.78,
        routeComplexity: 0.65,
      };
    case 4:
      return {
        tier: 4,
        minGapZ: 4.8,
        maxGapZ: 7.4,
        maxStepUp: 1.75,
        maxStepDown: 2.9,
        minPlatformWidth: 2.35,
        maxPlatformWidth: 3.4,
        minPlatformLength: 4.0,
        maxPlatformLength: 5.5,
        platformCountMin: 6,
        platformCountMax: 8,
        moveSpeedMin: 1.4,
        moveSpeedMax: 2.1,
        moveAmpX: 2.1,
        moveAmpY: 1.15,
        disappearDelay: 0.76,
        timingTolerance: 0.74,
        routeComplexity: 0.82,
      };
    default:
      return {
        tier: 5,
        minGapZ: 5.2,
        maxGapZ: 8.0,
        maxStepUp: 1.9,
        maxStepDown: 3.2,
        minPlatformWidth: 2.15,
        maxPlatformWidth: 3.1,
        minPlatformLength: 3.7,
        maxPlatformLength: 5.0,
        platformCountMin: 7,
        platformCountMax: 9,
        moveSpeedMin: 1.55,
        moveSpeedMax: 2.35,
        moveAmpX: 2.3,
        moveAmpY: 1.25,
        disappearDelay: 0.68,
        timingTolerance: 0.7,
        routeComplexity: 1.0,
      };
  }
}

/** Check if jumping directly from platform A to platform B is physically reachable with fair margin. */
export function canReachPlatform(
  a: ChasmPlatformBlueprint,
  b: ChasmPlatformBlueprint,
  entrySpeed: number,
  safetyMargin = 0.88
): { reachable: boolean; gapRatio: number } {
  // B must be ahead along -Z
  const aFrontEdge = a.zOffset - a.length * 0.5;
  const bBackEdge = b.zOffset + b.length * 0.5;
  const edgeGapZ = aFrontEdge - bBackEdge;

  if (edgeGapZ < -0.6) {
    // Overlapping or backwards
    return { reachable: false, gapRatio: 99 };
  }

  const physA = getMaterialPhysics(a.material);
  const effSpeed = Math.max(12.5, entrySpeed * physA.speedMult);
  const effectiveJumpVel = BASE_JUMP_VELOCITY * physA.jumpBoost;
  const maxHeightRise = (effectiveJumpVel * effectiveJumpVel) / (2 * PARKOUR_GRAVITY);

  // Account for vertical moving amplitude worst-case within a generous timing window
  const aLowY = a.y - (a.moveAxis === 'y' ? a.moveAmp * 0.5 : 0);
  const bHighY = b.y + (b.moveAxis === 'y' ? b.moveAmp * 0.5 : 0);
  const worstDy = bHighY - aLowY;

  if (worstDy > maxHeightRise * 0.86) {
    return { reachable: false, gapRatio: 99 };
  }

  const flightTime = computeJumpFlightTime(effectiveJumpVel, worstDy, PARKOUR_GRAVITY);
  if (flightTime === null) {
    return { reachable: false, gapRatio: 99 };
  }

  // Forward reach includes generous edge coyote takeoff (+0.55) and landing forgiveness (+0.55)
  const maxReachZ = effSpeed * flightTime * safetyMargin + 1.1;
  const effectiveGap = Math.max(0, edgeGapZ);
  const gapRatio = maxReachZ > 0.1 ? effectiveGap / maxReachZ : 99;
  if (effectiveGap > maxReachZ) {
    return { reachable: false, gapRatio };
  }

  // Lateral reach check across worst-case stationary offset (moving X platforms pass through center)
  const samplePoseA = evaluatePlatformPose(a, 0);
  const aHalfX = a.width * 0.5;
  const bHalfX = b.width * 0.5;
  const dxCenter = Math.abs(b.x - samplePoseA.x);
  // If B moves horizontally, ensure its closest approach to A is easily reachable
  const minEdgeGapX = Math.max(0, dxCenter - aHalfX - bHalfX - (b.moveAxis === 'x' ? b.moveAmp * 0.75 : 0));
  const maxReachX = MAX_LATERAL_SPEED * flightTime * 0.86 + 0.65;
  if (minEdgeGapX > maxReachX) {
    return { reachable: false, gapRatio: Math.max(gapRatio, minEdgeGapX / maxReachX) };
  }

  // Ensure disappearing platforms give at least 0.5s reaction window
  if (b.kind === 'disappearing' && b.disappearDelay < 0.5) {
    return { reachable: false, gapRatio: 99 };
  }

  return { reachable: true, gapRatio };
}

/**
 * Validates an entire generated ChasmBlueprint using BFS graph reachability from entry -> exit.
 * Guarantees no impossible jumps, safe spawn platform, and valid dimensions/elevations.
 */
export function validateChasmBlueprint(blueprint: ChasmBlueprint): ValidationResult {
  const { platforms, entrySpeed } = blueprint;
  if (
    !Number.isFinite(entrySpeed) ||
    entrySpeed < 8 ||
    entrySpeed > 45 ||
    !Number.isInteger(blueprint.difficulty) ||
    blueprint.difficulty < 1 ||
    blueprint.difficulty > 5
  ) {
    return { valid: false, reason: 'Invalid chasm runtime parameters', maxGapRatio: 99, reachableCount: 0 };
  }
  if (!Array.isArray(platforms) || platforms.length < 2) {
    return { valid: false, reason: 'Too few platforms', maxGapRatio: 99, reachableCount: 0 };
  }
  const ids = new Set<string>();
  for (const p of platforms) {
    if (typeof p.id !== 'string' || p.id.length === 0 || ids.has(p.id)) {
      return { valid: false, reason: 'Missing or duplicate platform id', maxGapRatio: 99, reachableCount: 0 };
    }
    ids.add(p.id);
    if (
      !Number.isFinite(p.x) ||
      !Number.isFinite(p.y) ||
      !Number.isFinite(p.zOffset) ||
      !Number.isFinite(p.width) ||
      !Number.isFinite(p.length) ||
      !Number.isFinite(p.thickness) ||
      !Number.isFinite(p.moveAmp) ||
      !Number.isFinite(p.moveSpeed) ||
      !Number.isFinite(p.movePhase) ||
      !Number.isFinite(p.disappearDelay) ||
      p.width < 1.6 ||
      p.length < 2.2 ||
      p.thickness <= 0 ||
      p.moveAmp < 0 ||
      p.moveSpeed < 0 ||
      p.disappearDelay < 0
    ) {
      return { valid: false, reason: `Invalid platform geometry or motion: ${p.id}`, maxGapRatio: 99, reachableCount: 0 };
    }
    if (
      (p.moveAxis !== 'none' && p.moveAxis !== 'x' && p.moveAxis !== 'y') ||
      (p.kind === 'disappearing' && p.disappearDelay < 0.5)
    ) {
      return { valid: false, reason: `Invalid platform behaviour: ${p.id}`, maxGapRatio: 99, reachableCount: 0 };
    }
  }

  const entry = platforms.find((p) => p.kind === 'entry');
  const exit = platforms.find((p) => p.kind === 'exit');
  if (!entry || !exit) {
    return { valid: false, reason: 'Missing entry or exit platform', maxGapRatio: 99, reachableCount: 0 };
  }

  // Safe checkpoint spawn platform validation
  if (entry.width < 4.5 || entry.length < 4.5) {
    return { valid: false, reason: 'Entry checkpoint platform too small', maxGapRatio: 99, reachableCount: 0 };
  }
  if (exit.width < 4.5 || exit.length < 4.5) {
    return { valid: false, reason: 'Exit platform too small', maxGapRatio: 99, reachableCount: 0 };
  }

  // BFS reachability graph from entry -> exit
  const visited = new Set<string>([entry.id]);
  const queue: ChasmPlatformBlueprint[] = [entry];
  let maxGapRatio = 0;

  while (queue.length > 0) {
    const curr = queue.shift()!;
    for (const candidate of platforms) {
      if (visited.has(candidate.id)) continue;
      const zDiff = curr.zOffset - candidate.zOffset;
      if (zDiff <= 0.5 || zDiff > 32) continue;

      const check = canReachPlatform(curr, candidate, entrySpeed);
      if (check.reachable) {
        visited.add(candidate.id);
        if (check.gapRatio > maxGapRatio) maxGapRatio = check.gapRatio;
        queue.push(candidate);
      }
    }
  }

  if (!visited.has(exit.id)) {
    return {
      valid: false,
      reason: 'Exit platform unreachable from entry checkpoint',
      maxGapRatio: 99,
      reachableCount: visited.size,
    };
  }

  // Every main-route platform should be reachable so there are no dead-end illusions
  const mainRoute = platforms.filter((p) => !p.isBonusRoute);
  const allMainReachable = mainRoute.every((p) => visited.has(p.id));
  if (!allMainReachable) {
    return {
      valid: false,
      reason: 'One or more main-route platforms are unreachable',
      maxGapRatio: 99,
      reachableCount: visited.size,
    };
  }

  return {
    valid: true,
    maxGapRatio,
    reachableCount: visited.size,
  };
}
