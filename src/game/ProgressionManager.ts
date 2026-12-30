import {
  ACHIEVEMENTS,
  CHARACTER_SKINS,
  DAILY_CHALLENGES,
  TRAILS,
  WEEKLY_CHALLENGES,
} from './MaterialRegistry';
import { SaveManager } from './SaveManager';
import type { AchievementDef, MaterialId, SaveData } from './types';

export class ProgressionManager {
  private saver = new SaveManager();
  public data: SaveData;
  private onChange?: (data: SaveData) => void;

  constructor(onChange?: (data: SaveData) => void) {
    this.data = this.saver.load();
    this.onChange = onChange;
  }

  private emit() {
    this.saver.save(this.data);
    this.onChange?.({ ...this.data });
  }

  recordFootstep(materialId: MaterialId) {
    this.data.totalFootsteps += 1;
    this.data.materialFootsteps[materialId] = (this.data.materialFootsteps[materialId] ?? 0) + 1;
    if (!this.data.encounteredMaterials.includes(materialId)) {
      this.data.encounteredMaterials.push(materialId);
    }
    this.bumpChallenge('footsteps', 1);
  }

  recordBubblePop(count = 1) {
    this.data.totalBubblesPopped += count;
    this.bumpChallenge('bubbles', count);
  }

  recordNearMiss() {
    this.data.totalNearMisses += 1;
    this.bumpChallenge('near_miss', 1);
  }

  recordGoldenRush() {
    this.data.totalGoldenRushes += 1;
  }

  recordChasmCleared(difficulty: number) {
    this.data.totalChasmsCleared = (this.data.totalChasmsCleared ?? 0) + 1;
    this.data.highestChasmDifficulty = Math.max(
      this.data.highestChasmDifficulty ?? 0,
      difficulty
    );
    this.emit();
  }

  recordChasmRetry() {
    this.data.totalChasmRetries = (this.data.totalChasmRetries ?? 0) + 1;
    this.emit();
  }

  discoverLabCombo(comboId: string): boolean {
    if (this.data.discoveredCombos.includes(comboId)) return false;
    this.data.discoveredCombos.push(comboId);
    this.data.tokens += 25;
    this.emit();
    return true;
  }

  private bumpChallenge(metric: string, amount: number) {
    for (const c of DAILY_CHALLENGES) {
      if (c.metric === metric) {
        this.data.challengeProgress.daily[c.id] =
          (this.data.challengeProgress.daily[c.id] ?? 0) + amount;
      }
    }
    for (const c of WEEKLY_CHALLENGES) {
      if (c.metric === metric) {
        this.data.challengeProgress.weekly[c.id] =
          (this.data.challengeProgress.weekly[c.id] ?? 0) + amount;
      }
    }
  }

  finalizeRun(score: number, distance: number, tokensEarned: number): { isNewBest: boolean; newAchievements: AchievementDef[] } {
    const isNewBest = score > this.data.bestScore;
    if (score > this.data.bestScore) this.data.bestScore = score;
    if (distance > this.data.bestDistance) this.data.bestDistance = distance;
    this.data.totalRuns += 1;
    this.data.totalDistance += distance;
    this.data.tokens += tokensEarned;
    this.bumpChallenge('distance', Math.round(distance));

    const newAchievements = this.checkAchievements(distance, score);
    this.emit();
    return { isNewBest, newAchievements };
  }

  private checkAchievements(runDist: number, runScore: number): AchievementDef[] {
    const newly: AchievementDef[] = [];
    for (const a of ACHIEVEMENTS) {
      if (this.data.claimedAchievements.includes(a.id)) continue;
      let val = 0;
      switch (a.metric) {
        case 'distance':
          val = Math.max(runDist, this.data.bestDistance);
          break;
        case 'score':
          val = Math.max(runScore, this.data.bestScore);
          break;
        case 'bubbles':
          val = this.data.totalBubblesPopped;
          break;
        case 'textures':
          val = this.data.encounteredMaterials.length;
          break;
        case 'near_miss':
          val = this.data.totalNearMisses;
          break;
        case 'golden_rush':
          val = this.data.totalGoldenRushes;
          break;
        case 'lab_combos':
          val = this.data.discoveredCombos.length;
          break;
        default:
          val = 0;
      }
      if (val >= a.target) {
        this.data.claimedAchievements.push(a.id);
        this.data.tokens += a.rewardTokens;
        newly.push(a);
      }
    }
    return newly;
  }

  claimChallenge(challengeId: string): boolean {
    if (this.data.claimedChallenges.includes(challengeId)) return false;
    const c = [...DAILY_CHALLENGES, ...WEEKLY_CHALLENGES].find((x) => x.id === challengeId);
    if (!c) return false;
    const progress =
      c.period === 'daily'
        ? this.data.challengeProgress.daily[c.id] ?? 0
        : this.data.challengeProgress.weekly[c.id] ?? 0;
    if (progress < c.target) return false;
    this.data.claimedChallenges.push(challengeId);
    this.data.tokens += c.rewardTokens;
    this.emit();
    return true;
  }

  buyOrSelectSkin(skinId: string): boolean {
    const skin = CHARACTER_SKINS.find((s) => s.id === skinId);
    if (!skin) return false;
    if (this.data.unlockedSkins.includes(skinId)) {
      this.data.selectedSkin = skinId;
      this.emit();
      return true;
    }
    if (this.data.tokens < skin.cost) return false;
    this.data.tokens -= skin.cost;
    this.data.unlockedSkins.push(skinId);
    this.data.selectedSkin = skinId;
    this.emit();
    return true;
  }

  buyOrSelectTrail(trailId: string): boolean {
    const trail = TRAILS.find((t) => t.id === trailId);
    if (!trail) return false;
    if (this.data.unlockedTrails.includes(trailId)) {
      this.data.selectedTrail = trailId;
      this.emit();
      return true;
    }
    if (this.data.tokens < trail.cost) return false;
    this.data.tokens -= trail.cost;
    this.data.unlockedTrails.push(trailId);
    this.data.selectedTrail = trailId;
    this.emit();
    return true;
  }

  updateAudio(partial: Partial<SaveData['audio']>) {
    this.data.audio = { ...this.data.audio, ...partial };
    this.emit();
  }

  updateQuality(quality: SaveData['quality']) {
    this.data.quality = quality;
    this.emit();
  }

  resetAll() {
    this.data = this.saver.reset();
    this.onChange?.({ ...this.data });
  }
}
