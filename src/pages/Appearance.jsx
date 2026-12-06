import React, { useEffect, useState } from 'react';
import { Palette, Sparkles, Type, Layers, Square, Check, RotateCcw } from 'lucide-react';

export const APPEARANCE_PRESETS = [
  {
    id: 'obsidian-aurora',
    name: 'Obsidian Aurora',
    desc: 'Deep slate with soft aurora glow',
    preview: ['#0c0d10', '#181b22', '#38bdf8'],
    config: {
      accentColor: 'cyan',
      surfacePalette: 'slate',
      backdropStyle: 'aurora',
      cardFeel: 'glass',
      fontStyle: 'geist',
      fontSize: '14',
    },
  },
  {
    id: 'midnight-oled',
    name: 'Midnight OLED',
    desc: 'True black with crisp outlines',
    preview: ['#000000', '#0a0a0c', '#818cf8'],
    config: {
      accentColor: 'indigo',
      surfacePalette: 'oled',
      backdropStyle: 'solid',
      cardFeel: 'outline',
      fontStyle: 'geist',
      fontSize: '13',
    },
  },
  {
    id: 'warm-mocha',
    name: 'Warm Mocha',
    desc: 'Espresso charcoal with amber warmth',
    preview: ['#141110', '#1e1917', '#fbbf24'],
    config: {
      accentColor: 'amber',
      surfacePalette: 'mocha',
      backdropStyle: 'aurora',
      cardFeel: 'matte',
      fontStyle: 'Segoe UI',
      fontSize: '14',
    },
  },
  {
    id: 'crimson-studio',
    name: 'Crimson Studio',
    desc: 'Dark studio with crimson highlights',
    preview: ['#0d090b', '#191115', '#ef4444'],
    config: {
      accentColor: 'crimson',
      surfacePalette: 'slate',
      backdropStyle: 'aurora',
      cardFeel: 'glass',
      fontStyle: 'geist',
      fontSize: '14',
    },
  },
  {
    id: 'terminal',
    name: 'Terminal',
    desc: 'Monospace grid with emerald accents',
    preview: ['#080c0a', '#0f1613', '#34d399'],
    config: {
      accentColor: 'emerald',
      surfacePalette: 'oled',
      backdropStyle: 'grid',
      cardFeel: 'outline',
      fontStyle: 'mono',
      fontSize: '13',
    },
  },
  {
    id: 'paper-light',
    name: 'Paper Light',
    desc: 'Clean daylight surface',
    preview: ['#f4f6fa', '#ffffff', '#0284c7'],
    config: {
      accentColor: 'cyan',
      surfacePalette: 'light',
      backdropStyle: 'solid',
      cardFeel: 'matte',
      fontStyle: 'Segoe UI',
      fontSize: '14',
    },
  },
];

const ACCENT_OPTIONS = [
  { id: 'cyan', label: 'Cyan', color: '#38bdf8' },
  { id: 'emerald', label: 'Emerald', color: '#34d399' },
  { id: 'violet', label: 'Violet', color: '#a78bfa' },
  { id: 'amber', label: 'Amber', color: '#fbbf24' },
  { id: 'rose', label: 'Rose', color: '#fb7185' },
  { id: 'crimson', label: 'Crimson', color: '#ef4444' },
  { id: 'indigo', label: 'Indigo', color: '#818cf8' },
  { id: 'mint', label: 'Mint', color: '#2dd4bf' },
];

const SURFACE_OPTIONS = [
  { id: 'slate', label: 'Deep Slate' },
  { id: 'oled', label: 'OLED Black' },
  { id: 'mocha', label: 'Warm Mocha' },
  { id: 'light', label: 'Paper Light' },
];

const BACKDROP_OPTIONS = [
  { id: 'aurora', label: 'Soft Aurora' },
  { id: 'silk', label: 'Silk' },
  { id: 'darkveil', label: 'Dark Veil' },
  { id: 'threads', label: 'Threads' },
  { id: 'grainient', label: 'Grainient' },
  { id: 'solid', label: 'Minimal Solid' },
];

const CARD_FEEL_OPTIONS = [
  { id: 'glass', label: 'Glass' },
  { id: 'matte', label: 'Flat Matte' },
  { id: 'outline', label: 'Crisp Outline' },
];

const FONT_SIZE_OPTIONS = ['12', '13', '14', '15', '16', '17', '18'];

const BACKDROP_CONTROLS = {
  aurora: [
    { key: 'speed', label: 'Speed', min: 0.1, max: 1.5, step: 0.1, def: 0.4 },
    { key: 'brightness', label: 'Brightness', min: 0.2, max: 1.2, step: 0.05, def: 0.65 },
    { key: 'bandHeight', label: 'Band Height', min: 0.2, max: 1.0, step: 0.05, def: 0.55 },
    { key: 'bandSpread', label: 'Band Spread', min: 0.5, max: 2.0, step: 0.1, def: 1.1 },
  ],
  silk: [
    { key: 'speed', label: 'Speed', min: 0.5, max: 8, step: 0.5, def: 5 },
    { key: 'scale', label: 'Scale', min: 0.5, max: 2.5, step: 0.1, def: 1 },
    { key: 'noiseIntensity', label: 'Noise', min: 0, max: 3, step: 0.1, def: 1.5 },
    { key: 'sheen', label: 'Sheen', min: 0, max: 1, step: 0.05, def: 0.5 },
    { key: 'depth', label: 'Depth', min: 0, max: 1, step: 0.05, def: 0.5 },
    { key: 'glow', label: 'Glow', min: 0, max: 1, step: 0.05, def: 0.3 },
    { key: 'ripple', label: 'Ripple', min: 0, max: 2, step: 0.1, def: 1 },
    { key: 'wave', label: 'Wave', min: 0, max: 2, step: 0.1, def: 1 },
    { key: 'rotation', label: 'Rotation', min: 0, max: 6.28, step: 0.1, def: 0 },
  ],
  darkveil: [
    { key: 'speed', label: 'Speed', min: 0.1, max: 2, step: 0.1, def: 0.5 },
    { key: 'scale', label: 'Scale', min: 0.5, max: 2.5, step: 0.1, def: 1 },
    { key: 'flow', label: 'Flow', min: 0, max: 2, step: 0.1, def: 1 },
    { key: 'warp', label: 'Warp', min: 0, max: 1, step: 0.05, def: 0 },
    { key: 'brightness', label: 'Brightness', min: 0.2, max: 1.5, step: 0.05, def: 1 },
    { key: 'sheen', label: 'Sheen', min: 0, max: 1, step: 0.05, def: 0 },
    { key: 'glow', label: 'Glow', min: 0, max: 1, step: 0.05, def: 0.4 },
    { key: 'grain', label: 'Grain', min: 0, max: 0.2, step: 0.01, def: 0.03 },
    { key: 'rotation', label: 'Rotation', min: 0, max: 6.28, step: 0.1, def: 0 },
  ],
  threads: [
    { key: 'speed', label: 'Speed', min: 0.1, max: 2, step: 0.1, def: 0.6 },
    { key: 'amplitude', label: 'Amplitude', min: 0.2, max: 3, step: 0.1, def: 1.7 },
    { key: 'distance', label: 'Distance', min: 0, max: 1.5, step: 0.05, def: 0.4 },
    { key: 'lineCount', label: 'Line Count', min: 20, max: 140, step: 5, def: 90 },
    { key: 'thickness', label: 'Thickness', min: 0.2, max: 2, step: 0.1, def: 0.6 },
    { key: 'softness', label: 'Softness', min: 0.2, max: 2.5, step: 0.1, def: 1.3 },
    { key: 'waves', label: 'Waves', min: 0.2, max: 2.5, step: 0.05, def: 1.05 },
    { key: 'angle', label: 'Angle', min: -90, max: 90, step: 5, def: 25 },
  ],
  grainient: [
    { key: 'speed', label: 'Speed', min: 0.1, max: 3, step: 0.1, def: 1 },
    { key: 'flow', label: 'Flow', min: 0, max: 2, step: 0.1, def: 0.8 },
    { key: 'scale', label: 'Scale', min: 0.5, max: 2.5, step: 0.1, def: 1 },
    { key: 'angle', label: 'Angle', min: 0, max: 360, step: 5, def: 55 },
    { key: 'bands', label: 'Bands', min: 0.5, max: 4, step: 0.5, def: 1 },
    { key: 'softness', label: 'Softness', min: 0.2, max: 2, step: 0.1, def: 1 },
    { key: 'silk', label: 'Silk', min: 0, max: 1, step: 0.05, def: 0.35 },
    { key: 'grainAmount', label: 'Grain', min: 0, max: 0.25, step: 0.01, def: 0.08 },
    { key: 'contrast', label: 'Contrast', min: 0.5, max: 1.8, step: 0.05, def: 1 },
    { key: 'saturation', label: 'Saturation', min: 0, max: 2, step: 0.05, def: 1 },
  ],
};

function SegmentedRow({ options, value, onChange }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
      {options.map((opt) => {
        const active = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            onClick={() => onChange(opt.id)}
            style={{
              padding: '7px 14px',
              borderRadius: 8,
              fontSize: 12.5,
              fontWeight: active ? 600 : 500,
              cursor: 'pointer',
              background: active ? 'var(--accent-soft)' : 'var(--bg-input)',
              color: active ? 'var(--accent)' : 'var(--text-secondary)',
              border: `1px solid ${active ? 'var(--accent-border)' : 'var(--border)'}`,
              transition: 'all 0.15s ease',
            }}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export default function Appearance({ appearance, onUpdateAppearance, onApplyPreset }) {
  const [systemFonts, setSystemFonts] = useState([]);

  useEffect(() => {
    let cancelled = false;
    window.electronAPI?.listSystemFonts?.().then((fonts) => {
      if (!cancelled && Array.isArray(fonts)) setSystemFonts(fonts);
    }).catch(() => {});
    return () => { cancelled = true; };
  }, []);

  const activePresetId = APPEARANCE_PRESETS.find((p) =>
    Object.entries(p.config).every(([k, v]) => appearance[k] === v)
  )?.id;

  return (
    <div className="page-container" style={{ maxWidth: 820, margin: '0 auto', display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Palette size={22} style={{ color: 'var(--accent)' }} /> Appearance
          </h1>
          <p className="page-subtitle">Customize presets, surfaces, backdrop, typography, and card feel</p>
        </div>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => onApplyPreset(APPEARANCE_PRESETS[0].config)}
        >
          <RotateCcw size={13} /> Reset to Default
        </button>
      </div>

      {/* Full Theme Presets */}
      <div className="card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Sparkles size={15} style={{ color: 'var(--accent)' }} />
          <span style={{ fontSize: 13.5, fontWeight: 600 }}>Theme Presets</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 10 }}>
          {APPEARANCE_PRESETS.map((preset) => {
            const active = activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => onApplyPreset(preset.config)}
                style={{
                  textAlign: 'left',
                  padding: '12px 14px',
                  borderRadius: 10,
                  cursor: 'pointer',
                  background: active ? 'var(--accent-soft)' : 'var(--bg-input)',
                  border: `1px solid ${active ? 'var(--accent-border)' : 'var(--border)'}`,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                  transition: 'all 0.15s ease',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                  <div style={{ display: 'flex', gap: 5 }}>
                    {preset.preview.map((hex, i) => (
                      <span
                        key={i}
                        style={{
                          width: 14,
                          height: 14,
                          borderRadius: '50%',
                          background: hex,
                          border: '1px solid rgba(255,255,255,0.18)',
                        }}
                      />
                    ))}
                  </div>
                  {active && <Check size={14} style={{ color: 'var(--accent)' }} />}
                </div>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>{preset.name}</div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>{preset.desc}</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Accent Color */}
      <div className="card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <span style={{ fontSize: 13.5, fontWeight: 600 }}>Accent Color</span>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          {ACCENT_OPTIONS.map((opt) => {
            const active = appearance.accentColor === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onUpdateAppearance('accentColor', opt.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '7px 12px',
                  borderRadius: 999,
                  cursor: 'pointer',
                  background: active ? 'var(--accent-soft)' : 'var(--bg-input)',
                  border: `1px solid ${active ? 'var(--accent-border)' : 'var(--border)'}`,
                  color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                  fontSize: 12.5,
                  fontWeight: active ? 600 : 500,
                }}
              >
                <span style={{ width: 12, height: 12, borderRadius: '50%', background: opt.color }} />
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Surface & Backdrop */}
      <div className="card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Layers size={15} style={{ color: 'var(--accent)' }} />
          <span style={{ fontSize: 13.5, fontWeight: 600 }}>Surface &amp; Backdrop</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span className="form-label">Background / Surface Palette</span>
          <SegmentedRow options={SURFACE_OPTIONS} value={appearance.surfacePalette} onChange={(v) => onUpdateAppearance('surfacePalette', v)} />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span className="form-label">Backdrop Style</span>
          <SegmentedRow options={BACKDROP_OPTIONS} value={appearance.backdropStyle} onChange={(v) => onUpdateAppearance('backdropStyle', v)} />
        </div>
        {BACKDROP_CONTROLS[appearance.backdropStyle] && (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12, paddingTop: 6, borderTop: '1px solid var(--border)' }}>
            {BACKDROP_CONTROLS[appearance.backdropStyle].map((ctrl) => {
              const cur = appearance.backdropConfig?.[appearance.backdropStyle]?.[ctrl.key] ?? ctrl.def;
              return (
                <div key={ctrl.key} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5, color: 'var(--text-secondary)' }}>
                    <span>{ctrl.label}</span>
                    <span className="tabular" style={{ color: 'var(--text-muted)' }}>{cur}</span>
                  </div>
                  <input
                    type="range"
                    min={ctrl.min}
                    max={ctrl.max}
                    step={ctrl.step}
                    value={cur}
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      const prevCfg = appearance.backdropConfig || {};
                      const prevStyle = prevCfg[appearance.backdropStyle] || {};
                      onUpdateAppearance('backdropConfig', {
                        ...prevCfg,
                        [appearance.backdropStyle]: { ...prevStyle, [ctrl.key]: val },
                      });
                    }}
                    style={{ accentColor: 'var(--accent)', width: '100%' }}
                  />
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Card Feel & Typography */}
      <div className="card" style={{ padding: 18, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Square size={15} style={{ color: 'var(--accent)' }} />
          <span style={{ fontSize: 13.5, fontWeight: 600 }}>Cards &amp; Typography</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span className="form-label">Card &amp; Border Feel</span>
          <SegmentedRow options={CARD_FEEL_OPTIONS} value={appearance.cardFeel} onChange={(v) => onUpdateAppearance('cardFeel', v)} />
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <label className="form-label" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Type size={13} /> Font Style
            </label>
            <select
              className="form-input"
              value={appearance.fontStyle}
              onChange={(e) => onUpdateAppearance('fontStyle', e.target.value)}
            >
              <option value="geist">Geist (Default)</option>
              <option value="mono">Geist Mono</option>
              {systemFonts.map((f) => (
                <option key={f} value={f}>{f}</option>
              ))}
            </select>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <label className="form-label">Font Size (px)</label>
            <select
              className="form-input"
              value={String(appearance.fontSize || '14')}
              onChange={(e) => onUpdateAppearance('fontSize', e.target.value)}
            >
              {FONT_SIZE_OPTIONS.map((sz) => (
                <option key={sz} value={sz}>{sz}px</option>
              ))}
            </select>
          </div>
        </div>
      </div>
    </div>
  );
}
