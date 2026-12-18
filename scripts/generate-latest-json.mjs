import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const version = pkg.version;

const exeName = `Rivulet_${version}_x64-setup.exe`;
const candidateDirs = [
  path.join(root, 'target', 'release', 'bundle', 'nsis'),
  path.join(root, 'src-tauri', 'target', 'release', 'bundle', 'nsis'),
];
const nsisDir = candidateDirs.find((dir) => fs.existsSync(path.join(dir, `${exeName}.sig`)));

if (!nsisDir) {
  console.error(`Updater signature not found for ${exeName} in:\n- ${candidateDirs.join('\n- ')}`);
  process.exit(1);
}

const sigPath = path.join(nsisDir, `${exeName}.sig`);

const signature = fs.readFileSync(sigPath, 'utf8').trim();
const manifest = {
  version,
  notes: `Rivulet v${version}`,
  pub_date: new Date().toISOString(),
  platforms: {
    'windows-x86_64': {
      signature,
      url: `https://github.com/Vishnu852002/Rivulet/releases/download/v${version}/${exeName}`,
    },
  },
};

const outPath = path.join(nsisDir, 'latest.json');
fs.writeFileSync(outPath, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
console.log(`Generated updater manifest: ${outPath}`);
