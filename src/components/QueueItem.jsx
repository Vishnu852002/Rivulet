import React from 'react';
import { motion } from 'motion/react';
import { Film, AlertCircle, Pause, Play, Trash2, RotateCcw, Folder, ExternalLink } from 'lucide-react';
import ProgressBar from './ProgressBar';
import HandoffIcon from './HandoffIcon';
import { getHandoffActions } from '../lib/handoff';

const STATUS_PILLS = {
  waiting: { label: 'Waiting', cls: 'pill' },
  downloading: { label: 'Downloading', cls: 'pill pill-accent' },
  paused: { label: 'Paused', cls: 'pill pill-warning' },
  done: { label: 'Done', cls: 'pill pill-success' },
  failed: { label: 'Failed', cls: 'pill pill-error' },
};

export default function QueueItem({ item, onCancel, onRemove, onPause, onResume, onRetry, onHandoff, speedUnit }) {
  const status = STATUS_PILLS[item.status] || STATUS_PILLS.waiting;
  const isAudio = ['mp3', 'm4a', 'aac', 'flac', 'wav', 'opus'].includes(item.format);
  const isImage = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp'].includes((item.format || '').toLowerCase())
    || /\.(jpg|jpeg|png|webp|gif|bmp)$/i.test(item.filePath || '');
  const handoffs = item.status === 'done' && item.filePath ? getHandoffActions(item.filePath, item.format) : [];

  const openInApp = () => {
    if (item.status === 'done' && item.filePath && onHandoff) {
      onHandoff(item.filePath, isImage ? { target: 'files', mode: 'img-convert' } : { target: 'studio', mode: 'convert' });
    }
  };

  return (
    <motion.div
      className="list-row"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.18 }}
    >
      {item.thumbnail ? (
        <img
          className="list-thumb"
          src={item.thumbnail}
          alt=""
          onClick={openInApp}
          style={{ cursor: item.status === 'done' && item.filePath ? 'pointer' : 'default' }}
          onError={e => { e.target.style.display = 'none'; }}
        />
      ) : (
        <div className="list-thumb" onClick={openInApp} style={{ cursor: item.status === 'done' && item.filePath ? 'pointer' : 'default' }}>
          <Film size={18} />
        </div>
      )}

      <div className="list-body">
        <div
          className={`list-title ${item.status === 'done' && item.filePath ? 'clickable' : ''}`}
          onClick={openInApp}
          title={item.status === 'done' && item.filePath ? 'Open in Rivulet' : item.title}
        >
          {item.title || 'Untitled'}
        </div>
        <div className="list-meta">
          <span className="pill">{item.format?.toUpperCase() || 'MP4'}</span>
          {item.quality && item.quality !== 'best' && !isAudio && (
            <span className="tabular">
              {/^\d+$/.test(String(item.quality)) ? `${item.quality}p` : item.quality}
            </span>
          )}
          <span className={status.cls}>{status.label}</span>
        </div>

        {item.status === 'downloading' && (
          <ProgressBar
            percentage={item.progress}
            speed={item.speed}
            eta={item.eta}
            downloaded={item.downloaded}
            total={item.total}
            speedUnit={speedUnit}
          />
        )}

        {item.status === 'paused' && (
          <div style={{ fontSize: 12, color: 'var(--warning)', marginTop: 6 }} className="tabular">
            Paused at {(item.progress || 0).toFixed(1)}%
          </div>
        )}

        {item.status === 'failed' && item.error && (
          <div style={{ fontSize: 12, color: 'var(--error)', marginTop: 6, display: 'flex', alignItems: 'center', gap: 5 }}>
            <AlertCircle size={13} /> {item.error}
          </div>
        )}

        {handoffs.length > 0 && onHandoff && (
          <div className="handoff-row">
            {handoffs.map(action => (
              <button
                key={action.id}
                type="button"
                className="handoff-chip"
                onClick={() => onHandoff(item.filePath, action)}
              >
                <HandoffIcon icon={action.icon} size={11} /> {action.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="list-actions">
        {item.status === 'downloading' && (
          <>
            <button className="btn-icon" onClick={() => onPause(item.queueId)} title="Pause">
              <Pause size={15} />
            </button>
            <button className="btn btn-danger btn-sm" onClick={() => onCancel(item.queueId)}>
              Cancel
            </button>
          </>
        )}

        {item.status === 'paused' && (
          <button className="btn btn-secondary btn-sm" onClick={() => onResume(item.queueId)}>
            <Play size={13} /> Resume
          </button>
        )}

        {item.status === 'failed' && (
          <button className="btn btn-secondary btn-sm" onClick={() => onRetry(item.queueId)}>
            <RotateCcw size={13} /> Retry
          </button>
        )}

        {item.status === 'done' && item.filePath && (
          <>
            <button className="btn-icon" onClick={() => window.electronAPI.openPath(item.filePath)} title="Open File">
              <ExternalLink size={15} />
            </button>
            <button className="btn-icon" onClick={() => window.electronAPI.showItemInFolder(item.filePath)} title="Show in Folder">
              <Folder size={15} />
            </button>
          </>
        )}

        {item.status !== 'downloading' && (
          <button className="btn-icon" onClick={() => onRemove(item.queueId)} title="Remove">
            <Trash2 size={15} />
          </button>
        )}
      </div>
    </motion.div>
  );
}
