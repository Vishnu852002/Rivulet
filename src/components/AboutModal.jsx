import React, { useState } from 'react';
import { X, Info, BookOpen, Cpu, Shield, FileText } from 'lucide-react';

const TABS = [
  { id: 'product', label: 'Product', icon: Info },
  { id: 'guides', label: 'Guides', icon: BookOpen },
  { id: 'programs', label: 'Programs Used', icon: Cpu },
  { id: 'privacy', label: 'Privacy Policy', icon: Shield },
  { id: 'tos', label: 'ToS / EULA', icon: FileText },
];

export default function AboutModal({ open, onClose, appVersion = '2.1.1', buildNumber = '0', onOpenSetup, onOpenChangelog }) {
  const [tab, setTab] = useState('product');
  if (!open) return null;

  return (
    <div className="cmdk-backdrop" onClick={onClose} style={{ zIndex: 10000 }}>
      <div
        className="cmdk-dialog"
        onClick={(e) => e.stopPropagation()}
        style={{ maxWidth: 640, width: '92vw', padding: 22 }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
          <div>
            <div style={{ fontSize: 17, fontWeight: 700, letterSpacing: '-0.02em' }}>
              About Rivulet <span style={{ fontSize: 12, fontWeight: 500, color: 'var(--text-muted)' }}>v{appVersion} (Build {buildNumber})</span>
            </div>
            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 2 }}>
              All-in-one local media downloader, studio &amp; file utility
            </div>
          </div>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Close About">
            <X size={16} />
          </button>
        </div>

        <div className="mode-switch" style={{ marginBottom: 16, flexWrap: 'wrap' }}>
          {TABS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              className={`mode-btn ${tab === id ? 'active' : ''}`}
              onClick={() => setTab(id)}
            >
              {tab === id && <div className="mode-active-pill" />}
              <Icon size={13} />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div style={{ fontSize: 13, lineHeight: 1.6, color: 'var(--text-secondary)', maxHeight: 340, overflowY: 'auto', paddingRight: 4 }}>
          {tab === 'product' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <p style={{ margin: 0 }}>
                <strong style={{ color: 'var(--text-primary)' }}>Rivulet</strong> combines video/audio/image downloading, media compression &amp; trimming, PDF/image/OCR tools, and local Wi-Fi Phone Drop in one native Windows app.
              </p>
              <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => { onClose(); onOpenSetup?.(); }}>
                  Open Setup Guide
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => { onClose(); onOpenChangelog?.(); }}>
                  What&apos;s New
                </button>
              </div>
            </div>
          )}

          {tab === 'guides' && (
            <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 8 }}>
              <li><strong style={{ color: 'var(--text-primary)' }}>Downloading:</strong> Paste any link in <em>Download</em>. Spotify links auto-switch to Music mode.</li>
              <li><strong style={{ color: 'var(--text-primary)' }}>Private / Age-Gated Links:</strong> Enable browser cookies in <em>Settings → Cookies &amp; Network</em>.</li>
              <li><strong style={{ color: 'var(--text-primary)' }}>Quick Handoffs:</strong> Use <em>Make Smaller</em>, <em>Cut Clip</em>, or <em>Clean Photo</em> directly from Queue or History.</li>
              <li><strong style={{ color: 'var(--text-primary)' }}>Pro Mode:</strong> Toggle <em>Pro Mode</em> in Settings for SponsorBlock, Smart Clipper, and frame-stepping.</li>
            </ul>
          )}

          {tab === 'programs' && (
            <ul style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <li><strong style={{ color: 'var(--text-primary)' }}>yt-dlp:</strong> Video &amp; audio extraction across 1,000+ sites.</li>
              <li><strong style={{ color: 'var(--text-primary)' }}>gallery-dl:</strong> Image &amp; gallery downloads.</li>
              <li><strong style={{ color: 'var(--text-primary)' }}>spotDL:</strong> Spotify track &amp; playlist matching with album art.</li>
              <li><strong style={{ color: 'var(--text-primary)' }}>FFmpeg:</strong> Local video/audio compression, trimming, and normalization.</li>
              <li><strong style={{ color: 'var(--text-primary)' }}>aria2c:</strong> Multi-connection accelerated file downloads.</li>
              <li><strong style={{ color: 'var(--text-primary)' }}>Tauri &amp; React:</strong> Lightweight native Windows shell and UI.</li>
            </ul>
          )}

          {tab === 'privacy' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <p style={{ margin: 0 }}>
                <strong style={{ color: 'var(--text-primary)' }}>100% Local &amp; Zero Telemetry.</strong> Rivulet does not collect analytics, crash reports, or usage tracking.
              </p>
              <p style={{ margin: 0 }}>
                Your download history, queue, and settings stay strictly on your device. Browser cookies (when enabled) are read locally only to authenticate your own downloads.
              </p>
            </div>
          )}

          {tab === 'tos' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <p style={{ margin: 0 }}>
                Rivulet is provided &ldquo;as is&rdquo; without warranty of any kind. You are solely responsible for complying with copyright laws and the terms of service of any website you download from.
              </p>
              <p style={{ margin: 0 }}>
                Bundled open-source engines (yt-dlp, gallery-dl, FFmpeg, aria2c, spotDL) remain under their respective open-source licenses.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
