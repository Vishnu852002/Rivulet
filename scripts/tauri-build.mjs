import { execSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

const env = { ...process.env };
if (!env.TAURI_SIGNING_PRIVATE_KEY) {
  const keyPath =
    env.TAURI_SIGNING_PRIVATE_KEY_PATH || path.join(os.homedir(), '.tauri', 'rivulet.key');
  if (fs.existsSync(keyPath)) {
    env.TAURI_SIGNING_PRIVATE_KEY = fs.readFileSync(keyPath, 'utf8').trim();
    env.TAURI_SIGNING_PRIVATE_KEY_PATH = keyPath;
    if (env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD === undefined) {
      env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD = '';
    }
    console.log(`Loaded Tauri signing key from ${keyPath}`);
  }
}

function run(cmd) {
  execSync(cmd, { cwd: root, env, stdio: 'inherit' });
}

run('node scripts/sync-version.mjs');
run('npx tauri build');
run('node scripts/generate-latest-json.mjs');
