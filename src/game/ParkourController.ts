import * as THREE from 'three';
import { CHASM_BIOMES, generateValidatedChasm } from './ChasmGenerator';
import { EndlessRunDirector } from './EndlessRunDirector';
import { CheckpointManager } from './CheckpointManager';
import {
  CHASM_VARIATION_LABELS,
  INITIAL_PARKOUR_HUD,
  type ChasmBiomeTheme,
  type ChasmBlueprint,
  type ChasmTokenBlueprint,
  type CheckpointSnapshot,
  type ParkourHudState,
} from './ParkourTypes';
import {
  PlatformMaterialSystem,
  type ActiveChasmPlatform,
} from './PlatformMaterialSystem';
import {
  evaluatePlatformPose,
  getMaterialPhysics,
  type PlatformCollisionCandidate,
} from './PlatformPhysics';
import type { ProceduralTextures } from './ProceduralTextures';
import type { MaterialId } from './types';

export interface ActiveChasmToken {
  bp: ChasmTokenBlueprint;
  mesh: THREE.Mesh;
  localX: number;
  localY: number;
  localZ: number;
  collected: boolean;
  phase: number;
}

export interface ChasmUpdateCallbacks {
  onTokenCollect: (bonus: boolean, worldX: number, worldY: number, worldZ: number) => void;
  onCheckpointCross: (bp: ChasmBlueprint) => void;
  onExitCross: (bp: ChasmBlueprint, bonusTokens: number, bonusScore: number) => void;
}

export interface ChasmUpdateResult {
  active: boolean;
  approaching: boolean;
  inGap: boolean;
  disposed: boolean;
}

const TOKEN_GEO = new THREE.OctahedronGeometry(0.42, 0);
const TOKEN_BONUS_GEO = new THREE.OctahedronGeometry(0.54, 0);

/**
 * Orchestrates endless chasm parkour sequences:
 * - Deterministic generation & checkpoint reconstruction (identical seed on retry or browser refresh)
 * - Real-time moving platforms, disappearing crumble stones with readable warnings & reset
 * - Multi-part 3D biome scenery & floating stepping stones backed by DeformableSurface
 * - Zero-leak disposal on chasm recycling
 */
export class ParkourController {
  public readonly group = new THREE.Group();
  public readonly checkpoints: CheckpointManager;
  private platformSystem: PlatformMaterialSystem;
  private runDirector = new EndlessRunDirector();
  private nextChasmGap = 88;

  private scene: THREE.Scene;
  private sceneryGroup: THREE.Group | null = null;
  private activeBlueprint: ChasmBlueprint | null = null;
  private platforms: ActiveChasmPlatform[] = [];
  private tokens: ActiveChasmToken[] = [];

  private tokenMat: THREE.MeshPhysicalMaterial;
  private bonusTokenMat: THREE.MeshPhysicalMaterial;

  // World Z of the chasm's entry back edge (zOffset = 0 in local chasm coords)
  public chasmEntryZ = -999;
  public elapsedTime = 0;

  // Runtime progression flags
  public chasmCounter = 0;
  public nextChasmDistance = 42;
  public checkpointPassed = false;
  public cleared = false;
  public failed = false;
  public autoRetry = true;
  public retryCount = 0;
  public platformWarning = false;
  public currentMaterial: MaterialId = 'sand';
  public clearedBannerTimer = 0;
  public lastClearedBonusTokens = 0;
  public lastClearedBonusScore = 0;
  private disposed = false;

  // Cached collision candidate array to avoid per-frame allocations
  private collisionCandidates: PlatformCollisionCandidate[] = [];

  constructor(scene: THREE.Scene, textures: ProceduralTextures) {
    this.scene = scene;
    this.platformSystem = new PlatformMaterialSystem(textures);
    this.checkpoints = new CheckpointManager();

    this.tokenMat = new THREE.MeshPhysicalMaterial({
      color: 0xfde047,
      roughness: 0.14,
      metalness: 0.85,
      clearcoat: 1.0,
      emissive: 0xd97706,
      emissiveIntensity: 0.42,
    });
    this.bonusTokenMat = new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      roughness: 0.1,
      metalness: 0.72,
      clearcoat: 1.0,
      emissive: 0x0284c7,
      emissiveIntensity: 0.65,
    });

    this.scene.add(this.group);
  }

  public hasActiveChasm(): boolean {
    return this.activeBlueprint !== null;
  }

  public getBlueprint(): ChasmBlueprint | null {
    return this.activeBlueprint;
  }

  public getActiveBiome(): ChasmBiomeTheme | null {
    if (!this.activeBlueprint) return null;
    return CHASM_BIOMES[this.activeBlueprint.biomeId] ?? null;
  }

  public getPlatformById(id: string): ActiveChasmPlatform | null {
    for (let i = 0; i < this.platforms.length; i++) {
      if (this.platforms[i].bp.id === id) return this.platforms[i];
    }
    return null;
  }

  public setAutoRetry(enabled: boolean) {
    this.autoRetry = enabled;
  }

  public resetForNewRun(seed?: number) {
    this.clearActiveChasm(false);
    // A deliberate new run must not inherit a stale checkpoint from an older run.
    this.checkpoints.clear();
    this.runDirector.reset(seed);
    this.chasmCounter = 0;
    this.nextChasmGap = 88;
    this.nextChasmDistance = 42;
    this.checkpointPassed = false;
    this.cleared = false;
    this.failed = false;
    this.autoRetry = true;
    this.retryCount = 0;
    this.platformWarning = false;
    this.clearedBannerTimer = 0;
    this.elapsedTime = 0;
  }

  public startChasmFromBlueprint(
    bp: ChasmBlueprint,
    startWorldZ: number,
    initialRetryCount = 0
  ) {
    this.clearActiveChasm(false);
    this.activeBlueprint = bp;
    this.chasmEntryZ = startWorldZ;
    this.elapsedTime = 0;
    this.checkpointPassed = false;
    this.cleared = false;
    this.failed = false;
    this.retryCount = initialRetryCount;
    this.platformWarning = false;
    this.clearedBannerTimer = 0;
    this.currentMaterial = bp.platforms[0]?.material ?? 'sand';

    this.group.position.set(0, 0, startWorldZ);
    const biome = CHASM_BIOMES[bp.biomeId];

    // Build all composite 3D stepping-stone islands
    this.platforms = bp.platforms.map((pbp) => {
      const active = this.platformSystem.buildPlatform(pbp, biome);
      this.group.add(active.group);
      return active;
    });

    // Build collectible & bonus-route tokens
    this.tokens = bp.tokens.map((tbp, idx) => {
      const mesh = new THREE.Mesh(
        tbp.bonus ? TOKEN_BONUS_GEO : TOKEN_GEO,
        tbp.bonus ? this.bonusTokenMat : this.tokenMat
      );
      mesh.position.set(tbp.x, tbp.y, tbp.zOffset);
      mesh.scale.set(0.95, 1.05, 0.6);
      this.group.add(mesh);
      return {
        bp: tbp,
        mesh,
        localX: tbp.x,
        localY: tbp.y,
        localZ: tbp.zOffset,
        collected: false,
        phase: idx * 0.65,
      };
    });

    // Build rich 3D biome abyss scenery
    this.sceneryGroup = this.platformSystem.buildBiomeScenery(bp.biomeId, bp.totalLength);
    this.group.add(this.sceneryGroup);

    this.rebuildCollisionCandidates();
    this.group.visible = true;
  }

  public spawnNextChasm(
    distanceMeters: number,
    entrySpeed: number,
    startWorldZ: number
  ): ChasmBlueprint {
    const plan = this.runDirector.createPlan(this.chasmCounter + 1, distanceMeters);
    this.chasmCounter = plan.index;
    this.nextChasmGap = plan.nextGap;
    const bp = generateValidatedChasm({
      seed: plan.seed,
      chasmIndex: plan.index,
      variation: plan.variation,
      biomeId: plan.biomeId,
      difficulty: plan.difficulty,
      entrySpeed,
    });
    this.startChasmFromBlueprint(bp, startWorldZ, 0);
    return bp;
  }

  /** Schedule the next encounter after a fair recovery section. */
  public scheduleNextChasm(currentDistance: number) {
    this.nextChasmDistance = currentDistance + this.nextChasmGap;
  }

  public resumeFromCheckpoint(snapshot: CheckpointSnapshot, playerZ: number): ChasmBlueprint {
    this.chasmCounter = Math.max(this.chasmCounter, snapshot.chasmIndex);
    this.runDirector.restorePrevious(
      snapshot.chasmSeed,
      snapshot.chasmIndex,
      snapshot.variation
    );
    this.nextChasmDistance = snapshot.distanceAtEntry + 125;
    this.nextChasmGap = 88;
    const bp = generateValidatedChasm({
      seed: snapshot.chasmSeed,
      chasmIndex: snapshot.chasmIndex,
      variation: snapshot.variation,
      biomeId: snapshot.biomeId,
      difficulty: snapshot.difficulty,
      entrySpeed: snapshot.entrySpeed,
    });
    // Position player right at the center of the entry platform (length = 9.0, center zOffset = -4.5)
    this.startChasmFromBlueprint(bp, playerZ + 4.5, snapshot.retryCount);
    this.checkpointPassed = true;
    return bp;
  }

  /**
   * Deterministic instant reset to the active chasm's entry checkpoint.
   * Restores every moving platform phase, disappearing stone, deformation, and token.
   */
  public resetToCheckpoint(playerZ: number): number {
    if (!this.activeBlueprint) return 0;

    this.elapsedTime = 0;
    this.chasmEntryZ = playerZ + 4.5;
    this.group.position.set(0, 0, this.chasmEntryZ);
    this.failed = false;
    this.cleared = false;
    this.platformWarning = false;
    this.clearedBannerTimer = 0;
    this.checkpointPassed = true;

    this.retryCount = this.checkpoints.incrementRetry() || this.retryCount + 1;

    for (let i = 0; i < this.platforms.length; i++) {
      const p = this.platforms[i];
      p.touched = false;
      p.disappearTimer = 0;
      p.fallen = false;
      p.fallVelY = 0;
      p.fallRot = 0;
      p.active = true;
      p.landedOnce = false;
      p.bounceAnim = 0;
      p.localX = p.bp.x;
      p.localY = p.bp.y;
      p.localZ = p.bp.zOffset;
      p.group.visible = true;
      p.group.position.set(p.bp.x, p.bp.y, p.bp.zOffset);
      p.group.rotation.set(0, 0, 0);
      p.surface.resetDeformation();
      p.surface.resetSpecialLayerState();

      // Restore crisp rim warning tint
      const isWarn = p.bp.kind === 'disappearing';
      const isMove = p.bp.kind === 'moving_x' || p.bp.kind === 'moving_y';
      p.rimMat.emissive.set(
        isWarn ? '#f59e0b' : isMove ? '#22d3ee' : p.bp.isBonusRoute ? '#fde047' : p.rimMat.color.getStyle()
      );
      p.rimMat.emissiveIntensity = isWarn || isMove || p.bp.isBonusRoute ? 0.55 : 0.24;
    }

    for (let i = 0; i < this.tokens.length; i++) {
      const t = this.tokens[i];
      t.collected = false;
      t.mesh.visible = true;
      t.mesh.position.set(t.localX, t.localY, t.localZ);
    }

    this.currentMaterial = this.activeBlueprint.platforms[0]?.material ?? 'sand';
    this.rebuildCollisionCandidates();
    return this.retryCount;
  }

  public getSpanRange(): { minWorldZ: number; maxWorldZ: number } | null {
    if (!this.activeBlueprint) return null;
    return {
      minWorldZ: this.chasmEntryZ - this.activeBlueprint.totalLength,
      maxWorldZ: this.chasmEntryZ,
    };
  }

  public isPlayerOverChasm(playerZ: number): boolean {
    if (!this.activeBlueprint) return false;
    const minZ = this.chasmEntryZ - this.activeBlueprint.totalLength;
    return playerZ <= this.chasmEntryZ + 0.6 && playerZ >= minZ - 0.6;
  }

  public getCollisionCandidates(): PlatformCollisionCandidate[] {
    if (!this.activeBlueprint) return [];
    // Update live world Z values in place (zero GC)
    for (let i = 0; i < this.platforms.length; i++) {
      const p = this.platforms[i];
      const c = this.collisionCandidates[i];
      c.x = p.localX;
      c.y = p.localY;
      c.worldZ = this.chasmEntryZ + p.localZ;
      c.active = p.active;
    }
    return this.collisionCandidates;
  }

  private rebuildCollisionCandidates() {
    this.collisionCandidates = this.platforms.map((p) => ({
      id: p.bp.id,
      material: p.bp.material,
      x: p.localX,
      y: p.localY,
      worldZ: this.chasmEntryZ + p.localZ,
      width: p.bp.width,
      length: p.bp.length,
      active: p.active,
    }));
  }

  public markPlatformTouched(platformId: string) {
    const p = this.getPlatformById(platformId);
    if (!p) return;
    p.landedOnce = true;
    this.currentMaterial = p.bp.material;
    if (p.bp.kind === 'disappearing' && !p.touched && !p.fallen) {
      p.touched = true;
      p.disappearTimer = p.bp.disappearDelay;
    }
  }

  public triggerPlatformBounce(platformId: string, strength = 1.0) {
    const p = this.getPlatformById(platformId);
    if (!p) return;
    p.bounceAnim = Math.max(p.bounceAnim, Math.min(1.0, strength));
  }

  public update(
    dt: number,
    scrollDz: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    callbacks: ChasmUpdateCallbacks
  ): ChasmUpdateResult {
    if (this.clearedBannerTimer > 0) {
      this.clearedBannerTimer = Math.max(0, this.clearedBannerTimer - dt);
    }

    if (!this.activeBlueprint) {
      return { active: false, approaching: false, inGap: false, disposed: false };
    }

    this.elapsedTime += dt;
    this.chasmEntryZ += scrollDz;
    this.group.position.z = this.chasmEntryZ;

    let warningActive = false;

    // Update every floating stepping stone
    for (let i = 0; i < this.platforms.length; i++) {
      const p = this.platforms[i];
      p.surface.update(dt);

      // Smooth spring dip rebound when landed on
      if (p.bounceAnim > 0.001) {
        p.bounceAnim = Math.max(0, p.bounceAnim - dt * 3.8);
      }
      const dip = -Math.sin(p.bounceAnim * Math.PI) * 0.22;

      if (p.bp.moveAxis !== 'none' && !p.fallen) {
        const pose = evaluatePlatformPose(p.bp, this.elapsedTime);
        p.localX = pose.x;
        p.localY = pose.y;
        p.localZ = pose.zOffset;
        p.group.position.set(p.localX, p.localY + dip, p.localZ);
      } else if (!p.fallen) {
        p.group.position.set(p.localX, p.localY + dip, p.localZ);
      }

      // Disappearing crumble countdown, shake, color flash, and fall
      if (p.bp.kind === 'disappearing' && p.touched && !p.fallen) {
        p.disappearTimer -= dt;
        const frac = Math.max(0, p.disappearTimer / Math.max(0.25, p.bp.disappearDelay));
        const flash = 0.5 + Math.sin(this.elapsedTime * 34) * 0.5;
        p.rimMat.emissive.set(frac < 0.45 ? '#ef4444' : '#f59e0b');
        p.rimMat.emissiveIntensity = 0.7 + flash * 1.1;
        const shake = (1 - frac) * 0.14;
        // Seed the warning wobble from the platform phase so retries replay identically.
        const wobble = Math.sin(this.elapsedTime * 71 + p.bp.movePhase * 13);
        const tilt = Math.cos(this.elapsedTime * 59 + p.bp.movePhase * 7);
        p.group.position.x = p.localX + wobble * shake * 0.5;
        p.group.rotation.z = tilt * shake * 0.225;
        warningActive = true;

        if (p.disappearTimer <= 0) {
          p.fallen = true;
          p.active = false;
          p.fallVelY = -2.5;
        }
      } else if (p.fallen) {
        p.fallVelY -= 26 * dt;
        p.localY += p.fallVelY * dt;
        p.fallRot += dt * 1.45;
        p.group.position.y = p.localY;
        p.group.rotation.x = p.fallRot * 0.7;
        p.group.rotation.z = p.fallRot;
        if (p.localY < this.activeBlueprint.minY - 22) {
          p.group.visible = false;
        }
      }

      // Checkpoint entry gate trigger
      if (p.bp.hasCheckpointGate && !this.checkpointPassed && !p.gateCleared) {
        const gateWorldZ = this.chasmEntryZ + p.localZ;
        if (playerZ <= gateWorldZ + 2.5 && playerZ >= gateWorldZ - 4.0) {
          p.gateCleared = true;
          this.checkpointPassed = true;
          if (p.gateMat) {
            p.gateMat.emissive.set('#34d399');
            p.gateMat.color.set('#6ee7b7');
          }
          callbacks.onCheckpointCross(this.activeBlueprint);
        }
      }

      // Exit gate clear trigger
      if (p.bp.hasExitGate && !this.cleared && !p.gateCleared) {
        const gateWorldZ = this.chasmEntryZ + p.localZ;
        if (playerZ <= gateWorldZ + 2.2) {
          p.gateCleared = true;
          this.cleared = true;
          if (p.gateMat) {
            p.gateMat.emissive.set('#4ade80');
            p.gateMat.color.set('#bbf7d0');
          }
          const bonusTokens = 10 + this.activeBlueprint.difficulty * 5;
          const bonusScore = 250 + this.activeBlueprint.difficulty * 120;
          this.lastClearedBonusTokens = bonusTokens;
          this.lastClearedBonusScore = bonusScore;
          this.clearedBannerTimer = 2.6;
          this.checkpoints.markCompleted();
          callbacks.onExitCross(this.activeBlueprint, bonusTokens, bonusScore);
        }
      }
    }
    this.platformWarning = warningActive;

    // Animate & check chasm collectible tokens
    for (let i = 0; i < this.tokens.length; i++) {
      const t = this.tokens[i];
      if (t.collected) continue;
      t.mesh.position.y = t.localY + Math.sin(this.elapsedTime * 4.2 + t.phase) * 0.16;
      t.mesh.rotation.y += dt * 3.1;

      const worldZ = this.chasmEntryZ + t.localZ;
      if (
        Math.abs(t.localX - playerX) < 1.1 &&
        Math.abs(worldZ - playerZ) < 1.1 &&
        Math.abs(t.localY - (playerY + 0.9)) < 1.55
      ) {
        t.collected = true;
        t.mesh.visible = false;
        callbacks.onTokenCollect(t.bp.bonus, t.localX, t.localY, worldZ);
      }
    }

    const inGap = this.isPlayerOverChasm(playerZ);
    const approaching =
      !inGap &&
      this.chasmEntryZ < playerZ &&
      playerZ - this.chasmEntryZ < 42;

    // Dispose once the entire exit island scrolls safely behind the camera
    const minWorldZ = this.chasmEntryZ - this.activeBlueprint.totalLength;
    if (minWorldZ > 24) {
      this.clearActiveChasm(false);
      return { active: false, approaching: false, inGap: false, disposed: true };
    }

    return { active: true, approaching, inGap, disposed: false };
  }

  public getHudState(): ParkourHudState {
    if (!this.activeBlueprint) {
      return {
        ...INITIAL_PARKOUR_HUD,
        autoRetry: this.autoRetry,
        cleared: this.clearedBannerTimer > 0,
        clearedBonusTokens: this.lastClearedBonusTokens,
        clearedBonusScore: this.lastClearedBonusScore,
      };
    }

    const bp = this.activeBlueprint;
    const biome = CHASM_BIOMES[bp.biomeId];
    const stepPlatforms = this.platforms.filter(
      (p) => p.bp.kind !== 'entry' && p.bp.kind !== 'exit' && !p.bp.isBonusRoute
    );
    const landed = stepPlatforms.filter((p) => p.landedOnce).length;
    const total = stepPlatforms.length;
    const normProgress = THREE.MathUtils.clamp(
      (this.chasmEntryZ - 2.0) / Math.max(1, bp.totalLength - 6),
      0,
      1
    );

    const phys = getMaterialPhysics(this.currentMaterial);

    return {
      active: !this.cleared && this.chasmEntryZ >= -4,
      approaching: this.chasmEntryZ < -4 && this.chasmEntryZ > -42,
      chasmIndex: bp.chasmIndex,
      variation: bp.variation,
      variationLabel: CHASM_VARIATION_LABELS[bp.variation],
      biomeId: bp.biomeId,
      biomeName: biome.name,
      difficulty: bp.difficulty,
      progress: normProgress,
      platformsLanded: landed,
      totalSteps: total,
      currentMaterial: this.currentMaterial,
      materialTrait: phys.traitLabel,
      retryCount: this.retryCount,
      checkpointSaved: this.checkpointPassed,
      failed: this.failed,
      cleared: this.clearedBannerTimer > 0,
      clearedBonusTokens: this.lastClearedBonusTokens,
      clearedBonusScore: this.lastClearedBonusScore,
      autoRetry: this.autoRetry,
      platformWarning: this.platformWarning,
    };
  }

  public clearActiveChasm(clearCheckpointStorage = false) {
    if (clearCheckpointStorage) {
      this.checkpoints.clear();
    }
    for (let i = 0; i < this.platforms.length; i++) {
      const p = this.platforms[i];
      this.group.remove(p.group);
      this.platformSystem.disposePlatform(p);
    }
    this.platforms = [];

    for (let i = 0; i < this.tokens.length; i++) {
      this.group.remove(this.tokens[i].mesh);
    }
    this.tokens = [];

    if (this.sceneryGroup) {
      this.group.remove(this.sceneryGroup);
      this.platformSystem.disposeScenery(this.sceneryGroup);
      this.sceneryGroup = null;
    }

    this.activeBlueprint = null;
    this.collisionCandidates = [];
    this.group.visible = false;
  }

  public dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.clearActiveChasm(false);
    this.tokenMat.dispose();
    this.bonusTokenMat.dispose();
    this.platformSystem.dispose();
    this.scene.remove(this.group);
  }
}
