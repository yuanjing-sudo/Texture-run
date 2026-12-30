import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

const ROOT = process.cwd();
const OUTPUT = join(ROOT, 'public', 'assets', 'audio', 'kenney');
const SOURCE_REPO = 'GeorgeQLe/assets-sfx-ui';
const SOURCE_BRANCH = 'main';
const API_TREE = 'https://api.github.com/repos/' + SOURCE_REPO + '/git/trees/' + SOURCE_BRANCH + '?recursive=1';
const RAW_ROOT = 'https://raw.githubusercontent.com/' + SOURCE_REPO + '/' + SOURCE_BRANCH + '/';
const USER_AGENT = 'TextureRun/1.0 (https://github.com/yuanjing-sudo/Texture-run; CC0 UI audio preparation)';
const PACKS = [
  {
    id: 'interface-sounds',
    name: 'Kenney Interface Sounds',
    sourceUrl: 'https://kenney.nl/assets/interface-sounds',
    licensePath: 'LICENSES/kenney-interface-sounds-license.txt',
    minFiles: 80,
  },
  {
    id: 'ui-audio',
    name: 'Kenney UI Audio',
    sourceUrl: 'https://kenney.nl/assets/ui-audio',
    licensePath: 'LICENSES/kenney-ui-audio-license.txt',
    minFiles: 40,
  },
];

async function fetchChecked(url) {
  const response = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/vnd.github+json' },
  });
  if (!response.ok) throw new Error('Asset request failed (' + response.status + '): ' + url);
  return response;
}

function category(filename) {
  const name = filename.toLowerCase();
  if (/click|hover|rollover|select|switch|toggle|button/.test(name)) return 'interface';
  if (/confirm|success|complete|unlock|win|achievement|coin|pickup/.test(name)) return 'reward';
  if (/back|close|cancel|deny|error|fail/.test(name)) return 'navigation';
  if (/open|menu|notification|alert|bong|blip/.test(name)) return 'feedback';
  return 'misc';
}

const treeResponse = await fetchChecked(API_TREE);
const tree = await treeResponse.json();
if (!Array.isArray(tree.tree)) throw new Error('UI audio source tree was not returned.');
await mkdir(OUTPUT, { recursive: true });

const files = [];
for (const pack of PACKS) {
  const sourcePrefix = 'assets/kenney/' + pack.id + '/Audio/';
  const sourceFiles = tree.tree.filter((entry) =>
    entry.type === 'blob' &&
    entry.path.startsWith(sourcePrefix) &&
    /\.(ogg|wav|mp3)$/i.test(entry.path)
  );
  if (sourceFiles.length < pack.minFiles) {
    throw new Error(pack.name + ' returned only ' + sourceFiles.length + ' sound files.');
  }

  const licenseResponse = await fetchChecked(RAW_ROOT + pack.licensePath);
  const licenseText = await licenseResponse.text();
  if (!/creative commons zero|cc0/i.test(licenseText)) {
    throw new Error('Original CC0 license verification failed for ' + pack.name);
  }

  const destination = join(OUTPUT, pack.id);
  await mkdir(destination, { recursive: true });
  await writeFile(join(destination, 'LICENSE.txt'), licenseText);

  let cursor = 0;
  const worker = async () => {
    while (true) {
      const index = cursor++;
      if (index >= sourceFiles.length) return;
      const source = sourceFiles[index];
      const filename = source.path.split('/').pop();
      const response = await fetchChecked(RAW_ROOT + source.path);
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (bytes.length < 512) throw new Error('Audio file unexpectedly small: ' + source.path);
      await writeFile(join(destination, filename), bytes);
      files.push({
        id: pack.id + '/' + filename,
        pack: pack.id,
        name: filename.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '),
        filename,
        category: category(filename),
        path: 'assets/audio/kenney/' + pack.id + '/' + filename,
        bytes: bytes.length,
        source: pack.name,
        sourceUrl: pack.sourceUrl,
        license: 'CC0-1.0',
      });
    }
  };
  await Promise.all(Array.from({ length: Math.min(8, sourceFiles.length) }, () => worker()));
  console.log('Prepared ' + sourceFiles.length + ' recorded CC0 UI sounds from ' + pack.name);
}

const manifest = {
  version: 1,
  source: 'Kenney official Interface Sounds and UI Audio packs, mirrored as source files by GeorgeQLe/assets-sfx-ui',
  sourceRepository: 'https://github.com/' + SOURCE_REPO,
  license: 'CC0-1.0',
  generatedAt: new Date().toISOString(),
  count: files.length,
  totalBytes: files.reduce((sum, file) => sum + file.bytes, 0),
  files,
};
await writeFile(join(OUTPUT, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n');
console.log('Prepared ' + files.length + ' recorded CC0 UI audio assets.');
