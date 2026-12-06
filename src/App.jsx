import React, { useState, useEffect, useCallback, useRef } from 'react';
import { DownloadCloud, List, History as HistoryIcon, Settings as SettingsIcon, Search, Clapperboard, FileText, Minus, Square, X, PlayCircle, Smartphone, Menu, Palette, Star } from 'lucide-react';
import StaggeredMenu from './components/reactbits/StaggeredMenu';
import AboutModal from './components/AboutModal';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { Toaster, toast } from 'sonner';
import 'sonner/dist/styles.css';
import 'glisse/styles.css';
import { Glass, SegmentedControl } from 'glisse';
import { motion, AnimatePresence, MotionConfig } from 'motion/react';
import CommandPalette from './components/CommandPalette';
import ChangelogModal from './components/ChangelogModal';
import SetupWizardModal from './components/SetupWizardModal';
import SoftAurora from './components/reactbits/SoftAurora';
import GradualBlur from './components/reactbits/GradualBlur';
import MediaStudio from './pages/MediaStudio';
import MediaPlayer from './pages/MediaPlayer';
import FileTools from './pages/FileTools';
import PhoneDropModal from './components/PhoneDropModal';
import { isTauri, createTauriBridge } from './lib/bridge';
import { getHandoffActions } from './lib/handoff';
import Downloader from './pages/Downloader';
import Queue from './pages/Queue';
import History from './pages/History';
import Settings from './pages/Settings';
import Appearance, { APPEARANCE_PRESETS } from './pages/Appearance';
import Silk from './components/Silk';
import DarkVeil from './components/DarkVeil';
import Threads from './components/Threads';
import Grainient from './components/Grainient';

if (isTauri()) {
  window.electronAPI = createTauriBridge();
} else if (!window.electronAPI) {
  window.electronAPI = {
    fetchMetadata: async () => ({ success: false, error: 'Running in browser — Electron API not available' }),
    startDownload: async () => ({ success: false, error: 'Not in Electron' }),
    cancelDownload: async () => false,
    onDownloadProgress: () => () => {},
    onDownloadComplete: () => () => {},
    onDownloadError: () => () => {},
    getEngineStatus: async () => ({ ytdlp: true, ffmpeg: true, galleryDl: true, aria2c: true, spotdl: true }),
    getYtdlpVersion: async () => ({ success: true, version: 'Browser Mock' }),
    getGalleryDlVersion: async () => ({ success: true, version: 'Browser Mock' }),
    checkGalleryDlUpdate: async () => ({ success: false, error: 'Not in Desktop' }),
    performGalleryDlUpdate: async () => ({ success: false }),
    openAuthWindow: async () => ({ success: false }),
    selectMediaFile: async () => null,
    runStudioTask: async () => ({ success: false }),
    cancelStudioTask: async () => false,
    onStudioProgress: () => () => {},
    getAppVersion: async () => (typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '2.1.1'),
    getBuildInfo: async () => ({
      version: typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '2.1.1',
      build: typeof __BUILD_NUMBER__ !== 'undefined' ? __BUILD_NUMBER__ : '0',
    }),
    listTasks: async () => [],
    cancelTask: async () => false,
    clearFinishedTasks: async () => 0,
    onTaskUpdated: () => () => {},
    setTrayEnabled: async () => true,
    setClipboardWatcher: async () => true,
    onClipboardUrl: () => () => {},
    getCookieSessions: async () => ({ hasFile: false, instagram: false, youtube: false, x: false, tiktok: false, reddit: false, browser: { name: 'none', installed: false, readable: false, locked: false } }),
    selectMultipleFiles: async () => [],
    convertImage: async () => ({ success: false }),
    imagesToPdf: async () => ({ success: false }),
    mergePdfs: async () => ({ success: false }),
    webpageToPdf: async () => ({ success: false }),
    checkForUpdate: async () => ({ success: false, error: 'Not in Electron' }),
    performUpdate: async () => ({ success: false }),
    storeGet: async (key) => {
      try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
    },
    storeSet: async (key, value) => {
      localStorage.setItem(key, JSON.stringify(value));
    },
    setTitleBarTheme: async () => true,
    selectFolder: async () => null,
    selectSaveFile: async () => null,
    selectCookiesFile: async () => null,
    openPath: async () => {},
    showItemInFolder: async () => {},
    openExternal: async (url) => window.open(url, '_blank'),
    readClipboard: async () => { try { return await navigator.clipboard.readText(); } catch { return ''; } },
  };
}

const ACCENT_PRESETS = {
  cyan:    { accent: '#38bdf8', strong: '#0ea5e9', soft: 'rgba(56, 189, 248, 0.12)',  border: 'rgba(56, 189, 248, 0.35)',  c1: '#0284c7', c2: '#38bdf8' },
  emerald: { accent: '#34d399', strong: '#10b981', soft: 'rgba(52, 211, 153, 0.12)',  border: 'rgba(52, 211, 153, 0.35)',  c1: '#059669', c2: '#34d399' },
  violet:  { accent: '#a78bfa', strong: '#8b5cf6', soft: 'rgba(167, 139, 250, 0.12)', border: 'rgba(167, 139, 250, 0.35)', c1: '#7c3aed', c2: '#a78bfa' },
  amber:   { accent: '#fbbf24', strong: '#f59e0b', soft: 'rgba(251, 191, 36, 0.12)',  border: 'rgba(251, 191, 36, 0.35)',  c1: '#d97706', c2: '#fbbf24' },
  rose:    { accent: '#fb7185', strong: '#f43f5e', soft: 'rgba(251, 113, 133, 0.12)', border: 'rgba(251, 113, 133, 0.35)', c1: '#e11d48', c2: '#fb7185' },
  crimson: { accent: '#ef4444', strong: '#dc2626', soft: 'rgba(239, 68, 68, 0.12)',   border: 'rgba(239, 68, 68, 0.35)',   c1: '#991b1b', c2: '#ef4444' },
  indigo:  { accent: '#818cf8', strong: '#6366f1', soft: 'rgba(129, 140, 248, 0.12)', border: 'rgba(129, 140, 248, 0.35)', c1: '#4338ca', c2: '#818cf8' },
  mint:    { accent: '#2dd4bf', strong: '#14b8a6', soft: 'rgba(45, 212, 191, 0.12)',  border: 'rgba(45, 212, 191, 0.35)',  c1: '#0f766e', c2: '#2dd4bf' },
};

function applyAccentCss(name) {
  const p = ACCENT_PRESETS[name] || ACCENT_PRESETS.cyan;
  const root = document.documentElement;
  root.style.setProperty('--accent', p.accent);
  root.style.setProperty('--accent-strong', p.strong);
  root.style.setProperty('--accent-soft', p.soft);
  root.style.setProperty('--accent-border', p.border);
}

const DEFAULT_APPEARANCE = APPEARANCE_PRESETS[0].config;

function applyAppearanceCss(cfg) {
  const c = { ...DEFAULT_APPEARANCE, ...(cfg || {}) };
  applyAccentCss(c.accentColor);
  const root = document.documentElement;

  const surfaces = {
    slate: { base: '#0c0d10', elevated: '#13151a', surface: '#181b22', input: '#14161c', text: '#f1f5f9', sec: '#94a3b8', muted: '#64748b', light: false },
    oled:  { base: '#000000', elevated: '#09090b', surface: '#101014', input: '#0c0c0f', text: '#f8fafc', sec: '#94a3b8', muted: '#64748b', light: false },
    mocha: { base: '#141110', elevated: '#1c1816', surface: '#231e1b', input: '#1a1614', text: '#f5efe6', sec: '#b8aba0', muted: '#85776c', light: false },
    light: { base: '#f4f6fa', elevated: '#ffffff', surface: '#eef1f6', input: '#ffffff', text: '#0f172a', sec: '#475569', muted: '#64748b', light: true },
  };
  const s = surfaces[c.surfacePalette] || surfaces.slate;
  root.classList.toggle('light-mode', s.light);
  document.body.classList.toggle('light-mode', s.light);
  root.style.setProperty('--bg-base', s.base);
  root.style.setProperty('--bg-elevated', s.elevated);
  root.style.setProperty('--bg-surface', s.surface);
  root.style.setProperty('--bg-input', s.input);
  root.style.setProperty('--text-primary', s.text);
  root.style.setProperty('--text-secondary', s.sec);
  root.style.setProperty('--text-muted', s.muted);

  const fontMap = {
    geist: "'Geist Variable', 'Segoe UI Variable', 'Segoe UI', -apple-system, BlinkMacSystemFont, sans-serif",
    mono: "'Geist Mono Variable', ui-monospace, SFMono-Regular, Menlo, monospace",
  };
  root.style.setProperty('--font', fontMap[c.fontStyle] || `'${c.fontStyle}', 'Segoe UI', sans-serif`);

  const numericSize = parseInt(c.fontSize, 10);
  root.style.fontSize = Number.isFinite(numericSize) ? `${numericSize}px` : '14px';

  root.dataset.cardFeel = c.cardFeel || 'glass';
  if (c.cardFeel === 'outline') {
    root.style.setProperty('--border', s.light ? 'rgba(15, 23, 42, 0.16)' : 'rgba(255, 255, 255, 0.16)');
    root.style.setProperty('--border-strong', s.light ? 'rgba(15, 23, 42, 0.28)' : 'rgba(255, 255, 255, 0.28)');
  } else {
    root.style.setProperty('--border', s.light ? 'rgba(15, 23, 42, 0.08)' : 'rgba(255, 255, 255, 0.08)');
    root.style.setProperty('--border-strong', s.light ? 'rgba(15, 23, 42, 0.14)' : 'rgba(255, 255, 255, 0.14)');
  }
}

const NAV_ITEMS = [
  { id: 'downloader', label: 'Download', icon: DownloadCloud },
  { id: 'studio', label: 'Studio', icon: Clapperboard },
  { id: 'files', label: 'Files', icon: FileText },
  { id: 'history', label: 'History', icon: HistoryIcon },
];

class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }
  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || 'Unexpected UI error' };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="friendly-error" style={{ margin: 24 }}>
          <div style={{ fontSize: 15, fontWeight: 650, marginBottom: 6 }}>Something went wrong</div>
          <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 12 }}>{this.state.message}</div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => this.setState({ hasError: false, message: '' })}>
            Reset View
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const [activeTab, setActiveTab] = useState('downloader');
  const [theme, setTheme] = useState('dark');
  const [accentColor, setAccentColor] = useState('cyan');
  const [appearance, setAppearance] = useState(DEFAULT_APPEARANCE);
  const [proMode, setProMode] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [queue, setQueue] = useState([]);
  const [history, setHistory] = useState([]);
  const [downloadFolder, setDownloadFolder] = useState('');
  const [speedLimit, setSpeedLimit] = useState('');
  const [cookiesBrowser, setCookiesBrowser] = useState('none');
  const [cookiesFile, setCookiesFile] = useState('');
  const [speedUnit, setSpeedUnit] = useState('MBs');
  const [updateAvailable, setUpdateAvailable] = useState(false);
  const [prefillUrl, setPrefillUrl] = useState('');
  const [cmdOpen, setCmdOpen] = useState(false);
  const [maxConcurrent, setMaxConcurrent] = useState(1);
  const [minimizeToTray, setMinimizeToTray] = useState(false);
  const [powerMode, setPowerMode] = useState('auto');
  const [systemRamPercent, setSystemRamPercent] = useState(0);
  const [isWindowActive, setIsWindowActive] = useState(() => !document.hidden && document.hasFocus());
  const [launchAtStartup, setLaunchAtStartup] = useState(false);
  const [clipboardWatcher, setClipboardWatcher] = useState(true);
  const [miniDropZone, setMiniDropZone] = useState(false);
  const [smartFolders, setSmartFolders] = useState(true);
  const [autoUpdateEngines, setAutoUpdateEngines] = useState(true);
  const [appUpdateInfo, setAppUpdateInfo] = useState(null);
  const [appUpdateProgress, setAppUpdateProgress] = useState(null);
  const [backgroundTasks, setBackgroundTasks] = useState([]);
  const pendingClipRef = useRef(null);
  const [externalStudioFile, setExternalStudioFile] = useState(null);
  const [externalPlayerFile, setExternalPlayerFile] = useState(null);
  const [phoneDropOpen, setPhoneDropOpen] = useState(false);
  const [phoneDropPaths, setPhoneDropPaths] = useState([]);
  const [externalFiles, setExternalFiles] = useState(null);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [changelogOpen, setChangelogOpen] = useState(false);
  const [setupOpen, setSetupOpen] = useState(false);
  const [appVersion, setAppVersion] = useState(typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '2.1.1');
  const [buildNumber, setBuildNumber] = useState(typeof __BUILD_NUMBER__ !== 'undefined' ? __BUILD_NUMBER__ : '0');
  const [navMinimized, setNavMinimized] = useState(false);
  const lastScrollTopRef = useRef(0);

  const routeExternalFiles = useCallback((paths) => {
    const list = (Array.isArray(paths) ? paths : [paths]).filter(Boolean);
    if (list.length === 0) return;
    const lower = list[0].toLowerCase();
    const isDocOrImg = /\.(png|jpg|jpeg|webp|bmp|gif|tiff|ico|pdf)$/.test(lower);
    const isMedia = /\.(mp4|mkv|mov|webm|avi|mp3|wav|flac|m4a|aac|ogg)$/.test(lower);

    if (activeTab === 'files') {
      if (!isDocOrImg) {
        toast.error('Files & Docs only accepts images (PNG, JPG, WebP) and PDFs.');
        return;
      }
      setExternalFiles(list);
    } else if (activeTab === 'studio') {
      if (!isMedia) {
        toast.error('Media Studio only accepts video or audio files.');
        return;
      }
      setExternalStudioFile(list[0]);
    } else if (activeTab === 'player') {
      if (!isMedia && !isDocOrImg) {
        toast.error('Media Player only accepts video, audio, or image files.');
        return;
      }
      setExternalPlayerFile(list[0]);
    } else if (isDocOrImg) {
      setExternalFiles(list);
      setActiveTab('files');
    } else if (isMedia) {
      setExternalStudioFile(list[0]);
      setActiveTab('studio');
    } else {
      toast.error('Unsupported file type for Rivulet.');
      return;
    }
    toast.info(`Opened: ${list[0].split(/[\\/]/).pop()}${list.length > 1 ? ` (+${list.length - 1})` : ''}`);
  }, [activeTab]);

  const processingRef = useRef(false);
  const queueRef = useRef(queue);
  queueRef.current = queue;
  const hydratedRef = useRef(false);
  const lastClipRef = useRef('');
  const handledProcessIdsRef = useRef(new Set());

  // Load persisted state on mount (single batch IPC + deferred background update checks)
  useEffect(() => {
    let updateTimer;
    async function loadState() {
      let shouldAutoUpdate = true;
      try {
        const [all, autoStartState, buildInfo, ver, launchFile, initialTasks] = await Promise.all([
          window.electronAPI.storeGetAll?.() || Promise.resolve(null),
          window.electronAPI.getAutostartEnabled?.() || Promise.resolve(false),
          window.electronAPI.getBuildInfo?.() || Promise.resolve(null),
          window.electronAPI.getAppVersion?.() || Promise.resolve(null),
          window.electronAPI.getLaunchFile?.() || Promise.resolve(null),
          window.electronAPI.listTasks?.() || Promise.resolve([]),
        ]);
        if (Array.isArray(initialTasks)) {
          setBackgroundTasks(initialTasks);
        }

        const getSetting = async (key) => (all && key in all ? all[key] : window.electronAPI.storeGet(key));

        const savedTheme = (await getSetting('theme')) || 'dark';
        setTheme(savedTheme);
        document.documentElement.classList.toggle('light-mode', savedTheme === 'light');
        document.documentElement.setAttribute('data-theme', savedTheme);

        const savedAccent = (await getSetting('accentColor')) || 'cyan';
        const savedAppearance = await getSetting('appearance');
        const initialAppearance = savedAppearance && typeof savedAppearance === 'object'
          ? { ...DEFAULT_APPEARANCE, ...savedAppearance }
          : { ...DEFAULT_APPEARANCE, accentColor: savedAccent };
        setAccentColor(initialAppearance.accentColor);
        setAppearance(initialAppearance);
        applyAppearanceCss(initialAppearance);
        document.documentElement.style.background = savedTheme === 'light' ? '#f4f6fa' : '#0b0f17';
        document.body.classList.toggle('light-mode', savedTheme === 'light');
        window.electronAPI.setTitleBarTheme(savedTheme);

        const savedFolder = await getSetting('downloadFolder');
        if (savedFolder) {
          setDownloadFolder(savedFolder);
        } else {
          const defaultDl = await window.electronAPI.getDownloadsDir?.();
          if (defaultDl) setDownloadFolder(defaultDl);
        }

        const savedHistory = await getSetting('history');
        if (Array.isArray(savedHistory)) setHistory(savedHistory);

        const savedQueue = await getSetting('queue');
        if (Array.isArray(savedQueue) && savedQueue.length > 0) {
          setQueue(prev => prev.length > 0 ? prev : savedQueue.map(item => (
            item.status === 'downloading'
              ? { ...item, status: 'paused', processId: null }
              : item
          )));
        }

        const savedSpeed = await getSetting('speedLimit');
        if (savedSpeed) setSpeedLimit(savedSpeed);

        const savedCookies = await getSetting('cookiesBrowser');
        if (savedCookies) setCookiesBrowser(savedCookies);

        const savedCookiesFile = await getSetting('cookiesFile');
        if (savedCookiesFile) setCookiesFile(savedCookiesFile);

        const savedUnit = await getSetting('speedUnit');
        if (savedUnit) setSpeedUnit(savedUnit);

        const savedConc = await getSetting('maxConcurrent');
        if (savedConc) setMaxConcurrent(Number(savedConc) || 1);

        const savedTray = await getSetting('minimizeToTray');
        if (typeof savedTray === 'boolean') setMinimizeToTray(savedTray);

        const savedProMode = await getSetting('proMode');
        if (typeof savedProMode === 'boolean') setProMode(savedProMode);
        const savedPowerMode = await getSetting('powerMode');
        if (typeof savedPowerMode === 'string' && ['auto', 'performance', 'eco', 'ultra-low'].includes(savedPowerMode)) {
          setPowerMode(savedPowerMode);
          window.__TAURI__?.core?.invoke?.('set_power_mode', { mode: savedPowerMode }).catch(() => {});
        }

        if (typeof autoStartState === 'boolean') setLaunchAtStartup(autoStartState);

        const savedClip = await getSetting('clipboardWatcher');
        const clipEnabled = typeof savedClip === 'boolean' ? savedClip : true;
        setClipboardWatcher(clipEnabled);
        window.electronAPI.setClipboardWatcher?.(clipEnabled);

        const savedMiniDrop = await getSetting('miniDropZone');
        if (typeof savedMiniDrop === 'boolean') setMiniDropZone(savedMiniDrop);

        const savedSmartFolders = await getSetting('smartFolders');
        const smartEnabled = typeof savedSmartFolders === 'boolean' ? savedSmartFolders : true;
        setSmartFolders(smartEnabled);
        if (typeof savedSmartFolders !== 'boolean') {
          window.electronAPI.storeSet('smartFolders', true);
        }

        const savedAutoUpdate = await getSetting('autoUpdateEngines');
        shouldAutoUpdate = typeof savedAutoUpdate === 'boolean' ? savedAutoUpdate : true;
        setAutoUpdateEngines(shouldAutoUpdate);

        const fallbackVer = typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '2.1.1';
        const fallbackBuild = typeof __BUILD_NUMBER__ !== 'undefined' ? __BUILD_NUMBER__ : '0';
        const appVer = buildInfo?.version || ver || fallbackVer;
        const appBuild = buildInfo?.build || fallbackBuild;
        setAppVersion(appVer);
        setBuildNumber(appBuild);
        if (launchFile) {
          routeExternalFiles([launchFile]);
        }

        const setupDone = await getSetting('setupCompleted_v210');
        const lastSeen = await getSetting('lastSeenVersion');
        if (!setupDone) {
          setSetupOpen(true);
          window.electronAPI.storeSet('setupCompleted_v210', true);
          window.electronAPI.storeSet('lastSeenVersion', appVer);
        } else if (lastSeen !== appVer) {
          setChangelogOpen(true);
          window.electronAPI.storeSet('lastSeenVersion', appVer);
        }
      } catch (e) {
        console.error('Failed to load settings:', e);
      } finally {
        hydratedRef.current = true;
        const splash = document.getElementById('pre-splash');
        if (splash) {
          setTimeout(() => {
            splash.classList.add('hide');
            setTimeout(() => splash.remove(), 400);
          }, 950);
        }
      }

      // Defer heavy binary/network update checks so startup UI & first Fetch are instant
      updateTimer = setTimeout(async () => {
        await Promise.allSettled([
          (async () => {
            const appUpd = await window.electronAPI.checkAppUpdate?.();
            if (appUpd?.available) {
              setAppUpdateInfo(appUpd);
              setUpdateAvailable(true);
              toast(`Rivulet v${appUpd.version} is available`, {
                id: 'app-update',
                duration: 15000,
                action: {
                  label: 'Update & Restart',
                  onClick: () => handleInstallAppUpdate(),
                },
              });
            }
          })(),
          (async () => {
            const res = await window.electronAPI.checkForUpdate?.();
            if (res?.success && res.data?.updateAvailable && res.data?.downloadUrl) {
              if (shouldAutoUpdate) {
                const upd = await window.electronAPI.performUpdate?.(res.data.downloadUrl);
                if (upd?.success) toast.success(`yt-dlp auto-updated to ${upd.version}`);
                else setUpdateAvailable(true);
              } else {
                setUpdateAvailable(true);
              }
            }
          })(),
          (async () => {
            const gdl = await window.electronAPI.checkGalleryDlUpdate?.();
            if (gdl?.success && gdl.data?.updateAvailable && gdl.data?.downloadUrl) {
              if (shouldAutoUpdate) {
                const upd = await window.electronAPI.performGalleryDlUpdate?.(gdl.data.downloadUrl);
                if (upd?.success) toast.success(`gallery-dl auto-updated to ${upd.version}`);
                else setUpdateAvailable(true);
              } else {
                setUpdateAvailable(true);
              }
            }
          })(),
        ]);
      }, 6000);
    }
    loadState();
    return () => { if (updateTimer) clearTimeout(updateTimer); };
  }, [routeExternalFiles]);

  // Persist queue (waiting, paused, failed) across restarts
  useEffect(() => {
    if (!hydratedRef.current) return;
    const persistable = queue.slice(0, 100);
    window.electronAPI.storeSet('queue', persistable);
  }, [queue]);

  const changeAccentColor = useCallback((next) => {
    const key = ACCENT_PRESETS[next] ? next : 'cyan';
    setAccentColor(key);
    setAppearance((prev) => {
      const updated = { ...prev, accentColor: key };
      applyAppearanceCss(updated);
      window.electronAPI.storeSet('appearance', updated);
      return updated;
    });
    window.electronAPI.storeSet('accentColor', key);
  }, []);

  const updateAppearance = useCallback((key, value) => {
    setAppearance((prev) => {
      const updated = { ...prev, [key]: value };
      if (key === 'accentColor') {
        setAccentColor(value);
        window.electronAPI.storeSet('accentColor', value);
      }
      applyAppearanceCss(updated);
      window.electronAPI.storeSet('appearance', updated);
      return updated;
    });
  }, []);

  const applyAppearancePreset = useCallback((presetConfig) => {
    const updated = { ...DEFAULT_APPEARANCE, ...presetConfig };
    setAccentColor(updated.accentColor);
    setAppearance(updated);
    applyAppearanceCss(updated);
    window.electronAPI.storeSet('accentColor', updated.accentColor);
    window.electronAPI.storeSet('appearance', updated);
  }, []);

  const toggleTheme = useCallback(() => {
    const next = theme === 'dark' ? 'light' : 'dark';
    const root = document.documentElement;
    root.classList.add('theme-switching');
    setTheme(next);
    root.classList.toggle('light-mode', next === 'light');
    root.setAttribute('data-theme', next);
    root.style.background = next === 'light' ? '#f4f6fa' : '#0b0f17';
    document.body.classList.toggle('light-mode', next === 'light');
    void root.offsetHeight;
    requestAnimationFrame(() => root.classList.remove('theme-switching'));
    window.electronAPI.storeSet('theme', next);
    window.electronAPI.setTitleBarTheme(next);
  }, [theme]);

  const changeDownloadFolder = useCallback((val) => {
    setDownloadFolder(val);
    window.electronAPI.storeSet('downloadFolder', val);
  }, []);

  const changeSpeedLimit = useCallback((val) => {
    setSpeedLimit(val);
    window.electronAPI.storeSet('speedLimit', val);
  }, []);

  const changeCookiesBrowser = useCallback((val) => {
    setCookiesBrowser(val);
    window.electronAPI.storeSet('cookiesBrowser', val);
  }, []);

  const changeCookiesFile = useCallback((val) => {
    setCookiesFile(val);
    window.electronAPI.storeSet('cookiesFile', val);
  }, []);

  const changeSpeedUnit = useCallback((val) => {
    setSpeedUnit(val);
    window.electronAPI.storeSet('speedUnit', val);
  }, []);

  const changeMaxConcurrent = useCallback((val) => {
    const num = Math.min(3, Math.max(1, Number(val) || 1));
    setMaxConcurrent(num);
    window.electronAPI.storeSet('maxConcurrent', num);
  }, []);

  const toggleMinimizeToTray = useCallback((val) => {
    setMinimizeToTray(val);
    window.electronAPI.storeSet('minimizeToTray', val);
    window.electronAPI.setTrayEnabled?.(val);
  }, []);

  const changePowerMode = useCallback((mode) => {
    setPowerMode(mode);
    window.electronAPI.storeSet('powerMode', mode);
    window.__TAURI__?.core?.invoke?.('set_power_mode', { mode }).catch(() => {});
  }, []);

  useEffect(() => {
    const updateActive = () => setIsWindowActive(!document.hidden && document.hasFocus());
    window.addEventListener('focus', updateActive);
    window.addEventListener('blur', updateActive);
    document.addEventListener('visibilitychange', updateActive);
    return () => {
      window.removeEventListener('focus', updateActive);
      window.removeEventListener('blur', updateActive);
      document.removeEventListener('visibilitychange', updateActive);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const pollRam = async () => {
      try {
        const info = await window.__TAURI__?.core?.invoke?.('get_system_memory');
        if (!cancelled && info && typeof info.usedPercent === 'number') {
          setSystemRamPercent(info.usedPercent);
        }
      } catch {}
    };
    pollRam();
    const id = setInterval(pollRam, 10000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);

  const shouldPauseAurora =
    powerMode === 'eco' ||
    powerMode === 'ultra-low' ||
    (powerMode === 'auto' && (!isWindowActive || systemRamPercent >= 75));

  useEffect(() => {
    document.body.classList.toggle('eco-mode', shouldPauseAurora);
  }, [shouldPauseAurora]);

  const toggleLaunchAtStartup = useCallback(async (val) => {
    const actual = await window.electronAPI.setAutostartEnabled?.(val);
    const next = typeof actual === 'boolean' ? actual : val;
    setLaunchAtStartup(next);
    toast.success(next ? 'Rivulet will start quietly with Windows' : 'Removed from Windows startup');
  }, []);

  const handleCheckAppUpdate = useCallback(async () => {
    const res = await window.electronAPI.checkAppUpdate?.();
    if (res?.available) {
      setAppUpdateInfo(res);
      setUpdateAvailable(true);
      toast.success(`Rivulet v${res.version} is available!`);
    } else if (res?.success) {
      toast.success('Rivulet is up to date');
    } else {
      toast.info('No published Rivulet release manifest found yet');
    }
  }, []);

  const handleInstallAppUpdate = useCallback(async () => {
    setAppUpdateProgress({ stage: 'downloading', percent: 0 });
    toast.loading('Downloading Rivulet update...', { id: 'app-update', duration: Infinity });
    const res = await window.electronAPI.installAppUpdate?.((progress) => {
      setAppUpdateProgress(progress);
      if (progress?.stage === 'installing') {
        toast.loading('Installing update & restarting...', { id: 'app-update', duration: Infinity });
      } else if (typeof progress?.percent === 'number') {
        toast.loading(`Downloading Rivulet update (${progress.percent}%)...`, { id: 'app-update', duration: Infinity });
      }
    });
    if (!res?.success) {
      setAppUpdateProgress(null);
      toast.error(res?.error || 'Could not install app update', { id: 'app-update', duration: 6000 });
    }
  }, []);

  const toggleClipboardWatcher = useCallback((val) => {
    setClipboardWatcher(val);
    window.electronAPI.storeSet('clipboardWatcher', val);
    window.electronAPI.setClipboardWatcher?.(val);
  }, []);

  const toggleSmartFolders = useCallback((val) => {
    setSmartFolders(val);
    window.electronAPI.storeSet('smartFolders', val);
  }, []);

  const toggleAutoUpdateEngines = useCallback((val) => {
    setAutoUpdateEngines(val);
    window.electronAPI.storeSet('autoUpdateEngines', val);
  }, []);

  const addToQueue = useCallback((item) => {
    toast.success(`Added to queue: ${item.title || 'Download'}`);
    setQueue(prev => [...prev, {
      ...item,
      queueId: Date.now() + Math.random(),
      status: 'waiting',
      progress: 0,
      speed: '',
      eta: '',
      downloaded: '',
      total: '',
      processId: null,
      error: null,
    }]);
  }, []);

  const addToHistory = useCallback((item) => {
    setHistory(prev => {
      const updated = [{
        ...item,
        id: Date.now() + Math.random(),
        date: new Date().toISOString(),
      }, ...prev].slice(0, 200);
      window.electronAPI.storeSet('history', updated);
      return updated;
    });
  }, []);

  const removeHistoryItem = useCallback((index) => {
    setHistory(prev => {
      const updated = prev.filter((_, i) => i !== index);
      window.electronAPI.storeSet('history', updated);
      return updated;
    });
  }, []);

  const bulkRemoveHistory = useCallback((indices) => {
    const removeSet = new Set(indices);
    setHistory(prev => {
      const updated = prev.filter((_, i) => !removeSet.has(i));
      window.electronAPI.storeSet('history', updated);
      return updated;
    });
  }, []);

  const openPhoneDrop = useCallback((paths = []) => {
    setPhoneDropPaths(paths);
    setPhoneDropOpen(true);
  }, []);

  const clearCompleted = useCallback(() => {
    setQueue(prev => prev.filter(i => i.status !== 'done' && i.status !== 'failed'));
  }, []);

  const clearHistory = useCallback(() => {
    setHistory([]);
    window.electronAPI.storeSet('history', []);
  }, []);

  const removeFromQueue = useCallback((queueId) => {
    setQueue(prev => prev.filter(i => i.queueId !== queueId));
  }, []);

  const handleHandoff = useCallback((filePath, action) => {
    if (!filePath || !action) return;
    if (action.target === 'player') {
      setExternalPlayerFile({ filePath });
      setActiveTab('player');
    } else if (action.target === 'studio') {
      setExternalStudioFile({
        filePath,
        mode: action.mode || 'convert',
        outputFormat: action.outputFormat,
      });
      setActiveTab('studio');
    } else if (action.target === 'files') {
      setExternalFiles({
        paths: [filePath],
        mode: action.mode || 'img-convert',
      });
      setActiveTab('files');
    }
  }, []);

  const toggleMiniDropZone = useCallback((enabled) => {
    setMiniDropZone(enabled);
    window.electronAPI.storeSet('miniDropZone', enabled);
  }, []);

  // Listen to IPC events (never call addToHistory inside setQueue updater)
  useEffect(() => {
    const offProgress = window.electronAPI.onDownloadProgress((data) => {
      setQueue(prev => prev.map(item => {
        if (item.processId === data.id) {
          return {
            ...item,
            progress: data.percentage || 0,
            speed: data.speed || '',
            eta: data.eta || '',
            downloaded: data.downloaded || '',
            total: data.total || '',
          };
        }
        return item;
      }));
    });

    const offComplete = window.electronAPI.onDownloadComplete((data) => {
      if (data?.id && handledProcessIdsRef.current.has(`done:${data.id}`)) return;
      if (data?.id) handledProcessIdsRef.current.add(`done:${data.id}`);

      const finished = queueRef.current.find(i => i.processId === data.id);
      const extMatch = String(data.filePath || '').match(/\.([a-z0-9]{2,5})$/i);
      const realExt = extMatch ? extMatch[1].toLowerCase() : null;
      const resolvedFormat = realExt && ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'mp4', 'mkv', 'webm', 'mov', 'mp3', 'm4a', 'flac', 'wav', 'opus'].includes(realExt)
        ? realExt
        : finished?.format;

      setQueue(prev => prev.map(item => (
        item.processId === data.id
          ? { ...item, status: 'done', progress: 100, filePath: data.filePath, format: resolvedFormat || item.format }
          : item
      )));
      if (finished) {
        const firstHandoff = data.filePath ? getHandoffActions(data.filePath, resolvedFormat)[0] : null;
        toast.success(`Completed: ${finished.title || 'Download'}`, {
          action: firstHandoff ? {
            label: firstHandoff.label,
            onClick: () => handleHandoff(data.filePath, firstHandoff),
          } : data.filePath ? {
            label: 'Open Folder',
            onClick: () => window.electronAPI.showItemInFolder(data.filePath),
          } : undefined,
        });
        if (document.hidden) {
          window.electronAPI.sendNotification?.(
            'Download Complete',
            finished.title || 'Your Rivulet download has finished.'
          );
        }
        addToHistory({
          title: finished.title,
          thumbnail: finished.thumbnail,
          format: resolvedFormat,
          url: finished.url,
          filePath: data.filePath,
        });
      }
      processingRef.current = false;
    });

    const humanizeQueueError = (raw) => {
      const msg = String(raw || '');
      const low = msg.toLowerCase();
      if (low.includes('no space') || low.includes('enospc') || low.includes('disk full')) return 'Not enough free disk space in your download folder.';
      if (low.includes('permission denied') || low.includes('access is denied') || low.includes('eperm')) return 'Windows blocked saving to that folder. Try choosing your Downloads folder.';
      if (low.includes('401') || low.includes('403') || low.includes('login') || low.includes('sign in') || low.includes('private')) return 'This site requires you to sign in first (see Site Sessions).';
      if (low.includes('404') || low.includes('not found') || low.includes('unavailable')) return 'This post or video is no longer available.';
      if (low.includes('requested format') || low.includes('list-formats') || low.includes('no video formats')) return 'This video format is unavailable right now. Try Best MP4 or update yt-dlp in Settings.';
      if (low.includes('timed out') || low.includes('connection') || low.includes('reset')) return 'Network connection dropped while downloading. Click Retry to try again.';
      return msg || 'Download failed';
    };

    const isTransientError = (raw) => {
      const low = String(raw || '').toLowerCase();
      return /timed out|timeout|connection reset|econnreset|socket|temporar|502|503|504|tls|handshake/.test(low)
        && !/401|403|404|login|sign in|private|permission|no space/.test(low);
    };

    const offError = window.electronAPI.onDownloadError((data) => {
      if (data?.id && handledProcessIdsRef.current.has(`err:${data.id}`)) return;
      if (data?.id) handledProcessIdsRef.current.add(`err:${data.id}`);
      const target = queueRef.current.find(i => i.processId === data.id);
      if (target && (target.retries || 0) < 1 && isTransientError(data.message)) {
        toast.info(`Connection hiccup — retrying ${target.title || 'download'}...`);
        setQueue(prev => prev.map(item => (
          item.processId === data.id
            ? { ...item, status: 'waiting', progress: 0, processId: null, retries: (item.retries || 0) + 1, error: null }
            : item
        )));
        processingRef.current = false;
        return;
      }
      const friendly = humanizeQueueError(data.message);
      toast.error(friendly);
      setQueue(prev => prev.map(item => (
        item.processId === data.id
          ? { ...item, status: 'failed', error: friendly }
          : item
      )));
      processingRef.current = false;
    });

    const showClipToast = (clean) => {
      toast('Link copied to clipboard', {
        id: 'clipboard-url',
        duration: 15000,
        description: clean.length > 56 ? clean.slice(0, 56) + '...' : clean,
        action: {
          label: 'Fetch',
          onClick: () => {
            setPrefillUrl(clean);
            setActiveTab('downloader');
          },
        },
      });
    };

    const notifyClipUrl = (detectedUrl) => {
      const clean = String(detectedUrl || '').trim();
      if (!clean || clean === lastClipRef.current) return;
      lastClipRef.current = clean;
      if (!document.hasFocus()) {
        pendingClipRef.current = clean;
        return;
      }
      pendingClipRef.current = null;
      showClipToast(clean);
    };

    const offClip = window.electronAPI.onClipboardUrl?.(notifyClipUrl);
    const offTask = window.electronAPI.onTaskUpdated?.((task) => {
      if (!task?.id) return;
      setBackgroundTasks((prev) => {
        const idx = prev.findIndex((t) => t.id === task.id);
        if (idx === -1) return [task, ...prev].slice(0, 200);
        const next = prev.slice();
        next[idx] = task;
        return next;
      });
    });
    const offOpenFile = window.electronAPI.onAppOpenFile?.((filePath) => {
      routeExternalFiles([filePath]);
    });
    const offTrayPaste = window.electronAPI.onTrayPaste?.(async () => {
      const txt = await window.electronAPI.readClipboard?.();
      const clean = String(txt || '').trim();
      if (clean && (clean.startsWith('http://') || clean.startsWith('https://') || clean.startsWith('magnet:?'))) {
        setPrefillUrl(clean);
        setActiveTab('downloader');
      } else {
        toast.info('Clipboard does not contain a URL');
      }
    });
    const offDrop = window.electronAPI.onFileDrop?.((payload) => {
      if (payload?.type === 'enter' || payload?.type === 'over') {
        setIsDraggingFile(true);
      } else if (payload?.type === 'leave') {
        setIsDraggingFile(false);
      } else if (payload?.type === 'drop') {
        setIsDraggingFile(false);
        if (payload.paths?.length > 0) routeExternalFiles(payload.paths);
      }
    });

    const onWindowFocus = async () => {
      if (!clipboardWatcher) return;
      if (pendingClipRef.current) {
        const pending = pendingClipRef.current;
        pendingClipRef.current = null;
        showClipToast(pending);
        return;
      }
      try {
        const text = (await window.electronAPI.readClipboard?.())?.trim();
        if (text && (text.startsWith('http://') || text.startsWith('https://') || text.startsWith('magnet:?'))) {
          notifyClipUrl(text);
        }
      } catch {}
    };
    window.addEventListener('focus', onWindowFocus);

    return () => {
      offProgress();
      offComplete();
      offError();
      if (offClip) offClip();
      if (offTask) offTask();
      if (offOpenFile) offOpenFile();
      if (offTrayPaste) offTrayPaste();
      if (offDrop) offDrop();
      window.removeEventListener('focus', onWindowFocus);
    };
  }, [addToHistory, clipboardWatcher, routeExternalFiles]);

  // Process queue concurrently up to maxConcurrent
  const processQueue = useCallback(async () => {
    const activeCount = queueRef.current.filter(i => i.status === 'downloading').length;
    if (activeCount >= maxConcurrent) return;

    const slots = maxConcurrent - activeCount;
    const waitingItems = queueRef.current.filter(i => i.status === 'waiting').slice(0, slots);
    if (waitingItems.length === 0) return;

    for (const nextItem of waitingItems) {
    setQueue(prev => prev.map(i =>
      i.queueId === nextItem.queueId ? { ...i, status: 'downloading', error: null } : i
    ));

    try {
      const result = await window.electronAPI.startDownload({
        engine: nextItem.engine || 'ytdlp',
        url: nextItem.url,
        format: nextItem.format,
        quality: nextItem.quality,
        outputDir: nextItem.outputDir || downloadFolder,
        outputPath: nextItem.outputPath,
        embedThumbnail: nextItem.embedThumbnail,
        trimStart: nextItem.trimStart,
        trimEnd: nextItem.trimEnd,
        title: nextItem.title,
        subtitles: nextItem.subtitles,
        sponsorblock: nextItem.sponsorblock,
        embedMetadata: nextItem.embedMetadata,
        speedLimit: nextItem.speedLimit || speedLimit,
        cookiesBrowser: nextItem.cookiesBrowser || cookiesBrowser,
        cookiesFile: nextItem.cookiesFile || cookiesFile,
      });

      if (result.success) {
        setQueue(prev => prev.map(i =>
          i.queueId === nextItem.queueId ? { ...i, processId: result.processId } : i
        ));
      } else {
        setQueue(prev => prev.map(i =>
          i.queueId === nextItem.queueId ? { ...i, status: 'failed', error: result.error } : i
        ));
        processingRef.current = false;
      }
    } catch (err) {
      setQueue(prev => prev.map(i =>
        i.queueId === nextItem.queueId ? { ...i, status: 'failed', error: err.message } : i
      ));
    }
    }
  }, [maxConcurrent, downloadFolder, speedLimit, cookiesBrowser, cookiesFile]);

  useEffect(() => {
    const activeCount = queue.filter(i => i.status === 'downloading').length;
    if (activeCount < maxConcurrent && queue.some(i => i.status === 'waiting')) {
      processQueue();
    }
  }, [queue, maxConcurrent, processQueue]);

  const cancelDownload = useCallback(async (queueId) => {
    const item = queue.find(i => i.queueId === queueId);
    if (item && item.processId) {
      await window.electronAPI.cancelDownload(item.processId);
      processingRef.current = false;
    }
    setQueue(prev => prev.map(i =>
      i.queueId === queueId ? { ...i, status: 'failed', processId: null, error: 'Cancelled by user' } : i
    ));
  }, [queue]);

  const pauseDownload = useCallback(async (queueId) => {
    const item = queue.find(i => i.queueId === queueId);
    if (item && item.processId) {
      await window.electronAPI.cancelDownload(item.processId);
      processingRef.current = false;
    }
    setQueue(prev => prev.map(i =>
      i.queueId === queueId ? { ...i, status: 'paused', processId: null } : i
    ));
  }, [queue]);

  const resumeDownload = useCallback((queueId) => {
    setQueue(prev => prev.map(i =>
      i.queueId === queueId ? { ...i, status: 'waiting', processId: null, error: null } : i
    ));
  }, []);

  const retryDownload = useCallback((queueId) => {
    setQueue(prev => prev.map(i =>
      i.queueId === queueId ? { ...i, status: 'waiting', progress: 0, processId: null, error: null } : i
    ));
  }, []);

  const handleRedownload = useCallback((url) => {
    if (!url) return;
    setPrefillUrl(url);
    setActiveTab('downloader');
  }, []);

  const toggleProMode = useCallback(() => {
    setProMode(prev => {
      const next = !prev;
      window.electronAPI.storeSet('proMode', next);
      return next;
    });
  }, []);

  const activeDownload = queue.find(i => i.status === 'downloading');
  const activeQueueCount = queue.filter(i => i.status === 'waiting' || i.status === 'downloading').length;

  return (
    <MotionConfig reducedMotion="user">
    <div className="app-shell">
      <header className="topbar" data-tauri-drag-region style={isTauri() ? { paddingRight: 12 } : undefined}>
        <div className="brand">
          <div className="brand-mark" style={{ background: 'transparent', boxShadow: 'none', border: 'none', padding: 0 }}>
            <svg width="22" height="22" viewBox="0 0 128 128" fill="none">
              <defs>
                <linearGradient id="titlebar-wf" x1="36" y1="12" x2="92" y2="116" gradientUnits="userSpaceOnUse">
                  <stop offset="0%" stopColor="#1FE6FF" />
                  <stop offset="45%" stopColor="#05AEFA" />
                  <stop offset="100%" stopColor="#0D47F2" />
                </linearGradient>
              </defs>
              <path d="M14 14C36 14 48 27 48 54C48 70 49 82 54 90C36 86 33 71 33 52C33 30 27 19 14 14Z" fill="url(#titlebar-wf)" />
              <path d="M32 14C56 14 70 28 70 60C70 86 73 102 88 114C63 114 54 96 54 64C54 34 47 20 32 14Z" fill="url(#titlebar-wf)" />
              <path d="M51 14C78 14 92 29 92 61C92 85 96 101 110 112C86 112 76 94 76 62C76 34 68 20 51 14Z" fill="url(#titlebar-wf)" />
            </svg>
          </div>
          <span className="brand-name">Rivulet</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 8, WebkitAppRegion: 'no-drag' }}>
          {activeQueueCount > 0 && (
            <button
              type="button"
              className="kbd-chip"
              onClick={() => setActiveTab('queue')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                cursor: 'pointer',
                borderColor: 'var(--accent-border)',
                color: 'var(--accent-strong)',
              }}
              title="Open Download Queue"
            >
              <List size={11} /> {activeQueueCount} active
            </button>
          )}
          <button
            type="button"
            className="btn-icon"
            onClick={() => setMenuOpen(o => !o)}
            title={menuOpen ? 'Close Menu' : 'Open Menu'}
            aria-label={menuOpen ? 'Close Menu' : 'Open Menu'}
          >
            {menuOpen ? <X size={16} /> : <Menu size={16} />}
          </button>
          {isTauri() && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 2, marginLeft: 4 }}>
              <button type="button" className="btn-icon" onClick={() => getCurrentWindow().minimize()} title="Minimize"><Minus size={14} /></button>
              <button type="button" className="btn-icon" onClick={() => getCurrentWindow().toggleMaximize()} title="Maximize"><Square size={12} /></button>
              <button type="button" className="btn-icon" onClick={() => getCurrentWindow().close()} title="Close"><X size={14} /></button>
            </div>
          )}
        </div>
      </header>

      <main
        className="main-workspace"
        onScroll={(e) => {
          const st = e.currentTarget.scrollTop;
          const prev = lastScrollTopRef.current;
          if (st > prev + 10 && st > 40) setNavMinimized(true);
          else if (st < prev - 8 || st <= 20) setNavMinimized(false);
          lastScrollTopRef.current = st;
        }}
      >
        <div
          aria-hidden="true"
          style={{
            position: 'fixed',
            inset: 0,
            pointerEvents: 'none',
            zIndex: 0,
            opacity: appearance.backdropStyle === 'aurora' ? 1 : (appearance.surfacePalette === 'light' ? 0.35 : 0.45),
          }}
        >
          {!shouldPauseAurora && appearance.backdropStyle === 'aurora' && (
            <SoftAurora
              color1={(ACCENT_PRESETS[accentColor] || ACCENT_PRESETS.cyan).c1}
              color2={(ACCENT_PRESETS[accentColor] || ACCENT_PRESETS.cyan).c2}
              speed={appearance.backdropConfig?.aurora?.speed ?? 0.4}
              brightness={appearance.backdropConfig?.aurora?.brightness ?? 0.65}
              bandHeight={appearance.backdropConfig?.aurora?.bandHeight ?? 0.55}
              bandSpread={appearance.backdropConfig?.aurora?.bandSpread ?? 1.1}
              opacity={appearance.surfacePalette === 'light' ? 0.28 : 0.44}
              lightMode={appearance.surfacePalette === 'light'}
              enableMouseInteraction={false}
              clickPulse={false}
            />
          )}
          {!shouldPauseAurora && appearance.backdropStyle === 'silk' && (
            <Silk
              speed={appearance.backdropConfig?.silk?.speed ?? 5}
              scale={appearance.backdropConfig?.silk?.scale ?? 1}
              color={(ACCENT_PRESETS[accentColor] || ACCENT_PRESETS.cyan).c1}
              noiseIntensity={appearance.backdropConfig?.silk?.noiseIntensity ?? 1.5}
              sheen={appearance.backdropConfig?.silk?.sheen ?? 0.5}
              depth={appearance.backdropConfig?.silk?.depth ?? 0.5}
              glow={appearance.backdropConfig?.silk?.glow ?? 0.3}
              ripple={appearance.backdropConfig?.silk?.ripple ?? 1}
              wave={appearance.backdropConfig?.silk?.wave ?? 1}
              rotation={appearance.backdropConfig?.silk?.rotation ?? 0}
              lightMode={appearance.surfacePalette === 'light'}
            />
          )}
          {!shouldPauseAurora && appearance.backdropStyle === 'darkveil' && (
            <DarkVeil
              color={(ACCENT_PRESETS[accentColor] || ACCENT_PRESETS.cyan).c1}
              speed={appearance.backdropConfig?.darkveil?.speed ?? 0.5}
              scale={appearance.backdropConfig?.darkveil?.scale ?? 1}
              flow={appearance.backdropConfig?.darkveil?.flow ?? 1}
              warp={appearance.backdropConfig?.darkveil?.warp ?? 0}
              brightness={appearance.backdropConfig?.darkveil?.brightness ?? 1}
              sheen={appearance.backdropConfig?.darkveil?.sheen ?? 0}
              glow={appearance.backdropConfig?.darkveil?.glow ?? 0.4}
              grain={appearance.backdropConfig?.darkveil?.grain ?? 0.03}
              rotation={appearance.backdropConfig?.darkveil?.rotation ?? 0}
            />
          )}
          {!shouldPauseAurora && appearance.backdropStyle === 'threads' && (
            <Threads
              accentColor={(ACCENT_PRESETS[accentColor] || ACCENT_PRESETS.cyan).c2}
              speed={appearance.backdropConfig?.threads?.speed ?? 0.6}
              amplitude={appearance.backdropConfig?.threads?.amplitude ?? 1.7}
              distance={appearance.backdropConfig?.threads?.distance ?? 0.4}
              lineCount={appearance.backdropConfig?.threads?.lineCount ?? 90}
              thickness={appearance.backdropConfig?.threads?.thickness ?? 0.6}
              softness={appearance.backdropConfig?.threads?.softness ?? 1.3}
              waves={appearance.backdropConfig?.threads?.waves ?? 1.05}
              angle={appearance.backdropConfig?.threads?.angle ?? 25}
              enableMouseInteraction={false}
            />
          )}
          {!shouldPauseAurora && appearance.backdropStyle === 'grainient' && (
            <Grainient
              colors={[(ACCENT_PRESETS[accentColor] || ACCENT_PRESETS.cyan).c1, (ACCENT_PRESETS[accentColor] || ACCENT_PRESETS.cyan).c2, '#0c0d10']}
              speed={appearance.backdropConfig?.grainient?.speed ?? 1}
              flow={appearance.backdropConfig?.grainient?.flow ?? 0.8}
              scale={appearance.backdropConfig?.grainient?.scale ?? 1}
              angle={appearance.backdropConfig?.grainient?.angle ?? 55}
              bands={appearance.backdropConfig?.grainient?.bands ?? 1}
              softness={appearance.backdropConfig?.grainient?.softness ?? 1}
              silk={appearance.backdropConfig?.grainient?.silk ?? 0.35}
              grainAmount={appearance.backdropConfig?.grainient?.grainAmount ?? 0.08}
              contrast={appearance.backdropConfig?.grainient?.contrast ?? 1}
              saturation={appearance.backdropConfig?.grainient?.saturation ?? 1}
              lightMode={appearance.surfacePalette === 'light'}
            />
          )}
        </div>
        <div className="page-container">
          <ErrorBoundary>
            <div style={{ display: activeTab === 'downloader' ? 'block' : 'none' }}>
              <Downloader
                onAddToQueue={addToQueue}
                onNavigate={() => setActiveTab('queue')}
                downloadFolder={downloadFolder}
                smartFolders={smartFolders}
                speedLimit={speedLimit}
                cookiesBrowser={cookiesBrowser}
                cookiesFile={cookiesFile}
                onCookiesFileChange={changeCookiesFile}
                prefillUrl={prefillUrl}
                onClearPrefill={() => setPrefillUrl('')}
                recentHistory={history.slice(0, 4)}
                allHistory={history}
                queueItems={queue}
                onOpenHistory={() => setActiveTab('history')}
                onOpenSettings={() => setActiveTab('settings')}
                onHandoff={handleHandoff}
                proMode={proMode}
              />
            </div>
            <div style={{ display: activeTab === 'player' ? 'block' : 'none' }}>
              <MediaPlayer
                externalFile={externalPlayerFile}
                onConsumeExternalFile={() => setExternalPlayerFile(null)}
                history={history}
                downloadFolder={downloadFolder}
                onSharePhone={openPhoneDrop}
                proMode={proMode}
              />
            </div>
            <div style={{ display: activeTab === 'studio' ? 'block' : 'none' }}>
              <MediaStudio
                downloadFolder={downloadFolder}
                externalFile={externalStudioFile}
                onConsumeExternalFile={() => setExternalStudioFile(null)}
                proMode={proMode}
              />
            </div>
            <div style={{ display: activeTab === 'files' ? 'block' : 'none' }}>
              <FileTools
                downloadFolder={downloadFolder}
                externalFiles={externalFiles}
                onConsumeExternalFiles={() => setExternalFiles(null)}
                proMode={proMode}
              />
            </div>
            <AnimatePresence mode="popLayout">
              {activeTab !== 'downloader' && activeTab !== 'player' && activeTab !== 'studio' && activeTab !== 'files' && (
                <motion.div
                  key={activeTab}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.09 }}
                >
                  {activeTab === 'queue' && (
                    <Queue
                      queue={queue}
                      onClearCompleted={clearCompleted}
                      onCancel={cancelDownload}
                      onRemove={removeFromQueue}
                      onPause={pauseDownload}
                      onResume={resumeDownload}
                      onRetry={retryDownload}
                      onHandoff={handleHandoff}
                      speedUnit={speedUnit}
                    />
                  )}
                  {activeTab === 'history' && (
                    <History
                      history={history}
                      onClearHistory={clearHistory}
                      onRemoveItem={removeHistoryItem}
                      onBulkRemove={bulkRemoveHistory}
                      onRedownload={handleRedownload}
                      onHandoff={handleHandoff}
                      onSharePhone={openPhoneDrop}
                    />
                  )}
                  {activeTab === 'appearance' && (
                    <Appearance
                      appearance={appearance}
                      onUpdateAppearance={updateAppearance}
                      onApplyPreset={applyAppearancePreset}
                    />
                  )}
                  {activeTab === 'settings' && (
                    <Settings
                      powerMode={powerMode}
                      onChangePowerMode={changePowerMode}
                      systemRamPercent={systemRamPercent}
                      theme={theme}
                      onToggleTheme={toggleTheme}
                      proMode={proMode}
                      onToggleProMode={toggleProMode}
                      accentColor={accentColor}
                      onAccentColorChange={changeAccentColor}
                      downloadFolder={downloadFolder}
                      onDownloadFolderChange={changeDownloadFolder}
                      smartFolders={smartFolders}
                      onToggleSmartFolders={toggleSmartFolders}
                      speedLimit={speedLimit}
                      onSpeedLimitChange={changeSpeedLimit}
                      cookiesBrowser={cookiesBrowser}
                      onCookiesBrowserChange={changeCookiesBrowser}
                      cookiesFile={cookiesFile}
                      onCookiesFileChange={changeCookiesFile}
                      speedUnit={speedUnit}
                      onSpeedUnitChange={changeSpeedUnit}
                      maxConcurrent={maxConcurrent}
                      onMaxConcurrentChange={changeMaxConcurrent}
                      minimizeToTray={minimizeToTray}
                      onToggleMinimizeToTray={toggleMinimizeToTray}
                      launchAtStartup={launchAtStartup}
                      onToggleLaunchAtStartup={toggleLaunchAtStartup}
                      clipboardWatcher={clipboardWatcher}
                      onToggleClipboardWatcher={toggleClipboardWatcher}
                      miniDropZone={miniDropZone}
                      onToggleMiniDropZone={toggleMiniDropZone}
                      autoUpdateEngines={autoUpdateEngines}
                      onToggleAutoUpdateEngines={toggleAutoUpdateEngines}
                      appVersion={appVersion}
                      buildNumber={buildNumber}
                      appUpdateInfo={appUpdateInfo}
                      appUpdateProgress={appUpdateProgress}
                      onCheckAppUpdate={handleCheckAppUpdate}
                      onInstallAppUpdate={handleInstallAppUpdate}
                      onOpenChangelog={() => setChangelogOpen(true)}
                      onOpenSetup={() => setSetupOpen(true)}
                      onUpdateStatusChange={(avail) => setUpdateAvailable(avail)}
                    />
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </ErrorBoundary>
        </div>
      </main>

      <GradualBlur
        position="bottom"
        target="page"
        height="4.5rem"
        strength={1.4}
        layers={6}
        zIndex={50}
      />

      <div
        className={`bottom-nav-dock ${navMinimized ? 'is-minimized' : ''}`}
        onMouseEnter={() => setNavMinimized(false)}
      >
        <SegmentedControl
          size="lg"
          style={{ '--lg-tab-width': '96px' }}
          value={activeTab}
          onValueChange={(tab) => {
            setActiveTab(tab);
            setNavMinimized(false);
          }}
          items={NAV_ITEMS.map(item => {
            const Icon = item.icon;
            return {
              value: item.id,
              label: (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' }}>
                  <Icon size={14} />
                  <span>{item.label}</span>
                  {item.id === 'queue' && activeQueueCount > 0 && (
                    <span className="nav-count">{activeQueueCount}</span>
                  )}
                  {item.id === 'settings' && updateAvailable && (
                    <span className="nav-dot" title="Update available" />
                  )}
                </span>
              ),
            };
          })}
        />
        {miniDropZone && (
          <Glass
            variant="regular"
            interactive
            className="dock-action-pill"
            onClick={async () => {
              const text = await window.electronAPI.readClipboard();
              if (text && /^https?:\/\//i.test(text.trim())) {
                setPrefillUrl(text.trim());
                setActiveTab('downloader');
              } else {
                setActiveTab('downloader');
                toast.info('Drop a file anywhere or copy a URL to fetch');
              }
            }}
            title="Quick Drop / Paste URL"
          >
            <DownloadCloud size={15} style={{ color: 'var(--accent)' }} />
            <span style={{ fontSize: 12.5, fontWeight: 600 }}>Quick Drop</span>
          </Glass>
        )}
      </div>

      {activeDownload && activeTab !== 'queue' && (
        <div className="mini-dock" onClick={() => setActiveTab('queue')} title="View Queue">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
            <span style={{ fontSize: 12, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {activeDownload.title || 'Downloading...'}
            </span>
            <span className="tabular" style={{ fontSize: 11.5, color: 'var(--accent)', fontWeight: 600 }}>
              {(activeDownload.progress || 0).toFixed(0)}%
            </span>
          </div>
          <div className="progress-track">
            <div className="progress-fill" style={{ width: `${Math.min(100, activeDownload.progress || 0)}%` }} />
          </div>
        </div>
      )}
      <Toaster
        theme={theme}
        richColors
        closeButton
        visibleToasts={4}
        position="bottom-right"
        offset={{ bottom: 88, right: 20 }}
      />
      {isDraggingFile && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'rgba(10, 12, 16, 0.72)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            pointerEvents: 'none',
          }}
        >
          <div
            style={{
              padding: '28px 42px',
              borderRadius: 18,
              border: '2px dashed var(--accent)',
              background: 'var(--bg-surface)',
              textAlign: 'center',
            }}
          >
            <div style={{ fontSize: 16, fontWeight: 700, marginBottom: 4 }}>Drop file to open in Rivulet</div>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
              Videos &amp; audio open in Studio · Images &amp; PDFs open in Files
            </div>
          </div>
        </div>
      )}
      <ChangelogModal open={changelogOpen} version={appVersion} onClose={() => setChangelogOpen(false)} />
      <SetupWizardModal
        open={setupOpen}
        onClose={() => setSetupOpen(false)}
        downloadFolder={downloadFolder}
        onDownloadFolderChange={(folder) => {
          setDownloadFolder(folder);
          window.electronAPI.storeSet('downloadFolder', folder);
        }}
        smartFolders={smartFolders}
        onToggleSmartFolders={toggleSmartFolders}
        cookiesBrowser={cookiesBrowser}
        onCookiesBrowserChange={changeCookiesBrowser}
        clipboardWatcher={clipboardWatcher}
        onToggleClipboardWatcher={toggleClipboardWatcher}
        miniDropZone={miniDropZone}
        onToggleMiniDropZone={toggleMiniDropZone}
        autoUpdateEngines={autoUpdateEngines}
        onToggleAutoUpdateEngines={toggleAutoUpdateEngines}
      />
      <PhoneDropModal
        open={phoneDropOpen}
        initialPaths={phoneDropPaths}
        onClose={() => setPhoneDropOpen(false)}
      />
      <CommandPalette
        open={cmdOpen}
        onOpenChange={setCmdOpen}
        onNavigate={setActiveTab}
        theme={theme}
        onToggleTheme={toggleTheme}
        onClearCompleted={clearCompleted}
        onPasteAndFetch={async () => {
          const text = await window.electronAPI.readClipboard();
          if (text && text.trim()) {
            setPrefillUrl(text.trim());
            setActiveTab('downloader');
          } else {
            toast.info('Clipboard does not contain a URL');
          }
        }}
      />
      <StaggeredMenu
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        items={[
          {
            id: 'queue',
            text: activeQueueCount > 0 ? `Queue (${activeQueueCount})` : 'Queue',
            icon: List,
            onClick: () => { setActiveTab('queue'); setMenuOpen(false); },
          },
          {
            id: 'player',
            text: 'Media Player',
            icon: PlayCircle,
            onClick: () => { setActiveTab('player'); setMenuOpen(false); },
          },
          {
            id: 'phonedrop',
            text: 'Phone Drop',
            icon: Smartphone,
            onClick: () => { setMenuOpen(false); openPhoneDrop([]); },
          },
          {
            id: 'appearance',
            text: 'Appearance',
            icon: Palette,
            onClick: () => { setActiveTab('appearance'); setMenuOpen(false); },
          },
          {
            id: 'settings',
            text: 'Settings',
            icon: SettingsIcon,
            onClick: () => { setActiveTab('settings'); setMenuOpen(false); },
          },
        ]}
        footer={
          <>
            <div className="sm-about-title">Rivulet · v{appVersion}</div>
            <div className="sm-about-desc">
              Free, local, zero-telemetry. If Rivulet saves you time, a ★ on GitHub means a lot.
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 4, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => { setMenuOpen(false); window.electronAPI?.openExternal?.('https://github.com/Vishnu852002/Rivulet'); }}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
              >
                <Star size={13} /> Star on GitHub
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setMenuOpen(false); setAboutOpen(true); }}>
                About &amp; Legal
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setMenuOpen(false); setShowSetup(true); }}>
                Setup Guide
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => { setMenuOpen(false); setShowChangelog(true); }}>
                What&apos;s New
              </button>
            </div>
          </>
        }
      />
      <AboutModal
        open={aboutOpen}
        onClose={() => setAboutOpen(false)}
        appVersion={appVersion}
        buildNumber={buildNumber}
        onOpenSetup={() => setShowSetup(true)}
        onOpenChangelog={() => setShowChangelog(true)}
      />
    </div>
    </MotionConfig>
  );
}
