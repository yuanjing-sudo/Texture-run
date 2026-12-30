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
  private lastVariation: ChasmVariation | null = null;
  private biomeCycleCache = new Map<number, ChasmBiomeId[]>();

  reset(seed = Date.now()) {
    this.runSeed = (seed >>> 0) || 1;
    this.lastVariation = null;
    this.biomeCycleCache.clear();
  }

  /** Restore the exact run seed and sequence context after a checkpoint reload. */
  restorePrevious(
    chasmSeed: number,
    chasmIndex: number,
    variation: ChasmVariation
  ) {
    this.runSeed = (chasmSeed - Math.imul(chasmIndex, 0x85ebca6b)) >>> 0 || 1;
    this.lastVariation = variation;
    this.biomeCycleCache.clear();
  }

  createPlan(index: number, distance: number): EndlessChasmPlan {
    const safeIndex = Math.max(1, Math.floor(index));
    const rng = createRng((this.runSeed ^ Math.imul(safeIndex, 0x9e3779b1)) >>> 0);
    const difficulty = getDifficultyForChasm(safeIndex, distance);
    const biomeId = this.chooseBiome(safeIndex);
    const variation = this.chooseVariation(safeIndex, difficulty, rng);
    const seed = (this.runSeed + Math.imul(safeIndex, 0x85ebca6b)) >>> 0;

    // More frequent encounters at high run depth, but retain a readable recovery
    // section after every crossing. This is distance in the game's world metric.
    const tightening = Math.min(24, Math.max(0, safeIndex - 3) * 1.05);
    const nextGap = Math.round(THREE_WAY_MIN_GAP + rng() * 28 - tightening);
    this.lastVariation = variation;

    return { index: safeIndex, seed, biomeId, variation, difficulty, nextGap: Math.max(62, nextGap) };
  }

  private chooseBiome(index: number): ChasmBiomeId {
    const cycle = Math.floor((index - 1) / BIOME_ORDER.length);
    const slot = (index - 1) % BIOME_ORDER.length;
    return this.getBiomeCycle(cycle)[slot] ?? BIOME_ORDER[0];
  }

  /**
   * Cache each deterministic seven-biome permutation. The boundary adjustment
   * is applied to the whole cached cycle, not just its first lookup, so every
   * biome appears exactly once and adjacent cycles cannot repeat at the seam.
   */
  private getBiomeCycle(cycle: number): ChasmBiomeId[] {
    const cached = this.biomeCycleCache.get(cycle);
    if (cached) return cached;
    if (cycle === 0) {
      const initial = [...BIOME_ORDER];
      this.biomeCycleCache.set(0, initial);
      return initial;
    }

    const shuffled = [...BIOME_ORDER];
    const cycleRng = createRng((this.runSeed ^ Math.imul(cycle, 0xc2b2ae35)) >>> 0);
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(cycleRng() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const previousLast = this.getBiomeCycle(cycle - 1)[BIOME_ORDER.length - 1];
    if (shuffled[0] === previousLast) {
      [shuffled[0], shuffled[1]] = [shuffled[1], shuffled[0]];
    }
    this.biomeCycleCache.set(cycle, shuffled);
    return shuffled;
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
