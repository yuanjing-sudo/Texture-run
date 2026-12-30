import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { WorldThemeId } from './types';

interface ModelAsset {
  id: string;
  name: string;
  pack: string;
  path: string;
  category: string;
  keywords: string[];
}

interface ModelManifest {
  assets: ModelAsset[];
}

const THEME_TERMS: Record<WorldThemeId, string[]> = {
  rainbow_dunes: ['rock', 'sand', 'dune', 'cactus', 'stone', 'palm', 'plant', 'ground', 'boulder', 'flower'],
  bubble_paradise: ['flower', 'mushroom', 'plant', 'crystal', 'coral', 'cloud', 'tree', 'grass', 'bush', 'pond'],
  slime_factory: ['pipe', 'barrel', 'crate', 'gear', 'machine', 'vent', 'fountain', 'column', 'tower', 'lamp'],
  marshmallow_mountains: ['mountain', 'rock', 'stone', 'cloud', 'hill', 'tree', 'bridge', 'ground', 'boulder'],
  jelly_jungle: ['tree', 'plant', 'flower', 'mushroom', 'vine', 'fern', 'bush', 'leaf', 'grass', 'log', 'root'],
  chrome_city: ['space', 'tower', 'column', 'pipe', 'wall', 'gate', 'pillar', 'antenna', 'gear', 'lamp', 'statue'],
  candy_kingdom: ['flower', 'mushroom', 'tree', 'plant', 'flag', 'lantern', 'column', 'statue', 'crystal', 'pot'],
  crystal_caverns: ['crystal', 'rock', 'stone', 'gem', 'ore', 'cave', 'column', 'pillar', 'stalagmite', 'stalactite'],
  floating_islands: ['cloud', 'rock', 'stone', 'tree', 'plant', 'bridge', 'mountain', 'floating', 'crystal', 'boulder'],
  neon_dreamscape: ['space', 'planet', 'star', 'orb', 'antenna', 'crystal', 'column', 'tower', 'ring', 'meteor'],
};

const TRACK_HALF_WIDTH = 4.2;
const CHUNK_LENGTH = 20;

function hash(value: string): number {
  let result = 2166136261;
  for (let i = 0; i < value.length; i++) {
    result ^= value.charCodeAt(i);
    result = Math.imul(result, 16777619);
  }
  return result >>> 0;
}

function disposeTemplate(root: THREE.Object3D) {
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry?.dispose();
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const material of materials) {
      for (const value of Object.values(material)) {
        if (value && typeof value === 'object' && 'isTexture' in value && (value as THREE.Texture).isTexture) {
          (value as THREE.Texture).dispose();
        }
      }
      material.dispose();
    }
  });
}

export class WorldAssetLibrary {
  private loader = new GLTFLoader();
  private manifestPromise: Promise<ModelAsset[]> | null = null;
  private modelCache = new Map<string, Promise<THREE.Group | null>>();
  private disposed = false;

  private async getManifest(): Promise<ModelAsset[]> {
    if (!this.manifestPromise) {
      this.manifestPromise = (async () => {
        try {
          const response = await fetch(import.meta.env.BASE_URL + 'assets/models/manifest.json');
          if (!response.ok) return [];
          const manifest = await response.json() as ModelManifest;
          return Array.isArray(manifest.assets) ? manifest.assets : [];
        } catch {
          // Local development remains playable before the optional asset-preparation task runs.
          return [];
        }
      })();
    }
    return this.manifestPromise;
  }

  private loadModel(asset: ModelAsset): Promise<THREE.Group | null> {
    const cached = this.modelCache.get(asset.id);
    if (cached) return cached;
    const pending = this.loader.loadAsync(import.meta.env.BASE_URL + asset.path)
      .then((gltf) => {
        if (this.disposed) {
          disposeTemplate(gltf.scene);
          return null;
        }
        gltf.scene.traverse((object) => {
          const mesh = object as THREE.Mesh;
          if (!mesh.isMesh) return;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          mesh.userData.sharedAsset = true;
        });
        return gltf.scene;
      })
      .catch(() => null);
    this.modelCache.set(asset.id, pending);
    return pending;
  }

  async createThemeProps(themeId: WorldThemeId, chunkIndex: number): Promise<THREE.Group> {
    const group = new THREE.Group();
    group.name = 'curated-cc0-environment-assets';
    if (this.disposed) return group;

    const assets = await this.getManifest();
    if (!assets.length || this.disposed) return group;

    const terms = THEME_TERMS[themeId] ?? THEME_TERMS.rainbow_dunes;
    const scored = assets.map((asset) => {
      const searchable = (asset.id + ' ' + asset.name + ' ' + asset.category + ' ' + asset.keywords.join(' ')).toLowerCase();
      const score = terms.reduce((total, term) => total + (searchable.includes(term) ? 1 : 0), 0);
      return { asset, score, order: hash(themeId + ':' + chunkIndex + ':' + asset.id) };
    }).filter((item) => item.score > 0);

    const pool = scored.length >= 4 ? scored : assets.map((asset) => ({
      asset,
      score: 0,
      order: hash(themeId + ':' + chunkIndex + ':' + asset.id),
    }));
    pool.sort((a, b) => (b.score - a.score) || (a.order - b.order));
    const selected = pool.slice(0, 4);

    const placements = [
      { side: -1, x: TRACK_HALF_WIDTH + 3.3, z: -CHUNK_LENGTH * 0.34 },
      { side: 1, x: TRACK_HALF_WIDTH + 4.4, z: -CHUNK_LENGTH * 0.12 },
      { side: -1, x: TRACK_HALF_WIDTH + 4.6, z: CHUNK_LENGTH * 0.13 },
      { side: 1, x: TRACK_HALF_WIDTH + 3.4, z: CHUNK_LENGTH * 0.34 },
    ];

    await Promise.all(selected.map(async ({ asset }, index) => {
      const template = await this.loadModel(asset);
      if (!template || this.disposed) return;
      const model = template.clone(true);
      model.name = asset.name;
      model.traverse((object) => {
        const mesh = object as THREE.Mesh;
        if (mesh.isMesh) mesh.userData.sharedAsset = true;
      });

      model.updateMatrixWorld(true);
      const originalBounds = new THREE.Box3().setFromObject(model);
      const size = originalBounds.getSize(new THREE.Vector3());
      const effectiveDimension = Math.max(size.y, size.x * 0.68, size.z * 0.68, 0.45);
      const variation = hash(asset.id + ':' + chunkIndex) % 1000 / 1000;
      const targetHeight = 2.7 + variation * 1.45;
      const scale = THREE.MathUtils.clamp(targetHeight / effectiveDimension, 0.28, 3.4);
      model.scale.multiplyScalar(scale);
      model.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(model);
      model.position.y -= bounds.min.y;

      const placement = placements[index];
      const side = placement.side;
      model.position.x += side * placement.x;
      model.position.y -= 0.28;
      model.position.z += placement.z;
      model.rotation.y = ((hash(themeId + asset.id) % 628) / 100);
      const sizeVariation = 0.86 + variation * 0.32;
      model.scale.multiplyScalar(sizeVariation);
      group.add(model);
    }));

    return group;
  }

  dispose() {
    this.disposed = true;
    for (const pending of this.modelCache.values()) {
      void pending.then((model) => {
        if (model) disposeTemplate(model);
      });
    }
    this.modelCache.clear();
  }
}
