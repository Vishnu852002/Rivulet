<div align="center">

# 💧 Rivulet

### *An all-in-one Windows media studio, file converter & web utility.*

Made by **[Main Page (Down for maintenance )](https://vishnuvee.com)** · [Rivulet](https://rivulet.vishnuvee.com)

Trim or compress local media, convert images & PDFs, strip photo metadata, and download from **1000+ sites** — all from a clean native Windows app.  
Built with **Tauri v2 (Rust)**, **React + Vite**, and open-source media engines.

[![Release](https://img.shields.io/github/v/release/Vishnu852002/Rivulet?style=for-the-badge&color=0ea5e9&label=Release)](https://github.com/Vishnu852002/Rivulet/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/Vishnu852002/Rivulet/total?style=for-the-badge&color=10b981&label=Downloads)](https://github.com/Vishnu852002/Rivulet/releases)
[![License](https://img.shields.io/badge/License-MIT-blue?style=for-the-badge)](LICENSE)

<br />

![Rivulet Downloader](Screenshots/downloadpagemain.png)

<details>
<summary>More screenshots (Media Player &amp; History)</summary>

![Rivulet Media Player](Screenshots/mediaplayer.png)
![Rivulet History](Screenshots/history.png)

</details>

</div>

---

## ✨ What's Inside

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

### 🌐 Smart Downloader
- **Auto-Routing:** Paste any URL and Rivulet picks the right engine automatically (`yt-dlp` for video/audio, `gallery-dl` for image galleries/carousels, `aria2c` 16-connection downloader for direct files & magnets, plus audio track matching).
- **Interactive Carousel Picker:** Preview and pick individual slides from multi-photo posts instead of dumping everything.
- **Batch URL List & Paste & Go:** Queue multiple links at once or fetch directly from your clipboard.
- **In-App Sign-In & Browser Cookie Status:** Sign into Instagram, YouTube, X, TikTok, or Reddit right inside Rivulet without fighting Chromium cookie-lock errors, with live session indicators.
- **Smart Output Subfolders & Duplicate Check:** Auto-sort quick downloads into `Videos`, `Images`, `Music`, and `Files`, and warn before re-downloading links already in History.

### 🪟 Native Windows Accessory Experience
- **System Tray + Launch at Startup:** Runs quietly in the background (`--minimized`) with a tray menu (*Show Rivulet*, *Paste & Fetch URL*, *Quit*).
- **Single-Instance Lock:** Re-opening Rivulet focuses the existing window instead of spawning duplicates.
- **Explorer Integration & Global Drag-and-Drop:** Right-click any file → **Send to Rivulet**, or drop media/images/PDFs anywhere on the window to jump straight into Studio or Files.
- **Auto-Updating:** Silent background updates for both `yt-dlp` / `gallery-dl` and Rivulet itself (via signed Tauri updates).
- **Dark & Light Mode + `Ctrl+K` Command Palette:** Smooth theme switching and keyboard-first navigation.

---

## 📦 Installation (Windows)

1. Download the latest `Rivulet_*_x64-setup.exe` from the [**Releases**](https://github.com/Vishnu852002/Rivulet/releases/latest) page.
2. Verify the **SHA256 checksum** listed in the release notes if desired.
3. Run the installer.

### 💻 Rivulet CLI & TUI (Power Users)
Prefer the terminal? Install `rivulet-cli` via **winget** (auto-installs `yt-dlp`, `FFmpeg`, and `aria2c`):
```powershell
winget install rivulet
```
- **Interactive TUI:** Run `rivulet` (press `/` for the searchable Command Palette, `?` for the Cheat Sheet).
- **Direct Commands:** `rivulet dl <url>`, `rivulet scrub <file>`, `rivulet status`, `rivulet setup`.

### Windows says it's unrecognized?
Rivulet is currently unsigned (no commercial code-signing certificate), so Windows SmartScreen may show an *"Unknown publisher"* warning. Click **More info → Run anyway** to proceed.

---

## 🔒 Privacy & Cookies
- **100% Local:** All cookies, sign-in sessions, history, and files stay on your machine. Nothing is sent to external servers, and Rivulet collects **zero telemetry**.
- **Open Source:** The entire codebase is open for inspection.
- **Account Safety:** Using logged-in cookies with `yt-dlp` / `gallery-dl` can occasionally trigger rate-limits or account flags on social platforms — consider using a throwaway account.

---

## ⚖️ Legal & Licensing
- **Personal Use Only:** Rivulet is intended for personal, non-commercial use. Users are solely responsible for respecting copyright laws and the Terms of Service of any websites they access.
- **Licenses:** Rivulet is licensed under the [MIT License](LICENSE). Bundled third-party engines (`yt-dlp`, `gallery-dl`, `aria2c`, `spotDL`, `FFmpeg`) are governed by their own licenses — see [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).

---

<div align="center">

Made by **[Vishnuvee](https://vishnuvee.com)** · [X (@Vishnu852002)](https://x.com/Vishnu852002) · [MIT License](LICENSE)

</div>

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
