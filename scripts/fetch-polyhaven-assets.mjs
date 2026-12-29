import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

const root = process.cwd();
const outputRoot = join(root, 'public', 'assets', 'materials');
// Each mapping is a deliberately matched scanned surface, not a generic texture
// indiscriminately reused across unrelated materials. Fantasy liquids retain their
// dedicated procedural microstructure and optical treatment.
const assets = [
  { id: 'sand_01', slug: 'sand-01', materials: ['sand'] },
  { id: 'polystyrene', slug: 'polystyrene', materials: ['foam'] },
  { id: 'dirty_carpet', slug: 'dirty-carpet', materials: ['carpet'] },
  { id: 'metal_plate_02', slug: 'metal-plate-02', materials: ['chrome', 'confetti'] },
  { id: 'leaves_forest_ground', slug: 'leaves-forest-ground', materials: ['leaves'] },
  { id: 'snow_02', slug: 'snow-02', materials: ['snow'] },
  { id: 'volcanic_rock_tiles', slug: 'volcanic-rock-tiles', materials: ['lava'] },
  { id: 'velour_velvet', slug: 'velour-velvet', materials: ['velvet'] },
  { id: 'mud_forest', slug: 'mud-forest', materials: ['moss'] },
  { id: 'rocks_ground_02', slug: 'rocks-ground-02', materials: ['pebbles'] },
  { id: 'red_dirt_mud_01', slug: 'red-dirt-mud-01', materials: ['clay'] },
  { id: 'forest_ground_04', slug: 'forest-ground-04', materials: ['grass'] },
];

function findUrl(node) {
  if (!node || typeof node !== 'object') return null;
  if (typeof node.url === 'string' && /^https:\/\//.test(node.url)) return node.url;
  const entries = Object.entries(node).sort(([a], [b]) => {
    const rank = (key) => key.toLowerCase() === 'jpg' ? 0 : key.toLowerCase() === 'png' ? 1 : 2;
    return rank(a) - rank(b);
  });
  for (const [, value] of entries) {
    const found = findUrl(value);
    if (found) return found;
  }
  return null;
}

function findMap(files, aliases) {
  const key = Object.keys(files).find((candidate) =>
    aliases.includes(candidate.toLowerCase())
  );
  if (!key) return null;
  const variants = files[key];
  const resolution = variants?.['2k'] ?? variants?.['1k'] ?? variants;
  return findUrl(resolution);
}

async function download(url, destination) {
  const response = await fetch(url, { headers: { 'User-Agent': 'TextureRun-AssetPipeline/1.0' } });
  if (!response.ok) throw new Error(`Asset download failed (${response.status}): ${url}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.byteLength < 1024) throw new Error(`Asset response unexpectedly small: ${url}`);
  await mkdir(dirname(destination), { recursive: true });
  await writeFile(destination, bytes);
  return bytes.byteLength;
}

const manifest = {
  source: 'Poly Haven',
  license: 'CC0 1.0',
  generatedAt: new Date().toISOString(),
  materials: {},
};

for (const asset of assets) {
  const response = await fetch(`https://api.polyhaven.com/files/${asset.id}`, {
    headers: { 'User-Agent': 'TextureRun-AssetPipeline/1.0' },
  });
  if (!response.ok) throw new Error(`Poly Haven API failed for ${asset.id}: ${response.status}`);
  const files = await response.json();
  const maps = {
    albedo: findMap(files, ['diffuse', 'color', 'albedo']),
    normal: findMap(files, ['nor_gl']),
    roughness: findMap(files, ['rough']),
  };
  if (!maps.albedo || !maps.normal || !maps.roughness) {
    throw new Error(`Missing required 2K/1K PBR maps for Poly Haven asset ${asset.id}`);
  }

  const entry = {};
  for (const [mapName, url] of Object.entries(maps)) {
    const path = `assets/materials/${asset.slug}/${mapName}.jpg`;
    const bytes = await download(url, join(outputRoot, asset.slug, `${mapName}.jpg`));
    entry[mapName] = path;
    console.log(`Downloaded ${asset.id} ${mapName}: ${Math.round(bytes / 1024)} KiB`);
  }
  for (const material of asset.materials) manifest.materials[material] = entry;
}

await writeFile(join(outputRoot, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log(`Prepared ${Object.keys(manifest.materials).length} scanned 2K-preferred PBR material mappings.`);
