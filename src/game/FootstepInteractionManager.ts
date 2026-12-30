import * as THREE from 'three';
import { MATERIALS } from './MaterialRegistry';
import type { AudioManager } from './AudioManager';
import type { DeformableSurface } from './MaterialDeformationSystem';
import type { ParticleManager } from './ParticleManager';
import type { ProgressionManager } from './ProgressionManager';
import type { MaterialId, SurfaceProperties } from './types';

export interface FootstepOutcome {
  bubblesPopped: number;
  leavesScattered: number;
  materialId: MaterialId;
  comboBonus: number;
}

export class FootstepInteractionManager {
  private audio: AudioManager;
  private particles: ParticleManager;
  private progression: ProgressionManager;

  constructor(audio: AudioManager, particles: ParticleManager, progression: ProgressionManager) {
    this.audio = audio;
    this.particles = particles;
    this.progression = progression;
  }

  triggerStep(
    surface: DeformableSurface,
    worldX: number,
    worldZ: number,
    isLeft: boolean,
    impactStrength: number,
    recordProgression = true,
    colorOverride?: string,
    customProps?: SurfaceProperties
  ): FootstepOutcome {
    // Convert the true world-space foot contact into the surface's local frame.
    // This remains correct when the track chunk is translated and yawed around a bend.
    surface.group.updateMatrixWorld(true);
    const localPoint = surface.group.worldToLocal(new THREE.Vector3(worldX, 0, worldZ));
    const localX = localPoint.x;
    const localZ = localPoint.z;
    const matId = surface.materialId;
    const props = customProps ?? surface.props;
    const clampedImpact = Math.max(0.3, Math.min(1.8, impactStrength));

    // 1. Trigger real-time mesh deformation & special layer physics (bubbles, leaves, carpet tufts, jelly cubes)
    const { bubblesPopped, leavesScattered } = surface.applyImpact(localX, localZ, clampedImpact, props);

    // 2. Emit material-specific particles & ripple/footprint decals
    this.particles.emitMaterialBurst(
      matId,
      worldX,
      0.02,
      worldZ,
      clampedImpact * props.particleIntensity,
      colorOverride,
      isLeft
    );

    // 3. Play stereo-panned velocity-scaled ASMR sound
    const pan = Math.max(-0.6, Math.min(0.6, worldX * 0.14));
    this.audio.playFootstep(matId, clampedImpact, pan);

    // Extra crisp bubble pops staggered slightly when multiple blisters pop under one foot!
    if (bubblesPopped > 0) {
      const popsToPlay = Math.min(3, bubblesPopped);
      for (let i = 0; i < popsToPlay; i++) {
        window.setTimeout(() => {
          this.audio.playBubblePop(0.95 + Math.random() * 0.35, pan);
        }, i * 28);
      }
      if (recordProgression) {
        this.progression.recordBubblePop(bubblesPopped);
      }
    }

    // 4. Record mastery & streak stats
    if (recordProgression) {
      this.progression.recordFootstep(matId);
    }

    const def = MATERIALS[matId];
    return {
      bubblesPopped,
      leavesScattered,
      materialId: matId,
      comboBonus: bubblesPopped * 6 + (leavesScattered > 0 ? 4 : 0) + Math.round(def.properties.impactSensitivity * 2),
    };
  }
}
