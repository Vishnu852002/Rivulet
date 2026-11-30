import React from 'react';
import { ExternalLink } from 'lucide-react';

export default function InfiniteSlider({ items = [], speedSeconds = 26, onItemClick }) {
  const doubled = [...items, ...items];
  return (
    <div className="inf-slider-wrap">
      <div
        className="inf-slider-track"
        style={{ animationDuration: `${speedSeconds}s` }}
      >
        {doubled.map((item, idx) => (
          <button
            key={`${item.name}-${idx}`}
            type="button"
            className="inf-slider-item"
            onClick={() => onItemClick?.(item)}
            title={item.url}
          >
            <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{item.name}</span>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{item.role}</span>
            <ExternalLink size={11} style={{ color: 'var(--accent)', opacity: 0.8 }} />
          </button>
        ))}
      </div>
    </div>
  );
}
