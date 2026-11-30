import React, { useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Check, Video, Image as ImageIcon, Maximize2, ChevronLeft, ChevronRight, X } from 'lucide-react';

export default function AppleCarousel({ title = "", uploader = "", items = [], selectedIndices = [], onToggle, onToggleAll }) {
  const railRef = useRef(null);
  const [activeIdx, setActiveIdx] = useState(null);

  if (!Array.isArray(items) || items.length === 0) return null;

  const scrollBy = (dir) => {
    if (!railRef.current) return;
    railRef.current.scrollBy({ left: dir * 340, behavior: 'smooth' });
  };

  const allSelected = selectedIndices.length === items.length;

  return (
    <div className="surface surface-padded" style={{ marginBottom: 16 }}>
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
          <button type="button" className="btn-icon" onClick={() => scrollBy(-1)} title="Scroll Left">
            <ChevronLeft size={15} />
          </button>
          <button type="button" className="btn-icon" onClick={() => scrollBy(1)} title="Scroll Right">
            <ChevronRight size={15} />
          </button>
          <button type="button" className="btn btn-secondary btn-sm" onClick={onToggleAll}>
            {allSelected ? 'Deselect All' : 'Select All'}
          </button>
        </div>
      </div>

      {/* Aceternity Apple Cards horizontal rail */}
      <div ref={railRef} className="apple-rail">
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
              whileHover={{ y: -4 }}
              whileTap={{ scale: 0.98 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28, delay: Math.min(0.24, i * 0.04) }}
              className={`apple-card ${isSelected ? 'selected' : ''}`}
              onClick={() => onToggle(i)}
            >
              {thumbSrc ? (
                <img className="apple-card-media" src={thumbSrc} alt={item.label} />
              ) : item.isVideo && item.url ? (
                <video className="apple-card-media" src={item.url} muted playsInline preload="metadata" />
              ) : (
                <div className="apple-card-media" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
                  {item.isVideo ? <Video size={28} /> : <ImageIcon size={28} />}
                </div>
              )}

              <div className="apple-card-scrim" />

              <div className="apple-card-top">
                <span className="gallery-card-badge" style={{ position: 'static' }}>
                  {item.isVideo ? <Video size={10} /> : <ImageIcon size={10} />}
                  {item.isVideo ? 'Video' : 'Photo'}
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

              <div className="apple-card-foot">
                <div>
                  <div style={{ fontSize: 11, color: 'rgba(241,245,249,0.72)', fontWeight: 500 }}>
                    Slide {i + 1} of {items.length}
                  </div>
                  <div style={{ fontSize: 13.5, fontWeight: 650, color: '#ffffff' }}>
                    {item.isVideo ? 'Video Clip' : 'High-Res Photo'}
                  </div>
                </div>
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
      </div>

      {/* Motion Primitives Morphing Dialog */}
      <AnimatePresence>
        {activeIdx !== null && items[activeIdx] && (
          <motion.div
            className="cmdk-overlay"
            style={{ paddingTop: 0, alignItems: 'center' }}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setActiveIdx(null)}
          >
            <motion.div
              layoutId={`apple-card-${activeIdx}`}
              onClick={e => e.stopPropagation()}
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
      </AnimatePresence>
    </div>
  );
}
