import React from 'react';
import { Upload } from 'lucide-react';

export default function DropZone({ label = 'Drop files here or click to browse', hint, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{
        width: '100%',
        padding: '22px 16px',
        borderRadius: 12,
        border: '1.5px dashed var(--border-strong, rgba(255,255,255,0.18))',
        background: 'rgba(255, 255, 255, 0.02)',
        color: 'var(--text-secondary)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        cursor: 'pointer',
        transition: 'border-color 150ms ease, background-color 150ms ease',
      }}
      onMouseEnter={(e) => {
        e.currentTarget.style.borderColor = 'var(--accent)';
        e.currentTarget.style.background = 'var(--accent-soft)';
      }}
      onMouseLeave={(e) => {
        e.currentTarget.style.borderColor = 'var(--border-strong, rgba(255,255,255,0.18))';
        e.currentTarget.style.background = 'rgba(255, 255, 255, 0.02)';
      }}
    >
      <Upload size={18} style={{ color: 'var(--accent)' }} />
      <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>{label}</span>
      {hint && <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{hint}</span>}
    </button>
  );
}
