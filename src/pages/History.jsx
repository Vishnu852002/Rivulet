import React, { useState, useMemo } from 'react';
import { Trash2, Folder, Film, Search, RotateCcw, ExternalLink, Sparkles } from 'lucide-react';
import { motion } from 'motion/react';
import { getHandoffActions } from '../lib/handoff';

const AUDIO_FORMATS = ['mp3', 'm4a', 'aac', 'flac', 'wav', 'opus'];

export default function History({ history, onClearHistory, onRemoveItem, onRedownload, onHandoff }) {
  const [confirmClear, setConfirmClear] = useState(false);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return history
      .map((item, originalIndex) => ({ item, originalIndex }))
      .filter(({ item }) => {
        const isAudio = AUDIO_FORMATS.includes((item.format || '').toLowerCase());
        if (filter === 'audio' && !isAudio) return false;
        if (filter === 'video' && isAudio) return false;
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

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">History</h1>
          <p className="page-subtitle tabular">{history.length} saved {history.length === 1 ? 'item' : 'items'}</p>
        </div>
        {history.length > 0 && (
          <div>
            {confirmClear ? (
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
            )}
          </div>
        )}
      </div>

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
          <div style={{ display: 'flex', gap: 6 }}>
            {['all', 'video', 'audio'].map(f => (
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
          </div>
        </div>
      )}

      {filtered.length > 0 ? (
        <div className="list-stack">
          {filtered.map(({ item, originalIndex }, idx) => (
            <motion.div
              key={item.id || originalIndex}
              className="list-row"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, delay: Math.min(idx * 0.025, 0.2) }}
            >
              {item.thumbnail ? (
                <img
                  loading="lazy"
                  decoding="async"
                  className="list-thumb"
                  src={item.thumbnail}
                  alt=""
                  onError={e => { e.target.style.display = 'none'; }}
                  onClick={(e) => { e.stopPropagation(); item.filePath && window.electronAPI.openPath(item.filePath); }}
                  style={{ cursor: item.filePath ? 'pointer' : 'default' }}
                />
              ) : (
                <div className="list-thumb"><Film size={18} /></div>
              )}

              <div className="list-body">
                <div
                  className={`list-title ${item.filePath ? 'clickable' : ''}`}
                  onClick={(e) => { e.stopPropagation(); item.filePath && window.electronAPI.openPath(item.filePath); }}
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
                {item.url && (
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
                      title="Open File"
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
            </motion.div>
          ))}
        </div>
      ) : (
        <div className="empty-dropzone">
          <Folder size={24} style={{ color: 'var(--text-muted)', marginBottom: 10 }} />
          <div className="empty-title">{history.length === 0 ? 'No downloads yet' : 'No matching items'}</div>
          <div className="empty-sub">
            {history.length === 0 ? 'Completed downloads appear here for quick access.' : 'Try clearing your search or filter.'}
          </div>
        </div>
      )}
    </div>
  );
}
