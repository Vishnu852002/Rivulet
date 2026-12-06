import React, { useState, useCallback, useEffect } from 'react';
import {
  Link2, AlertCircle, Scissors, Download, ClipboardPaste,
  Settings2, ChevronDown, FolderDown, Sparkles, Film, Folder, ArrowUpRight, Images, Music, FileDown, Wand2, LogIn, Check, Video, Image as ImageIcon, Maximize2, ChevronLeft, ChevronRight, X, ListPlus, Rss, RefreshCw, Trash2,
  Monitor, Zap, Disc3, AudioLines, Headphones, Radio
} from 'lucide-react';
import { toast } from 'sonner';
import * as Slider from '@radix-ui/react-slider';
import { motion, AnimatePresence } from 'motion/react';
import { BorderBeam } from 'border-beam';
import { SegmentedControl } from 'glisse';
import RadixSelect from '../components/RadixSelect';
import VideoPreview from '../components/VideoPreview';
import AppleCarousel from '../components/AppleCarousel';
import PageHeader from '../components/PageHeader';
import SurfaceCard from '../components/SurfaceCard';
import HandoffIcon from '../components/HandoffIcon';
import CircularGallery from '../components/reactbits/CircularGallery';
import { getHandoffActions, getFileKind } from '../lib/handoff';

function humanizeError(raw) {
  const msg = String(raw || '');
  const low = msg.toLowerCase();
  if (low.includes('locked its cookie') || low.includes('cookie database') || low.includes('dpapi')) {
    return {
      title: 'Your browser is blocking access',
      desc: 'Chrome or Edge keeps its login file locked while open. Sign in directly here instead, or switch to Firefox.',
      needsLogin: true,
      canSkipCookies: true,
      raw: msg,
    };
  }
  if (low.includes('registered users') || low.includes('follow this account') || low.includes('private') || low.includes('login') || low.includes('sign in') || low.includes('401') || low.includes('403') || low.includes('redirect')) {
    return {
      title: 'This post requires a sign-in',
      desc: 'Only logged-in accounts (or followers for private profiles) can view this post. Sign in once and Rivulet will remember it.',
      needsLogin: true,
      canSkipCookies: false,
      raw: msg,
    };
  }
  if (low.includes('age') || low.includes('confirm your age')) {
    return {
      title: 'Age-restricted content',
      desc: 'Sign into your account so Rivulet can verify access.',
      needsLogin: true,
      canSkipCookies: false,
      raw: msg,
    };
  }
  if (low.includes('unsupported url') || low.includes('not a valid url')) {
    return {
      title: 'Link not recognized',
      desc: 'Double-check the link, or pick a specific mode above (like Images & Galleries or Files).',
      needsLogin: false,
      canSkipCookies: false,
      raw: msg,
    };
  }
  if (low.includes('429') || low.includes('rate-limit')) {
    return {
      title: 'Too many requests right now',
      desc: 'The site is temporarily slowing down requests. Wait a minute and try again.',
      needsLogin: false,
      canSkipCookies: false,
      raw: msg,
    };
  }
  if (low.includes('requested format is not available') || low.includes('no video formats')) {
    return {
      title: 'Video quality or format unavailable',
      desc: 'This video is not available in the selected quality (or may be a live stream / restricted). Try switching to Best MP4 or MP3.',
      needsLogin: false,
      canSkipCookies: false,
      raw: msg,
    };
  }
  if (low.includes('not a bot') || low.includes('confirm you')) {
    return {
      title: 'Site asked for a quick verification',
      desc: 'YouTube wants a signed-in browser session for this link. Pick your browser in Cookie Settings or sign in below.',
      needsLogin: true,
      canSkipCookies: false,
      raw: msg,
    };
  }
  if (low.includes('unavailable') || low.includes('removed') || low.includes('404')) {
    return {
      title: 'Video or post unavailable',
      desc: 'This link may have been deleted, made private, or blocked in your region.',
      needsLogin: false,
      canSkipCookies: false,
      raw: msg,
    };
  }
  return {
    title: 'Could not load this link',
    desc: msg.replace(/ERROR:\s*(\[[^\]]+\]\s*)?/i, '').split('See https://')[0].trim() || 'Please check the link and try again.',
    needsLogin: false,
    canSkipCookies: false,
    raw: msg,
  };
}

const MODES = [
  { id: 'auto', label: 'Auto', icon: Wand2, placeholder: 'Paste any URL (YouTube, Instagram, X, Spotify, .zip, magnet)...', hint: 'Automatically routes your link to the right engine' },
  { id: 'video', label: 'Video', icon: Film, placeholder: 'Paste YouTube, Reels, TikTok, X video, or SoundCloud URL...', hint: 'Powered by yt-dlp + ffmpeg' },
  { id: 'images', label: 'Images', icon: Images, placeholder: 'Paste Instagram post, X photo thread, Reddit gallery, or Pixiv URL...', hint: 'Powered by gallery-dl' },
  { id: 'music', label: 'Music', icon: Music, placeholder: 'Paste Spotify track, album, or playlist URL...', hint: 'Powered by spotDL (MP3 / FLAC + album art)' },
  { id: 'file', label: 'Files', icon: FileDown, placeholder: 'Paste direct file URL (.zip, .iso, .pdf, .exe) or magnet:? link...', hint: 'Powered by aria2c (16x multi-connection)' },
];

const MUSIC_PRESETS = [
  { id: 'mp3-art', label: 'MP3 (320k + Art)', icon: Disc3, format: 'mp3', quality: 'best', embedThumbnail: true },
  { id: 'flac', label: 'FLAC Lossless', icon: AudioLines, format: 'flac', quality: 'best', embedThumbnail: false },
  { id: 'm4a', label: 'M4A', icon: Headphones, format: 'm4a', quality: 'best', embedThumbnail: false },
  { id: 'opus', label: 'Opus', icon: Radio, format: 'opus', quality: 'best', embedThumbnail: false },
];

const PRESETS = [
  { id: 'mp4-1080', label: '1080p MP4', icon: Monitor, format: 'mp4', quality: '1080', embedThumbnail: false },
  { id: 'mp4-best', label: 'Best MP4', icon: Zap, format: 'mp4', quality: 'best', embedThumbnail: false },
  { id: 'mp4-4k', label: '4K MP4', icon: Maximize2, format: 'mp4', quality: '2160', embedThumbnail: false },
  { id: 'mp3-art', label: 'MP3 + Art', icon: Disc3, format: 'mp3', quality: 'best', embedThumbnail: true },
  { id: 'flac', label: 'FLAC Lossless', icon: AudioLines, format: 'flac', quality: 'best', embedThumbnail: false },
];

const FORMATS = [
  { value: 'mp4', label: 'Video — MP4', group: 'video' },
  { value: 'webm', label: 'Video — WEBM', group: 'video' },
  { value: 'mp3', label: 'Audio — MP3', group: 'audio' },
  { value: 'm4a', label: 'Audio — M4A', group: 'audio' },
  { value: 'aac', label: 'Audio — AAC', group: 'audio' },
  { value: 'flac', label: 'Audio — FLAC (Lossless)', group: 'audio' },
  { value: 'wav', label: 'Audio — WAV (Lossless)', group: 'audio' },
  { value: 'opus', label: 'Audio — Opus', group: 'audio' },
];

const QUALITIES = [
  { value: 'best', label: 'Best Available' },
  { value: '2160', label: '4K (2160p)' },
  { value: '1080', label: '1080p' },
  { value: '720', label: '720p' },
  { value: '480', label: '480p' },
  { value: '360', label: '360p' },
];

const SUB_LANGUAGES = [
  { value: 'en', label: 'English' },
  { value: 'hi', label: 'Hindi' },
  { value: 'es', label: 'Spanish' },
  { value: 'fr', label: 'French' },
  { value: 'de', label: 'German' },
  { value: 'ja', label: 'Japanese' },
  { value: 'ko', label: 'Korean' },
  { value: 'ar', label: 'Arabic' },
  { value: 'pt', label: 'Portuguese' },
  { value: 'ru', label: 'Russian' },
  { value: 'zh', label: 'Chinese' },
  { value: 'all', label: 'All Available' },
];

const SUB_FORMATS = [
  { value: 'srt', label: 'SRT' },
  { value: 'vtt', label: 'VTT' },
  { value: 'ass', label: 'ASS' },
];

const SPONSORBLOCK_CATS = [
  { value: 'sponsor', label: 'Sponsor' },
  { value: 'intro', label: 'Intro' },
  { value: 'outro', label: 'Outro' },
  { value: 'selfpromo', label: 'Self-Promo' },
  { value: 'interaction', label: 'Interaction Reminder' },
  { value: 'music_offtopic', label: 'Non-Music Section' },
];

const SITE_SESSIONS = [
  { id: 'instagram', label: 'Instagram', url: 'https://www.instagram.com/accounts/login/' },
  { id: 'youtube', label: 'YouTube', url: 'https://accounts.google.com/ServiceLogin?service=youtube' },
  { id: 'x', label: 'X / Twitter', url: 'https://x.com/i/flow/login' },
  { id: 'tiktok', label: 'TikTok', url: 'https://www.tiktok.com/login' },
  { id: 'reddit', label: 'Reddit', url: 'https://www.reddit.com/login/' },
];

export default function Downloader({
  onAddToQueue, onNavigate, downloadFolder, smartFolders = false, speedLimit,
  cookiesBrowser, cookiesFile, onCookiesFileChange, prefillUrl, onClearPrefill,
  recentHistory = [], allHistory = [], queueItems = [], onOpenHistory, onOpenSettings, onHandoff,
}) {
  const [mode, setMode] = useState('auto');
  const [url, setUrl] = useState('');
  const [lightboxItem, setLightboxItem] = useState(null);

  useEffect(() => {
    if (mode === 'auto' && /open\.spotify\.com|spotify\.com/i.test(url || '')) {
      setMode('music');
    }
  }, [url, mode]);
  const [metadata, setMetadata] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showTechErr, setShowTechErr] = useState(false);
  const [selectedGallery, setSelectedGallery] = useState([]);
  const [lightboxIdx, setLightboxIdx] = useState(null);
  const [dragOver, setDragOver] = useState(false);
  const [batchOpen, setBatchOpen] = useState(false);
  const [batchText, setBatchText] = useState('');
  const [subsOpen, setSubsOpen] = useState(false);
  const [subscriptions, setSubscriptions] = useState([]);
  const [subUrl, setSubUrl] = useState('');
  const [syncingSubId, setSyncingSubId] = useState(null);
  const [dupConfirm, setDupConfirm] = useState(null);
  const [sessionsOpen, setSessionsOpen] = useState(false);
  const [sessions, setSessions] = useState({ hasFile: false, instagram: false, youtube: false, x: false, tiktok: false, reddit: false });

  const [format, setFormat] = useState('mp4');
  const [quality, setQuality] = useState('best');
  const [embedThumbnail, setEmbedThumbnail] = useState(true);

  const [trimOpen, setTrimOpen] = useState(false);
  const [trimStart, setTrimStart] = useState('');
  const [trimEnd, setTrimEnd] = useState('');
  const [selectedVideos, setSelectedVideos] = useState([]);
  const [selectAll, setSelectAll] = useState(true);

  const [advancedOpen, setAdvancedOpen] = useState(false);

  useEffect(() => {
    window.electronAPI.storeGet?.('subscriptions').then(saved => {
      if (Array.isArray(saved)) setSubscriptions(saved);
    });
  }, []);

  const saveSubscriptions = (next) => {
    setSubscriptions(next);
    window.electronAPI.storeSet?.('subscriptions', next);
  };

  const handleAddSub = () => {
    const clean = subUrl.trim();
    if (!/^https?:\/\//i.test(clean)) {
      toast.error('Enter a valid channel or playlist URL');
      return;
    }
    if (subscriptions.some(s => s.url === clean)) {
      toast.info('Already subscribed to this URL');
      return;
    }
    const next = [...subscriptions, { id: `sub_${Date.now()}`, url: clean, title: clean, seenIds: [], lastSync: null }];
    saveSubscriptions(next);
    setSubUrl('');
    toast.success('Channel / playlist added');
  };

  const handleSyncSub = async (sub) => {
    setSyncingSubId(sub.id);
    try {
      const res = await window.electronAPI.syncSubscription?.({
        url: sub.url,
        cookiesBrowser,
        cookiesFile,
        limit: 10,
      });
      if (!res?.success) {
        toast.error(res?.error || 'Sync failed');
        return;
      }
      const seen = new Set(sub.seenIds || []);
      const fresh = (res.items || []).filter(it => (!it.id || !seen.has(it.id)) && !findDuplicate(it.url));
      fresh.forEach(it => {
        onAddToQueue({
          url: it.url,
          title: it.title || 'Untitled',
          thumbnail: it.thumbnail || '',
          format,
          quality,
          isPlaylist: false,
          engine: 'ytdlp',
          outputDir: resolveOutputDir(downloadFolder, 'ytdlp', isAudio),
          speedLimit,
          cookiesBrowser,
          cookiesFile,
          embedThumbnail,
        });
        if (it.id) seen.add(it.id);
      });
      const next = subscriptions.map(s => s.id === sub.id ? {
        ...s,
        title: res.channelTitle || s.title,
        seenIds: [...seen].slice(-200),
        lastSync: new Date().toISOString(),
      } : s);
      saveSubscriptions(next);
      if (fresh.length > 0) {
        toast.success(`Queued ${fresh.length} new upload${fresh.length === 1 ? '' : 's'} from ${res.channelTitle || 'channel'}`);
        onNavigate();
      } else {
        toast.info(`No new uploads for ${res.channelTitle || 'channel'}`);
      }
    } catch (e) {
      toast.error(e.message || 'Sync failed');
    } finally {
      setSyncingSubId(null);
    }
  };
  const [embedMetadata, setEmbedMetadata] = useState(true);
  const [subsEnabled, setSubsEnabled] = useState(false);
  const [subsEmbed, setSubsEmbed] = useState(true);
  const [subsAutoGen, setSubsAutoGen] = useState(true);
  const [subsLang, setSubsLang] = useState('en');
  const [subsFormat, setSubsFormat] = useState('srt');
  const [sbEnabled, setSbEnabled] = useState(false);
  const [sbAction, setSbAction] = useState('remove');
  const [sbCats, setSbCats] = useState(['sponsor', 'intro', 'outro']);

  const isAudio = ['mp3', 'm4a', 'aac', 'flac', 'wav', 'opus'].includes(format);
  const engine = metadata?.engine || 'ytdlp';
  const isMediaEngine = engine === 'ytdlp';
  const durationSec = Number(metadata?.duration || 0);

  const secsToHms = (sec) => {
    const s = Math.max(0, Math.floor(sec));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const rem = s % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };
  const hmsToSecs = (str) => {
    if (!str) return null;
    const parts = str.trim().split(':').map(Number);
    if (parts.some(isNaN)) return null;
    if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
    if (parts.length === 2) return parts[0] * 60 + parts[1];
    return parts[0];
  };

  const refreshSessions = useCallback(async () => {
    try {
      const res = await window.electronAPI.getCookieSessions?.(cookiesFile, cookiesBrowser);
      if (res) setSessions(res);
    } catch {}
  }, [cookiesFile, cookiesBrowser]);

  useEffect(() => {
    refreshSessions();
    const onFocus = () => refreshSessions();
    window.addEventListener('focus', onFocus);
    const timer = setInterval(() => {
      if (!document.hidden) refreshSessions();
    }, 5000);
    return () => {
      window.removeEventListener('focus', onFocus);
      clearInterval(timer);
    };
  }, [refreshSessions]);

  const signInSite = async (siteUrl) => {
    const res = await window.electronAPI.openAuthWindow(siteUrl);
    const savedPath = res?.filePath || res?.cookiesFile;
    if (res?.success && savedPath) {
      onCookiesFileChange?.(savedPath);
    }
    setTimeout(refreshSessions, 250);
  };

  const resetView = () => {
    setUrl('');
    setMetadata(null);
    setError('');
    setShowTechErr(false);
    setDupConfirm(null);
  };

  const resolveOutputDir = useCallback((baseDir, itemEngine, itemIsAudio) => {
    if (!baseDir || !smartFolders) return baseDir;
    const sep = baseDir.includes('\\') ? '\\' : '/';
    const clean = baseDir.replace(/[\\/]+$/, '');
    if (itemEngine === 'gallery-dl') return `${clean}${sep}Images`;
    if (itemEngine === 'spotdl' || itemIsAudio) return `${clean}${sep}Music`;
    if (itemEngine === 'aria2c') return `${clean}${sep}Files`;
    return `${clean}${sep}Videos`;
  }, [smartFolders]);

  const normalizeUrl = (u) => String(u || '').trim().replace(/\/+$/, '').toLowerCase();

  const findDuplicate = useCallback((targetUrl) => {
    const norm = normalizeUrl(targetUrl);
    if (!norm) return null;
    const inQueue = queueItems.find(q => normalizeUrl(q.url) === norm && ['waiting', 'downloading', 'paused'].includes(q.status));
    if (inQueue) return { source: 'queue', match: inQueue };
    const inHist = allHistory.find(h => normalizeUrl(h.url) === norm);
    if (inHist) return { source: 'history', match: inHist };
    return null;
  }, [queueItems, allHistory]);

  const fetchMetadata = useCallback(async (inputUrl, opts = {}) => {
    const trimmedUrl = (inputUrl ?? url).trim();
    if (!trimmedUrl) return;

    setLoading(true);
    setError('');
    setMetadata(null);
    setDupConfirm(null);

    try {
      const result = await window.electronAPI.fetchMetadata(trimmedUrl, {
        mode: opts.mode || mode,
        cookiesBrowser: opts.cookiesBrowserOverride !== undefined ? opts.cookiesBrowserOverride : (opts.skipCookies ? 'none' : cookiesBrowser),
        cookiesFile: opts.cookiesFileOverride !== undefined ? opts.cookiesFileOverride : (opts.skipCookies ? '' : cookiesFile),
      });
      if (result.success) {
        setMetadata(result.data);
        if (result.data.type === 'playlist') {
          setSelectedVideos(result.data.entries.map((_, i) => i));
          setSelectAll(true);
        } else if (result.data.type === 'gallery' && Array.isArray(result.data.items)) {
          setSelectedGallery(result.data.items.map((_, i) => i));
        }
      } else {
        setError(result.error || 'Failed to fetch video info');
      }
    } catch {
      setError('Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [url, mode, cookiesBrowser, cookiesFile]);

  useEffect(() => {
    if (prefillUrl) {
      setUrl(prefillUrl);
      fetchMetadata(prefillUrl);
      if (onClearPrefill) onClearPrefill();
    }
  }, [prefillUrl, fetchMetadata, onClearPrefill]);

  const handlePasteBtn = async () => {
    try {
      const text = await window.electronAPI.readClipboard();
      if (text && (text.trim().startsWith('http') || text.trim().startsWith('magnet:?'))) {
        const clean = text.trim();
        setUrl(clean);
        fetchMetadata(clean);
      }
    } catch (err) {
      console.error('Failed to read clipboard', err);
    }
  };

  const handleInputPaste = (e) => {
    const pasted = e.clipboardData?.getData('text')?.trim();
    if (pasted && (pasted.startsWith('http') || pasted.startsWith('magnet:?'))) {
      setTimeout(() => fetchMetadata(pasted), 20);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    const dropped = e.dataTransfer?.getData('text/uri-list') || e.dataTransfer?.getData('text/plain');
    if (dropped && (dropped.trim().startsWith('http') || dropped.trim().startsWith('magnet:?'))) {
      const clean = dropped.trim().split(/\s+/)[0];
      setUrl(clean);
      fetchMetadata(clean);
    }
  };

  const applyPreset = (p) => {
    setFormat(p.format);
    setQuality(p.quality);
    setEmbedThumbnail(p.embedThumbnail);
  };

  const buildAdvancedOpts = () => ({
    subtitles: subsEnabled ? {
      enabled: true,
      embed: subsEmbed,
      autoGenerated: subsAutoGen,
      language: subsLang,
      format: subsFormat,
    } : null,
    sponsorblock: sbEnabled ? {
      enabled: true,
      action: sbAction,
      categories: sbCats,
    } : null,
    embedMetadata,
    speedLimit: speedLimit || null,
    cookiesBrowser: cookiesBrowser || 'none',
    cookiesFile: cookiesFile || '',
  });

  const enqueueDownload = async (useDefaultFolder, forceDuplicate = false) => {
    if (!metadata) return;
    const targetUrl = metadata.url || url.trim();
    if (!forceDuplicate) {
      const dup = findDuplicate(targetUrl);
      if (dup) {
        setDupConfirm({ ...dup, useDefaultFolder });
        return;
      }
    }
    setDupConfirm(null);
    const advanced = buildAdvancedOpts();

    if (metadata.type === 'playlist') {
      let folder = useDefaultFolder ? resolveOutputDir(downloadFolder, 'ytdlp', isAudio) : null;
      if (!folder) {
        folder = await window.electronAPI.selectFolder();
        if (!folder) return;
      }

      const videos = selectAll
        ? metadata.entries
        : metadata.entries.filter((_, i) => selectedVideos.includes(i));

      videos.forEach(video => {
        onAddToQueue({
          url: video.url,
          title: video.title,
          thumbnail: video.thumbnail,
          format,
          quality: isAudio ? null : quality,
          outputDir: folder,
          embedThumbnail: format === 'mp3' ? embedThumbnail : false,
          trimStart: trimStart || null,
          trimEnd: trimEnd || null,
          ...advanced,
        });
      });
    } else if (metadata.type === 'gallery' && Array.isArray(metadata.items) && metadata.items.length > 1 && useDefaultFolder && downloadFolder) {
      const folder = resolveOutputDir(downloadFolder, 'gallery-dl', false);
      const sep = folder.includes('\\') ? '\\' : '/';
      const rawTitle = (metadata.title && metadata.title !== 'Image / Gallery Post' ? metadata.title : metadata.uploader || 'Gallery');
      const safeStem = rawTitle.replace(/[<>:"/\\|?*\r\n]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 64) || 'Gallery';
      selectedGallery.forEach(idx => {
        const item = metadata.items[idx];
        if (!item?.url) return;
        const ext = item.ext || (item.isVideo ? 'mp4' : 'jpg');
        const isYtdl = item.url.startsWith('ytdl:');
        const cleanUrl = isYtdl ? item.url.slice(5) : item.url;
        onAddToQueue({
          engine: isYtdl ? 'ytdlp' : 'aria2c',
          url: cleanUrl,
          title: `${safeStem} (${idx + 1})`,
          thumbnail: item.thumbnail,
          format: ext,
          quality: item.isVideo ? 'Original' : 'Photo',
          outputDir: folder,
          outputPath: `${folder}${sep}${safeStem}_${idx + 1}.${ext}`,
        });
      });
    } else if (useDefaultFolder && downloadFolder) {
      const isGallery = engine === 'gallery-dl' || metadata.type === 'gallery';
      const galleryHasVideo = isGallery && metadata.items?.some(i => i.isVideo);
      const itemFormat = isGallery
        ? (metadata.items?.[0]?.ext || (galleryHasVideo ? 'mp4' : 'jpg'))
        : format;
      const itemQuality = isGallery
        ? (galleryHasVideo ? 'Original' : 'Photo')
        : (isAudio ? null : quality);

      onAddToQueue({
        engine,
        url: targetUrl,
        title: metadata.title,
        thumbnail: metadata.thumbnail,
        format: itemFormat,
        quality: itemQuality,
        outputDir: resolveOutputDir(downloadFolder, engine, isAudio),
        embedThumbnail: format === 'mp3' ? embedThumbnail : false,
        trimStart: trimStart || null,
        trimEnd: trimEnd || null,
        ...advanced,
      });
    } else {
      const isGallery = engine === 'gallery-dl' || metadata.type === 'gallery';
      const galleryHasVideo = isGallery && metadata.items?.some(i => i.isVideo);
      const itemFormat = isGallery
        ? (metadata.items?.[0]?.ext || (galleryHasVideo ? 'mp4' : 'jpg'))
        : format;
      const itemQuality = isGallery
        ? (galleryHasVideo ? 'Original' : 'Photo')
        : (isAudio ? null : quality);
      const safeTitle = (metadata.title || 'video').replace(/[<>:"/\\|?*]/g, '_');
      const savePath = await window.electronAPI.selectSaveFile({ defaultPath: `${safeTitle}.${itemFormat}` });
      if (!savePath) return;

      onAddToQueue({
        engine,
        url: metadata.url || url.trim(),
        title: metadata.title,
        thumbnail: metadata.thumbnail,
        format: itemFormat,
        quality: itemQuality,
        outputPath: savePath,
        embedThumbnail: format === 'mp3' ? embedThumbnail : false,
        trimStart: trimStart || null,
        trimEnd: trimEnd || null,
        ...advanced,
      });
    }

    setUrl('');
    setMetadata(null);
    setError('');
    setTrimStart('');
    setTrimEnd('');
    if (onNavigate) onNavigate();
  };

  const toggleVideoSelection = (index) => {
    setSelectedVideos(prev =>
      prev.includes(index) ? prev.filter(i => i !== index) : [...prev, index]
    );
    setSelectAll(false);
  };

  const handleSelectAll = () => {
    if (selectAll) {
      setSelectedVideos([]);
      setSelectAll(false);
    } else {
      setSelectedVideos(metadata.entries.map((_, i) => i));
      setSelectAll(true);
    }
  };

  const parseBatchUrls = (text) =>
    text
      .split(/\r?\n/)
      .map(l => l.trim())
      .filter(l => l.startsWith('http://') || l.startsWith('https://') || l.startsWith('magnet:?'));

  const inferBatchEngine = (link) => {
    const low = link.toLowerCase();
    if (mode === 'images') return 'gallery-dl';
    if (mode === 'music' || low.includes('open.spotify.com')) return 'spotdl';
    if (mode === 'file' || low.startsWith('magnet:?') || /\.(zip|rar|7z|iso|exe|msi|pdf|tar\.gz)(\?|$)/.test(low)) return 'aria2c';
    if (/instagram\.com\/p\/|pixiv\.net\/|reddit\.com\/r\/.*\/gallery/.test(low)) return 'gallery-dl';
    return 'ytdlp';
  };

  const enqueueBatch = async () => {
    const links = parseBatchUrls(batchText);
    if (!links.length) return;
    let folder = downloadFolder;
    if (!folder) {
      folder = await window.electronAPI.selectFolder();
      if (!folder) return;
    }
    const advanced = buildAdvancedOpts();
    let queued = 0;
    let skipped = 0;
    for (const link of links) {
      if (findDuplicate(link)) {
        skipped += 1;
        continue;
      }
      const eng = inferBatchEngine(link);
      onAddToQueue({
        engine: eng,
        url: link,
        title: link.replace(/^https?:\/\/(www\.)?/, '').slice(0, 60),
        format: eng === 'spotdl' ? 'mp3' : format,
        quality: isAudio ? null : quality,
        outputDir: resolveOutputDir(folder, eng, isAudio || eng === 'spotdl'),
        embedThumbnail: format === 'mp3' ? embedThumbnail : false,
        ...advanced,
      });
      queued += 1;
    }
    setBatchText('');
    setBatchOpen(false);
    if (skipped > 0 && queued === 0) {
      setError(`Skipped ${skipped} link(s) already in your Queue or History.`);
    } else if (onNavigate && queued > 0) {
      onNavigate();
    }
  };

  const toggleSbCat = (cat) => {
    setSbCats(prev =>
      prev.includes(cat) ? prev.filter(c => c !== cat) : [...prev, cat]
    );
  };

  return (
    <div>
      <PageHeader
        title="Download"
        subtitle={MODES.find(m => m.id === mode)?.hint}
      />

      <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 16 }}>
        <SegmentedControl
          size="md"
          style={{ '--lg-tab-width': '98px' }}
          value={mode}
          onValueChange={setMode}
          items={MODES.map(m => {
            const Icon = m.icon;
            return {
              value: m.id,
              label: (
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, whiteSpace: 'nowrap' }}>
                  <Icon size={14} /> {m.label}
                </span>
              ),
            };
          })}
        />
      </div>

      <div style={{ marginBottom: 16 }}>
      <BorderBeam colorVariant="ice" size="md" active={true} duration={loading ? 1.4 : 4.2} borderRadius={14}>
      <div
        className={`url-bar ${dragOver ? 'drag-over' : ''} ${loading ? 'is-fetching' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
      >
        <Link2 size={17} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
        <input
          id="url-input"
          className="url-bar-input"
          type="text"
          value={url}
          onChange={e => { setUrl(e.target.value); setMetadata(null); setError(''); }}
          onKeyDown={e => e.key === 'Enter' && fetchMetadata()}
          onPaste={handleInputPaste}
          placeholder={MODES.find(m => m.id === mode)?.placeholder}
          spellCheck={false}
          autoFocus
        />
        {(url || metadata || error) && (
          <button
            className="btn-icon"
            onClick={resetView}
            title="Clear link & output"
            type="button"
          >
            <X size={15} />
          </button>
        )}
        <button className="btn-icon" onClick={handlePasteBtn} title="Paste & Go" type="button">
          <ClipboardPaste size={16} />
        </button>
        <button
          className={`btn-icon ${batchOpen ? 'active' : ''}`}
          onClick={() => { setBatchOpen(v => !v); setSubsOpen(false); }}
          title="Batch URL List"
          type="button"
        >
          <ListPlus size={16} />
        </button>
        <button
          className={`btn-icon ${subsOpen ? 'active' : ''}`}
          onClick={() => { setSubsOpen(v => !v); setBatchOpen(false); }}
          title="Channel & Playlist Sync"
          type="button"
        >
          <Rss size={16} />
        </button>
        <button
            className="btn btn-secondary btn-sm"
            onClick={() => fetchMetadata()}
            disabled={loading || !url.trim()}
            type="button"
          >
            {loading ? 'Fetching...' : 'Fetch'}
          </button>
      </div>
      </BorderBeam>
      </div>

      {batchOpen && (
        <div className="surface" style={{ marginTop: 12, padding: 14 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
            <div style={{ fontSize: 13, fontWeight: 600 }}>Batch URLs</div>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              {parseBatchUrls(batchText).length} valid link(s)
            </span>
          </div>
          <textarea
            className="form-input"
            rows={4}
            value={batchText}
            onChange={e => setBatchText(e.target.value)}
            placeholder={'Paste multiple links, one per line:\nhttps://www.youtube.com/watch?v=...\nhttps://www.instagram.com/p/...'}
            spellCheck={false}
            style={{ resize: 'vertical', fontFamily: 'inherit', marginBottom: 10 }}
          />
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              Duplicates already in Queue or History are skipped automatically.
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setBatchOpen(false)}>Close</button>
              <button
                type="button"
                className="btn btn-accent btn-sm"
                disabled={parseBatchUrls(batchText).length === 0}
                onClick={enqueueBatch}
              >
                <Download size={14} /> Queue All ({parseBatchUrls(batchText).length})
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mode-aware Quick Presets */}
      {(!metadata || metadata.type !== 'gallery') && (mode === 'auto' || mode === 'video' || mode === 'music') && (
      <div className="preset-strip">
        {(mode === 'music' ? MUSIC_PRESETS : PRESETS).map(p => {
          const isActive = format === p.format && quality === p.quality && (p.format !== 'mp3' || embedThumbnail === p.embedThumbnail);
          const PresetIcon = p.icon;
          return (
            <button
              key={p.id}
              type="button"
              className={`preset-chip ${isActive ? 'active' : ''}`}
              onClick={() => applyPreset(p)}
            >
              <PresetIcon size={12} strokeWidth={2} />
              {p.label}
            </button>
          );
        })}
      </div>
      )}

      {error && (() => {
        const errInfo = humanizeError(error);
        return (
          <motion.div
            className="friendly-error"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', gap: 10, flex: 1, minWidth: 240 }}>
                <AlertCircle size={18} style={{ color: 'var(--error)', flexShrink: 0, marginTop: 2 }} />
                <div>
                  <div style={{ fontSize: 14, fontWeight: 650, color: 'var(--text-primary)' }}>{errInfo.title}</div>
                  <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>{errInfo.desc}</div>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                {errInfo.needsLogin && (
                  <button
                    type="button"
                    className="btn btn-accent btn-sm"
                    onClick={async () => {
                      const res = await window.electronAPI.openAuthWindow(url);
                      const savedPath = res?.filePath || res?.cookiesFile;
                      if (res?.success && savedPath) {
                        onCookiesFileChange?.(savedPath);
                        setTimeout(refreshSessions, 250);
                        fetchMetadata(url, { cookiesFileOverride: savedPath, cookiesBrowserOverride: 'none' });
                      }
                    }}
                  >
                    <LogIn size={13} /> Sign in to Site
                  </button>
                )}
                {errInfo.canSkipCookies && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => fetchMetadata(url, { skipCookies: true })}
                  >
                    Try Without Login
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setShowTechErr(!showTechErr)}
                >
                  {showTechErr ? 'Hide details' : 'Details'}
                </button>
                <button
                  type="button"
                  className="btn-icon"
                  onClick={() => { setError(''); setShowTechErr(false); }}
                  title="Dismiss error"
                >
                  <X size={14} />
                </button>
              </div>
            </div>
            {showTechErr && (
              <div style={{ marginTop: 10, padding: '8px 10px', borderRadius: 8, background: 'var(--bg-base)', fontSize: 11.5, color: 'var(--text-muted)', wordBreak: 'break-word' }}>
                {errInfo.raw}
              </div>
            )}
          </motion.div>
        );
      })()}

      <AnimatePresence mode="wait">
        {(loading || (metadata && metadata.type !== 'gallery')) && (
          <motion.div
            key={loading ? 'loading' : metadata?.url || 'preview'}
            initial={{ opacity: 0, y: 10, filter: 'blur(6px)' }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
          >
            <VideoPreview metadata={metadata} loading={loading} />
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {subsOpen && (
          <motion.div
            className="surface surface-padded"
            style={{ marginBottom: 16 }}
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.16 }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <span className="section-label" style={{ marginBottom: 0 }}>Channel &amp; Playlist Sync</span>
              <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Checks latest 10 uploads and queues only new ones</span>
            </div>
            <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
              <input
                className="form-input"
                type="text"
                value={subUrl}
                onChange={e => setSubUrl(e.target.value)}
                onKeyDown={e => e.key === 'Enter' && handleAddSub()}
                placeholder="https://www.youtube.com/@channel/videos or playlist URL"
              />
              <button type="button" className="btn btn-accent btn-sm" onClick={handleAddSub}>
                Add
              </button>
            </div>
            {subscriptions.length === 0 ? (
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>No saved channels or playlists yet.</div>
            ) : (
              <div className="list-stack" style={{ maxHeight: 200, overflowY: 'auto' }}>
                {subscriptions.map(sub => (
                  <div key={sub.id} className="list-row" style={{ padding: '8px 12px' }}>
                    <Rss size={14} style={{ color: 'var(--accent)', flexShrink: 0 }} />
                    <div className="list-body">
                      <div className="list-title" style={{ fontSize: 12.5 }}>{sub.title}</div>
                      <div className="list-meta" style={{ fontSize: 11 }}>
                        <span>{sub.lastSync ? `Last synced ${new Date(sub.lastSync).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Never synced'}</span>
                      </div>
                    </div>
                    <div className="list-actions">
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={syncingSubId === sub.id}
                        onClick={() => handleSyncSub(sub)}
                      >
                        <RefreshCw size={12} className={syncingSubId === sub.id ? 'spin' : ''} />
                        {syncingSubId === sub.id ? 'Syncing...' : 'Sync'}
                      </button>
                      <button
                        type="button"
                        className="btn-icon"
                        onClick={() => saveSubscriptions(subscriptions.filter(s => s.id !== sub.id))}
                        title="Remove subscription"
                      >
                        <Trash2 size={13} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <AppleCarousel
        title={metadata?.type === 'gallery' ? metadata.title : ''}
        uploader={metadata?.type === 'gallery' ? metadata.uploader : ''}
        items={metadata?.type === 'gallery' ? metadata.items : []}
        selectedIndices={selectedGallery}
        onToggle={(i) => setSelectedGallery(prev => prev.includes(i) ? prev.filter(x => x !== i) : [...prev, i])}
        onToggleAll={() => setSelectedGallery(
          selectedGallery.length === (metadata?.items?.length || 0) ? [] : metadata.items.map((_, i) => i)
        )}
      />

      {metadata?.type === 'playlist' && (
        <div className="surface surface-padded" style={{ marginBottom: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
            <span className="section-label" style={{ marginBottom: 0 }}>Playlist Videos</span>
            <label className="checkbox-row">
              <input type="checkbox" checked={selectAll} onChange={handleSelectAll} />
              Select All ({metadata.entries.length})
            </label>
          </div>
          <div className="playlist-list">
            {metadata.entries.map((video, i) => (
              <label key={i} className="playlist-row">
                <input
                  type="checkbox"
                  checked={selectedVideos.includes(i)}
                  onChange={() => toggleVideoSelection(i)}
                />
                <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  <span className="tabular" style={{ color: 'var(--text-muted)', marginRight: 6 }}>{i + 1}.</span>
                  {video.title}
                </span>
              </label>
            ))}
          </div>
        </div>
      )}

      {metadata && (
        <>
          {(engine === 'ytdlp' || engine === 'spotdl') && (
          <div className="surface surface-padded" style={{ marginBottom: 12 }}>
            <div className="form-grid">
              <div className="form-field">
                <label className="form-label">Format</label>
                <RadixSelect
                  value={format}
                  onValueChange={setFormat}
                  groups={[
                    { label: 'Video', items: FORMATS.filter(f => f.group === 'video') },
                    { label: 'Audio', items: FORMATS.filter(f => f.group === 'audio') },
                  ]}
                />
              </div>
              {!isAudio && (
                <div className="form-field">
                  <label className="form-label">Quality</label>
                  <RadixSelect
                    value={quality}
                    onValueChange={setQuality}
                    options={QUALITIES}
                  />
                </div>
              )}
            </div>

            {format === 'mp3' && (
              <label className="checkbox-row" style={{ marginTop: 12 }}>
                <input type="checkbox" checked={embedThumbnail} onChange={e => setEmbedThumbnail(e.target.checked)} />
                Embed thumbnail as album art
              </label>
            )}
          </div>

          )}

          {/* Trim Drawer (Video/Audio only) */}
          {engine === 'ytdlp' && (
          <div className="drawer">
            <button className="drawer-trigger" type="button" onClick={() => setTrimOpen(!trimOpen)}>
              <div className="drawer-trigger-left">
                <Scissors size={15} />
                <span>Trim / Clip</span>
              </div>
              <ChevronDown size={15} style={{ transform: trimOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.16s' }} />
            </button>
            {trimOpen && (
              <div className="drawer-body">
                {durationSec > 0 && (
                  <div style={{ marginBottom: 12 }}>
                    <Slider.Root
                      className="rx-slider-root"
                      min={0}
                      max={durationSec}
                      step={1}
                      value={[
                        hmsToSecs(trimStart) ?? 0,
                        hmsToSecs(trimEnd) ?? durationSec,
                      ]}
                      onValueChange={([s, e]) => {
                        setTrimStart(s > 0 ? secsToHms(s) : '');
                        setTrimEnd(e < durationSec ? secsToHms(e) : '');
                      }}
                    >
                      <Slider.Track className="rx-slider-track">
                        <Slider.Range className="rx-slider-range" />
                      </Slider.Track>
                      <Slider.Thumb className="rx-slider-thumb" aria-label="Trim start" />
                      <Slider.Thumb className="rx-slider-thumb" aria-label="Trim end" />
                    </Slider.Root>
                  </div>
                )}
                <div className="form-grid">
                  <div className="form-field">
                    <label className="form-label">Start Time</label>
                    <input className="form-input tabular" type="text" value={trimStart} onChange={e => setTrimStart(e.target.value)} placeholder="00:00:00" />
                  </div>
                  <div className="form-field">
                    <label className="form-label">End Time</label>
                    <input className="form-input tabular" type="text" value={trimEnd} onChange={e => setTrimEnd(e.target.value)} placeholder="00:05:30" />
                  </div>
                </div>
              </div>
            )}
          </div>

          )}

          {/* Advanced Drawer (Video/Audio only) */}
          {engine === 'ytdlp' && (
          <div className="drawer">
            <button className="drawer-trigger" type="button" onClick={() => setAdvancedOpen(!advancedOpen)}>
              <div className="drawer-trigger-left">
                <Settings2 size={15} />
                <span>Advanced Options</span>
              </div>
              <ChevronDown size={15} style={{ transform: advancedOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.16s' }} />
            </button>
            {advancedOpen && (
              <div className="drawer-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 550 }}>Embed Metadata</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Writes title and artist tags into the file</div>
                  </div>
                  <button className={`switch ${embedMetadata ? 'active' : ''}`} onClick={() => setEmbedMetadata(!embedMetadata)} type="button">
                    <div className="switch-knob" />
                  </button>
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 550 }}>Subtitles</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Download or embed captions</div>
                    </div>
                    <button className={`switch ${subsEnabled ? 'active' : ''}`} onClick={() => setSubsEnabled(!subsEnabled)} type="button">
                      <div className="switch-knob" />
                    </button>
                  </div>
                  {subsEnabled && (
                    <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 10 }}>
                      <div className="form-grid">
                        <div className="form-field">
                          <label className="form-label">Language</label>
                          <select className="form-select" value={subsLang} onChange={e => setSubsLang(e.target.value)}>
                            {SUB_LANGUAGES.map(l => <option key={l.value} value={l.value}>{l.label}</option>)}
                          </select>
                        </div>
                        <div className="form-field">
                          <label className="form-label">Format</label>
                          <select className="form-select" value={subsFormat} onChange={e => setSubsFormat(e.target.value)}>
                            {SUB_FORMATS.map(f => <option key={f.value} value={f.value}>{f.label}</option>)}
                          </select>
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 18, flexWrap: 'wrap' }}>
                        <label className="checkbox-row">
                          <input type="checkbox" checked={subsEmbed} onChange={e => setSubsEmbed(e.target.checked)} />
                          Embed into video
                        </label>
                        <label className="checkbox-row">
                          <input type="checkbox" checked={subsAutoGen} onChange={e => setSubsAutoGen(e.target.checked)} />
                          Include auto-generated
                        </label>
                      </div>
                    </div>
                  )}
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 550 }}>SponsorBlock</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Skip or mark sponsor segments</div>
                    </div>
                    <button className={`switch ${sbEnabled ? 'active' : ''}`} onClick={() => setSbEnabled(!sbEnabled)} type="button">
                      <div className="switch-knob" />
                    </button>
                  </div>
                  {sbEnabled && (
                    <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: 10 }}>
                      <div className="form-field">
                        <label className="form-label">Action</label>
                        <select className="form-select" value={sbAction} onChange={e => setSbAction(e.target.value)}>
                          <option value="remove">Remove from video</option>
                          <option value="mark">Mark as chapters</option>
                        </select>
                      </div>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {SPONSORBLOCK_CATS.map(cat => (
                          <button
                            key={cat.value}
                            type="button"
                            className={`preset-chip ${sbCats.includes(cat.value) ? 'active' : ''}`}
                            onClick={() => toggleSbCat(cat.value)}
                          >
                            {cat.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          )}

          {dupConfirm && (
            <div className="dup-banner">
              <div style={{ minWidth: 0, flex: 1 }}>
                <div style={{ fontSize: 13, fontWeight: 600 }}>
                  Already {dupConfirm.source === 'queue' ? 'in your Queue' : 'downloaded in History'}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {dupConfirm.match?.title || dupConfirm.match?.url}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, flexShrink: 0, flexWrap: 'wrap' }}>
                {dupConfirm.match?.filePath && onHandoff && getHandoffActions(dupConfirm.match.filePath, dupConfirm.match.format).slice(0, 2).map(action => (
                  <button
                    key={action.id}
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => onHandoff(dupConfirm.match.filePath, action)}
                  >
                    <Sparkles size={13} /> {action.label}
                  </button>
                ))}
                {dupConfirm.match?.filePath && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => window.electronAPI.showItemInFolder(dupConfirm.match.filePath)}
                  >
                    <Folder size={13} /> Show File
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-accent btn-sm"
                  onClick={() => enqueueDownload(dupConfirm.useDefaultFolder, true)}
                >
                  Download Again
                </button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setDupConfirm(null)}>
                  Cancel
                </button>
              </div>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginTop: 16 }}>
            <button className="btn btn-ghost btn-sm" onClick={() => { setMetadata(null); setDupConfirm(null); }} type="button">
              <X size={14} /> Close Output
            </button>
            <div style={{ display: 'flex', gap: 10 }}>
              <button className="btn btn-secondary btn-lg" onClick={() => enqueueDownload(false)} type="button">
              <FolderDown size={16} />
              {metadata?.type === 'playlist' ? 'Choose Folder...' : 'Save As...'}
            </button>
              <button id="add-to-queue-btn" className="btn btn-accent btn-lg btn-download-anim" onClick={() => enqueueDownload(true)} type="button">
                  <Download size={16} />
                  {metadata?.type === 'playlist'
                    ? `Quick Download (${selectAll ? metadata.entries.length : selectedVideos.length})`
                    : 'Quick Download'}
                </button>
            </div>
          </div>
        </>
      )}

      {!metadata && !loading && !error && (
        <>
        <SurfaceCard style={{ padding: '10px 14px', marginTop: 6 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12.5, color: 'var(--text-secondary)' }}>
              {cookiesBrowser && cookiesBrowser !== 'none' ? (
                sessions.browser?.locked ? (
                  <span style={{ color: 'var(--warning)', fontWeight: 500 }}>
                    ● {cookiesBrowser} locked (close browser or sign in)
                  </span>
                ) : sessions.browser?.readable ? (
                  <span style={{ color: 'var(--success)', fontWeight: 500 }}>
                    ● {cookiesBrowser} cookies active
                  </span>
                ) : (
                  <span>● {cookiesBrowser} cookies</span>
                )
              ) : (
                <span>● Public mode</span>
              )}
              {smartFolders && (
                <span style={{ color: 'var(--text-muted)' }}>· Smart Folders</span>
              )}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setSessionsOpen(!sessionsOpen)}
              >
                Sites ({SITE_SESSIONS.length})
                <ChevronDown size={13} style={{ transform: sessionsOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.18s ease' }} />
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={onOpenSettings}>
                Cookie Settings
              </button>
            </div>
          </div>

          {sessionsOpen && (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
                gap: 8,
                marginTop: 10,
                paddingTop: 10,
                borderTop: '1px solid var(--border)',
              }}
            >
              {SITE_SESSIONS.map(site => {
                const active = Boolean(sessions[site.id]);
                const viaBrowser = !active && cookiesBrowser && cookiesBrowser !== 'none' && sessions.browser?.readable;
                return (
                  <button
                    key={site.id}
                    type="button"
                    className={`session-pill ${active || viaBrowser ? 'active' : ''}`}
                    style={{ justifyContent: 'center', width: '100%' }}
                    onClick={() => signInSite(site.url)}
                    title={
                      active
                        ? `${site.label} session saved — click to refresh`
                        : viaBrowser
                          ? `Using ${cookiesBrowser} cookies`
                          : `Sign in to ${site.label}`
                    }
                  >
                    <span className="session-dot" />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{site.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </SurfaceCard>

        {(() => {
          const source = allHistory.length > 0 ? allHistory : recentHistory;
          const seen = new Set();
          const uniqueWithThumb = [];
          for (const item of source) {
            const key = item.filePath || item.url || item.id;
            if (!key || seen.has(key)) continue;
            const kind = getFileKind(item.filePath, item.format);
            const localThumb = kind === 'image' && item.filePath && window.electronAPI?.toAssetUrl?.(item.filePath);
            const resolvedThumb = localThumb || item.thumbnail;
            if (!resolvedThumb) continue;
            seen.add(key);
            uniqueWithThumb.push({ ...item, _resolvedThumb: resolvedThumb });
            if (uniqueWithThumb.length >= 10) break;
          }
          if (uniqueWithThumb.length === 0) return null;
          return (
            <div style={{ marginTop: 22 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <span className="section-label" style={{ marginBottom: 0 }}>Recent Downloads ({uniqueWithThumb.length})</span>
                <button className="btn btn-ghost btn-sm" onClick={onOpenHistory} type="button">
                  View all <ArrowUpRight size={13} />
                </button>
              </div>
              {uniqueWithThumb.length >= 4 && (
                <div style={{ marginBottom: 8 }}>
                  <CircularGallery
                    items={uniqueWithThumb.map(i => ({
                      image: i._resolvedThumb,
                      text: (i.title || 'Untitled').slice(0, 24),
                      raw: i,
                    }))}
                    bend={2}
                    borderRadius={0.23}
                    scrollEase={0.03}
                    autoScroll={1}
                    onItemClick={(card) => {
                      const item = card?.raw;
                      if (!item?.filePath) return;
                      const kind = getFileKind(item.filePath, item.format);
                      if (kind === 'image') {
                        setLightboxItem(item);
                        return;
                      }
                      if (onHandoff) {
                        onHandoff(item.filePath, { target: 'player' });
                      } else {
                        window.electronAPI.openPath(item.filePath);
                      }
                    }}
                  />
                </div>
              )}
            </div>
          );
        })()}
        </>
      )}
      {lightboxItem && (
        <div
          onClick={() => setLightboxItem(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9998,
            background: 'rgba(4, 7, 13, 0.92)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 28,
            cursor: 'zoom-out',
          }}
        >
          <img
            src={(lightboxItem.filePath && window.electronAPI?.toAssetUrl?.(lightboxItem.filePath)) || lightboxItem.thumbnail}
            alt={lightboxItem.title || ''}
            decoding="async"
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: '90vw',
              maxHeight: '86vh',
              borderRadius: 16,
              objectFit: 'contain',
              boxShadow: '0 24px 80px rgba(0, 0, 0, 0.65)',
              cursor: 'default',
            }}
          />
          <button
            type="button"
            onClick={() => setLightboxItem(null)}
            aria-label="Close image"
            style={{
              position: 'fixed',
              top: 18,
              right: 22,
              background: 'transparent',
              border: 'none',
              color: 'rgba(255, 255, 255, 0.72)',
              fontSize: 22,
              cursor: 'pointer',
              padding: 8,
            }}
          >
            ✕
          </button>
        </div>
      )}
    </div>
  );
}
