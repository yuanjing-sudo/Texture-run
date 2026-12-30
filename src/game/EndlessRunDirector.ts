import {
  ALL_VARIATIONS,
  BIOME_ORDER,
  createRng,
  getDifficultyForChasm,
  pickWeightedVariation,
} from './ChasmGenerator';
import type { ChasmBiomeId, ChasmVariation, DifficultyTier } from './ParkourTypes';

export interface EndlessChasmPlan {
  index: number;
  seed: number;
  biomeId: ChasmBiomeId;
  variation: ChasmVariation;
  difficulty: DifficultyTier;
  nextGap: number;
}

/**
 * Run-scoped procedural director. It creates an endless sequence with controlled
 * variety: every biome appears once per seven-chasm cycle, adjacent variations
 * never repeat, and the intermission rhythm tightens gradually without collapsing
 * into an unfair stream of back-to-back gaps.
 */
export class EndlessRunDirector {
  private runSeed = 1;
  private lastBiome: ChasmBiomeId | null = null;
  private lastVariation: ChasmVariation | null = null;

  reset(seed = Date.now()) {
    this.runSeed = (seed >>> 0) || 1;
    this.lastBiome = null;
    this.lastVariation = null;
  }

  /** Restore the exact run seed and sequence context after a checkpoint reload. */
  restorePrevious(
    chasmSeed: number,
    chasmIndex: number,
    biomeId: ChasmBiomeId,
    variation: ChasmVariation
  ) {
    this.runSeed = (chasmSeed - Math.imul(chasmIndex, 0x85ebca6b)) >>> 0 || 1;
    this.lastBiome = biomeId;
    this.lastVariation = variation;
  }

  createPlan(index: number, distance: number): EndlessChasmPlan {
    const safeIndex = Math.max(1, Math.floor(index));
    const rng = createRng((this.runSeed ^ Math.imul(safeIndex, 0x9e3779b1)) >>> 0);
    const difficulty = getDifficultyForChasm(safeIndex, distance);
    const biomeId = this.chooseBiome(safeIndex, rng);
    const variation = this.chooseVariation(safeIndex, difficulty, rng);
    const seed = (this.runSeed + Math.imul(safeIndex, 0x85ebca6b)) >>> 0;

    // More frequent encounters at high run depth, but retain a readable recovery
    // section after every crossing. This is distance in the game's world metric.
    const tightening = Math.min(24, Math.max(0, safeIndex - 3) * 1.05);
    const nextGap = Math.round(THREE_WAY_MIN_GAP + rng() * 28 - tightening);
    this.lastBiome = biomeId;
    this.lastVariation = variation;

    return { index: safeIndex, seed, biomeId, variation, difficulty, nextGap: Math.max(62, nextGap) };
  }

  private chooseBiome(index: number, rng: () => number): ChasmBiomeId {
    const cycle = Math.floor((index - 1) / BIOME_ORDER.length);
    const slot = (index - 1) % BIOME_ORDER.length;
    if (cycle === 0) {
      return BIOME_ORDER[slot];
    }

    const shuffled = [...BIOME_ORDER];
    const cycleRng = createRng((this.runSeed ^ Math.imul(cycle, 0xc2b2ae35)) >>> 0);
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(cycleRng() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    // Prevent a cycle boundary from repeating the previous biome.
    if (slot === 0 && shuffled[0] === this.lastBiome) {
      [shuffled[0], shuffled[1]] = [shuffled[1], shuffled[0]];
    }
    return shuffled[slot] ?? BIOME_ORDER[Math.floor(rng() * BIOME_ORDER.length)];
  }

  private chooseVariation(
    index: number,
    difficulty: DifficultyTier,
    rng: () => number
  ): ChasmVariation {
    if (index === 1) return 'basic';
    if (index === 2) return 'material_challenge';

    let candidate = pickWeightedVariation(rng, difficulty, index);
    if (candidate === this.lastVariation) {
      const start = ALL_VARIATIONS.indexOf(candidate);
      candidate = ALL_VARIATIONS[(start + 1 + Math.floor(rng() * (ALL_VARIATIONS.length - 1))) % ALL_VARIATIONS.length];
      if (candidate === this.lastVariation) {
        candidate = ALL_VARIATIONS[(start + 1) % ALL_VARIATIONS.length];
      }
    }
    return candidate;
  }
}

const THREE_WAY_MIN_GAP = 88;
