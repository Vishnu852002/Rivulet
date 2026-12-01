import React, { useRef, useState, useEffect, useCallback } from 'react';
import { convertFileSrc } from '@tauri-apps/api/core';
import {
  Play, Pause, Volume2, VolumeX, Maximize2, RotateCcw, RotateCw,
  Scissors, Music, Gauge, Repeat, PictureInPicture2,
} from 'lucide-react';
import { Glass } from 'glisse';
import { isTauri } from '../lib/bridge';

const AUDIO_EXTS = ['mp3', 'm4a', 'flac', 'wav', 'opus', 'aac', 'ogg'];
const SPEEDS = [0.75, 1, 1.25, 1.5, 2];

function formatTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const total = Math.floor(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function toMediaSrc(filePath) {
  if (!filePath) return '';
  return isTauri() ? convertFileSrc(filePath) : `file:///${filePath.replace(/\\/g, '/')}`;
}

export default function StudioPlayer({
  filePath,
  fileName,
  trimStartSec = 0,
  trimEndSec = 0,
  onSetTrimStart,
  onSetTrimEnd,
  onDurationDetected,
}) {
  const mediaRef = useRef(null);
  const wrapRef = useRef(null);
  const scrubRef = useRef(null);

  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(0.9);
  const [loop, setLoop] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [hudVisible, setHudVisible] = useState(true);
  const [speedIdx, setSpeedIdx] = useState(1);
  const [hoverInfo, setHoverInfo] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [mediaError, setMediaError] = useState(false);
  const idleTimerRef = useRef(null);

  const ext = (fileName || filePath || '').split('.').pop()?.toLowerCase() || '';
  const isAudio = AUDIO_EXTS.includes(ext);
  const src = toMediaSrc(filePath);

  useEffect(() => {
    setPlaying(false);
    setCurrentTime(0);
    setDuration(0);
    setMediaError(false);
  }, [filePath]);

  const togglePlay = useCallback(() => {
    const el = mediaRef.current;
    if (!el) return;
    if (el.paused) {
      el.play().then(() => setPlaying(true)).catch(() => {});
    } else {
      el.pause();
      setPlaying(false);
    }
  }, []);

  const seekTo = useCallback((sec) => {
    const el = mediaRef.current;
    if (!el || !Number.isFinite(sec)) return;
    const clamped = Math.max(0, Math.min(duration || el.duration || 0, sec));
    el.currentTime = clamped;
    setCurrentTime(clamped);
  }, [duration]);

  const seekFromClientX = useCallback((clientX) => {
    const track = scrubRef.current;
    if (!track || !duration) return;
    const rect = track.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    seekTo(ratio * duration);
  }, [duration, seekTo]);

  useEffect(() => {
    if (!dragging) return;
    const onMove = (e) => seekFromClientX(e.clientX);
    const onUp = () => setDragging(false);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
  }, [dragging, seekFromClientX]);

  const cycleSpeed = () => {
    const next = (speedIdx + 1) % SPEEDS.length;
    setSpeedIdx(next);
    if (mediaRef.current) mediaRef.current.playbackRate = SPEEDS[next];
  };

  const toggleMute = useCallback(() => {
    const el = mediaRef.current;
    if (!el) return;
    if (muted || volume === 0) {
      const nextVol = volume > 0 ? volume : 0.8;
      el.muted = false;
      el.volume = nextVol;
      setMuted(false);
      setVolume(nextVol);
    } else {
      el.muted = true;
      setMuted(true);
    }
  }, [muted, volume]);

  const handleVolume = useCallback((val) => {
    const v = Math.max(0, Math.min(1, Number(val)));
    setVolume(v);
    if (mediaRef.current) {
      mediaRef.current.volume = v;
      mediaRef.current.muted = v === 0;
    }
    setMuted(v === 0);
  }, []);

  const toggleFullscreen = useCallback(() => {
    const el = wrapRef.current;
    if (!el) return;
    if (document.fullscreenElement) document.exitFullscreen?.();
    else el.requestFullscreen?.();
  }, []);

  const togglePiP = useCallback(async () => {
    const el = mediaRef.current;
    if (!el || isAudio) return;
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
      } else if (el.requestPictureInPicture) {
        await el.requestPictureInPicture();
      }
    } catch {}
  }, [isAudio]);

  useEffect(() => {
    const onFsChange = () => {
      const active = Boolean(document.fullscreenElement);
      setIsFullscreen(active);
      setHudVisible(true);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const bumpHud = useCallback(() => {
    setHudVisible(true);
    if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    if (isFullscreen && playing) {
      idleTimerRef.current = setTimeout(() => setHudVisible(false), 2200);
    }
  }, [isFullscreen, playing]);

  useEffect(() => {
    if (!isFullscreen || !playing) {
      setHudVisible(true);
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    } else {
      bumpHud();
    }
    return () => {
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    };
  }, [isFullscreen, playing, bumpHud]);

  useEffect(() => {
    const onKey = (e) => {
      if (!filePath) return;
      const tag = e.target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return;
      const key = e.key.toLowerCase();
      if (e.code === 'Space' || key === 'k') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        seekTo(currentTime - 5);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        seekTo(currentTime + 5);
      } else if (key === 'j') {
        e.preventDefault();
        seekTo(currentTime - 10);
      } else if (key === 'l') {
        e.preventDefault();
        seekTo(currentTime + 10);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        handleVolume(volume + 0.1);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        handleVolume(volume - 0.1);
      } else if (key === 'm') {
        e.preventDefault();
        toggleMute();
      } else if (key === 'f' && !isAudio) {
        e.preventDefault();
        toggleFullscreen();
      } else if (key === 'i' && onSetTrimStart) {
        e.preventDefault();
        onSetTrimStart(currentTime);
      } else if (key === 'o' && onSetTrimEnd) {
        e.preventDefault();
        onSetTrimEnd(currentTime);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [filePath, currentTime, volume, isAudio, togglePlay, seekTo, handleVolume, toggleMute, toggleFullscreen, onSetTrimStart, onSetTrimEnd]);

  const pct = duration > 0 ? (currentTime / duration) * 100 : 0;
  const trimLeftPct = duration > 0 && trimStartSec > 0 ? Math.min(100, (trimStartSec / duration) * 100) : 0;
  const trimRightPct = duration > 0 && trimEndSec > trimStartSec ? Math.min(100, (trimEndSec / duration) * 100) : 100;
  const showTrimBand = duration > 0 && (trimStartSec > 0 || (trimEndSec > 0 && trimEndSec < duration - 0.5));

  return (
    <div
      ref={wrapRef}
      className="riv-player"
      onMouseMove={bumpHud}
      style={isFullscreen && !hudVisible ? { cursor: 'none' } : undefined}
    >
      <div
        className={`riv-player-stage ${isAudio ? 'is-audio' : ''}`}
        onClick={togglePlay}
        onDoubleClick={!isAudio ? toggleFullscreen : undefined}
      >
        {isAudio ? (
          <audio
            ref={mediaRef}
            src={src}
            loop={loop}
            preload="metadata"
            onLoadedMetadata={(e) => {
              e.currentTarget.volume = volume;
              e.currentTarget.muted = muted;
              const d = e.currentTarget.duration || 0;
              setDuration(d);
              onDurationDetected?.(d);
            }}
            onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
            onEnded={() => setPlaying(false)}
            onError={() => setMediaError(true)}
          />
        ) : (
          <video
            ref={mediaRef}
            className="riv-player-video"
            src={src}
            loop={loop}
            preload="metadata"
            onLoadedMetadata={(e) => {
              e.currentTarget.volume = volume;
              e.currentTarget.muted = muted;
              const d = e.currentTarget.duration || 0;
              setDuration(d);
              onDurationDetected?.(d);
            }}
            onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
            onEnded={() => setPlaying(false)}
            onError={() => setMediaError(true)}
          />
        )}

        {isAudio && (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, padding: '0 24px', textAlign: 'center' }}>
            <div className={`riv-audio-bars ${playing ? 'playing' : ''}`}>
              {[24, 42, 30, 56, 38, 60, 46, 54, 34, 48, 28, 40].map((h, i) => (
                <span key={i} style={{ height: h, animationDelay: `${i * 0.08}s` }} />
              ))}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#e2e8f0', fontSize: 13, fontWeight: 600 }}>
              <Music size={14} style={{ color: '#38bdf8' }} />
              <span style={{ maxWidth: 380, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {fileName || 'Audio Track'}
              </span>
            </div>
          </div>
        )}

        {mediaError && (
          <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(5,7,10,0.82)', color: '#94a3b8', fontSize: 12.5 }}>
            Preview unavailable for this codec — FFmpeg can still process it.
          </div>
        )}

        {!mediaError && (!playing || !isAudio) && (
          <Glass
            variant="clear"
            interactive
            className="riv-player-center-btn"
            style={{ opacity: playing ? 0 : 1, pointerEvents: playing ? 'none' : 'auto', borderRadius: 99 }}
            onClick={(e) => { e.stopPropagation(); togglePlay(); }}
            aria-label={playing ? 'Pause' : 'Play'}
          >
            {playing ? <Pause size={24} /> : <Play size={24} style={{ marginLeft: 3 }} />}
          </Glass>
        )}
      </div>

      <Glass
        variant="regular"
        className="riv-player-hud"
        style={{
          borderRadius: 0,
          opacity: hudVisible ? 1 : 0,
          transition: 'opacity 0.25s ease',
          pointerEvents: hudVisible ? 'auto' : 'none',
        }}
      >
        <div
          ref={scrubRef}
          className="riv-scrub-track"
          onMouseDown={(e) => { setDragging(true); seekFromClientX(e.clientX); }}
          onMouseMove={(e) => {
            if (!duration || !scrubRef.current) return;
            const rect = scrubRef.current.getBoundingClientRect();
            const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
            setHoverInfo({ leftPct: ratio * 100, time: ratio * duration });
          }}
          onMouseLeave={() => setHoverInfo(null)}
        >
          <div className="riv-scrub-rail">
            {showTrimBand && (
              <div
                className="riv-scrub-trim-band"
                style={{ left: `${trimLeftPct}%`, width: `${Math.max(1, trimRightPct - trimLeftPct)}%` }}
              />
            )}
            <div className="riv-scrub-fill" style={{ width: `${pct}%` }} />
            <div className="riv-scrub-thumb" style={{ left: `${pct}%` }} />
          </div>
          {hoverInfo && (
            <div className="riv-scrub-tooltip tabular" style={{ left: `${hoverInfo.leftPct}%` }}>
              {formatTime(hoverInfo.time)}
            </div>
          )}
        </div>

        <div className="riv-player-controls">
          <div className="riv-ctrl-group">
            <button type="button" className="riv-ctrl-btn" onClick={togglePlay} title="Play / Pause">
              {playing ? <Pause size={13} /> : <Play size={13} />}
            </button>
            <button type="button" className="riv-ctrl-btn" onClick={() => seekTo(currentTime - 5)} title="Back 5s">
              <RotateCcw size={12} /> 5s
            </button>
            <button type="button" className="riv-ctrl-btn" onClick={() => seekTo(currentTime + 5)} title="Forward 5s">
              5s <RotateCw size={12} />
            </button>
            <span className="tabular" style={{ fontSize: 12, color: '#cbd5e1', marginLeft: 4 }}>
              {formatTime(currentTime)} <span style={{ color: '#64748b' }}>/ {formatTime(duration)}</span>
            </span>
          </div>

          <div className="riv-ctrl-group">
            {onSetTrimStart && (
              <button
                type="button"
                className="riv-ctrl-btn accent"
                onClick={() => onSetTrimStart(currentTime)}
                title="Set Trim Start at current playhead"
              >
                <Scissors size={12} /> In
              </button>
            )}
            {onSetTrimEnd && (
              <button
                type="button"
                className="riv-ctrl-btn accent"
                onClick={() => onSetTrimEnd(currentTime)}
                title="Set Trim End at current playhead"
              >
                <Scissors size={12} /> Out
              </button>
            )}
            <button
              type="button"
              className={`riv-ctrl-btn ${loop ? 'accent' : ''}`}
              onClick={() => setLoop(!loop)}
              title="Loop playback"
            >
              <Repeat size={12} />
            </button>
            <button type="button" className="riv-ctrl-btn" onClick={cycleSpeed} title="Playback Speed">
              <Gauge size={12} /> {SPEEDS[speedIdx]}x
            </button>
            <button type="button" className="riv-ctrl-btn" onClick={toggleMute} title={muted ? 'Unmute (M)' : 'Mute (M)'}>
              {muted || volume === 0 ? <VolumeX size={13} /> : <Volume2 size={13} />}
            </button>
            <div
              style={{
                position: 'relative',
                width: 84,
                height: 22,
                display: 'flex',
                alignItems: 'center',
                flexShrink: 0,
              }}
              title={`Volume: ${Math.round((muted ? 0 : volume) * 100)}%`}
            >
              <div
                style={{
                  position: 'relative',
                  width: '100%',
                  height: 5,
                  borderRadius: 999,
                  background: 'rgba(255, 255, 255, 0.2)',
                  overflow: 'visible',
                  pointerEvents: 'none',
                }}
              >
                <div
                  style={{
                    width: `${Math.round((muted ? 0 : volume) * 100)}%`,
                    height: '100%',
                    borderRadius: 999,
                    background: '#38bdf8',
                  }}
                />
                <div
                  style={{
                    position: 'absolute',
                    top: '50%',
                    left: `${Math.round((muted ? 0 : volume) * 100)}%`,
                    width: 12,
                    height: 12,
                    borderRadius: 999,
                    background: '#ffffff',
                    boxShadow: '0 1px 4px rgba(0, 0, 0, 0.4)',
                    transform: 'translate(-50%, -50%)',
                  }}
                />
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.02}
                value={muted ? 0 : volume}
                onChange={(e) => handleVolume(e.target.value)}
                onInput={(e) => handleVolume(e.target.value)}
                aria-label="Volume"
                style={{
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  height: '100%',
                  opacity: 0,
                  cursor: 'pointer',
                  margin: 0,
                }}
              />
            </div>
            {!isAudio && (
              <>
                <button type="button" className="riv-ctrl-btn" onClick={togglePiP} title="Picture-in-Picture">
                  <PictureInPicture2 size={13} />
                </button>
                <button type="button" className="riv-ctrl-btn" onClick={toggleFullscreen} title="Fullscreen (F)">
                  <Maximize2 size={13} />
                </button>
              </>
            )}
          </div>
        </div>
      </Glass>
    </div>
  );
}
