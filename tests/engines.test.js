const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

async function loadHandoff() {
  const modPath = path.resolve(__dirname, '../src/lib/handoff.js');
  return import(pathToFileURL(modPath).href);
}

test('getFileExt extracts lowercase extensions and ignores query strings', async () => {
  const { getFileExt } = await loadHandoff();
  assert.equal(getFileExt('C:\\Videos\\Clip.MP4'), 'mp4');
  assert.equal(getFileExt('https://example.com/photo.WEBP?token=abc'), 'webp');
  assert.equal(getFileExt('noext', 'FLAC'), 'flac');
  assert.equal(getFileExt(''), '');
});

test('getFileKind classifies media, images, pdfs, and unknown files', async () => {
  const { getFileKind } = await loadHandoff();
  assert.equal(getFileKind('movie.mkv'), 'video');
  assert.equal(getFileKind('track.mp3'), 'audio');
  assert.equal(getFileKind('shot.png'), 'image');
  assert.equal(getFileKind('doc.pdf'), 'pdf');
  assert.equal(getFileKind('archive.zip'), 'other');
  assert.equal(getFileKind('download', 'opus'), 'audio');
});

test('getHandoffActions returns expected studio and file-tool shortcuts', async () => {
  const { getHandoffActions } = await loadHandoff();
  assert.deepEqual(getHandoffActions(''), []);
  assert.deepEqual(getHandoffActions('archive.zip'), []);

  const videoActions = getHandoffActions('clip.mp4').map((a) => a.id);
  assert.deepEqual(videoActions, ['compress', 'trim', 'mp3']);

  const audioActions = getHandoffActions('song.flac').map((a) => a.id);
  assert.deepEqual(audioActions, ['normalize', 'trim', 'convert']);

  const imageActions = getHandoffActions('pic.jpg').map((a) => a.id);
  assert.deepEqual(imageActions, ['exif', 'convert', 'ocr']);

  const pdfActions = getHandoffActions('report.pdf').map((a) => a.id);
  assert.deepEqual(pdfActions, ['split', 'merge']);
});
