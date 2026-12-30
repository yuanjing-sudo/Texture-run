import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

const ROOT = process.cwd();
const OUTPUT = join(ROOT, 'public', 'assets', 'audio', 'ambient');
const BASE = 'https://raw.githubusercontent.com/BrenoBertucci/Terrarium/main/assets/audio/';
const CREDIT_URL = BASE + 'CREDITS.md';
const FILES = [
  'birds.ogg',
  'cave.ogg',
  'cicadas.ogg',
  'crickets.mp3',
  'fire.ogg',
  'forest.ogg',
  'grass.ogg',
  'indoor.ogg',
  'rain.ogg',
  'thunder.ogg',
  'town.ogg',
  'water.ogg',
  'waves.ogg',
  'wind.ogg',
];

const headers = { 'User-Agent': 'TextureRun/1.0 (https://github.com/yuanjing-sudo/Texture-run; CC0 biome ambience)' };
const creditsResponse = await fetch(CREDIT_URL, { headers });
if (!creditsResponse.ok) throw new Error('Ambient source credits unavailable: ' + creditsResponse.status);
const credits = await creditsResponse.text();
if (!/CC0 1\.0/i.test(credits) || !/Every file in this folder/i.test(credits)) {
  throw new Error('Ambient source did not provide the expected CC0 provenance statement.');
}

await mkdir(OUTPUT, { recursive: true });
const manifestFiles = [];
for (const filename of FILES) {
  const response = await fetch(BASE + filename, { headers });
  if (!response.ok) throw new Error('Ambient audio download failed for ' + filename + ': ' + response.status);
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (bytes.length < 4096) throw new Error('Ambient audio file unexpectedly small: ' + filename);
  const destination = join(OUTPUT, filename);
  await mkdir(dirname(destination), { recursive: true });
  await writeFile(destination, bytes);
  manifestFiles.push({
    filename,
    path: 'assets/audio/ambient/' + filename,
    bytes: bytes.length,
    license: 'CC0-1.0',
    source: 'BrenoBertucci/Terrarium CC0 ambient audio collection',
    sourceUrl: 'https://github.com/BrenoBertucci/Terrarium/tree/main/assets/audio',
  });
}
await writeFile(join(OUTPUT, 'SOURCE_CREDITS.md'), credits);
await writeFile(join(OUTPUT, 'manifest.json'), JSON.stringify({
  version: 1,
  license: 'CC0-1.0',
  source: 'CC0 ambient field recordings collected and credited by Breno Bertucci',
  generatedAt: new Date().toISOString(),
  count: manifestFiles.length,
  files: manifestFiles,
}, null, 2) + '\n');
console.log('Prepared ' + manifestFiles.length + ' verified CC0 ambient recordings.');
