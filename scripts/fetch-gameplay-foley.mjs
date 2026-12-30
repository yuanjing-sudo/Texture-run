import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const OUTPUT = join(process.cwd(), 'public', 'audio', 'kenney');
const SOURCE_URL = 'https://kenney.nl/media/pages/assets/impact-sounds/87b4ddecda-1677589768/kenney_impact-sounds.zip';
const USER_AGENT = 'TextureRun/1.0 (https://github.com/yuanjing-sudo/Texture-run; CC0 gameplay Foley)';
const ALLOWED = [
  /^Audio\/footstep_(carpet|concrete|grass|snow|wood)_\d{3}\.ogg$/i,
  /^Audio\/impact(Soft|Glass|Metal|Wood|Tin|Mining|Generic|Bell)_(light|medium|heavy)_\d{3}\.ogg$/i,
  /^Audio\/impactMining_\d{3}\.ogg$/i,
];

const temp = await mkdtemp(join(tmpdir(), 'texture-run-audio-'));
const archive = join(temp, 'kenney-impact-sounds.zip');
try {
  const response = await fetch(SOURCE_URL, { headers: { 'User-Agent': USER_AGENT } });
  if (!response.ok) throw new Error('Kenney Impact Sounds download failed: HTTP ' + response.status);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length < 100_000 || bytes[0] !== 0x50 || bytes[1] !== 0x4b) {
    throw new Error('Kenney archive failed ZIP signature/size validation.');
  }
  await writeFile(archive, bytes);

  const entries = execFileSync('unzip', ['-Z1', archive], { encoding: 'utf8' })
    .split(/\r?\n/).filter(Boolean);
  const licensePath = entries.find((entry) => /(^|\/)License\.txt$/i.test(entry));
  if (!licensePath) throw new Error('Original Kenney License.txt is missing from the archive.');
  const license = execFileSync('unzip', ['-p', archive, licensePath], { encoding: 'utf8' });
  if (!/creative commons zero|\bCC0\b/i.test(license)) {
    throw new Error('Kenney source archive did not verify as CC0.');
  }

  const selected = entries.filter((entry) => ALLOWED.some((pattern) => pattern.test(entry)));
  if (selected.length < 70) {
    throw new Error('Only ' + selected.length + ' safe gameplay Foley files matched; expected at least 70.');
  }

  await mkdir(OUTPUT, { recursive: true });
  await writeFile(join(OUTPUT, 'LICENSE.txt'), license);
  const files = [];
  for (const entry of selected) {
    const filename = entry.split('/').pop();
    const data = execFileSync('unzip', ['-p', archive, entry], { maxBuffer: 2 * 1024 * 1024 });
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
      license: 'CC0-1.0',
    });
  }

  const manifest = {
    version: 2,
    source: 'Official Kenney Impact Sounds 1.0 archive; only whitelisted non-combat footsteps and generic material impacts are extracted.',
    sourceUrl: 'https://kenney.nl/assets/impact-sounds',
    license: 'CC0-1.0',
    count: files.length,
    totalBytes: files.reduce((sum, file) => sum + file.bytes, 0),
    files,
  };
  await writeFile(join(OUTPUT, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log('Prepared ' + files.length + ' verified CC0 gameplay Foley recordings (' +
    manifest.totalBytes + ' bytes); excluded all non-whitelisted archive content.');
} finally {
  await rm(temp, { recursive: true, force: true });
}
