import React, { useState, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { convertFileSrc } from '@tauri-apps/api/core';
import {
  Trash2, Folder, Film, Search, RotateCcw, ExternalLink, Sparkles,
  LayoutGrid, List as ListIcon, Play, X,
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { getHandoffActions } from '../lib/handoff';
import { isTauri } from '../lib/bridge';
import PageHeader from '../components/PageHeader';
import SurfaceCard from '../components/SurfaceCard';
import AnimatedList from '../components/reactbits/AnimatedList';
import Masonry from '../components/reactbits/Masonry';
import CountUp from '../components/reactbits/CountUp';

const AUDIO_FORMATS = ['mp3', 'm4a', 'aac', 'flac', 'wav', 'opus'];
const IMAGE_FORMATS = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp'];

function toLocalSrc(filePath, fallback) {
  if (filePath) {
    return isTauri() ? convertFileSrc(filePath) : `file:///${filePath.replace(/\\/g, '/')}`;
  }
  return fallback || '';
}

export default function History({ history, onClearHistory, onRemoveItem, onRedownload, onHandoff }) {
  const [confirmClear, setConfirmClear] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [viewMode, setViewMode] = useState('grid');
  const [previewItem, setPreviewItem] = useState(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return history
      .map((item, originalIndex) => ({ item, originalIndex }))
      .filter(({ item }) => {
        const fmt = (item.format || '').toLowerCase();
        const isAudio = AUDIO_FORMATS.includes(fmt);
        const isImg = IMAGE_FORMATS.includes(fmt);
        if (filter === 'audio' && !isAudio) return false;
        if (filter === 'video' && (isAudio || isImg)) return false;
        if (filter === 'images' && !isImg) return false;
        if (q && !(item.title || '').toLowerCase().includes(q)) return false;
        return true;
      });
  }, [history, query, filter]);

  const formatDate = (isoDate) => {
    try {
      return new Date(isoDate).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  };

  const openInApp = (item) => {
    if (!item) return;
    const fmt = (item.format || '').toLowerCase();
    const isImg = IMAGE_FORMATS.includes(fmt) || /\.(jpg|jpeg|png|webp|gif|bmp)$/i.test(item.filePath || '');
    if (isImg) {
      setPreviewItem(item);
      return;
    }
    if (item.filePath && onHandoff) {
      onHandoff(item.filePath, { target: 'studio', mode: 'convert' });
    } else if (item.thumbnail) {
      setPreviewItem(item);
    }
  };

  const masonryItems = useMemo(() => {
    return filtered.map(({ item, originalIndex }) => {
      const fmt = (item.format || '').toLowerCase();
      const isImg = IMAGE_FORMATS.includes(fmt) || /\.(jpg|jpeg|png|webp|gif|bmp)$/i.test(item.filePath || '');
      const imgSrc = isImg && item.filePath ? toLocalSrc(item.filePath, item.thumbnail) : (item.thumbnail || '');
      return {
        id: String(item.id || originalIndex),
        img: imgSrc,
        title: item.title || 'Untitled',
        description: `${(item.format || 'FILE').toUpperCase()} · ${formatDate(item.date)}`,
        rawItem: item,
        originalIndex,
      };
    });
  }, [filtered]);

  const visualMasonryItems = masonryItems.filter(m => Boolean(m.img));
  const nonVisualItems = masonryItems.filter(m => !m.img);
  const isLight = typeof document !== 'undefined' && document.documentElement.classList.contains('light-mode');

  return (
    <div>
      <PageHeader
        title="History"
        subtitle={
          <span className="tabular">
            <CountUp to={history.length} duration={0.45} /> saved {history.length === 1 ? 'item' : 'items'}
          </span>
        }
        right={
          history.length > 0 ? (
            confirmClear ? (
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <button className="btn btn-danger btn-sm" onClick={() => { onClearHistory(); setConfirmClear(false); }}>
                  Confirm Clear
                </button>
                <button className="btn btn-secondary btn-sm" onClick={() => setConfirmClear(false)}>
                  Cancel
                </button>
              </div>
            ) : (
              <button className="btn btn-secondary btn-sm" onClick={() => setConfirmClear(true)}>
                <Trash2 size={14} /> Clear All
              </button>
            )
          ) : null
        }
      />

      {history.length > 0 && (
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 16, flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', flex: 1, minWidth: 200 }}>
            <Search size={14} style={{ position: 'absolute', left: 11, top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              className="form-input"
              style={{ paddingLeft: 32 }}
              type="text"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder="Search history..."
            />
          </div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            {['all', 'video', 'images', 'audio'].map(f => (
              <button
                key={f}
                type="button"
                className={`preset-chip ${filter === f ? 'active' : ''}`}
                onClick={() => setFilter(f)}
                style={{ textTransform: 'capitalize' }}
              >
                {f}
              </button>
            ))}
            <button
              type="button"
              className="btn-icon"
              onClick={() => setViewMode(viewMode === 'grid' ? 'list' : 'grid')}
              title={viewMode === 'grid' ? 'Switch to List View' : 'Switch to Masonry Grid'}
            >
              {viewMode === 'grid' ? <ListIcon size={15} /> : <LayoutGrid size={15} />}
            </button>
          </div>
        </div>
      )}

      {filtered.length > 0 ? (
        viewMode === 'grid' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {visualMasonryItems.length > 0 && (
              <Masonry
                items={visualMasonryItems}
                columnWidth={220}
                gap={14}
                focusOnHover={true}
                hoverEffect="zoom"
                captionMode="hover"
                lightbox={false}
                theme={isLight ? 'light' : 'dark'}
                onItemClick={(mItem) => openInApp(mItem.rawItem)}
              />
            )}
            {nonVisualItems.length > 0 && (
              <AnimatedList
                items={nonVisualItems}
                frame={false}
                showGradients={false}
                displayScrollbar={false}
                selectOnHover={false}
                enableArrowNavigation={false}
                animation="slide"
                theme={isLight ? 'light' : 'dark'}
                accentColor="#0ea5e9"
                gap={8}
                renderItem={({ rawItem: item, originalIndex }) => (
                  <div key={item.id || originalIndex} className="list-row" onClick={() => openInApp(item)} style={{ cursor: 'pointer' }}>
                    <div className="list-thumb"><Film size={18} /></div>
                    <div className="list-body">
                      <div className="list-title clickable">{item.title || 'Untitled'}</div>
                      <div className="list-meta">
                        {item.format && <span className="pill">{item.format.toUpperCase()}</span>}
                        <span className="tabular">{formatDate(item.date)}</span>
                      </div>
                    </div>
                    <div className="list-actions">
                      {item.filePath && (
                        <button
                          className="btn-icon"
                          onClick={(e) => { e.stopPropagation(); window.electronAPI.showItemInFolder(item.filePath); }}
                          title="Show in Folder"
                        >
                          <Folder size={15} />
                        </button>
                      )}
                      <button
                        className="btn-icon"
                        onClick={(e) => { e.stopPropagation(); onRemoveItem(originalIndex); }}
                        title="Remove from History"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                )}
              />
            )}
          </div>
        ) : (
          <AnimatedList
            items={filtered}
            frame={false}
            showGradients={false}
            displayScrollbar={false}
            selectOnHover={false}
            enableArrowNavigation={false}
            animation="slide"
            theme={isLight ? 'light' : 'dark'}
            accentColor="#0ea5e9"
            gap={8}
            renderItem={({ item, originalIndex }) => (
              <div key={item.id || originalIndex} className="list-row">
                {item.thumbnail ? (
                  <img
                    loading="lazy"
                    decoding="async"
                    className="list-thumb"
                    src={item.thumbnail}
                    alt=""
                    onError={e => { e.target.style.display = 'none'; }}
                    onClick={(e) => { e.stopPropagation(); openInApp(item); }}
                    style={{ cursor: 'pointer' }}
                  />
                ) : (
                  <div className="list-thumb"><Film size={18} /></div>
                )}

                <div className="list-body">
                  <div
                    className="list-title clickable"
                    onClick={(e) => { e.stopPropagation(); openInApp(item); }}
                  >
                    {item.title || 'Untitled'}
                  </div>
                  <div className="list-meta">
                    {item.format && <span className="pill">{item.format.toUpperCase()}</span>}
                    <span className="tabular">{formatDate(item.date)}</span>
                  </div>
                  {item.filePath && onHandoff && (() => {
                    const handoffs = getHandoffActions(item.filePath, item.format);
                    return handoffs.length > 0 ? (
                      <div className="handoff-row">
                        {handoffs.map(action => (
                          <button
                            key={action.id}
                            type="button"
                            className="handoff-chip"
                            onClick={(e) => { e.stopPropagation(); onHandoff(item.filePath, action); }}
                          >
                            <Sparkles size={10} /> {action.label}
                          </button>
                        ))}
                      </div>
                    ) : null;
                  })()}
                </div>

                <div className="list-actions">
                  {item.filePath && (
                    <button
                      className="btn-icon"
                      onClick={(e) => { e.stopPropagation(); openInApp(item); }}
                      title="Play / View in Rivulet"
                    >
                      <Play size={14} />
                    </button>
                  )}
                  {item.url && onRedownload && (
                    <button
                      className="btn-icon"
                      onClick={(e) => { e.stopPropagation(); onRedownload(item.url); }}
                      title="Re-download"
                    >
                      <RotateCcw size={15} />
                    </button>
                  )}
                  {item.filePath && (
                    <>
                      <button
                        className="btn-icon"
                        onClick={(e) => { e.stopPropagation(); window.electronAPI.openPath(item.filePath); }}
                        title="Open Externally"
                      >
                        <ExternalLink size={15} />
                      </button>
                      <button
                        className="btn-icon"
                        onClick={(e) => { e.stopPropagation(); window.electronAPI.showItemInFolder(item.filePath); }}
                        title="Show in Folder"
                      >
                        <Folder size={15} />
                      </button>
                    </>
                  )}
                  <button
                    className="btn-icon"
                    onClick={(e) => { e.stopPropagation(); onRemoveItem(originalIndex); }}
                    title="Remove from History"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            )}
          />
        )
      ) : (
        <SurfaceCard style={{ textAlign: 'center', padding: '44px 24px' }}>
          <Folder size={24} style={{ color: 'var(--text-muted)', marginBottom: 10 }} />
          <div className="empty-title">{history.length === 0 ? 'No downloads yet' : 'No matching items'}</div>
          <div className="empty-sub">
            {history.length === 0 ? 'Completed downloads appear here for quick access.' : 'Try clearing your search or filter.'}
          </div>
        </SurfaceCard>
      )}

      {typeof document !== 'undefined' && createPortal(
        <AnimatePresence>
          {previewItem && (
            <motion.div
              className="cmdk-overlay"
              style={{ paddingTop: 0, alignItems: 'center', zIndex: 9600 }}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setPreviewItem(null)}
            >
              <motion.div
                onClick={e => e.stopPropagation()}
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.94 }}
                transition={{ type: 'spring', stiffness: 360, damping: 30 }}
                style={{
                  maxWidth: '84vw',
                  maxHeight: '86vh',
                  background: 'var(--bg-elevated)',
                  border: '1px solid var(--border-strong)',
                  borderRadius: 18,
                  padding: 16,
                  boxShadow: 'var(--shadow-md)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                  <span style={{ fontSize: 13.5, fontWeight: 650, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: 480 }}>
                    {previewItem.title || 'Preview'}
                  </span>
                  <button type="button" className="btn-icon" onClick={() => setPreviewItem(null)}>
                    <X size={16} />
                  </button>
                </div>
                <img
                  src={toLocalSrc(previewItem.filePath, previewItem.thumbnail)}
                  alt={previewItem.title || ''}
                  style={{ maxWidth: '72vw', maxHeight: '64vh', borderRadius: 12, objectFit: 'contain' }}
                />
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <div className="handoff-row" style={{ marginTop: 0 }}>
                    {previewItem.filePath && onHandoff && getHandoffActions(previewItem.filePath, previewItem.format).map(action => (
                      <button
                        key={action.id}
                        type="button"
                        className="handoff-chip"
                        onClick={() => { setPreviewItem(null); onHandoff(previewItem.filePath, action); }}
                      >
                        <Sparkles size={10} /> {action.label}
                      </button>
                    ))}
                  </div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    {previewItem.filePath && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => window.electronAPI.showItemInFolder(previewItem.filePath)}
                      >
                        <Folder size={13} /> Show in Folder
                      </button>
                    )}
                    {previewItem.url && onRedownload && (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        onClick={() => { setPreviewItem(null); onRedownload(previewItem.url); }}
                      >
                        <RotateCcw size={13} /> Re-download
                      </button>
                    )}
                  </div>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>,
        document.body
      )}
    </div>
  );
}
