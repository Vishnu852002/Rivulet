#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum InputMode {
    Normal,
    Editing,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Status {
    Queued,
    Downloading,
    Paused,
    Done,
    Failed,
}

impl Status {
    pub fn label(self) -> &'static str {
        match self {
            Self::Queued => "· Queued",
            Self::Downloading => "▶ Downloading",
            Self::Paused => "‖ Paused",
            Self::Done => "✓ Done",
            Self::Failed => "✗ Failed",
        }
    }
}

#[derive(Debug, Clone)]
pub struct QueueItem {
    pub id: usize,
    pub title: String,
    pub url: String,
    pub engine: String,
    pub progress: f32,
    pub speed: String,
    pub eta: String,
    pub status: Status,
    pub format: String,
    pub size: String,
    pub output_path: String,
    pub log_tail: Vec<String>,
}

#[derive(Debug, Clone)]
pub struct Engine {
    pub name: String,
    pub version: Option<String>,
    pub found: bool,
    #[allow(dead_code)]
    pub install_hint: String,
}

pub fn detect_engine(url: &str) -> (&'static str, bool) {
    let lower = url.to_ascii_lowercase();
    if lower.contains("youtube.com") || lower.contains("youtu.be") {
        ("yt-dlp", true)
    } else if lower.contains("instagram.com")
        || lower.contains("pixiv.net")
        || lower.contains("reddit.com")
    {
        ("gallery-dl", true)
    } else if lower.starts_with("http://") || lower.starts_with("https://") {
        ("aria2c", false)
    } else {
        ("auto", true)
    }
}

#[derive(Debug, Clone)]
pub struct StudioTool {
    pub id: usize,
    pub name: String,
    pub preset: String,
    pub input_hint: String,
    pub output_hint: String,
    pub progress: f32,
    pub status: Status,
    pub log_tail: Vec<String>,
}

#[derive(Debug, Clone)]
pub struct FileTool {
    pub id: usize,
    pub name: String,
    pub action: String,
    pub input_hint: String,
    pub output_hint: String,
    pub progress: f32,
    pub status: Status,
    pub log_tail: Vec<String>,
}

#[allow(dead_code)]
pub fn mock_studio_tools() -> Vec<StudioTool> {
    vec![
        StudioTool {
            id: 1,
            name: "clip.mp4 (00:12 → 01:05)".into(),
            preset: "Trim · -c copy".into(),
            input_hint: "clip.mp4".into(),
            output_hint: "./clip_trimmed.mp4".into(),
            progress: 1.0,
            status: Status::Done,
            log_tail: vec![
                "[ffmpeg] Seeking to 00:12.000".into(),
                "[info] Saved to ./clip_trimmed.mp4".into(),
            ],
        },
        StudioTool {
            id: 2,
            name: "raw_capture.mkv".into(),
            preset: "H.265 CRF 22".into(),
            input_hint: "raw_capture.mkv".into(),
            output_hint: "./raw_capture.mp4".into(),
            progress: 0.48,
            status: Status::Downloading,
            log_tail: vec![
                "[ffmpeg] Encoding libx265 crf=22".into(),
                "[info] 48% · frame=1420 fps=62".into(),
            ],
        },
        StudioTool {
            id: 3,
            name: "cover.png + track.mp3".into(),
            preset: "Cover → Video".into(),
            input_hint: "cover.png + track.mp3".into(),
            output_hint: "./track_cover.mp4".into(),
            progress: 0.25,
            status: Status::Paused,
            log_tail: vec!["[info] Paused by user at 25%".into()],
        },
        StudioTool {
            id: 4,
            name: "concert.mp4".into(),
            preset: "Extract FLAC".into(),
            input_hint: "concert.mp4".into(),
            output_hint: "./concert.flac".into(),
            progress: 0.0,
            status: Status::Queued,
            log_tail: vec!["[info] Waiting for a free slot".into()],
        },
    ]
}

#[allow(dead_code)]
pub fn mock_file_tools() -> Vec<FileTool> {
    vec![
        FileTool {
            id: 1,
            name: "photo_gen.png".into(),
            action: "EXIF & AI Scrub".into(),
            input_hint: "photo_gen.png".into(),
            output_hint: "./photo_gen_scrubbed.png".into(),
            progress: 1.0,
            status: Status::Done,
            log_tail: vec![
                "[info] Detected: ComfyUI workflow tag".into(),
                "[info] Stripped all metadata".into(),
            ],
        },
        FileTool {
            id: 2,
            name: "part1.pdf + part2.pdf".into(),
            action: "Merge PDF".into(),
            input_hint: "part1.pdf + part2.pdf".into(),
            output_hint: "./merged.pdf".into(),
            progress: 0.72,
            status: Status::Downloading,
            log_tail: vec!["[info] Appending page 18/25".into()],
        },
        FileTool {
            id: 3,
            name: "render.webp".into(),
            action: "AI Tag Scan".into(),
            input_hint: "render.webp".into(),
            output_hint: "stdout report".into(),
            progress: 0.0,
            status: Status::Queued,
            log_tail: vec!["[info] Checks C2PA, SD, Midjourney, ComfyUI".into()],
        },
        FileTool {
            id: 4,
            name: "receipt.jpg".into(),
            action: "OCR Image".into(),
            input_hint: "receipt.jpg".into(),
            output_hint: "./receipt.txt".into(),
            progress: 0.0,
            status: Status::Failed,
            log_tail: vec![
                "[error] Tesseract language pack not found".into(),
                "[hint] Press r to retry or install eng.traineddata".into(),
            ],
        },
    ]
}

#[derive(Debug, Clone)]
pub struct CommandEntry {
    pub cmd: &'static str,
    pub desc: &'static str,
    pub tab: usize,
    pub prefill: &'static str,
}

pub fn command_index() -> Vec<CommandEntry> {
    vec![
        CommandEntry { cmd: "rivulet dl <url>", desc: "Download best video/audio", tab: 0, prefill: "https://www.youtube.com/watch?v=" },
        CommandEntry { cmd: "rivulet dl <url> --quality 4k", desc: "Download 4K (2160p) MP4/MKV", tab: 0, prefill: "--quality 4k " },
        CommandEntry { cmd: "rivulet dl <url> --quality 1080p", desc: "Download 1080p HD MP4", tab: 0, prefill: "--quality 1080p " },
        CommandEntry { cmd: "rivulet dl <url> --audio", desc: "Download audio only (MP3/Opus)", tab: 0, prefill: "--audio " },
        CommandEntry { cmd: "rivulet dl <url> --subtitles", desc: "Download video + .srt subtitles", tab: 0, prefill: "--subtitles " },
        CommandEntry { cmd: "rivulet dl <url> --playlist", desc: "Download entire playlist", tab: 0, prefill: "--playlist " },
        CommandEntry { cmd: "rivulet dl <url> --out <dir>", desc: "Download to custom folder", tab: 0, prefill: "--out " },
        CommandEntry { cmd: "rivulet dl <url> --cookies <browser>", desc: "Use browser cookies (chrome/brave/firefox)", tab: 0, prefill: "--cookies brave " },
        CommandEntry { cmd: "rivulet studio trim <file>", desc: "Trim clip without re-encoding", tab: 1, prefill: "clip.mp4" },
        CommandEntry { cmd: "rivulet studio convert <file>", desc: "Convert to H.265 / H.264 / WebM", tab: 1, prefill: "raw_capture.mkv" },
        CommandEntry { cmd: "rivulet studio compress <file>", desc: "Shrink video size (H.265 CRF 24)", tab: 1, prefill: "large_video.mp4" },
        CommandEntry { cmd: "rivulet studio cover-video", desc: "Mux cover image + audio to MP4", tab: 1, prefill: "cover.png + track.mp3" },
        CommandEntry { cmd: "rivulet studio extract-audio", desc: "Extract FLAC / MP3 / Opus audio", tab: 1, prefill: "concert.mp4" },
        CommandEntry { cmd: "rivulet studio frame-grab <file>", desc: "Save PNG frame at timestamp", tab: 1, prefill: "clip.mp4" },
        CommandEntry { cmd: "rivulet scrub <file>", desc: "Strip EXIF, XMP & AI generation tags", tab: 2, prefill: "photo.jpg" },
        CommandEntry { cmd: "rivulet scrub <file> --out <file>", desc: "Scrub metadata to custom output", tab: 2, prefill: "photo.jpg --out clean.jpg" },
        CommandEntry { cmd: "rivulet files merge-pdf", desc: "Merge multiple PDFs in order", tab: 2, prefill: "part1.pdf + part2.pdf" },
        CommandEntry { cmd: "rivulet files ai-scan <file>", desc: "Detect C2PA, SD, Midjourney, ComfyUI tags", tab: 2, prefill: "render.webp" },
        CommandEntry { cmd: "rivulet files ocr <file>", desc: "Extract text from image locally", tab: 2, prefill: "receipt.jpg" },
        CommandEntry { cmd: "rivulet status", desc: "Check yt-dlp, ffmpeg, aria2c, gallery-dl", tab: 3, prefill: "" },
        CommandEntry { cmd: "rivulet uninstall", desc: "Remove local bin folder & downloaded engines", tab: 3, prefill: "" },
        CommandEntry { cmd: "rivulet --bin-dir <dir>", desc: "Use custom binaries folder before PATH", tab: 3, prefill: "" },
    ]
}

#[allow(dead_code)]
pub fn mock_engines() -> Vec<Engine> {
    vec![
        Engine {
            name: "yt-dlp".into(),
            version: Some("2026.03.17".into()),
            found: true,
            install_hint: "winget install yt-dlp.yt-dlp".into(),
        },
        Engine {
            name: "ffmpeg".into(),
            version: Some("7.1.1".into()),
            found: true,
            install_hint: "winget install Gyan.FFmpeg".into(),
        },
        Engine {
            name: "gallery-dl".into(),
            version: Some("1.29.0".into()),
            found: true,
            install_hint: "pip install gallery-dl".into(),
        },
        Engine {
            name: "aria2c".into(),
            version: None,
            found: false,
            install_hint: "winget install aria2.aria2  (or place aria2c.exe in --bin-dir)".into(),
        },
    ]
}

#[allow(dead_code)]
pub fn derived_log_tail(
    status: Status,
    engine: &str,
    progress: f32,
    speed: &str,
    eta: &str,
    size: &str,
    output_path: &str,
) -> Vec<String> {
    let pct = (progress.clamp(0.0, 1.0) * 100.0).round() as u8;
    match status {
        Status::Downloading => vec![
            "[youtube] Extracting URL".into(),
            "[info] Downloading 1 format(s)".into(),
            format!("[download] {pct}% of ~{size} at {speed} ETA {eta}"),
        ],
        Status::Done => vec![
            "[info] Finished downloading".into(),
            format!("[info] Saved to {output_path}"),
        ],
        Status::Paused => vec![format!("[info] Paused by user at {pct}%")],
        Status::Queued => vec!["[info] Waiting for a free slot".into()],
        Status::Failed => {
            if engine == "aria2c" {
                vec![
                    "[error] aria2c binary not found in PATH or --bin-dir".into(),
                    "[hint] Install aria2c or switch to yt-dlp fallback".into(),
                ]
            } else {
                vec![
                    format!("[error] {engine} exited with non-zero status"),
                    "[hint] Press r to retry or check Engines tab".into(),
                ]
            }
        }
    }
}

#[allow(dead_code)]
pub fn mock_queue() -> Vec<QueueItem> {
    let base = vec![
        (
            "Rust Conf 2026 — Zero-Cost Abstractions",
            "https://www.youtube.com/watch?v=jiC-FwD3KwY",
            "yt-dlp",
            0.64,
            "8.4 MiB/s",
            "00:18",
            Status::Downloading,
            "1080p60 · mp4",
            "245.1 MiB",
        ),
        (
            "tokyo_night_photography_set",
            "https://www.instagram.com/p/C9xMockSet/",
            "gallery-dl",
            1.0,
            "—",
            "00:00",
            Status::Done,
            "12 images · jpg",
            "48.2 MiB",
        ),
        (
            "Lo-Fi Beats to Compile Rust To",
            "https://youtu.be/5qap5aO4i9A",
            "yt-dlp",
            0.31,
            "0 B/s",
            "—",
            Status::Paused,
            "bestaudio · opus",
            "92.4 MiB",
        ),
        (
            "ubuntu-24.04.2-live-server-amd64.iso",
            "https://releases.ubuntu.com/24.04/ubuntu-24.04.2-live-server-amd64.iso",
            "aria2c",
            0.0,
            "—",
            "—",
            Status::Failed,
            "iso · 2.6 GiB",
            "2.6 GiB",
        ),
        (
            "Blender 4.3 Splash Breakdown",
            "https://www.youtube.com/watch?v=blender43",
            "yt-dlp",
            0.0,
            "—",
            "—",
            Status::Queued,
            "bestvideo+bestaudio",
            "—",
        ),
    ];

    let extras = vec![
        ("Async Rust Deep Dive", "https://youtu.be/async01", "yt-dlp", 0.88, "12.1 MiB/s", "00:04", Status::Downloading, "180.0 MiB"),
        ("Kyoto Autumn Alleyways", "https://www.pixiv.net/artworks/998811", "gallery-dl", 1.0, "—", "00:00", Status::Done, "24.5 MiB"),
        ("Linux Kernel 6.14 Patch Review", "https://youtu.be/kern614", "yt-dlp", 0.45, "0 B/s", "—", Status::Paused, "112.0 MiB"),
        ("archlinux-2026.04.01-x86_64.iso", "https://mirror.rackspace.com/archlinux/iso/latest/arch.iso", "aria2c", 0.0, "—", "—", Status::Failed, "1.1 GiB"),
        ("Tauri v2 IPC Benchmarks", "https://youtu.be/tauriv2", "yt-dlp", 0.0, "—", "—", Status::Queued, "—"),
        ("Shibuya Crossing 4K 60fps", "https://youtu.be/shibuya4k", "yt-dlp", 1.0, "—", "00:00", Status::Done, "610.3 MiB"),
        ("Minimalist Desk Setup Tour", "https://www.reddit.com/r/battlestations/comments/abc", "gallery-dl", 1.0, "—", "00:00", Status::Done, "19.8 MiB"),
        ("FFmpeg Filtergraph Tricks", "https://youtu.be/ffmpeg99", "yt-dlp", 0.0, "—", "—", Status::Queued, "—"),
        ("Synthwave Radio 24/7 Archive", "https://youtu.be/synth24", "yt-dlp", 0.12, "0 B/s", "—", Status::Paused, "340.0 MiB"),
        ("Ratatui Layout Masterclass", "https://youtu.be/ratatui01", "yt-dlp", 0.0, "—", "—", Status::Queued, "—"),
    ];

    let mut out = Vec::with_capacity(15);
    for (idx, (title, url, engine, progress, speed, eta, status, format, size)) in
        base.into_iter().enumerate()
    {
        let output_path = format!("./{title}");
        let log_tail = derived_log_tail(status, engine, progress, speed, eta, size, &output_path);
        out.push(QueueItem {
            id: idx + 1,
            title: title.into(),
            url: url.into(),
            engine: engine.into(),
            progress,
            speed: speed.into(),
            eta: eta.into(),
            status,
            format: format.into(),
            size: size.into(),
            output_path,
            log_tail,
        });
    }

    for (idx, (title, url, engine, progress, speed, eta, status, size)) in
        extras.into_iter().enumerate()
    {
        let id = idx + 6;
        let output_path = format!("./{title}");
        let log_tail = derived_log_tail(status, engine, progress, speed, eta, size, &output_path);
        out.push(QueueItem {
            id,
            title: title.into(),
            url: url.into(),
            engine: engine.into(),
            progress,
            speed: speed.into(),
            eta: eta.into(),
            status,
            format: "auto".into(),
            size: size.into(),
            output_path,
            log_tail,
        });
    }

    out
}
