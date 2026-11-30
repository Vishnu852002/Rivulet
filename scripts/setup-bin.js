/**
 * setup-bin.js — Downloads yt-dlp.exe, ffmpeg.exe, gallery-dl.exe, aria2c.exe, and spotdl.exe into bin/
 * Run with: node scripts/setup-bin.js
 */
const https = require('https');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const BIN_DIR = path.join(__dirname, '..', 'bin');

function follow(url) {
  return new Promise((resolve, reject) => {
    const proto = url.startsWith('https') ? https : http;
    proto.get(url, { headers: { 'User-Agent': 'Rivulet-Setup' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        return follow(res.headers.location).then(resolve).catch(reject);
      }
      if (res.statusCode !== 200) {
        return reject(new Error(`HTTP ${res.statusCode} for ${url}`));
      }
      resolve(res);
    }).on('error', reject);
  });
}

function fetchJson(url) {
  return new Promise(async (resolve, reject) => {
    try {
      const res = await follow(url);
      let body = '';
      res.on('data', (c) => { body += c; });
      res.on('end', () => {
        try { resolve(JSON.parse(body)); } catch (e) { reject(e); }
      });
    } catch (e) {
      reject(e);
    }
  });
}

function download(url, dest) {
  return new Promise(async (resolve, reject) => {
    console.log(`  Downloading: ${url}`);
    const stream = fs.createWriteStream(dest);
    try {
      const res = await follow(url);
      const total = parseInt(res.headers['content-length'], 10) || 0;
      let downloaded = 0;
      res.on('data', (chunk) => {
        downloaded += chunk.length;
        if (total) {
          const pct = ((downloaded / total) * 100).toFixed(1);
          process.stdout.write(`\r  Progress: ${pct}% (${(downloaded / 1024 / 1024).toFixed(1)} MB)`);
        }
      });
      res.pipe(stream);
      stream.on('finish', () => {
        console.log('\n  ✓ Done');
        stream.close(resolve);
      });
    } catch (e) {
      fs.unlink(dest, () => {});
      reject(e);
    }
  });
}

function extractFromZip(zipPath, entryName, outPath) {
  execSync(
    `powershell -Command "Add-Type -AssemblyName System.IO.Compression.FileSystem; ` +
    `$zip = [System.IO.Compression.ZipFile]::OpenRead('${zipPath.replace(/\\/g, '\\\\')}'); ` +
    `$entry = $zip.Entries | Where-Object { $_.Name -eq '${entryName}' } | Select-Object -First 1; ` +
    `[System.IO.Compression.ZipFileExtensions]::ExtractToFile($entry, '${outPath.replace(/\\/g, '\\\\')}', $true); ` +
    `$zip.Dispose()"`,
    { stdio: 'inherit' }
  );
}

async function main() {
  console.log('\n💧 Rivulet — All-in-One Binary Setup\n');
  if (!fs.existsSync(BIN_DIR)) fs.mkdirSync(BIN_DIR, { recursive: true });

  // 1. yt-dlp
  const ytdlpPath = path.join(BIN_DIR, 'yt-dlp.exe');
  if (fs.existsSync(ytdlpPath)) {
    console.log('✓ yt-dlp.exe already exists, skipping.');
  } else {
    console.log('⬇ Downloading yt-dlp.exe...');
    await download('https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe', ytdlpPath);
  }

  // 2. ffmpeg
  const ffmpegPath = path.join(BIN_DIR, 'ffmpeg.exe');
  if (fs.existsSync(ffmpegPath)) {
    console.log('✓ ffmpeg.exe already exists, skipping.');
  } else {
    console.log('⬇ Downloading ffmpeg.exe...');
    const zipPath = path.join(BIN_DIR, 'ffmpeg-temp.zip');
    await download('https://www.gyan.dev/ffmpeg/builds/ffmpeg-release-essentials.zip', zipPath);
    extractFromZip(zipPath, 'ffmpeg.exe', ffmpegPath);
    try { fs.unlinkSync(zipPath); } catch {}
  }

  // 3. gallery-dl
  const gdlPath = path.join(BIN_DIR, 'gallery-dl.exe');
  if (fs.existsSync(gdlPath)) {
    console.log('✓ gallery-dl.exe already exists, skipping.');
  } else {
    console.log('⬇ Downloading gallery-dl.exe...');
    await download('https://github.com/gdl-org/builds/releases/latest/download/gallery-dl_windows.exe', gdlPath);
  }

  // 4. aria2c
  const ariaPath = path.join(BIN_DIR, 'aria2c.exe');
  if (fs.existsSync(ariaPath)) {
    console.log('✓ aria2c.exe already exists, skipping.');
  } else {
    console.log('⬇ Downloading aria2c.exe...');
    const rel = await fetchJson('https://api.github.com/repos/aria2/aria2/releases/latest');
    const asset = (rel.assets || []).find(a => /win-64bit.*\.zip$/i.test(a.name));
    if (!asset) throw new Error('Could not find aria2 win-64bit zip asset');
    const zipPath = path.join(BIN_DIR, 'aria2-temp.zip');
    await download(asset.browser_download_url, zipPath);
    extractFromZip(zipPath, 'aria2c.exe', ariaPath);
    try { fs.unlinkSync(zipPath); } catch {}
  }

  // 5. spotdl
  const spotdlPath = path.join(BIN_DIR, 'spotdl.exe');
  if (fs.existsSync(spotdlPath)) {
    console.log('✓ spotdl.exe already exists, skipping.');
  } else {
    console.log('⬇ Downloading spotdl.exe...');
    const rel = await fetchJson('https://api.github.com/repos/spotDL/spotify-downloader/releases/latest');
    const asset = (rel.assets || []).find(a => /win32\.exe$/i.test(a.name) || /\.exe$/i.test(a.name));
    if (!asset) throw new Error('Could not find spotdl .exe asset');
    await download(asset.browser_download_url, spotdlPath);
  }

  console.log('\n🎉 Setup complete! All 5 binaries are ready in bin/\n');
}

main().catch(err => {
  console.error('Setup failed:', err.message);
  process.exit(1);
});
