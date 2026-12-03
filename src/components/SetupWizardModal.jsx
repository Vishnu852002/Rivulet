import React from 'react';
import {
  FolderDown, FolderOpen, Cookie, Sparkles, Clapperboard, FileText,
  Check, X, ClipboardList, Zap
} from 'lucide-react';
import Stepper, { Step } from './reactbits/Stepper';

const BROWSER_CHOICES = [
  { id: 'brave', label: 'Brave' },
  { id: 'chrome', label: 'Chrome' },
  { id: 'edge', label: 'Edge' },
  { id: 'firefox', label: 'Firefox' },
  { id: 'none', label: 'None (Public only)' },
];

export default function SetupWizardModal({
  open,
  onClose,
  downloadFolder,
  onDownloadFolderChange,
  smartFolders,
  onToggleSmartFolders,
  cookiesBrowser,
  onCookiesBrowserChange,
  clipboardWatcher,
  onToggleClipboardWatcher,
  miniDropZone,
  onToggleMiniDropZone,
  autoUpdateEngines,
  onToggleAutoUpdateEngines,
}) {
  if (!open) return null;

  const isLight = typeof document !== 'undefined' && document.documentElement.classList.contains('light-mode');

  const handlePickFolder = async () => {
    const picked = await window.electronAPI?.selectFolder?.();
    if (picked) onDownloadFolderChange?.(picked);
  };

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9500,
        background: 'rgba(6, 9, 14, 0.72)',
        backdropFilter: 'blur(10px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
      }}
    >
      <div style={{ width: '100%', maxWidth: 560, position: 'relative' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: 12,
            padding: '0 4px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div
              style={{
                width: 32,
                height: 32,
                borderRadius: 10,
                background: 'var(--accent-soft)',
                color: 'var(--accent)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Sparkles size={16} />
            </div>
            <div>
              <div style={{ fontSize: 15.5, fontWeight: 700, lineHeight: 1.2 }}>Welcome to Rivulet</div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Quick first-time setup</div>
            </div>
          </div>
          <button
            type="button"
            className="btn-icon"
            onClick={onClose}
            title="Skip setup"
            aria-label="Skip setup"
          >
            <X size={15} />
          </button>
        </div>

        <Stepper
          initialStep={1}
          onFinalStepCompleted={onClose}
          theme={isLight ? 'light' : 'dark'}
          accentColor="var(--accent-strong)"
          backButtonText="Back"
          nextButtonText="Continue"
          completeButtonText="Start Using Rivulet"
          maxWidth={560}
        >
          <Step>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <div style={{ fontSize: 14.5, fontWeight: 650, marginBottom: 4, display: 'flex', alignItems: 'center', gap: 7 }}>
                  <FolderDown size={15} style={{ color: 'var(--accent)' }} />
                  Download Folder &amp; Smart Subfolders
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  Choose where Rivulet saves downloads. Smart Subfolders sorts into{' '}
                  <code>Videos/</code>, <code>Images/</code>, <code>Music/</code>, and <code>Files/</code>.
                </div>
              </div>

              <div className="surface surface-padded" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginBottom: 2 }}>Default Folder</div>
                  <div style={{ fontSize: 13, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {downloadFolder || 'System Downloads Folder'}
                  </div>
                </div>
                <button type="button" className="btn btn-secondary btn-sm" onClick={handlePickFolder}>
                  <FolderOpen size={13} /> Change
                </button>
              </div>

              <div className="surface surface-padded" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <div>
                  <div style={{ fontSize: 13.5, fontWeight: 600 }}>Smart Output Subfolders</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    Auto-sort into Videos, Images, Music &amp; Files
                  </div>
                </div>
                <button
                  type="button"
                  className={`switch ${smartFolders ? 'active' : ''}`}
                  onClick={() => onToggleSmartFolders?.(!smartFolders)}
                  aria-label="Toggle smart output subfolders"
                >
                  <span className="switch-thumb" />
                </button>
              </div>
            </div>
          </Step>

          <Step>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <div style={{ fontSize: 14.5, fontWeight: 650, marginBottom: 4, display: 'flex', alignItems: 'center', gap: 7 }}>
                  <Cookie size={15} style={{ color: 'var(--accent)' }} />
                  Browser Cookies (YouTube, Instagram, X)
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  Pick the browser where you&apos;re signed in so Rivulet can fetch private posts and high-res carousels.
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))', gap: 8 }}>
                {BROWSER_CHOICES.map((b) => {
                  const active = cookiesBrowser === b.id;
                  return (
                    <button
                      key={b.id}
                      type="button"
                      className={`btn btn-sm ${active ? 'btn-primary' : 'btn-secondary'}`}
                      style={{ justifyContent: 'space-between', padding: '9px 12px' }}
                      onClick={() => onCookiesBrowserChange?.(b.id)}
                    >
                      <span>{b.label}</span>
                      {active && <Check size={13} />}
                    </button>
                  );
                })}
              </div>
            </div>
          </Step>

          <Step>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div>
                <div style={{ fontSize: 14.5, fontWeight: 650, marginBottom: 4, display: 'flex', alignItems: 'center', gap: 7 }}>
                  <Zap size={15} style={{ color: 'var(--accent)' }} />
                  Power Conveniences
                </div>
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                  Choose the background helpers you want active.
                </div>
              </div>

              <div className="surface surface-padded" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <div>
                  <div style={{ fontSize: 13.5, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 6 }}>
                    <ClipboardList size={14} style={{ color: 'var(--accent)' }} /> Clipboard Link Watcher
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    Show a quick Fetch toast when you copy a supported link
                  </div>
                </div>
                <button
                  type="button"
                  className={`switch ${clipboardWatcher ? 'active' : ''}`}
                  onClick={() => onToggleClipboardWatcher?.(!clipboardWatcher)}
                  aria-label="Toggle clipboard watcher"
                >
                  <span className="switch-thumb" />
                </button>
              </div>

              <div className="surface surface-padded" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <div>
                  <div style={{ fontSize: 13.5, fontWeight: 600 }}>Floating Quick-Drop Pill</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    Compact corner pill to paste links or drop files from any tab
                  </div>
                </div>
                <button
                  type="button"
                  className={`switch ${miniDropZone ? 'active' : ''}`}
                  onClick={() => onToggleMiniDropZone?.(!miniDropZone)}
                  aria-label="Toggle floating quick drop"
                >
                  <span className="switch-thumb" />
                </button>
              </div>

              <div className="surface surface-padded" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                <div>
                  <div style={{ fontSize: 13.5, fontWeight: 600 }}>Auto-Update Download Engines</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    Keep yt-dlp and gallery-dl up to date in the background
                  </div>
                </div>
                <button
                  type="button"
                  className={`switch ${autoUpdateEngines ? 'active' : ''}`}
                  onClick={() => onToggleAutoUpdateEngines?.(!autoUpdateEngines)}
                  aria-label="Toggle auto update engines"
                >
                  <span className="switch-thumb" />
                </button>
              </div>
            </div>
          </Step>

          <Step>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <div style={{ fontSize: 14.5, fontWeight: 650, marginBottom: 4 }}>Everything Connects in 1 Click</div>
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  Finished downloads in Recent, Queue, History, or Toasts include smart next-step actions:
                </div>
              </div>

              <div className="surface surface-padded" style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                <Clapperboard size={17} style={{ color: 'var(--accent)', marginTop: 2, flexShrink: 0 }} />
                <div>
                  <div style={{ fontSize: 13.5, fontWeight: 600 }}>Media Studio</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    Preview videos &amp; audio, set In/Out trim points, compress for Discord, or normalize loudness.
                  </div>
                </div>
              </div>

              <div className="surface surface-padded" style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
                <FileText size={17} style={{ color: 'var(--accent)', marginTop: 2, flexShrink: 0 }} />
                <div>
                  <div style={{ fontSize: 13.5, fontWeight: 600 }}>Files &amp; Docs</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    Strip EXIF metadata, batch-convert images, run offline OCR, or merge/split PDFs.
                  </div>
                </div>
              </div>
            </div>
          </Step>
        </Stepper>
      </div>
    </div>
  );
}
