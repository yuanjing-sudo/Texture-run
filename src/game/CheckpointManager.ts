import type { ChasmBiomeId, ChasmVariation, CheckpointSnapshot, DifficultyTier } from './ParkourTypes';

const CHECKPOINT_STORAGE_KEY = 'texture_run_checkpoint_v1';
const CHECKPOINT_VERSION = 1;

const VALID_VARIATIONS: ReadonlySet<string> = new Set([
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
]);

const VALID_BIOMES: ReadonlySet<string> = new Set([
  'celestial_abyss',
  'crystal_depths',
  'molten_rift',
  'frozen_expanse',
  'slime_dimension',
  'sky_gardens',
  'neon_void',
]);

export function validateCheckpointSnapshot(input: unknown): CheckpointSnapshot | null {
  if (!input || typeof input !== 'object') return null;
  const o = input as Record<string, unknown>;
  if (o.version !== CHECKPOINT_VERSION) return null;
  if (typeof o.chasmId !== 'string' || o.chasmId.length === 0 || o.chasmId.length > 128) return null;
  if (typeof o.chasmSeed !== 'number' || !Number.isFinite(o.chasmSeed)) return null;
  if (typeof o.chasmIndex !== 'number' || !Number.isSafeInteger(o.chasmIndex) || o.chasmIndex < 1) return null;
  if (typeof o.variation !== 'string' || !VALID_VARIATIONS.has(o.variation)) return null;
  if (typeof o.biomeId !== 'string' || !VALID_BIOMES.has(o.biomeId)) return null;
  if (typeof o.difficulty !== 'number' || !Number.isInteger(o.difficulty) || o.difficulty < 1 || o.difficulty > 5) return null;
  if (typeof o.entrySpeed !== 'number' || !Number.isFinite(o.entrySpeed) || o.entrySpeed < 8 || o.entrySpeed > 45) return null;

  return {
    version: CHECKPOINT_VERSION,
    chasmId: o.chasmId,
    chasmSeed: o.chasmSeed >>> 0,
    chasmIndex: o.chasmIndex,
    variation: o.variation as ChasmVariation,
    biomeId: o.biomeId as ChasmBiomeId,
    difficulty: Math.round(o.difficulty) as DifficultyTier,
    entrySpeed: o.entrySpeed,
    runTimeAtEntry:
      typeof o.runTimeAtEntry === 'number' && Number.isFinite(o.runTimeAtEntry) && o.runTimeAtEntry >= 0
        ? o.runTimeAtEntry
        : undefined,
    goldenRushActiveAtEntry: typeof o.goldenRushActiveAtEntry === 'boolean' ? o.goldenRushActiveAtEntry : undefined,
    goldenRushTimerAtEntry:
      typeof o.goldenRushTimerAtEntry === 'number' && Number.isFinite(o.goldenRushTimerAtEntry) && o.goldenRushTimerAtEntry >= 0
        ? o.goldenRushTimerAtEntry
        : undefined,
    goldenRushChargeAtEntry:
      typeof o.goldenRushChargeAtEntry === 'number' && Number.isFinite(o.goldenRushChargeAtEntry)
        ? Math.max(0, Math.min(1, o.goldenRushChargeAtEntry))
        : undefined,
    savedAt:
      typeof o.savedAt === 'number' && Number.isFinite(o.savedAt) && o.savedAt >= 0
        ? o.savedAt
        : Date.now(),
    retryCount:
      typeof o.retryCount === 'number' && Number.isFinite(o.retryCount) && o.retryCount >= 0
        ? Math.min(Number.MAX_SAFE_INTEGER, Math.floor(o.retryCount))
        : 0,
    scoreAtEntry:
      typeof o.scoreAtEntry === 'number' && Number.isFinite(o.scoreAtEntry) && o.scoreAtEntry >= 0
        ? o.scoreAtEntry
        : 0,
    distanceAtEntry:
      typeof o.distanceAtEntry === 'number' && Number.isFinite(o.distanceAtEntry) && o.distanceAtEntry >= 0
        ? o.distanceAtEntry
        : 0,
    tokensAtEntry:
      typeof o.tokensAtEntry === 'number' && Number.isFinite(o.tokensAtEntry) && o.tokensAtEntry >= 0
        ? Math.min(Number.MAX_SAFE_INTEGER, Math.floor(o.tokensAtEntry))
        : 0,
    comboAtEntry:
      typeof o.comboAtEntry === 'number' && Number.isFinite(o.comboAtEntry) && o.comboAtEntry >= 0
        ? Math.min(Number.MAX_SAFE_INTEGER, Math.floor(o.comboAtEntry))
        : 0,
  };
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // private browsing / disabled storage
  }
  return null;
}

/**
 * Manages persistent deterministic chasm checkpoints.
 * Stores compact validated seeds & run state so the exact same chasm layout
 * can be retried indefinitely—even after a browser refresh.
 */
export class CheckpointManager {
  private storage: StorageLike | null;
  private active: CheckpointSnapshot | null = null;

  constructor(storage?: StorageLike | null) {
    this.storage = storage === undefined ? getDefaultStorage() : storage;
    this.active = this.loadFromStorage();
  }

  private loadFromStorage(): CheckpointSnapshot | null {
    if (!this.storage) return null;
    try {
      const raw = this.storage.getItem(CHECKPOINT_STORAGE_KEY);
      if (!raw) return null;
      return validateCheckpointSnapshot(JSON.parse(raw));
    } catch {
      return null;
    }
  }

  private persist() {
    if (!this.storage) return;
    try {
      if (this.active) {
        this.storage.setItem(CHECKPOINT_STORAGE_KEY, JSON.stringify(this.active));
      } else {
        this.storage.removeItem(CHECKPOINT_STORAGE_KEY);
      }
    } catch {
      // ignore quota/private-mode errors
    }
  }

  public capture(params: Omit<CheckpointSnapshot, 'version' | 'savedAt' | 'retryCount'>): CheckpointSnapshot {
    const snap: CheckpointSnapshot = {
      version: CHECKPOINT_VERSION,
      savedAt: Date.now(),
      retryCount: 0,
      ...params,
    };
    this.active = snap;
    this.persist();
    return { ...snap };
  }

  public incrementRetry(): number {
    if (!this.active) return 0;
    this.active.retryCount += 1;
    this.persist();
    return this.active.retryCount;
  }

  public getActive(): CheckpointSnapshot | null {
    return this.active ? { ...this.active } : null;
  }

  public hasRecoverableCheckpoint(): boolean {
    return this.active !== null;
  }

  public markCompleted(): CheckpointSnapshot | null {
    const done = this.active ? { ...this.active } : null;
    this.active = null;
    this.persist();
    return done;
  }

  public clear(): void {
    this.active = null;
    this.persist();
  }
}
