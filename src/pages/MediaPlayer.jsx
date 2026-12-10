import React, { useState, useEffect, useMemo, useCallback } from 'react';
import DropZone from '../components/DropZone';
import {
  Play, Upload, Subtitles, ShieldAlert, Scissors, Search, Smartphone, Folder, Film, Check,
} from 'lucide-react';
import { toast } from 'sonner';
import PageHeader from '../components/PageHeader';
import SurfaceCard from '../components/SurfaceCard';
import StudioPlayer from '../components/StudioPlayer';
import SquishSwitch from '../components/reactbits/SquishSwitch';

function parseTimestamp(ts) {
  const clean = ts.trim().replace(',', '.');
  const parts = clean.split(':').map(Number);
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return Number(clean) || 0;
}

function parseSubtitles(text = '') {
  if (!text) return [];
  const blocks = text.replace(/\r\n/g, '\n').replace(/^WEBVTT[^\n]*\n+/, '').split(/\n{2,}/);
  const cues = [];
  for (const block of blocks) {
    const lines = block.split('\n').map(l => l.trim()).filter(Boolean);
    const arrowIdx = lines.findIndex(l => l.includes('-->'));
    if (arrowIdx === -1) continue;
    const [startStr, endStr] = lines[arrowIdx].split('-->').map(s => s.trim().split(' ')[0]);
    const start = parseTimestamp(startStr);
    const end = parseTimestamp(endStr);
    const body = lines.slice(arrowIdx + 1).join(' ').replace(/<[^>]+>/g, '').trim();
    if (body && Number.isFinite(start) && Number.isFinite(end)) {
      cues.push({ start, end, text: body });
    }
  }
  return cues;
}

function formatTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const total = Math.floor(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function secsToHms(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

function extractYouTubeId(input = '') {
  const trimmed = input.trim();
  if (/^[a-zA-Z0-9_-]{11}$/.test(trimmed)) return trimmed;
  const m = trimmed.match(/(?:v=|youtu\.be\/|shorts\/|embed\/)([a-zA-Z0-9_-]{11})/);
  return m ? m[1] : '';
}

export default function MediaPlayer({
  externalFile,
  onConsumeExternalFile,
  history = [],
  downloadFolder,
  onSharePhone,
  proMode = false,
}) {
  const [filePath, setFilePath] = useState('');
  const [fileName, setFileName] = useState('');
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [externalSeek, setExternalSeek] = useState(null);

  const [toolTab, setToolTab] = useState('captions');
  const [cues, setCues] = useState([]);
  const [subQuery, setSubQuery] = useState('');
  const [showCaptions, setShowCaptions] = useState(true);

  const [ytInput, setYtInput] = useState('');
  const [sbSegments, setSbSegments] = useState([]);
  const [autoSkipSb, setAutoSkipSb] = useState(true);
  const [sbLoading, setSbLoading] = useState(false);

  const [aspectRatio, setAspectRatio] = useState('16:9');
  const [trimStartSec, setTrimStartSec] = useState(0);
  const [trimEndSec, setTrimEndSec] = useState(0);
  const [exporting, setExporting] = useState(false);
  const [lastExportPath, setLastExportPath] = useState('');

  const loadMediaFile = useCallback(async (path) => {
    if (!path) return;
    const cleanPath = String(path).trim().replace(/^["']|["']$/g, '');
    if (!/\.[a-z0-9]{2,5}$/i.test(cleanPath)) {
      toast.error('This entry points to a folder rather than a media file — use Open Media');
      return;
    }
    const name = cleanPath.split(/[\\/]/).pop() || cleanPath;
    setFilePath(cleanPath);
    setFileName(name);
    setCurrentTime(0);
    setTrimStartSec(0);
    setTrimEndSec(0);
    setLastExportPath('');
    setSbSegments([]);

    const histMatch = history.find(h => h.filePath === path && h.url);
    if (histMatch?.url) setYtInput(histMatch.url);

    const sub = await window.electronAPI.findSidecarSubtitles?.(path);
    if (sub?.success && sub.content) {
      setCues(parseSubtitles(sub.content));
    } else {
      setCues([]);
    }
  }, [history]);

  useEffect(() => {
    if (!externalFile) return;
    const p = typeof externalFile === 'string' ? externalFile : externalFile.filePath;
    if (p) loadMediaFile(p);
    onConsumeExternalFile?.();
  }, [externalFile, loadMediaFile, onConsumeExternalFile]);

  const handlePickFile = async () => {
    const res = await window.electronAPI.selectMediaFile?.();
    if (res?.filePath) loadMediaFile(res.filePath);
  };

  const handlePickSubtitle = async () => {
    const paths = await window.electronAPI.selectMultipleFiles?.([
      { name: 'Subtitles', extensions: ['srt', 'vtt', 'ass'] },
    ]);
    if (!paths || paths.length === 0) return;
    const res = await window.electronAPI.readTextFile?.(paths[0]);
    if (res?.success) {
      const parsed = parseSubtitles(res.content);
      setCues(parsed);
      toast.success(`Loaded ${parsed.length} subtitle cues`);
    } else {
      toast.error(res?.error || 'Could not read subtitle file');
    }
  };

  const handleFrameGrab = async (bytes, ts) => {
    if (!filePath || !bytes?.length) return;
    const res = await window.electronAPI.saveFrameGrab?.(filePath, bytes, ts);
    if (res?.success) {
      toast.success('Frame snapshot saved', {
        description: res.filePath,
        action: {
          label: 'Folder',
          onClick: () => window.electronAPI.showItemInFolder(res.filePath),
        },
      });
    } else {
      toast.error(res?.error || 'Failed to save frame');
    }
  };

  const handleFetchSponsorBlock = async () => {
    const vid = extractYouTubeId(ytInput);
    if (!vid) {
      toast.error('Enter a valid YouTube URL or 11-character Video ID');
      return;
    }
    setSbLoading(true);
    try {
      const res = await window.electronAPI.fetchSponsorBlock?.(vid);
      if (res?.success) {
        const segs = Array.isArray(res.segments) ? res.segments : [];
        setSbSegments(segs);
        toast[segs.length > 0 ? 'success' : 'info'](
          segs.length > 0 ? `Found ${segs.length} SponsorBlock segments` : 'No SponsorBlock segments for this video'
        );
      } else {
        toast.error(res?.error || 'SponsorBlock lookup failed');
      }
    } finally {
      setSbLoading(false);
    }
  };

  const handleCutSponsors = async () => {
    if (!filePath || sbSegments.length === 0) return;
    setExporting(true);
    try {
      const skipRanges = sbSegments.map(s => [Number(s.segment[0]), Number(s.segment[1])]);
      const res = await window.electronAPI.runStudioTask({
        inputPath: filePath,
        mode: 'cut-sponsors',
        outputFormat: 'mp4',
        outputDir: downloadFolder || '',
        skipRanges,
      });
      if (res?.success) {
        setLastExportPath(res.filePath);
        toast.success('Exported sponsor-free video');
      } else {
        toast.error(res?.error || 'Failed to cut sponsors');
      }
    } finally {
      setExporting(false);
    }
  };

  const handleExportClip = async () => {
    if (!filePath) return;
    setExporting(true);
    try {
      const res = await window.electronAPI.runStudioTask({
        inputPath: filePath,
        mode: 'trim',
        outputFormat: 'mp4',
        trimStart: trimStartSec > 0 ? secsToHms(trimStartSec) : '',
        trimEnd: trimEndSec > trimStartSec && trimEndSec < duration ? secsToHms(trimEndSec) : '',
        aspectRatio,
        outputDir: downloadFolder || '',
      });
      if (res?.success) {
        setLastExportPath(res.filePath);
        toast.success(`Exported ${aspectRatio} clip`);
      } else {
        toast.error(res?.error || 'Clip export failed');
      }
    } finally {
      setExporting(false);
    }
  };

  const activeCaption = useMemo(() => {
    if (!showCaptions || cues.length === 0) return '';
    const hit = cues.find(c => currentTime >= c.start && currentTime <= c.end);
    return hit ? hit.text : '';
  }, [showCaptions, cues, currentTime]);

  const filteredCues = useMemo(() => {
    const q = subQuery.trim().toLowerCase();
    if (!q) return cues.slice(0, 120);
    return cues.filter(c => c.text.toLowerCase().includes(q)).slice(0, 120);
  }, [cues, subQuery]);

  const recentPlayable = useMemo(
    () => history.filter(h => h.filePath && !/\.(jpg|jpeg|png|webp|gif|bmp|pdf)$/i.test(h.filePath)).slice(0, 6),
    [history]
  );

  return (
    <div>
      <PageHeader
        title="Media Player"
        subtitle="Frame-accurate playback (N/P step, S snapshot), live transcript search, SponsorBlock & Smart Clipper"
        right={
          <div style={{ display: 'flex', gap: 8 }}>
            {filePath && onSharePhone && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => onSharePhone([filePath])}>
                <Smartphone size={13} /> Phone Drop
              </button>
            )}
            <button type="button" className="btn btn-accent btn-sm" onClick={handlePickFile}>
              <Upload size={13} /> Open Media
            </button>
          </div>
        }
      />

      {!filePath ? (
        <SurfaceCard style={{ padding: '28px 22px', textAlign: 'center' }}>
          <Play size={26} style={{ color: 'var(--accent)', marginBottom: 8 }} />
          <div className="empty-title">Open a video or audio track</div>
          <div className="empty-sub" style={{ marginBottom: 16 }}>
            Supports speed control, N/P frame stepping, S frame snapshots, captions search, SponsorBlock & 9:16 Smart Clipper.
          </div>
          <DropZone
            label="Drop video, audio, or image here or click to browse"
            hint="Supports MP4, MKV, MOV, WebM, MP3, WAV, FLAC, PNG, JPG"
            onClick={handlePickFile}
          />

          {recentPlayable.length > 0 && (
            <div style={{ marginTop: 22, textAlign: 'left' }}>
              <div className="section-label">Jump Back In</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 8 }}>
                {recentPlayable.map((item, idx) => (
                  <button
                    key={item.id || idx}
                    type="button"
                    className="bento-tile"
                    style={{ padding: 10, display: 'flex', alignItems: 'center', gap: 10 }}
                    onClick={() => loadMediaFile(item.filePath)}
                  >
                    <Film size={15} style={{ color: 'var(--accent)', flexShrink: 0 }} />
                    <span style={{ fontSize: 12.5, fontWeight: 550, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {item.title || 'Untitled'}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </SurfaceCard>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <StudioPlayer
            filePath={filePath}
            fileName={fileName}
            trimStartSec={toolTab === 'clipper' ? trimStartSec : 0}
            trimEndSec={toolTab === 'clipper' ? trimEndSec : 0}
            onSetTrimStart={setTrimStartSec}
            onSetTrimEnd={setTrimEndSec}
            onDurationDetected={(d) => {
              setDuration(d);
              if (!trimEndSec) setTrimEndSec(d);
            }}
            onTimeChange={setCurrentTime}
            externalSeek={externalSeek}
            activeCaption={activeCaption}
            sponsorSegments={sbSegments}
            autoSkipSponsors={autoSkipSb}
            aspectOverlay={toolTab === 'clipper' ? aspectRatio : '16:9'}
            enableProControls={true}
            onFrameGrab={handleFrameGrab}
          />

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <div className="mode-switch" style={{ marginBottom: 0 }}>
              {[
                { id: 'captions', label: `Captions (${cues.length})`, icon: Subtitles },
                ...(proMode ? [
                  { id: 'sponsorblock', label: `SponsorBlock (${sbSegments.length})`, icon: ShieldAlert },
                  { id: 'clipper', label: 'Smart Clipper', icon: Scissors },
                ] : []),
              ].map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  className={`mode-btn ${toolTab === id ? 'active' : ''}`}
                  onClick={() => setToolTab(id)}
                >
                  {toolTab === id && <div className="mode-active-pill" />}
                  <Icon size={13} />
                  <span>{label}</span>
                </button>
              ))}
            </div>
            {proMode && (
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                Keys: <code>Space</code> Play · <code>N</code>/<code>P</code> Frame · <code>S</code> Snapshot · <code>I</code>/<code>O</code> Trim
              </div>
            )}
          </div>

          {toolTab === 'captions' && (
            <SurfaceCard style={{ padding: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 12, flexWrap: 'wrap' }}>
                <div style={{ position: 'relative', flex: 1, minWidth: 200 }}>
                  <Search size={13} style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                  <input
                    className="form-input"
                    style={{ paddingLeft: 30 }}
                    value={subQuery}
                    onChange={e => setSubQuery(e.target.value)}
                    placeholder="Search transcript to jump to timestamp..."
                  />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: 'var(--text-secondary)' }}>
                    <SquishSwitch checked={showCaptions} onChange={setShowCaptions} />
                    Show overlay
                  </label>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={handlePickSubtitle}>
                    Load .SRT / .VTT
                  </button>
                </div>
              </div>
              {filteredCues.length === 0 ? (
                <div style={{ fontSize: 12.5, color: 'var(--text-muted)', padding: '10px 0' }}>
                  No subtitle file loaded. Click <strong>Load .SRT / .VTT</strong> (sidecar subtitles next to the video load automatically).
                </div>
              ) : (
                <div className="playlist-list" style={{ maxHeight: 210 }}>
                  {filteredCues.map((c, idx) => {
                    const active = currentTime >= c.start && currentTime <= c.end;
                    return (
                      <button
                        key={idx}
                        type="button"
                        className="playlist-row"
                        style={{
                          width: '100%',
                          textAlign: 'left',
                          border: 'none',
                          cursor: 'pointer',
                          background: active ? 'var(--accent-soft)' : 'transparent',
                          color: active ? 'var(--accent)' : 'var(--text-primary)',
                        }}
                        onClick={() => setExternalSeek({ sec: c.start, nonce: Date.now() })}
                      >
                        <span className="tabular" style={{ fontSize: 11.5, color: 'var(--text-muted)', width: 52, flexShrink: 0 }}>
                          {formatTime(c.start)}
                        </span>
                        <span style={{ fontSize: 12.5 }}>{c.text}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </SurfaceCard>
          )}

          {toolTab === 'sponsorblock' && (
            <SurfaceCard style={{ padding: 16 }}>
              <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
                <input
                  className="form-input"
                  style={{ flex: 1, minWidth: 220 }}
                  value={ytInput}
                  onChange={e => setYtInput(e.target.value)}
                  placeholder="Paste YouTube URL or Video ID..."
                />
                <button type="button" className="btn btn-secondary btn-sm" onClick={handleFetchSponsorBlock} disabled={sbLoading}>
                  {sbLoading ? 'Checking...' : 'Fetch Segments'}
                </button>
                {sbSegments.length > 0 && (
                  <button type="button" className="btn btn-accent btn-sm" onClick={handleCutSponsors} disabled={exporting}>
                    {exporting ? 'Cutting...' : 'Cut Sponsors & Export'}
                  </button>
                )}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, color: 'var(--text-secondary)' }}>
                  <SquishSwitch checked={autoSkipSb} onChange={setAutoSkipSb} />
                  Auto-skip sponsor segments during playback
                </label>
              </div>
              {sbSegments.length > 0 && (
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {sbSegments.map((seg, i) => (
                    <button
                      key={i}
                      type="button"
                      className="preset-chip"
                      onClick={() => setExternalSeek({ sec: seg.segment[0], nonce: Date.now() })}
                    >
                      <span style={{ width: 7, height: 7, borderRadius: 99, background: '#22c55e' }} />
                      {seg.category} ({formatTime(seg.segment[0])}–{formatTime(seg.segment[1])})
                    </button>
                  ))}
                </div>
              )}
            </SurfaceCard>
          )}

          {toolTab === 'clipper' && (
            <SurfaceCard style={{ padding: 16 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap', marginBottom: 12 }}>
                <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <span style={{ fontSize: 12, color: 'var(--text-secondary)', marginRight: 4 }}>Aspect Crop:</span>
                  {['16:9', '9:16', '1:1'].map(ar => (
                    <button
                      key={ar}
                      type="button"
                      className={`preset-chip ${aspectRatio === ar ? 'active' : ''}`}
                      onClick={() => setAspectRatio(ar)}
                    >
                      {ar === '9:16' ? '9:16 Reels/Shorts' : ar === '1:1' ? '1:1 Square' : '16:9 Wide'}
                    </button>
                  ))}
                </div>
                <button type="button" className="btn btn-accent btn-sm" onClick={handleExportClip} disabled={exporting}>
                  <Scissors size={13} /> {exporting ? 'Exporting...' : 'Export Clip'}
                </button>
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }} className="tabular">
                Range: <strong>{formatTime(trimStartSec)}</strong> → <strong>{formatTime(trimEndSec || duration)}</strong>
                {' '}(press <code>I</code> / <code>O</code> or use In / Out buttons on the player)
              </div>
            </SurfaceCard>
          )}

          {lastExportPath && (
            <SurfaceCard style={{ padding: '12px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: 12.5, color: 'var(--success)', display: 'flex', alignItems: 'center', gap: 6 }}>
                <Check size={14} /> Saved: {lastExportPath}
              </span>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => window.electronAPI.showItemInFolder(lastExportPath)}>
                <Folder size={13} /> Show in Folder
              </button>
            </SurfaceCard>
          )}
        </div>
      )}
    </div>
  );
}
