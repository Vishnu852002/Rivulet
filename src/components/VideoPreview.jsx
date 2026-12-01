import React from 'react';
import { Film, User, ListVideo, Images, FileDown, Music } from 'lucide-react';
import SurfaceCard from './SurfaceCard';

function formatDuration(seconds) {
  if (!seconds || seconds <= 0) return '';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export default function VideoPreview({ metadata, loading }) {
  if (loading) {
    return (
      <SurfaceCard style={{ display: 'flex', gap: 16, alignItems: 'center', marginBottom: 16 }}>
        <div className="skeleton" style={{ width: 192, height: 108, borderRadius: 10, flexShrink: 0 }} />
        <div style={{ flex: 1 }}>
          <div className="skeleton" style={{ width: '78%', height: 18, marginBottom: 10 }} />
          <div className="skeleton" style={{ width: '42%', height: 14 }} />
        </div>
      </SurfaceCard>
    );
  }

  if (!metadata) return null;

  const isPlaylist = metadata.type === 'playlist';
  const engineLabels = {
    ytdlp: 'Video · yt-dlp',
    'gallery-dl': `Images · gallery-dl (${metadata.itemCount || 1})`,
    aria2c: 'Fast File · aria2c',
    spotdl: 'Music · spotDL',
  };
  const targetUrl = metadata.url || metadata.original_url;
  const durationStr = formatDuration(metadata.duration);

  return (
    <SurfaceCard className="preview-card" style={{ position: 'relative', overflow: 'hidden', marginBottom: 16 }}>
      {metadata.thumbnail && (
        <div
          className="preview-backdrop"
          style={{ backgroundImage: `url(${metadata.thumbnail})` }}
        />
      )}
      <div
        className="preview-thumb-wrap"
        onClick={() => targetUrl && window.electronAPI.openExternal(targetUrl)}
        style={{ cursor: targetUrl ? 'pointer' : 'default' }}
      >
        {metadata.thumbnail ? (
          <img
            className="preview-thumb"
            src={metadata.thumbnail}
            alt={metadata.title}
            onError={(e) => { e.target.style.display = 'none'; }}
          />
        ) : (
          <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--text-muted)' }}>
            <Film size={28} />
          </div>
        )}
        {durationStr && <span className="preview-duration">{durationStr}</span>}
      </div>

      <div className="preview-info">
        <div
          className={`preview-title ${targetUrl ? 'clickable' : ''}`}
          onClick={() => targetUrl && window.electronAPI.openExternal(targetUrl)}
          style={{ cursor: targetUrl ? 'pointer' : 'default' }}
        >
          {metadata.title}
        </div>
        <div className="preview-meta">
          {metadata.uploader && (
            <span className="preview-meta-item">
              <User size={13} /> {metadata.uploader}
            </span>
          )}
          {metadata.engine && (
            <span className="pill pill-accent">
              {metadata.engine === 'gallery-dl' && <Images size={12} />}
              {metadata.engine === 'aria2c' && <FileDown size={12} />}
              {metadata.engine === 'spotdl' && <Music size={12} />}
              {engineLabels[metadata.engine] || metadata.engine}
            </span>
          )}
          {isPlaylist && (
            <span className="pill pill-accent">
              <ListVideo size={12} /> Playlist · {metadata.videoCount} videos
            </span>
          )}
        </div>
      </div>
    </SurfaceCard>
  );
}
