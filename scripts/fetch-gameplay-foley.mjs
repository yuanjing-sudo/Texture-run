import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const OUTPUT = join(process.cwd(), 'public', 'audio', 'kenney');
const BASE = 'https://cdn.jsdelivr.net/gh/rowink/CC0-Sounds-Web@main/public/sounds/kenney_impactsounds/Audio/';
const USER_AGENT = 'TextureRun/1.0 (https://github.com/yuanjing-sudo/Texture-run; CC0 gameplay Foley)';
const filesToFetch = new Set();

for (const surface of ['carpet', 'concrete', 'grass', 'snow', 'wood']) {
  for (let variant = 0; variant < 5; variant++) {
    filesToFetch.add('footstep_' + surface + '_' + String(variant).padStart(3, '0') + '.ogg');
  }
}
for (const family of ['Soft', 'Glass', 'Metal', 'Wood', 'Tin', 'Generic', 'Bell']) {
  for (const weight of ['light', 'medium', 'heavy']) {
    for (let variant = 0; variant < 5; variant++) {
      filesToFetch.add('impact' + family + '_' + weight + '_' + String(variant).padStart(3, '0') + '.ogg');
    }
  }
}
for (let variant = 0; variant < 5; variant++) {
  filesToFetch.add('impactMining_' + String(variant).padStart(3, '0') + '.ogg');
}

await mkdir(OUTPUT, { recursive: true });
const files = [];
const candidates = [...filesToFetch];
let cursor = 0;
const worker = async () => {
  while (true) {
    const index = cursor++;
    if (index >= candidates.length) return;
    const filename = candidates[index];
    const response = await fetch(BASE + filename, { headers: { 'User-Agent': USER_AGENT } });
    // Some mirrors deny individual variants; treat 403/404 as unavailable and never route around them.
    if (response.status === 403 || response.status === 404) continue;
    if (!response.ok) throw new Error('Gameplay Foley request failed (' + response.status + '): ' + filename);
    const data = new Uint8Array(await response.arrayBuffer());
    if (data.length < 1024 || data[0] !== 0x4f || data[1] !== 0x67 || data[2] !== 0x67 || data[3] !== 0x53) {
      throw new Error('Invalid or unexpectedly small OGG file: ' + filename);
    }
    await writeFile(join(OUTPUT, filename), data);
    files.push({
      filename,
      path: 'audio/kenney/' + filename,
      bytes: data.length,
      family: filename.startsWith('footstep_') ? 'footstep' : 'surface-impact',
      source: 'Kenney Impact Sounds 1.0',
      sourceUrl: 'https://kenney.nl/assets/impact-sounds',
      mirror: 'https://github.com/rowink/CC0-Sounds-Web',
      license: 'CC0-1.0',
    });
  }
};
await Promise.all(Array.from({ length: 8 }, () => worker()));
if (files.length < 50) {
  throw new Error('Only ' + files.length + ' whitelisted gameplay recordings were available; expected at least 50.');
}
files.sort((a, b) => a.filename.localeCompare(b.filename));
const manifest = {
  version: 3,
  source: 'Individually fetched, positively whitelisted non-combat footsteps and generic material Foley from the Kenney Impact Sounds CC0 pack.',
  sourceUrl: 'https://kenney.nl/assets/impact-sounds',
  mirror: 'https://github.com/rowink/CC0-Sounds-Web',
  license: 'CC0-1.0',
  count: files.length,
  totalBytes: files.reduce((sum, file) => sum + file.bytes, 0),
  files,
};
await writeFile(join(OUTPUT, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log('Prepared ' + files.length + ' individually fetched, OGG-validated CC0 gameplay Foley recordings (' +
  manifest.totalBytes + ' bytes). No archive is downloaded or unpacked.');
