import React from 'react';
import { Trash2, ClipboardList } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import QueueItem from '../components/QueueItem';

export default function Queue({ queue, onClearCompleted, onCancel, onRemove, onPause, onResume, onRetry, onHandoff, speedUnit }) {
  const hasCompleted = queue.some(i => i.status === 'done' || i.status === 'failed');
  const downloading = queue.filter(i => i.status === 'downloading').length;
  const paused = queue.filter(i => i.status === 'paused').length;
  const waiting = queue.filter(i => i.status === 'waiting').length;
  const done = queue.filter(i => i.status === 'done').length;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Queue</h1>
          <p className="page-subtitle">
            {queue.length === 0
              ? 'No active or queued downloads'
              : `${downloading} active · ${waiting} waiting · ${paused} paused · ${done} done`}
          </p>
        </div>
        {hasCompleted && (
          <button className="btn btn-secondary btn-sm" onClick={onClearCompleted}>
            <Trash2 size={14} /> Clear Completed
          </button>
        )}
      </div>

      {queue.length > 0 ? (
        <div className="list-stack">
          <AnimatePresence initial={false}>
            {queue.map(item => (
              <motion.div
                key={item.queueId}
                layout
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, x: 18 }}
                transition={{ duration: 0.2 }}
              >
                <QueueItem
                  item={item}
                  onCancel={onCancel}
                  onRemove={onRemove}
                  onPause={onPause}
                  onResume={onResume}
                  onRetry={onRetry}
                  onHandoff={onHandoff}
                  speedUnit={speedUnit}
                />
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      ) : (
        <div className="empty-dropzone">
          <ClipboardList size={24} style={{ color: 'var(--text-muted)', marginBottom: 10 }} />
          <div className="empty-title">Your queue is empty</div>
          <div className="empty-sub">Paste a link in the Download tab to queue videos or audio.</div>
        </div>
      )}
    </div>
  );
}
