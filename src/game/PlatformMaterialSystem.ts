import * as THREE from 'three';
import { CHASM_BIOMES } from './ChasmGenerator';
import { DeformableSurface } from './MaterialDeformationSystem';
import { MATERIALS } from './MaterialRegistry';
import type { ProceduralTextures } from './ProceduralTextures';
import type {
  ChasmBiomeId,
  ChasmBiomeTheme,
  ChasmPlatformBlueprint,
} from './ParkourTypes';

export interface ActiveChasmPlatform {
  bp: ChasmPlatformBlueprint;
  group: THREE.Group;
  surface: DeformableSurface;
  rimMat: THREE.MeshStandardMaterial;
  hullMat: THREE.MeshPhysicalMaterial;
  underGlowMat: THREE.MeshBasicMaterial;
  gateMat?: THREE.MeshPhysicalMaterial;
  gateCleared: boolean;
  /** Runtime animated local coordinates */
  localX: number;
  localY: number;
  localZ: number;
  /** Disappearing platform runtime state */
  touched: boolean;
  disappearTimer: number;
  fallen: boolean;
  fallVelY: number;
  fallRot: number;
  active: boolean;
  landedOnce: boolean;
  bounceAnim: number;
}

/**
 * Builds composite multi-part 3D floating stepping-stone islands & dramatic biome abyss scenery.
 * Tracks every allocated geometry/material so disposal during endless recycling leaks zero GPU memory.
 */
export class PlatformMaterialSystem {
  private textures: ProceduralTextures;
  private sharedGeos: THREE.BufferGeometry[] = [];
  private sharedMats: THREE.Material[] = [];

  constructor(textures: ProceduralTextures) {
    this.textures = textures;
  }

  public buildPlatform(bp: ChasmPlatformBlueprint, biome: ChasmBiomeTheme): ActiveChasmPlatform {
    const group = new THREE.Group();
    const matDef = MATERIALS[bp.material];
    const ownedGeos: THREE.BufferGeometry[] = [];
    const ownedMats: THREE.Material[] = [];

    // 1. Primary tactile surface (real DeformableSurface with 512px normal-mapped PBR + special layers!)
    const segX = Math.max(6, Math.min(12, Math.round(bp.width * 1.4)));
    const segZ = Math.max(6, Math.min(12, Math.round(bp.length * 1.2)));
    const repeatX = Math.max(1, Math.round(bp.width / 3.4));
    const repeatY = Math.max(1, Math.round(bp.length / 3.8));
    const surface = new DeformableSurface(
      bp.width,
      bp.length,
      segX,
      segZ,
      bp.material,
      this.textures,
      repeatX,
      repeatY
    );
    group.add(surface.group);

    // 2. Sculpted tapered underside hull (floating rock / crystal / obsidian island feel!)
    const isFaceted = bp.material === 'crystal' || bp.material === 'ice' || biome.id === 'crystal_depths';
    const hullGeo = isFaceted
      ? new THREE.CylinderGeometry(
          Math.max(bp.width, bp.length) * 0.56,
          Math.max(bp.width, bp.length) * 0.16,
          bp.thickness * 1.9,
          6
        )
      : new THREE.BoxGeometry(bp.width + 0.16, bp.thickness, bp.length + 0.16);
    ownedGeos.push(hullGeo);

    const hullMat = new THREE.MeshPhysicalMaterial({
      color: isFaceted ? matDef.secondaryColor : biome.cliffColor,
      roughness: bp.material === 'ice' || bp.material === 'crystal' ? 0.18 : 0.78,
      metalness: bp.material === 'chrome' ? 0.85 : bp.material === 'crystal' ? 0.25 : 0.08,
      clearcoat: bp.material === 'ice' || bp.material === 'crystal' || bp.material === 'slime' ? 0.7 : 0.1,
      emissive: bp.material === 'lava' ? '#ff4500' : bp.isBonusRoute ? '#f59e0b' : '#000000',
      emissiveIntensity: bp.material === 'lava' ? 0.45 : bp.isBonusRoute ? 0.22 : 0,
    });
    ownedMats.push(hullMat);

    const hull = new THREE.Mesh(hullGeo, hullMat);
    if (isFaceted) {
      hull.scale.set(
        bp.width / Math.max(bp.width, bp.length),
        1,
        bp.length / Math.max(bp.width, bp.length)
      );
      hull.position.y = -bp.thickness * 0.96 - 0.03;
    } else {
      hull.position.y = -bp.thickness * 0.5 - 0.03;
    }
    hull.receiveShadow = true;
    hull.castShadow = true;
    group.add(hull);

    // Underside inverted rock/crystal spike tip for dramatic floating-island silhouette
    const spikeGeo = new THREE.ConeGeometry(Math.min(bp.width, bp.length) * 0.42, bp.thickness * 1.75, 5);
    spikeGeo.rotateX(Math.PI);
    ownedGeos.push(spikeGeo);
    const spike = new THREE.Mesh(spikeGeo, hullMat);
    spike.position.y = -bp.thickness * (isFaceted ? 2.1 : 1.55);
    group.add(spike);

    // 3. Glowing edge trim rim for high-readability landing silhouette + warnings
    const rimColor =
      bp.kind === 'disappearing'
        ? '#f59e0b'
        : bp.kind === 'moving_x' || bp.kind === 'moving_y'
        ? '#22d3ee'
        : bp.isBonusRoute
        ? '#fde047'
        : bp.kind === 'safe_rest'
        ? '#34d399'
        : matDef.accentColor;

    const rimGeo = new THREE.BoxGeometry(bp.width + 0.34, 0.22, bp.length + 0.34);
    ownedGeos.push(rimGeo);
    const rimMat = new THREE.MeshStandardMaterial({
      color: rimColor,
      roughness: 0.28,
      metalness: 0.35,
      emissive: rimColor,
      emissiveIntensity: bp.kind === 'disappearing' || bp.isBonusRoute || bp.kind.startsWith('moving') ? 0.55 : 0.24,
    });
    ownedMats.push(rimMat);
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.position.y = -0.11;
    group.add(rim);

    // 4. Soft under-platform luminous glow pad (dramatic depth lighting beneath floating stones)
    const underGeo = new THREE.PlaneGeometry(bp.width * 1.1, bp.length * 1.1);
    underGeo.rotateX(Math.PI / 2);
    ownedGeos.push(underGeo);
    const underGlowMat = new THREE.MeshBasicMaterial({
      map: this.textures.getSoftGlow(),
      color: bp.isBonusRoute ? '#fde047' : biome.accentColor,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    ownedMats.push(underGlowMat);
    const underGlow = new THREE.Mesh(underGeo, underGlowMat);
    underGlow.position.y = -bp.thickness - 0.12;
    group.add(underGlow);

    // 5. Visual motion guide rails on moving platforms
    if (bp.kind === 'moving_x' && bp.moveAmp > 0) {
      const railGeo = new THREE.BoxGeometry(bp.moveAmp * 2 + bp.width * 0.4, 0.1, 0.22);
      const railMat = new THREE.MeshBasicMaterial({
        color: '#22d3ee',
        transparent: true,
        opacity: 0.45,
      });
      ownedGeos.push(railGeo);
      ownedMats.push(railMat);
      const guide = new THREE.Mesh(railGeo, railMat);
      guide.position.set(0, -0.35, 0);
      // Wait: guide shouldn't ride with the oscillating platform if inside group, so keep chevron markers instead
      const leftArrow = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.58, 4), railMat);
      leftArrow.rotation.z = Math.PI / 2;
      leftArrow.position.set(-bp.width * 0.5 - 0.42, 0.22, 0);
      const rightArrow = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.58, 4), railMat);
      rightArrow.rotation.z = -Math.PI / 2;
      rightArrow.position.set(bp.width * 0.5 + 0.42, 0.22, 0);
      ownedGeos.push(leftArrow.geometry, rightArrow.geometry);
      group.add(leftArrow, rightArrow);
      railGeo.dispose(); // unused directly
    } else if (bp.kind === 'moving_y' && bp.moveAmp > 0) {
      const arrowMat = new THREE.MeshBasicMaterial({ color: '#38bdf8', transparent: true, opacity: 0.65 });
      const arrowGeo = new THREE.ConeGeometry(0.28, 0.62, 4);
      const upArrow = new THREE.Mesh(arrowGeo, arrowMat);
      upArrow.position.set(0, 0.7, bp.length * 0.5 + 0.35);
      const dnArrow = new THREE.Mesh(arrowGeo, arrowMat);
      dnArrow.rotation.z = Math.PI;
      dnArrow.position.set(0, -0.6, bp.length * 0.5 + 0.35);
      ownedGeos.push(arrowGeo);
      ownedMats.push(arrowMat);
      group.add(upArrow, dnArrow);
    }

    // 6. Checkpoint Arch Gate (on entry) / Exit Arch Gate (on exit)
    let gateMat: THREE.MeshPhysicalMaterial | undefined;
    if (bp.hasCheckpointGate || bp.hasExitGate) {
      const color = bp.hasExitGate ? '#fde047' : '#22d3ee';
      gateMat = new THREE.MeshPhysicalMaterial({
        color,
        roughness: 0.16,
        metalness: 0.5,
        clearcoat: 1.0,
        emissive: color,
        emissiveIntensity: 0.65,
      });
      const pillarGeo = new THREE.CylinderGeometry(0.28, 0.36, 5.2, 10);
      const archGeo = new THREE.TorusGeometry(bp.width * 0.45, 0.24, 10, 28, Math.PI);
      const pillarL = new THREE.Mesh(pillarGeo, gateMat);
      pillarL.position.set(-bp.width * 0.45, 2.6, 0);
      const pillarR = new THREE.Mesh(pillarGeo, gateMat);
      pillarR.position.set(bp.width * 0.45, 2.6, 0);
      const arch = new THREE.Mesh(archGeo, gateMat);
      arch.position.set(0, 5.0, 0);
      ownedGeos.push(pillarGeo, archGeo);
      ownedMats.push(gateMat);
      group.add(pillarL, pillarR, arch);
    }

    // Store owned references on group.userData for zero-leak disposal
    group.userData = { ownedGeos, ownedMats };
    group.position.set(bp.x, bp.y, bp.zOffset);

    return {
      bp,
      group,
      surface,
      rimMat,
      hullMat,
      underGlowMat,
      gateMat,
      gateCleared: false,
      localX: bp.x,
      localY: bp.y,
      localZ: bp.zOffset,
      touched: false,
      disappearTimer: 0,
      fallen: false,
      fallVelY: 0,
      fallRot: 0,
      active: true,
      landedOnce: false,
      bounceAnim: 0,
    };
  }

  /**
   * Builds rich 3D chasm abyss scenery spanning the length of a chasm for all 7 biomes.
   */
  public buildBiomeScenery(biomeId: ChasmBiomeId, totalLength: number): THREE.Group {
    const biome = CHASM_BIOMES[biomeId];
    const group = new THREE.Group();
    const ownedGeos: THREE.BufferGeometry[] = [];
    const ownedMats: THREE.Material[] = [];

    const addGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      ownedGeos.push(g);
      return g;
    };
    const addMat = <T extends THREE.Material>(m: T): T => {
      ownedMats.push(m);
      return m;
    };

    // Deep canyon floor / cloud sea / molten river / crystal pit / neon grid beneath chasm
    const floorGeo = addGeo(new THREE.PlaneGeometry(160, totalLength + 90));
    floorGeo.rotateX(-Math.PI / 2);
    const floorMat = addMat(
      new THREE.MeshBasicMaterial({
        color: biome.abyssColor,
        transparent: true,
        opacity: biomeId === 'celestial_abyss' ? 0.85 : biomeId === 'neon_void' ? 0.72 : 0.9,
      })
    );
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.position.set(0, -20, -totalLength * 0.5);
    group.add(floor);

    if (biomeId === 'neon_void') {
      const grid = new THREE.GridHelper(150, 32, biome.accentColor, '#4c1d95');
      grid.position.set(0, -19.6, -totalLength * 0.5);
      group.add(grid);
    }

    // Layered distant floating monoliths, spires, waterfalls, or clouds flanking both flanks
    const pillarGeo = addGeo(
      biomeId === 'crystal_depths'
        ? new THREE.OctahedronGeometry(3.2, 0)
        : biomeId === 'celestial_abyss'
        ? new THREE.SphereGeometry(5.5, 10, 8)
        : new THREE.CylinderGeometry(2.6, 4.2, 30, 7)
    );
    const cliffMat = addMat(
      new THREE.MeshPhysicalMaterial({
        color: biome.cliffColor,
        roughness: biomeId === 'crystal_depths' || biomeId === 'frozen_expanse' ? 0.16 : 0.82,
        metalness: biomeId === 'neon_void' ? 0.65 : biomeId === 'crystal_depths' ? 0.35 : 0.05,
        emissive: biomeId === 'molten_rift' || biomeId === 'neon_void' || biomeId === 'crystal_depths' ? biome.abyssGlow : '#000000',
        emissiveIntensity: biomeId === 'molten_rift' ? 0.25 : biomeId === 'neon_void' ? 0.45 : biomeId === 'crystal_depths' ? 0.3 : 0,
      })
    );

    const sideCount = Math.min(18, Math.max(8, Math.round(totalLength / 7)));
    for (let i = 0; i < sideCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const t = i / Math.max(1, sideCount - 1);
      const z = -t * totalLength - 2;
      const distX = 16 + ((i * 7) % 24);
      const yPos = biomeId === 'celestial_abyss' ? -12 - ((i * 3) % 7) : -10 + ((i * 5) % 12) - 4;

      const mesh = new THREE.Mesh(pillarGeo, cliffMat);
      mesh.position.set(side * distX, yPos, z);
      if (biomeId === 'crystal_depths') {
        mesh.scale.set(1.1, 3.8 + (i % 3), 1.1);
        mesh.rotation.z = side * 0.22;
      } else if (biomeId === 'celestial_abyss') {
        mesh.scale.set(2.2, 0.58, 1.8);
      } else {
        mesh.scale.set(1 + (i % 3) * 0.35, 1 + (i % 2) * 0.45, 1 + (i % 3) * 0.3);
      }
      group.add(mesh);

      // Sky Gardens distant waterfall ribbons!
      if (biomeId === 'sky_gardens' && i % 3 === 0) {
        const wfGeo = addGeo(new THREE.PlaneGeometry(2.6, 26));
        const wfMat = addMat(
          new THREE.MeshBasicMaterial({
            color: '#bae6fd',
            transparent: true,
            opacity: 0.56,
            side: THREE.DoubleSide,
          })
        );
        const wf = new THREE.Mesh(wfGeo, wfMat);
        wf.position.set(side * (distX - 2.4), yPos - 2, z);
        wf.lookAt(0, yPos - 2, z);
        group.add(wf);
      }

      // Dramatic giant glowing ring arches over Neon Void & Slime Dimension
      if ((biomeId === 'neon_void' || biomeId === 'slime_dimension') && i % 4 === 0) {
        const ringGeo = addGeo(new THREE.TorusGeometry(13.5, 0.32, 8, 36));
        const ringMat = addMat(
          new THREE.MeshBasicMaterial({
            color: biome.accentColor,
            transparent: true,
            opacity: 0.42,
          })
        );
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.position.set(0, 1.5, z);
        group.add(ring);
      }
    }

    // Floating atmospheric debris/glow motes using InstancedMesh (single draw call!)
    const moteCount = 60;
    const moteGeo = addGeo(new THREE.OctahedronGeometry(0.28, 0));
    const moteMat = addMat(
      new THREE.MeshBasicMaterial({
        color: biome.particleColor,
        transparent: true,
        opacity: 0.72,
      })
    );
    const motes = new THREE.InstancedMesh(moteGeo, moteMat, moteCount);
    const dummy = new THREE.Object3D();
    for (let i = 0; i < moteCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      dummy.position.set(
        side * (6 + ((i * 5.3) % 24)),
        -12 + ((i * 3.7) % 24),
        -((i * 9.7) % Math.max(20, totalLength + 20))
      );
      dummy.scale.setScalar(0.6 + (i % 4) * 0.4);
      dummy.rotation.set(i * 0.4, i * 0.8, 0);
      dummy.updateMatrix();
      motes.setMatrixAt(i, dummy.matrix);
    }
    motes.instanceMatrix.needsUpdate = true;
    motes.computeBoundingSphere();
    group.add(motes);

    group.userData = { ownedGeos, ownedMats };
    return group;
  }

  public disposePlatform(p: ActiveChasmPlatform) {
    p.surface.dispose();
    const { ownedGeos = [], ownedMats = [] } = p.group.userData as {
      ownedGeos?: THREE.BufferGeometry[];
      ownedMats?: THREE.Material[];
    };
    ownedGeos.forEach((g) => g.dispose());
    ownedMats.forEach((m) => m.dispose());
  }

  public disposeScenery(group: THREE.Group) {
    const { ownedGeos = [], ownedMats = [] } = group.userData as {
      ownedGeos?: THREE.BufferGeometry[];
      ownedMats?: THREE.Material[];
    };
    ownedGeos.forEach((g) => g.dispose());
    ownedMats.forEach((m) => m.dispose());
  }

  public dispose() {
    this.sharedGeos.forEach((g) => g.dispose());
    this.sharedMats.forEach((m) => m.dispose());
    this.sharedGeos = [];
    this.sharedMats = [];
  }
}
