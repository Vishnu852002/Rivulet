import React, { useState, useEffect } from 'react';
import * as Slider from '@radix-ui/react-slider';
import { motion } from 'motion/react';
import { toast } from 'sonner';
import { Clapperboard, FileVideo, Scissors, Minimize2, RefreshCw, Folder, ExternalLink, X, ArrowRight, Sparkles } from 'lucide-react';
import RadixSelect from '../components/RadixSelect';

const STUDIO_MODES = [
  { id: 'convert', label: 'Convert Format', icon: RefreshCw },
  { id: 'compress', label: 'Compress to Size', icon: Minimize2 },
  { id: 'trim', label: 'Trim / Cut', icon: Scissors },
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
  const [mode, setMode] = useState('convert');
  const [outputFormat, setOutputFormat] = useState('mp4');
  const [targetSizeMb, setTargetSizeMb] = useState('25');
  const [trimStart, setTrimStart] = useState('');
  const [trimEnd, setTrimEnd] = useState('');
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [outputPath, setOutputPath] = useState('');

  useEffect(() => {
    if (!externalFile) return;
    const name = externalFile.split(/[\\/]/).pop() || externalFile;
    setFile({ filePath: externalFile, fileName: name, duration: 0, size: 0 });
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
      setOutputPath('');
      setProgress(0);
      setTrimStart('');
      setTrimEnd(res.duration > 0 ? secsToHms(res.duration) : '');
    }
  };

  const handleRun = async () => {
    if (!file?.filePath) return;
    setRunning(true);
    setProgress(0);
    setOutputPath('');
    try {
      const res = await window.electronAPI.runStudioTask({
        inputPath: file.filePath,
        mode,
        outputFormat,
        targetSizeMb: Number(targetSizeMb) || 25,
        trimStart: mode === 'trim' ? trimStart : '',
        trimEnd: mode === 'trim' ? trimEnd : '',
        outputDir: downloadFolder || undefined,
      });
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

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Media Studio</h1>
          <p className="page-subtitle">Convert, compress, or trim local files using bundled ffmpeg</p>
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

      {!file ? (
        <div className="empty-dropzone" style={{ padding: '42px 24px' }}>
          <Clapperboard size={26} style={{ color: 'var(--accent)', marginBottom: 10 }} />
          <div className="empty-title">Choose a local video or audio file</div>
          <div className="empty-sub">
            Works 100% offline with ffmpeg.exe — shrink videos for Discord, extract MP3s, or cut clips.
          </div>
          <button className="btn btn-accent" onClick={handlePickFile} type="button">
            <FileVideo size={15} /> Select Media File
          </button>
        </div>
      ) : (
        <div className="surface surface-padded" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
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
                      : `${outputFormat.toUpperCase()} Output`}
                </div>
              </div>
            </div>
          </motion.div>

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
                  <Clapperboard size={16} /> Process Media
                </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
