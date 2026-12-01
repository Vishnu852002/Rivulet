import React, { useState, useEffect } from 'react';
import * as Slider from '@radix-ui/react-slider';
import { motion } from 'motion/react';
import { toast } from 'sonner';
import {
  Clapperboard, FileVideo, Scissors, Minimize2, RefreshCw, Folder,
  ExternalLink, X, ArrowRight, Volume2, Layers, Plus, CheckCircle2, AlertCircle,
} from 'lucide-react';
import RadixSelect from '../components/RadixSelect';
import StudioPlayer from '../components/StudioPlayer';

const STUDIO_MODES = [
  { id: 'convert', label: 'Convert Format', icon: RefreshCw },
  { id: 'compress', label: 'Compress to Size', icon: Minimize2 },
  { id: 'trim', label: 'Trim / Cut', icon: Scissors },
  { id: 'normalize', label: 'Normalize Audio', icon: Volume2 },
];

const OUTPUT_FORMATS = [
  { value: 'mp4', label: 'MP4 (H.264)' },
  { value: 'webm', label: 'WEBM (VP9)' },
  { value: 'mp3', label: 'MP3 Audio' },
  { value: 'm4a', label: 'M4A Audio' },
  { value: 'flac', label: 'FLAC Lossless' },
  { value: 'wav', label: 'WAV Uncompressed' },
  { value: 'gif', label: 'Animated GIF' },
];

const NORMALIZE_FORMATS = [
  { value: 'same', label: 'Keep Original Format' },
  { value: 'mp3', label: 'MP3 Audio' },
  { value: 'm4a', label: 'M4A Audio' },
  { value: 'flac', label: 'FLAC Lossless' },
  { value: 'wav', label: 'WAV Uncompressed' },
  { value: 'mp4', label: 'MP4 Video' },
];

const SIZE_PRESETS = [8, 25, 50, 100];

function secsToHms(sec) {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function hmsToSecs(str) {
  if (!str) return null;
  const parts = str.trim().split(':').map(Number);
  if (parts.some(isNaN)) return null;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0];
}

export default function MediaStudio({ downloadFolder, externalFile, onConsumeExternalFile }) {
  const [file, setFile] = useState(null);
  const [batchQueue, setBatchQueue] = useState([]);
  const [mode, setMode] = useState('convert');
  const [outputFormat, setOutputFormat] = useState('mp4');
  const [normalizeFormat, setNormalizeFormat] = useState('same');
  const [trimSilence, setTrimSilence] = useState(false);
  const [targetSizeMb, setTargetSizeMb] = useState('25');
  const [trimStart, setTrimStart] = useState('');
  const [trimEnd, setTrimEnd] = useState('');
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [outputPath, setOutputPath] = useState('');

  useEffect(() => {
    if (!externalFile) return;
    const payload = typeof externalFile === 'string' ? { filePath: externalFile } : externalFile;
    if (!payload?.filePath) return;
    const name = payload.filePath.split(/[\\/]/).pop() || payload.filePath;
    setFile({ filePath: payload.filePath, fileName: name, duration: 0, size: 0 });
    setBatchQueue([]);
    if (payload.mode) setMode(payload.mode);
    if (payload.outputFormat) setOutputFormat(payload.outputFormat);
    setOutputPath('');
    setProgress(0);
    setTrimStart('');
    setTrimEnd('');
    onConsumeExternalFile?.();
  }, [externalFile, onConsumeExternalFile]);

  useEffect(() => {
    const off = window.electronAPI.onStudioProgress?.((p) => {
      setProgress(p.percentage || 0);
    });
    return () => { if (off) off(); };
  }, []);

  const handlePickFile = async () => {
    const res = await window.electronAPI.selectMediaFile();
    if (res && res.filePath) {
      setFile(res);
      setBatchQueue([]);
      setOutputPath('');
      setProgress(0);
      setTrimStart('');
      setTrimEnd(res.duration > 0 ? secsToHms(res.duration) : '');
    }
  };

  const handlePickBatch = async () => {
    const paths = await window.electronAPI.selectMultipleFiles([
      { name: 'Media Files', extensions: ['mp4', 'mkv', 'webm', 'mov', 'avi', 'mp3', 'm4a', 'wav', 'flac', 'ogg'] },
    ]);
    if (!paths || paths.length === 0) return;
    if (paths.length === 1) {
      const name = paths[0].split(/[\\/]/).pop() || paths[0];
      setFile({ filePath: paths[0], fileName: name, duration: 0, size: 0 });
      setBatchQueue([]);
    } else {
      setBatchQueue(paths.map((p, idx) => ({
        id: `${Date.now()}_${idx}`,
        filePath: p,
        name: p.split(/[\\/]/).pop() || p,
        status: 'waiting',
        outPath: '',
        error: '',
      })));
      setFile(null);
    }
    setOutputPath('');
    setProgress(0);
  };

  const runSingleTask = async (inputPath) => {
    return window.electronAPI.runStudioTask({
      inputPath,
      mode,
      outputFormat: mode === 'normalize' ? normalizeFormat : outputFormat,
      targetSizeMb: Number(targetSizeMb) || 25,
      trimStart: mode === 'trim' ? trimStart : '',
      trimEnd: mode === 'trim' ? trimEnd : '',
      trimSilence: mode === 'normalize' ? trimSilence : false,
      outputDir: downloadFolder || undefined,
    });
  };

  const handleRun = async () => {
    if (batchQueue.length > 0) {
      setRunning(true);
      let okCount = 0;
      for (let i = 0; i < batchQueue.length; i += 1) {
        const item = batchQueue[i];
        setProgress(0);
        setBatchQueue(prev => prev.map((x, idx) => idx === i ? { ...x, status: 'running' } : x));
        try {
          const res = await runSingleTask(item.filePath);
          if (res.success) {
            okCount += 1;
            setBatchQueue(prev => prev.map((x, idx) => idx === i ? { ...x, status: 'done', outPath: res.filePath } : x));
          } else {
            setBatchQueue(prev => prev.map((x, idx) => idx === i ? { ...x, status: 'error', error: res.error || 'Failed' } : x));
          }
        } catch (e) {
          setBatchQueue(prev => prev.map((x, idx) => idx === i ? { ...x, status: 'error', error: e.message || 'Failed' } : x));
        }
      }
      setRunning(false);
      toast.success(`Batch finished: ${okCount}/${batchQueue.length} files processed`);
      return;
    }

    if (!file?.filePath) return;
    setRunning(true);
    setProgress(0);
    setOutputPath('');
    try {
      const res = await runSingleTask(file.filePath);
      if (res.success) {
        setOutputPath(res.filePath);
        toast.success('Media Studio finished!', {
          action: {
            label: 'Open Folder',
            onClick: () => window.electronAPI.showItemInFolder(res.filePath),
          },
        });
      } else {
        toast.error(res.error || 'FFmpeg failed');
      }
    } catch (e) {
      toast.error(e.message || 'FFmpeg failed');
    } finally {
      setRunning(false);
    }
  };

  const durationSec = Number(file?.duration || 0);
  const hasSelection = Boolean(file) || batchQueue.length > 0;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Media Studio</h1>
          <p className="page-subtitle">Preview, trim, normalize, compress, or batch-process with bundled ffmpeg</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-secondary btn-sm" onClick={handlePickBatch} type="button" disabled={running}>
            <Layers size={14} /> Batch Files
          </button>
        </div>
      </div>

      <div className="mode-bar">
        {STUDIO_MODES.map(m => {
          const Icon = m.icon;
          const active = mode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className={`mode-btn ${active ? 'active' : ''}`}
            >
              {active && (
                <motion.span
                  layoutId="studio-mode-pill"
                  className="mode-active-pill"
                  transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                />
              )}
              <Icon size={14} /> {m.label}
            </button>
          );
        })}
      </div>

      {!hasSelection ? (
        <div className="empty-dropzone glass-panel" style={{ padding: '42px 24px' }}>
          <Clapperboard size={26} style={{ color: 'var(--accent)', marginBottom: 10 }} />
          <div className="empty-title">Choose a video, audio track, or batch</div>
          <div className="empty-sub">
            100% offline with ffmpeg.exe — preview clips, normalize audio loudness, shrink for Discord, or batch convert.
          </div>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
            <button className="btn btn-accent" onClick={handlePickFile} type="button">
              <FileVideo size={15} /> Select Media File
            </button>
            <button className="btn btn-secondary" onClick={handlePickBatch} type="button">
              <Layers size={15} /> Select Batch
            </button>
          </div>
        </div>
      ) : (
        <div className="surface surface-padded glass-panel" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {file && (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {file.filePath.split(/[\\/]/).pop()}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }} className="tabular">
                    {file.filePath} {durationSec > 0 ? `· ${secsToHms(durationSec)}` : ''}
                  </div>
                </div>
                <button className="btn btn-secondary btn-sm" onClick={handlePickFile} type="button" disabled={running}>
                  Change File
                </button>
              </div>

              <StudioPlayer
                filePath={file.filePath}
                fileName={file.fileName || file.filePath.split(/[\\/]/).pop()}
                trimStartSec={hmsToSecs(trimStart) ?? 0}
                trimEndSec={hmsToSecs(trimEnd) ?? durationSec}
                onSetTrimStart={(sec) => {
                  setMode('trim');
                  setTrimStart(secsToHms(sec));
                }}
                onSetTrimEnd={(sec) => {
                  setMode('trim');
                  setTrimEnd(secsToHms(sec));
                }}
                onDurationDetected={(dur) => {
                  if (dur > 0 && (!file.duration || Math.abs(file.duration - dur) > 1)) {
                    setFile(prev => (prev ? { ...prev, duration: dur } : prev));
                    if (!trimEnd) setTrimEnd(secsToHms(dur));
                  }
                }}
              />
            </>
          )}

          {batchQueue.length > 0 && (
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <span className="section-label" style={{ marginBottom: 0 }}>
                  Batch Queue ({batchQueue.length} files)
                </span>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button className="btn btn-secondary btn-sm" onClick={handlePickBatch} type="button" disabled={running}>
                    <Plus size={13} /> Replace List
                  </button>
                  <button className="btn btn-ghost btn-sm" onClick={() => setBatchQueue([])} type="button" disabled={running}>
                    Clear
                  </button>
                </div>
              </div>
              <div className="list-stack" style={{ maxHeight: 220, overflowY: 'auto' }}>
                {batchQueue.map(item => (
                  <div key={item.id} className="list-row" style={{ padding: '8px 12px' }}>
                    <FileVideo size={15} style={{ color: 'var(--accent)', flexShrink: 0 }} />
                    <div className="list-body">
                      <div className="list-title" style={{ fontSize: 12.5 }}>{item.name}</div>
                    </div>
                    <div className="list-actions">
                      {item.status === 'waiting' && <span className="pill">Waiting</span>}
                      {item.status === 'running' && <span className="pill pill-accent">Running</span>}
                      {item.status === 'done' && (
                        <>
                          <span className="pill pill-success"><CheckCircle2 size={11} /> Done</span>
                          {item.outPath && (
                            <button className="btn-icon" onClick={() => window.electronAPI.showItemInFolder(item.outPath)} title="Show in Folder" type="button">
                              <Folder size={13} />
                            </button>
                          )}
                        </>
                      )}
                      {item.status === 'error' && <span className="pill pill-error"><AlertCircle size={11} /> Error</span>}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {file && (
            <motion.div
              className="io-preview"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2 }}
            >
              <div className="io-box">
                <div className={`io-thumb ${running ? 'is-blurred' : ''}`}>
                  <FileVideo size={20} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 600 }}>Source</div>
                  <div style={{ fontSize: 12.5, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {file.filePath.split(/[\\/]/).pop()}
                  </div>
                </div>
              </div>

              <div className={`io-arrow ${running ? 'is-flowing' : ''}`}>
                <ArrowRight size={15} />
              </div>

              <div className="io-box">
                <div className="io-thumb">
                  <div className={`studio-eq ${running ? 'is-active' : ''}`} aria-hidden="true">
                    <span /><span /><span /><span />
                  </div>
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 600 }}>
                    {outputPath ? 'Output Ready' : 'Expected Output'}
                  </div>
                  <div style={{ fontSize: 12.5, fontWeight: 600, color: outputPath ? 'var(--success)' : 'var(--accent)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {mode === 'compress'
                      ? `MP4 · ~${targetSizeMb || 25} MB`
                      : mode === 'trim'
                        ? `Clip (${trimStart || '00:00:00'} → ${trimEnd || 'End'})`
                        : mode === 'normalize'
                          ? `EBU R128 Normalized (${normalizeFormat.toUpperCase()})`
                          : `${outputFormat.toUpperCase()} Output`}
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {mode === 'convert' && (
            <div className="form-field">
              <label className="form-label">Output Format</label>
              <RadixSelect value={outputFormat} onValueChange={setOutputFormat} options={OUTPUT_FORMATS} />
            </div>
          )}

          {mode === 'compress' && (
            <div>
              <label className="form-label" style={{ display: 'block', marginBottom: 8 }}>Target File Size (MB)</label>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                {SIZE_PRESETS.map(mb => (
                  <button
                    key={mb}
                    type="button"
                    className={`preset-chip ${Number(targetSizeMb) === mb ? 'active' : ''}`}
                    onClick={() => setTargetSizeMb(String(mb))}
                  >
                    {mb} MB {mb === 25 ? '(Discord)' : ''}
                  </button>
                ))}
                <input
                  className="form-input tabular"
                  type="number"
                  min="2"
                  value={targetSizeMb}
                  onChange={e => setTargetSizeMb(e.target.value)}
                  style={{ width: 90 }}
                />
              </div>
            </div>
          )}

          {mode === 'trim' && (
            <div>
              {durationSec > 0 && (
                <Slider.Root
                  className="rx-slider-root"
                  min={0}
                  max={durationSec}
                  step={1}
                  value={[hmsToSecs(trimStart) ?? 0, hmsToSecs(trimEnd) ?? durationSec]}
                  onValueChange={([s, e]) => {
                    setTrimStart(s > 0 ? secsToHms(s) : '');
                    setTrimEnd(e < durationSec ? secsToHms(e) : '');
                  }}
                >
                  <Slider.Track className="rx-slider-track">
                    <Slider.Range className="rx-slider-range" />
                  </Slider.Track>
                  <Slider.Thumb className="rx-slider-thumb" />
                  <Slider.Thumb className="rx-slider-thumb" />
                </Slider.Root>
              )}
              <div className="form-grid">
                <div className="form-field">
                  <label className="form-label">Start Time</label>
                  <input className="form-input tabular" value={trimStart} onChange={e => setTrimStart(e.target.value)} placeholder="00:00:00" />
                </div>
                <div className="form-field">
                  <label className="form-label">End Time</label>
                  <input className="form-input tabular" value={trimEnd} onChange={e => setTrimEnd(e.target.value)} placeholder={durationSec > 0 ? secsToHms(durationSec) : '00:01:00'} />
                </div>
              </div>
            </div>
          )}

          {mode === 'normalize' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="form-field">
                <label className="form-label">Output Format</label>
                <RadixSelect value={normalizeFormat} onValueChange={setNormalizeFormat} options={NORMALIZE_FORMATS} />
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 9, fontSize: 13, color: 'var(--text-secondary)', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={trimSilence}
                  onChange={e => setTrimSilence(e.target.checked)}
                  style={{ accentColor: 'var(--accent)', width: 15, height: 15 }}
                />
                Trim leading dead silence automatically
              </label>
            </div>
          )}

          {running && (
            <div className="progress-wrap">
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${Math.min(100, progress)}%` }} />
              </div>
              <div className="progress-meta">
                <span>Processing with ffmpeg...</span>
                <span className="tabular">{progress.toFixed(0)}%</span>
              </div>
            </div>
          )}

          {outputPath && !running && (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', borderRadius: 8, background: 'var(--success-soft)', border: '1px solid rgba(52,211,153,0.25)' }}>
              <span style={{ fontSize: 12.5, color: 'var(--success)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                Saved: {outputPath}
              </span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button className="btn-icon" onClick={() => window.electronAPI.openPath(outputPath)} title="Open File" type="button">
                  <ExternalLink size={14} />
                </button>
                <button className="btn-icon" onClick={() => window.electronAPI.showItemInFolder(outputPath)} title="Show in Folder" type="button">
                  <Folder size={14} />
                </button>
              </div>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            {running ? (
              <button className="btn btn-danger" onClick={() => window.electronAPI.cancelStudioTask()} type="button">
                <X size={15} /> Cancel
              </button>
            ) : (
              <button className="btn btn-accent btn-lg btn-download-anim" onClick={handleRun} type="button">
                <Clapperboard size={16} /> {batchQueue.length > 0 ? `Process ${batchQueue.length} Files` : 'Process Media'}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
