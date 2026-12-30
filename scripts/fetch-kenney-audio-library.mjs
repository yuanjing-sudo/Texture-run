import { cp, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { join, relative } from 'node:path';
import { tmpdir } from 'node:os';

const execFileAsync = promisify(execFile);
const ROOT = process.cwd();
const OUTPUT = join(ROOT, 'public', 'assets', 'audio', 'kenney');
const USER_AGENT = 'TextureRun/1.0 (https://github.com/yuanjing-sudo/Texture-run; CC0 game audio preparation)';
const PACKS = [
  {
    id: 'impact-sounds',
    name: 'Kenney Impact Sounds',
    url: 'https://kenney.nl/media/pages/assets/impact-sounds/87b4ddecda-1677589768/kenney_impact-sounds.zip',
    minimum: 100,
  },
  {
    id: 'interface-sounds',
    name: 'Kenney Interface Sounds',
    url: 'https://kenney.nl/media/pages/assets/interface-sounds/fa43c1dd4d-1677589452/kenney_interface-sounds.zip',
    minimum: 80,
  },
  {
    id: 'ui-audio',
    name: 'Kenney UI Audio',
    url: 'https://kenney.nl/media/pages/assets/ui-audio/490d233f68-1677590494/kenney_ui-audio.zip',
    minimum: 40,
  },
];

async function walk(dir) {
  const result = [];
  for (const item of await readdir(dir, { withFileTypes: true })) {
    const full = join(dir, item.name);
    if (item.isDirectory()) result.push(...await walk(full));
    else result.push(full);
  }
  return result;
}

function category(filename) {
  const name = filename.toLowerCase();
  if (/footstep|step|walk|run|grass|carpet|snow|sand|gravel/.test(name)) return 'footsteps';
  if (/impact|hit|thud|crash|break|smash|pop|splash|drop/.test(name)) return 'impact';
  if (/click|hover|rollover|select|switch|toggle|button/.test(name)) return 'interface';
  if (/confirm|success|complete|unlock|win|achievement|coin|pickup/.test(name)) return 'reward';
  if (/back|close|cancel|deny|error|fail/.test(name)) return 'navigation';
  return 'misc';
}

const work = await mkdtemp(join(tmpdir(), 'texture-run-kenney-audio-'));
try {
  await mkdir(OUTPUT, { recursive: true });
  const files = [];
  for (const pack of PACKS) {
    const zipPath = join(work, pack.id + '.zip');
    const extractPath = join(work, pack.id);
    const response = await fetch(pack.url, { headers: { 'User-Agent': USER_AGENT } });
    if (!response.ok) throw new Error(pack.name + ' download failed: ' + response.status);
    await writeFile(zipPath, new Uint8Array(await response.arrayBuffer()));
    await mkdir(extractPath, { recursive: true });
    await execFileAsync('unzip', ['-q', zipPath, '-d', extractPath]);

    const extracted = await walk(extractPath);
    const licensePath = extracted.find((path) => /(^|[/\\])license\.txt$/i.test(path));
    if (!licensePath) throw new Error('No original license file found in ' + pack.name);
    const licenseText = await readFile(licensePath, 'utf8');
    if (!/creative commons zero|cc0|public domain/i.test(licenseText)) {
      throw new Error('License verification failed for ' + pack.name);
    }

    const audioFiles = extracted.filter((path) => /\.(ogg|wav|mp3)$/i.test(path));
    if (audioFiles.length < pack.minimum) {
      throw new Error(pack.name + ' returned only ' + audioFiles.length + ' audio files.');
    }
    const destination = join(OUTPUT, pack.id);
    await mkdir(destination, { recursive: true });
    await cp(licensePath, join(destination, 'LICENSE.txt'));

    for (const sourcePath of audioFiles) {
      const filename = sourcePath.split(/[\\/]/).pop();
      const target = join(destination, filename);
      await cp(sourcePath, target);
      const bytes = (await readFile(target)).byteLength;
      files.push({
        id: pack.id + '/' + filename,
        pack: pack.id,
        name: filename.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '),
        filename,
        category: category(filename),
        path: 'assets/audio/kenney/' + pack.id + '/' + filename,
        bytes,
        source: pack.name,
        sourceUrl: 'https://kenney.nl/assets/' + pack.id,
        license: 'CC0-1.0',
      });
    }
    console.log('Prepared ' + audioFiles.length + ' recorded CC0 sounds from ' + pack.name);
  }

  const manifest = {
    version: 1,
    source: 'Kenney.nl official audio packs',
    license: 'CC0-1.0',
    generatedAt: new Date().toISOString(),
    count: files.length,
    totalBytes: files.reduce((sum, file) => sum + file.bytes, 0),
    files,
  };
  await writeFile(join(OUTPUT, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
  console.log('Prepared ' + files.length + ' recorded CC0 game audio assets.');
} finally {
  await rm(work, { recursive: true, force: true });
}
