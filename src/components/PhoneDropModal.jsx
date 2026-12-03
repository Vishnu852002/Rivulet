import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import { motion, AnimatePresence } from 'motion/react';
import { Smartphone, X, Copy, Check, Upload, Wifi } from 'lucide-react';
import { toast } from 'sonner';

function formatBytes(bytes) {
  if (!bytes) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export default function PhoneDropModal({ open, initialPaths = [], onClose }) {
  const [info, setInfo] = useState(null);
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);

  const startSharing = async (paths) => {
    if (!paths || paths.length === 0) return;
    setError('');
    const res = await window.electronAPI.startPhoneDrop?.(paths);
    if (res?.success && res.info) {
      setInfo(res.info);
      try {
        const dataUrl = await QRCode.toDataURL(res.info.url, {
          width: 210,
          margin: 2,
          color: { dark: '#0f172a', light: '#ffffff' },
        });
        setQrDataUrl(dataUrl);
      } catch (e) {
        setError('Could not render QR code');
      }
    } else {
      setError(res?.error || 'Could not start Phone Drop server');
    }
  };

  useEffect(() => {
    if (!open) {
      window.electronAPI.stopPhoneDrop?.();
      setInfo(null);
      setQrDataUrl('');
      setError('');
      return;
    }
    if (initialPaths && initialPaths.length > 0) {
      startSharing(initialPaths);
    }
  }, [open, initialPaths]);

  const handlePickFiles = async () => {
    const paths = await window.electronAPI.selectMultipleFiles?.([]);
    if (paths && paths.length > 0) {
      startSharing(paths);
    }
  };

  const handleCopy = async () => {
    if (!info?.url) return;
    try {
      await navigator.clipboard.writeText(info.url);
      setCopied(true);
      toast.success('Copied Phone Drop link');
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  };

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="cmdk-overlay"
          style={{ paddingTop: 0, alignItems: 'center', zIndex: 9700 }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            className="cmdk-dialog"
            style={{ width: 'min(430px, 92vw)', padding: 22 }}
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.99 }}
            transition={{ type: 'spring', duration: 0.35, bounce: 0 }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                <div className="bento-tile-icon" style={{ marginBottom: 0, width: 32, height: 32 }}>
                  <Smartphone size={16} />
                </div>
                <div>
                  <div style={{ fontSize: 15, fontWeight: 650 }}>Wireless Phone Drop</div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>Send files over local Wi-Fi</div>
                </div>
              </div>
              <button type="button" className="btn-icon" onClick={onClose} aria-label="Close">
                <X size={16} />
              </button>
            </div>

            {error && (
              <div style={{ fontSize: 12.5, color: 'var(--error)', marginBottom: 12 }}>
                {error}
              </div>
            )}

            {!info ? (
              <div style={{ textAlign: 'center', padding: '18px 8px' }}>
                <Wifi size={26} style={{ color: 'var(--accent)', marginBottom: 8 }} />
                <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 14 }}>
                  Pick any files to generate a local Wi-Fi QR link for your phone.
                </div>
                <button type="button" className="btn btn-accent" onClick={handlePickFiles}>
                  <Upload size={14} /> Choose Files to Share
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
                {qrDataUrl && (
                  <div style={{ background: '#ffffff', padding: 10, borderRadius: 14, boxShadow: '0 8px 24px rgba(0,0,0,0.35)' }}>
                    <img src={qrDataUrl} alt="Phone Drop QR Code" style={{ width: 190, height: 190, display: 'block' }} />
                  </div>
                )}

                <div style={{ width: '100%', display: 'flex', gap: 6, alignItems: 'center' }}>
                  <input className="form-input tabular" readOnly value={info.url} style={{ flex: 1, fontSize: 12 }} />
                  <button type="button" className="btn btn-secondary btn-sm" onClick={handleCopy}>
                    {copied ? <Check size={13} /> : <Copy size={13} />}
                  </button>
                </div>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', textAlign: 'center' }}>
                  Phone must be on the same Wi-Fi. Allow Rivulet in Windows Firewall if prompted.
                </div>

                <div style={{ width: '100%', maxHeight: 110, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4 }}>
                  {info.files.map((f) => (
                    <div key={f.index} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-secondary)', padding: '4px 8px', borderRadius: 8, background: 'rgba(255,255,255,0.03)' }}>
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 260 }}>{f.name}</span>
                      <span className="tabular" style={{ color: 'var(--text-muted)' }}>{formatBytes(f.size)}</span>
                    </div>
                  ))}
                </div>

                <div style={{ width: '100%', display: 'flex', justifyContent: 'space-between', gap: 8, marginTop: 4 }}>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={handlePickFiles}>
                    <Upload size={13} /> Change Files
                  </button>
                  <button type="button" className="btn btn-danger btn-sm" onClick={onClose}>
                    Stop Sharing
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
