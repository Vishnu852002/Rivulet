import React, { useEffect } from 'react';
import { Command } from 'cmdk';
import {
  Search, DownloadCloud, List, History, Settings,
  ClipboardPaste, Sun, Moon, Trash2
} from 'lucide-react';

export default function CommandPalette({
  open, onOpenChange, onNavigate, onPasteAndFetch,
  onToggleTheme, theme, onClearCompleted,
}) {
  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onOpenChange]);

  if (!open) return null;

  const run = (fn) => {
    onOpenChange(false);
    fn();
  };

  return (
    <div className="cmdk-overlay" onClick={() => onOpenChange(false)}>
      <div className="cmdk-dialog" onClick={e => e.stopPropagation()}>
        <Command label="Rivulet Command Menu">
          <div className="cmdk-input-wrap">
            <Search size={15} style={{ color: 'var(--text-muted)' }} />
            <Command.Input className="cmdk-input" placeholder="Type a command or jump to..." autoFocus />
            <span className="kbd-chip">Esc</span>
          </div>
          <Command.List className="cmdk-list">
            <Command.Empty className="cmdk-empty">No matching commands.</Command.Empty>

            <Command.Group heading="Quick Actions">
              <Command.Item onSelect={() => run(onPasteAndFetch)}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <ClipboardPaste size={14} /> Paste Link & Fetch
                </span>
                <span className="kbd-chip">Clipboard</span>
              </Command.Item>
              <Command.Item onSelect={() => run(onToggleTheme)}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  {theme === 'dark' ? <Sun size={14} /> : <Moon size={14} />}
                  Switch to {theme === 'dark' ? 'Light' : 'Dark'} Mode
                </span>
              </Command.Item>
              <Command.Item onSelect={() => run(onClearCompleted)}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Trash2 size={14} /> Clear Completed Queue
                </span>
              </Command.Item>
            </Command.Group>

            <Command.Group heading="Navigation">
              <Command.Item onSelect={() => run(() => onNavigate('downloader'))}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <DownloadCloud size={14} /> Go to Download
                </span>
              </Command.Item>
              <Command.Item onSelect={() => run(() => onNavigate('queue'))}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <List size={14} /> Go to Queue
                </span>
              </Command.Item>
              <Command.Item onSelect={() => run(() => onNavigate('history'))}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <History size={14} /> Go to History
                </span>
              </Command.Item>
              <Command.Item onSelect={() => run(() => onNavigate('settings'))}>
                <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Settings size={14} /> Go to Settings
                </span>
              </Command.Item>
            </Command.Group>
          </Command.List>
        </Command>
      </div>
    </div>
  );
}
