import React, { useState, useEffect } from 'react';
import DropZone from '../components/DropZone';
import * as Slider from '@radix-ui/react-slider';
import { motion } from 'motion/react';
import { toast } from 'sonner';
import {
  Clapperboard, FileVideo, Scissors, Minimize2, RefreshCw, Folder,
  ExternalLink, X, ArrowRight, Volume2, Layers, Plus, CheckCircle2, AlertCircle, Pencil,
} from 'lucide-react';
import { SegmentedControl, Button } from 'glisse';
import RadixSelect from '../components/RadixSelect';
import StudioPlayer from '../components/StudioPlayer';
import SplitCompare from '../components/SplitCompare';
import PageHeader from '../components/PageHeader';

const STUDIO_MODES = [
  { id: 'convert', label: 'Convert', icon: RefreshCw },
  { id: 'compress', label: 'Compress', icon: Minimize2 },
  { id: 'trim', label: 'Trim / Cut', icon: Scissors },
  { id: 'normalize', label: 'Normalize', icon: Volume2 },
  { id: 'cover-video', label: 'Cover → Video', icon: FileVideo },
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

export default function MediaStudio({ downloadFolder, externalFile, onConsumeExternalFile, proMode = false }) {
  const displayModes = STUDIO_MODES.map(m => {
    if (proMode) return m;
    if (m.id === 'compress') return { ...m, label: 'Make Smaller' };
    if (m.id === 'trim') return { ...m, label: 'Cut Clip' };
    if (m.id === 'normalize') return { ...m, label: 'Level Volume' };
    return m;
  });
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
  const [saveDir, setSaveDir] = useState(downloadFolder || '');
  const [customName, setCustomName] = useState('');
  const [coverPath, setCoverPath] = useState('');
  const [renameDraft, setRenameDraft] = useState('');

  useEffect(() => {
    if (!saveDir && downloadFolder) setSaveDir(downloadFolder);
  }, [downloadFolder, saveDir]);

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

  const pickSaveDir = async () => {
    const dir = await window.electronAPI.selectFolder?.();
    if (dir) setSaveDir(dir);
  };

  const applyCustomNameIfNeeded = async (producedPath) => {
    const cleanStem = customName.trim().replace(/[<>:"/\\|?*]/g, '');
    if (!cleanStem || !producedPath || batchQueue.length > 0) return producedPath;
    const sep = producedPath.includes('\\') ? '\\' : '/';
    const dir = producedPath.slice(0, producedPath.lastIndexOf(sep));
    const ext = producedPath.includes('.') ? producedPath.slice(producedPath.lastIndexOf('.')) : '';
    const dest = `${dir}${sep}${cleanStem}${ext}`;
    if (dest === producedPath) return producedPath;
    const renamed = await window.electronAPI.renameOrMoveFile?.(producedPath, dest);
    return renamed?.success ? renamed.filePath : producedPath;
  };

  const handleRenameOutput = async () => {
    const cleanStem = renameDraft.trim().replace(/[<>:"/\\|?*]/g, '');
    if (!cleanStem || !outputPath) return;
    const sep = outputPath.includes('\\') ? '\\' : '/';
    const dir = outputPath.slice(0, outputPath.lastIndexOf(sep));
    const ext = outputPath.includes('.') ? outputPath.slice(outputPath.lastIndexOf('.')) : '';
    const dest = `${dir}${sep}${cleanStem}${ext}`;
    const res = await window.electronAPI.renameOrMoveFile?.(outputPath, dest);
    if (res?.success) {
      setOutputPath(res.filePath);
      toast.success(`Renamed to ${cleanStem}${ext}`);
    } else {
      toast.error(res?.error || 'Could not rename file');
    }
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
      coverPath: mode === 'cover-video' ? coverPath : undefined,
      outputDir: saveDir || downloadFolder || undefined,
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
        const finalPath = await applyCustomNameIfNeeded(res.filePath);
        setOutputPath(finalPath);
        const outName = finalPath.split(/[\\/]/).pop() || '';
        setRenameDraft(outName.replace(/\.[^.]+$/, ''));
        toast.success('Media Studio finished!', {
          action: {
            label: 'Open Folder',
            onClick: () => window.electronAPI.showItemInFolder(finalPath),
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
      <PageHeader
        title="Media Studio"
        subtitle="Preview, trim, normalize, compress, or batch-process with bundled ffmpeg"
      />

      <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 18 }}>
        <SegmentedControl
          size="md"
          style={{ '--lg-tab-width': '112px' }}
          value={mode}
          onValueChange={setMode}
          items={displayModes.map(m => {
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

      {!hasSelection ? (
        <div className="riv-player" style={{ marginBottom: 0 }}>
          <div className="riv-player-stage" style={{ cursor: 'default', flexDirection: 'column', gap: 14, padding: '32px 24px', textAlign: 'center' }}>
            <Clapperboard size={30} style={{ color: 'var(--accent)' }} />
            <div>
              <div className="empty-title" style={{ color: '#f1f5f9', marginBottom: 4 }}>Rivulet Media Player &amp; Studio</div>
              <div className="empty-sub" style={{ maxWidth: 420, margin: '0 auto' }}>
                Preview videos &amp; audio, scrub to set In/Out trim points, normalize loudness, or batch-compress with FFmpeg.
              </div>
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center' }}>
              <Button variant="filled" size="md" onClick={handlePickFile} icon={<FileVideo size={15} />}>
                Select Media File
              </Button>
              <Button variant="glass" size="md" onClick={handlePickBatch} icon={<Layers size={15} />}>
                Select Batch
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <div className="surface surface-padded" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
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

          <div className="form-grid">
            {batchQueue.length === 0 && (
              <>
              <div className="form-field">
                <label className="form-label">Output Name (optional)</label>
                <input
                  className="form-input"
                  type="text"
                  value={customName}
                  onChange={e => setCustomName(e.target.value)}
                  placeholder="Auto-generated name"
                />
              </div>
              {mode === 'cover-video' && (
                <div className="form-field">
                  <label className="form-label">Cover Image</label>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <input
                      className="form-input"
                      type="text"
                      readOnly
                      value={coverPath ? coverPath.split(/[\\/]/).pop() : 'No cover image selected'}
                      style={{ flex: 1, fontSize: 12.5 }}
                    />
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={async () => {
                        const paths = await window.electronAPI.selectMultipleFiles([{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp'] }]);
                        if (paths?.[0]) setCoverPath(paths[0]);
                      }}
                    >
                      Choose
                    </button>
                  </div>
                </div>
              )}
              </>
            )}
            <div className="form-field">
              <label className="form-label">Save Folder</label>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  className="form-input"
                  type="text"
                  readOnly
                  value={saveDir || 'System Downloads'}
                  style={{ flex: 1, opacity: 0.85 }}
                />
                <button type="button" className="btn btn-secondary btn-sm" onClick={pickSaveDir}>
                  <Folder size={13} /> Change
                </button>
              </div>
            </div>
          </div>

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
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '10px 12px', borderRadius: 10, background: 'var(--success-soft)', border: '1px solid rgba(52,211,153,0.25)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: 12.5, color: 'var(--success)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  Saved: {outputPath}
                </span>
                <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                  <button className="btn-icon" onClick={() => window.electronAPI.openPath(outputPath)} title="Open File" type="button">
                    <ExternalLink size={14} />
                  </button>
                  <button className="btn-icon" onClick={() => window.electronAPI.showItemInFolder(outputPath)} title="Show in Folder" type="button">
                    <Folder size={14} />
                  </button>
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input
                  className="form-input"
                  type="text"
                  value={renameDraft}
                  onChange={e => setRenameDraft(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleRenameOutput()}
                  placeholder="Rename saved file..."
                  style={{ flex: 1, height: 32, fontSize: 12.5 }}
                />
                <button type="button" className="btn btn-secondary btn-sm" onClick={handleRenameOutput}>
                  <Pencil size={12} /> Rename &amp; Save
                </button>
              </div>
              {(mode === 'compress' || mode === 'convert') && file?.filePath && (
                <SplitCompare beforePath={file.filePath} afterPath={outputPath} />
              )}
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
