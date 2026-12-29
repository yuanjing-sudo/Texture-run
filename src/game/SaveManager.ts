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

export function createDefaultSave(): SaveData {
  const materialFootsteps = {} as Record<MaterialId, number>;
  MATERIAL_ORDER.forEach((id) => {
    materialFootsteps[id] = 0;
  });

  return {
    version: 1,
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
  };
}

export class SaveManager {
  load(): SaveData {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultSave();
      const parsed = JSON.parse(raw) as Partial<SaveData>;
      const def = createDefaultSave();
      const merged: SaveData = {
        ...def,
        ...parsed,
        materialFootsteps: { ...def.materialFootsteps, ...(parsed.materialFootsteps ?? {}) },
        audio: { ...def.audio, ...(parsed.audio ?? {}) },
        challengeProgress: {
          ...def.challengeProgress,
          ...(parsed.challengeProgress ?? {}),
          daily: { ...(parsed.challengeProgress?.daily ?? {}) },
          weekly: { ...(parsed.challengeProgress?.weekly ?? {}) },
        },
      };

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
