import React, { useState, useEffect } from 'react';
import DropZone from '../components/DropZone';
import { convertFileSrc } from '@tauri-apps/api/core';
import { isTauri } from '../lib/bridge';

const toLocalImgSrc = (p) => {
  if (!p) return '';
  return isTauri() ? convertFileSrc(p) : `file:///${p.replace(/\\/g, '/')}`;
};
import { motion } from 'motion/react';
import { toast } from 'sonner';
import { Image as ImageIcon, FileText, Files, Globe, Folder, ExternalLink, Upload, ArrowRight, Sparkles, ScanText, ShieldCheck, Copy, Scissors, Save, ArrowUp, ArrowDown, X, Pencil } from 'lucide-react';
import { SegmentedControl } from 'glisse';
import RadixSelect from '../components/RadixSelect';
import PageHeader from '../components/PageHeader';

const FILE_MODES = [
  { id: 'img-convert', label: 'Convert', icon: ImageIcon },
  { id: 'img-pdf', label: 'Img → PDF', icon: FileText },
  { id: 'pdf-merge', label: 'Merge PDF', icon: Files },
  { id: 'pdf-split', label: 'Split PDF', icon: Scissors },
  { id: 'web-pdf', label: 'Web → PDF', icon: Globe },
  { id: 'ocr', label: 'Scan OCR', icon: ScanText },
  { id: 'exif', label: 'EXIF Scrub', icon: ShieldCheck },
];

const IMG_FORMATS = [
  { value: 'webp', label: 'WEBP (Small & crisp)' },
  { value: 'png', label: 'PNG (Lossless)' },
  { value: 'jpg', label: 'JPG (Compatible)' },
  { value: 'bmp', label: 'BMP' },
  { value: 'ico', label: 'ICO (Windows Icon)' },
];

export default function FileTools({ downloadFolder, externalFiles, onConsumeExternalFiles, proMode = false }) {
  const displayModes = FILE_MODES.map(m => {
    if (proMode) return m;
    if (m.id === 'ocr') return { ...m, label: 'Read Text' };
    if (m.id === 'exif') return { ...m, label: 'Clean Photo' };
    if (m.id === 'pdf-merge') return { ...m, label: 'Combine PDFs' };
    return m;
  });
  const [mode, setMode] = useState('img-convert');
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [imgFormat, setImgFormat] = useState('webp');
  const [imgQuality, setImgQuality] = useState('85');
  const [maxWidth, setMaxWidth] = useState('');
  const [pageRanges, setPageRanges] = useState('1-3');
  const [webUrl, setWebUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [outputPath, setOutputPath] = useState('');
  const [saveDir, setSaveDir] = useState(downloadFolder || '');
  const [customName, setCustomName] = useState('');
  const [renameDraft, setRenameDraft] = useState('');
  const [ocrText, setOcrText] = useState('');
  const [exifTags, setExifTags] = useState(null);
  const [aiTags, setAiTags] = useState([]);

  useEffect(() => {
    if (mode !== 'exif' || selectedFiles.length === 0) {
      setExifTags(null);
      setAiTags([]);
      return;
    }
    let cancelled = false;
    window.electronAPI?.readExif?.(selectedFiles[0]).then((res) => {
      if (!cancelled && res?.success) {
        setExifTags(res.tags || {});
        setAiTags(res.aiTags || []);
      }
    });
    return () => { cancelled = true; };
  }, [mode, selectedFiles]);

  useEffect(() => {
    if (!saveDir && downloadFolder) setSaveDir(downloadFolder);
  }, [downloadFolder, saveDir]);

  useEffect(() => {
    if (!externalFiles) return;
    const isObj = !Array.isArray(externalFiles) && typeof externalFiles === 'object';
    const paths = isObj ? externalFiles.paths : externalFiles;
    if (!paths || paths.length === 0) return;
    if (isObj && externalFiles.mode) {
      setMode(externalFiles.mode);
    } else {
      const first = paths[0].toLowerCase();
      if (first.endsWith('.pdf')) setMode(paths.length > 1 ? 'pdf-merge' : 'pdf-split');
      else setMode('img-convert');
    }
    setSelectedFiles((prev) => {
      const nextMode = isObj && externalFiles.mode ? externalFiles.mode : (paths[0].toLowerCase().endsWith('.pdf') ? (paths.length > 1 ? 'pdf-merge' : 'pdf-split') : 'img-convert');
      if (nextMode === 'pdf-merge' && mode === 'pdf-merge') {
        const merged = [...prev];
        for (const p of paths) if (!merged.includes(p)) merged.push(p);
        return merged;
      }
      return paths;
    });
    setOutputPath('');
    setOcrText('');
    onConsumeExternalFiles?.();
  }, [externalFiles, onConsumeExternalFiles]);

  const pickFiles = async (type) => {
    const filters = type === 'pdf'
      ? [{ name: 'PDF Files', extensions: ['pdf'] }]
      : type === 'pdf-img'
        ? [{ name: 'PNG & JPG Images', extensions: ['png', 'jpg', 'jpeg'] }]
        : [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif', 'tiff'] }];

    const paths = await window.electronAPI.selectMultipleFiles(filters);
    if (paths && paths.length > 0) {
      if (mode === 'pdf-merge') {
        setSelectedFiles((prev) => {
          const merged = [...prev];
          for (const p of paths) if (!merged.includes(p)) merged.push(p);
          return merged;
        });
      } else {
        setSelectedFiles(type === 'single-img' ? [paths[0]] : paths);
      }
      setOutputPath('');
    }
  };

  const targetDir = saveDir || downloadFolder || undefined;

  const pickSaveDir = async () => {
    const dir = await window.electronAPI.selectFolder?.();
    if (dir) setSaveDir(dir);
  };

  const applyCustomNameIfNeeded = async (producedPath) => {
    const cleanStem = customName.trim().replace(/[<>:"/\\|?*]/g, '');
    if (!cleanStem || !producedPath || (selectedFiles.length > 1 && mode !== 'pdf-merge' && mode !== 'img-pdf')) return producedPath;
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

  const handleSaveOcrTxt = async () => {
    if (!ocrText.trim()) return;
    const dir = targetDir || (await window.electronAPI.getDownloadsDir?.()) || '';
    const stem = (customName.trim() || (selectedFiles[0]?.split(/[\\/]/).pop() || 'ocr').replace(/\.[^.]+$/, '') + '_ocr').replace(/[<>:"/\\|?*]/g, '');
    const dest = `${dir}\\${stem}.txt`;
    const res = await window.electronAPI.saveTextFile?.(dest, ocrText);
    if (res?.success) {
      setOutputPath(res.filePath);
      toast.success('Saved OCR text as .txt');
    } else {
      toast.error(res?.error || 'Could not save .txt');
    }
  };

  const moveSelectedFile = (idx, delta) => {
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= selectedFiles.length) return;
    setSelectedFiles(prev => {
      const arr = prev.slice();
      [arr[idx], arr[nextIdx]] = [arr[nextIdx], arr[idx]];
      return arr;
    });
  };

  const removeSelectedFile = (idx) => {
    setSelectedFiles(prev => prev.filter((_, i) => i !== idx));
  };

  const handleRun = async () => {
    setBusy(true);
    setOutputPath('');
    try {
      let res;
      if (mode === 'img-convert') {
        let lastPath = '';
        let okCount = 0;
        for (const p of selectedFiles) {
          const r = await window.electronAPI.convertImage({
            inputPath: p,
            outputFormat: imgFormat,
            quality: Number(imgQuality) || 85,
            maxWidth: Number(maxWidth) || 0,
            outputDir: targetDir,
          });
          if (r?.success) {
            okCount += 1;
            lastPath = r.filePath;
          }
        }
        res = okCount > 0 ? { success: true, filePath: lastPath, batchCount: okCount } : { success: false, error: 'Image conversion failed' };
      } else if (mode === 'img-pdf') {
        res = await window.electronAPI.imagesToPdf(selectedFiles, targetDir);
      } else if (mode === 'pdf-merge') {
        res = await window.electronAPI.mergePdfs(selectedFiles, targetDir);
      } else if (mode === 'pdf-split') {
        res = await window.electronAPI.splitPdf(selectedFiles[0], pageRanges, targetDir);
      } else if (mode === 'web-pdf') {
        res = await window.electronAPI.webpageToPdf(webUrl, targetDir);
      } else if (mode === 'ocr') {
        res = await window.electronAPI.runOcr?.(selectedFiles[0]);
        if (res?.success) {
          setOcrText(res.text || '(No text detected)');
          toast.success('Text extracted offline!');
          setBusy(false);
          return;
        }
      } else if (mode === 'exif') {
        let lastPath = '';
        let okCount = 0;
        for (const p of selectedFiles) {
          const r = await window.electronAPI.scrubExif?.(p, targetDir);
          if (r?.success) {
            okCount += 1;
            lastPath = r.filePath;
          }
        }
        res = okCount > 0 ? { success: true, filePath: lastPath, batchCount: okCount } : { success: false, error: 'EXIF scrub failed' };
      }

      if (res?.success) {
        const finalPath = await applyCustomNameIfNeeded(res.filePath);
        setOutputPath(finalPath);
        const fileName = finalPath.split(/[\\/]/).pop() || '';
        setRenameDraft(fileName.replace(/\.[^.]+$/, ''));
        toast.success(res.batchCount > 1 ? `Processed ${res.batchCount} files!` : 'File saved!', {
          action: {
            label: 'Open Folder',
            onClick: () => window.electronAPI.showItemInFolder(finalPath),
          },
        });
      } else {
        toast.error(res?.error || 'Operation failed');
      }
    } catch (e) {
      toast.error(e.message || 'Operation failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Files & Docs"
        subtitle="Convert images, combine PDFs, or save webpages as clean PDFs"
      />

      <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 18 }}>
        <SegmentedControl
          size="md"
          style={{ '--lg-tab-width': '108px' }}
          value={mode}
          onValueChange={(v) => { setMode(v); setSelectedFiles([]); setOutputPath(''); setOcrText(''); }}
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

      <div className="surface surface-padded" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {mode === 'web-pdf' ? (
          <div className="form-field">
            <label className="form-label">Webpage URL</label>
            <input
              className="form-input"
              type="text"
              value={webUrl}
              onChange={e => setWebUrl(e.target.value)}
              placeholder="https://example.com/article"
            />
          </div>
        ) : (
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontSize: 13.5, fontWeight: 600 }}>
                {selectedFiles.length === 0
                  ? (mode === 'img-convert' ? 'Select an image file' : mode === 'img-pdf' ? 'Select PNG / JPG images' : 'Select 2 or more PDFs')
                  : `${selectedFiles.length} file${selectedFiles.length === 1 ? '' : 's'} selected`}
              </div>
              {selectedFiles.length > 0 && (
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2 }}>
                  {selectedFiles.map(f => f.split(/[\\/]/).pop()).join(', ')}
                </div>
              )}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              {selectedFiles.length > 0 && (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => { setSelectedFiles([]); setOutputPath(''); setOcrText(''); setExifTags(null); setAiTags([]); }}
                  disabled={busy}
                >
                  Remove
                </button>
              )}
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => pickFiles(mode === 'pdf-merge' || mode === 'pdf-split' ? 'pdf' : mode === 'img-pdf' ? 'pdf-img' : mode === 'ocr' ? 'single-img' : 'img')}
                disabled={busy}
              >
                <Upload size={14} /> Choose Files
              </button>
            </div>
          </div>
        )}

        {(selectedFiles.length > 0 || (mode === 'web-pdf' && webUrl.trim())) && (
          <motion.div
            className="io-preview"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
          >
            <div className={`io-box ${mode === 'ocr' && busy ? 'ocr-scan-wrap' : ''}`}>
              {mode === 'ocr' && busy && <div className="ocr-scanline" aria-hidden="true" />}
              {(mode === 'img-convert' || mode === 'exif') && selectedFiles[0] ? (
                <img
                  className="io-thumb"
                  src={toLocalImgSrc(selectedFiles[0])}
                  alt="Input"
                  onError={e => { e.target.style.display = 'none'; }}
                />
              ) : (
                <div className={`io-thumb ${(mode === 'img-pdf' || mode === 'pdf-merge') && busy ? 'pdf-fan-active' : ''}`}>
                  {mode === 'web-pdf' ? <Globe size={20} /> : <FileText size={20} />}
                </div>
              )}
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 600 }}>Input</div>
                <div style={{ fontSize: 12.5, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {mode === 'web-pdf' ? webUrl.trim() : selectedFiles.map(f => f.split(/[\\/]/).pop()).join(', ')}
                </div>
              </div>
            </div>

            <div className={`io-arrow ${busy ? 'is-flowing' : ''}`}>
              <ArrowRight size={15} />
            </div>

            <div className="io-box">
              {(mode === 'img-convert' || mode === 'exif') && outputPath ? (
                <motion.img
                  key={outputPath}
                  className="io-thumb"
                  src={toLocalImgSrc(outputPath)}
                  alt="Output"
                  initial={{ opacity: 0.35, scale: 1.14, filter: 'blur(14px)' }}
                  animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
                  transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
                />
              ) : (mode === 'img-convert' || mode === 'exif') && selectedFiles[0] ? (
                <div style={{ width: 52, height: 52, borderRadius: 8, overflow: 'hidden', flexShrink: 0, border: '1px solid var(--border)' }}>
                  <img
                    className="io-thumb is-placeholder-blur"
                    style={{ border: 'none', borderRadius: 0 }}
                    src={toLocalImgSrc(selectedFiles[0])}
                    alt="Expected output preview"
                  />
                </div>
              ) : (
                <div className={`io-thumb ${!outputPath ? 'is-blurred' : ''}`}>
                  <FileText size={18} />
                </div>
              )}
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 600 }}>
                  {outputPath ? 'Output Ready' : 'Expected Output'}
                </div>
                <div style={{ fontSize: 12.5, fontWeight: 600, color: outputPath ? 'var(--success)' : 'var(--accent)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {mode === 'img-convert'
                    ? `${imgFormat.toUpperCase()} · Q${imgQuality || 85}${maxWidth ? ` · ${maxWidth}px` : ''}`
                    : mode === 'exif'
                      ? 'Metadata Stripped'
                      : mode === 'ocr'
                        ? 'Extracted Text (.txt)'
                        : mode === 'pdf-split'
                          ? `Pages: ${pageRanges || 'all'}`
                          : 'Combined .PDF'}
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {mode === 'img-convert' && selectedFiles.length > 0 && (
          <div className="form-grid">
            <div className="form-field">
              <label className="form-label">Output Format</label>
              <RadixSelect value={imgFormat} onValueChange={setImgFormat} options={IMG_FORMATS} />
            </div>
            <div className="form-field">
              <label className="form-label">Max Width (px, optional)</label>
              <input className="form-input tabular" type="number" value={maxWidth} onChange={e => setMaxWidth(e.target.value)} placeholder="Original size" />
            </div>
            {(imgFormat === 'jpg' || imgFormat === 'webp') && (
              <div className="form-field">
                <label className="form-label">Quality (1–100)</label>
                <input className="form-input tabular" type="number" min="1" max="100" value={imgQuality} onChange={e => setImgQuality(e.target.value)} />
              </div>
            )}
            {aiTags.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, paddingTop: 6, borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--accent)', letterSpacing: '0.02em' }}>AI / Generation Tags:</span>
                {aiTags.map((tag) => (
                  <span key={tag} style={{ fontSize: 11, padding: '2px 8px', borderRadius: 999, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', color: 'var(--text-primary)' }}>
                    {tag}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {mode === 'pdf-split' && selectedFiles.length > 0 && (
          <div className="form-field">
            <label className="form-label">Pages to Extract (e.g. 1-3, 5, 8-10 or "all")</label>
            <input
              className="form-input tabular"
              type="text"
              value={pageRanges}
              onChange={e => setPageRanges(e.target.value)}
              placeholder="1-3, 5"
            />
            {aiTags.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, paddingTop: 6, borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--accent)', letterSpacing: '0.02em' }}>AI / Generation Tags:</span>
                {aiTags.map((tag) => (
                  <span key={tag} style={{ fontSize: 11, padding: '2px 8px', borderRadius: 999, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', color: 'var(--text-primary)' }}>
                    {tag}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {(mode === 'pdf-merge' || mode === 'img-pdf') && selectedFiles.length > 1 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span className="form-label">File Order ({selectedFiles.length})</span>
            <div className="list-stack">
              {selectedFiles.map((f, idx) => (
                <div key={`${f}-${idx}`} className="list-row" style={{ padding: '6px 10px' }}>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)', width: 20 }}>{idx + 1}.</span>
                  <span style={{ fontSize: 12.5, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {f.split(/[\\/]/).pop()}
                  </span>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button type="button" className="btn-icon" onClick={() => moveSelectedFile(idx, -1)} disabled={idx === 0} title="Move Up">
                      <ArrowUp size={13} />
                    </button>
                    <button type="button" className="btn-icon" onClick={() => moveSelectedFile(idx, 1)} disabled={idx === selectedFiles.length - 1} title="Move Down">
                      <ArrowDown size={13} />
                    </button>
                    <button type="button" className="btn-icon" onClick={() => removeSelectedFile(idx)} title="Remove">
                      <X size={13} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
            {aiTags.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, paddingTop: 6, borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--accent)', letterSpacing: '0.02em' }}>AI / Generation Tags:</span>
                {aiTags.map((tag) => (
                  <span key={tag} style={{ fontSize: 11, padding: '2px 8px', borderRadius: 999, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', color: 'var(--text-primary)' }}>
                    {tag}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="form-grid">
          {(selectedFiles.length <= 1 || mode === 'pdf-merge' || mode === 'img-pdf') && (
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

        {mode === 'exif' && exifTags && !busy && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '12px 14px', borderRadius: 10, background: 'rgba(255,255,255,0.03)', border: '1px solid var(--border-subtle)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
              <span className="form-label" style={{ margin: 0 }}>
                Metadata Found ({Object.keys(exifTags).length} {Object.keys(exifTags).length === 1 ? 'tag' : 'tags'})
              </span>
              <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Will be stripped on scrub</span>
            </div>
            {Object.keys(exifTags).length === 0 ? (
              <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>No embedded metadata tags detected in this file.</span>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 6, maxHeight: 160, overflowY: 'auto', paddingRight: 4 }}>
                {Object.entries(exifTags).map(([k, v]) => (
                  <div key={k} style={{ padding: '6px 8px', borderRadius: 7, background: 'rgba(0,0,0,0.28)', border: '1px solid rgba(255,255,255,0.06)', minWidth: 0 }}>
                    <div style={{ fontSize: 10.5, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{k}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={String(v)}>{String(v)}</div>
                  </div>
                ))}
              </div>
            )}
            {aiTags.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, paddingTop: 6, borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--accent)', letterSpacing: '0.02em' }}>AI / Generation Tags:</span>
                {aiTags.map((tag) => (
                  <span key={tag} style={{ fontSize: 11, padding: '2px 8px', borderRadius: 999, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', color: 'var(--text-primary)' }}>
                    {tag}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {selectedFiles.length === 0 && mode !== 'web-pdf' && (
          <DropZone
            label={mode.startsWith('pdf') ? 'Drop PDF files here or click to browse' : 'Drop images here or click to browse'}
            hint={mode === 'ocr' ? 'Supports PNG, JPG, WebP, BMP' : mode.startsWith('pdf') ? 'Supports .pdf files' : 'Supports PNG, JPG, WebP, BMP, GIF'}
            onClick={() => pickFiles(mode.startsWith('pdf') ? 'pdf' : 'image')}
          />
        )}

        {ocrText && !busy && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span className="form-label">Extracted Text (Windows Offline OCR)</span>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => { navigator.clipboard.writeText(ocrText); toast.success('Copied to clipboard'); }}
                >
                  <Copy size={13} /> Copy Text
                </button>
                <button
                  type="button"
                  className="btn btn-accent btn-sm"
                  onClick={handleSaveOcrTxt}
                >
                  <Save size={13} /> Save .txt
                </button>
              </div>
            </div>
            <textarea
              className="form-input"
              rows={6}
              value={ocrText}
              onChange={e => setOcrText(e.target.value)}
              style={{ resize: 'vertical', fontFamily: 'inherit' }}
            />
            {aiTags.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, paddingTop: 6, borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--accent)', letterSpacing: '0.02em' }}>AI / Generation Tags:</span>
                {aiTags.map((tag) => (
                  <span key={tag} style={{ fontSize: 11, padding: '2px 8px', borderRadius: 999, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', color: 'var(--text-primary)' }}>
                    {tag}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        {outputPath && !busy && (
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
            {aiTags.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, paddingTop: 6, borderTop: '1px solid rgba(255,255,255,0.06)' }}>
                <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--accent)', letterSpacing: '0.02em' }}>AI / Generation Tags:</span>
                {aiTags.map((tag) => (
                  <span key={tag} style={{ fontSize: 11, padding: '2px 8px', borderRadius: 999, background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.1)', color: 'var(--text-primary)' }}>
                    {tag}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
              type="button"
              className="btn btn-accent btn-lg btn-download-anim"
              disabled={busy || (mode === 'web-pdf' ? !webUrl.trim() : selectedFiles.length === 0)}
              onClick={handleRun}
            >
              {busy ? 'Working...' : mode === 'img-convert' ? (selectedFiles.length > 1 ? `Convert ${selectedFiles.length} Images` : 'Convert Image') : mode === 'img-pdf' ? 'Create PDF' : mode === 'pdf-merge' ? 'Merge PDFs' : mode === 'pdf-split' ? 'Extract PDF Pages' : mode === 'ocr' ? 'Extract Text' : mode === 'exif' ? (selectedFiles.length > 1 ? `Scrub ${selectedFiles.length} Images` : 'Scrub Metadata') : 'Save Webpage as PDF'}
            </button>
        </div>
      </div>
    </div>
  );
}
