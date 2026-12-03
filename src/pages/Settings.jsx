import React, { useState, useEffect } from 'react';
import { Moon, Sun, RefreshCw, AlertCircle, CheckCircle, Folder, FileKey2, X, LogIn, Sparkles, Download, Wand2 } from 'lucide-react';
import { toast } from 'sonner';
import RadixSelect from '../components/RadixSelect';
import PageHeader from '../components/PageHeader';
import InfiniteSlider from '../components/InfiniteSlider';
import SquishSwitch from '../components/reactbits/SquishSwitch';

const ACCENT_SWATCHES = [
  { id: 'cyan', label: 'Cyan', color: '#38bdf8' },
  { id: 'emerald', label: 'Emerald', color: '#34d399' },
  { id: 'violet', label: 'Violet', color: '#a78bfa' },
  { id: 'amber', label: 'Amber', color: '#fbbf24' },
  { id: 'rose', label: 'Rose', color: '#fb7185' },
];

const BROWSERS = [
  { value: 'none', label: 'None (default)' },
  { value: 'firefox', label: 'Firefox (works while open)' },
  { value: 'chrome', label: 'Google Chrome' },
  { value: 'edge', label: 'Microsoft Edge' },
  { value: 'brave', label: 'Brave' },
  { value: 'opera', label: 'Opera' },
  { value: 'vivaldi', label: 'Vivaldi' },
];

export default function Settings({
  theme, onToggleTheme,
  proMode = false, onToggleProMode,
  accentColor = 'cyan', onAccentColorChange,
  downloadFolder, onDownloadFolderChange,
  smartFolders, onToggleSmartFolders,
  speedLimit, onSpeedLimitChange,
  cookiesBrowser, onCookiesBrowserChange,
  cookiesFile, onCookiesFileChange,
  speedUnit, onSpeedUnitChange,
  maxConcurrent, onMaxConcurrentChange,
  minimizeToTray, onToggleMinimizeToTray,
  powerMode = 'auto', onChangePowerMode, systemRamPercent = 0,
  launchAtStartup = false, onToggleLaunchAtStartup,
  clipboardWatcher, onToggleClipboardWatcher,
  miniDropZone = false, onToggleMiniDropZone,
  autoUpdateEngines = true, onToggleAutoUpdateEngines,
  appVersion = '2.1.1', buildNumber = '0',
  appUpdateInfo = null, appUpdateProgress = null, onCheckAppUpdate, onInstallAppUpdate,
  onOpenChangelog,
  onOpenSetup,
  onUpdateStatusChange,
}) {
  const [ytdlpVersion, setYtdlpVersion] = useState('Loading...');
  const [updateStatus, setUpdateStatus] = useState(null);
  const [updateInfo, setUpdateInfo] = useState(null);
  const [gdlVersion, setGdlVersion] = useState('Loading...');
  const [gdlStatus, setGdlStatus] = useState(null);
  const [gdlInfo, setGdlInfo] = useState(null);
  const [localSpeed, setLocalSpeed] = useState(speedLimit || '');
  const [engines, setEngines] = useState(null);
  const [contextMenuEnabled, setContextMenuEnabled] = useState(false);

  useEffect(() => {
    window.electronAPI.getYtdlpVersion().then(result => {
      setYtdlpVersion(result.success ? result.version : 'Unknown');
    });
    window.electronAPI.getGalleryDlVersion?.().then(result => {
      setGdlVersion(result?.success ? result.version : 'Unknown');
    });
    window.electronAPI.getEngineStatus?.().then(setEngines).catch(() => {});
    window.electronAPI.getContextMenuStatus?.().then(v => setContextMenuEnabled(Boolean(v))).catch(() => {});
  }, []);

  useEffect(() => {
    setLocalSpeed(speedLimit || '');
  }, [speedLimit]);

  const handleDetectBrowser = async () => {
    try {
      const res = await window.electronAPI.detectBestBrowser?.();
      if (res?.name && res.name !== 'none') {
        onCookiesBrowserChange?.(res.name);
        if (res.readable) {
          toast.success(`Detected ${res.name} (cookies readable)`);
        } else {
          toast.warning(`Detected ${res.name}, but its cookie DB is locked — close ${res.name} or use Sign in`);
        }
      } else {
        toast.info('No supported browser cookie database found — use Sign in below');
      }
    } catch {
      toast.error('Could not detect browser');
    }
  };

  const handleBrowseFolder = async () => {
    const folder = await window.electronAPI.selectFolder();
    if (folder) onDownloadFolderChange(folder);
  };

  const handleBrowseCookies = async () => {
    const file = await window.electronAPI.selectCookiesFile();
    if (file) onCookiesFileChange(file);
  };

  const handleInAppSignIn = async () => {
    toast.info('Log into your account, then close the window to save cookies.');
    const res = await window.electronAPI.openAuthWindow('https://www.instagram.com/accounts/login/');
    if (res?.success && res.filePath) {
      onCookiesFileChange(res.filePath);
      toast.success(`Saved ${res.count} session cookies to Rivulet!`);
    }
  };

  const handleCheckUpdate = async () => {
    setUpdateStatus('checking');
    try {
      const result = await window.electronAPI.checkForUpdate();
      if (result.success) {
        if (result.data.updateAvailable) {
          setUpdateStatus('available');
          setUpdateInfo(result.data);
          onUpdateStatusChange?.(true);
        } else {
          setUpdateStatus('up-to-date');
          onUpdateStatusChange?.(false);
        }
      } else {
        setUpdateStatus('error');
        setUpdateInfo({ error: result.error });
      }
    } catch {
      setUpdateStatus('error');
      setUpdateInfo({ error: 'Failed to check for updates' });
    }
  };

  const handlePerformUpdate = async () => {
    if (!updateInfo?.downloadUrl) return;
    setUpdateStatus('updating');
    try {
      const result = await window.electronAPI.performUpdate(updateInfo.downloadUrl);
      if (result.success) {
        setYtdlpVersion(result.version);
        setUpdateStatus('updated');
        onUpdateStatusChange?.(false);
      } else {
        setUpdateStatus('error');
        setUpdateInfo({ error: result.error });
      }
    } catch {
      setUpdateStatus('error');
      setUpdateInfo({ error: 'Update failed' });
    }
  };

  const handleCheckGdlUpdate = async () => {
    setGdlStatus('checking');
    try {
      const result = await window.electronAPI.checkGalleryDlUpdate();
      if (result.success) {
        if (result.data.updateAvailable) {
          setGdlStatus('available');
          setGdlInfo(result.data);
        } else {
          setGdlStatus('up-to-date');
        }
      } else {
        setGdlStatus('error');
        setGdlInfo({ error: result.error });
      }
    } catch {
      setGdlStatus('error');
      setGdlInfo({ error: 'Failed to check for updates' });
    }
  };

  const handlePerformGdlUpdate = async () => {
    if (!gdlInfo?.downloadUrl) return;
    setGdlStatus('updating');
    try {
      const result = await window.electronAPI.performGalleryDlUpdate(gdlInfo.downloadUrl);
      if (result.success) {
        setGdlVersion(result.version);
        setGdlStatus('updated');
      } else {
        setGdlStatus('error');
        setGdlInfo({ error: result.error });
      }
    } catch {
      setGdlStatus('error');
      setGdlInfo({ error: 'Update failed' });
    }
  };

  const handleSpeedBlur = () => {
    onSpeedLimitChange(localSpeed.trim() || '');
  };

  return (
    <div>
      <PageHeader
        title="Settings"
        subtitle="Storage, cookies, bandwidth, and engine updates"
      />

      <div className="section-label">General & Storage</div>
      <div className="surface" style={{ marginBottom: 20 }}>
        <div className="setting-row">
          <div>
            <div className="setting-title">Pro Mode</div>
            <div className="setting-desc">
              {proMode
                ? 'Showing advanced controls (SponsorBlock, frame-stepping, custom bitrates)'
                : 'Simple plain-English mode — advanced controls are tucked away'}
            </div>
          </div>
          <SquishSwitch checked={proMode} onChange={onToggleProMode} width={44} height={24} radius={12} trackColor="rgba(255,255,255,0.14)" trackOnColor="var(--accent-strong)" thumbColor="#ffffff" thumbOnColor="#ffffff" />
        </div>

        <div className="setting-row">
          <div>
            <div className="setting-title">Appearance</div>
            <div className="setting-desc" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              {theme === 'dark' ? <><Moon size={13} /> Dark mode</> : <><Sun size={13} /> Light mode</>}
            </div>
          </div>
          <SquishSwitch checked={theme === 'dark'} onChange={onToggleTheme} width={44} height={24} radius={12} trackColor="rgba(255,255,255,0.14)" trackOnColor="var(--accent-strong)" thumbColor="#ffffff" thumbOnColor="#ffffff" />
        </div>

        <div className="setting-row">
          <div>
            <div className="setting-title">Accent Color</div>
            <div className="setting-desc">Tints buttons, active pills, and the ambient aurora</div>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            {ACCENT_SWATCHES.map(sw => {
              const active = accentColor === sw.id;
              return (
                <button
                  key={sw.id}
                  type="button"
                  title={sw.label}
                  aria-label={`Accent ${sw.label}`}
                  onClick={() => onAccentColorChange?.(sw.id)}
                  style={{
                    width: 22,
                    height: 22,
                    borderRadius: 99,
                    background: sw.color,
                    border: active ? '2px solid #ffffff' : '2px solid transparent',
                    boxShadow: active ? `0 0 0 2px ${sw.color}` : 'none',
                    cursor: 'pointer',
                    transition: 'transform 0.15s ease',
                    transform: active ? 'scale(1.12)' : 'scale(1)',
                  }}
                />
              );
            })}
          </div>
        </div>

        <div className="setting-row">
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="setting-title">Default Download Folder</div>
            <div className="setting-desc" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {downloadFolder || 'System Downloads'}
            </div>
          </div>
          <button className="btn btn-secondary btn-sm" onClick={handleBrowseFolder} type="button">
            <Folder size={14} /> Change
          </button>
        </div>

        <div className="setting-row">
          <div>
            <div className="setting-title">Smart Output Subfolders</div>
            <div className="setting-desc">Automatically sort Quick Downloads into Videos, Images, Music, and Files</div>
          </div>
          <SquishSwitch checked={smartFolders} onChange={() => onToggleSmartFolders(!smartFolders)} width={44} height={24} radius={12} trackColor="rgba(255,255,255,0.14)" trackOnColor="var(--accent-strong)" thumbColor="#ffffff" thumbOnColor="#ffffff" />
        </div>

        <div className="setting-row">
          <div>
            <div className="setting-title">Concurrent Downloads</div>
            <div className="setting-desc">How many queue items run at the same time</div>
          </div>
          <RadixSelect
            value={String(maxConcurrent || 1)}
            onValueChange={(v) => onMaxConcurrentChange(Number(v))}
            options={[
              { value: '1', label: '1 at a time' },
              { value: '2', label: '2 parallel' },
              { value: '3', label: '3 parallel' },
            ]}
            style={{ width: 160 }}
          />
        </div>

        <div className="setting-row">
          <div>
            <div className="setting-title">Launch at Windows Startup</div>
            <div className="setting-desc">Start Rivulet quietly in the tray when you sign in to Windows</div>
          </div>
          <SquishSwitch checked={launchAtStartup} onChange={() => onToggleLaunchAtStartup?.(!launchAtStartup)} width={44} height={24} radius={12} trackColor="rgba(255,255,255,0.14)" trackOnColor="var(--accent-strong)" thumbColor="#ffffff" thumbOnColor="#ffffff" />
        </div>

        <div className="setting-row">
          <div>
            <div className="setting-title">Minimize to System Tray</div>
            <div className="setting-desc">Keep Rivulet in the tray when closed so clipboard watcher stays active</div>
          </div>
          <SquishSwitch checked={minimizeToTray} onChange={() => onToggleMinimizeToTray(!minimizeToTray)} width={44} height={24} radius={12} trackColor="rgba(255,255,255,0.14)" trackOnColor="var(--accent-strong)" thumbColor="#ffffff" thumbOnColor="#ffffff" />
        </div>

        {proMode && (
          <div className="setting-row">
            <div>
              <div className="setting-title">
                Power &amp; RAM Mode
                {systemRamPercent > 0 && (
                  <span style={{ marginLeft: 8, fontSize: 11, color: 'var(--text-muted)', fontWeight: 500 }}>
                    (System RAM: {systemRamPercent}%)
                  </span>
                )}
              </div>
              <div className="setting-desc">
                Auto pauses WebGL when idle or &ge;75% RAM, and unloads WebView2 in tray at &ge;85% RAM
              </div>
            </div>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {[
                { id: 'auto', label: 'Auto' },
                { id: 'performance', label: 'Performance' },
                { id: 'eco', label: 'Eco' },
                { id: 'ultra-low', label: 'Ultra-Low' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  className={powerMode === opt.id ? 'btn btn-accent' : 'btn'}
                  style={{ padding: '5px 10px', fontSize: 12 }}
                  onClick={() => onChangePowerMode?.(opt.id)}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="setting-row">
          <div>
            <div className="setting-title">Windows Explorer Right-Click (&quot;Send to Rivulet&quot;)</div>
            <div className="setting-desc">Right-click any file in Explorer to open it in Rivulet</div>
          </div>
          <SquishSwitch
            checked={contextMenuEnabled}
            onChange={async () => {
              const next = !contextMenuEnabled;
              await window.electronAPI.setContextMenu?.(next);
              setContextMenuEnabled(next);
              toast.success(next ? 'Added to Windows right-click menu' : 'Removed from right-click menu');
            }}
            width={44} height={24} radius={12} trackColor="rgba(255,255,255,0.14)" trackOnColor="var(--accent-strong)" thumbColor="#ffffff" thumbOnColor="#ffffff"
          />
        </div>

        <div className="setting-row">
          <div>
            <div className="setting-title">Clipboard Link Watcher</div>
            <div className="setting-desc">Pop a quick Fetch toast when you copy a supported URL</div>
          </div>
          <SquishSwitch checked={clipboardWatcher} onChange={() => onToggleClipboardWatcher(!clipboardWatcher)} width={44} height={24} radius={12} trackColor="rgba(255,255,255,0.14)" trackOnColor="var(--accent-strong)" thumbColor="#ffffff" thumbOnColor="#ffffff" />
        </div>

        <div className="setting-row">
          <div>
            <div className="setting-title">Floating Mini Drop-Zone</div>
            <div className="setting-desc">Show a compact glass pill in the corner for quick paste or file drops</div>
          </div>
          <SquishSwitch checked={miniDropZone} onChange={() => onToggleMiniDropZone?.(!miniDropZone)} width={44} height={24} radius={12} trackColor="rgba(255,255,255,0.14)" trackOnColor="var(--accent-strong)" thumbColor="#ffffff" thumbOnColor="#ffffff" />
        </div>

        <div className="setting-row">
          <div>
            <div className="setting-title">Speed Display Unit</div>
            <div className="setting-desc">How transfer speed appears in the queue</div>
          </div>
          <RadixSelect
            value={speedUnit || 'MBs'}
            onValueChange={onSpeedUnitChange}
            options={[
              { value: 'MBs', label: 'MB/s (bytes)' },
              { value: 'Mbs', label: 'Mb/s (bits)' },
            ]}
            style={{ width: 160 }}
          />
        </div>
      </div>

      <div className="section-label">Cookies & Network</div>
      <div className="surface" style={{ marginBottom: 20 }}>
        <div className="setting-row">
          <div>
            <div className="setting-title">Use Cookies from Browser</div>
            <div className="setting-desc">Access age-gated, Instagram, X, or members-only links</div>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={handleDetectBrowser}
              title="Auto-detect installed browser with readable cookies"
            >
              <Wand2 size={13} /> Detect
            </button>
            <RadixSelect
              value={cookiesBrowser || 'none'}
              onValueChange={onCookiesBrowserChange}
              options={BROWSERS}
              style={{ width: 190 }}
            />
          </div>
        </div>

        <div className="setting-row">
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="setting-title">cookies.txt File (Fallback)</div>
            <div className="setting-desc" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {cookiesFile || 'Overrides browser cookies when set (useful if Chrome locks its DB)'}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            {cookiesFile && (
              <button className="btn-icon" onClick={() => onCookiesFileChange('')} title="Clear cookies.txt" type="button">
                <X size={15} />
              </button>
            )}
            <button className="btn btn-accent btn-sm" onClick={handleInAppSignIn} type="button">
              <LogIn size={14} /> Sign in
            </button>
            <button className="btn btn-secondary btn-sm" onClick={handleBrowseCookies} type="button">
              <FileKey2 size={14} /> Browse
            </button>
          </div>
        </div>

        <div className="setting-row">
          <div>
            <div className="setting-title">Max Download Speed</div>
            <div className="setting-desc">Examples: <code>5M</code> (5 MB/s), <code>500K</code> (500 KB/s)</div>
          </div>
          <input
            className="form-input tabular"
            type="text"
            value={localSpeed}
            onChange={e => setLocalSpeed(e.target.value)}
            onBlur={handleSpeedBlur}
            onKeyDown={e => e.key === 'Enter' && handleSpeedBlur()}
            placeholder="Unlimited"
            style={{ width: 120, textAlign: 'center' }}
          />
        </div>
      </div>

      <div className="section-label">Engine & About</div>
      <div className="surface">
        <div className="setting-row">
          <div>
            <div className="setting-title">Auto-Update Engines</div>
            <div className="setting-desc">Automatically update yt-dlp and gallery-dl on startup</div>
          </div>
          <button
            className={`switch ${autoUpdateEngines ? 'active' : ''}`}
            onClick={() => onToggleAutoUpdateEngines?.(!autoUpdateEngines)}
            type="button"
            aria-label="Toggle auto-update engines"
          >
            <div className="switch-knob" />
          </button>
        </div>

        <div className="setting-row">
          <div>
            <div className="setting-title">yt-dlp Engine</div>
            <div className="setting-desc tabular">Version: {ytdlpVersion}</div>
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            {updateStatus === 'checking' && (
              <span style={{ fontSize: 12.5, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 5 }}>
                <RefreshCw size={13} className="spin" /> Checking...
              </span>
            )}
            {updateStatus === 'up-to-date' && (
              <span style={{ fontSize: 12.5, color: 'var(--success)', display: 'flex', alignItems: 'center', gap: 5 }}>
                <CheckCircle size={13} /> Up to date
              </span>
            )}
            {updateStatus === 'available' && (
              <>
                <span style={{ fontSize: 12.5, color: 'var(--warning)' }}>{updateInfo?.latestVersion} available</span>
                <button className="btn btn-accent btn-sm" onClick={handlePerformUpdate} type="button">Update</button>
              </>
            )}
            {updateStatus === 'updating' && (
              <span style={{ fontSize: 12.5, color: 'var(--accent)', display: 'flex', alignItems: 'center', gap: 5 }}>
                <RefreshCw size={13} className="spin" /> Updating...
              </span>
            )}
            {updateStatus === 'updated' && (
              <span style={{ fontSize: 12.5, color: 'var(--success)', display: 'flex', alignItems: 'center', gap: 5 }}>
                <CheckCircle size={13} /> Updated
              </span>
            )}
            {updateStatus === 'error' && (
              <span style={{ fontSize: 12.5, color: 'var(--error)', display: 'flex', alignItems: 'center', gap: 5 }}>
                <AlertCircle size={13} /> {updateInfo?.error}
              </span>
            )}
            {(!updateStatus || updateStatus === 'up-to-date' || updateStatus === 'error') && (
              <button className="btn btn-secondary btn-sm" onClick={handleCheckUpdate} type="button">
                <RefreshCw size={13} /> Check for Update
              </button>
            )}
          </div>
        </div>

        <div className="setting-row">
          <div>
            <div className="setting-title">gallery-dl Engine</div>
            <div className="setting-desc tabular">Version: {gdlVersion}</div>
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            {gdlStatus === 'checking' && (
              <span style={{ fontSize: 12.5, color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: 5 }}>
                <RefreshCw size={13} className="spin" /> Checking...
              </span>
            )}
            {gdlStatus === 'up-to-date' && (
              <span style={{ fontSize: 12.5, color: 'var(--success)', display: 'flex', alignItems: 'center', gap: 5 }}>
                <CheckCircle size={13} /> Up to date
              </span>
            )}
            {gdlStatus === 'available' && (
              <>
                <span style={{ fontSize: 12.5, color: 'var(--warning)' }}>{gdlInfo?.latestVersion} available</span>
                <button className="btn btn-accent btn-sm" onClick={handlePerformGdlUpdate} type="button">Update</button>
              </>
            )}
            {gdlStatus === 'updating' && (
              <span style={{ fontSize: 12.5, color: 'var(--accent)', display: 'flex', alignItems: 'center', gap: 5 }}>
                <RefreshCw size={13} className="spin" /> Updating...
              </span>
            )}
            {gdlStatus === 'updated' && (
              <span style={{ fontSize: 12.5, color: 'var(--success)', display: 'flex', alignItems: 'center', gap: 5 }}>
                <CheckCircle size={13} /> Updated
              </span>
            )}
            {gdlStatus === 'error' && (
              <span style={{ fontSize: 12.5, color: 'var(--error)', display: 'flex', alignItems: 'center', gap: 5 }}>
                <AlertCircle size={13} /> {gdlInfo?.error}
              </span>
            )}
            {(!gdlStatus || gdlStatus === 'up-to-date' || gdlStatus === 'error') && (
              <button className="btn btn-secondary btn-sm" onClick={handleCheckGdlUpdate} type="button">
                <RefreshCw size={13} /> Check for Update
              </button>
            )}
          </div>
        </div>

        <div className="setting-row">
          <div>
            <div className="setting-title">Rivulet</div>
            <div className="setting-desc">
              v{appVersion} (Build {buildNumber}) · All-in-One Media &amp; File Utility
              {appUpdateInfo?.available ? ` · v${appUpdateInfo.version} ready` : ''}
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {appUpdateProgress ? (
              <button className="btn btn-primary btn-sm" disabled type="button">
                <RefreshCw size={13} className="spin" />{' '}
                {appUpdateProgress.stage === 'installing'
                  ? 'Installing...'
                  : typeof appUpdateProgress.percent === 'number'
                    ? `Updating ${appUpdateProgress.percent}%`
                    : 'Downloading...'}
              </button>
            ) : appUpdateInfo?.available ? (
              <button className="btn btn-primary btn-sm" onClick={onInstallAppUpdate} type="button">
                <Download size={13} /> Update to v{appUpdateInfo.version}
              </button>
            ) : (
              <button className="btn btn-secondary btn-sm" onClick={onCheckAppUpdate} type="button">
                <RefreshCw size={13} /> Check App Update
              </button>
            )}
            {onOpenSetup && (
              <button className="btn btn-secondary btn-sm" onClick={onOpenSetup} type="button">
                Setup Guide
              </button>
            )}
            <button className="btn btn-secondary btn-sm" onClick={onOpenChangelog} type="button">
              <Sparkles size={13} /> What&apos;s New
            </button>
          </div>
        </div>

        <div style={{ padding: '14px 18px', borderTop: '1px solid var(--border)' }}>
          <div className="setting-title" style={{ marginBottom: 4 }}>Powered By Open-Source Engines</div>
          <div className="setting-desc" style={{ marginBottom: 10 }}>Click any engine to visit its repository</div>
          <InfiniteSlider
            onItemClick={(item) => window.electronAPI.openExternal(item.url)}
            items={[
              { name: 'yt-dlp', role: 'Video & Audio', url: 'https://github.com/yt-dlp/yt-dlp' },
              { name: 'gallery-dl', role: 'Images & Galleries', url: 'https://github.com/mikf/gallery-dl' },
              { name: 'FFmpeg', role: 'Media Studio', url: 'https://ffmpeg.org' },
              { name: 'aria2', role: '16x Downloads', url: 'https://github.com/aria2/aria2' },
              { name: 'spotDL', role: 'Music', url: 'https://github.com/spotDL/spotify-downloader' },
            ]}
          />
        </div>
      </div>
    </div>
  );
}
