import type { MaterialId } from './types';

export type ChasmVariation =
  | 'basic'
  | 'ascending'
  | 'descending'
  | 'branching'
  | 'moving'
  | 'disappearing'
  | 'material_challenge'
  | 'multi_stage'
  | 'precision'
  | 'gauntlet';

export type ChasmBiomeId =
  | 'celestial_abyss'
  | 'crystal_depths'
  | 'molten_rift'
  | 'frozen_expanse'
  | 'slime_dimension'
  | 'sky_gardens'
  | 'neon_void';

export type DifficultyTier = 1 | 2 | 3 | 4 | 5;

export type PlatformKind =
  | 'entry'
  | 'solid'
  | 'moving_x'
  | 'moving_y'
  | 'disappearing'
  | 'safe_rest'
  | 'exit';

export interface ChasmBiomeTheme {
  id: ChasmBiomeId;
  name: string;
  skyTop: string;
  skyBottom: string;
  fogColor: string;
  fogDensity: number;
  abyssColor: string;
  abyssGlow: string;
  keyColor: string;
  keyIntensity: number;
  hemiSky: string;
  hemiGround: string;
  rimColor: string;
  accentColor: string;
  cliffColor: string;
  particleColor: string;
  primaryMaterials: MaterialId[];
  ambientToneHz: number;
}

export interface DifficultyParams {
  tier: DifficultyTier;
  minGapZ: number;
  maxGapZ: number;
  maxStepUp: number;
  maxStepDown: number;
  minPlatformWidth: number;
  maxPlatformWidth: number;
  minPlatformLength: number;
  maxPlatformLength: number;
  platformCountMin: number;
  platformCountMax: number;
  moveSpeedMin: number;
  moveSpeedMax: number;
  moveAmpX: number;
  moveAmpY: number;
  disappearDelay: number;
  timingTolerance: number;
  routeComplexity: number; // 0..1
}

export interface ChasmPlatformBlueprint {
  id: string;
  kind: PlatformKind;
  material: MaterialId;
  /** Center X in local chasm coordinates */
  x: number;
  /** Top landing surface Y in world coordinates */
  y: number;
  /** Center Z offset relative to chasm entry (negative extends forward along -Z) */
  zOffset: number;
  width: number;
  length: number;
  thickness: number;
  moveAxis: 'none' | 'x' | 'y';
  moveAmp: number;
  moveSpeed: number;
  movePhase: number;
  disappearDelay: number;
  routeIndex: number; // 0 = main, 1 = optional bonus route
  isBonusRoute: boolean;
  hasCheckpointGate?: boolean;
  hasExitGate?: boolean;
}

export interface ChasmTokenBlueprint {
  id: string;
  x: number;
  y: number;
  zOffset: number;
  bonus: boolean;
}

export interface ChasmBlueprint {
  chasmId: string;
  seed: number;
  chasmIndex: number;
  variation: ChasmVariation;
  biomeId: ChasmBiomeId;
  difficulty: DifficultyTier;
  entrySpeed: number;
  entryY: number;
  exitY: number;
  totalLength: number;
  minY: number;
  platforms: ChasmPlatformBlueprint[];
  tokens: ChasmTokenBlueprint[];
  validated: boolean;
}

export interface CheckpointSnapshot {
  version: number;
  chasmId: string;
  chasmSeed: number;
  chasmIndex: number;
  variation: ChasmVariation;
  biomeId: ChasmBiomeId;
  difficulty: DifficultyTier;
  entrySpeed: number;
  /** Exact run clock and temporary boost state for deterministic retry/reload. */
  runTimeAtEntry?: number;
  goldenRushActiveAtEntry?: boolean;
  goldenRushTimerAtEntry?: number;
  goldenRushChargeAtEntry?: number;
  savedAt: number;
  retryCount: number;
  scoreAtEntry: number;
  distanceAtEntry: number;
  tokensAtEntry: number;
  comboAtEntry: number;
}

export interface ValidationResult {
  valid: boolean;
  reason?: string;
  maxGapRatio: number;
  reachableCount: number;
}

export interface PlatformPose {
  x: number;
  y: number;
  zOffset: number;
}

export interface MaterialPhysicsProfile {
  jumpBoost: number;       // multiplier on JUMP_VELOCITY
  bounceVelocity: number;  // automatic vertical bounce on hard landing (0 = none)
  speedMult: number;       // horizontal forward speed modifier
  lateralDamp: number;     // steering damping (lower = slipperier, higher = grippier)
  friction: number;        // 0..1 surface grip
  landingSquash: number;   // character squash factor modifier
  deformScale: number;     // visual deformation strength multiplier
  traitLabel: string;      // short player-facing feel hint
}

export interface ParkourHudState {
  active: boolean;
  approaching: boolean;
  chasmIndex: number;
  variation: ChasmVariation;
  variationLabel: string;
  biomeId: ChasmBiomeId;
  biomeName: string;
  difficulty: DifficultyTier;
  progress: number; // 0..1
  platformsLanded: number;
  totalSteps: number;
  currentMaterial: MaterialId;
  materialTrait: string;
  retryCount: number;
  checkpointSaved: boolean;
  failed: boolean;
  cleared: boolean;
  clearedBonusTokens: number;
  clearedBonusScore: number;
  autoRetry: boolean;
  platformWarning: boolean; // true when standing on a disappearing stone
}

export const CHASM_VARIATION_LABELS: Record<ChasmVariation, string> = {
  basic: 'Floating Crossing',
  ascending: 'Skyward Ascent',
  descending: 'Abyss Dive',
  branching: 'Twin Paths',
  moving: 'Shifting Stones',
  disappearing: 'Crumble Span',
  material_challenge: 'Texture Gauntlet',
  multi_stage: 'Grand Traverse',
  precision: 'Precision Steps',
  gauntlet: 'Hazard Gauntlet',
};

export const INITIAL_PARKOUR_HUD: ParkourHudState = {
  active: false,
  approaching: false,
  chasmIndex: 0,
  variation: 'basic',
  variationLabel: 'Floating Crossing',
  biomeId: 'celestial_abyss',
  biomeName: 'Celestial Abyss',
  difficulty: 1,
  progress: 0,
  platformsLanded: 0,
  totalSteps: 0,
  currentMaterial: 'sand',
  materialTrait: 'Balanced',
  retryCount: 0,
  checkpointSaved: false,
  failed: false,
  cleared: false,
  clearedBonusTokens: 0,
  clearedBonusScore: 0,
  autoRetry: false,
  platformWarning: false,
};
