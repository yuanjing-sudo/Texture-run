import * as THREE from 'three';
import type { MaterialId } from './types';

export interface ProceduralTextureSet {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

function makeCanvas(size = 512): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Deterministic seamless hash on integer tile grid [0, period) */
function tileHash(x: number, y: number, period: number, seed: number): number {
  const px = ((x % period) + period) % period;
  const py = ((y % period) + period) % period;
  let h = (px * 374761393 + py * 668265263 + seed * 1442695041) | 0;
  h = ((h ^ (h >>> 13)) * 1274126177) | 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth periodic value noise in [0, 1] */
function tileNoise(u: number, v: number, freq: number, seed: number): number {
  const x = u * freq;
  const y = v * freq;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const n00 = tileHash(ix, iy, freq, seed);
  const n10 = tileHash(ix + 1, iy, freq, seed);
  const n01 = tileHash(ix, iy + 1, freq, seed);
  const n11 = tileHash(ix + 1, iy + 1, freq, seed);
  const nx0 = n00 + (n10 - n00) * sx;
  const nx1 = n01 + (n11 - n01) * sx;
  return nx0 + (nx1 - nx0) * sy;
}

/** Multi-octave seamless fractional Brownian motion in [0, 1] */
function tileFbm(u: number, v: number, baseFreq: number, octaves: number, seed: number): number {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let f = baseFreq;
  for (let i = 0; i < octaves; i++) {
    sum += tileNoise(u, v, f, seed + i * 97) * amp;
    norm += amp;
    amp *= 0.5;
    f *= 2;
  }
  return sum / norm;
}

/** Periodic Worley/Voronoi returning distance to nearest feature (d1), second (d2), and cell ID */
function tileWorley(
  u: number,
  v: number,
  cells: number,
  seed: number
): { d1: number; d2: number; cellId: number; dx: number; dy: number } {
  const x = u * cells;
  const y = v * cells;
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  let d1 = 99;
  let d2 = 99;
  let cellId = 0;
  let bestDx = 0;
  let bestDy = 0;

  for (let oy = -1; oy <= 1; oy++) {
    for (let ox = -1; ox <= 1; ox++) {
      const cx = ix + ox;
      const cy = iy + oy;
      const rx = tileHash(cx, cy, cells, seed);
      const ry = tileHash(cx, cy, cells, seed + 577);
      const px = cx + 0.14 + rx * 0.72;
      const py = cy + 0.14 + ry * 0.72;
      const dx = px - x;
      const dy = py - y;
      const d = Math.hypot(dx, dy);
      if (d < d1) {
        d2 = d1;
        d1 = d;
        cellId = tileHash(cx, cy, cells, seed + 1319);
        bestDx = dx;
        bestDy = dy;
      } else if (d < d2) {
        d2 = d;
      }
    }
  }
  return { d1, d2, cellId, dx: bestDx, dy: bestDy };
}

function clampByte(v: number): number {
  return v <= 0 ? 0 : v >= 255 ? 255 : v | 0;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Generates a crisp seamless tangent-space RGB normal map from a heightfield canvas
 * using a wrapped 3x3 Sobel kernel. Also optionally bakes subtle crevice AO into colorCtx.
 */
function buildNormalMapFromHeight(
  heightCanvas: HTMLCanvasElement,
  size: number,
  strength: number,
  colorCtx?: CanvasRenderingContext2D,
  aoStrength = 0
): HTMLCanvasElement {
  const hCtx = heightCanvas.getContext('2d')!;
  const src = hCtx.getImageData(0, 0, size, size).data;

  const [nCanvas, nCtx] = makeCanvas(size);
  const outImg = nCtx.createImageData(size, size);
  const dst = outImg.data;

  let colImg: ImageData | null = null;
  let colData: Uint8ClampedArray | null = null;
  if (colorCtx && aoStrength > 0.001) {
    colImg = colorCtx.getImageData(0, 0, size, size);
    colData = colImg.data;
  }

  const hAt = (x: number, y: number): number => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return src[(wy * size + wx) * 4] / 255;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const tl = hAt(x - 1, y - 1);
      const t = hAt(x, y - 1);
      const tr = hAt(x + 1, y - 1);
      const l = hAt(x - 1, y);
      const c = hAt(x, y);
      const r = hAt(x + 1, y);
      const bl = hAt(x - 1, y + 1);
      const b = hAt(x, y + 1);
      const br = hAt(x + 1, y + 1);

      const dx = (tr + 2 * r + br - (tl + 2 * l + bl)) * strength;
      const dy = (bl + 2 * b + br - (tl + 2 * t + tr)) * strength;
      let nx = -dx;
      let ny = -dy;
      let nz = 1.0;
      const invLen = 1 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const idx = (y * size + x) * 4;
      dst[idx] = clampByte((nx * 0.5 + 0.5) * 255);
      dst[idx + 1] = clampByte((ny * 0.5 + 0.5) * 255);
      dst[idx + 2] = clampByte((nz * 0.5 + 0.5) * 255);
      dst[idx + 3] = 255;

      if (colData && aoStrength > 0.001) {
        const avgNeighbors = (tl + t + tr + l + r + bl + b + br) * 0.125;
        const cavity = Math.max(0, avgNeighbors - c);
        const ao = Math.max(0.58, 1 - cavity * aoStrength * 4.5 - (1 - c) * aoStrength * 0.18);
        colData[idx] = clampByte(colData[idx] * ao);
        colData[idx + 1] = clampByte(colData[idx + 1] * ao);
        colData[idx + 2] = clampByte(colData[idx + 2] * ao);
      }
    }
  }

  nCtx.putImageData(outImg, 0, 0);
  if (colorCtx && colImg) {
    colorCtx.putImageData(colImg, 0, 0);
  }
  return nCanvas;
}

/** Paint wrapped stamp (handles seamless tiling edges) */
function drawWrapped(size: number, x: number, y: number, margin: number, fn: (px: number, py: number) => void) {
  fn(x, y);
  const wrapL = x < margin;
  const wrapR = x > size - margin;
  const wrapT = y < margin;
  const wrapB = y > size - margin;
  if (wrapL) fn(x + size, y);
  if (wrapR) fn(x - size, y);
  if (wrapT) fn(x, y + size);
  if (wrapB) fn(x, y - size);
  if (wrapL && wrapT) fn(x + size, y + size);
  if (wrapR && wrapT) fn(x - size, y + size);
  if (wrapL && wrapB) fn(x + size, y - size);
  if (wrapR && wrapB) fn(x - size, y - size);
}

function configureTexture(
  tex: THREE.CanvasTexture,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1
): THREE.CanvasTexture {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.max(1, anisotropy);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/** Normal map strength & baked crevice AO tuning per material */
const RELIEF_SPEC: Record<MaterialId, { normal: number; ao: number }> = {
  sand: { normal: 4.2, ao: 0.42 },
  slime: { normal: 2.3, ao: 0.16 },
  foam: { normal: 3.4, ao: 0.48 },
  bubblewrap: { normal: 3.6, ao: 0.35 },
  chrome: { normal: 1.4, ao: 0.08 },
  carpet: { normal: 4.8, ao: 0.55 },
  jelly: { normal: 2.8, ao: 0.2 },
  crystal: { normal: 4.5, ao: 0.28 },
  water: { normal: 2.1, ao: 0.06 },
  leaves: { normal: 4.6, ao: 0.62 },
  snow: { normal: 3.2, ao: 0.35 },
  honey: { normal: 2.8, ao: 0.28 },
  lava: { normal: 5.8, ao: 0.5 },
  velvet: { normal: 2.8, ao: 0.32 },
  moss: { normal: 5.2, ao: 0.6 },
  pebbles: { normal: 6.2, ao: 0.68 },
  confetti: { normal: 3.6, ao: 0.35 },
  clay: { normal: 3.5, ao: 0.38 },
  ice: { normal: 4.8, ao: 0.32 },
  grass: { normal: 4.8, ao: 0.55 },
};

export class ProceduralTextures {
  private cache = new Map<string, ProceduralTextureSet>();
  private radialShadow: THREE.CanvasTexture | null = null;
  private softGlow: THREE.CanvasTexture | null = null;
  private anisotropy: number;
  private externalLoadStarted = false;

  constructor(anisotropy: number) {
    this.anisotropy = Math.min(16, Math.max(1, anisotropy));
  }

  getContactShadow(): THREE.CanvasTexture {
    if (this.radialShadow) return this.radialShadow;
    const [canvas, ctx] = makeCanvas(128);
    const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
    grad.addColorStop(0, 'rgba(10, 12, 24, 0.62)');
    grad.addColorStop(0.5, 'rgba(10, 12, 24, 0.28)');
    grad.addColorStop(1, 'rgba(10, 12, 24, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    this.radialShadow = new THREE.CanvasTexture(canvas);
    this.radialShadow.colorSpace = THREE.SRGBColorSpace;
    return this.radialShadow;
  }

  getSoftGlow(): THREE.CanvasTexture {
    if (this.softGlow) return this.softGlow;
    const [canvas, ctx] = makeCanvas(128);
    const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.35, 'rgba(255,255,255,0.65)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    this.softGlow = new THREE.CanvasTexture(canvas);
    this.softGlow.colorSpace = THREE.SRGBColorSpace;
    return this.softGlow;
  }

  getSet(id: MaterialId, repeatX = 2, repeatY = 4): ProceduralTextureSet {
    const key = `${id}_${repeatX}_${repeatY}`;
    const cached = this.cache.get(key);
    if (cached) {
      void this.loadScannedMaterials();
      return cached;
    }

    const size = 512;
    const [colC, colCtx] = makeCanvas(size);
    const [bmpC, bmpCtx] = makeCanvas(size);
    const [rghC, rghCtx] = makeCanvas(size);

    switch (id) {
      case 'sand':
        this.drawSand(colCtx, bmpCtx, rghCtx, size);
        break;
      case 'slime':
        this.drawSlime(colCtx, bmpCtx, rghCtx, size);
        break;
      case 'foam':
        this.drawFoam(colCtx, bmpCtx, rghCtx, size);
        break;
      case 'bubblewrap':
        this.drawBubbleWrap(colCtx, bmpCtx, rghCtx, size);
        break;
      case 'chrome':
        this.drawChrome(colCtx, bmpCtx, rghCtx, size);
        break;
      case 'carpet':
        this.drawCarpet(colCtx, bmpCtx, rghCtx, size);
        break;
      case 'jelly':
        this.drawJelly(colCtx, bmpCtx, rghCtx, size);
        break;
      case 'crystal':
        this.drawCrystal(colCtx, bmpCtx, rghCtx, size);
        break;
      case 'water':
        this.drawWater(colCtx, bmpCtx, rghCtx, size);
        break;
      case 'leaves':
        this.drawLeaves(colCtx, bmpCtx, rghCtx, size);
        break;
      case 'snow':
        this.drawSnow(colCtx, bmpCtx, rghCtx, size);
        break;
      case 'honey':
        this.drawHoney(colCtx, bmpCtx, rghCtx, size);
        break;
      case 'lava':
        this.drawLava(colCtx, bmpCtx, rghCtx, size);
        break;
      case 'velvet':
        this.drawVelvet(colCtx, bmpCtx, rghCtx, size);
        break;
      case 'moss':
        this.drawMoss(colCtx, bmpCtx, rghCtx, size);
        break;
      case 'pebbles':
        this.drawPebbles(colCtx, bmpCtx, rghCtx, size);
        break;
      case 'confetti':
        this.drawConfetti(colCtx, bmpCtx, rghCtx, size);
        break;
      case 'clay':
        this.drawClay(colCtx, bmpCtx, rghCtx, size);
        break;
      case 'ice':
        this.drawIce(colCtx, bmpCtx, rghCtx, size);
        break;
      case 'grass':
        this.drawGrass(colCtx, bmpCtx, rghCtx, size);
        break;
    }

    // A final multi-scale micro-surface pass breaks the overly clean, synthetic look.
    // It is deterministic and tileable, and feeds albedo, height/normal and roughness together.
    this.applyMicroSurfaceDetail(id, colCtx, bmpCtx, rghCtx, size);

    const relief = RELIEF_SPEC[id];
    const normalCanvas = buildNormalMapFromHeight(bmpC, size, relief.normal, colCtx, relief.ao);

    const set: ProceduralTextureSet = {
      map: configureTexture(new THREE.CanvasTexture(colC), true, this.anisotropy, repeatX, repeatY),
      normalMap: configureTexture(new THREE.CanvasTexture(normalCanvas), false, this.anisotropy, repeatX, repeatY),
      roughnessMap: configureTexture(new THREE.CanvasTexture(rghC), false, this.anisotropy, repeatX, repeatY),
      bumpMap: configureTexture(new THREE.CanvasTexture(bmpC), false, this.anisotropy, repeatX, repeatY),
    };
    this.cache.set(key, set);
    void this.loadScannedMaterials();
    return set;
  }

  /**
   * Replaces selected hero surfaces with locally bundled, scanned CC0 PBR maps.
   * Procedural maps remain the immediate fallback and continue to cover materials
   * for which a suitable scanned surface would be visually inappropriate.
   */
  private async loadScannedMaterials(): Promise<void> {
    if (this.externalLoadStarted || typeof window === 'undefined') return;
    this.externalLoadStarted = true;

    try {
      const baseUrl = import.meta.env.BASE_URL || '/';
      const response = await fetch(`${baseUrl}assets/materials/manifest.json`, { cache: 'force-cache' });
      if (!response.ok) return;
      const manifest = await response.json() as {
        materials?: Record<string, { albedo?: string; normal?: string; roughness?: string }>;
      };
      const loader = new THREE.TextureLoader();

      for (const [materialId, maps] of Object.entries(manifest.materials ?? {})) {
        const targets = [...this.cache.entries()]
          .filter(([key]) => key.startsWith(`${materialId}_`))
          .map(([, set]) => set);
        if (targets.length === 0) continue;

        const channels = [
          { path: maps.albedo, apply: (set: ProceduralTextureSet, image: HTMLImageElement) => { set.map.image = image as unknown as HTMLCanvasElement; set.map.needsUpdate = true; } },
          { path: maps.normal, apply: (set: ProceduralTextureSet, image: HTMLImageElement) => { set.normalMap.image = image as unknown as HTMLCanvasElement; set.normalMap.needsUpdate = true; } },
          { path: maps.roughness, apply: (set: ProceduralTextureSet, image: HTMLImageElement) => { set.roughnessMap.image = image as unknown as HTMLCanvasElement; set.roughnessMap.needsUpdate = true; } },
        ];

        for (const channel of channels) {
          if (!channel.path) continue;
          try {
            const loaded = await loader.loadAsync(`${baseUrl}${channel.path}`);
            const image = loaded.image as HTMLImageElement;
            for (const target of targets) channel.apply(target, image);
            loaded.dispose();
          } catch (error) {
            console.warn(`Texture Run: scanned ${materialId} map unavailable; using procedural fallback.`, error);
          }
        }
      }
    } catch (error) {
      console.warn('Texture Run: scanned PBR library unavailable; using procedural materials.', error);
    }
  }

  /** Fast pixel-field helper producing cohesive seamless albedo + height + roughness maps */
  private writeField(
    col: CanvasRenderingContext2D,
    bmp: CanvasRenderingContext2D,
    rgh: CanvasRenderingContext2D,
    s: number,
    fn: (u: number, v: number, x: number, y: number) => [number, number, number, number, number]
  ) {
    const colImg = col.createImageData(s, s);
    const bmpImg = bmp.createImageData(s, s);
    const rghImg = rgh.createImageData(s, s);
    const cd = colImg.data;
    const bd = bmpImg.data;
    const rd = rghImg.data;

    for (let y = 0; y < s; y++) {
      const v = y / s;
      for (let x = 0; x < s; x++) {
        const u = x / s;
        const [r, g, b, h, rough] = fn(u, v, x, y);
        const i = (y * s + x) * 4;
        cd[i] = clampByte(r);
        cd[i + 1] = clampByte(g);
        cd[i + 2] = clampByte(b);
        cd[i + 3] = 255;

        const hb = clampByte(h * 255);
        bd[i] = hb;
        bd[i + 1] = hb;
        bd[i + 2] = hb;
        bd[i + 3] = 255;

        const rb = clampByte(rough * 255);
        rd[i] = rb;
        rd[i + 1] = rb;
        rd[i + 2] = rb;
        rd[i + 3] = 255;
      }
    }
    col.putImageData(colImg, 0, 0);
    bmp.putImageData(bmpImg, 0, 0);
    rgh.putImageData(rghImg, 0, 0);
  }


  /**
   * Adds physically coherent, tileable micro-variation to every material map.
   * The same grain field influences albedo, relief and roughness so highlights
   * respond to the visible grain instead of looking like painted noise.
   */
  private applyMicroSurfaceDetail(
    id: MaterialId,
    color: CanvasRenderingContext2D,
    height: CanvasRenderingContext2D,
    roughness: CanvasRenderingContext2D,
    size: number
  ): void {
    const profiles: Record<MaterialId, { albedo: number; relief: number; rough: number; seed: number }> = {
      sand:      { albedo: 12, relief: 0.045, rough: 0.075, seed: 3101 },
      slime:     { albedo: 5,  relief: 0.012, rough: 0.025, seed: 3102 },
      foam:      { albedo: 8,  relief: 0.035, rough: 0.055, seed: 3103 },
      bubblewrap:{ albedo: 4,  relief: 0.012, rough: 0.025, seed: 3104 },
      chrome:    { albedo: 3,  relief: 0.009, rough: 0.018, seed: 3105 },
      carpet:    { albedo: 10, relief: 0.052, rough: 0.085, seed: 3106 },
      jelly:     { albedo: 5,  relief: 0.016, rough: 0.025, seed: 3107 },
      crystal:   { albedo: 9,  relief: 0.038, rough: 0.065, seed: 3108 },
      water:     { albedo: 4,  relief: 0.012, rough: 0.02,  seed: 3109 },
      leaves:    { albedo: 12, relief: 0.05,  rough: 0.08,  seed: 3110 },
      snow:      { albedo: 9,  relief: 0.04,  rough: 0.075, seed: 3111 },
      honey:     { albedo: 5,  relief: 0.014, rough: 0.025, seed: 3112 },
      lava:      { albedo: 9,  relief: 0.04,  rough: 0.065, seed: 3113 },
      velvet:    { albedo: 8,  relief: 0.03,  rough: 0.07,  seed: 3114 },
      moss:      { albedo: 13, relief: 0.055, rough: 0.09,  seed: 3115 },
      pebbles:   { albedo: 10, relief: 0.045, rough: 0.07,  seed: 3116 },
      confetti:  { albedo: 4,  relief: 0.012, rough: 0.025, seed: 3117 },
      clay:      { albedo: 12, relief: 0.048, rough: 0.075, seed: 3118 },
      ice:       { albedo: 7,  relief: 0.032, rough: 0.07,  seed: 3119 },
      grass:     { albedo: 12, relief: 0.052, rough: 0.085, seed: 3120 },
    };
    const profile = profiles[id];
    const colorImage = color.getImageData(0, 0, size, size);
    const heightImage = height.getImageData(0, 0, size, size);
    const roughImage = roughness.getImageData(0, 0, size, size);
    const c = colorImage.data;
    const h = heightImage.data;
    const r = roughImage.data;
    const coarsePeriod = Math.ceil(size / 12);
    const midPeriod = Math.ceil(size / 3);

    for (let y = 0; y < size; y++) {
      const cy = Math.floor(y / 12);
      const my = Math.floor(y / 3);
      for (let x = 0; x < size; x++) {
        const cx = Math.floor(x / 12);
        const mx = Math.floor(x / 3);
        const i = (y * size + x) * 4;

        // Correlated 12px/3px grain plus a restrained single-pixel mineral/fibre grain.
        const broad = tileHash(cx, cy, coarsePeriod, profile.seed) - 0.5;
        const mid = tileHash(mx, my, midPeriod, profile.seed + 17) - 0.5;
        const fine = tileHash(x, y, size, profile.seed + 31) - 0.5;
        const grain = broad * 0.32 + mid * 0.48 + fine * 0.20;

        // Neutral luminance modulation retains the material's hue while breaking flat,
        // computer-perfect colour fields. Height and roughness use the same grain field.
        const tone = grain * profile.albedo;
        c[i] = clampByte(c[i] + tone);
        c[i + 1] = clampByte(c[i + 1] + tone * 0.94);
        c[i + 2] = clampByte(c[i + 2] + tone * 0.86);

        const reliefNoise = grain * profile.relief * 255;
        const heightByte = clampByte(h[i] + reliefNoise);
        h[i] = heightByte;
        h[i + 1] = heightByte;
        h[i + 2] = heightByte;

        const roughNoise = grain * profile.rough * 255;
        const roughByte = clampByte(r[i] + roughNoise);
        r[i] = roughByte;
        r[i + 1] = roughByte;
        r[i + 2] = roughByte;
      }
    }

    color.putImageData(colorImage, 0, 0);
    height.putImageData(heightImage, 0, 0);
    roughness.putImageData(roughImage, 0, 0);
  }

  private drawSand(col: CanvasRenderingContext2D, bmp: CanvasRenderingContext2D, rgh: CanvasRenderingContext2D, s: number) {
    const rand = seededRand(101);
    this.writeField(col, bmp, rgh, s, (u, v) => {
      const warp = tileFbm(u, v, 4, 3, 11) * 0.45;
      const ridge = Math.pow(Math.sin((v * 7 + warp + Math.sin(u * Math.PI * 2) * 0.14) * Math.PI * 2) * 0.5 + 0.5, 0.72);
      const micro = tileFbm(u, v, 24, 2, 23);
      const grain = tileNoise(u, v, 96, 37);
      const h = ridge * 0.66 + micro * 0.2 + grain * 0.14;
      const sparkle = grain > 0.965 ? 1 : 0;
      const r = lerp(206, 246, h) + sparkle * 18;
      const g = lerp(146, 198, h) + sparkle * 16;
      const b = lerp(82, 130, h) + sparkle * 22;
      const rough = sparkle ? 0.16 : lerp(0.92, 0.72, ridge * 0.6 + grain * 0.4);
      return [r, g, b, h, rough];
    });
    // Add crisp quartz sparkle grains & subtle kinetic sand flecks
    for (let i = 0; i < 4500; i++) {
      const x = rand() * s;
      const y = rand() * s;
      const bright = rand() > 0.78;
      col.fillStyle = bright ? 'rgba(255,248,225,0.58)' : 'rgba(148,92,42,0.22)';
      col.fillRect(x, y, 1.5, 1.5);
      if (bright && rand() > 0.65) {
        rgh.fillStyle = '#181818';
        rgh.fillRect(x, y, 2, 2);
      }
    }
  }

  private drawSlime(col: CanvasRenderingContext2D, bmp: CanvasRenderingContext2D, rgh: CanvasRenderingContext2D, s: number) {
    const rand = seededRand(202);
    this.writeField(col, bmp, rgh, s, (u, v) => {
      const wx = tileFbm(u, v, 3, 3, 211);
      const wy = tileFbm(u + 0.37, v + 0.61, 3, 3, 229);
      const goo = tileFbm(u + wx * 0.24, v + wy * 0.24, 5, 3, 251);
      const cells = tileWorley(u + wx * 0.08, v + wy * 0.08, 6, 271);
      const mound = Math.max(0, 1 - cells.d1 * 1.15);
      const h = goo * 0.55 + mound * 0.45;
      const subsurface = Math.pow(goo, 1.4);
      const r = lerp(24, 152, subsurface * 0.78 + h * 0.22);
      const g = lerp(170, 248, h * 0.8 + 0.2);
      const b = lerp(64, 148, subsurface * 0.65 + mound * 0.25);
      const rough = lerp(0.05, 0.19, 1 - mound);
      return [r, g, b, h, rough];
    });
    // Trapped translucent micro air bubbles with crisp rim highlights
    for (let i = 0; i < 85; i++) {
      const x = rand() * s;
      const y = rand() * s;
      const rad = 2 + rand() * 8.5;
      drawWrapped(s, x, y, rad + 2, (px, py) => {
        const g = col.createRadialGradient(px - rad * 0.3, py - rad * 0.3, rad * 0.08, px, py, rad);
        g.addColorStop(0, 'rgba(235,255,235,0.75)');
        g.addColorStop(0.6, 'rgba(84,238,132,0.18)');
        g.addColorStop(1, 'rgba(16,138,56,0.42)');
        col.fillStyle = g;
        col.beginPath();
        col.arc(px, py, rad, 0, Math.PI * 2);
        col.fill();

        const bg = bmp.createRadialGradient(px, py, 0, px, py, rad);
        bg.addColorStop(0, 'rgba(255,255,255,0.65)');
        bg.addColorStop(1, 'rgba(128,128,128,0)');
        bmp.fillStyle = bg;
        bmp.beginPath();
        bmp.arc(px, py, rad, 0, Math.PI * 2);
        bmp.fill();
      });
    }
  }

  private drawFoam(col: CanvasRenderingContext2D, bmp: CanvasRenderingContext2D, rgh: CanvasRenderingContext2D, s: number) {
    this.writeField(col, bmp, rgh, s, (u, v) => {
      // Soft pillowy diamond-quilted marshmallow grid
      const ru = (u + v) * 3;
      const rv = (u - v) * 3;
      const fu = ru - Math.floor(ru) - 0.5;
      const fv = rv - Math.floor(rv) - 0.5;
      const pillow = Math.max(0, 1 - (fu * fu + fv * fv) * 3.1);
      const dome = Math.pow(pillow, 0.52);
      const pores = tileFbm(u, v, 28, 2, 311);
      const h = dome * 0.88 + pores * 0.12;
      const r = lerp(240, 255, dome);
      const g = lerp(212, 246, dome * 0.92 + pores * 0.08);
      const b = lerp(224, 252, dome * 0.92 + pores * 0.08);
      const rough = lerp(0.95, 0.78, dome * 0.5 + pores * 0.3);
      return [r, g, b, h, rough];
    });
  }

  private drawBubbleWrap(col: CanvasRenderingContext2D, bmp: CanvasRenderingContext2D, rgh: CanvasRenderingContext2D, s: number) {
    this.writeField(col, bmp, rgh, s, (u, v) => {
      // Offset hexagonal blister sheet backing
      const rows = 6;
      const cols = 6;
      const gy = v * rows;
      const rowIdx = Math.floor(gy);
      const gx = (u * cols + (rowIdx % 2) * 0.5) % cols;
      const fx = gx - Math.floor(gx) - 0.5;
      const fy = gy - rowIdx - 0.5;
      const d = Math.hypot(fx, fy);
      const filmNoise = tileFbm(u, v, 14, 2, 419);

      if (d < 0.41) {
        const nd = d / 0.41;
        const dome = Math.sqrt(Math.max(0, 1 - nd * nd));
        const rim = Math.exp(-Math.pow((nd - 0.93) * 14, 2));
        const h = 0.25 + dome * 0.7 + rim * 0.08;
        const r = lerp(165, 242, dome * 0.4 + rim * 0.65);
        const g = lerp(224, 252, dome * 0.5 + rim * 0.5);
        const b = lerp(250, 255, 0.5 + rim * 0.5);
        const rough = lerp(0.06, 0.16, rim);
        return [r, g, b, h, rough];
      }
      // Heat-sealed grid backing between blisters
      const seal = Math.max(0, 1 - Math.abs(d - 0.45) * 18);
      const h = 0.18 + seal * 0.09 + filmNoise * 0.04;
      const r = lerp(138, 198, seal + filmNoise * 0.15);
      const g = lerp(206, 236, seal + filmNoise * 0.15);
      const b = lerp(242, 252, seal + filmNoise * 0.15);
      const rough = lerp(0.32, 0.22, seal);
      return [r, g, b, h, rough];
    });
  }

  private drawChrome(col: CanvasRenderingContext2D, bmp: CanvasRenderingContext2D, rgh: CanvasRenderingContext2D, s: number) {
    this.writeField(col, bmp, rgh, s, (u, v) => {
      const wx = tileFbm(u, v, 3, 3, 503);
      const wy = tileFbm(u + 0.4, v + 0.2, 3, 3, 521);
      const wave = Math.sin((u * 3 + wx * 1.4) * Math.PI * 2) * 0.5 + 0.5;
      const ripple = Math.cos((v * 5 + wy * 1.6) * Math.PI * 2) * 0.5 + 0.5;
      const h = wave * 0.48 + ripple * 0.42 + tileFbm(u, v, 10, 2, 541) * 0.1;
      const irid = Math.sin(h * Math.PI * 2.2) * 0.5 + 0.5;
      const r = lerp(196, 248, h * 0.8 + irid * 0.15);
      const g = lerp(206, 250, h * 0.85 + 0.1);
      const b = lerp(220, 255, h * 0.72 + (1 - irid) * 0.22);
      const rough = lerp(0.03, 0.11, 1 - wave);
      return [r, g, b, h, rough];
    });
  }

  private drawCarpet(col: CanvasRenderingContext2D, bmp: CanvasRenderingContext2D, rgh: CanvasRenderingContext2D, s: number) {
    const rand = seededRand(606);
    this.writeField(col, bmp, rgh, s, (u, v) => {
      const pile = tileFbm(u, v, 16, 3, 613);
      const weave = (Math.sin(u * Math.PI * 2 * 32) * Math.sin(v * Math.PI * 2 * 32)) * 0.5 + 0.5;
      const h = pile * 0.65 + weave * 0.35;
      return [lerp(186, 244, h), lerp(68, 128, h), lerp(112, 166, h), h * 0.65, lerp(0.96, 0.82, weave)];
    });
    // Dense overlapping plush yarn loops
    for (let i = 0; i < 12000; i++) {
      const x = rand() * s;
      const y = rand() * s;
      const len = 4 + rand() * 9;
      const ang = (rand() - 0.5) * 1.3 + Math.PI * 0.5;
      const shade = rand();
      const clr =
        shade > 0.74
          ? 'rgba(255,212,228,0.58)'
          : shade > 0.36
          ? 'rgba(232,78,128,0.52)'
          : 'rgba(148,26,68,0.48)';
      const bv = Math.floor(75 + shade * 175);
      col.strokeStyle = clr;
      col.lineWidth = 1.6;
      col.beginPath();
      col.moveTo(x, y);
      col.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      col.stroke();

      bmp.strokeStyle = `rgb(${bv},${bv},${bv})`;
      bmp.lineWidth = 1.5;
      bmp.beginPath();
      bmp.moveTo(x, y);
      bmp.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      bmp.stroke();
    }
  }

  private drawJelly(col: CanvasRenderingContext2D, bmp: CanvasRenderingContext2D, rgh: CanvasRenderingContext2D, s: number) {
    this.writeField(col, bmp, rgh, s, (u, v) => {
      // Chamfered glossy translucent gelatin tiles with rounded specular bevels
      const n = 3;
      const fu = (u * n) % 1 - 0.5;
      const fv = (v * n) % 1 - 0.5;
      const boxD = Math.max(Math.abs(fu), Math.abs(fv));
      const bevel = Math.min(1, Math.max(0, (0.485 - boxD) * 10));
      const dome = Math.pow(bevel, 0.42);
      const glow = tileFbm(u, v, 6, 2, 709);
      const h = dome * 0.85 + glow * 0.15;
      const edgeHighlight = Math.exp(-Math.pow((boxD - 0.42) * 26, 2));
      const r = lerp(225, 255, dome * 0.5 + edgeHighlight * 0.5);
      const g = lerp(52, 168, glow * 0.55 + edgeHighlight * 0.4);
      const b = lerp(64, 118, glow * 0.45 + edgeHighlight * 0.35);
      const rough = lerp(0.18, 0.04, dome);
      return [r, g, b, h, rough];
    });
  }

  private drawCrystal(col: CanvasRenderingContext2D, bmp: CanvasRenderingContext2D, rgh: CanvasRenderingContext2D, s: number) {
    this.writeField(col, bmp, rgh, s, (u, v) => {
      // Sharp Voronoi gemstone facets with bright cleavage edges
      const w = tileWorley(u, v, 7, 809);
      const edgeDist = w.d2 - w.d1;
      const facetEdge = Math.exp(-edgeDist * 26);
      const tilt = (w.dx * 0.65 + w.dy * 0.76) * 0.5 + 0.5;
      const id = w.cellId;
      const h = Math.min(1, 0.25 + tilt * 0.52 + (1 - w.d1) * 0.28 - facetEdge * 0.2);
      const r = lerp(42, 232, id * 0.52 + facetEdge * 0.65 + tilt * 0.18);
      const g = lerp(172, 252, tilt * 0.58 + facetEdge * 0.52);
      const b = lerp(225, 255, 0.7 + id * 0.25);
      const rough = lerp(0.04, 0.2, facetEdge);
      return [r, g, b, h, rough];
    });
  }

  private drawWater(col: CanvasRenderingContext2D, bmp: CanvasRenderingContext2D, rgh: CanvasRenderingContext2D, s: number) {
    this.writeField(col, bmp, rgh, s, (u, v) => {
      // Animated-feeling overlapping pool caustics network via Worley edge distance
      const wx = tileFbm(u, v, 4, 3, 907) * 0.09;
      const wy = tileFbm(u + 0.5, v + 0.3, 4, 3, 929) * 0.09;
      const c1 = tileWorley(u + wx, v + wy, 6, 941);
      const c2 = tileWorley(u - wy * 0.8 + 0.33, v + wx * 0.8 + 0.19, 8, 977);
      const caustic = Math.pow(Math.max(0, 1 - (c1.d2 - c1.d1) * 7.5), 2.1) +
        Math.pow(Math.max(0, 1 - (c2.d2 - c2.d1) * 8.0), 2.4) * 0.65;
      const swell = tileFbm(u + wx, v + wy, 5, 3, 991);
      const h = swell * 0.65 + Math.min(1, caustic) * 0.35;
      const ca = Math.min(1, caustic);
      const r = lerp(12, 212, ca * 0.82 + swell * 0.14);
      const g = lerp(122, 248, ca * 0.68 + swell * 0.32);
      const b = lerp(196, 255, ca * 0.48 + swell * 0.45);
      const rough = lerp(0.025, 0.09, 1 - swell);
      return [r, g, b, h, rough];
    });
  }

  private drawLeaves(col: CanvasRenderingContext2D, bmp: CanvasRenderingContext2D, rgh: CanvasRenderingContext2D, s: number) {
    const rand = seededRand(1010);
    // Rich damp forest soil underneath
    this.writeField(col, bmp, rgh, s, (u, v) => {
      const soil = tileFbm(u, v, 14, 3, 1013);
      return [lerp(62, 118, soil), lerp(36, 72, soil), lerp(20, 42, soil), soil * 0.3, lerp(0.95, 0.8, soil)];
    });
    const palette = ['#d84315', '#ea7317', '#f5a623', '#b71c1c', '#f7ca44', '#8d3b1e', '#c62828'];
    for (let i = 0; i < 190; i++) {
      const x = rand() * s;
      const y = rand() * s;
      const rx = 14 + rand() * 20;
      const ry = 7 + rand() * 11;
      const ang = rand() * Math.PI * 2;
      const clr = palette[Math.floor(rand() * palette.length)];
      const bv = Math.floor(110 + rand() * 140);
      const rghVal = rand() > 0.6 ? '#747474' : '#bcbcbc';

      drawWrapped(s, x, y, Math.max(rx, ry) + 6, (px, py) => {
        col.save();
        col.translate(px, py);
        col.rotate(ang);
        // Subtle drop shadow for layered depth
        col.fillStyle = 'rgba(28,12,4,0.34)';
        col.beginPath();
        col.ellipse(2, 3, rx, ry, 0, 0, Math.PI * 2);
        col.fill();

        // Pointed leaf silhouette
        col.fillStyle = clr;
        col.beginPath();
        col.moveTo(-rx, 0);
        col.quadraticCurveTo(0, -ry * 1.3, rx, 0);
        col.quadraticCurveTo(0, ry * 1.3, -rx, 0);
        col.fill();

        // Central vein + lateral ribs
        col.strokeStyle = 'rgba(72,22,8,0.42)';
        col.lineWidth = 1.2;
        col.beginPath();
        col.moveTo(-rx * 0.92, 0);
        col.lineTo(rx * 0.92, 0);
        for (let k = -2; k <= 2; k++) {
          const vx = k * rx * 0.28;
          col.moveTo(vx, 0);
          col.lineTo(vx + rx * 0.16, -ry * 0.62);
          col.moveTo(vx, 0);
          col.lineTo(vx + rx * 0.16, ry * 0.62);
        }
        col.stroke();
        col.restore();

        bmp.save();
        bmp.translate(px, py);
        bmp.rotate(ang);
        bmp.fillStyle = `rgb(${bv},${bv},${bv})`;
        bmp.beginPath();
        bmp.moveTo(-rx, 0);
        bmp.quadraticCurveTo(0, -ry * 1.3, rx, 0);
        bmp.quadraticCurveTo(0, ry * 1.3, -rx, 0);
        bmp.fill();
        bmp.restore();

        rgh.save();
        rgh.translate(px, py);
        rgh.rotate(ang);
        rgh.fillStyle = rghVal;
        rgh.beginPath();
        rgh.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
        rgh.fill();
        rgh.restore();
      });
    }
  }

  private drawSnow(col: CanvasRenderingContext2D, bmp: CanvasRenderingContext2D, rgh: CanvasRenderingContext2D, s: number) {
    const rand = seededRand(1111);
    this.writeField(col, bmp, rgh, s, (u, v) => {
      const drift = tileFbm(u, v, 4, 4, 1117);
      const powder = tileFbm(u, v, 24, 2, 1129);
      const spark = tileNoise(u, v, 96, 1151);
      const glitter = spark > 0.968 ? 1 : 0;
      const h = drift * 0.72 + powder * 0.22 + spark * 0.06;
      // Cool blue-white shadows, crisp pure-white crests
      const r = lerp(206, 255, drift * 0.78 + powder * 0.22) + glitter * 15;
      const g = lerp(226, 255, drift * 0.8 + powder * 0.2) + glitter * 15;
      const b = lerp(246, 255, drift * 0.75 + 0.25);
      const rough = glitter ? 0.06 : lerp(0.86, 0.56, drift * 0.6 + powder * 0.4);
      return [r, g, b, h, rough];
    });
    for (let i = 0; i < 650; i++) {
      const x = rand() * s;
      const y = rand() * s;
      col.fillStyle = 'rgba(255,255,255,0.92)';
      col.fillRect(x, y, 2, 2);
      rgh.fillStyle = '#0e0e0e';
      rgh.fillRect(x, y, 2.5, 2.5);
    }
  }

  private drawHoney(col: CanvasRenderingContext2D, bmp: CanvasRenderingContext2D, rgh: CanvasRenderingContext2D, s: number) {
    this.writeField(col, bmp, rgh, s, (u, v) => {
      // Viscous golden glaze rippling over soft translucent hexagonal honeycomb cells
      const wx = tileFbm(u, v, 3, 3, 1217) * 0.035;
      const wy = tileFbm(u + 0.4, v + 0.2, 3, 3, 1229) * 0.035;
      const cellScale = 8;
      const hy = (v + wy) * cellScale;
      const hx = (u + wx) * cellScale * 1.1547;
      const gy = hy - Math.floor(hy);
      const gx = hx - Math.floor(hx);
      const hex = tileWorley(u + wx, v + wy, 9, 1249);
      const wall = Math.exp(-(hex.d2 - hex.d1) * 18);
      const swell = tileFbm(u, v, 4, 3, 1277);
      const h = swell * 0.48 + (1 - wall) * 0.42 + (gx * 0.05 + gy * 0.05);
      const r = lerp(214, 255, swell * 0.55 + (1 - wall) * 0.45);
      const g = lerp(118, 206, swell * 0.6 + (1 - wall) * 0.4);
      const b = lerp(8, 52, (1 - wall) * 0.55 + swell * 0.25);
      const rough = lerp(0.03, 0.14, wall);
      return [r, g, b, h, rough];
    });
  }

  private drawLava(col: CanvasRenderingContext2D, bmp: CanvasRenderingContext2D, rgh: CanvasRenderingContext2D, s: number) {
    this.writeField(col, bmp, rgh, s, (u, v) => {
      // Cracked obsidian basalt plates floating above intensely glowing molten magma
      const wx = tileFbm(u, v, 4, 3, 1307) * 0.09;
      const wy = tileFbm(u + 0.3, v + 0.7, 4, 3, 1327) * 0.09;
      const plate = tileWorley(u + wx, v + wy, 7, 1361);
      const crackDist = plate.d2 - plate.d1;
      const micro = tileFbm(u, v, 18, 3, 1381);
      const isMagma = Math.max(0, 1 - crackDist * 7.8);
      if (isMagma > 0.22) {
        const heat = Math.pow(isMagma, 0.85);
        const r = lerp(225, 255, heat);
        const g = lerp(52, 232, heat * heat);
        const b = lerp(6, 98, Math.pow(heat, 3));
        return [r, g, b, 0.16 + micro * 0.08, 0.26];
      }
      // Rough volcanic basalt crust
      const crustH = 0.55 + micro * 0.45;
      const r = lerp(26, 62, micro);
      const g = lerp(18, 42, micro);
      const b = lerp(16, 40, micro);
      return [r, g, b, crustH, lerp(0.92, 0.68, micro)];
    });
  }

  private drawVelvet(col: CanvasRenderingContext2D, bmp: CanvasRenderingContext2D, rgh: CanvasRenderingContext2D, s: number) {
    this.writeField(col, bmp, rgh, s, (u, v) => {
      // Brushed plush silk nap sweeps with ultra-fine micro-fiber directional sheen
      const sweep = tileFbm(u * 1.2, v * 0.7, 4, 4, 1423);
      const nap = tileFbm(u, v, 32, 2, 1447);
      const brush = Math.sin((v * 28 + sweep * 5) * Math.PI * 2) * 0.5 + 0.5;
      const h = sweep * 0.58 + brush * 0.18 + nap * 0.24;
      const r = lerp(68, 178, sweep * 0.82 + nap * 0.18);
      const g = lerp(20, 88, sweep * 0.78 + nap * 0.22);
      const b = lerp(142, 242, sweep * 0.8 + nap * 0.2);
      const rough = lerp(0.92, 0.62, sweep);
      return [r, g, b, h, rough];
    });
  }

  private drawMoss(col: CanvasRenderingContext2D, bmp: CanvasRenderingContext2D, rgh: CanvasRenderingContext2D, s: number) {
    this.writeField(col, bmp, rgh, s, (u, v) => {
      const cushion = tileWorley(u, v, 5, 1511);
      const dome = Math.pow(Math.max(0, 1 - cushion.d1 * 1.2), 0.7);
      const fine = tileFbm(u, v, 32, 3, 1543);
      const micro = tileNoise(u, v, 128, 1559);
      const h = dome * 0.48 + fine * 0.34 + micro * 0.18;
      const r = lerp(26, 134, h * 0.72 + micro * 0.28);
      const g = lerp(68, 198, h * 0.82 + dome * 0.18);
      const b = lerp(24, 72, fine * 0.7 + micro * 0.2);
      // Dewy tips are slightly less rough than deep forest damp soil
      const rough = lerp(0.96, 0.58, dome * 0.5 + micro * 0.4);
      return [r, g, b, h, rough];
    });
  }

  private drawPebbles(col: CanvasRenderingContext2D, bmp: CanvasRenderingContext2D, rgh: CanvasRenderingContext2D, s: number) {
    this.writeField(col, bmp, rgh, s, (u, v) => {
      // Closely packed wet river stones with rounded domes & deep sandy crevices
      const wx = tileFbm(u, v, 6, 2, 1609) * 0.032;
      const wy = tileFbm(u + 0.4, v + 0.2, 6, 2, 1621) * 0.032;
      const w = tileWorley(u + wx, v + wy, 8, 1637);
      const gap = w.d2 - w.d1;
      const stoneMask = Math.min(1, Math.max(0, (gap - 0.045) * 9.5));
      const dome = Math.pow(stoneMask, 0.45);
      const spek = tileFbm(u, v, 24, 2, 1657);
      if (stoneMask < 0.08) {
        // Dark wet sand mortar bed
        return [lerp(48, 76, spek), lerp(54, 82, spek), lerp(64, 92, spek), spek * 0.12, 0.92];
      }
      // Varied natural river stone tints (slate, sandstone, granite, warm grey)
      const id = w.cellId;
      const sr = id < 0.28 ? 112 : id < 0.56 ? 174 : id < 0.8 ? 148 : 204;
      const sg = id < 0.28 ? 126 : id < 0.56 ? 168 : id < 0.8 ? 158 : 196;
      const sb = id < 0.28 ? 142 : id < 0.56 ? 156 : id < 0.8 ? 168 : 186;
      const shade = 0.78 + spek * 0.26;
      const h = 0.14 + dome * 0.8 + spek * 0.06;
      // Wet polished river stones contrast sharply with rough mortar!
      const rough = lerp(0.55, 0.16, dome);
      return [sr * shade, sg * shade, sb * shade, h, rough];
    });
  }

  private drawConfetti(col: CanvasRenderingContext2D, bmp: CanvasRenderingContext2D, rgh: CanvasRenderingContext2D, s: number) {
    const rand = seededRand(1717);
    this.writeField(col, bmp, rgh, s, (u, v) => {
      const n = tileFbm(u, v, 10, 2, 1723);
      return [lerp(236, 252, n), lerp(224, 242, n), lerp(238, 250, n), n * 0.2, 0.65];
    });
    const palette = ['#f43f5e', '#facc15', '#38bdf8', '#a855f7', '#34d399', '#fb923c', '#ffffff', '#ec4899'];
    for (let i = 0; i < 420; i++) {
      const x = rand() * s;
      const y = rand() * s;
      const w = 10 + rand() * 14;
      const h = 5 + rand() * 9;
      const ang = rand() * Math.PI * 2;
      const clr = palette[Math.floor(rand() * palette.length)];
      const bv = Math.floor(110 + rand() * 140);
      drawWrapped(s, x, y, Math.max(w, h) + 4, (px, py) => {
        col.save();
        col.translate(px, py);
        col.rotate(ang);
        col.fillStyle = 'rgba(20,10,30,0.2)';
        col.fillRect(-w / 2 + 1.5, -h / 2 + 2, w, h);
        col.fillStyle = clr;
        col.fillRect(-w / 2, -h / 2, w, h);
        col.fillStyle = 'rgba(255,255,255,0.45)';
        col.fillRect(-w / 2, -h / 2, w, h * 0.28);
        col.restore();

        bmp.save();
        bmp.translate(px, py);
        bmp.rotate(ang);
        bmp.fillStyle = `rgb(${bv},${bv},${bv})`;
        bmp.fillRect(-w / 2, -h / 2, w, h);
        bmp.restore();

        rgh.save();
        rgh.translate(px, py);
        rgh.rotate(ang);
        rgh.fillStyle = '#202020'; // metallic foil glare
        rgh.fillRect(-w / 2, -h / 2, w, h);
        rgh.restore();
      });
    }
  }

  private drawClay(col: CanvasRenderingContext2D, bmp: CanvasRenderingContext2D, rgh: CanvasRenderingContext2D, s: number) {
    this.writeField(col, bmp, rgh, s, (u, v) => {
      // Sculpted organic terracotta with smooth hand-pressed contours & fine grog specks
      const wx = tileFbm(u, v, 4, 3, 1811) * 0.14;
      const wy = tileFbm(u + 0.5, v + 0.2, 4, 3, 1823) * 0.14;
      const contour = tileFbm(u + wx, v + wy, 6, 4, 1847);
      const thumb = Math.sin((u * 8 + contour * 2.5) * Math.PI * 2) * 0.5 + 0.5;
      const grit = tileNoise(u, v, 96, 1861);
      const h = contour * 0.72 + thumb * 0.16 + grit * 0.12;
      const r = lerp(164, 224, h);
      const g = lerp(82, 134, h);
      const b = lerp(58, 102, h);
      const rough = lerp(0.84, 0.56, contour * 0.7 + thumb * 0.3);
      return [r, g, b, h, rough];
    });
  }

  private drawIce(col: CanvasRenderingContext2D, bmp: CanvasRenderingContext2D, rgh: CanvasRenderingContext2D, s: number) {
    this.writeField(col, bmp, rgh, s, (u, v) => {
      // Glacial thick glass ice with crystalline Voronoi fractures & frosted air pockets
      const wx = tileFbm(u, v, 5, 3, 1907) * 0.045;
      const wy = tileFbm(u + 0.3, v + 0.6, 5, 3, 1931) * 0.045;
      const frac1 = tileWorley(u + wx, v + wy, 6, 1949);
      const frac2 = tileWorley(u - wy + 0.21, v + wx + 0.43, 12, 1973);
      const crackA = Math.exp(-(frac1.d2 - frac1.d1) * 38);
      const crackB = Math.exp(-(frac2.d2 - frac2.d1) * 44) * 0.65;
      const crack = Math.min(1, crackA + crackB);
      const frost = tileFbm(u, v, 10, 3, 1993);
      const h = 0.85 - crack * 0.65 + frost * 0.15;
      const r = lerp(128, 252, crack * 0.85 + frost * 0.32);
      const g = lerp(206, 255, crack * 0.78 + frost * 0.28);
      const b = lerp(244, 255, crack * 0.6 + 0.38);
      // Mirror-smooth glacial pane vs rough white fractures!
      const rough = lerp(0.04, 0.72, crack * 0.9 + (frost > 0.74 ? 0.25 : 0));
      return [r, g, b, h, rough];
    });
  }

  private drawGrass(col: CanvasRenderingContext2D, bmp: CanvasRenderingContext2D, rgh: CanvasRenderingContext2D, s: number) {
    const rand = seededRand(2020);
    this.writeField(col, bmp, rgh, s, (u, v) => {
      const turf = tileFbm(u, v, 12, 3, 2027);
      return [lerp(28, 68, turf), lerp(82, 148, turf), lerp(24, 52, turf), turf * 0.35, lerp(0.92, 0.72, turf)];
    });
    // Dense layered fresh meadow grass blades with dew tips
    for (let i = 0; i < 11000; i++) {
      const x = rand() * s;
      const y = rand() * s;
      const len = 6 + rand() * 12;
      const ang = -Math.PI * 0.5 + (rand() - 0.5) * 0.9;
      const shade = rand();
      col.strokeStyle =
        shade > 0.78 ? '#a3e635' : shade > 0.42 ? '#22c55e' : shade > 0.18 ? '#15803d' : '#14532d';
      col.lineWidth = 1.6;
      col.beginPath();
      col.moveTo(x, y);
      col.quadraticCurveTo(x + Math.cos(ang) * len * 0.5 + 2, y + Math.sin(ang) * len * 0.5, x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      col.stroke();

      const bv = Math.floor(85 + shade * 170);
      bmp.strokeStyle = `rgb(${bv},${bv},${bv})`;
      bmp.lineWidth = 1.5;
      bmp.beginPath();
      bmp.moveTo(x, y);
      bmp.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      bmp.stroke();

      if (shade > 0.9) {
        rgh.fillStyle = '#242424';
        rgh.fillRect(x + Math.cos(ang) * len, y + Math.sin(ang) * len, 2.5, 2.5);
      }
    }
  }

  dispose() {
    this.cache.forEach((set) => {
      set.map.dispose();
      set.normalMap.dispose();
      set.roughnessMap.dispose();
      set.bumpMap.dispose();
    });
    this.cache.clear();
    this.radialShadow?.dispose();
    this.softGlow?.dispose();
    this.radialShadow = null;
    this.softGlow = null;
  }
}
