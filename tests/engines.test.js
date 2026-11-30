const test = require('node:test');
const assert = require('node:assert/strict');
const engines = require('../electron/engines');
const ytdlp = require('../electron/ytdlp');

test('fetchMetadata routes Spotify links to spotdl', async () => {
  const res = await engines.fetchMetadata('https://open.spotify.com/track/4cOdK2wGLETKBW3PvgPWqT');
  assert.equal(res.engine, 'spotdl');
  assert.equal(res.type, 'audio-track');
});

test('fetchMetadata routes direct .zip and magnet links to aria2c', async () => {
  const zipRes = await engines.fetchMetadata('https://example.com/archive/build-v1.1.zip');
  assert.equal(zipRes.engine, 'aria2c');
  assert.equal(zipRes.type, 'file');
  assert.equal(zipRes.title, 'build-v1.1.zip');

  const magRes = await engines.fetchMetadata('magnet:?xt=urn:btih:123456&dn=Ubuntu+ISO');
  assert.equal(magRes.engine, 'aria2c');
  assert.equal(magRes.title, 'Ubuntu ISO');
});

test('getEngineStatus reports all 5 local binaries', () => {
  const status = engines.getEngineStatus();
  assert.equal(status.ytdlp, true);
  assert.equal(status.ffmpeg, true);
  assert.equal(status.galleryDl, true);
  assert.equal(status.aria2c, true);
  assert.equal(status.spotdl, true);
});

test('ytdlp paths point to bin/ in non-packaged test env', () => {
  assert.match(ytdlp.getYtdlpPath(), /bin[\\/]yt-dlp\.exe$/);
  assert.match(ytdlp.getFfmpegPath(), /bin[\\/]ffmpeg\.exe$/);
});
