import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'motion/react';
import { Check, Video, Image as ImageIcon, Maximize2, ChevronLeft, ChevronRight, X } from 'lucide-react';
import SurfaceCard from './SurfaceCard';

export default function AppleCarousel({ title = "", uploader = "", items = [], selectedIndices = [], onToggle, onToggleAll }) {
  const railRef = useRef(null);
  const [activeIdx, setActiveIdx] = useState(null);

  if (!Array.isArray(items) || items.length === 0) return null;

  const scrollBy = (dir) => {
    if (!railRef.current) return;
    railRef.current.scrollBy({ left: dir * 340, behavior: 'smooth' });
  };

  const allSelected = selectedIndices.length === items.length;
  const isSingle = items.length === 1;

  return (
    <SurfaceCard style={{ marginBottom: 16 }}>
      {!isSingle && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, gap: 10 }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 13.5, fontWeight: 650, color: 'var(--text-primary)' }}>
                {uploader || 'Gallery Post'}
              </span>
              <span className="pill pill-accent tabular">
                {selectedIndices.length} / {items.length} selected
              </span>
            </div>
            {title && title !== 'Image / Gallery Post' && (
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 460 }}>
                {title}
              </div>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={onToggleAll}>
              {allSelected ? 'Deselect All' : 'Select All'}
            </button>
          </div>
        </div>
      )}

      {/* Balanced 2-column layout for single item, responsive grid for multi-slide */}
      <div
        ref={railRef}
        style={
          isSingle
            ? { display: 'grid', gridTemplateColumns: '188px 1fr', gap: 20, alignItems: 'center' }
            : { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(145px, 1fr))', gap: 12, maxHeight: 380, overflowY: 'auto', paddingRight: 4 }
        }
      >
        {items.map((item, i) => {
          const isSelected = selectedIndices.includes(i);
          const thumbSrc = !item.isVideo
            ? item.thumbnail
            : (item.thumbnail && !item.thumbnail.includes('.mp4') ? item.thumbnail : null);

          return (
            <motion.div
              key={i}
              layoutId={`apple-card-${i}`}
              role="button"
              tabIndex={0}
              initial={{ opacity: 0, y: 14, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              whileHover={{ y: isSingle ? -2 : -4 }}
              whileTap={{ scale: 0.98 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28, delay: Math.min(0.24, i * 0.04) }}
              className={`apple-card ${!isSingle && isSelected ? 'selected' : ''}`}
              style={
                isSingle
                  ? { width: 188, height: 188, borderColor: 'var(--border-strong)', boxShadow: 'none' }
                  : { width: '100%', height: 165 }
              }
              onClick={() => (isSingle ? setActiveIdx(i) : onToggle(i))}
            >
              {thumbSrc ? (
                <img className="apple-card-media" src={thumbSrc} alt={item.label} />
              ) : (
                <div className="apple-card-media" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)', background: 'radial-gradient(circle at 50% 35%, rgba(56,189,248,0.14), rgba(10,12,18,0.95))' }}>
                  {item.isVideo ? <Video size={30} style={{ color: 'var(--accent)' }} /> : <ImageIcon size={30} />}
                </div>
              )}

              {!isSingle && <div className="apple-card-scrim" />}

              {!isSingle && (
                <div className="apple-card-top">
                  <span className="gallery-card-badge" style={{ position: 'static' }}>
                    {i + 1} / {items.length}
                  </span>
                  <span className="gallery-card-check" style={{ position: 'static' }}>
                    {isSelected && (
                      <motion.span
                        initial={{ scale: 0 }}
                        animate={{ scale: 1 }}
                        transition={{ type: 'spring', stiffness: 520, damping: 24 }}
                        style={{ display: 'flex' }}
                      >
                        <Check size={12} />
                      </motion.span>
                    )}
                  </span>
                </div>
              )}

              <div className="apple-card-foot" style={{ justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  className="apple-expand-btn"
                  title="Expand Preview"
                  onClick={(e) => { e.stopPropagation(); setActiveIdx(i); }}
                >
                  <Maximize2 size={13} />
                </button>
              </div>
            </motion.div>
          );
        })}
        {isSingle && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, minWidth: 0 }}>
            <div style={{ fontSize: 16, fontWeight: 650, color: 'var(--text-primary)', lineHeight: 1.35 }}>
              {title && title !== 'Image / Gallery Post' ? title : (items[0].isVideo ? 'Video Post' : 'Photo Post')}
            </div>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
              {[uploader, items[0].isVideo ? 'Original Video' : 'Original Photo'].filter(Boolean).join(' · ')}
            </div>
          </div>
        )}
      </div>

      {/* Lightbox Dialog via Portal so backdrop-filter on SurfaceCard does not trap fixed positioning */}
      {typeof document !== 'undefined' && createPortal(
        <AnimatePresence>
          {activeIdx !== null && items[activeIdx] && (
            <motion.div
              className="cmdk-overlay"
              style={{ paddingTop: 0, alignItems: 'center', zIndex: 9600 }}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setActiveIdx(null)}
            >
              <motion.div
                onClick={e => e.stopPropagation()}
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.94 }}
                transition={{ type: 'spring', stiffness: 360, damping: 30 }}
                style={{
                  maxWidth: '84vw',
                  maxHeight: '84vh',
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-strong)',
                  borderRadius: 18,
                  padding: 14,
                  boxShadow: 'var(--shadow-md)',
                  display: 'flex',
                  flexDirection: 'column',
                gap: 10,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="pill pill-accent">
                  Slide {activeIdx + 1} of {items.length} · {items[activeIdx].isVideo ? 'Video' : 'Photo'}
                </span>
                <button type="button" className="btn-icon" onClick={() => setActiveIdx(null)}>
                  <X size={16} />
                </button>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <button
                  type="button"
                  className="btn-icon"
                  disabled={activeIdx === 0}
                  onClick={() => setActiveIdx(Math.max(0, activeIdx - 1))}
                >
                  <ChevronLeft size={18} />
                </button>
                {items[activeIdx].isVideo ? (
                  <video
                    src={items[activeIdx].url}
                    controls
                    autoPlay
                    style={{ maxWidth: '68vw', maxHeight: '66vh', borderRadius: 12 }}
                  />
                ) : (
                  <img
                    src={items[activeIdx].thumbnail || items[activeIdx].url}
                    alt=""
                    style={{ maxWidth: '68vw', maxHeight: '66vh', borderRadius: 12, objectFit: 'contain' }}
                  />
                )}
                <button
                  type="button"
                  className="btn-icon"
                  disabled={activeIdx === items.length - 1}
                  onClick={() => setActiveIdx(Math.min(items.length - 1, activeIdx + 1))}
                >
                  <ChevronRight size={18} />
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>,
      document.body
      )}
    </SurfaceCard>
  );
}
