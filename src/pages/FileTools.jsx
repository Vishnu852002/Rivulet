import React, { useState, useEffect } from 'react';
import { convertFileSrc } from '@tauri-apps/api/core';
import { isTauri } from '../lib/bridge';

const toLocalImgSrc = (p) => {
  if (!p) return '';
  return isTauri() ? convertFileSrc(p) : `file:///${p.replace(/\\/g, '/')}`;
};
import { motion } from 'motion/react';
import { toast } from 'sonner';
import { Image as ImageIcon, FileText, Files, Globe, Folder, ExternalLink, Upload, ArrowRight, Sparkles, ScanText, ShieldCheck, Copy, Scissors } from 'lucide-react';
import RadixSelect from '../components/RadixSelect';

const FILE_MODES = [
  { id: 'img-convert', label: 'Image Convert', icon: ImageIcon },
  { id: 'img-pdf', label: 'Images → PDF', icon: FileText },
  { id: 'pdf-merge', label: 'Merge PDFs', icon: Files },
  { id: 'pdf-split', label: 'Split / Extract PDF', icon: Scissors },
  { id: 'web-pdf', label: 'Webpage → PDF', icon: Globe },
  { id: 'ocr', label: 'Image → Text (OCR)', icon: ScanText },
  { id: 'exif', label: 'Privacy / EXIF Scrub', icon: ShieldCheck },
];

const IMG_FORMATS = [
  { value: 'webp', label: 'WEBP (Small & crisp)' },
  { value: 'png', label: 'PNG (Lossless)' },
  { value: 'jpg', label: 'JPG (Compatible)' },
  { value: 'bmp', label: 'BMP' },
  { value: 'ico', label: 'ICO (Windows Icon)' },
];

export default function FileTools({ downloadFolder, externalFiles, onConsumeExternalFiles }) {
  const [mode, setMode] = useState('img-convert');
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [imgFormat, setImgFormat] = useState('webp');
  const [imgQuality, setImgQuality] = useState('85');
  const [maxWidth, setMaxWidth] = useState('');
  const [pageRanges, setPageRanges] = useState('1-3');
  const [webUrl, setWebUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [outputPath, setOutputPath] = useState('');
  const [ocrText, setOcrText] = useState('');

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
    setSelectedFiles(paths);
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
      setSelectedFiles(type === 'single-img' ? [paths[0]] : paths);
      setOutputPath('');
    }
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
            outputDir: downloadFolder || undefined,
          });
          if (r?.success) {
            okCount += 1;
            lastPath = r.filePath;
          }
        }
        res = okCount > 0 ? { success: true, filePath: lastPath, batchCount: okCount } : { success: false, error: 'Image conversion failed' };
      } else if (mode === 'img-pdf') {
        res = await window.electronAPI.imagesToPdf(selectedFiles, downloadFolder || undefined);
      } else if (mode === 'pdf-merge') {
        res = await window.electronAPI.mergePdfs(selectedFiles, downloadFolder || undefined);
      } else if (mode === 'pdf-split') {
        res = await window.electronAPI.splitPdf(selectedFiles[0], pageRanges, downloadFolder || undefined);
      } else if (mode === 'web-pdf') {
        res = await window.electronAPI.webpageToPdf(webUrl, downloadFolder || undefined);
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
          const r = await window.electronAPI.scrubExif?.(p, downloadFolder || undefined);
          if (r?.success) {
            okCount += 1;
            lastPath = r.filePath;
          }
        }
        res = okCount > 0 ? { success: true, filePath: lastPath, batchCount: okCount } : { success: false, error: 'EXIF scrub failed' };
      }

      if (res?.success) {
        setOutputPath(res.filePath);
        toast.success(res.batchCount > 1 ? `Processed ${res.batchCount} files!` : 'File saved!', {
          action: {
            label: 'Open Folder',
            onClick: () => window.electronAPI.showItemInFolder(res.filePath),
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
      <div className="page-header">
        <div>
          <h1 className="page-title">Files &amp; Docs</h1>
          <p className="page-subtitle">Convert images, combine PDFs, or save webpages as clean PDFs</p>
        </div>
      </div>

      <div className="mode-bar">
        {FILE_MODES.map(m => {
          const Icon = m.icon;
          const active = mode === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => { setMode(m.id); setSelectedFiles([]); setOutputPath(''); setOcrText(''); }}
              className={`mode-btn ${active ? 'active' : ''}`}
            >
              {active && (
                <motion.span
                  layoutId="files-mode-pill"
                  className="mode-active-pill"
                  transition={{ type: 'spring', stiffness: 460, damping: 34 }}
                />
              )}
              <Icon size={14} /> {m.label}
            </button>
          );
        })}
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
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => pickFiles(mode === 'pdf-merge' || mode === 'pdf-split' ? 'pdf' : mode === 'img-pdf' ? 'pdf-img' : mode === 'ocr' ? 'single-img' : 'img')}
              disabled={busy}
            >
              <Upload size={14} /> Choose Files
            </button>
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
              {(mode === 'img-convert' || mode === 'exif-scrub') && selectedFiles[0] ? (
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
              {(mode === 'img-convert' || mode === 'exif-scrub') && outputPath ? (
                <motion.img
                  key={outputPath}
                  className="io-thumb"
                  src={toLocalImgSrc(outputPath)}
                  alt="Output"
                  initial={{ opacity: 0.35, scale: 1.14, filter: 'blur(14px)' }}
                  animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
                  transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
                />
              ) : (mode === 'img-convert' || mode === 'exif-scrub') && selectedFiles[0] ? (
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
                  <Sparkles size={18} />
                </div>
              )}
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 600 }}>
                  {outputPath ? 'Output Ready' : 'Expected Output'}
                </div>
                <div style={{ fontSize: 12.5, fontWeight: 600, color: outputPath ? 'var(--success)' : 'var(--accent)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {mode === 'img-convert'
                    ? `${imgFormat.toUpperCase()} · Q${imgQuality || 85}${maxWidth ? ` · ${maxWidth}px` : ''}`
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
          </div>
        )}

        {ocrText && !busy && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="form-label">Extracted Text (Windows Offline OCR)</span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => { navigator.clipboard.writeText(ocrText); toast.success('Copied to clipboard'); }}
              >
                <Copy size={13} /> Copy Text
              </button>
            </div>
            <textarea
              className="form-input"
              rows={6}
              value={ocrText}
              onChange={e => setOcrText(e.target.value)}
              style={{ resize: 'vertical', fontFamily: 'inherit' }}
            />
          </div>
        )}

        {outputPath && !busy && (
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
