import assert from 'node:assert/strict';
import {
  ALL_VARIATIONS,
  BIOME_ORDER,
  CHASM_BIOMES,
  generateValidatedChasm,
  getDifficultyForChasm,
  getEndlessStepBonus,
} from '../ChasmGenerator';
import {
  canReachPlatform,
  getDifficultyParams,
  validateChasmBlueprint,
} from '../ChallengeValidator';
import {
  CheckpointManager,
  validateCheckpointSnapshot,
  type StorageLike,
} from '../CheckpointManager';
import {
  BASE_JUMP_VELOCITY,
  computeJumpFlightTime,
  computeMaxJumpGap,
  evaluatePlatformPose,
  findSupportingPlatform,
  getMaterialPhysics,
  MATERIAL_PHYSICS,
  resolvePlatformContact,
  type PlatformCollisionCandidate,
} from '../PlatformPhysics';
import { MATERIAL_ORDER } from '../MaterialRegistry';
import { migrateSaveData, SAVE_SCHEMA_VERSION } from '../SaveManager';
import type { ChasmBiomeId, ChasmBlueprint, ChasmPlatformBlueprint } from '../ParkourTypes';
import { EndlessRunDirector } from '../EndlessRunDirector';

function makeMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

let passed = 0;
function test(name: string, fn: () => void) {
  fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

// 1. All 8 chasm variations and all 7 biomes generate cleanly & pass validation
test('All 8 chasm variations and 7 biomes generate valid blueprints', () => {
  assert.equal(ALL_VARIATIONS.length, 10);
  assert.equal(BIOME_ORDER.length, 7);

  for (let i = 0; i < ALL_VARIATIONS.length; i++) {
    const variation = ALL_VARIATIONS[i];
    const biomeId: ChasmBiomeId = BIOME_ORDER[i % BIOME_ORDER.length];
    assert.ok(CHASM_BIOMES[biomeId], `Missing biome ${biomeId}`);
    const bp = generateValidatedChasm({
      seed: 1000 + i * 37,
      chasmIndex: i + 3,
      variation,
      biomeId,
      difficulty: ((i % 5) + 1) as 1 | 2 | 3 | 4 | 5,
      entrySpeed: 17.5,
    });
    assert.equal(bp.validated, true, `${variation} failed validation`);
    assert.equal(bp.variation, variation);
    assert.equal(bp.biomeId, biomeId);
    assert.ok(bp.platforms.length >= 4, `${variation} should have >=4 platforms`);
    assert.equal(bp.platforms[0].kind, 'entry');
    assert.equal(bp.platforms[bp.platforms.length - 1].kind, 'exit');
    assert.equal(validateChasmBlueprint(bp).valid, true);
    if (variation === 'precision') {
      assert.ok(bp.platforms.some((p) => p.kind === 'solid' && p.width < 3.2));
    }
    if (variation === 'gauntlet') {
      assert.ok(bp.platforms.some((p) => p.kind === 'moving_x'));
      assert.ok(bp.platforms.some((p) => p.kind === 'disappearing'));
    }
  }
});

// 2. Analytical reachability & ballistic jump math
test('Ballistic jump flight time and reachability math', () => {
  const flatTime = computeJumpFlightTime(BASE_JUMP_VELOCITY, 0);
  assert.ok(flatTime !== null && flatTime > 0.7 && flatTime < 1.0);

  const highStep = computeJumpFlightTime(BASE_JUMP_VELOCITY, 100);
  assert.equal(highStep, null, 'Impossible 100m step up must be unreachable');

  const maxFlatGap = computeMaxJumpGap(16, 0, 1.0, 0.85);
  assert.ok(maxFlatGap > 9 && maxFlatGap < 14);

  const basePlat: ChasmPlatformBlueprint = {
    id: 'a',
    kind: 'solid',
    material: 'sand',
    x: 0,
    y: 0,
    zOffset: -4,
    width: 4,
    length: 5,
    thickness: 1.5,
    moveAxis: 'none',
    moveAmp: 0,
    moveSpeed: 0,
    movePhase: 0,
    disappearDelay: 0,
    routeIndex: 0,
    isBonusRoute: false,
  };
  const closePlat: ChasmPlatformBlueprint = { ...basePlat, id: 'b', zOffset: -12.5 };
  const farPlat: ChasmPlatformBlueprint = { ...basePlat, id: 'c', zOffset: -40 };
  assert.equal(canReachPlatform(basePlat, closePlat, 16).reachable, true);
  assert.equal(canReachPlatform(basePlat, farPlat, 16).reachable, false);
});

// 3. Validator rejects impossible layouts
test('ChallengeValidator rejects unreachable gaps, extreme climbs, tiny entries, and short disappear delays', () => {
  const validBp = generateValidatedChasm({
    seed: 4242,
    chasmIndex: 1,
    variation: 'basic',
    difficulty: 1,
    entrySpeed: 15,
  });

  // Gap too far
  const gapBad: ChasmBlueprint = {
    ...validBp,
    platforms: validBp.platforms.map((p, idx) =>
      idx === validBp.platforms.length - 1 ? { ...p, zOffset: p.zOffset - 60 } : p
    ),
  };
  assert.equal(validateChasmBlueprint(gapBad).valid, false);

  // Step too high
  const heightBad: ChasmBlueprint = {
    ...validBp,
    platforms: validBp.platforms.map((p, idx) =>
      idx === 1 ? { ...p, y: 20 } : p
    ),
  };
  assert.equal(validateChasmBlueprint(heightBad).valid, false);

  // Disappearing stone with unfair < 0.5s delay
  const delayBad: ChasmBlueprint = {
    ...validBp,
    platforms: validBp.platforms.map((p, idx) =>
      idx === 1 ? { ...p, kind: 'disappearing', disappearDelay: 0.2 } : p
    ),
  };
  assert.equal(validateChasmBlueprint(delayBad).valid, false);

  // Tiny unsafe entry platform
  const entryBad: ChasmBlueprint = {
    ...validBp,
    platforms: validBp.platforms.map((p, idx) =>
      idx === 0 ? { ...p, width: 1.0, length: 1.0 } : p
    ),
  };
  assert.equal(validateChasmBlueprint(entryBad).valid, false);
});

// 4. Checkpoint creation & schema validation
test('CheckpointManager persists snapshots and rejects corrupted/invalid records', () => {
  const storage = makeMemoryStorage();
  const mgr = new CheckpointManager(storage);
  assert.equal(mgr.hasRecoverableCheckpoint(), false);

  const captured = mgr.capture({
    chasmId: 'chasm_3_999',
    chasmSeed: 999,
    chasmIndex: 3,
    variation: 'moving',
    biomeId: 'neon_void',
    difficulty: 3,
    entrySpeed: 18.4,
    runTimeAtEntry: 17.7272727273,
    goldenRushActiveAtEntry: true,
    goldenRushTimerAtEntry: 2.4,
    goldenRushChargeAtEntry: 0.72,
    scoreAtEntry: 1200,
    distanceAtEntry: 190,
    tokensAtEntry: 33,
    comboAtEntry: 5,
  });
  assert.equal(mgr.hasRecoverableCheckpoint(), true);
  assert.equal(captured.retryCount, 0);

  // Reload in a brand-new CheckpointManager simulating browser refresh
  const reloaded = new CheckpointManager(storage);
  const active = reloaded.getActive();
  assert.ok(active !== null);
  assert.equal(active.chasmSeed, 999);
  assert.equal(active.variation, 'moving');
  assert.equal(active.biomeId, 'neon_void');
  assert.equal(active.entrySpeed, 18.4);
  assert.equal(active.runTimeAtEntry, 17.7272727273);
  assert.equal(active.goldenRushActiveAtEntry, true);
  assert.equal(active.goldenRushTimerAtEntry, 2.4);
  assert.equal(active.goldenRushChargeAtEntry, 0.72);
  assert.equal(active.scoreAtEntry, 1200);

  // Reject malformed snapshots
  assert.equal(validateCheckpointSnapshot(null), null);
  assert.equal(validateCheckpointSnapshot({ version: 999 }), null);
  assert.equal(
    validateCheckpointSnapshot({ ...captured, variation: 'nonexistent' }),
    null
  );
  assert.equal(
    validateCheckpointSnapshot({ ...captured, biomeId: 'unknown_biome' }),
    null
  );
  assert.equal(
    validateCheckpointSnapshot({ ...captured, entrySpeed: 500 }),
    null
  );
});

// 5. Deterministic reconstruction (same seed -> identical chasm!)
test('Same seed produces deep-equal deterministic chasm blueprints', () => {
  const a = generateValidatedChasm({
    seed: 987654,
    chasmIndex: 5,
    variation: 'multi_stage',
    biomeId: 'sky_gardens',
    difficulty: 4,
    entrySpeed: 21,
  });
  const b = generateValidatedChasm({
    seed: 987654,
    chasmIndex: 5,
    variation: 'multi_stage',
    biomeId: 'sky_gardens',
    difficulty: 4,
    entrySpeed: 21,
  });
  assert.deepEqual(a, b);
});

// 6. Unlimited retries & deterministic moving-platform poses
test('Unlimited retries increment counter without clearing checkpoint and preserve identical poses', () => {
  const storage = makeMemoryStorage();
  const mgr = new CheckpointManager(storage);
  mgr.capture({
    chasmId: 'chasm_7_1234',
    chasmSeed: 1234,
    chasmIndex: 7,
    variation: 'moving',
    biomeId: 'crystal_depths',
    difficulty: 3,
    entrySpeed: 19,
    scoreAtEntry: 2500,
    distanceAtEntry: 400,
    tokensAtEntry: 50,
    comboAtEntry: 8,
  });

  const bp = generateValidatedChasm({
    seed: 1234,
    chasmIndex: 7,
    variation: 'moving',
    biomeId: 'crystal_depths',
    difficulty: 3,
    entrySpeed: 19,
  });
  const moving = bp.platforms.find((p) => p.moveAxis !== 'none');
  assert.ok(moving, 'Moving variation must contain at least one moving platform');

  const poseAtZero = evaluatePlatformPose(moving, 0);
  const poseAtHalf = evaluatePlatformPose(moving, 0.5);

  for (let i = 1; i <= 25; i++) {
    const count = mgr.incrementRetry();
    assert.equal(count, i);
    assert.equal(mgr.hasRecoverableCheckpoint(), true);
    assert.deepEqual(evaluatePlatformPose(moving, 0), poseAtZero);
    assert.deepEqual(evaluatePlatformPose(moving, 0.5), poseAtHalf);
  }
});

// 7. Successful crossing clears active checkpoint
test('markCompleted clears recoverable checkpoint cleanly', () => {
  const storage = makeMemoryStorage();
  const mgr = new CheckpointManager(storage);
  mgr.capture({
    chasmId: 'c1',
    chasmSeed: 77,
    chasmIndex: 1,
    variation: 'basic',
    biomeId: 'celestial_abyss',
    difficulty: 1,
    entrySpeed: 15,
    scoreAtEntry: 100,
    distanceAtEntry: 45,
    tokensAtEntry: 5,
    comboAtEntry: 2,
  });
  const done = mgr.markCompleted();
  assert.ok(done !== null);
  assert.equal(mgr.hasRecoverableCheckpoint(), false);
  assert.equal(mgr.getActive(), null);
});

// 8. Multi-elevation swept collision (anti-tunneling)
test('Swept continuous collision catches high-speed falls at elevated and sunken platforms', () => {
  const candidates: PlatformCollisionCandidate[] = [
    { id: 'high', material: 'crystal', x: 0, y: 5.0, worldZ: 2.0, width: 3.4, length: 4.6, active: true },
    { id: 'low', material: 'snow', x: 2.6, y: -3.0, worldZ: 2.0, width: 3.4, length: 4.6, active: true },
    { id: 'gone', material: 'sand', x: -2.6, y: 0.0, worldZ: 2.0, width: 3.4, length: 4.6, active: false },
  ];

  // Very fast fall tunneling across y = 5.0 in a single frame
  const hitHigh = resolvePlatformContact(0, 2.0, 6.2, 3.8, -48, candidates);
  assert.equal(hitHigh.landed, true);
  assert.equal(hitHigh.platform?.id, 'high');
  assert.equal(hitHigh.supportY, 5.0);

  // Landing cleanly on negative-elevation sunken island
  const hitLow = resolvePlatformContact(2.6, 2.0, -2.5, -3.5, -18, candidates);
  assert.equal(hitLow.landed, true);
  assert.equal(hitLow.platform?.id, 'low');
  assert.equal(hitLow.supportY, -3.0);

  // Dropped disappearing platform must NOT catch the player
  const hitGone = resolvePlatformContact(-2.6, 2.0, 1.0, -1.0, -12, candidates);
  assert.equal(hitGone.landed, false);

  // findSupportingPlatform matches exact supporting island
  assert.equal(findSupportingPlatform(0, 2.0, 5.0, candidates)?.id, 'high');
  assert.equal(findSupportingPlatform(-2.6, 2.0, 0.0, candidates), null);
});

// 9. Material-specific physics coverage across all 20 materials
test('All 20 tactile materials have distinct calibrated physics profiles', () => {
  assert.equal(MATERIAL_ORDER.length, 20);
  for (const id of MATERIAL_ORDER) {
    assert.ok(MATERIAL_PHYSICS[id], `Missing MATERIAL_PHYSICS for ${id}`);
  }
  assert.ok(getMaterialPhysics('foam').bounceVelocity > 6);
  assert.ok(getMaterialPhysics('jelly').bounceVelocity > 5);
  assert.ok(getMaterialPhysics('ice').lateralDamp < 8, 'Ice should feel slippery');
  assert.ok(getMaterialPhysics('honey').speedMult < 0.9, 'Honey should slow forward speed');
  assert.ok(getMaterialPhysics('lava').speedMult > 1.05, 'Lava should boost urgency/speed');
  assert.ok(getMaterialPhysics('carpet').friction > getMaterialPhysics('ice').friction);
});

// 10. Endless scaling across 100 generated chasms
test('Endless generator scales cleanly from Tier 1 to Tier 5 across 100 chasms', () => {
  const tiersSeen = new Set<number>();
  for (let i = 1; i <= 100; i++) {
    const dist = i * 110;
    const tier = getDifficultyForChasm(i, dist);
    tiersSeen.add(tier);
    const bp = generateValidatedChasm({
      seed: (i * 2654435761) >>> 0,
      chasmIndex: i,
      difficulty: tier,
      entrySpeed: Math.min(31, 14.5 + i * 0.16),
    });
    assert.equal(bp.validated, true, `Chasm #${i} (tier ${tier}) must be validated`);
    assert.equal(validateChasmBlueprint(bp).valid, true);
  }
  assert.deepEqual(Array.from(tiersSeen).sort(), [1, 2, 3, 4, 5]);
  assert.ok(getDifficultyParams(5).maxGapZ > getDifficultyParams(1).maxGapZ);
});

// 11. Save-data migration (v1 -> v2 + corrupt recovery)
test('SaveData migration preserves v1 progress and recovers from malformed input', () => {
  const v1 = {
    version: 1,
    bestScore: 9999,
    bestDistance: 640,
    tokens: 321,
    totalRuns: 14,
    totalDistance: 4200,
    totalFootsteps: 1850,
    totalBubblesPopped: 95,
    totalNearMisses: 22,
    totalGoldenRushes: 4,
    encounteredMaterials: ['sand', 'slime', 'ice'],
    materialFootsteps: { sand: 500, slime: 300 },
    discoveredCombos: ['amber_crisp'],
    unlockedSkins: ['mochi', 'crystal'],
    selectedSkin: 'crystal',
    unlockedTrails: ['none', 'spark'],
    selectedTrail: 'spark',
  };
  const migrated = migrateSaveData(v1);
  assert.equal(migrated.version, SAVE_SCHEMA_VERSION);
  assert.equal(migrated.bestScore, 9999);
  assert.equal(migrated.tokens, 321);
  assert.equal(migrated.materialFootsteps.sand, 500);
  assert.equal(migrated.materialFootsteps.lava, 0);
  assert.equal(migrated.totalChasmsCleared, 0);
  assert.equal(migrated.totalChasmRetries, 0);
  assert.equal(migrated.highestChasmDifficulty, 0);

  // Corrupt inputs fall back cleanly without throwing
  const bad = migrateSaveData({ bestScore: -999, tokens: 'oops', audio: { masterVolume: 99 } });
  assert.equal(bad.version, SAVE_SCHEMA_VERSION);
  assert.equal(bad.bestScore, 0);
  assert.ok(bad.tokens >= 0);
  assert.ok(bad.audio.masterVolume <= 1);
  assert.equal(migrateSaveData(null).version, SAVE_SCHEMA_VERSION);
});

// 12. Moving platform phase boundedness
test('Moving platform poses stay within declared oscillation envelope', () => {
  const bp = generateValidatedChasm({
    seed: 55555,
    chasmIndex: 4,
    variation: 'moving',
    biomeId: 'frozen_expanse',
    difficulty: 4,
    entrySpeed: 20,
  });
  for (const p of bp.platforms) {
    if (p.moveAxis === 'none') continue;
    for (let t = 0; t <= 12; t += 0.25) {
      const pose = evaluatePlatformPose(p, t);
      if (p.moveAxis === 'x') {
        assert.ok(Math.abs(pose.x - p.x) <= p.moveAmp + 0.001);
        assert.equal(pose.y, p.y);
      } else {
        assert.ok(Math.abs(pose.y - p.y) <= p.moveAmp + 0.001);
        assert.equal(pose.x, p.x);
      }
    }
  }
});

// 13. Strict checkpoint numeric validation (NaN and Infinity must never enter runtime state)
test('Checkpoint validation rejects non-finite and fractional critical values', () => {
  const storage = makeMemoryStorage();
  const mgr = new CheckpointManager(storage);
  const captured = mgr.capture({
    chasmId: 'strict-checkpoint',
    chasmSeed: 88,
    chasmIndex: 2,
    variation: 'basic',
    biomeId: 'celestial_abyss',
    difficulty: 2,
    entrySpeed: 16,
    scoreAtEntry: 120,
    distanceAtEntry: 45,
    tokensAtEntry: 8,
    comboAtEntry: 3,
  });

  assert.equal(validateCheckpointSnapshot({ ...captured, difficulty: Number.NaN }), null);
  assert.equal(validateCheckpointSnapshot({ ...captured, entrySpeed: Number.POSITIVE_INFINITY }), null);
  assert.equal(validateCheckpointSnapshot({ ...captured, retryCount: Number.POSITIVE_INFINITY })?.retryCount, 0);
  assert.equal(validateCheckpointSnapshot({ ...captured, scoreAtEntry: Number.POSITIVE_INFINITY })?.scoreAtEntry, 0);
  assert.equal(validateCheckpointSnapshot({ ...captured, distanceAtEntry: Number.NaN })?.distanceAtEntry, 0);
  assert.equal(validateCheckpointSnapshot({ ...captured, tokensAtEntry: Number.POSITIVE_INFINITY })?.tokensAtEntry, 0);
  assert.equal(validateCheckpointSnapshot({ ...captured, savedAt: Number.NaN })?.savedAt === undefined, false);
  assert.equal(validateCheckpointSnapshot({ ...captured, chasmId: 'x'.repeat(129) }), null);
});

// 14. Blueprint validator rejects duplicate IDs, non-finite geometry and invalid motion values
test('Blueprint validation rejects duplicate IDs and corrupt platform numerics', () => {
  const valid = generateValidatedChasm({
    seed: 9090,
    chasmIndex: 4,
    variation: 'basic',
    difficulty: 2,
    entrySpeed: 16,
  });
  const duplicate = {
    ...valid,
    platforms: valid.platforms.map((p, i) => i === 1 ? { ...p, id: valid.platforms[0].id } : p),
  };
  assert.equal(validateChasmBlueprint(duplicate).valid, false);

  const nonFinite = {
    ...valid,
    platforms: valid.platforms.map((p, i) => i === 1 ? { ...p, y: Number.NaN } : p),
  };
  assert.equal(validateChasmBlueprint(nonFinite).valid, false);

  const invalidMotion = {
    ...valid,
    platforms: valid.platforms.map((p, i) => i === 1 ? { ...p, moveAmp: -2 } : p),
  };
  assert.equal(validateChasmBlueprint(invalidMotion).valid, false);
});

// 15. Endless progression keeps adding route complexity after tier five.
test('Endless chasm step count scales gradually beyond tier five', () => {
  assert.equal(getEndlessStepBonus(1), 0);
  assert.equal(getEndlessStepBonus(5), 0);
  assert.equal(getEndlessStepBonus(11), 1);
  assert.equal(getEndlessStepBonus(23), 3);
  assert.equal(getEndlessStepBonus(1000), 4);

  const early = generateValidatedChasm({
    seed: 12345,
    chasmIndex: 5,
    variation: 'basic',
    biomeId: 'celestial_abyss',
    difficulty: 5,
    entrySpeed: 24,
  });
  const deep = generateValidatedChasm({
    seed: 12345,
    chasmIndex: 29,
    variation: 'basic',
    biomeId: 'celestial_abyss',
    difficulty: 5,
    entrySpeed: 24,
  });
  assert.ok(deep.platforms.length >= early.platforms.length + 3);
  assert.equal(validateChasmBlueprint(deep).valid, true);
});

// 16. Endless run director guarantees variety and deterministic checkpoint continuation.
test('Endless director cycles biomes, avoids adjacent variation repeats, and resumes deterministically', () => {
  const first = new EndlessRunDirector();
  first.reset(0x1234abcd);
  const plans = Array.from({ length: 18 }, (_, i) => first.createPlan(i + 1, i * 95));

  assert.deepEqual(plans.slice(0, 7).map((p) => p.biomeId), BIOME_ORDER);
  for (let i = 1; i < plans.length; i++) {
    assert.notEqual(plans[i].variation, plans[i - 1].variation);
  }
  assert.ok(plans.every((p) => p.nextGap >= 62 && p.nextGap <= 116));
  for (let cycle = 0; cycle < 2; cycle++) {
    const cycleBiomes = plans.slice(cycle * 7, cycle * 7 + 7).map((p) => p.biomeId);
    assert.equal(new Set(cycleBiomes).size, 7);
  }

  const replay = new EndlessRunDirector();
  replay.reset(0x1234abcd);
  const replayed = Array.from({ length: 18 }, (_, i) => replay.createPlan(i + 1, i * 95));
  assert.deepEqual(replayed, plans);

  const resumed = new EndlessRunDirector();
  const checkpoint = plans[11];
  resumed.restorePrevious(checkpoint.seed, checkpoint.index, checkpoint.biomeId, checkpoint.variation);
  assert.deepEqual(resumed.createPlan(13, 12 * 95), plans[12]);
});

console.log(`\nALL ${passed} PARKOUR TESTS PASSED`);
