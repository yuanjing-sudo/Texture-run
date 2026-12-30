import { getDifficultyParams, validateChasmBlueprint } from './ChallengeValidator';
import { computeMaxJumpGap, getMaterialPhysics } from './PlatformPhysics';
import type {
  ChasmBiomeId,
  ChasmBiomeTheme,
  ChasmBlueprint,
  ChasmPlatformBlueprint,
  ChasmTokenBlueprint,
  ChasmVariation,
  DifficultyTier,
} from './ParkourTypes';
import type { MaterialId } from './types';

export const BIOME_ORDER: ChasmBiomeId[] = [
  'celestial_abyss',
  'crystal_depths',
  'molten_rift',
  'frozen_expanse',
  'slime_dimension',
  'sky_gardens',
  'neon_void',
];

export const CHASM_BIOMES: Record<ChasmBiomeId, ChasmBiomeTheme> = {
  celestial_abyss: {
    id: 'celestial_abyss',
    name: 'Celestial Abyss',
    skyTop: '#38bdf8',
    skyBottom: '#e0f2fe',
    fogColor: '#cfe9ff',
    fogDensity: 0.0068,
    abyssColor: '#f8fafc',
    abyssGlow: '#bae6fd',
    keyColor: '#fff6e0',
    keyIntensity: 2.6,
    hemiSky: '#dbeafe',
    hemiGround: '#93c5fd',
    rimColor: '#fde047',
    accentColor: '#38bdf8',
    cliffColor: '#cbd5e1',
    particleColor: '#ffffff',
    primaryMaterials: ['foam', 'snow', 'sand', 'velvet', 'crystal'],
    ambientToneHz: 261.63,
  },
  crystal_depths: {
    id: 'crystal_depths',
    name: 'Crystal Depths',
    skyTop: '#0f172a',
    skyBottom: '#1e3a8a',
    fogColor: '#172554',
    fogDensity: 0.0076,
    abyssColor: '#0c4a6e',
    abyssGlow: '#22d3ee',
    keyColor: '#e0f2fe',
    keyIntensity: 2.35,
    hemiSky: '#67e8f9',
    hemiGround: '#4c1d95',
    rimColor: '#c084fc',
    accentColor: '#22d3ee',
    cliffColor: '#312e81',
    particleColor: '#a5f3fc',
    primaryMaterials: ['crystal', 'ice', 'chrome', 'velvet', 'bubblewrap'],
    ambientToneHz: 293.66,
  },
  molten_rift: {
    id: 'molten_rift',
    name: 'Molten Rift',
    skyTop: '#1f0b09',
    skyBottom: '#9a3412',
    fogColor: '#7c2d12',
    fogDensity: 0.0078,
    abyssColor: '#ea580c',
    abyssGlow: '#fde047',
    keyColor: '#fed7aa',
    keyIntensity: 2.5,
    hemiSky: '#fdba74',
    hemiGround: '#9a3412',
    rimColor: '#fb923c',
    accentColor: '#fb923c',
    cliffColor: '#291c1a',
    particleColor: '#fdba74',
    primaryMaterials: ['lava', 'clay', 'pebbles', 'chrome', 'honey'],
    ambientToneHz: 146.83,
  },
  frozen_expanse: {
    id: 'frozen_expanse',
    name: 'Frozen Expanse',
    skyTop: '#1e3a5f',
    skyBottom: '#bae6fd',
    fogColor: '#9dd6f5',
    fogDensity: 0.0072,
    abyssColor: '#e0f2fe',
    abyssGlow: '#38bdf8',
    keyColor: '#f0f9ff',
    keyIntensity: 2.45,
    hemiSky: '#bae6fd',
    hemiGround: '#3b82f6',
    rimColor: '#67e8f9',
    accentColor: '#7dd3fc',
    cliffColor: '#64748b',
    particleColor: '#f0f9ff',
    primaryMaterials: ['ice', 'snow', 'crystal', 'water', 'chrome'],
    ambientToneHz: 220.0,
  },
  slime_dimension: {
    id: 'slime_dimension',
    name: 'Slime Dimension',
    skyTop: '#14532d',
    skyBottom: '#a3e635',
    fogColor: '#65a30d',
    fogDensity: 0.0078,
    abyssColor: '#22c55e',
    abyssGlow: '#d9f99d',
    keyColor: '#fef9c3',
    keyIntensity: 2.4,
    hemiSky: '#bef264',
    hemiGround: '#15803d',
    rimColor: '#f472b6',
    accentColor: '#4ade80',
    cliffColor: '#166534',
    particleColor: '#d9f99d',
    primaryMaterials: ['slime', 'jelly', 'bubblewrap', 'honey', 'foam'],
    ambientToneHz: 246.94,
  },
  sky_gardens: {
    id: 'sky_gardens',
    name: 'Sky Gardens',
    skyTop: '#0284c7',
    skyBottom: '#fef3c7',
    fogColor: '#d6f5e3',
    fogDensity: 0.0066,
    abyssColor: '#0ea5e9',
    abyssGlow: '#bae6fd',
    keyColor: '#fffbeb',
    keyIntensity: 2.55,
    hemiSky: '#bae6fd',
    hemiGround: '#4ade80',
    rimColor: '#fde047',
    accentColor: '#34d399',
    cliffColor: '#57534e',
    particleColor: '#bbf7d0',
    primaryMaterials: ['moss', 'grass', 'leaves', 'water', 'pebbles'],
    ambientToneHz: 277.18,
  },
  neon_void: {
    id: 'neon_void',
    name: 'Neon Void',
    skyTop: '#09071a',
    skyBottom: '#3b0764',
    fogColor: '#1e1b4b',
    fogDensity: 0.0075,
    abyssColor: '#1e1b4b',
    abyssGlow: '#ec4899',
    keyColor: '#f5d0fe',
    keyIntensity: 2.25,
    hemiSky: '#818cf8',
    hemiGround: '#ec4899',
    rimColor: '#22d3ee',
    accentColor: '#f472b6',
    cliffColor: '#1e1b4b',
    particleColor: '#f9a8d4',
    primaryMaterials: ['chrome', 'confetti', 'crystal', 'jelly', 'carpet'],
    ambientToneHz: 196.0,
  },
};

export const ALL_VARIATIONS: ChasmVariation[] = [
  'basic',
  'ascending',
  'descending',
  'branching',
  'moving',
  'disappearing',
  'material_challenge',
  'multi_stage',
  'precision',
  'gauntlet',
];

/** Fast deterministic seeded PRNG (Mulberry32) */
export function createRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function rngRange(rng: () => number, min: number, max: number): number {
  return min + rng() * (max - min);
}

function rngPick<T>(rng: () => number, list: T[]): T {
  return list[Math.floor(rng() * list.length)];
}

export function getDifficultyForChasm(chasmIndex: number, distanceMeters: number): DifficultyTier {
  const score = chasmIndex * 0.72 + distanceMeters / 220;
  if (score < 1.8) return 1;
  if (score < 3.6) return 2;
  if (score < 6.0) return 3;
  if (score < 9.0) return 4;
  return 5;
}

export function pickWeightedVariation(rng: () => number, tier: DifficultyTier, chasmIndex: number): ChasmVariation {
  // Always welcome players cleanly on the first chasm with an iconic approachable crossing
  if (chasmIndex === 1) return 'basic';
  if (chasmIndex === 2) return 'material_challenge';

  const weights: Array<[ChasmVariation, number]> = [
    ['basic', tier === 1 ? 28 : 10],
    ['ascending', tier <= 2 ? 16 : 14],
    ['descending', tier <= 2 ? 14 : 13],
    ['material_challenge', 16],
    ['branching', tier >= 2 ? 14 : 8],
    ['moving', tier >= 2 ? 15 : 6],
    ['disappearing', tier >= 2 ? 14 : 5],
    ['multi_stage', tier >= 3 ? 16 : 4],
    ['precision', tier >= 2 ? 13 : 5],
    ['gauntlet', tier >= 3 ? 14 : 3],
  ];
  const total = weights.reduce((acc, [, w]) => acc + w, 0);
  let r = rng() * total;
  for (const [v, w] of weights) {
    r -= w;
    if (r <= 0) return v;
  }
  return 'basic';
}

export function pickBiomeForChasm(rng: () => number, chasmIndex: number): ChasmBiomeId {
  // Guarantee rich biome diversity right away before randomizing
  if (chasmIndex <= BIOME_ORDER.length) {
    return BIOME_ORDER[(chasmIndex - 1) % BIOME_ORDER.length];
  }
  return rngPick(rng, BIOME_ORDER);
}

const LANE_OFFSETS = [-2.6, 0, 2.6];

const ALL_PARKOUR_MATERIALS: MaterialId[] = [
  'sand', 'slime', 'foam', 'bubblewrap', 'chrome', 'carpet', 'jelly', 'crystal',
  'water', 'leaves', 'snow', 'honey', 'lava', 'velvet', 'moss', 'pebbles',
  'confetti', 'clay', 'ice', 'grass',
];

/**
 * Tier five is not a ceiling: deeper endless runs gradually add more steps
 * to each crossing while the reachability validator still checks every jump.
 */
export function getEndlessStepBonus(chasmIndex: number): number {
  return Math.min(4, Math.floor(Math.max(0, chasmIndex - 5) / 6));
}

function buildLayoutOnce(
  seed: number,
  chasmIndex: number,
  variation: ChasmVariation,
  biomeId: ChasmBiomeId,
  difficulty: DifficultyTier,
  entrySpeed: number
): ChasmBlueprint {
  const rng = createRng(seed);
  const dp = getDifficultyParams(difficulty);
  const biome = CHASM_BIOMES[biomeId];
  const platforms: ChasmPlatformBlueprint[] = [];
  const tokens: ChasmTokenBlueprint[] = [];

  const entryLength = 9.0;
  const exitLength = 11.0;
  const entryMat: MaterialId = biome.primaryMaterials[0];
  const exitMat: MaterialId = biome.primaryMaterials[1] ?? biome.primaryMaterials[0];

  const entry: ChasmPlatformBlueprint = {
    id: 'entry',
    kind: 'entry',
    material: entryMat,
    x: 0,
    y: 0,
    zOffset: -entryLength * 0.5,
    width: 8.6,
    length: entryLength,
    thickness: 2.2,
    moveAxis: 'none',
    moveAmp: 0,
    moveSpeed: 0,
    movePhase: 0,
    disappearDelay: 0,
    routeIndex: 0,
    isBonusRoute: false,
    hasCheckpointGate: true,
  };
  platforms.push(entry);

  let prev = entry;
  let currZFront = -entryLength;
  let currY = 0;
  let minY = 0;
  let stepCounter = 0;

  const pushStep = (opts: {
    x: number;
    dy: number;
    gapZ: number;
    width: number;
    length: number;
    material: MaterialId;
    kind?: ChasmPlatformBlueprint['kind'];
    moveAxis?: 'none' | 'x' | 'y';
    moveAmp?: number;
    moveSpeed?: number;
    disappearDelay?: number;
    isBonusRoute?: boolean;
    routeIndex?: number;
    addToken?: boolean;
    fromPlatform?: ChasmPlatformBlueprint;
  }): ChasmPlatformBlueprint => {
    const src = opts.fromPlatform ?? prev;
    const physSrc = getMaterialPhysics(src.material);
    const maxSafeGap = computeMaxJumpGap(
      Math.max(12.5, entrySpeed * physSrc.speedMult),
      opts.dy,
      physSrc.jumpBoost,
      0.72
    );
    const clampedGap = Math.max(2.6, Math.min(opts.gapZ, Math.max(2.8, maxSafeGap)));
    const zCenter = src.zOffset - src.length * 0.5 - clampedGap - opts.length * 0.5;
    const yVal = Math.max(-5.2, Math.min(7.5, src.y + opts.dy));
    if (yVal < minY) minY = yVal;

    const id = `p_${stepCounter++}`;
    const p: ChasmPlatformBlueprint = {
      id,
      kind: opts.kind ?? 'solid',
      material: opts.material,
      x: opts.x,
      y: Math.round(yVal * 100) / 100,
      zOffset: Math.round(zCenter * 100) / 100,
      width: Math.round(opts.width * 100) / 100,
      length: Math.round(opts.length * 100) / 100,
      thickness: opts.kind === 'safe_rest' ? 2.4 : 1.35,
      moveAxis: opts.moveAxis ?? 'none',
      moveAmp: opts.moveAmp ?? 0,
      moveSpeed: opts.moveSpeed ?? 0,
      movePhase: Math.round(rng() * Math.PI * 2 * 100) / 100,
      disappearDelay: opts.disappearDelay ?? dp.disappearDelay,
      routeIndex: opts.routeIndex ?? 0,
      isBonusRoute: !!opts.isBonusRoute,
    };
    platforms.push(p);

    if (opts.addToken !== false) {
      tokens.push({
        id: `t_${id}`,
        x: p.x,
        y: p.y + 1.15,
        zOffset: p.zOffset,
        bonus: !!opts.isBonusRoute,
      });
    }
    return p;
  };

  const baseCount = Math.round(rngRange(rng, dp.platformCountMin, dp.platformCountMax));
  const count = baseCount + getEndlessStepBonus(chasmIndex);

  if (variation === 'multi_stage') {
    const firstStage = Math.max(2, Math.floor(count * 0.5));
    const secondStage = Math.max(2, count - firstStage);

    for (let i = 0; i < firstStage; i++) {
      const mat = rngPick(rng, biome.primaryMaterials);
      const laneX = rngPick(rng, LANE_OFFSETS) * (i === 0 ? 0 : 1);
      const gap = rngRange(rng, dp.minGapZ, dp.maxGapZ * 0.92);
      const dy = rngRange(rng, -0.8, dp.maxStepUp * 0.72);
      prev = pushStep({
        x: laneX,
        dy,
        gapZ: gap,
        width: rngRange(rng, dp.minPlatformWidth, dp.maxPlatformWidth),
        length: rngRange(rng, dp.minPlatformLength, dp.maxPlatformLength),
        material: mat,
        kind: i % 2 === 1 && difficulty >= 2 ? 'disappearing' : 'solid',
        disappearDelay: dp.disappearDelay + 0.12,
      });
      currY = prev.y;
      currZFront = prev.zOffset - prev.length * 0.5;
    }

    // Intermediate safe rest island!
    prev = pushStep({
      x: 0,
      dy: Math.max(-0.8, Math.min(0.8, -currY * 0.5)),
      gapZ: rngRange(rng, 3.2, 4.4),
      width: 6.4,
      length: 6.8,
      material: 'foam',
      kind: 'safe_rest',
      addToken: true,
    });
    currY = prev.y;

    for (let i = 0; i < secondStage; i++) {
      const mat = rngPick(rng, biome.primaryMaterials);
      const isMove = i === 1 && difficulty >= 2;
      const laneX = isMove ? 0 : rngPick(rng, LANE_OFFSETS);
      prev = pushStep({
        x: laneX,
        dy: rngRange(rng, -1.0, dp.maxStepUp * 0.78),
        gapZ: rngRange(rng, dp.minGapZ, dp.maxGapZ * 0.94),
        width: rngRange(rng, dp.minPlatformWidth, dp.maxPlatformWidth),
        length: rngRange(rng, dp.minPlatformLength, dp.maxPlatformLength),
        material: mat,
        kind: isMove ? 'moving_x' : 'solid',
        moveAxis: isMove ? 'x' : 'none',
        moveAmp: isMove ? dp.moveAmpX * 0.75 : 0,
        moveSpeed: isMove ? rngRange(rng, dp.moveSpeedMin, dp.moveSpeedMax) : 0,
      });
      currY = prev.y;
      currZFront = prev.zOffset - prev.length * 0.5;
    }
  } else if (variation === 'branching') {
    const pairs = Math.max(3, Math.min(5, Math.floor(count * 0.75) + 1));
    let leftBranch = prev;
    let rightBranch = prev;
    for (let i = 0; i < pairs; i++) {
      const gap = rngRange(rng, dp.minGapZ, dp.maxGapZ * 0.88);
      const mainMat = rngPick(rng, biome.primaryMaterials);
      const bonusMat = rngPick(rng, ['crystal', 'confetti', 'ice', 'foam', 'jelly'] as MaterialId[]);

      // Safe main route (left/center)
      const mainX = i === 0 ? -1.4 : -2.2 + (i % 2) * 0.8;
      leftBranch = pushStep({
        fromPlatform: leftBranch,
        x: mainX,
        dy: rngRange(rng, -0.5, 0.75),
        gapZ: gap,
        width: Math.max(3.2, dp.minPlatformWidth + 0.5),
        length: Math.max(4.6, dp.minPlatformLength + 0.4),
        material: mainMat,
        routeIndex: 0,
        isBonusRoute: false,
      });

      // Narrower optional high-reward bonus route (right)
      const bonusX = 2.6;
      rightBranch = pushStep({
        fromPlatform: rightBranch,
        x: bonusX,
        dy: rngRange(rng, 0.25, 0.9),
        gapZ: gap,
        width: Math.max(2.3, dp.minPlatformWidth - 0.35),
        length: Math.max(4.2, dp.minPlatformLength - 0.3),
        material: bonusMat,
        routeIndex: 1,
        isBonusRoute: true,
        addToken: true,
      });
      // Extra bonus token gem arc above bonus route
      tokens.push({
        id: `tb_${i}`,
        x: bonusX,
        y: rightBranch.y + 2.2,
        zOffset: rightBranch.zOffset,
        bonus: true,
      });
    }
    prev = leftBranch;
    currY = prev.y;
    currZFront = Math.min(
      leftBranch.zOffset - leftBranch.length * 0.5,
      rightBranch.zOffset - rightBranch.length * 0.5
    );
  } else {
    let lastX = 0;
    for (let i = 0; i < count; i++) {
      let mat: MaterialId;
      if (variation === 'material_challenge') {
        const idx = (chasmIndex * 3 + i * 2) % ALL_PARKOUR_MATERIALS.length;
        mat = ALL_PARKOUR_MATERIALS[idx];
      } else {
        mat = rngPick(rng, biome.primaryMaterials);
      }

      let dy = 0;
      let kind: ChasmPlatformBlueprint['kind'] = 'solid';
      let moveAxis: 'none' | 'x' | 'y' = 'none';
      let moveAmp = 0;
      let moveSpeed = 0;
      let width = rngRange(rng, dp.minPlatformWidth, dp.maxPlatformWidth);
      let length = rngRange(rng, dp.minPlatformLength, dp.maxPlatformLength);
      let x = 0;

      if (variation === 'ascending') {
        dy = rngRange(rng, 0.5, Math.min(1.15, dp.maxStepUp * 0.85));
        x = i === 0 ? 0 : Math.max(-2.6, Math.min(2.6, lastX + (rng() > 0.5 ? 2.1 : -2.1)));
      } else if (variation === 'descending') {
        const mid = count * 0.5;
        if (i < mid) {
          dy = -rngRange(rng, 0.7, Math.min(1.5, dp.maxStepDown * 0.75));
        } else {
          dy = rngRange(rng, 0.55, Math.min(1.1, dp.maxStepUp * 0.82));
        }
        x = rngPick(rng, LANE_OFFSETS) * (i === 0 ? 0 : 0.85);
      } else if (variation === 'moving') {
        const vertical = i % 2 === 1;
        kind = vertical ? 'moving_y' : 'moving_x';
        moveAxis = vertical ? 'y' : 'x';
        moveAmp = vertical ? dp.moveAmpY * 0.78 : dp.moveAmpX * 0.8;
        moveSpeed = rngRange(rng, dp.moveSpeedMin, dp.moveSpeedMax);
        width = Math.max(width, 3.2);
        length = Math.max(length, 4.6);
        x = 0;
        dy = vertical ? 0.15 : rngRange(rng, -0.45, 0.55);
      } else if (variation === 'disappearing') {
        kind = i === 0 ? 'solid' : 'disappearing';
        x = i === 0 ? 0 : Math.max(-2.6, Math.min(2.6, lastX + (rng() > 0.5 ? 2.2 : -2.2)));
        dy = rngRange(rng, -0.5, 0.65);
        length = Math.max(length, 4.5);
      } else if (variation === 'material_challenge') {
        // Showcase bold material shifts straight down approachable rhythm lanes
        x = i === 0 ? 0 : Math.max(-2.6, Math.min(2.6, lastX + (i % 2 === 0 ? -2.2 : 2.2)));
        dy = rngRange(rng, -0.45, 0.75);
        width = Math.max(width, 3.1);
      } else if (variation === 'precision') {
        // Narrow, deliberate zig-zag landings. Gaps stay below the normal safe envelope.
        x = i === 0 ? 0 : LANE_OFFSETS[(i + chasmIndex - 1) % LANE_OFFSETS.length];
        dy = rngRange(rng, -0.42, 0.62);
        width = Math.max(2.05, dp.minPlatformWidth - 0.18);
        length = Math.max(3.45, dp.minPlatformLength - 0.55);
        if (i > 0 && i % 4 === 3 && difficulty >= 3) {
          kind = 'disappearing';
          length = Math.max(length, 4.5);
        }
      } else if (variation === 'gauntlet') {
        // A readable three-beat rhythm: stable setup, moving target, then crumble.
        x = i === 0 ? 0 : LANE_OFFSETS[(i + chasmIndex) % LANE_OFFSETS.length];
        dy = rngRange(rng, -0.48, 0.68);
        if (i % 3 === 1 && difficulty >= 2) {
          kind = 'moving_x';
          moveAxis = 'x';
          x = 0; // Keep the full oscillation envelope safely inside the track.
          moveAmp = dp.moveAmpX * 0.62;
          moveSpeed = rngRange(rng, dp.moveSpeedMin, dp.moveSpeedMax);
          width = Math.max(width, 3.2);
          length = Math.max(length, 4.6);
        } else if (i % 3 === 2 && difficulty >= 2) {
          kind = 'disappearing';
          length = Math.max(length, 4.5);
        } else {
          width = Math.max(width, 3.0);
        }
      } else {
        // Basic generous crossing
        x = i === 0 ? 0 : Math.max(-2.4, Math.min(2.4, lastX + (rng() - 0.5) * 3.4));
        dy = rngRange(rng, -0.4, 0.55);
        width = Math.max(width, 3.5);
        length = Math.max(length, 5.2);
      }

      const gapScale =
        variation === 'basic' ? 0.85 :
        variation === 'precision' ? 0.78 :
        variation === 'gauntlet' ? 0.82 : 0.94;
      const gap = rngRange(rng, dp.minGapZ, dp.maxGapZ * gapScale);
      prev = pushStep({
        x,
        dy,
        gapZ: gap,
        width,
        length,
        material: mat,
        kind,
        moveAxis,
        moveAmp,
        moveSpeed,
        disappearDelay: dp.disappearDelay,
      });
      lastX = prev.x;
      currY = prev.y;
      currZFront = prev.zOffset - prev.length * 0.5;
    }
  }

  // Smooth exit platform anchored back toward reasonable elevation
  const exitGap = Math.max(2.8, Math.min(4.8, dp.minGapZ + 0.6));
  const exitY = 0;
  const maxStepToExit = 0.85;
  const clampedExitY = Math.abs(currY - exitY) <= maxStepToExit ? exitY : currY + Math.sign(exitY - currY) * maxStepToExit;
  const exitZ = currZFront - exitGap - exitLength * 0.5;
  const exit: ChasmPlatformBlueprint = {
    id: 'exit',
    kind: 'exit',
    material: exitMat,
    x: 0,
    y: Math.round(clampedExitY * 100) / 100,
    zOffset: Math.round(exitZ * 100) / 100,
    width: 8.6,
    length: exitLength,
    thickness: 2.2,
    moveAxis: 'none',
    moveAmp: 0,
    moveSpeed: 0,
    movePhase: 0,
    disappearDelay: 0,
    routeIndex: 0,
    isBonusRoute: false,
    hasExitGate: true,
  };
  platforms.push(exit);

  const totalLength = Math.abs(exit.zOffset - exit.length * 0.5);

  return {
    chasmId: `chasm_${chasmIndex}_${seed >>> 0}`,
    seed: seed >>> 0,
    chasmIndex,
    variation,
    biomeId,
    difficulty,
    entrySpeed,
    entryY: 0,
    exitY: exit.y,
    totalLength: Math.round(totalLength * 100) / 100,
    minY: Math.min(minY, exit.y),
    platforms,
    tokens,
    validated: false,
  };
}

/**
 * Generates a guaranteed-fair, validator-verified ChasmBlueprint deterministically from its seed.
 * Retries with derived salts up to 16 times; falls back to a guaranteed-valid basic span if needed.
 */
export function generateValidatedChasm(params: {
  seed: number;
  chasmIndex: number;
  variation?: ChasmVariation;
  biomeId?: ChasmBiomeId;
  difficulty: DifficultyTier;
  entrySpeed: number;
}): ChasmBlueprint {
  const baseRng = createRng(params.seed);
  const variation = params.variation ?? pickWeightedVariation(baseRng, params.difficulty, params.chasmIndex);
  const biomeId = params.biomeId ?? pickBiomeForChasm(baseRng, params.chasmIndex);

  for (let attempt = 0; attempt < 16; attempt++) {
    const attemptSeed = (params.seed + attempt * 7919) >>> 0;
    const bp = buildLayoutOnce(
      attemptSeed,
      params.chasmIndex,
      variation,
      biomeId,
      params.difficulty,
      params.entrySpeed
    );
    const result = validateChasmBlueprint(bp);
    if (result.valid) {
      bp.validated = true;
      return bp;
    }
  }

  // Deterministic guaranteed-valid safety fallback (generous basic crossing)
  const fallback = buildLayoutOnce(
    (params.seed ^ 0x9e3779b9) >>> 0,
    params.chasmIndex,
    'basic',
    biomeId,
    1,
    Math.max(14.5, params.entrySpeed)
  );
  fallback.validated = validateChasmBlueprint(fallback).valid;
  return fallback;
}
