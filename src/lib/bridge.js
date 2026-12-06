import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { getCurrentWebviewWindow } from '@tauri-apps/api/webviewWindow';
import { enable as enableAutostart, disable as disableAutostart, isEnabled as isAutostartEnabled } from '@tauri-apps/plugin-autostart';
import { isPermissionGranted, requestPermission, sendNotification as sendOsNotification } from '@tauri-apps/plugin-notification';
import { check as checkUpdater } from '@tauri-apps/plugin-updater';
import { relaunch } from '@tauri-apps/plugin-process';
import { PDFDocument } from 'pdf-lib';

export function isTauri() {
  return typeof window !== 'undefined' && Boolean(window.__TAURI_INTERNALS__);
}

function safeListen(eventName, cb) {
  let cancelled = false;
  let unlisten = null;
  listen(eventName, (e) => cb(e.payload)).then((u) => {
    if (cancelled) u();
    else unlisten = u;
  });
  return () => {
    cancelled = true;
    if (unlisten) unlisten();
  };
}

export function createTauriBridge() {
  return {
    fetchMetadata: (url, options) => invoke('fetch_metadata', { url, options }),
    startDownload: (options) => invoke('start_download', { options }),
    cancelDownload: (id) => invoke('cancel_download', { id }),
    getDownloadsDir: () => invoke('get_downloads_dir'),
    onDownloadProgress: (cb) => safeListen('ytdlp:download-progress', cb),
    onDownloadComplete: (cb) => safeListen('ytdlp:download-complete', cb),
    onDownloadError: (cb) => safeListen('ytdlp:download-error', cb),

    getEngineStatus: () => invoke('get_engine_status'),
    getYtdlpVersion: () => invoke('get_ytdlp_version'),
    checkForUpdate: () => invoke('check_ytdlp_update'),
    performUpdate: (downloadUrl) => invoke('perform_ytdlp_update', { downloadUrl }),
    getGalleryDlVersion: () => invoke('get_gallerydl_version'),
    checkGalleryDlUpdate: () => invoke('check_gallerydl_update'),
    performGalleryDlUpdate: (downloadUrl) => invoke('perform_gallerydl_update', { downloadUrl }),

    openAuthWindow: (url) => invoke('open_auth_window', { url: url || '' }),

    selectMediaFile: () => invoke('select_media_file'),
    runStudioTask: (options) => invoke('run_studio_task', { options }),
    cancelStudioTask: () => invoke('cancel_studio_task'),
    onStudioProgress: (cb) => safeListen('studio:progress', cb),

    selectMultipleFiles: () => invoke('select_multiple_files'),
    convertImage: (options) => invoke('convert_image', { options }),
    runOcr: (imagePath) => invoke('run_ocr', { imagePath }),
    readExif: (inputPath) => invoke('read_exif', { inputPath }),
    scrubExif: (inputPath, outputDir) => invoke('scrub_exif', { inputPath, outputDir: outputDir || null }),
    getContextMenuStatus: () => invoke('get_context_menu_status'),
    setContextMenu: (enabled) => invoke('set_context_menu', { enabled }),
    getLaunchFile: () => invoke('get_launch_file'),
    imagesToPdf: async (paths, outputDir) => {
      try {
        const pdfDoc = await PDFDocument.create();
        for (const p of paths) {
          const bytes = new Uint8Array(await invoke('read_file_bytes', { path: p }));
          const lower = p.toLowerCase();
          const img = lower.endsWith('.png') ? await pdfDoc.embedPng(bytes) : await pdfDoc.embedJpg(bytes);
          const page = pdfDoc.addPage([img.width, img.height]);
          page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
        }
        const dir = outputDir || (await invoke('get_downloads_dir'));
        const outPath = `${dir}\\images_${Date.now()}.pdf`;
        const outBytes = Array.from(await pdfDoc.save());
        await invoke('write_file_bytes', { path: outPath, bytes: outBytes });
        return { success: true, filePath: outPath };
      } catch (e) {
        return { success: false, error: e.message || String(e) };
      }
    },
    mergePdfs: async (paths, outputDir) => {
      try {
        const merged = await PDFDocument.create();
        for (const p of paths) {
          const bytes = new Uint8Array(await invoke('read_file_bytes', { path: p }));
          const doc = await PDFDocument.load(bytes);
          const pages = await merged.copyPages(doc, doc.getPageIndices());
          pages.forEach(pg => merged.addPage(pg));
        }
        const dir = outputDir || (await invoke('get_downloads_dir'));
        const outPath = `${dir}\\merged_${Date.now()}.pdf`;
        const outBytes = Array.from(await merged.save());
        await invoke('write_file_bytes', { path: outPath, bytes: outBytes });
        return { success: true, filePath: outPath };
      } catch (e) {
        return { success: false, error: e.message || String(e) };
      }
    },
    splitPdf: async (filePath, pageRanges, outputDir) => {
      try {
        const bytes = new Uint8Array(await invoke('read_file_bytes', { path: filePath }));
        const src = await PDFDocument.load(bytes);
        const total = src.getPageCount();
        const indices = [];
        const raw = (pageRanges || '').trim();
        if (!raw || raw.toLowerCase() === 'all') {
          for (let i = 0; i < total; i += 1) indices.push(i);
        } else {
          for (const part of raw.split(',')) {
            const p = part.trim();
            if (!p) continue;
            if (p.includes('-')) {
              const [a, b] = p.split('-').map(n => Number(n.trim()));
              if (!Number.isNaN(a) && !Number.isNaN(b)) {
                const start = Math.max(1, Math.min(a, b));
                const end = Math.min(total, Math.max(a, b));
                for (let i = start; i <= end; i += 1) indices.push(i - 1);
              }
            } else {
              const n = Number(p);
              if (!Number.isNaN(n) && n >= 1 && n <= total) indices.push(n - 1);
            }
          }
        }
        const unique = [...new Set(indices)];
        if (unique.length === 0) return { success: false, error: `No valid pages (PDF has ${total} pages).` };

        const outDoc = await PDFDocument.create();
        const copied = await outDoc.copyPages(src, unique);
        copied.forEach(pg => outDoc.addPage(pg));
        const dir = outputDir || (await invoke('get_downloads_dir'));
        const stem = (filePath.split(/[\\/]/).pop() || 'document').replace(/\.pdf$/i, '');
        const outPath = `${dir}\\${stem}_pages_${Date.now()}.pdf`;
        const outBytes = Array.from(await outDoc.save());
        await invoke('write_file_bytes', { path: outPath, bytes: outBytes });
        return { success: true, filePath: outPath, pageCount: unique.length, totalPages: total };
      } catch (e) {
        return { success: false, error: e.message || String(e) };
      }
    },
    webpageToPdf: (url, outputDir) => invoke('webpage_to_pdf', { url, outputDir: outputDir || null }),
    syncSubscription: (options) => invoke('sync_subscription', { options }),
    startPhoneDrop: (paths) => invoke('start_phone_drop', { paths }),
    stopPhoneDrop: () => invoke('stop_phone_drop'),
    saveFrameGrab: (filePath, bytes, timestampSecs) => invoke('save_frame_grab', { filePath, bytes, timestampSecs }),
    findSidecarSubtitles: (videoPath) => invoke('find_sidecar_subtitles', { videoPath }),
    readTextFile: (path) => invoke('read_text_file', { path }),
    fetchSponsorBlock: (videoId) => invoke('fetch_sponsorblock', { videoId }),
    checkFilesExist: (paths) => invoke('check_files_exist', { paths }),
    getFileSizes: (paths) => invoke('get_file_sizes', { paths }),
    deleteLocalFiles: (paths) => invoke('delete_local_files', { paths }),

    getAppVersion: () => invoke('get_app_version'),
    getBuildInfo: () => invoke('get_build_info'),
    listTasks: () => invoke('list_tasks'),
    cancelTask: (id) => invoke('cancel_task', { id }),
    clearFinishedTasks: () => invoke('clear_finished_tasks'),
    onTaskUpdated: (cb) => safeListen('task:updated', cb),
    setTrayEnabled: (enabled) => invoke('set_tray_enabled', { enabled }),
    getAutostartEnabled: async () => {
      try {
        return await isAutostartEnabled();
      } catch {
        return false;
      }
    },
    setAutostartEnabled: async (enabled) => {
      try {
        if (enabled) await enableAutostart();
        else await disableAutostart();
        return await isAutostartEnabled();
      } catch {
        return false;
      }
    },
    sendNotification: async (title, body) => {
      try {
        let granted = await isPermissionGranted();
        if (!granted) {
          const perm = await requestPermission();
          granted = perm === 'granted';
        }
        if (granted) sendOsNotification({ title, body });
      } catch { /* ignore notification errors */ }
    },
    checkAppUpdate: async () => {
      try {
        const update = await checkUpdater();
        if (update?.available) {
          return {
            success: true,
            available: true,
            version: update.version,
            notes: update.body || '',
          };
        }
        return { success: true, available: false };
      } catch (e) {
        const msg = e?.message || String(e);
        if (msg.toLowerCase().includes('manifest') || msg.includes('404') || msg.toLowerCase().includes('release json')) {
          return { success: true, available: false, noManifest: true };
        }
        return { success: false, available: false, error: msg };
      }
    },
    installAppUpdate: async (onProgress) => {
      try {
        const update = await checkUpdater();
        if (!update?.available) return { success: false, error: 'Already on the latest version' };
        let downloaded = 0;
        let total = 0;
        await update.downloadAndInstall((event) => {
          if (event.event === 'Started') {
            total = event.data?.contentLength || 0;
            onProgress?.({ stage: 'downloading', percent: 0, downloaded: 0, total });
          } else if (event.event === 'Progress') {
            downloaded += event.data?.chunkLength || 0;
            const percent = total > 0 ? Math.min(99, Math.round((downloaded / total) * 100)) : null;
            onProgress?.({ stage: 'downloading', percent, downloaded, total });
          } else if (event.event === 'Finished') {
            onProgress?.({ stage: 'installing', percent: 100, downloaded, total });
          }
        });
        await relaunch();
        return { success: true };
      } catch (e) {
        return { success: false, error: e?.message || String(e) };
      }
    },
    setClipboardWatcher: (enabled) => invoke('set_clipboard_watcher', { enabled }),
    onClipboardUrl: (cb) => safeListen('clipboard:url', cb),
    onAppOpenFile: (cb) => safeListen('app:open-file', cb),
    onTrayPaste: (cb) => safeListen('tray:paste', () => cb()),
    onFileDrop: (cb) => {
      let cancelled = false;
      let unlisten = null;
      getCurrentWebviewWindow().onDragDropEvent((event) => {
        cb(event.payload);
      }).then((u) => {
        if (cancelled) u();
        else unlisten = u;
      });
      return () => {
        cancelled = true;
        if (unlisten) unlisten();
      };
    },
    getCookieSessions: (cookiesFile, cookiesBrowser) => invoke('get_cookie_sessions', {
      cookiesFile: cookiesFile || null,
      cookiesBrowser: cookiesBrowser || null,
    }),
    detectBestBrowser: () => invoke('detect_best_browser'),
    listInstalledBrowsers: () => invoke('list_installed_browsers'),
    listSystemFonts: () => invoke('list_system_fonts'),
    renameOrMoveFile: (srcPath, destPath) => invoke('rename_or_move_file', { srcPath, destPath }),
    saveTextFile: (path, content) => invoke('save_text_file', { path, content }),

    storeGet: (key) => invoke('store_get', { key }),
    storeGetAll: () => invoke('store_get_all'),
    storeSet: (key, value) => invoke('store_set', { key, value }),
    setTitleBarTheme: async () => true,

    selectFolder: () => invoke('select_folder'),
    selectSaveFile: (options) => invoke('select_save_file', { defaultPath: options?.defaultPath || null }),
    selectCookiesFile: () => invoke('select_cookies_file'),

    openPath: (filePath) => invoke('open_path', { filePath }),
    showItemInFolder: (filePath) => invoke('show_item_in_folder', { filePath }),
    openExternal: (url) => invoke('open_external', { url }),
    readClipboard: () => invoke('read_clipboard'),
  };
}
