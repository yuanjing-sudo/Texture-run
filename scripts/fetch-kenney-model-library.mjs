import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

const ROOT = process.cwd();
const OUTPUT = join(ROOT, 'public', 'assets', 'models');
const CATALOG_URL = 'https://raw.githubusercontent.com/Hidencod/tge-assets/main/catalog.json';
const SOURCE_ROOT = 'https://raw.githubusercontent.com/Hidencod/tge-assets/main/';
const USER_AGENT = 'TextureRun/1.0 (https://github.com/yuanjing-sudo/Texture-run; CC0 game asset preparation)';
const ALLOWED_PACKS = new Set([
  'nature-kit',
  'platformer-kit',
  'castle-kit',
  'space-kit',
  'prototype-kit',
]);
const CURATED_PROP = /tree|plant|flower|bush|mushroom|rock|stone|crystal|gem|ore|bridge|arch|column|pillar|ruin|temple|castle|wall|tower|gate|ground|hill|mountain|cliff|cloud|water|fountain|pond|river|waterfall|coral|log|stump|root|vine|leaf|boulder|cave|barrel|crate|chest|lamp|lantern|torch|sign|flag|fence|bench|statue|monument|obelisk|pot|vase|moss|ice|snow|sand|dune|lava|volcano|meteor|satellite|planet|asteroid|star|orb|ring|pipe|gear|machine|vent|antenna|palm|cactus|fern|grass|hedge|bamboo|wood|plank|stair|ramp|brick/i;
const MAX_MODEL_BYTES = 500_000;
const CONCURRENCY = 8;

async function fetchChecked(url) {
  const response = await fetch(url, { headers: { 'User-Agent': USER_AGENT } });
  if (!response.ok) throw new Error('Download failed (' + response.status + '): ' + url);
  return response;
}

function categoryFor(id) {
  const name = id.toLowerCase();
  if (/tree|plant|flower|bush|mushroom|fern|grass|hedge|bamboo|palm|cactus|vine|leaf|root/.test(name)) return 'flora';
  if (/rock|stone|crystal|gem|ore|mountain|cliff|hill|boulder|cave|ice|snow|sand|dune|lava|volcano|coral/.test(name)) return 'terrain';
  if (/pipe|gear|machine|vent|antenna|barrel|crate|chest|lamp|lantern|torch|fountain/.test(name)) return 'mechanical';
  if (/bridge|arch|column|pillar|ruin|temple|castle|wall|tower|gate|ground|stair|ramp|brick|statue|monument|obelisk|fence|bench/.test(name)) return 'architecture';
  if (/planet|asteroid|star|orb|ring|meteor|satellite|cloud/.test(name)) return 'celestial';
  return 'props';
}

async function mapLimit(items, limit, task) {
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (true) {
      const index = cursor++;
      if (index >= items.length) return;
      await task(items[index], index);
    }
  });
  await Promise.all(workers);
}

const catalogResponse = await fetchChecked(CATALOG_URL);
const catalog = await catalogResponse.json();
const selected = [];
for (const pack of catalog.packs ?? []) {
  if (!ALLOWED_PACKS.has(pack.id)) continue;
  for (const model of pack.models ?? []) {
    const id = String(model.id ?? '');
    const filename = id.split('/').pop() ?? '';
    if (!CURATED_PROP.test(filename)) continue;
    if (!model.file || !String(model.file).endsWith('.glb')) continue;
    if ((model.size ?? 0) > MAX_MODEL_BYTES) continue;
    selected.push({
      id,
      name: model.name ?? filename,
      pack: pack.id,
      file: model.file,
      expectedBytes: model.size ?? null,
      category: categoryFor(filename),
      keywords: filename.split(/[-_]/).filter(Boolean),
    });
  }
}

if (selected.length < 250) {
  throw new Error('Curated model library unexpectedly small (' + selected.length + '); refusing to publish an incomplete asset set.');
}

await mkdir(OUTPUT, { recursive: true });
let totalBytes = 0;
let completed = 0;
await mapLimit(selected, CONCURRENCY, async (asset) => {
  const response = await fetchChecked(SOURCE_ROOT + asset.file);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.length < 1024 || bytes[0] !== 0x67 || bytes[1] !== 0x6c || bytes[2] !== 0x54 || bytes[3] !== 0x46) {
    throw new Error('Invalid GLB payload for ' + asset.id);
  }
  if (asset.expectedBytes && Math.abs(bytes.length - asset.expectedBytes) > Math.max(4096, asset.expectedBytes * 0.12)) {
    throw new Error('Unexpected size for ' + asset.id + ': catalog=' + asset.expectedBytes + ', received=' + bytes.length);
  }
  const destination = join(OUTPUT, asset.file);
  await mkdir(dirname(destination), { recursive: true });
  await writeFile(destination, bytes);
  asset.path = 'assets/models/' + asset.file;
  asset.bytes = bytes.length;
  delete asset.expectedBytes;
  totalBytes += bytes.length;
  completed += 1;
  if (completed % 40 === 0 || completed === selected.length) {
    console.log('Prepared ' + completed + '/' + selected.length + ' curated CC0 models');
  }
});

const manifest = {
  version: 1,
  source: 'Kenney model packs, mirrored as self-contained GLB files by the Tiny Game Engine free model library',
  sourceRepository: 'https://github.com/Hidencod/tge-assets',
  originalCreator: 'Kenney',
  license: 'CC0-1.0',
  attribution: 'Appreciated, not required',
  generatedAt: new Date().toISOString(),
  count: selected.length,
  totalBytes,
  assets: selected,
};
await writeFile(join(OUTPUT, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log('Prepared ' + selected.length + ' CC0 GLB models (' + (totalBytes / 1024 / 1024).toFixed(2) + ' MiB).');
