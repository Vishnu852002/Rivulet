import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

const pkgPath = path.join(root, 'package.json');
const tauriConfPath = path.join(root, 'src-tauri', 'tauri.conf.json');
const cargoTomlPath = path.join(root, 'src-tauri', 'Cargo.toml');

function git(cmd) {
  try {
    return execSync(cmd, { cwd: root, stdio: ['ignore', 'pipe', 'ignore'] })
      .toString()
      .trim();
  } catch {
    return '';
  }
}

export function resolveBuildMeta() {
  const commit = git('git rev-parse --short HEAD') || 'nogit';
  const envBuild = (process.env.RIVULET_BUILD_NUMBER || process.env.GITHUB_RUN_NUMBER || '').trim();
  if (envBuild) {
    return { buildNumber: envBuild, commit };
  }
  const isShallow = git('git rev-parse --is-shallow-repository') === 'true';
  if (!isShallow) {
    const count = git('git rev-list --count HEAD');
    if (count && /^\d+$/.test(count)) {
      return { buildNumber: count, commit };
    }
  }
  return { buildNumber: commit, commit };
}

function bumpSemver(current, mode) {
  const parts = current.split('.').map((n) => Number.parseInt(n, 10));
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    throw new Error(`Invalid semver in package.json: ${current}`);
  }
  const [maj, min, pat] = parts;
  if (mode === 'major') return `${maj + 1}.0.0`;
  if (mode === 'minor') return `${maj}.${min + 1}.0`;
  if (mode === 'patch') return `${maj}.${min}.${pat + 1}`;
  if (/^\d+\.\d+\.\d+$/.test(mode)) return mode;
  throw new Error(`Unknown version bump argument: ${mode}`);
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  const arg = process.argv[2];
  if (arg) {
    const next = bumpSemver(pkg.version, arg);
    if (next !== pkg.version) {
      pkg.version = next;
      fs.writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8');
      console.log(`Updated package.json version -> ${next}`);
    }
  }

  const version = pkg.version;

  const tauriConf = JSON.parse(fs.readFileSync(tauriConfPath, 'utf8'));
  if (tauriConf.version !== version) {
    tauriConf.version = version;
    fs.writeFileSync(tauriConfPath, `${JSON.stringify(tauriConf, null, 2)}\n`, 'utf8');
    console.log(`Synced tauri.conf.json -> ${version}`);
  }

  const cargoRaw = fs.readFileSync(cargoTomlPath, 'utf8');
  const cargoNext = cargoRaw.replace(
    /(\[package\][\s\S]*?^version\s*=\s*")[^"]+(")/m,
    `$1${version}$2`,
  );
  if (cargoNext !== cargoRaw) {
    fs.writeFileSync(cargoTomlPath, cargoNext, 'utf8');
    console.log(`Synced Cargo.toml -> ${version}`);
  }

  const { buildNumber, commit } = resolveBuildMeta();
  console.log(`Rivulet version: v${version} (build ${buildNumber}, ${commit})`);
}
