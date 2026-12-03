const VIDEO_EXTS = ['mp4', 'mkv', 'webm', 'mov', 'avi', 'm4v', 'flv'];
const AUDIO_EXTS = ['mp3', 'm4a', 'flac', 'wav', 'opus', 'aac', 'ogg'];
const IMAGE_EXTS = ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif', 'avif', 'tiff'];
const PDF_EXTS = ['pdf'];

export function getFileExt(filePath = '', fallbackFormat = '') {
  const clean = (filePath || '').split('?')[0].toLowerCase();
  const dot = clean.lastIndexOf('.');
  if (dot !== -1 && dot < clean.length - 1) {
    return clean.slice(dot + 1);
  }
  return (fallbackFormat || '').toLowerCase();
}

export function getFileKind(filePath = '', fallbackFormat = '') {
  const ext = getFileExt(filePath, fallbackFormat);
  if (VIDEO_EXTS.includes(ext)) return 'video';
  if (AUDIO_EXTS.includes(ext)) return 'audio';
  if (IMAGE_EXTS.includes(ext)) return 'image';
  if (PDF_EXTS.includes(ext)) return 'pdf';
  return 'other';
}

/**
 * Returns smart, context-aware "next step" actions for a downloaded file.
 */
export function getHandoffActions(filePath, fallbackFormat = '') {
  if (!filePath) return [];
  const kind = getFileKind(filePath, fallbackFormat);

  if (kind === 'video') {
    return [
      { id: 'compress', icon: 'compress', label: 'Compress', target: 'studio', mode: 'compress', outputFormat: 'mp4' },
      { id: 'trim', icon: 'trim', label: 'Trim', target: 'studio', mode: 'trim' },
      { id: 'mp3', icon: 'mp3', label: 'Extract MP3', target: 'studio', mode: 'convert', outputFormat: 'mp3' },
    ];
  }
  if (kind === 'audio') {
    return [
      { id: 'normalize', icon: 'normalize', label: 'Normalize', target: 'studio', mode: 'normalize' },
      { id: 'trim', icon: 'trim', label: 'Trim', target: 'studio', mode: 'trim' },
      { id: 'convert', icon: 'convert', label: 'Convert', target: 'studio', mode: 'convert', outputFormat: 'mp3' },
    ];
  }
  if (kind === 'image') {
    return [
      { id: 'exif', icon: 'exif', label: 'Strip EXIF', target: 'files', mode: 'exif' },
      { id: 'convert', icon: 'convert', label: 'Convert', target: 'files', mode: 'img-convert' },
      { id: 'ocr', icon: 'ocr', label: 'OCR Text', target: 'files', mode: 'ocr' },
    ];
  }
  if (kind === 'pdf') {
    return [
      { id: 'split', icon: 'split', label: 'Split PDF', target: 'files', mode: 'pdf-split' },
      { id: 'merge', icon: 'merge', label: 'Merge PDF', target: 'files', mode: 'pdf-merge' },
    ];
  }
  return [];
}
