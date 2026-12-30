import * as THREE from 'three';
import { MATERIALS } from './MaterialRegistry';
import type { ProceduralTextures } from './ProceduralTextures';
import type { MaterialId, SurfaceProperties } from './types';

export interface SurfaceImpulse {
  active: boolean;
  localX: number;
  localZ: number;
  age: number;
  strength: number;
  radius: number;
  waveFreq: number;
  decay: number;
  elasticity: number;
  recoverySpeed: number;
  mode: 'indent' | 'ripple' | 'wobble' | 'pillow';
}

export interface BubbleItem {
  lx: number;
  lz: number;
  popped: boolean;
  popAnim: number; // 0..1 squash progress
}

export interface LeafItem {
  lx: number;
  ly: number;
  lz: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  rz: number;
  vrx: number;
  vry: number;
  vrz: number;
  scale: number;
  scattered: boolean;
  color: THREE.Color;
}

export interface TuftItem {
  lx: number;
  lz: number;
  bendX: number;
  bendZ: number;
  compress: number;
  baseScaleY: number;
}

export interface PebbleItem {
  lx: number;
  ly: number;
  lz: number;
  vy: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  ry: number;
  hopping: boolean;
}

const _m4 = new THREE.Matrix4();
const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _s = new THREE.Vector3();
const _c = new THREE.Color();

interface PbrTuning {
  normalScale: number;
  envMapIntensity: number;
  iridescence: number;
  iridescenceIOR: number;
  sheenRoughness: number;
  bumpFallback?: number;
}

const MATERIAL_PBR_TUNING: Record<MaterialId, PbrTuning> = {
  sand: { normalScale: 1.35, envMapIntensity: 0.9, iridescence: 0, iridescenceIOR: 1.3, sheenRoughness: 0.9 },
  slime: { normalScale: 1.15, envMapIntensity: 1.35, iridescence: 0.35, iridescenceIOR: 1.35, sheenRoughness: 0.35 },
  foam: { normalScale: 1.15, envMapIntensity: 0.75, iridescence: 0, iridescenceIOR: 1.25, sheenRoughness: 0.85 },
  bubblewrap: { normalScale: 1.25, envMapIntensity: 1.45, iridescence: 0.75, iridescenceIOR: 1.33, sheenRoughness: 0.2 },
  chrome: { normalScale: 1.0, envMapIntensity: 1.75, iridescence: 0.55, iridescenceIOR: 1.5, sheenRoughness: 0.1 },
  carpet: { normalScale: 1.45, envMapIntensity: 0.65, iridescence: 0, iridescenceIOR: 1.2, sheenRoughness: 0.92 },
  jelly: { normalScale: 1.15, envMapIntensity: 1.4, iridescence: 0.22, iridescenceIOR: 1.38, sheenRoughness: 0.2 },
  crystal: { normalScale: 1.45, envMapIntensity: 1.65, iridescence: 0.7, iridescenceIOR: 1.55, sheenRoughness: 0.18 },
  water: { normalScale: 1.15, envMapIntensity: 1.6, iridescence: 0.4, iridescenceIOR: 1.33, sheenRoughness: 0.15 },
  leaves: { normalScale: 1.45, envMapIntensity: 0.85, iridescence: 0, iridescenceIOR: 1.25, sheenRoughness: 0.75 },
  snow: { normalScale: 1.2, envMapIntensity: 1.05, iridescence: 0.15, iridescenceIOR: 1.31, sheenRoughness: 0.8 },
  honey: { normalScale: 1.1, envMapIntensity: 1.45, iridescence: 0.18, iridescenceIOR: 1.49, sheenRoughness: 0.2 },
  lava: { normalScale: 1.6, envMapIntensity: 1.15, iridescence: 0, iridescenceIOR: 1.4, sheenRoughness: 0.85 },
  velvet: { normalScale: 1.2, envMapIntensity: 0.8, iridescence: 0.12, iridescenceIOR: 1.3, sheenRoughness: 0.65 },
  moss: { normalScale: 1.5, envMapIntensity: 0.7, iridescence: 0, iridescenceIOR: 1.25, sheenRoughness: 0.88 },
  pebbles: { normalScale: 1.65, envMapIntensity: 1.25, iridescence: 0, iridescenceIOR: 1.4, sheenRoughness: 0.5 },
  confetti: { normalScale: 1.25, envMapIntensity: 1.5, iridescence: 0.85, iridescenceIOR: 1.45, sheenRoughness: 0.25 },
  clay: { normalScale: 1.25, envMapIntensity: 0.85, iridescence: 0, iridescenceIOR: 1.3, sheenRoughness: 0.75 },
  ice: { normalScale: 1.5, envMapIntensity: 1.55, iridescence: 0.52, iridescenceIOR: 1.31, sheenRoughness: 0.25 },
  grass: { normalScale: 1.4, envMapIntensity: 0.8, iridescence: 0, iridescenceIOR: 1.28, sheenRoughness: 0.78 },
};

export class DeformableSurface {
  public group = new THREE.Group();
  public mesh: THREE.Mesh;
  public geometry: THREE.BufferGeometry;
  public material: THREE.MeshPhysicalMaterial;
  public materialId: MaterialId;
  public width: number;
  public length: number;
  public props: SurfaceProperties;

  private baseY: Float32Array;
  private impulses: SurfaceImpulse[] = [];
  private impulseCursor = 0;
  private dirtyVertices = false;
  private normalTimer = 0;
  private liquidUniforms: {
    uTime: { value: number };
    uImpact: { value: number };
    uLiquidTint: { value: THREE.Color };
    uOpticalStrength: { value: number };
    uWaveScale: { value: number };
  } | null = null;

  // Special interactive 3D overlays per surface type
  public bubbleMesh: THREE.InstancedMesh | null = null;
  public bubbles: BubbleItem[] = [];

  public leafMesh: THREE.InstancedMesh | null = null;
  public leaves: LeafItem[] = [];

  public tuftMesh: THREE.InstancedMesh | null = null;
  public tufts: TuftItem[] = [];

  public pebbleMesh: THREE.InstancedMesh | null = null;
  public pebbles: PebbleItem[] = [];

  public jellyBlocks: Array<{ mesh: THREE.Mesh; wobble: number; wobblePhase: number; baseScaleY: number }> = [];

  private textures: ProceduralTextures;
  private repeatX: number;
  private repeatY: number;

  // Shared micro geometries cached per instance for safe cleanup
  private ownedGeos: THREE.BufferGeometry[] = [];
  private ownedMats: THREE.Material[] = [];

  constructor(
    width: number,
    length: number,
    widthSegs: number,
    lengthSegs: number,
    materialId: MaterialId,
    textures: ProceduralTextures,
    repeatX = 2,
    repeatY = 4
  ) {
    this.width = width;
    this.length = length;
    this.materialId = materialId;
    this.textures = textures;
    this.repeatX = repeatX;
    this.repeatY = repeatY;
    this.props = { ...MATERIALS[materialId].properties };

    const geo = new THREE.PlaneGeometry(width, length, widthSegs, lengthSegs);
    geo.rotateX(-Math.PI / 2);
    this.geometry = geo;
    const pos = geo.attributes.position;
    this.baseY = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      this.baseY[i] = pos.getY(i);
    }

    const def = MATERIALS[materialId];
    const tune = MATERIAL_PBR_TUNING[materialId];
    const texSet = textures.getSet(materialId, repeatX, repeatY);
    this.material = new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(0xffffff),
      map: texSet.map,
      normalMap: texSet.normalMap,
      normalScale: new THREE.Vector2(tune.normalScale, tune.normalScale),
      roughnessMap: texSet.roughnessMap,
      // Keep scalar roughness at 1.0 so the calibrated roughnessMap drives true per-pixel micro-roughness!
      roughness: 1.0,
      metalness: def.metalness,
      clearcoat: def.clearcoat,
      clearcoatRoughness: def.clearcoatRoughness,
      sheen: def.sheen,
      sheenRoughness: tune.sheenRoughness,
      sheenColor: new THREE.Color(def.accentColor),
      iridescence: tune.iridescence,
      iridescenceIOR: tune.iridescenceIOR,
      envMapIntensity: tune.envMapIntensity,
      emissive: new THREE.Color(def.emissiveColor),
      emissiveIntensity: def.emissiveIntensity,
      transparent: def.transparent,
      opacity: def.opacity,
      transmission: materialId === 'water' ? 0.34 : materialId === 'slime' ? 0.18 : materialId === 'jelly' ? 0.28 : materialId === 'honey' ? 0.12 : 0,
      thickness: materialId === 'water' ? 0.72 : materialId === 'slime' ? 0.48 : materialId === 'jelly' ? 0.62 : materialId === 'honey' ? 0.38 : 0,
      ior: materialId === 'water' || materialId === 'jelly' ? 1.333 : materialId === 'honey' || materialId === 'slime' ? 1.38 : 1.5,
    });
    this.configureLiquidOptics(materialId);

    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.receiveShadow = true;
    this.group.add(this.mesh);

    for (let i = 0; i < 14; i++) {
      this.impulses.push({
        active: false,
        localX: 0,
        localZ: 0,
        age: 0,
        strength: 0,
        radius: 1,
        waveFreq: 8,
        decay: 2,
        elasticity: 0.5,
        recoverySpeed: 1,
        mode: 'ripple',
      });
    }

    this.rebuildSpecialLayers(materialId);
  }

  setMaterial(materialId: MaterialId, colorOverride?: string, propsOverride?: Partial<SurfaceProperties>) {
    const changedType = this.materialId !== materialId;
    this.materialId = materialId;
    const def = MATERIALS[materialId];
    const tune = MATERIAL_PBR_TUNING[materialId];
    this.props = { ...def.properties, ...(propsOverride ?? {}) };

    const texSet = this.textures.getSet(materialId, this.repeatX, this.repeatY);
    // Avoid double-multiplying albedo by def.baseColor when no custom tint is chosen
    if (colorOverride && colorOverride.toLowerCase() !== def.baseColor.toLowerCase()) {
      this.material.color.set(colorOverride);
    } else {
      this.material.color.setHex(0xffffff);
    }
    this.material.map = texSet.map;
    this.material.bumpMap = null;
    this.material.normalMap = texSet.normalMap;
    this.material.normalScale.set(tune.normalScale, tune.normalScale);
    this.material.roughnessMap = texSet.roughnessMap;
    this.material.roughness = 1.0;
    this.material.metalness = def.metalness;
    this.material.clearcoat = def.clearcoat;
    this.material.clearcoatRoughness = def.clearcoatRoughness;
    this.material.sheen = def.sheen;
    this.material.sheenRoughness = tune.sheenRoughness;
    this.material.sheenColor.set(def.accentColor);
    this.material.iridescence = tune.iridescence;
    this.material.iridescenceIOR = tune.iridescenceIOR;
    this.material.envMapIntensity = tune.envMapIntensity;
    this.material.emissive.set(def.emissiveColor);
    this.material.emissiveIntensity = def.emissiveIntensity;
    this.material.transparent = def.transparent;
    this.material.opacity = def.opacity;
    this.material.transmission = materialId === 'water' ? 0.34 : materialId === 'slime' ? 0.18 : materialId === 'jelly' ? 0.28 : materialId === 'honey' ? 0.12 : 0;
    this.material.thickness = materialId === 'water' ? 0.72 : materialId === 'slime' ? 0.48 : materialId === 'jelly' ? 0.62 : materialId === 'honey' ? 0.38 : 0;
    this.material.ior = materialId === 'water' || materialId === 'jelly' ? 1.333 : materialId === 'honey' || materialId === 'slime' ? 1.38 : 1.5;
    this.configureLiquidOptics(materialId);
    this.material.needsUpdate = true;

    this.resetDeformation();
    if (changedType) {
      this.rebuildSpecialLayers(materialId);
    } else {
      this.resetSpecialLayerState();
    }
  }

  private clearSpecialLayers() {
    if (this.bubbleMesh) {
      this.group.remove(this.bubbleMesh);
      this.bubbleMesh = null;
    }
    if (this.leafMesh) {
      this.group.remove(this.leafMesh);
      this.leafMesh = null;
    }
    if (this.tuftMesh) {
      this.group.remove(this.tuftMesh);
      this.tuftMesh = null;
    }
    if (this.pebbleMesh) {
      this.group.remove(this.pebbleMesh);
      this.pebbleMesh = null;
    }
    for (const j of this.jellyBlocks) {
      this.group.remove(j.mesh);
    }
    this.jellyBlocks = [];
    this.bubbles = [];
    this.leaves = [];
    this.tufts = [];
    this.pebbles = [];
    this.ownedGeos.forEach((g) => g.dispose());
    this.ownedMats.forEach((m) => m.dispose());
    this.ownedGeos = [];
    this.ownedMats = [];
  }

  public rebuildSpecialLayers(materialId: MaterialId) {
    this.clearSpecialLayers();

    if (materialId === 'bubblewrap') {
      const cols = Math.max(6, Math.round(this.width / 0.85));
      const rows = Math.max(6, Math.round(this.length / 0.92));
      const total = cols * rows;
      const bGeo = new THREE.SphereGeometry(0.32, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.56);
      const bMat = new THREE.MeshPhysicalMaterial({
        color: 0xd9f6ff,
        roughness: 0.08,
        metalness: 0.06,
        clearcoat: 1.0,
        clearcoatRoughness: 0.05,
        transparent: true,
        opacity: 0.82,
        emissive: 0x0b4c68,
        emissiveIntensity: 0.14,
      });
      this.ownedGeos.push(bGeo);
      this.ownedMats.push(bMat);
      this.bubbleMesh = new THREE.InstancedMesh(bGeo, bMat, total);
      this.bubbleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.bubbleMesh.frustumCulled = false;

      const stepX = (this.width - 0.8) / cols;
      const stepZ = (this.length - 0.8) / rows;
      let idx = 0;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const offset = r % 2 === 0 ? 0 : stepX * 0.25;
          const lx = -this.width * 0.5 + 0.4 + stepX * (c + 0.5) + offset * 0.5;
          const lz = -this.length * 0.5 + 0.4 + stepZ * (r + 0.5);
          this.bubbles.push({ lx, lz, popped: false, popAnim: 0 });
          _p.set(lx, 0.01, lz);
          _q.identity();
          _s.set(1, 0.72, 1);
          _m4.compose(_p, _q, _s);
          this.bubbleMesh.setMatrixAt(idx, _m4);
          _c.setHSL(0.52 + ((r + c) % 4) * 0.03, 0.85, 0.84);
          this.bubbleMesh.setColorAt(idx, _c);
          idx++;
        }
      }
      this.bubbleMesh.instanceMatrix.needsUpdate = true;
      if (this.bubbleMesh.instanceColor) this.bubbleMesh.instanceColor.needsUpdate = true;
      this.group.add(this.bubbleMesh);
    }

    if (materialId === 'leaves' || materialId === 'confetti') {
      const isConfetti = materialId === 'confetti';
      const count = Math.min(isConfetti ? 220 : 180, Math.round((this.width * this.length) * (isConfetti ? 1.15 : 0.95)));
      const lGeo = isConfetti
        ? new THREE.PlaneGeometry(0.42, 0.24, 1, 1)
        : new THREE.PlaneGeometry(0.56, 0.34, 2, 1);
      lGeo.rotateX(-Math.PI / 2);
      if (!isConfetti) {
        const lp = lGeo.attributes.position;
        for (let i = 0; i < lp.count; i++) {
          const lx = lp.getX(i);
          lp.setY(i, Math.abs(lx) * 0.14);
        }
        lGeo.computeVertexNormals();
      }
      const lMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: isConfetti ? 0.22 : 0.7,
        metalness: isConfetti ? 0.72 : 0.0,
        side: THREE.DoubleSide,
      });
      this.ownedGeos.push(lGeo);
      this.ownedMats.push(lMat);
      this.leafMesh = new THREE.InstancedMesh(lGeo, lMat, count);
      this.leafMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.leafMesh.frustumCulled = false;

      const palette = isConfetti
        ? ['#f43f5e', '#facc15', '#38bdf8', '#a855f7', '#34d399', '#fb923c', '#ffffff']
        : ['#e65100', '#f4a227', '#c62828', '#ffca28', '#d84315', '#ff7043'];
      for (let i = 0; i < count; i++) {
        const lx = (Math.random() - 0.5) * (this.width - 0.6);
        const lz = (Math.random() - 0.5) * (this.length - 0.6);
        const clr = new THREE.Color(palette[i % palette.length]);
        const item: LeafItem = {
          lx,
          ly: 0.04 + Math.random() * 0.05,
          lz,
          vx: 0,
          vy: 0,
          vz: 0,
          rx: (Math.random() - 0.5) * 0.2,
          ry: Math.random() * Math.PI * 2,
          rz: (Math.random() - 0.5) * 0.2,
          vrx: 0,
          vry: 0,
          vrz: 0,
          scale: isConfetti ? 0.78 + Math.random() * 0.45 : 0.8 + Math.random() * 0.55,
          scattered: false,
          color: clr,
        };
        this.leaves.push(item);
        _p.set(item.lx, item.ly, item.lz);
        _e.set(item.rx, item.ry, item.rz);
        _q.setFromEuler(_e);
        _s.setScalar(item.scale);
        _m4.compose(_p, _q, _s);
        this.leafMesh.setMatrixAt(i, _m4);
        this.leafMesh.setColorAt(i, clr);
      }
      this.leafMesh.instanceMatrix.needsUpdate = true;
      if (this.leafMesh.instanceColor) this.leafMesh.instanceColor.needsUpdate = true;
      this.group.add(this.leafMesh);
    }

    if (materialId === 'carpet' || materialId === 'grass') {
      const isGrass = materialId === 'grass';
      const count = Math.min(isGrass ? 240 : 200, Math.round((this.width * this.length) * (isGrass ? 1.35 : 1.1)));
      const tGeo = isGrass
        ? new THREE.ConeGeometry(0.085, 0.52, 4)
        : new THREE.ConeGeometry(0.11, 0.34, 4);
      tGeo.translate(0, isGrass ? 0.26 : 0.17, 0);
      const tMat = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: isGrass ? 0.86 : 0.96,
        metalness: 0.0,
      });
      this.ownedGeos.push(tGeo);
      this.ownedMats.push(tMat);
      this.tuftMesh = new THREE.InstancedMesh(tGeo, tMat, count);
      this.tuftMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.tuftMesh.frustumCulled = false;

      for (let i = 0; i < count; i++) {
        const lx = (Math.random() - 0.5) * (this.width - 0.5);
        const lz = (Math.random() - 0.5) * (this.length - 0.5);
        const baseScaleY = isGrass ? 0.95 + Math.random() * 0.75 : 0.8 + Math.random() * 0.4;
        this.tufts.push({ lx, lz, bendX: 0, bendZ: 0, compress: 0, baseScaleY });
        _p.set(lx, 0, lz);
        _q.identity();
        _s.set(1, baseScaleY, 1);
        _m4.compose(_p, _q, _s);
        this.tuftMesh.setMatrixAt(i, _m4);
        if (isGrass) {
          _c.setHSL(0.28 + (Math.random() - 0.5) * 0.07, 0.72, 0.42 + Math.random() * 0.18);
        } else {
          _c.setHSL(0.95 + (Math.random() - 0.5) * 0.04, 0.88, 0.72 + Math.random() * 0.16);
        }
        this.tuftMesh.setColorAt(i, _c);
      }
      this.tuftMesh.instanceMatrix.needsUpdate = true;
      if (this.tuftMesh.instanceColor) this.tuftMesh.instanceColor.needsUpdate = true;
      this.group.add(this.tuftMesh);
    }

    if (materialId === 'pebbles') {
      const count = Math.min(120, Math.round((this.width * this.length) * 0.65));
      const pGeo = new THREE.SphereGeometry(0.26, 8, 6);
      const pMat = new THREE.MeshPhysicalMaterial({
        color: 0xffffff,
        roughness: 0.34,
        metalness: 0.06,
        clearcoat: 0.35,
      });
      this.ownedGeos.push(pGeo);
      this.ownedMats.push(pMat);
      this.pebbleMesh = new THREE.InstancedMesh(pGeo, pMat, count);
      this.pebbleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.pebbleMesh.frustumCulled = false;

      const stonePalette = ['#94a3b8', '#cbd5e1', '#64748b', '#a8a29e', '#d6d3d1', '#78716c'];
      for (let i = 0; i < count; i++) {
        const lx = (Math.random() - 0.5) * (this.width - 0.6);
        const lz = (Math.random() - 0.5) * (this.length - 0.6);
        const scaleX = 0.75 + Math.random() * 0.65;
        const scaleY = 0.28 + Math.random() * 0.22;
        const scaleZ = 0.75 + Math.random() * 0.65;
        const ry = Math.random() * Math.PI * 2;
        const ly = 0.02 + scaleY * 0.14;
        this.pebbles.push({ lx, ly, lz, vy: 0, scaleX, scaleY, scaleZ, ry, hopping: false });
        _p.set(lx, ly, lz);
        _e.set(0, ry, 0);
        _q.setFromEuler(_e);
        _s.set(scaleX, scaleY, scaleZ);
        _m4.compose(_p, _q, _s);
        this.pebbleMesh.setMatrixAt(i, _m4);
        _c.set(stonePalette[i % stonePalette.length]);
        this.pebbleMesh.setColorAt(i, _c);
      }
      this.pebbleMesh.instanceMatrix.needsUpdate = true;
      if (this.pebbleMesh.instanceColor) this.pebbleMesh.instanceColor.needsUpdate = true;
      this.group.add(this.pebbleMesh);
    }

    if (materialId === 'jelly') {
      // Translucent wobbling gelatin cubes lining the edges
      const jGeo = new THREE.BoxGeometry(1.1, 0.95, 1.1);
      jGeo.translate(0, 0.475, 0);
      this.ownedGeos.push(jGeo);
      const count = this.length > 10 ? 6 : 4;
      for (let i = 0; i < count; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const jMat = new THREE.MeshPhysicalMaterial({
          color: i % 3 === 0 ? 0xff4d6d : i % 3 === 1 ? 0xff9f1c : 0xff6b4a,
          roughness: 0.08,
          metalness: 0.02,
          clearcoat: 1.0,
          transparent: true,
          opacity: 0.78,
          emissive: 0x450b16,
          emissiveIntensity: 0.25,
        });
        this.ownedMats.push(jMat);
        const mesh = new THREE.Mesh(jGeo, jMat);
        const zOff = -this.length * 0.38 + (Math.floor(i / 2) / Math.max(1, count / 2 - 1)) * this.length * 0.76;
        mesh.position.set(side * (this.width * 0.5 + 0.55), 0, zOff);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        this.group.add(mesh);
        this.jellyBlocks.push({
          mesh,
          wobble: 0,
          wobblePhase: Math.random() * Math.PI * 2,
          baseScaleY: 0.8 + Math.random() * 0.65,
        });
        mesh.scale.y = this.jellyBlocks[this.jellyBlocks.length - 1].baseScaleY;
      }
    }
  }

  public resetSpecialLayerState() {
    if (this.bubbleMesh && this.bubbles.length > 0) {
      for (let i = 0; i < this.bubbles.length; i++) {
        const b = this.bubbles[i];
        b.popped = false;
        b.popAnim = 0;
        _p.set(b.lx, 0.01, b.lz);
        _q.identity();
        _s.set(1, 0.72, 1);
        _m4.compose(_p, _q, _s);
        this.bubbleMesh.setMatrixAt(i, _m4);
        _c.setHSL(0.52 + (i % 4) * 0.03, 0.85, 0.84);
        this.bubbleMesh.setColorAt(i, _c);
      }
      this.bubbleMesh.instanceMatrix.needsUpdate = true;
      if (this.bubbleMesh.instanceColor) this.bubbleMesh.instanceColor.needsUpdate = true;
    }

    if (this.leafMesh && this.leaves.length > 0) {
      for (let i = 0; i < this.leaves.length; i++) {
        const l = this.leaves[i];
        l.scattered = false;
        l.lx = (Math.random() - 0.5) * (this.width - 0.6);
        l.ly = 0.04 + Math.random() * 0.05;
        l.lz = (Math.random() - 0.5) * (this.length - 0.6);
        l.vx = l.vy = l.vz = 0;
        l.vrx = l.vry = l.vrz = 0;
        _p.set(l.lx, l.ly, l.lz);
        _e.set(l.rx, l.ry, l.rz);
        _q.setFromEuler(_e);
        _s.setScalar(l.scale);
        _m4.compose(_p, _q, _s);
        this.leafMesh.setMatrixAt(i, _m4);
      }
      this.leafMesh.instanceMatrix.needsUpdate = true;
    }

    if (this.tuftMesh && this.tufts.length > 0) {
      for (let i = 0; i < this.tufts.length; i++) {
        const t = this.tufts[i];
        t.bendX = 0;
        t.bendZ = 0;
        t.compress = 0;
        _p.set(t.lx, 0, t.lz);
        _q.identity();
        _s.set(1, t.baseScaleY, 1);
        _m4.compose(_p, _q, _s);
        this.tuftMesh.setMatrixAt(i, _m4);
      }
      this.tuftMesh.instanceMatrix.needsUpdate = true;
    }

    if (this.pebbleMesh && this.pebbles.length > 0) {
      for (let i = 0; i < this.pebbles.length; i++) {
        const pb = this.pebbles[i];
        pb.hopping = false;
        pb.vy = 0;
        pb.ly = 0.02 + pb.scaleY * 0.14;
        _p.set(pb.lx, pb.ly, pb.lz);
        _e.set(0, pb.ry, 0);
        _q.setFromEuler(_e);
        _s.set(pb.scaleX, pb.scaleY, pb.scaleZ);
        _m4.compose(_p, _q, _s);
        this.pebbleMesh.setMatrixAt(i, _m4);
      }
      this.pebbleMesh.instanceMatrix.needsUpdate = true;
    }
  }

  public resetDeformation() {
    for (let i = 0; i < this.impulses.length; i++) {
      this.impulses[i].active = false;
    }
    const pos = this.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      pos.setY(i, this.baseY[i]);
    }
    pos.needsUpdate = true;
    this.geometry.computeVertexNormals();
    this.dirtyVertices = false;
  }

  public applyImpact(
    localX: number,
    localZ: number,
    strength: number,
    customProps?: SurfaceProperties
  ): { bubblesPopped: number; leavesScattered: number } {
    const p = customProps ?? this.props;
    const imp = this.impulses[this.impulseCursor];
    this.impulseCursor = (this.impulseCursor + 1) % this.impulses.length;

    imp.active = true;
    imp.localX = localX;
    imp.localZ = localZ;
    imp.age = 0;
    imp.strength = Math.min(1.6, strength * p.compressionStrength * p.impactSensitivity);
    imp.radius = p.deformationRadius;
    imp.waveFreq = p.waveFrequency;
    imp.decay = p.rippleDecay;
    imp.elasticity = p.elasticity;
    imp.recoverySpeed = p.recoverySpeed;

    if (this.materialId === 'sand' || this.materialId === 'snow' || this.materialId === 'clay') imp.mode = 'indent';
    else if (this.materialId === 'foam' || this.materialId === 'carpet' || this.materialId === 'moss' || this.materialId === 'velvet') imp.mode = 'pillow';
    else if (this.materialId === 'jelly') imp.mode = 'wobble';
    else imp.mode = 'ripple';

    this.dirtyVertices = true;

    let bubblesPopped = 0;
    let leavesScattered = 0;

    // Pop individual bubbles under the impact footprint (each pops only once!)
    if (this.bubbleMesh && this.bubbles.length > 0) {
      const popRadSq = Math.max(0.85, p.deformationRadius * 0.95) ** 2;
      for (let i = 0; i < this.bubbles.length; i++) {
        const b = this.bubbles[i];
        if (b.popped) continue;
        const dx = b.lx - localX;
        const dz = b.lz - localZ;
        if (dx * dx + dz * dz <= popRadSq) {
          b.popped = true;
          b.popAnim = 0.01;
          bubblesPopped++;
          _c.setHex(0x6fb8d6);
          this.bubbleMesh.setColorAt(i, _c);
        }
      }
      if (bubblesPopped > 0 && this.bubbleMesh.instanceColor) {
        this.bubbleMesh.instanceColor.needsUpdate = true;
      }
    }

    // Scatter individual 3D autumn leaves
    if (this.leafMesh && this.leaves.length > 0) {
      const rSq = Math.max(1.5, p.deformationRadius * 1.4) ** 2;
      for (let i = 0; i < this.leaves.length; i++) {
        const l = this.leaves[i];
        if (l.scattered) continue;
        const dx = l.lx - localX;
        const dz = l.lz - localZ;
        const dSq = dx * dx + dz * dz;
        if (dSq <= rSq) {
          const d = Math.max(0.25, Math.sqrt(dSq));
          l.scattered = true;
          l.vx = (dx / d) * (2.6 + Math.random() * 2.5) * strength;
          l.vy = (2.8 + Math.random() * 3.4) * strength;
          l.vz = (dz / d) * (2.0 + Math.random() * 2.2) * strength;
          l.vrx = (Math.random() - 0.5) * 10;
          l.vry = (Math.random() - 0.5) * 10;
          l.vrz = (Math.random() - 0.5) * 10;
          leavesScattered++;
        }
      }
    }

    // Bend fluffy carpet pile tufts away from the impact point
    if (this.tuftMesh && this.tufts.length > 0) {
      const rSq = (p.deformationRadius * 1.3) ** 2;
      for (let i = 0; i < this.tufts.length; i++) {
        const t = this.tufts[i];
        const dx = t.lx - localX;
        const dz = t.lz - localZ;
        const dSq = dx * dx + dz * dz;
        if (dSq <= rSq) {
          const d = Math.max(0.2, Math.sqrt(dSq));
          const amt = (1 - d / Math.sqrt(rSq)) * 0.95;
          t.bendX = (dx / d) * amt;
          t.bendZ = (dz / d) * amt;
          t.compress = Math.min(0.8, amt);
        }
      }
    }

    // Hop nearby river pebbles when stepped on
    if (this.pebbleMesh && this.pebbles.length > 0) {
      const rSq = Math.max(1.4, p.deformationRadius * 1.25) ** 2;
      for (let i = 0; i < this.pebbles.length; i++) {
        const pb = this.pebbles[i];
        const dx = pb.lx - localX;
        const dz = pb.lz - localZ;
        if (dx * dx + dz * dz <= rSq) {
          pb.hopping = true;
          pb.vy = Math.max(pb.vy, (1.8 + Math.random() * 2.2) * Math.min(1.5, strength));
        }
      }
    }

    // Wobble nearby jelly blocks
    for (let i = 0; i < this.jellyBlocks.length; i++) {
      this.jellyBlocks[i].wobble = Math.min(1.4, this.jellyBlocks[i].wobble + strength * 0.85);
    }

    return { bubblesPopped, leavesScattered };
  }

  private configureLiquidOptics(materialId: MaterialId) {
    const profiles: Partial<Record<MaterialId, { tint: string; strength: number; waveScale: number }>> = {
      water: { tint: '#8be5ff', strength: 0.9, waveScale: 15.0 },
      slime: { tint: '#baff9b', strength: 0.72, waveScale: 8.5 },
      jelly: { tint: '#ffb1d0', strength: 0.82, waveScale: 11.5 },
      honey: { tint: '#ffd06b', strength: 0.78, waveScale: 6.5 },
      lava: { tint: '#ff6a24', strength: 0.7, waveScale: 9.0 },
      chrome: { tint: '#dceeff', strength: 0.48, waveScale: 17.0 },
      ice: { tint: '#b9efff', strength: 0.52, waveScale: 19.0 },
    };
    const profile = profiles[materialId];
    if (!profile) {
      this.liquidUniforms = null;
      this.material.onBeforeCompile = () => {};
      this.material.customProgramCacheKey = () => 'texture-run-solid-surface-v2';
      return;
    }

    const uniforms = {
      uTime: { value: 0 },
      uImpact: { value: 0 },
      uLiquidTint: { value: new THREE.Color(profile.tint) },
      uOpticalStrength: { value: profile.strength },
      uWaveScale: { value: profile.waveScale },
    };
    this.liquidUniforms = uniforms;
    this.material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
          varying vec2 vTextureRunLiquidUv;`
        )
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          vTextureRunLiquidUv = uv;`
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>
          uniform float uTime;
          uniform float uImpact;
          uniform vec3 uLiquidTint;
          uniform float uOpticalStrength;
          uniform float uWaveScale;
          varying vec2 vTextureRunLiquidUv;`
        )
        .replace(
          '#include <opaque_fragment>',
          `// Animated optical detail: grazing Fresnel, moving caustic bands and impact shimmer.
          float liquidFacing = abs(dot(normalize(normal), normalize(vViewPosition)));
          float liquidFresnel = pow(1.0 - clamp(liquidFacing, 0.0, 1.0), 3.2);
          vec2 liquidUv = vTextureRunLiquidUv * uWaveScale;
          float liquidWaveA = sin(liquidUv.x * 0.73 + uTime * 1.65) *
                              cos(liquidUv.y * 0.61 - uTime * 1.12);
          float liquidWaveB = sin((liquidUv.x + liquidUv.y) * 0.43 - uTime * 0.82);
          float liquidCaustic = pow(max(0.0, 0.5 + 0.5 * liquidWaveA * liquidWaveB), 5.0);
          float liquidGlint = pow(max(0.0, sin(liquidUv.x * 1.7 + liquidUv.y * 1.3 + uTime * 2.2)), 18.0);
          diffuseColor.rgb = mix(diffuseColor.rgb, uLiquidTint, uOpticalStrength * (0.045 + liquidFresnel * 0.18));
          diffuseColor.rgb += uLiquidTint * liquidCaustic * uOpticalStrength * (0.075 + uImpact * 0.16);
          diffuseColor.rgb += vec3(1.0) * (liquidFresnel * 0.16 + liquidGlint * (0.035 + uImpact * 0.12)) * uOpticalStrength;
          #include <opaque_fragment>`
        );
    };
    this.material.customProgramCacheKey = () => `texture-run-liquid-optics-v2-${materialId}`;
  }

  update(dt: number) {
    if (this.liquidUniforms) {
      this.liquidUniforms.uTime.value += Math.min(dt, 0.05);
      let impact = 0;
      for (const impulse of this.impulses) {
        if (impulse.active) impact = Math.max(impact, impulse.strength * Math.exp(-impulse.age * 3.4));
      }
      this.liquidUniforms.uImpact.value = THREE.MathUtils.damp(this.liquidUniforms.uImpact.value, impact, 9.0, dt);
    }
    let anyActive = false;
    for (let i = 0; i < this.impulses.length; i++) {
      const imp = this.impulses[i];
      if (!imp.active) continue;
      imp.age += dt;
      const maxAge = imp.mode === 'indent' ? 12 : imp.recoverySpeed <= 0.1 ? 8 : 3.2;
      if (imp.age > maxAge) {
        imp.active = false;
      } else {
        anyActive = true;
      }
    }

    if (anyActive || this.dirtyVertices) {
      const pos = this.geometry.attributes.position;
      const count = pos.count;
      for (let v = 0; v < count; v++) {
        const vx = pos.getX(v);
        const vz = pos.getZ(v);
        let disp = 0;

        for (let i = 0; i < this.impulses.length; i++) {
          const imp = this.impulses[i];
          if (!imp.active) continue;
          const dx = vx - imp.localX;
          const dz = vz - imp.localZ;
          const distSq = dx * dx + dz * dz;
          const maxR = imp.radius * (imp.mode === 'ripple' ? 2.4 : 1.75);
          if (distSq > maxR * maxR) continue;
          const dist = Math.sqrt(distSq);

          if (imp.mode === 'indent') {
            // Persistent kinetic sand footprint with raised rim dune
            const norm = dist / imp.radius;
            const fade = Math.max(0, 1 - imp.age * imp.recoverySpeed * 0.25);
            if (norm < 1.0) {
              disp -= imp.strength * 0.34 * (1 - norm * norm) * fade;
            } else if (norm < 1.55) {
              const rim = Math.sin(((norm - 1.0) / 0.55) * Math.PI);
              disp += imp.strength * 0.14 * rim * fade;
            }
          } else if (imp.mode === 'pillow') {
            // Soft marshmallow / carpet compression & gentle rebound
            const falloff = Math.exp(-distSq / (imp.radius * imp.radius * 0.85));
            const rebound = Math.exp(-imp.age * imp.decay * 0.75) * Math.cos(imp.age * imp.waveFreq * imp.elasticity);
            disp -= imp.strength * 0.42 * falloff * rebound;
          } else if (imp.mode === 'wobble') {
            // Exaggerated elastic jelly jiggle
            const falloff = Math.exp(-distSq / (imp.radius * imp.radius * 1.45));
            const wave = Math.sin(dist * 3.1 - imp.age * imp.waveFreq) * Math.exp(-imp.age * imp.decay * 0.65);
            const dip = Math.exp(-imp.age * 2.2) * -0.45;
            disp += imp.strength * 0.44 * falloff * (wave * imp.elasticity + dip);
          } else {
            // Liquid chrome / slime / water expanding circular ripples
            const waveFront = imp.age * (this.materialId === 'water' ? 7.8 : 6.6);
            const ringDist = Math.abs(dist - waveFront);
            const ringEnv = Math.exp(-ringDist * ringDist * 2.15) * Math.exp(-imp.age * imp.decay * 0.82);
            const centerDip = Math.exp(-distSq / (imp.radius * imp.radius * 0.58)) * Math.exp(-imp.age * 3.4);
            const secondaryWave = Math.sin((dist - waveFront * 0.62) * 8.4 + imp.age * 2.2) *
              Math.exp(-Math.abs(dist - waveFront * 0.62) * 2.8) * Math.exp(-imp.age * imp.decay);
            disp += imp.strength * (0.38 * (Math.sin((dist - waveFront) * 6.1) * ringEnv * imp.elasticity - centerDip * 0.88) + 0.055 * secondaryWave);
          }
        }

        pos.setY(v, this.baseY[v] + Math.max(-0.55, Math.min(0.42, disp)));
      }
      pos.needsUpdate = true;
      this.normalTimer += dt;
      if (this.normalTimer >= 0.032) {
        this.geometry.computeVertexNormals();
        this.normalTimer = 0;
      }
      this.dirtyVertices = anyActive;
    }

    // Animate popped bubble wrap blisters flattening down permanently
    if (this.bubbleMesh && this.bubbles.length > 0) {
      let updated = false;
      for (let i = 0; i < this.bubbles.length; i++) {
        const b = this.bubbles[i];
        if (b.popped && b.popAnim < 1) {
          b.popAnim = Math.min(1, b.popAnim + dt * 11);
          const sy = THREE.MathUtils.lerp(0.72, 0.07, b.popAnim);
          const sx = THREE.MathUtils.lerp(1.0, 1.16, b.popAnim);
          _p.set(b.lx, 0.005, b.lz);
          _q.identity();
          _s.set(sx, sy, sx);
          _m4.compose(_p, _q, _s);
          this.bubbleMesh.setMatrixAt(i, _m4);
          updated = true;
        }
      }
      if (updated) this.bubbleMesh.instanceMatrix.needsUpdate = true;
    }

    // Animate scattering autumn leaves / fluttering confetti in air
    if (this.leafMesh && this.leaves.length > 0) {
      const isConfetti = this.materialId === 'confetti';
      const grav = isConfetti ? 4.4 : 7.2;
      let updated = false;
      for (let i = 0; i < this.leaves.length; i++) {
        const l = this.leaves[i];
        if (!l.scattered) continue;
        updated = true;
        l.vy -= grav * dt;
        l.vx += (isConfetti ? 0.9 : 1.4) * dt;
        l.vx *= Math.pow(isConfetti ? 0.92 : 0.95, dt * 60);
        l.vz *= Math.pow(isConfetti ? 0.92 : 0.95, dt * 60);
        l.lx += l.vx * dt;
        l.ly += l.vy * dt;
        l.lz += l.vz * dt;
        l.rx += l.vrx * dt;
        l.ry += l.vry * dt;
        l.rz += l.vrz * dt;
        if (l.ly < 0.04) {
          l.ly = 0.04;
          l.vy *= -0.15;
          l.vx *= 0.8;
          l.vz *= 0.8;
          l.vrx *= 0.7;
          l.vrz *= 0.7;
        }
        _p.set(l.lx, l.ly, l.lz);
        _e.set(l.rx, l.ry, l.rz);
        _q.setFromEuler(_e);
        _s.setScalar(l.scale);
        _m4.compose(_p, _q, _s);
        this.leafMesh.setMatrixAt(i, _m4);
      }
      if (updated) this.leafMesh.instanceMatrix.needsUpdate = true;
    }

    // Recover bent carpet tufts / grass blades slowly back upright
    if (this.tuftMesh && this.tufts.length > 0) {
      let updated = false;
      const recover = Math.exp(-2.4 * dt);
      for (let i = 0; i < this.tufts.length; i++) {
        const t = this.tufts[i];
        if (t.compress > 0.005 || Math.abs(t.bendX) > 0.005 || Math.abs(t.bendZ) > 0.005) {
          t.bendX *= recover;
          t.bendZ *= recover;
          t.compress *= recover;
          _p.set(t.lx, 0, t.lz);
          _e.set(t.bendZ, 0, -t.bendX);
          _q.setFromEuler(_e);
          _s.set(1 + t.compress * 0.25, t.baseScaleY * Math.max(0.28, 1 - t.compress * 0.7), 1 + t.compress * 0.25);
          _m4.compose(_p, _q, _s);
          this.tuftMesh.setMatrixAt(i, _m4);
          updated = true;
        }
      }
      if (updated) this.tuftMesh.instanceMatrix.needsUpdate = true;
    }

    // Animate hopping river pebbles settling back onto the path
    if (this.pebbleMesh && this.pebbles.length > 0) {
      let updated = false;
      for (let i = 0; i < this.pebbles.length; i++) {
        const pb = this.pebbles[i];
        if (!pb.hopping) continue;
        updated = true;
        const restY = 0.02 + pb.scaleY * 0.14;
        pb.vy -= 18 * dt;
        pb.ly += pb.vy * dt;
        if (pb.ly <= restY) {
          pb.ly = restY;
          if (Math.abs(pb.vy) > 0.65) {
            pb.vy *= -0.32;
          } else {
            pb.vy = 0;
            pb.hopping = false;
          }
        }
        _p.set(pb.lx, pb.ly, pb.lz);
        _e.set(0, pb.ry, 0);
        _q.setFromEuler(_e);
        _s.set(pb.scaleX, pb.scaleY, pb.scaleZ);
        _m4.compose(_p, _q, _s);
        this.pebbleMesh.setMatrixAt(i, _m4);
      }
      if (updated) this.pebbleMesh.instanceMatrix.needsUpdate = true;
    }

    // Wobble translucent jelly cubes
    for (let i = 0; i < this.jellyBlocks.length; i++) {
      const jb = this.jellyBlocks[i];
      jb.wobblePhase += dt * 14;
      if (jb.wobble > 0.005) {
        jb.wobble *= Math.exp(-2.5 * dt);
        const s = Math.sin(jb.wobblePhase) * jb.wobble * 0.26;
        jb.mesh.scale.set(1 - s * 0.7, jb.baseScaleY * (1 + s), 1 - s * 0.7);
      } else {
        jb.mesh.scale.set(1, jb.baseScaleY, 1);
      }
    }
  }

  dispose() {
    this.clearSpecialLayers();
    this.geometry.dispose();
    this.material.dispose();
  }
}
