import React, { useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Sparkles, Check, X } from 'lucide-react';

const HIGHLIGHTS = [
  { title: 'Dedicated Appearance Page', desc: '6 theme presets, 6 live-tunable backdrops (Soft Aurora, Silk, Dark Veil, Threads, Grainient, Solid), card feels, system fonts, and numeric font sizes.' },
  { title: 'Studio Cover → Video & Files Polish', desc: 'Mux audio + cover art to MP4 in Studio, plus Merge PDF appending, Output Name support, and AI/Generation tag detection in EXIF Scrub.' },
  { title: 'Queue & Tray Reliability', desc: 'Fixed the startup queue race condition, added Open Downloads Folder to the tray menu, and enabled ~9 MB tray unloading.' },
];

export default function ChangelogModal({ open, version, onClose }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="cmdk-overlay"
          style={{ paddingTop: '10vh' }}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            className="cmdk-dialog"
            style={{ width: 'min(520px, 92vw)', padding: 24 }}
            initial={{ opacity: 0, scale: 0.98, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.99, y: 8 }}
            transition={{ type: 'spring', duration: 0.35, bounce: 0 }}
            onClick={e => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div className="bento-tile-icon" style={{ marginBottom: 0, width: 34, height: 34 }}>
                  <Sparkles size={17} />
                </div>
                <div>
                  <h2 style={{ fontSize: 17, fontWeight: 650, letterSpacing: '-0.02em' }}>
                    What&apos;s New in Rivulet v{version || (typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '2.2.0')}
                  </h2>
                  <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    Freshly updated and ready to go
                  </p>
                </div>
              </div>
              <button className="btn-icon" onClick={onClose} type="button" aria-label="Close">
                <X size={16} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 20 }}>
              {HIGHLIGHTS.map((item, i) => (
                <motion.div
                  key={item.title}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.05 * i }}
                  style={{
                    display: 'flex',
                    gap: 10,
                    padding: '10px 12px',
                    borderRadius: 10,
                    background: 'var(--bg-surface)',
                    border: '1px solid var(--border)',
                  }}
                >
                  <Check size={15} style={{ color: 'var(--accent)', marginTop: 2, flexShrink: 0 }} />
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>{item.title}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 1 }}>{item.desc}</div>
                  </div>
                </motion.div>
              ))}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
              <button className="btn btn-accent" onClick={onClose} type="button">
                Let&apos;s Go
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
