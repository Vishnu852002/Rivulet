import React, { useState, useRef, useEffect } from 'react';
import { convertFileSrc } from '@tauri-apps/api/core';
import { Play, Pause, Columns2 } from 'lucide-react';
import { isTauri } from '../lib/bridge';

function toSrc(p) {
  if (!p) return '';
  return isTauri() ? convertFileSrc(p) : `file:///${p.replace(/\\/g, '/')}`;
}

function fmtMb(bytes) {
  if (!bytes) return '—';
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export default function SplitCompare({ beforePath, afterPath }) {
  const [splitPct, setSplitPct] = useState(50);
  const [playing, setPlaying] = useState(false);
  const [sizes, setSizes] = useState({ before: 0, after: 0 });
  const beforeRef = useRef(null);
  const afterRef = useRef(null);
  const boxRef = useRef(null);

  useEffect(() => {
    if (!beforePath || !afterPath) return;
    window.electronAPI.getFileSizes?.([beforePath, afterPath]).then((res) => {
      if (res) {
        setSizes({ before: res[beforePath] || 0, after: res[afterPath] || 0 });
      }
    });
  }, [beforePath, afterPath]);

  const isVideo = /\.(mp4|mkv|webm|mov|avi|m4v)$/i.test(afterPath || '');
  if (!beforePath || !afterPath || !isVideo) return null;

  const toggleSyncPlay = () => {
    const a = beforeRef.current;
    const b = afterRef.current;
    if (!a || !b) return;
    if (a.paused) {
      b.currentTime = a.currentTime;
      a.play().catch(() => {});
      b.play().catch(() => {});
      setPlaying(true);
    } else {
      a.pause();
      b.pause();
      setPlaying(false);
    }
  };

  const updateSplit = (clientX) => {
    if (!boxRef.current) return;
    const rect = boxRef.current.getBoundingClientRect();
    const pct = Math.max(5, Math.min(95, ((clientX - rect.left) / rect.width) * 100));
    setSplitPct(pct);
  };

  const savedPct = sizes.before > 0 && sizes.after > 0
    ? Math.round(((sizes.before - sizes.after) / sizes.before) * 100)
    : null;

  return (
    <div style={{ marginTop: 14 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8, flexWrap: 'wrap', gap: 8 }}>
        <span className="section-label" style={{ marginBottom: 0, display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <Columns2 size={13} /> Split-Screen Quality Compare
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 12 }} className="tabular">
          <span style={{ color: 'var(--text-secondary)' }}>
            Original: <strong>{fmtMb(sizes.before)}</strong> → Compressed: <strong style={{ color: 'var(--success)' }}>{fmtMb(sizes.after)}</strong>
            {savedPct !== null && savedPct > 0 ? ` (-${savedPct}%)` : ''}
          </span>
          <button type="button" className="btn btn-secondary btn-sm" onClick={toggleSyncPlay}>
            {playing ? <Pause size={12} /> : <Play size={12} />} {playing ? 'Pause' : 'Compare Play'}
          </button>
        </div>
      </div>

      <div
        ref={boxRef}
        onMouseMove={(e) => { if (e.buttons === 1) updateSplit(e.clientX); }}
        onMouseDown={(e) => updateSplit(e.clientX)}
        style={{
          position: 'relative',
          width: '100%',
          aspectRatio: '16 / 9',
          maxHeight: 320,
          borderRadius: 14,
          overflow: 'hidden',
          background: '#07090d',
          border: '1px solid var(--border)',
          cursor: 'ew-resize',
          userSelect: 'none',
        }}
      >
        <video
          ref={afterRef}
          src={toSrc(afterPath)}
          muted
          loop
          playsInline
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain' }}
        />
        <div
          style={{
            position: 'absolute',
            inset: 0,
            clipPath: `inset(0 ${100 - splitPct}% 0 0)`,
          }}
        >
          <video
            ref={beforeRef}
            src={toSrc(beforePath)}
            muted
            loop
            playsInline
            style={{ width: '100%', height: '100%', objectFit: 'contain' }}
          />
        </div>
        <div
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: `${splitPct}%`,
            width: 2,
            background: 'var(--accent)',
            boxShadow: '0 0 10px rgba(0,0,0,0.6)',
            pointerEvents: 'none',
          }}
        />
        <span style={{ position: 'absolute', top: 10, left: 10, padding: '3px 8px', borderRadius: 6, fontSize: 10.5, fontWeight: 650, background: 'rgba(10,12,16,0.75)', color: '#f8fafc', pointerEvents: 'none' }}>
          Original
        </span>
        <span style={{ position: 'absolute', top: 10, right: 10, padding: '3px 8px', borderRadius: 6, fontSize: 10.5, fontWeight: 650, background: 'rgba(10,12,16,0.75)', color: 'var(--accent)', pointerEvents: 'none' }}>
          Compressed
        </span>
      </div>
    </div>
  );
}
