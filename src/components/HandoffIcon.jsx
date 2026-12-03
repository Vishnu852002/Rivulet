import React from 'react';
import {
  Minimize2, Scissors, Music, AudioLines, RefreshCw, ShieldCheck, ScanText, Layers, ArrowRight,
} from 'lucide-react';

const ICON_MAP = {
  compress: Minimize2,
  trim: Scissors,
  mp3: Music,
  normalize: AudioLines,
  convert: RefreshCw,
  exif: ShieldCheck,
  ocr: ScanText,
  split: Scissors,
  merge: Layers,
};

export default function HandoffIcon({ icon, size = 11 }) {
  const Icon = ICON_MAP[icon] || ArrowRight;
  return <Icon size={size} strokeWidth={2} />;
}
