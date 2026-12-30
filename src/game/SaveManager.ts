import { MATERIAL_ORDER } from './MaterialRegistry';
import type { MaterialId, SaveData } from './types';

const STORAGE_KEY = 'texture_run_save_v1';

export function getDailyKey(): string {
  const d = new Date();
  return `${d.getUTCFullYear()}-${d.getUTCMonth() + 1}-${d.getUTCDate()}`;
}

export function getWeeklyKey(): string {
  const d = new Date();
  const oneJan = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil((((d.getTime() - oneJan.getTime()) / 86400000) + oneJan.getUTCDay() + 1) / 7);
  return `${d.getUTCFullYear()}-W${week}`;
}

export const SAVE_SCHEMA_VERSION = 2;

export function createDefaultSave(): SaveData {
  const materialFootsteps = {} as Record<MaterialId, number>;
  MATERIAL_ORDER.forEach((id) => {
    materialFootsteps[id] = 0;
  });

  return {
    version: SAVE_SCHEMA_VERSION,
    bestScore: 0,
    bestDistance: 0,
    tokens: 40, // small welcome stash so players can explore customization early
    totalRuns: 0,
    totalDistance: 0,
    totalFootsteps: 0,
    totalBubblesPopped: 0,
    totalNearMisses: 0,
    totalGoldenRushes: 0,
    encounteredMaterials: ['sand'],
    materialFootsteps,
    discoveredCombos: [],
    unlockedSkins: ['mochi'],
    selectedSkin: 'mochi',
    unlockedTrails: ['none'],
    selectedTrail: 'none',
    claimedAchievements: [],
    claimedChallenges: [],
    challengeProgress: {
      dailyKey: getDailyKey(),
      weeklyKey: getWeeklyKey(),
      daily: {},
      weekly: {},
    },
    audio: {
      muted: false,
      masterVolume: 0.78,
      sfxVolume: 0.9,
      ambientVolume: 0.35,
    },
    quality: 'auto',
    totalChasmsCleared: 0,
    totalChasmRetries: 0,
    highestChasmDifficulty: 0,
  };
}

function safeNum(val: unknown, fallback: number, min = 0): number {
  return typeof val === 'number' && Number.isFinite(val) && val >= min ? val : fallback;
}

/**
 * Safely migrates v1 (or legacy unversioned) saves to v2 while preserving all unlocks,
 * footsteps, audio settings, and progress. Recovers gracefully from malformed fields.
 */
export function migrateSaveData(rawInput: unknown): SaveData {
  const def = createDefaultSave();
  if (!rawInput || typeof rawInput !== 'object') return def;
  const parsed = rawInput as Partial<SaveData>;

  const mergedSteps: Record<MaterialId, number> = { ...def.materialFootsteps };
  if (parsed.materialFootsteps && typeof parsed.materialFootsteps === 'object') {
    for (const id of MATERIAL_ORDER) {
      mergedSteps[id] = safeNum(parsed.materialFootsteps[id], 0);
    }
  }

  const merged: SaveData = {
    ...def,
    ...parsed,
    version: SAVE_SCHEMA_VERSION,
    bestScore: safeNum(parsed.bestScore, 0),
    bestDistance: safeNum(parsed.bestDistance, 0),
    tokens: Math.floor(safeNum(parsed.tokens, def.tokens)),
    totalRuns: Math.floor(safeNum(parsed.totalRuns, 0)),
    totalDistance: safeNum(parsed.totalDistance, 0),
    totalFootsteps: Math.floor(safeNum(parsed.totalFootsteps, 0)),
    totalBubblesPopped: Math.floor(safeNum(parsed.totalBubblesPopped, 0)),
    totalNearMisses: Math.floor(safeNum(parsed.totalNearMisses, 0)),
    totalGoldenRushes: Math.floor(safeNum(parsed.totalGoldenRushes, 0)),
    encounteredMaterials: Array.isArray(parsed.encounteredMaterials)
      ? parsed.encounteredMaterials.filter((m): m is MaterialId => MATERIAL_ORDER.includes(m))
      : def.encounteredMaterials,
    materialFootsteps: mergedSteps,
    discoveredCombos: Array.isArray(parsed.discoveredCombos) ? parsed.discoveredCombos : [],
    unlockedSkins: Array.isArray(parsed.unlockedSkins) && parsed.unlockedSkins.length > 0
      ? parsed.unlockedSkins
      : def.unlockedSkins,
    unlockedTrails: Array.isArray(parsed.unlockedTrails) && parsed.unlockedTrails.length > 0
      ? parsed.unlockedTrails
      : def.unlockedTrails,
    claimedAchievements: Array.isArray(parsed.claimedAchievements) ? parsed.claimedAchievements : [],
    claimedChallenges: Array.isArray(parsed.claimedChallenges) ? parsed.claimedChallenges : [],
    audio: {
      muted: typeof parsed.audio?.muted === 'boolean' ? parsed.audio.muted : def.audio.muted,
      masterVolume: Math.min(1, safeNum(parsed.audio?.masterVolume, def.audio.masterVolume)),
      sfxVolume: Math.min(1, safeNum(parsed.audio?.sfxVolume, def.audio.sfxVolume)),
      ambientVolume: Math.min(1, safeNum(parsed.audio?.ambientVolume, def.audio.ambientVolume)),
    },
    challengeProgress: {
      dailyKey: typeof parsed.challengeProgress?.dailyKey === 'string' ? parsed.challengeProgress.dailyKey : def.challengeProgress.dailyKey,
      weeklyKey: typeof parsed.challengeProgress?.weeklyKey === 'string' ? parsed.challengeProgress.weeklyKey : def.challengeProgress.weeklyKey,
      daily: parsed.challengeProgress?.daily && typeof parsed.challengeProgress.daily === 'object'
        ? { ...parsed.challengeProgress.daily }
        : {},
      weekly: parsed.challengeProgress?.weekly && typeof parsed.challengeProgress.weekly === 'object'
        ? { ...parsed.challengeProgress.weekly }
        : {},
    },
    totalChasmsCleared: Math.floor(safeNum(parsed.totalChasmsCleared, 0)),
    totalChasmRetries: Math.floor(safeNum(parsed.totalChasmRetries, 0)),
    highestChasmDifficulty: Math.floor(safeNum(parsed.highestChasmDifficulty, 0)),
  };

  if (merged.encounteredMaterials.length === 0) {
    merged.encounteredMaterials = ['sand'];
  }

  const dk = getDailyKey();
  if (merged.challengeProgress.dailyKey !== dk) {
    merged.challengeProgress.dailyKey = dk;
    merged.challengeProgress.daily = {};
    merged.claimedChallenges = merged.claimedChallenges.filter((id) => !id.startsWith('d_'));
  }
  const wk = getWeeklyKey();
  if (merged.challengeProgress.weeklyKey !== wk) {
    merged.challengeProgress.weeklyKey = wk;
    merged.challengeProgress.weekly = {};
    merged.claimedChallenges = merged.claimedChallenges.filter((id) => !id.startsWith('w_'));
  }
  return merged;
}

export class SaveManager {
  load(): SaveData {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultSave();
      return migrateSaveData(JSON.parse(raw));
    } catch {
      return createDefaultSave();
    }
  }

  save(data: SaveData): void {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // ignore quota/private-mode errors cleanly
    }
  }

  reset(): SaveData {
    const fresh = createDefaultSave();
    this.save(fresh);
    return fresh;
  }
}
