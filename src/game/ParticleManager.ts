import * as THREE from 'three';
import type { MaterialId } from './types';

interface ParticleItem {
  active: boolean;
  life: number;
  maxLife: number;
  px: number; py: number; pz: number;
  vx: number; vy: number; vz: number;
  rx: number; ry: number; rz: number;
  vrx: number; vry: number; vrz: number;
  scale: number;
  gravity: number;
  drag: number;
  growRate: number;
}

interface RippleDecal {
  active: boolean;
  life: number;
  maxLife: number;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  startScale: number;
  endScale: number;
  yOffset: number;
}

interface FootprintDecal {
  active: boolean;
  life: number;
  maxLife: number;
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
}

const _mat4 = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _euler = new THREE.Euler();
const _scl = new THREE.Vector3();
const _color = new THREE.Color();

export class ParticleManager {
  public group = new THREE.Group();

  private dotMesh: THREE.InstancedMesh;
  private dots: ParticleItem[] = [];
  private dotCursor = 0;

  private shardMesh: THREE.InstancedMesh;
  private shards: ParticleItem[] = [];
  private shardCursor = 0;

  private leafMesh: THREE.InstancedMesh;
  private leaves: ParticleItem[] = [];
  private leafCursor = 0;

  private ripples: RippleDecal[] = [];
  private rippleCursor = 0;

  private footprints: FootprintDecal[] = [];
  private footprintCursor = 0;

  private densityScale = 1.0;

  constructor(scene: THREE.Scene, maxParticles = 240, densityScale = 1.0) {
    this.densityScale = densityScale;
    const dotCount = Math.max(80, maxParticles);
    const shardCount = Math.max(40, Math.floor(maxParticles * 0.4));
    const leafCount = Math.max(36, Math.floor(maxParticles * 0.35));

    // Rounded droplets / grains / puffs
    const dotGeo = new THREE.IcosahedronGeometry(0.11, 1);
    const dotMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.3,
      metalness: 0.08,
    });
    this.dotMesh = new THREE.InstancedMesh(dotGeo, dotMat, dotCount);
    this.dotMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.dotMesh.frustumCulled = false;
    this.dotMesh.castShadow = false;
    for (let i = 0; i < dotCount; i++) {
      this.dots.push(this.createEmptyParticle());
      _mat4.makeScale(0, 0, 0);
      this.dotMesh.setMatrixAt(i, _mat4);
      this.dotMesh.setColorAt(i, _color.setHex(0xffffff));
    }
    this.dotMesh.instanceMatrix.needsUpdate = true;
    this.group.add(this.dotMesh);

    // Crystal / bubble prism shards
    const shardGeo = new THREE.OctahedronGeometry(0.14, 0);
    const shardMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.12,
      metalness: 0.55,
      emissive: 0x1a3a6a,
      emissiveIntensity: 0.35,
    });
    this.shardMesh = new THREE.InstancedMesh(shardGeo, shardMat, shardCount);
    this.shardMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.shardMesh.frustumCulled = false;
    for (let i = 0; i < shardCount; i++) {
      this.shards.push(this.createEmptyParticle());
      _mat4.makeScale(0, 0, 0);
      this.shardMesh.setMatrixAt(i, _mat4);
      this.shardMesh.setColorAt(i, _color.setHex(0xffffff));
    }
    this.shardMesh.instanceMatrix.needsUpdate = true;
    this.group.add(this.shardMesh);

    // Tumbling curved leaf blades
    const leafGeo = new THREE.PlaneGeometry(0.32, 0.18, 2, 1);
    const lPos = leafGeo.attributes.position;
    for (let i = 0; i < lPos.count; i++) {
      const lx = lPos.getX(i);
      lPos.setZ(i, Math.abs(lx) * 0.16);
    }
    leafGeo.computeVertexNormals();
    const leafMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.72,
      metalness: 0.0,
      side: THREE.DoubleSide,
    });
    this.leafMesh = new THREE.InstancedMesh(leafGeo, leafMat, leafCount);
    this.leafMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.leafMesh.frustumCulled = false;
    for (let i = 0; i < leafCount; i++) {
      this.leaves.push(this.createEmptyParticle());
      _mat4.makeScale(0, 0, 0);
      this.leafMesh.setMatrixAt(i, _mat4);
      this.leafMesh.setColorAt(i, _color.setHex(0xffffff));
    }
    this.leafMesh.instanceMatrix.needsUpdate = true;
    this.group.add(this.leafMesh);

    // Pooled expanding surface ripple rings
    const ringGeo = new THREE.RingGeometry(0.36, 0.5, 28);
    ringGeo.rotateX(-Math.PI / 2);
    for (let i = 0; i < 24; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const mesh = new THREE.Mesh(ringGeo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.ripples.push({
        active: false,
        life: 0,
        maxLife: 0.6,
        mesh,
        mat,
        startScale: 0.4,
        endScale: 3.0,
        yOffset: 0.04,
      });
    }

    // Pooled footprint indentation ovals (for sand, mud, foam, carpet)
    const printGeo = new THREE.CircleGeometry(0.24, 14);
    printGeo.rotateX(-Math.PI / 2);
    printGeo.scale(0.82, 1, 1.38);
    for (let i = 0; i < 32; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x6f4318,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const mesh = new THREE.Mesh(printGeo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.footprints.push({
        active: false,
        life: 0,
        maxLife: 2.2,
        mesh,
        mat,
      });
    }

    scene.add(this.group);
  }

  setDensityScale(scale: number) {
    this.densityScale = Math.max(0.4, Math.min(1.3, scale));
  }

  private createEmptyParticle(): ParticleItem {
    return {
      active: false,
      life: 0,
      maxLife: 0.5,
      px: 0, py: -50, pz: 0,
      vx: 0, vy: 0, vz: 0,
      rx: 0, ry: 0, rz: 0,
      vrx: 0, vry: 0, vrz: 0,
      scale: 0,
      gravity: 12,
      drag: 0.98,
      growRate: 0,
    };
  }

  private spawnInPool(
    pool: ParticleItem[],
    mesh: THREE.InstancedMesh,
    cursorRef: 'dot' | 'shard' | 'leaf',
    x: number, y: number, z: number,
    vx: number, vy: number, vz: number,
    scale: number, maxLife: number, gravity: number, drag: number, growRate: number,
    colorHex: string | number
  ) {
    const idx =
      cursorRef === 'dot'
        ? (this.dotCursor = (this.dotCursor + 1) % pool.length)
        : cursorRef === 'shard'
        ? (this.shardCursor = (this.shardCursor + 1) % pool.length)
        : (this.leafCursor = (this.leafCursor + 1) % pool.length);

    const p = pool[idx];
    p.active = true;
    p.life = 0;
    p.maxLife = maxLife;
    p.px = x; p.py = y; p.pz = z;
    p.vx = vx; p.vy = vy; p.vz = vz;
    p.rx = Math.random() * Math.PI * 2;
    p.ry = Math.random() * Math.PI * 2;
    p.rz = Math.random() * Math.PI * 2;
    p.vrx = (Math.random() - 0.5) * 9;
    p.vry = (Math.random() - 0.5) * 9;
    p.vrz = (Math.random() - 0.5) * 9;
    p.scale = scale;
    p.gravity = gravity;
    p.drag = drag;
    p.growRate = growRate;

    _color.set(colorHex);
    mesh.setColorAt(idx, _color);
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  }

  spawnRipple(x: number, y: number, z: number, colorHex: string | number, startScale = 0.45, endScale = 2.8, duration = 0.55) {
    const r = this.ripples[this.rippleCursor];
    this.rippleCursor = (this.rippleCursor + 1) % this.ripples.length;
    r.active = true;
    r.life = 0;
    r.maxLife = duration;
    r.startScale = startScale;
    r.endScale = endScale;
    r.yOffset = y + 0.04;
    r.mesh.position.set(x, r.yOffset, z);
    r.mesh.scale.setScalar(startScale);
    r.mat.color.set(colorHex);
    r.mat.opacity = 0.72;
    r.mesh.visible = true;
  }

  spawnFootprint(x: number, y: number, z: number, colorHex: string | number, isLeft: boolean, opacity = 0.42, maxLife = 2.4) {
    const f = this.footprints[this.footprintCursor];
    this.footprintCursor = (this.footprintCursor + 1) % this.footprints.length;
    f.active = true;
    f.life = 0;
    f.maxLife = maxLife;
    f.mesh.position.set(x, y + 0.025, z);
    f.mesh.rotation.set(0, isLeft ? 0.12 : -0.12, 0);
    f.mesh.scale.setScalar(1.0);
    f.mat.color.set(colorHex);
    f.mat.opacity = opacity;
    f.mesh.visible = true;
  }

  emitMaterialBurst(
    materialId: MaterialId,
    x: number,
    y: number,
    z: number,
    intensity: number,
    colorOverride?: string,
    isLeft = true
  ) {
    const scaleAmt = Math.max(0.5, intensity) * this.densityScale;
    const baseCount = Math.round(9 * scaleAmt);

    switch (materialId) {
      case 'sand': {
        this.spawnFootprint(x, y, z, '#9a6026', isLeft, 0.44, 2.8);
        for (let i = 0; i < baseCount + 4; i++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 1.6 + Math.random() * 3.4 * intensity;
          const clr = colorOverride ?? (i % 3 === 0 ? '#ffe0a3' : i % 2 === 0 ? '#e8a85e' : '#c97e42');
          this.spawnInPool(
            this.dots, this.dotMesh, 'dot',
            x + (Math.random() - 0.5) * 0.3, y + 0.06, z + (Math.random() - 0.5) * 0.3,
            Math.cos(ang) * spd, 1.8 + Math.random() * 2.8 * intensity, Math.sin(ang) * spd + 1.0,
            0.42 + Math.random() * 0.38, 0.38 + Math.random() * 0.25, 16, 0.96, -0.4, clr
          );
        }
        break;
      }
      case 'slime': {
        this.spawnRipple(x, y, z, colorOverride ?? '#b9ffcf', 0.5, 2.7 * Math.min(1.5, intensity), 0.58);
        this.spawnFootprint(x, y, z, '#168f43', isLeft, 0.36, 1.6);
        for (let i = 0; i < baseCount + 2; i++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 1.2 + Math.random() * 3.2 * intensity;
          const clr = colorOverride ?? (i % 2 === 0 ? '#4be37b' : '#b9ffcf');
          this.spawnInPool(
            this.dots, this.dotMesh, 'dot',
            x, y + 0.08, z,
            Math.cos(ang) * spd, 2.4 + Math.random() * 3.8 * intensity, Math.sin(ang) * spd + 0.5,
            0.6 + Math.random() * 0.55, 0.45 + Math.random() * 0.25, 15, 0.97, -0.35, clr
          );
        }
        break;
      }
      case 'foam': {
        this.spawnFootprint(x, y, z, '#f4a9c6', isLeft, 0.34, 1.4);
        this.spawnRipple(x, y, z, '#ffe4ef', 0.5, 2.4, 0.45);
        for (let i = 0; i < Math.max(5, Math.round(7 * scaleAmt)); i++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 0.8 + Math.random() * 2.0 * intensity;
          const clr = colorOverride ?? (i % 2 === 0 ? '#ffffff' : '#ffd4e5');
          this.spawnInPool(
            this.dots, this.dotMesh, 'dot',
            x + (Math.random() - 0.5) * 0.35, y + 0.1, z + (Math.random() - 0.5) * 0.35,
            Math.cos(ang) * spd, 1.2 + Math.random() * 1.8, Math.sin(ang) * spd,
            0.78 + Math.random() * 0.6, 0.5 + Math.random() * 0.25, -0.8, 0.92, 0.65, clr
          );
        }
        break;
      }
      case 'bubblewrap': {
        this.spawnRipple(x, y, z, '#e0faff', 0.35, 1.8, 0.28);
        for (let i = 0; i < baseCount; i++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 2.0 + Math.random() * 3.6;
          this.spawnInPool(
            this.shards, this.shardMesh, 'shard',
            x, y + 0.14, z,
            Math.cos(ang) * spd, 2.2 + Math.random() * 2.8, Math.sin(ang) * spd,
            0.42 + Math.random() * 0.3, 0.28 + Math.random() * 0.16, 8, 0.95, -0.6, colorOverride ?? '#e8fbff'
          );
        }
        break;
      }
      case 'chrome': {
        this.spawnRipple(x, y, z, '#ffffff', 0.45, 3.6 * Math.min(1.4, intensity), 0.68);
        for (let i = 0; i < Math.max(5, Math.round(6 * scaleAmt)); i++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 1.6 + Math.random() * 2.8;
          this.spawnInPool(
            this.dots, this.dotMesh, 'dot',
            x, y + 0.08, z,
            Math.cos(ang) * spd, 2.6 + Math.random() * 2.6, Math.sin(ang) * spd,
            0.45 + Math.random() * 0.3, 0.38 + Math.random() * 0.16, 17, 0.98, -0.2, colorOverride ?? '#f1f5f9'
          );
        }
        break;
      }
      case 'carpet': {
        this.spawnFootprint(x, y, z, '#c43162', isLeft, 0.36, 1.5);
        for (let i = 0; i < Math.max(5, Math.round(7 * scaleAmt)); i++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 0.6 + Math.random() * 1.4;
          const clr = colorOverride ?? (i % 2 === 0 ? '#ffd1de' : '#ff8fb1');
          this.spawnInPool(
            this.dots, this.dotMesh, 'dot',
            x + (Math.random() - 0.5) * 0.4, y + 0.1, z,
            Math.cos(ang) * spd, 1.2 + Math.random() * 1.9, Math.sin(ang) * spd,
            0.3 + Math.random() * 0.25, 0.65 + Math.random() * 0.35, -0.5, 0.94, 0.1, clr
          );
        }
        break;
      }
      case 'jelly': {
        this.spawnRipple(x, y, z, colorOverride ?? '#ffd285', 0.45, 3.2, 0.6);
        for (let i = 0; i < baseCount; i++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 1.4 + Math.random() * 3.0;
          const clr = colorOverride ?? (i % 2 === 0 ? '#ff6b4a' : '#ffcf70');
          this.spawnInPool(
            this.dots, this.dotMesh, 'dot',
            x, y + 0.12, z,
            Math.cos(ang) * spd, 2.5 + Math.random() * 3.4 * intensity, Math.sin(ang) * spd,
            0.5 + Math.random() * 0.42, 0.42 + Math.random() * 0.2, 16, 0.97, -0.3, clr
          );
        }
        break;
      }
      case 'crystal': {
        this.spawnRipple(x, y, z, colorOverride ?? '#a5f3fc', 0.5, 3.0, 0.48);
        for (let i = 0; i < baseCount + 2; i++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 2.0 + Math.random() * 4.2 * intensity;
          const clr = colorOverride ?? (i % 3 === 0 ? '#ffffff' : i % 2 === 0 ? '#67e8f9' : '#c084fc');
          this.spawnInPool(
            this.shards, this.shardMesh, 'shard',
            x, y + 0.14, z,
            Math.cos(ang) * spd, 2.8 + Math.random() * 3.8, Math.sin(ang) * spd,
            0.5 + Math.random() * 0.45, 0.42 + Math.random() * 0.26, 12, 0.96, -0.5, clr
          );
        }
        break;
      }
      case 'water': {
        this.spawnRipple(x, y, z, '#e0f7ff', 0.42, 3.5 * Math.min(1.4, intensity), 0.62);
        for (let i = 0; i < baseCount + 5; i++) {
          const ang = (i / (baseCount + 5)) * Math.PI * 2 + Math.random() * 0.3;
          const spd = 1.6 + Math.random() * 2.8 * intensity;
          this.spawnInPool(
            this.dots, this.dotMesh, 'dot',
            x, y + 0.06, z,
            Math.cos(ang) * spd, 2.8 + Math.random() * 3.6 * intensity, Math.sin(ang) * spd,
            0.34 + Math.random() * 0.28, 0.44 + Math.random() * 0.22, 18, 0.98, -0.25, colorOverride ?? (i % 3 === 0 ? '#ffffff' : '#7dd3fc')
          );
        }
        break;
      }
      case 'leaves': {
        const leafPalette = ['#e65100', '#f4a227', '#c62828', '#ffd54f', '#d84315'];
        for (let i = 0; i < Math.round(10 * scaleAmt); i++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 1.4 + Math.random() * 3.4 * intensity;
          const clr = colorOverride ?? leafPalette[i % leafPalette.length];
          this.spawnInPool(
            this.leaves, this.leafMesh, 'leaf',
            x + (Math.random() - 0.5) * 0.45, y + 0.14, z + (Math.random() - 0.5) * 0.35,
            Math.cos(ang) * spd + 0.6, 2.2 + Math.random() * 3.2 * intensity, Math.sin(ang) * spd,
            0.85 + Math.random() * 0.65, 0.85 + Math.random() * 0.45, 5.2, 0.93, -0.1, clr
          );
        }
        break;
      }
      case 'snow': {
        this.spawnFootprint(x, y, z, '#94b8d8', isLeft, 0.42, 3.6);
        for (let i = 0; i < baseCount + 5; i++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 1.1 + Math.random() * 2.6 * intensity;
          const clr = colorOverride ?? (i % 3 === 0 ? '#ffffff' : i % 2 === 0 ? '#e0f2fe' : '#bae6fd');
          this.spawnInPool(
            this.dots, this.dotMesh, 'dot',
            x + (Math.random() - 0.5) * 0.36, y + 0.08, z + (Math.random() - 0.5) * 0.36,
            Math.cos(ang) * spd, 2.4 + Math.random() * 3.2 * intensity, Math.sin(ang) * spd,
            0.34 + Math.random() * 0.34, 0.55 + Math.random() * 0.35, 6.2, 0.94, 0.05, clr
          );
        }
        break;
      }
      case 'honey': {
        this.spawnRipple(x, y, z, colorOverride ?? '#fbbf24', 0.38, 2.3 * Math.min(1.3, intensity), 0.72);
        this.spawnFootprint(x, y, z, '#b45309', isLeft, 0.48, 3.4);
        for (let i = 0; i < Math.max(5, Math.round(6 * scaleAmt)); i++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 0.7 + Math.random() * 1.8 * intensity;
          const clr = colorOverride ?? (i % 2 === 0 ? '#f59e0b' : '#fde047');
          this.spawnInPool(
            this.dots, this.dotMesh, 'dot',
            x, y + 0.1, z,
            Math.cos(ang) * spd, 1.3 + Math.random() * 2.0 * intensity, Math.sin(ang) * spd,
            0.48 + Math.random() * 0.42, 0.58 + Math.random() * 0.25, 11.5, 0.93, 0.18, clr
          );
        }
        break;
      }
      case 'lava': {
        this.spawnRipple(x, y, z, '#ff6b00', 0.45, 3.2 * Math.min(1.4, intensity), 0.52);
        this.spawnFootprint(x, y, z, '#1f1614', isLeft, 0.52, 2.2);
        for (let i = 0; i < baseCount + 4; i++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 1.4 + Math.random() * 3.1 * intensity;
          const clr = colorOverride ?? (i % 3 === 0 ? '#fef08a' : i % 2 === 0 ? '#fb923c' : '#ef4444');
          this.spawnInPool(
            this.shards, this.shardMesh, 'shard',
            x + (Math.random() - 0.5) * 0.3, y + 0.1, z + (Math.random() - 0.5) * 0.3,
            Math.cos(ang) * spd, 2.6 + Math.random() * 3.8 * intensity, Math.sin(ang) * spd,
            0.32 + Math.random() * 0.3, 0.52 + Math.random() * 0.32, -2.2, 0.95, -0.35, clr
          );
        }
        break;
      }
      case 'velvet': {
        this.spawnFootprint(x, y, z, '#4c1d95', isLeft, 0.38, 2.2);
        for (let i = 0; i < Math.max(4, Math.round(6 * scaleAmt)); i++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 0.4 + Math.random() * 1.1;
          const clr = colorOverride ?? (i % 2 === 0 ? '#e9d5ff' : '#c084fc');
          this.spawnInPool(
            this.dots, this.dotMesh, 'dot',
            x + (Math.random() - 0.5) * 0.38, y + 0.12, z + (Math.random() - 0.5) * 0.38,
            Math.cos(ang) * spd, 0.9 + Math.random() * 1.3, Math.sin(ang) * spd,
            0.26 + Math.random() * 0.2, 0.8 + Math.random() * 0.4, -0.9, 0.95, 0.12, clr
          );
        }
        break;
      }
      case 'moss': {
        this.spawnFootprint(x, y, z, '#166534', isLeft, 0.36, 2.6);
        for (let i = 0; i < Math.max(5, Math.round(7 * scaleAmt)); i++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 0.5 + Math.random() * 1.5;
          const clr = colorOverride ?? (i % 3 === 0 ? '#bef264' : i % 2 === 0 ? '#4ade80' : '#22c55e');
          this.spawnInPool(
            this.dots, this.dotMesh, 'dot',
            x + (Math.random() - 0.5) * 0.4, y + 0.1, z + (Math.random() - 0.5) * 0.4,
            Math.cos(ang) * spd, 1.4 + Math.random() * 2.0, Math.sin(ang) * spd,
            0.28 + Math.random() * 0.24, 0.72 + Math.random() * 0.38, -0.6, 0.94, 0.08, clr
          );
        }
        break;
      }
      case 'pebbles': {
        for (let i = 0; i < baseCount; i++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 1.6 + Math.random() * 3.0 * intensity;
          const clr = colorOverride ?? (i % 3 === 0 ? '#cbd5e1' : i % 2 === 0 ? '#94a3b8' : '#a8a29e');
          this.spawnInPool(
            this.dots, this.dotMesh, 'dot',
            x + (Math.random() - 0.5) * 0.3, y + 0.08, z + (Math.random() - 0.5) * 0.3,
            Math.cos(ang) * spd, 2.8 + Math.random() * 3.2 * intensity, Math.sin(ang) * spd,
            0.36 + Math.random() * 0.3, 0.46 + Math.random() * 0.18, 22, 0.97, -0.45, clr
          );
        }
        break;
      }
      case 'confetti': {
        const foilPalette = ['#f43f5e', '#facc15', '#38bdf8', '#a855f7', '#34d399', '#fb923c', '#ffffff'];
        for (let i = 0; i < Math.round(14 * scaleAmt); i++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 1.5 + Math.random() * 3.8 * intensity;
          const clr = colorOverride ?? foilPalette[i % foilPalette.length];
          this.spawnInPool(
            this.leaves, this.leafMesh, 'leaf',
            x + (Math.random() - 0.5) * 0.45, y + 0.16, z + (Math.random() - 0.5) * 0.35,
            Math.cos(ang) * spd, 3.0 + Math.random() * 3.8 * intensity, Math.sin(ang) * spd,
            0.7 + Math.random() * 0.5, 1.0 + Math.random() * 0.55, 3.2, 0.92, -0.1, clr
          );
        }
        break;
      }
      case 'clay': {
        this.spawnFootprint(x, y, z, '#7c2d12', isLeft, 0.5, 4.2);
        for (let i = 0; i < Math.max(3, Math.round(5 * scaleAmt)); i++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 0.7 + Math.random() * 1.5 * intensity;
          const clr = colorOverride ?? (i % 2 === 0 ? '#c2410c' : '#ea580c');
          this.spawnInPool(
            this.dots, this.dotMesh, 'dot',
            x + (Math.random() - 0.5) * 0.28, y + 0.06, z + (Math.random() - 0.5) * 0.28,
            Math.cos(ang) * spd, 1.0 + Math.random() * 1.4, Math.sin(ang) * spd,
            0.28 + Math.random() * 0.22, 0.32 + Math.random() * 0.15, 20, 0.95, -0.35, clr
          );
        }
        break;
      }
      case 'ice': {
        this.spawnRipple(x, y, z, '#e0f2fe', 0.48, 3.4 * Math.min(1.4, intensity), 0.46);
        for (let i = 0; i < baseCount + 4; i++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 2.2 + Math.random() * 4.4 * intensity;
          const clr = colorOverride ?? (i % 3 === 0 ? '#ffffff' : i % 2 === 0 ? '#bae6fd' : '#7dd3fc');
          this.spawnInPool(
            this.shards, this.shardMesh, 'shard',
            x, y + 0.12, z,
            Math.cos(ang) * spd, 2.5 + Math.random() * 3.6 * intensity, Math.sin(ang) * spd,
            0.44 + Math.random() * 0.4, 0.42 + Math.random() * 0.24, 15, 0.96, -0.45, clr
          );
        }
        break;
      }
      case 'grass': {
        for (let i = 0; i < baseCount + 3; i++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 1.1 + Math.random() * 2.5 * intensity;
          const clr = colorOverride ?? (i % 3 === 0 ? '#84cc16' : i % 2 === 0 ? '#22c55e' : '#16a34a');
          this.spawnInPool(
            this.shards, this.shardMesh, 'shard',
            x + (Math.random() - 0.5) * 0.4, y + 0.12, z + (Math.random() - 0.5) * 0.4,
            Math.cos(ang) * spd, 2.0 + Math.random() * 2.8 * intensity, Math.sin(ang) * spd,
            0.3 + Math.random() * 0.24, 0.55 + Math.random() * 0.28, 10, 0.94, -0.2, clr
          );
        }
        break;
      }
    }
  }

  emitTrailParticle(x: number, y: number, z: number, shape: string, color: string, secondary: string) {
    const clr = Math.random() > 0.5 ? color : secondary;
    if (shape === 'petal') {
      this.spawnInPool(
        this.leaves, this.leafMesh, 'leaf',
        x + (Math.random() - 0.5) * 0.3, y + 0.25, z + 0.2,
        (Math.random() - 0.5) * 1.4, 0.8 + Math.random() * 1.1, 1.5,
        0.72, 0.62, 3.2, 0.94, -0.3, clr
      );
    } else if (shape === 'shard') {
      this.spawnInPool(
        this.shards, this.shardMesh, 'shard',
        x + (Math.random() - 0.5) * 0.3, y + 0.35, z + 0.2,
        (Math.random() - 0.5) * 1.2, 0.6 + Math.random() * 1.2, 1.2,
        0.42, 0.44, 1.5, 0.95, -0.6, clr
      );
    } else {
      this.spawnInPool(
        this.dots, this.dotMesh, 'dot',
        x + (Math.random() - 0.5) * 0.3, y + 0.3, z + 0.25,
        (Math.random() - 0.5) * 1.1, 0.9 + Math.random() * 1.3, 1.0,
        shape === 'bubble' ? 0.65 : 0.44, 0.52, shape === 'bubble' ? -1.4 : 1.0, 0.95, shape === 'bubble' ? 0.35 : -0.6, clr
      );
    }
  }

  emitTokenBurst(x: number, y: number, z: number) {
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      this.spawnInPool(
        this.shards, this.shardMesh, 'shard',
        x, y, z,
        Math.cos(ang) * 2.8, 1.6 + Math.random() * 2.2, Math.sin(ang) * 2.8,
        0.46, 0.38, 6, 0.94, -0.8, i % 2 === 0 ? '#fde047' : '#ffffff'
      );
    }
    this.spawnRipple(x, 0.04, z, '#fde047', 0.3, 1.9, 0.35);
  }

  emitBubbleWallBurst(x: number, y: number, z: number) {
    for (let i = 0; i < 20; i++) {
      this.spawnInPool(
        this.dots, this.dotMesh, 'dot',
        x + (Math.random() - 0.5) * 2.0,
        y + Math.random() * 2.2,
        z,
        (Math.random() - 0.5) * 6.5,
        1.5 + Math.random() * 4.5,
        -2.5 + Math.random() * 4,
        0.65 + Math.random() * 0.6,
        0.55 + Math.random() * 0.25,
        9,
        0.95,
        -0.35,
        i % 2 === 0 ? '#a8ecff' : '#ffffff'
      );
    }
  }

  private updatePool(pool: ParticleItem[], mesh: THREE.InstancedMesh, dt: number) {
    let anyChanged = false;
    const damp = Math.pow(0.98, dt * 60);
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i];
      if (!p.active) continue;
      anyChanged = true;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.active = false;
        _mat4.makeScale(0, 0, 0);
        mesh.setMatrixAt(i, _mat4);
        continue;
      }

      p.vy -= p.gravity * dt;
      const d = Math.pow(p.drag, dt * 60) * damp;
      p.vx *= d;
      p.vz *= d;
      p.px += p.vx * dt;
      p.py += p.vy * dt;
      p.pz += p.vz * dt;
      if (p.py < 0.04 && p.gravity > 0) {
        p.py = 0.04;
        p.vy = -p.vy * 0.25;
      }

      p.rx += p.vrx * dt;
      p.ry += p.vry * dt;
      p.rz += p.vrz * dt;

      const t = p.life / p.maxLife;
      const fade = t < 0.7 ? 1 : 1 - (t - 0.7) / 0.3;
      const s = Math.max(0.01, p.scale * (1 + p.growRate * p.life) * fade);

      _pos.set(p.px, p.py, p.pz);
      _euler.set(p.rx, p.ry, p.rz);
      _quat.setFromEuler(_euler);
      _scl.set(s, s, s);
      _mat4.compose(_pos, _quat, _scl);
      mesh.setMatrixAt(i, _mat4);
    }
    if (anyChanged) mesh.instanceMatrix.needsUpdate = true;
  }

  update(dt: number, scrollDeltaZ = 0) {
    // Scroll active footprints and ripples smoothly with world movement if provided
    if (scrollDeltaZ !== 0) {
      for (let i = 0; i < this.footprints.length; i++) {
        if (this.footprints[i].active) this.footprints[i].mesh.position.z += scrollDeltaZ;
      }
      for (let i = 0; i < this.ripples.length; i++) {
        if (this.ripples[i].active) this.ripples[i].mesh.position.z += scrollDeltaZ;
      }
    }

    this.updatePool(this.dots, this.dotMesh, dt);
    this.updatePool(this.shards, this.shardMesh, dt);
    this.updatePool(this.leaves, this.leafMesh, dt);

    for (let i = 0; i < this.ripples.length; i++) {
      const r = this.ripples[i];
      if (!r.active) continue;
      r.life += dt;
      if (r.life >= r.maxLife) {
        r.active = false;
        r.mesh.visible = false;
        continue;
      }
      const t = r.life / r.maxLife;
      const eased = 1 - Math.pow(1 - t, 2.2);
      r.mesh.scale.setScalar(r.startScale + (r.endScale - r.startScale) * eased);
      r.mat.opacity = (1 - t) * 0.7;
    }

    for (let i = 0; i < this.footprints.length; i++) {
      const f = this.footprints[i];
      if (!f.active) continue;
      f.life += dt;
      if (f.life >= f.maxLife || f.mesh.position.z > 14) {
        f.active = false;
        f.mesh.visible = false;
        continue;
      }
      const t = f.life / f.maxLife;
      f.mat.opacity = t < 0.55 ? 0.42 : 0.42 * (1 - (t - 0.55) / 0.45);
    }
  }

  clearTransient() {
    for (const r of this.ripples) {
      r.active = false;
      r.mesh.visible = false;
    }
    for (const f of this.footprints) {
      f.active = false;
      f.mesh.visible = false;
    }
  }

  dispose() {
    this.dotMesh.geometry.dispose();
    (this.dotMesh.material as THREE.Material).dispose();
    this.shardMesh.geometry.dispose();
    (this.shardMesh.material as THREE.Material).dispose();
    this.leafMesh.geometry.dispose();
    (this.leafMesh.material as THREE.Material).dispose();
    this.ripples[0]?.mesh.geometry.dispose();
    this.ripples.forEach((r) => r.mat.dispose());
    this.footprints[0]?.mesh.geometry.dispose();
    this.footprints.forEach((f) => f.mat.dispose());
  }
}
