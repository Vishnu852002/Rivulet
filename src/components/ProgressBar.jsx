import React from 'react';

function formatSpeed(rawSpeed, unit) {
  if (!rawSpeed || rawSpeed === 'N/A') return '';
  const match = rawSpeed.match(/([\d.]+)\s*(GiB|MiB|KiB|B)\/s/i);
  if (!match) return rawSpeed;

  const value = parseFloat(match[1]);
  const suffix = match[2];

  let bytesPerSec;
  switch (suffix) {
    case 'GiB': bytesPerSec = value * 1024 * 1024 * 1024; break;
    case 'MiB': bytesPerSec = value * 1024 * 1024; break;
    case 'KiB': bytesPerSec = value * 1024; break;
    default: bytesPerSec = value; break;
  }

  if (unit === 'Mbs') {
    const mbps = (bytesPerSec * 8) / (1000 * 1000);
    if (mbps >= 1000) return `${(mbps / 1000).toFixed(1)} Gb/s`;
    if (mbps >= 1) return `${mbps.toFixed(1)} Mb/s`;
    return `${(mbps * 1000).toFixed(0)} Kb/s`;
  }
  const MBps = bytesPerSec / (1024 * 1024);
  if (MBps >= 1024) return `${(MBps / 1024).toFixed(1)} GB/s`;
  if (MBps >= 1) return `${MBps.toFixed(1)} MB/s`;
  return `${(MBps * 1024).toFixed(0)} KB/s`;
}

export default function ProgressBar({ percentage = 0, speed, eta, downloaded, total, speedUnit }) {
  const clampedPct = Math.min(100, Math.max(0, percentage));
  const displaySpeed = formatSpeed(speed, speedUnit);

  return (
    <div className="progress-wrap">
      <div className="progress-track">
        <div className="progress-fill" style={{ width: `${clampedPct}%` }} />
      </div>
      <div className="progress-meta">
        <span>
          {clampedPct.toFixed(1)}%
          {downloaded && total ? ` · ${downloaded} / ${total}` : ''}
        </span>
        <span>
          {displaySpeed}
          {eta && eta !== 'N/A' ? ` · ETA ${eta}` : ''}
        </span>
      </div>
    </div>
  );
}
