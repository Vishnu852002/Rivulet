<div align="center">

# 💧 Rivulet v2.0

### *An all-in-one Windows media, file & web utility.*

Paste any link to download from **1000+ sites**, trim or compress local media, convert images & PDFs, strip photo metadata, and run everything from a clean native Windows app.  
Built with **Tauri v2 (Rust)**, **React + Vite**, and 5 bundled open-source engines.

[![Release](https://img.shields.io/github/v/release/Vishnu852002/Rivulet?style=for-the-badge&color=0ea5e9&label=Download)](https://github.com/Vishnu852002/Rivulet/releases/latest)
[![License](https://img.shields.io/badge/License-MIT-blue?style=for-the-badge)](LICENSE)
[![Stars](https://img.shields.io/github/stars/Vishnu852002/Rivulet?style=for-the-badge&color=f59e0b)](https://github.com/Vishnu852002/Rivulet/stargazers)

</div>

---

## ✨ What's Inside

### 🌐 5-Engine Smart Downloader
- **Auto-Routing:** Paste any URL and Rivulet picks the right engine automatically (`yt-dlp` for video/audio, `gallery-dl` for image galleries/carousels, `spotDL` for music, `aria2c` 16-connection downloader for direct files & magnets).
- **Interactive Carousel Picker:** Preview and pick individual slides from multi-photo posts instead of dumping everything.
- **Batch URL List & Paste & Go:** Queue multiple links at once or fetch directly from your clipboard.
- **In-App Sign-In & Browser Cookie Status:** Sign into Instagram, YouTube, X, TikTok, or Reddit right inside Rivulet without fighting Chromium cookie-lock errors, with live session indicators.
- **Smart Output Subfolders & Duplicate Check:** Auto-sort quick downloads into `Videos`, `Images`, `Music`, and `Files`, and warn before re-downloading links already in History.

### 🎬 Media Studio (`FFmpeg`)
- **Format Conversion:** Convert local video & audio (`MP4`, `MP3`, `GIF`, `FLAC`, `WAV`, etc.).
- **Target-MB Compression:** Compress videos to fit Discord/WhatsApp file-size limits.
- **Trim & Clip:** Cut exact start/end timestamps with live progress.

### 📄 Files & Docs
- **Image Convert:** Convert to `WEBP`, `PNG`, `JPG`, `BMP`, `AVIF`, or `ICO` (automatically capped to `256×256` for Windows icons) with quality & max-width controls.
- **Images → PDF & Merge PDFs:** Combine images or multiple PDFs into one clean document.
- **Webpage → PDF:** Render any URL to PDF using built-in headless Edge/Chrome.
- **Image → Text (OCR):** Extract text offline using Windows native OCR.
- **Privacy / EXIF Scrub:** Strip hidden GPS coordinates, phone model, and camera metadata before sharing photos.

### 🪟 Native Windows Accessory Experience
- **System Tray + Launch at Startup:** Runs quietly in the background (`--minimized`) with a tray menu (*Show Rivulet*, *Paste & Fetch URL*, *Quit*).
- **Single-Instance Lock:** Re-opening Rivulet focuses the existing window instead of spawning duplicates.
- **Explorer Integration & Global Drag-and-Drop:** Right-click any file → **Send to Rivulet**, or drop media/images/PDFs anywhere on the window to jump straight into Studio or Files.
- **Auto-Updating:** Silent background updates for both `yt-dlp` / `gallery-dl` and Rivulet itself (via signed Tauri updates).
- **Dark & Light Mode + `Ctrl+K` Command Palette:** Smooth theme switching and keyboard-first navigation.

---

## 📦 Installation (Windows)

1. Download **`Rivulet_2.0.0_x64-setup.exe`** from the [**Releases**](https://github.com/Vishnu852002/Rivulet/releases/latest) page.
2. Run the installer — if you have an older v1.x Electron build installed, v2.0 automatically removes it and migrates your settings & history on first launch.

> ⚠️ **Note:** Windows SmartScreen may show an "Unknown publisher" prompt until the binary is code-signed. Click **More info → Run anyway** to proceed.

---

## 🛠️ Tech Stack & Build from Source

- **Desktop Runtime:** [Tauri v2](https://tauri.app/) (Rust)
- **Frontend:** React 18 + Vite 6 + Motion
- **Bundled Engines:** `yt-dlp`, `gallery-dl`, `FFmpeg`, `aria2c`, `spotDL`

**Prerequisites:** Node.js 18+, Rust (`rustup` / `cargo`), and MSVC Build Tools on Windows.

```bash
# Clone the repo
git clone https://github.com/Vishnu852002/Rivulet.git
cd Rivulet

# Install JS dependencies
npm install

# Download bundled engines into bin/
npm run setup

# Run in development mode
npm run tauri:dev

# Build the Windows NSIS installer
npm run tauri:build
```

---

## 🗂️ Project Structure

```text
├── src-tauri/              # Rust backend & Tauri v2 config
│   ├── src/lib.rs          # Commands, tray, single-instance, cookies, ffmpeg/yt-dlp runners
│   ├── tauri.conf.json     # Window, updater, file associations, NSIS config
│   ├── nsis-hooks.nsh      # Legacy Electron pre-install cleanup hook
│   └── icons/              # App, tray, and NSIS installer icons/BMPs
├── src/                    # React frontend
│   ├── App.jsx             # Root shell, queue runner, global drag-drop & shortcuts
│   ├── lib/bridge.js       # Tauri IPC & plugin bridge
│   ├── pages/              # Downloader, MediaStudio, FileTools, Queue, History, Settings
│   └── components/         # AppleCarousel, VideoPreview, QueueItem, CommandPalette, ChangelogModal
├── bin/                    # Bundled CLI engines (yt-dlp, gallery-dl, ffmpeg, aria2c, spotdl)
├── EULA.txt                # Installer Terms of Use
└── index.html              # Entry point & pre-React splash intro
```

---

## 📄 License

MIT © [vishnuvee.com](https://vishnuvee.com)
