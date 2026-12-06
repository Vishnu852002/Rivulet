import React from 'react';
import { Trash2, ClipboardList } from 'lucide-react';
import QueueItem from '../components/QueueItem';
import PageHeader from '../components/PageHeader';
import HoldButton from '../components/reactbits/HoldButton';
import SurfaceCard from '../components/SurfaceCard';
import AnimatedList from '../components/reactbits/AnimatedList';
import CountUp from '../components/reactbits/CountUp';

export default function Queue({ queue, onClearCompleted, onCancel, onRemove, onPause, onResume, onRetry, onHandoff, speedUnit }) {
  const hasCompleted = queue.some(i => i.status === 'done' || i.status === 'failed');
  const downloading = queue.filter(i => i.status === 'downloading').length;
  const paused = queue.filter(i => i.status === 'paused').length;
  const waiting = queue.filter(i => i.status === 'waiting').length;
  const done = queue.filter(i => i.status === 'done').length;
  const isLight = typeof document !== 'undefined' && document.documentElement.classList.contains('light-mode');

  return (
    <div>
      <PageHeader
        title="Queue"
        subtitle={
          queue.length === 0 ? (
            'No active or queued downloads'
          ) : (
            <span className="tabular">
              {downloading} active · {waiting} waiting · {paused} paused · {done} done
            </span>
          )
        }
        right={
          hasCompleted ? (
            <HoldButton
              onHold={onClearCompleted}
              holdTime={900}
              size="sm"
              radius={10}
              backgroundColor="rgba(255,255,255,0.06)"
              fillColor="#ef4444"
              icon={<Trash2 size={14} />}
              doneLabel="Cleared"
            >
              Hold to Clear
            </HoldButton>
          ) : null
        }
      />

      {queue.length > 0 ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {[...queue].reverse().map((item) => (
            <QueueItem
              key={item.queueId}
              item={item}
              onCancel={onCancel}
              onRemove={onRemove}
              onPause={onPause}
              onResume={onResume}
              onRetry={onRetry}
              onHandoff={onHandoff}
              speedUnit={speedUnit}
            />
          ))}
        </div>
      ) : (
        <SurfaceCard style={{ textAlign: 'center', padding: '44px 24px' }}>
          <ClipboardList size={24} style={{ color: 'var(--text-muted)', marginBottom: 10 }} />
          <div className="empty-title">Your queue is empty</div>
          <div className="empty-sub">Paste a link in the Download tab to queue videos or audio.</div>
        </SurfaceCard>
      )}
    </div>
  );
}
