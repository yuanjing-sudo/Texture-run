import * as THREE from 'three';
import { DeformableSurface } from './MaterialDeformationSystem';
import { WorldAssetLibrary } from './WorldAssetLibrary';
import { MATERIAL_ORDER, WORLD_ORDER, WORLD_THEMES } from './MaterialRegistry';
import type { ProceduralTextures } from './ProceduralTextures';
import type { MaterialId, WorldThemeDef, WorldThemeId } from './types';

export const LANE_WIDTH = 2.6;
export const TRACK_WIDTH = 8.4;
export const CHUNK_LENGTH = 20;
export const CHUNK_COUNT = 8;

export type ObstacleKind =
  | 'jelly_cube'
  | 'foam_mover'
  | 'bubble_wall'
  | 'crystal_spinner'
  | 'falling_mallow'
  | 'slime_puddle'
  | 'bounce_pad'
  | 'rope_swing';

export interface ActiveObstacle {
  id: number;
  kind: ObstacleKind;
  mesh: THREE.Group;
  lane: number; // -1, 0, 1
  x: number;
  y: number;
  z: number;
  halfW: number;
  height: number;
  halfD: number;
  phase: number;
  moveAmp: number;
  moveSpeed: number;
  triggered: boolean;
  nearMissAwarded: boolean;
  destructible: boolean;
  warnRing?: THREE.Mesh;
  swingPivot?: THREE.Group;
}

export interface ActiveToken {
  mesh: THREE.Mesh;
  /** Lane-relative X, before applying the curved track frame. */
  laneX: number;
  x: number;
  y: number;
  z: number;
  collected: boolean;
  phase: number;
}

export interface TrackChunk {
  index: number;
  sceneryRevision: number;
  surface: DeformableSurface;
  railLeft: THREE.Mesh;
  railRight: THREE.Mesh;
  seamStrip: THREE.Mesh;
  sceneryGroup: THREE.Group;
  worldThemeId: WorldThemeId;
  zCenter: number;
  obstacles: ActiveObstacle[];
  tokens: ActiveToken[];
}

export class WorldGenerator {
  public group = new THREE.Group();
  public chunks: TrackChunk[] = [];
  private textures: ProceduralTextures;
  private assetLibrary = new WorldAssetLibrary();
  private disposed = false;
  private chunkCursor = 0;
  private obstacleIdCounter = 1;
  private currentThemeIndex = 0;
  private chunksInTheme = 0;
  private isMenuShowcase = false;
  private chasmGap: { minWorldZ: number; maxWorldZ: number } | null = null;

  // Shared geometries & materials for crisp performance
  private railGeo: THREE.BoxGeometry;
  private seamGeo: THREE.BoxGeometry;
  private tokenGeo: THREE.OctahedronGeometry;
  private tokenMat: THREE.MeshPhysicalMaterial;
  private sharedRailMat: THREE.MeshStandardMaterial;
  private warnRingGeo: THREE.RingGeometry;
  private warnRingMat: THREE.MeshBasicMaterial;
  private obstacleGeos: THREE.BufferGeometry[] = [];
  private obstacleMats: THREE.Material[] = [];

  constructor(scene: THREE.Scene, textures: ProceduralTextures) {
    this.textures = textures;
    this.railGeo = new THREE.BoxGeometry(0.45, 0.36, CHUNK_LENGTH);
    this.seamGeo = new THREE.BoxGeometry(TRACK_WIDTH + 0.9, 0.14, 0.55);
    this.tokenGeo = new THREE.OctahedronGeometry(0.42, 0);
    this.tokenMat = new THREE.MeshPhysicalMaterial({
      color: 0xfde047,
      roughness: 0.14,
      metalness: 0.85,
      clearcoat: 1.0,
      emissive: 0xd97706,
      emissiveIntensity: 0.38,
    });
    this.sharedRailMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.42,
      metalness: 0.12,
    });
    this.warnRingGeo = new THREE.RingGeometry(0.65, 1.05, 24);
    this.warnRingGeo.rotateX(-Math.PI / 2);
    this.warnRingMat = new THREE.MeshBasicMaterial({
      color: 0xff4d6d,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    });

    // Build pooled track chunks
    for (let i = 0; i < CHUNK_COUNT; i++) {
      const zCenter = 10 - i * CHUNK_LENGTH;
      const matId = MATERIAL_ORDER[i % 2 === 0 ? 0 : 1];
      const surface = new DeformableSurface(TRACK_WIDTH, CHUNK_LENGTH, 42, 56, matId, textures, 2, 4);
      surface.group.position.set(this.getTrackOffset(zCenter), 0, zCenter);
      surface.group.rotation.y = this.getTrackHeading(zCenter);
      this.group.add(surface.group);

      const railLeft = new THREE.Mesh(this.railGeo, this.sharedRailMat.clone());
      railLeft.position.set(-TRACK_WIDTH * 0.5 - 0.2, 0.06, 0);
      railLeft.receiveShadow = true;
      surface.group.add(railLeft);

      const railRight = new THREE.Mesh(this.railGeo, railLeft.material);
      railRight.position.set(TRACK_WIDTH * 0.5 + 0.2, 0.06, 0);
      railRight.receiveShadow = true;
      surface.group.add(railRight);

      const seamMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.25,
        metalness: 0.2,
        emissive: 0xffffff,
        emissiveIntensity: 0.25,
      });
      const seamStrip = new THREE.Mesh(this.seamGeo, seamMat);
      seamStrip.position.set(0, -0.02, CHUNK_LENGTH * 0.5);
      surface.group.add(seamStrip);

      const sceneryGroup = new THREE.Group();
      surface.group.add(sceneryGroup);

      const chunk: TrackChunk = {
        index: i,
        sceneryRevision: 0,
        surface,
        railLeft,
        railRight,
        seamStrip,
        sceneryGroup,
        worldThemeId: 'rainbow_dunes',
        zCenter,
        obstacles: [],
        tokens: [],
      };
      this.chunks.push(chunk);
    }

    scene.add(this.group);
    this.reset(true);
  }

  /**
   * Continuous procedural centerline shared by chunks, hazards, tokens and camera.
   * Overlapping smooth waves produce sweepers, S-curves and tighter corner transitions.
   * Chasm platforms retain their independent straight coordinate frame.
   */
  public getTrackOffset(z: number): number {
    if (this.chasmGap) return 0;
    return 2.15 * Math.sin(z * 0.018) + 0.92 * Math.sin(z * 0.043 + 0.72) + 0.28 * Math.sin(z * 0.078 + 1.15);
  }

  public getTrackHeading(z: number): number {
    if (this.chasmGap) return 0;
    const dxDz = 2.15 * 0.018 * Math.cos(z * 0.018) + 0.92 * 0.043 * Math.cos(z * 0.043 + 0.72) + 0.28 * 0.078 * Math.cos(z * 0.078 + 1.15);
    return Math.atan(dxDz);
  }

  public getTrackLocalX(worldX: number, z: number): number {
    return worldX - this.getTrackOffset(z);
  }

  public getCurrentTheme(playerZ = 0): WorldThemeDef {
    const chunk = this.getChunkAtZ(playerZ);
    return WORLD_THEMES[chunk?.worldThemeId ?? WORLD_ORDER[0]];
  }

  public getChunkAtZ(z: number): TrackChunk | null {
    for (let i = 0; i < this.chunks.length; i++) {
      const c = this.chunks[i];
      if (z <= c.zCenter + CHUNK_LENGTH * 0.5 && z >= c.zCenter - CHUNK_LENGTH * 0.5) {
        return c;
      }
    }
    return this.chunks[0] ?? null;
  }

  public setChasmGap(minWorldZ: number, maxWorldZ: number) {
    this.chasmGap = { minWorldZ, maxWorldZ };
    this.applyChasmVisibility();
  }

  public clearChasmGap() {
    if (!this.chasmGap) return;
    this.chasmGap = null;
    for (let i = 0; i < this.chunks.length; i++) {
      const c = this.chunks[i];
      c.surface.group.visible = true;
      for (const o of c.obstacles) o.mesh.visible = !o.triggered;
      for (const t of c.tokens) t.mesh.visible = !t.collected;
    }
  }

  private applyChasmVisibility() {
    if (!this.chasmGap) return;
    const { minWorldZ, maxWorldZ } = this.chasmGap;
    for (let i = 0; i < this.chunks.length; i++) {
      const c = this.chunks[i];
      const cMin = c.zCenter - CHUNK_LENGTH * 0.5;
      const cMax = c.zCenter + CHUNK_LENGTH * 0.5;
      // Hide chunk if its span overlaps deeply into the chasm opening (leaving generous entry/exit approach edges)
      const overlaps = cMax > minWorldZ + 2.5 && cMin < maxWorldZ - 2.5;
      c.surface.group.visible = !overlaps;
      for (const o of c.obstacles) {
        if (overlaps || (o.z > minWorldZ - 4 && o.z < maxWorldZ + 4)) {
          o.mesh.visible = false;
          o.triggered = true;
        }
      }
      for (const t of c.tokens) {
        if (overlaps || (t.z > minWorldZ - 2 && t.z < maxWorldZ + 2)) {
          t.mesh.visible = false;
          t.collected = true;
        }
      }
    }
  }

  public reset(menuShowcase = false) {
    this.isMenuShowcase = menuShowcase;
    this.currentThemeIndex = 0;
    this.chunksInTheme = 0;
    this.chunkCursor = 0;
    this.chasmGap = null;

    for (let i = 0; i < this.chunks.length; i++) {
      const c = this.chunks[i];
      c.surface.group.visible = true;
      const zCenter = 10 - i * CHUNK_LENGTH;
      this.configureChunk(c, zCenter, i, i < 2 || menuShowcase);
    }
  }

  private configureChunk(chunk: TrackChunk, zCenter: number, sequenceIndex: number, isSafe: boolean) {
    chunk.zCenter = zCenter;
    chunk.surface.group.position.set(this.getTrackOffset(zCenter), 0, zCenter);
    chunk.surface.group.rotation.y = this.getTrackHeading(zCenter);

    // Clear previous obstacles & tokens
    for (const o of chunk.obstacles) {
      this.group.remove(o.mesh);
    }
    chunk.obstacles = [];
    for (const t of chunk.tokens) {
      this.group.remove(t.mesh);
    }
    chunk.tokens = [];

    // Immediately show tactile variety in the first 15 seconds!
    let matId: MaterialId;
    let themeId: WorldThemeId;

    if (this.isMenuShowcase) {
      const showcaseOrder: MaterialId[] = ['sand', 'bubblewrap', 'snow', 'slime', 'confetti', 'lava', 'ice', 'grass', 'honey', 'chrome'];
      matId = showcaseOrder[sequenceIndex % showcaseOrder.length];
      themeId = WORLD_ORDER[sequenceIndex % WORLD_ORDER.length];
    } else if (sequenceIndex === 0) {
      matId = 'sand';
      themeId = 'rainbow_dunes';
    } else if (sequenceIndex === 1) {
      matId = 'bubblewrap';
      themeId = 'bubble_paradise';
    } else if (sequenceIndex === 2) {
      matId = 'slime';
      themeId = 'slime_factory';
    } else if (sequenceIndex === 3) {
      matId = 'foam';
      themeId = 'marshmallow_mountains';
    } else if (sequenceIndex === 4) {
      matId = 'jelly';
      themeId = 'jelly_jungle';
    } else {
      this.chunksInTheme++;
      if (this.chunksInTheme >= 3) {
        this.chunksInTheme = 0;
        this.currentThemeIndex = (this.currentThemeIndex + 1) % WORLD_ORDER.length;
      }
      themeId = WORLD_ORDER[this.currentThemeIndex];
      // Cycle smoothly through all 20 tactile surfaces so every texture appears regularly
      matId = MATERIAL_ORDER[sequenceIndex % MATERIAL_ORDER.length];
    }

    const theme = WORLD_THEMES[themeId];
    chunk.worldThemeId = themeId;
    chunk.surface.setMaterial(matId);
    (chunk.railLeft.material as THREE.MeshStandardMaterial).color.set(theme.sidePlatformColor);
    const seamMat = chunk.seamStrip.material as THREE.MeshStandardMaterial;
    seamMat.color.set(theme.accentColor);
    seamMat.emissive.set(theme.accentColor);

    this.populateScenery(chunk, theme);

    if (!isSafe) {
      this.populateObstaclesAndTokens(chunk, sequenceIndex, matId, theme);
    } else if (!this.isMenuShowcase && sequenceIndex === 1) {
      // Inviting opening line of collectible tokens across the bubble wrap sheet!
      this.spawnTokenLine(chunk, 0, -4, 4, 1.0);
    }
  }

  private sharedBankGeo = new THREE.BoxGeometry(28, 0.6, CHUNK_LENGTH);

  private clearScenery(sceneryGroup: THREE.Group) {
    while (sceneryGroup.children.length > 0) {
      const ch = sceneryGroup.children.pop()!;
      ch.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const m = obj as THREE.Mesh;
          if (!m.userData.sharedAsset) {
            if (m.geometry && m.geometry !== this.sharedBankGeo) {
              m.geometry.dispose();
            }
            if (m.material) {
              if (Array.isArray(m.material)) m.material.forEach((mat) => mat.dispose());
              else m.material.dispose();
            }
          }
        }
      });
      sceneryGroup.remove(ch);
    }
  }

  private populateScenery(chunk: TrackChunk, theme: WorldThemeDef) {
    this.clearScenery(chunk.sceneryGroup);

    // Procedural props remain a guaranteed fallback while the curated GLB library streams in.
    const fallbackGroup = new THREE.Group();
    fallbackGroup.name = 'procedural-scenery-fallback';
    const propCount = 4;
    for (let i = 0; i < propCount; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const distX = TRACK_WIDTH * 0.5 + 3.2 + ((i * 1.7 + chunk.index * 0.9) % 4.5);
      const localZ = -CHUNK_LENGTH * 0.36 + (i / (propCount - 1)) * CHUNK_LENGTH * 0.72;
      const clr = theme.propColors[(i + chunk.index) % theme.propColors.length];
      const prop = this.buildThemeProp(theme.id, clr, side);
      prop.position.set(side * distX, -0.25, localZ);
      fallbackGroup.add(prop);
    }
    chunk.sceneryGroup.add(fallbackGroup);

    const expectedZ = chunk.zCenter;
    const revision = ++chunk.sceneryRevision;
    void this.assetLibrary.createThemeProps(theme.id, chunk.index).then((assetGroup) => {
      // A recycled or reset chunk may look identical again; the revision token rejects stale requests.
      if (this.disposed || chunk.sceneryRevision !== revision || chunk.zCenter !== expectedZ || chunk.worldThemeId !== theme.id) {
        assetGroup.clear();
        return;
      }
      if (assetGroup.children.length > 0) {
        chunk.sceneryGroup.add(assetGroup);
        fallbackGroup.visible = false;
      }
    });

    // Wide subtle ground apron beneath rails extending outward into horizon fog
    const bankMat = new THREE.MeshStandardMaterial({
      color: theme.hemiGround,
      roughness: 0.92,
      metalness: 0.02,
    });
    const bankL = new THREE.Mesh(this.sharedBankGeo, bankMat);
    bankL.position.set(-TRACK_WIDTH * 0.5 - 14.3, -0.65, 0);
    const bankR = new THREE.Mesh(this.sharedBankGeo, bankMat);
    bankR.position.set(TRACK_WIDTH * 0.5 + 14.3, -0.65, 0);
    chunk.sceneryGroup.add(bankL, bankR);
  }

  private buildThemeProp(themeId: WorldThemeId, colorHex: string, side: number): THREE.Group {
    const g = new THREE.Group();
    const mat = new THREE.MeshPhysicalMaterial({
      color: colorHex,
      roughness: themeId === 'chrome_city' ? 0.08 : themeId === 'crystal_caverns' ? 0.14 : themeId === 'jelly_jungle' ? 0.12 : 0.45,
      metalness: themeId === 'chrome_city' ? 0.95 : themeId === 'crystal_caverns' ? 0.35 : 0.05,
      clearcoat: themeId === 'bubble_paradise' || themeId === 'jelly_jungle' ? 1.0 : 0.25,
      transparent: themeId === 'bubble_paradise' || themeId === 'jelly_jungle',
      opacity: themeId === 'bubble_paradise' ? 0.7 : themeId === 'jelly_jungle' ? 0.82 : 1.0,
    });
    const accentMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.4,
      emissive: themeId === 'crystal_caverns' || themeId === 'neon_dreamscape' ? colorHex : '#000000',
      emissiveIntensity: themeId === 'crystal_caverns' || themeId === 'neon_dreamscape' ? 0.4 : 0,
    });

    if (themeId === 'candy_kingdom') {
      // Lollipop tower
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 4.6, 10), accentMat);
      stick.position.y = 2.3;
      const head = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.45, 0.55, 20), mat);
      head.rotation.x = Math.PI / 2;
      head.position.y = 4.9;
      const swirl = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.14, 8, 18), accentMat);
      swirl.position.set(0, 4.9, 0.28);
      g.add(stick, head, swirl);
    } else if (themeId === 'bubble_paradise') {
      // Floating iridescent bubble cluster
      const b1 = new THREE.Mesh(new THREE.SphereGeometry(1.5, 16, 12), mat);
      b1.position.y = 2.4 + Math.random() * 1.4;
      const b2 = new THREE.Mesh(new THREE.SphereGeometry(0.85, 14, 10), mat);
      b2.position.set(-side * 1.0, 4.3, 0.4);
      const b3 = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 10), accentMat);
      b3.position.set(side * 0.7, 1.3, -0.5);
      g.add(b1, b2, b3);
    } else if (themeId === 'crystal_caverns') {
      // Angled crystal cluster
      const c1 = new THREE.Mesh(new THREE.OctahedronGeometry(1.25, 0), mat);
      c1.scale.set(0.75, 3.2, 0.75);
      c1.position.y = 2.8;
      c1.rotation.z = side * 0.22;
      const c2 = new THREE.Mesh(new THREE.OctahedronGeometry(0.85, 0), accentMat);
      c2.scale.set(0.7, 2.2, 0.7);
      c2.position.set(-side * 0.9, 1.6, 0.5);
      c2.rotation.z = -side * 0.35;
      g.add(c1, c2);
    } else if (themeId === 'slime_factory') {
      // Bubbling industrial vat
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.45, 2.8, 16), accentMat);
      base.position.y = 1.4;
      const goo = new THREE.Mesh(new THREE.SphereGeometry(1.15, 14, 10), mat);
      goo.position.y = 2.85;
      goo.scale.y = 0.6;
      const pipe = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.2, 8, 14, Math.PI), accentMat);
      pipe.position.y = 3.2;
      g.add(base, goo, pipe);
    } else if (themeId === 'marshmallow_mountains') {
      // Stacked pillow peaks
      const p1 = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.75, 2.2, 16), mat);
      p1.position.y = 1.1;
      const p2 = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.3, 1.9, 16), accentMat);
      p2.position.set(0, 3.1, 0);
      p2.rotation.z = 0.1 * side;
      g.add(p1, p2);
    } else if (themeId === 'chrome_city') {
      // Sleek chrome monolith + ring halo
      const tower = new THREE.Mesh(new THREE.BoxGeometry(1.6, 6.2, 1.6), mat);
      tower.position.y = 3.1;
      const halo = new THREE.Mesh(new THREE.TorusGeometry(1.4, 0.12, 8, 22), accentMat);
      halo.position.y = 4.6;
      halo.rotation.x = Math.PI / 2;
      g.add(tower, halo);
    } else if (themeId === 'jelly_jungle') {
      // Stacked translucent jelly cubes
      const j1 = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.8, 1.9), mat);
      j1.position.y = 0.9;
      const j2 = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.4, 1.3), mat);
      j2.position.set(0.15 * side, 2.45, 0);
      j2.rotation.y = 0.35;
      g.add(j1, j2);
    } else {
      // Sculpted dune / floating island / dream arch
      const dome = new THREE.Mesh(new THREE.SphereGeometry(2.1, 14, 10), mat);
      dome.scale.set(1.3, 1.2 + Math.random() * 0.5, 1.2);
      dome.position.y = 0.6;
      const cap = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.16, 8, 18), accentMat);
      cap.position.y = 2.6;
      g.add(dome, cap);
    }
    return g;
  }

  private populateObstaclesAndTokens(
    chunk: TrackChunk,
    seq: number,
    matId: MaterialId,
    theme: WorldThemeDef
  ) {
    const difficulty = Math.min(1, seq / 36);
    const lanes = [-1, 0, 1];
    // Shuffle lanes so one lane is ALWAYS cleanly open or jumpable/slideable
    for (let i = lanes.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [lanes[i], lanes[j]] = [lanes[j], lanes[i]];
    }

    const obsCount = difficulty < 0.3 ? 1 : Math.random() < 0.55 + difficulty * 0.25 ? 2 : 1;
    const zPos = chunk.zCenter + (Math.random() - 0.5) * 4;

    // Roll a fair pattern
    const patternRoll = Math.random();
    if (patternRoll < 0.14) {
      // Jungle-gym sequence: rope catch followed by a staggered lane weave.
      this.spawnObstacle(chunk, 'rope_swing', lanes[0], chunk.zCenter + 4.5, theme);
      this.spawnObstacle(chunk, 'foam_mover', lanes[1], chunk.zCenter - 3.5, theme);
      this.spawnObstacle(chunk, 'crystal_spinner', lanes[2], chunk.zCenter - 11.5, theme);
      for (let k = 0; k < 6; k++) {
        const t = k / 5;
        const lane = lanes[k % 3];
        this.spawnToken(chunk, lane * LANE_WIDTH, 1.25 + Math.sin(t * Math.PI) * 1.35, chunk.zCenter + 6 - k * 3.5);
      }
      return;
    }

    if (patternRoll < 0.3) {
      // Joyful marshmallow bounce pad leading into a high arc of tokens!
      const padLane = lanes[0];
      this.spawnObstacle(chunk, 'bounce_pad', padLane, chunk.zCenter + 3, theme);
      for (let k = 0; k < 5; k++) {
        const t = k / 4;
        this.spawnToken(chunk, padLane * LANE_WIDTH, 1.3 + Math.sin(t * Math.PI) * 2.8, chunk.zCenter + 1 - k * 2.3);
      }
      if (obsCount > 1) {
        this.spawnObstacle(chunk, 'jelly_cube', lanes[1], chunk.zCenter - 2, theme);
      }
      return;
    }

    for (let i = 0; i < obsCount; i++) {
      const lane = lanes[i];
      let kind: ObstacleKind;
      const r = Math.random();
      if (matId === 'bubblewrap' && r < 0.45) kind = 'bubble_wall';
      else if (r < 0.24) kind = 'jelly_cube';
      else if (r < 0.42) kind = 'foam_mover';
      else if (r < 0.58) kind = 'crystal_spinner';
      else if (r < 0.74) kind = 'bubble_wall';
      else if (r < 0.88) kind = 'falling_mallow';
      else kind = 'slime_puddle';

      this.spawnObstacle(chunk, kind, lane, zPos + (i === 1 ? -5.5 : 0), theme);
    }

    // Place inviting collectible tokens in the guaranteed-open lane
    const openLane = lanes[obsCount];
    this.spawnTokenLine(chunk, openLane, -5, 5, 1.0);
  }

  private spawnObstacle(chunk: TrackChunk, kind: ObstacleKind, lane: number, worldZ: number, theme: WorldThemeDef) {
    const g = new THREE.Group();
    const x = lane * LANE_WIDTH;
    let halfW = 0.82;
    let height = 1.45;
    let halfD = 0.7;
    let moveAmp = 0;
    let moveSpeed = 0;
    let destructible = false;
    let warnRing: THREE.Mesh | undefined;
    let swingPivot: THREE.Group | undefined;

    if (kind === 'jelly_cube') {
      const mat = new THREE.MeshPhysicalMaterial({
        color: theme.propColors[0],
        roughness: 0.08,
        metalness: 0.02,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.86,
        emissive: theme.accentColor,
        emissiveIntensity: 0.22,
      });
      const cube = new THREE.Mesh(new THREE.BoxGeometry(1.72, 1.55, 1.72), mat);
      cube.position.y = 0.78;
      cube.castShadow = true;
      const core = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.8, 0.9), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35 }));
      core.position.y = 0.82;
      g.add(cube, core);
      halfW = 0.78;
      height = 1.5;
      halfD = 0.78;
    } else if (kind === 'foam_mover') {
      const mat = new THREE.MeshPhysicalMaterial({
        color: '#fff1f5',
        roughness: 0.75,
        sheen: 0.8,
        sheenColor: new THREE.Color('#ff8fab'),
      });
      const stripeMat = new THREE.MeshStandardMaterial({ color: theme.accentColor, roughness: 0.4 });
      const block = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.45, 1.15), mat);
      block.position.y = 0.725;
      block.castShadow = true;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.98, 0.28, 1.22), stripeMat);
      stripe.position.y = 0.76;
      g.add(block, stripe);
      moveAmp = LANE_WIDTH * 0.75;
      moveSpeed = 1.7 + Math.random() * 0.9;
      halfW = 0.86;
      height = 1.4;
      halfD = 0.52;
    } else if (kind === 'bubble_wall') {
      // Destructible fun wall! Smashing pops bubbles for bonus score!
      destructible = true;
      const frameMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.25, metalness: 0.2 });
      const bMat = new THREE.MeshPhysicalMaterial({
        color: 0xbef2ff,
        roughness: 0.08,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.8,
        emissive: 0x0284c7,
        emissiveIntensity: 0.18,
      });
      const bGeo = new THREE.SphereGeometry(0.42, 10, 8);
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 3; c++) {
          const b = new THREE.Mesh(bGeo, bMat);
          b.position.set((c - 1) * 0.65, 0.45 + r * 0.68, 0);
          g.add(b);
        }
      }
      const base = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.16, 0.5), frameMat);
      base.position.y = 0.08;
      g.add(base);
      halfW = 0.95;
      height = 2.0;
      halfD = 0.35;
    } else if (kind === 'crystal_spinner') {
      const mat = new THREE.MeshPhysicalMaterial({
        color: '#67e8f9',
        roughness: 0.1,
        metalness: 0.45,
        clearcoat: 1.0,
        emissive: '#0891b2',
        emissiveIntensity: 0.35,
      });
      const hub = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), mat);
      hub.position.y = 0.9;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.36, 0.36), mat);
      blade.position.y = 0.9;
      blade.castShadow = true;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.5, 0.35, 8), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 }));
      base.position.y = 0.175;
      g.add(base, hub, blade);
      halfW = 0.92;
      height = 1.25;
      halfD = 0.45;
    } else if (kind === 'falling_mallow') {
      // Telegraphed ground warning ring + marshmallow hovering high until player approaches!
      const mMat = new THREE.MeshPhysicalMaterial({ color: 0xfff5f8, roughness: 0.82, sheen: 0.9, sheenColor: new THREE.Color('#ffadd2') });
      const mallow = new THREE.Mesh(new THREE.CylinderGeometry(0.88, 0.88, 1.35, 16), mMat);
      mallow.position.y = 5.5;
      mallow.castShadow = true;
      mallow.name = 'falling_body';
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.89, 0.08, 6, 16), new THREE.MeshStandardMaterial({ color: '#ff4d6d', roughness: 0.4 }));
      band.rotation.x = Math.PI / 2;
      band.position.y = 5.5;
      band.name = 'falling_band';
      warnRing = new THREE.Mesh(this.warnRingGeo, this.warnRingMat);
      warnRing.position.y = 0.05;
      g.add(mallow, band, warnRing);
      halfW = 0.78;
      height = 1.35;
      halfD = 0.78;
    } else if (kind === 'rope_swing') {
      // Soft jungle-gym frame with a suspended, animated grip rope.
      const frameMat = new THREE.MeshStandardMaterial({ color: 0x5b4636, roughness: 0.82 });
      const ropeMat = new THREE.MeshStandardMaterial({ color: 0xf4d7a1, roughness: 0.92 });
      const gripMat = new THREE.MeshPhysicalMaterial({
        color: theme.accentColor, roughness: 0.24, clearcoat: 0.9,
        emissive: theme.accentColor, emissiveIntensity: 0.16,
      });
      const postGeo = new THREE.CylinderGeometry(0.14, 0.2, 5.6, 10);
      const leftPost = new THREE.Mesh(postGeo, frameMat);
      leftPost.position.set(-1.55, 2.8, 0);
      const rightPost = new THREE.Mesh(postGeo, frameMat);
      rightPost.position.set(1.55, 2.8, 0);
      const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 3.35, 12), frameMat);
      crossbar.rotation.z = Math.PI / 2;
      crossbar.position.y = 5.45;
      swingPivot = new THREE.Group();
      swingPivot.position.set(0, 5.35, 0);
      const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 3.15, 8), ropeMat);
      rope.position.y = -1.58;
      const grip = new THREE.Mesh(new THREE.CapsuleGeometry(0.18, 0.58, 5, 10), gripMat);
      grip.rotation.z = Math.PI / 2;
      grip.position.y = -3.2;
      grip.castShadow = true;
      swingPivot.add(rope, grip);
      g.add(leftPost, rightPost, crossbar, swingPivot);
      halfW = 1.35;
      height = 0.2;
      halfD = 0.62;
    } else if (kind === 'slime_puddle') {
      destructible = true;
      const pMat = new THREE.MeshPhysicalMaterial({
        color: 0x4ade80,
        roughness: 0.08,
        clearcoat: 1.0,
        transparent: true,
        opacity: 0.86,
        emissive: 0x166534,
        emissiveIntensity: 0.3,
      });
      const disc = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.25, 0.14, 18), pMat);
      disc.position.y = 0.07;
      g.add(disc);
      halfW = 1.05;
      height = 0.35;
      halfD = 1.05;
    } else if (kind === 'bounce_pad') {
      destructible = true;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.22, 0.24, 18), new THREE.MeshStandardMaterial({ color: '#ff4d6d', roughness: 0.3 }));
      base.position.y = 0.12;
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 0.92, 0.18, 18), new THREE.MeshPhysicalMaterial({ color: '#fde047', roughness: 0.18, emissive: '#f59e0b', emissiveIntensity: 0.35 }));
      top.position.y = 0.28;
      g.add(base, top);
      halfW = 1.05;
      height = 0.5;
      halfD = 1.05;
    }

    const posX = x + this.getTrackOffset(worldZ);
    g.position.set(posX, 0, worldZ);
    g.rotation.y = this.getTrackHeading(worldZ);
    this.group.add(g);

    chunk.obstacles.push({
      id: this.obstacleIdCounter++,
      kind,
      mesh: g,
      lane,
      x: posX,
      y: 0,
      z: worldZ,
      halfW,
      height,
      halfD,
      phase: Math.random() * Math.PI * 2,
      moveAmp,
      moveSpeed,
      triggered: false,
      nearMissAwarded: false,
      destructible,
      warnRing,
      swingPivot,
    });
  }

  private spawnTokenLine(chunk: TrackChunk, lane: number, zStartOff: number, zEndOff: number, y: number) {
    const steps = 4;
    for (let i = 0; i < steps; i++) {
      const t = i / (steps - 1);
      this.spawnToken(chunk, lane * LANE_WIDTH, y, chunk.zCenter + zStartOff + (zEndOff - zStartOff) * t);
    }
  }

  private spawnToken(chunk: TrackChunk, x: number, y: number, z: number) {
    const mesh = new THREE.Mesh(this.tokenGeo, this.tokenMat);
    const worldX = x + this.getTrackOffset(z);
    mesh.position.set(worldX, y, z);
    mesh.scale.set(0.92, 1.05, 0.55);
    this.group.add(mesh);
    chunk.tokens.push({
      mesh,
      laneX: x,
      x: worldX,
      y,
      z,
      collected: false,
      phase: Math.random() * Math.PI * 2,
    });
  }

  public update(dt: number, speed: number, playerZ: number, timeSec: number): { scrolledChunk: boolean; activeTheme: WorldThemeDef } {
    const dz = speed * dt;
    let scrolledChunk = false;

    for (let i = 0; i < this.chunks.length; i++) {
      const c = this.chunks[i];
      c.zCenter += dz;
      c.surface.group.position.set(this.getTrackOffset(c.zCenter), 0, c.zCenter);
      c.surface.group.rotation.y = this.getTrackHeading(c.zCenter);
      c.surface.update(dt);

      // Move chunk obstacles & animate them
      for (let j = 0; j < c.obstacles.length; j++) {
        const o = c.obstacles[j];
        o.z += dz;
        o.mesh.position.z = o.z;
        o.mesh.rotation.y = this.getTrackHeading(o.z);

        if (o.kind === 'foam_mover') {
          o.phase += dt * o.moveSpeed;
          const offset = Math.sin(o.phase) * o.moveAmp;
          const laneX = THREE.MathUtils.clamp(o.lane * LANE_WIDTH + offset, -LANE_WIDTH - 0.15, LANE_WIDTH + 0.15);
          o.x = this.getTrackOffset(o.z) + laneX;
          o.mesh.position.x = o.x;
        } else {
          o.x = this.getTrackOffset(o.z) + o.lane * LANE_WIDTH;
          o.mesh.position.x = o.x;
        }

        if (o.kind === 'rope_swing' && o.swingPivot) {
          o.swingPivot.rotation.z = Math.sin(timeSec * 2.45 + o.phase) * 0.3;
          o.swingPivot.rotation.x = Math.cos(timeSec * 1.7 + o.phase) * 0.08;
        } else if (o.kind === 'crystal_spinner') {
          o.mesh.children[1].rotation.y += dt * 3.4;
          o.mesh.children[2].rotation.y += dt * 3.4;
        } else if (o.kind === 'jelly_cube') {
          const wob = 1 + Math.sin(timeSec * 6.5 + o.phase) * 0.08;
          o.mesh.scale.set(1 / Math.sqrt(wob), wob, 1 / Math.sqrt(wob));
        } else if (o.kind === 'falling_mallow') {
          const dist = playerZ - o.z;
          const body = o.mesh.getObjectByName('falling_body');
          const band = o.mesh.getObjectByName('falling_band');
          if (dist < 22 && dist > -4) {
            const fallT = THREE.MathUtils.clamp(1 - (dist - 8) / 14, 0, 1);
            const dropY = THREE.MathUtils.lerp(5.5, 0.72, fallT * fallT);
            if (body) body.position.y = dropY;
            if (band) band.position.y = dropY;
            if (o.warnRing) {
              const ringS = 0.75 + Math.sin(timeSec * 12) * 0.12;
              o.warnRing.scale.setScalar(ringS);
            }
          }
        }
      }

      // Move & spin collectible tokens
      for (let j = 0; j < c.tokens.length; j++) {
        const t = c.tokens[j];
        t.z += dz;
        if (!t.collected) {
          t.x = this.getTrackOffset(t.z) + t.laneX;
          t.mesh.position.x = t.x;
          t.mesh.position.z = t.z;
          t.mesh.position.y = t.y + Math.sin(timeSec * 4.2 + t.phase) * 0.16;
          t.mesh.rotation.y += dt * 3.1;
        }
      }

      // Recycle chunk when behind camera
      if (c.zCenter > CHUNK_LENGTH + 14) {
        let minZ = Infinity;
        for (let k = 0; k < this.chunks.length; k++) {
          if (this.chunks[k].zCenter < minZ) minZ = this.chunks[k].zCenter;
        }
        const nextZ = minZ - CHUNK_LENGTH;
        this.chunkCursor++;
        this.configureChunk(c, nextZ, this.chunkCursor + CHUNK_COUNT, this.isMenuShowcase);
        scrolledChunk = true;
      }
    }

    if (this.chasmGap) {
      this.applyChasmVisibility();
    }

    const activeTheme = this.getCurrentTheme(playerZ);
    return { scrolledChunk, activeTheme };
  }

  public dispose() {
    this.disposed = true;
    this.chunks.forEach((c) => {
      c.obstacles.forEach((o) => this.group.remove(o.mesh));
      c.tokens.forEach((t) => this.group.remove(t.mesh));
      this.clearScenery(c.sceneryGroup);
      c.surface.dispose();
    });
    this.sharedBankGeo.dispose();
    this.railGeo.dispose();
    this.seamGeo.dispose();
    this.tokenGeo.dispose();
    this.tokenMat.dispose();
    this.sharedRailMat.dispose();
    this.warnRingGeo.dispose();
    this.warnRingMat.dispose();
    this.obstacleGeos.forEach((g) => g.dispose());
    this.obstacleMats.forEach((m) => m.dispose());
    this.assetLibrary.dispose();
  }
}
