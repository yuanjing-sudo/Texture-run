import type { ParkourHudState } from './ParkourTypes';

export type MaterialId =
  | 'sand'
  | 'slime'
  | 'foam'
  | 'bubblewrap'
  | 'chrome'
  | 'carpet'
  | 'jelly'
  | 'crystal'
  | 'water'
  | 'leaves'
  | 'snow'
  | 'honey'
  | 'lava'
  | 'velvet'
  | 'moss'
  | 'pebbles'
  | 'confetti'
  | 'clay'
  | 'ice'
  | 'grass';

export type WorldThemeId =
  | 'rainbow_dunes'
  | 'slime_factory'
  | 'marshmallow_mountains'
  | 'bubble_paradise'
  | 'chrome_city'
  | 'candy_kingdom'
  | 'jelly_jungle'
  | 'crystal_caverns'
  | 'floating_islands'
  | 'neon_dreamscape';

export type GameMode = 'menu' | 'playing' | 'paused' | 'gameover' | 'lab';
export type QualityLevel = 'auto' | 'high' | 'medium' | 'low';

export interface SurfaceProperties {
  compressionStrength: number; // 0..1.5 depth of indentation
  deformationRadius: number; // world units radius
  recoverySpeed: number; // 0..4 (0 = persistent footprints/pops)
  elasticity: number; // 0..1.5 wobble/rebound oscillation
  particleIntensity: number; // 0..2
  splashIntensity: number; // 0..2
  friction: number; // 0..1.2
  soundProfile: MaterialId;
  colourVariation: number; // 0..1
  impactSensitivity: number; // 0.5..1.8
  waveFrequency: number; // harmonic ripple freq
  rippleDecay: number; // damping rate
}

export interface MaterialDef {
  id: MaterialId;
  name: string;
  shortName: string;
  tagline: string;
  baseColor: string;
  secondaryColor: string;
  accentColor: string;
  emissiveColor: string;
  emissiveIntensity: number;
  roughness: number;
  metalness: number;
  clearcoat: number;
  clearcoatRoughness: number;
  opacity: number;
  transparent: boolean;
  sheen: number;
  properties: SurfaceProperties;
  unlockTokens: number; // 0 for starter surfaces, collectible info
  masterySteps: number[]; // footsteps needed for mastery tiers 1..5
  audioHint: string;
}

export interface MaterialComboDef {
  id: string;
  a: MaterialId;
  b: MaterialId;
  name: string;
  description: string;
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  reactionType:
    | 'muddy_elastic'
    | 'bouncy_foam'
    | 'frozen_crystal'
    | 'autumn_dunes'
    | 'slime_blister'
    | 'prism_mercury'
    | 'glacier_powder'
    | 'amber_crisp'
    | 'obsidian_steam'
    | 'zen_garden';
  propertiesOverride: Partial<SurfaceProperties>;
  roughness: number;
  metalness: number;
  clearcoat: number;
  opacity: number;
  emissiveColor: string;
  emissiveIntensity: number;
}

export interface WorldThemeDef {
  id: WorldThemeId;
  name: string;
  primaryMaterial: MaterialId;
  secondaryMaterial: MaterialId;
  skyTop: string;
  skyBottom: string;
  fogColor: string;
  fogDensity: number;
  keyColor: string;
  keyIntensity: number;
  hemiSky: string;
  hemiGround: string;
  hemiIntensity: number;
  rimColor: string;
  accentColor: string;
  sidePlatformColor: string;
  propColors: string[];
  ambientToneHz: number;
}

export interface CharacterSkinDef {
  id: string;
  name: string;
  description: string;
  bodyColor: string;
  bellyColor: string;
  accentColor: string;
  shoeColor: string;
  visorColor: string;
  roughness: number;
  metalness: number;
  clearcoat: number;
  cost: number;
  earStyle: 'round' | 'cat' | 'droplet' | 'crystal' | 'antenna' | 'leaf';
}

export interface TrailDef {
  id: string;
  name: string;
  description: string;
  color: string;
  secondaryColor: string;
  shape: 'spark' | 'bubble' | 'petal' | 'shard' | 'ribbon';
  cost: number;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  rewardTokens: number;
  metric: 'distance' | 'score' | 'bubbles' | 'textures' | 'combos' | 'near_miss' | 'golden_rush' | 'lab_combos' | 'mastery';
  target: number;
}

export interface ChallengeDef {
  id: string;
  period: 'daily' | 'weekly';
  title: string;
  metric: 'distance' | 'bubbles' | 'footsteps' | 'tokens' | 'near_miss' | 'textures';
  target: number;
  rewardTokens: number;
}

export interface AudioSettings {
  muted: boolean;
  masterVolume: number; // 0..1
  sfxVolume: number; // 0..1
  ambientVolume: number; // 0..1
}

export interface SaveData {
  version: number;
  bestScore: number;
  bestDistance: number;
  tokens: number;
  totalRuns: number;
  totalDistance: number;
  totalFootsteps: number;
  totalBubblesPopped: number;
  totalNearMisses: number;
  totalGoldenRushes: number;
  encounteredMaterials: MaterialId[];
  materialFootsteps: Record<MaterialId, number>;
  discoveredCombos: string[];
  unlockedSkins: string[];
  selectedSkin: string;
  unlockedTrails: string[];
  selectedTrail: string;
  claimedAchievements: string[];
  claimedChallenges: string[];
  challengeProgress: {
    dailyKey: string;
    weeklyKey: string;
    daily: Record<string, number>;
    weekly: Record<string, number>;
  };
  audio: AudioSettings;
  quality: QualityLevel;
  totalChasmsCleared?: number;
  totalChasmRetries?: number;
  highestChasmDifficulty?: number;
}

export interface FloatingToast {
  id: number;
  text: string;
  subtext?: string;
  color: string;
}

export interface RunSummary {
  score: number;
  distance: number;
  bestScore: number;
  bestDistance: number;
  isNewBest: boolean;
  tokensEarned: number;
  bubblesPopped: number;
  nearMisses: number;
  perfectLandings: number;
  maxCombo: number;
  texturesEncountered: MaterialId[];
  newAchievements: AchievementDef[];
}

export interface GameSnapshot {
  mode: GameMode;
  score: number;
  distance: number;
  speed: number;
  combo: number;
  multiplier: number;
  textureStreak: number;
  tokensRun: number;
  currentMaterial: MaterialId;
  currentWorld: WorldThemeId;
  goldenRushCharge: number; // 0..1
  goldenRushActive: boolean;
  goldenRushTimeLeft: number; // 0..1
  bubblesPoppedRun: number;
  toasts: FloatingToast[];
  runSummary: RunSummary | null;
  muted: boolean;
  labReactionLabel: string;
  labActiveComboId: string | null;
  labLastImpact: number;
  fps: number;
  parkour: ParkourHudState;
  hasSavedCheckpoint: boolean;
}

export interface LabConfig {
  materialA: MaterialId;
  materialB: MaterialId | null;
  colorTint: string;
  elasticity: number; // 0..1.5
  softness: number; // 0.1..1.5
  recoverySpeed: number; // 0..3.5
  impactIntensity: number; // 0.3..1.8
  particleIntensity: number; // 0.2..2.0
  autoWalk: boolean;
}
