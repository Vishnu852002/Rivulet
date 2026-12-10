use std::env;
use std::io::{self, BufRead, BufReader};
use std::path::PathBuf;
use std::process::Stdio;
use std::sync::mpsc::{self, Receiver, Sender};
use std::thread;
use std::time::Duration;

use crossterm::event::{self, Event, KeyCode, KeyEvent, KeyEventKind, KeyModifiers};
use crossterm::execute;
use crossterm::terminal::{
    disable_raw_mode, enable_raw_mode, EnterAlternateScreen, LeaveAlternateScreen,
};
use ratatui::backend::CrosstermBackend;
use ratatui::layout::{Constraint, Direction, Layout, Margin, Rect};
use ratatui::style::{Color, Modifier, Style};
use ratatui::text::{Line, Span};
use ratatui::widgets::{
    Block, BorderType, Borders, Cell, List, ListItem, Paragraph, Row, Table, TableState, Tabs,
};
use ratatui::{Frame, Terminal};
use rivulet_core::{hidden_cmd, BinResolver};
use unicode_width::{UnicodeWidthChar, UnicodeWidthStr};

use crate::mock::{
    command_index, detect_engine, CommandEntry, Engine, FileTool, InputMode, QueueItem, Status,
    StudioTool,
};
#[cfg(test)]
use crate::mock::{mock_engines, mock_file_tools, mock_queue, mock_studio_tools};
use crate::theme;

const TABS: [&str; 4] = [" 1 Download ", " 2 Studio ", " 3 Files ", " 4 About "];

const LOGO: [&str; 5] = [
    "█████  ██ ██   ██ ██   ██ ██     ██████ ██████",
    "██  ██ ██ ██   ██ ██   ██ ██     ██       ██  ",
    "█████  ██ ██   ██ ██   ██ ██     █████    ██  ",
    "██  ██ ██  ██ ██  ██   ██ ██     ██       ██  ",
    "██  ██ ██   ███    █████  ██████ ██████   ██  ",
];

pub enum TuiEvent {
    DownloadProgress {
        id: usize,
        progress: f32,
        speed: String,
        eta: String,
        log: Option<String>,
    },
    DownloadFinished {
        id: usize,
        ok: bool,
        log: String,
    },
    StudioFinished {
        id: usize,
        ok: bool,
        log: String,
    },
    FileFinished {
        id: usize,
        ok: bool,
        log: String,
    },
}

pub struct App {
    pub input_mode: InputMode,
    pub active_tab: usize,
    pub queue: Vec<QueueItem>,
    pub selected: usize,
    pub input: String,
    pub cursor: usize,
    pub engines: Vec<Engine>,
    pub studio_tools: Vec<StudioTool>,
    pub studio_selected: usize,
    pub studio_op: usize,
    pub studio_preset: usize,
    pub file_tools: Vec<FileTool>,
    pub files_selected: usize,
    pub show_cheatsheet: bool,
    pub show_palette: bool,
    pub palette_query: String,
    pub palette_selected: usize,
    pub cwd: String,
    pub resolver: BinResolver,
    pub tx: Option<Sender<TuiEvent>>,
    pub rx: Option<Receiver<TuiEvent>>,
    pub frame_idx: usize,
    pub show_empty: bool,
    pub next_id: usize,
}

fn probe_engines(resolver: &BinResolver) -> Vec<Engine> {
    [
        ("yt-dlp", "--version"),
        ("ffmpeg", "-version"),
        ("gallery-dl", "--version"),
        ("aria2c", "--version"),
    ]
    .into_iter()
    .map(|(name, flag)| {
        let bin = resolver.resolve(name);
        let out = hidden_cmd(&bin).arg(flag).output();
        match out {
            Ok(o) if o.status.success() => {
                let ver = String::from_utf8_lossy(&o.stdout)
                    .lines()
                    .next()
                    .unwrap_or("installed")
                    .trim()
                    .to_string();
                Engine {
                    name: name.into(),
                    version: Some(ver),
                    found: true,
                    install_hint: String::new(),
                }
            }
            _ => Engine {
                name: name.into(),
                version: None,
                found: false,
                install_hint: format!("Install {name} or pass --bin-dir"),
            },
        }
    })
    .collect()
}

fn parse_ytdlp_progress(line: &str) -> Option<(f32, String, String)> {
    // Example: [download]  64.2% of ~245.10MiB at 8.40MiB/s ETA 00:18
    if !line.contains("[download]") || !line.contains('%') {
        return None;
    }
    let pct_part = line.split('%').next()?.split_whitespace().last()?;
    let pct: f32 = pct_part.parse::<f32>().ok()?;
    let speed = line
        .split(" at ")
        .nth(1)
        .and_then(|s| s.split_whitespace().next())
        .unwrap_or("—")
        .to_string();
    let eta = line
        .split(" ETA ")
        .nth(1)
        .and_then(|s| s.split_whitespace().next())
        .unwrap_or("—")
        .to_string();
    Some(((pct / 100.0).clamp(0.0, 1.0), speed, eta))
}

impl App {
    #[cfg(test)]
    pub fn new(cwd: String) -> Self {
        let queue = mock_queue();
        let next_id = queue.iter().map(|q| q.id).max().unwrap_or(0) + 1;
        Self {
            input_mode: InputMode::Normal,
            active_tab: 0,
            queue,
            selected: 0,
            input: String::new(),
            cursor: 0,
            engines: mock_engines(),
            studio_tools: mock_studio_tools(),
            studio_selected: 0,
            studio_op: 0,
            studio_preset: 0,
            file_tools: mock_file_tools(),
            files_selected: 0,
            show_cheatsheet: false,
            show_palette: false,
            palette_query: String::new(),
            palette_selected: 0,
            cwd,
            resolver: BinResolver::default(),
            tx: None,
            rx: None,
            frame_idx: 0,
            show_empty: false,
            next_id,
        }
    }

    pub fn with_runtime(cwd: String, resolver: BinResolver) -> Self {
        let (tx, rx) = mpsc::channel();
        let engines = probe_engines(&resolver);
        Self {
            input_mode: InputMode::Normal,
            active_tab: 0,
            queue: Vec::new(),
            selected: 0,
            input: String::new(),
            cursor: 0,
            engines,
            studio_tools: Vec::new(),
            studio_selected: 0,
            studio_op: 0,
            studio_preset: 0,
            file_tools: Vec::new(),
            files_selected: 0,
            show_cheatsheet: false,
            show_palette: false,
            palette_query: String::new(),
            palette_selected: 0,
            cwd,
            resolver,
            tx: Some(tx),
            rx: Some(rx),
            frame_idx: 0,
            show_empty: false,
            next_id: 1,
        }
    }

    fn poll_events(&mut self) {
        let Some(rx) = &self.rx else { return };
        while let Ok(ev) = rx.try_recv() {
            match ev {
                TuiEvent::DownloadProgress {
                    id,
                    progress,
                    speed,
                    eta,
                    log,
                } => {
                    if let Some(item) = self.queue.iter_mut().find(|i| i.id == id) {
                        item.status = Status::Downloading;
                        item.progress = progress;
                        item.speed = speed;
                        item.eta = eta;
                        if let Some(l) = log {
                            item.log_tail.push(l);
                            if item.log_tail.len() > 6 {
                                item.log_tail.remove(0);
                            }
                        }
                    }
                }
                TuiEvent::DownloadFinished { id, ok, log } => {
                    if let Some(item) = self.queue.iter_mut().find(|i| i.id == id) {
                        item.status = if ok { Status::Done } else { Status::Failed };
                        if ok {
                            item.progress = 1.0;
                            item.speed = "—".into();
                            item.eta = "00:00".into();
                        }
                        item.log_tail.push(log);
                        if item.log_tail.len() > 6 {
                            item.log_tail.remove(0);
                        }
                    }
                }
                TuiEvent::StudioFinished { id, ok, log } => {
                    if let Some(item) = self.studio_tools.iter_mut().find(|i| i.id == id) {
                        item.status = if ok { Status::Done } else { Status::Failed };
                        if ok {
                            item.progress = 1.0;
                        }
                        item.log_tail.push(log);
                    }
                }
                TuiEvent::FileFinished { id, ok, log } => {
                    if let Some(item) = self.file_tools.iter_mut().find(|i| i.id == id) {
                        item.status = if ok { Status::Done } else { Status::Failed };
                        if ok {
                            item.progress = 1.0;
                        }
                        item.log_tail.push(log);
                    }
                }
            }
        }
    }

    fn clamp_selected(&mut self) {
        if self.queue.is_empty() {
            self.selected = 0;
        } else if self.selected >= self.queue.len() {
            self.selected = self.queue.len() - 1;
        }
    }

    fn spawn_download(&mut self, id: usize, text: String, engine: &str) {
        let Some(tx) = self.tx.clone() else { return };
        let cwd = self.cwd.clone();
        let bin_name = match engine {
            "gallery-dl" => "gallery-dl",
            "aria2c" => "aria2c",
            _ => "yt-dlp",
        };
        let bin = self.resolver.resolve(bin_name);
        let engine_owned = engine.to_string();

        thread::spawn(move || {
            let mut args: Vec<String> = Vec::new();
            let tokens: Vec<&str> = text.split_whitespace().collect();

            if engine_owned == "yt-dlp" {
                args.push("--newline".into());
                let mut i = 0;
                while i < tokens.len() {
                    match tokens[i] {
                        "--cookies" if i + 1 < tokens.len() => {
                            args.push("--cookies-from-browser".into());
                            args.push(tokens[i + 1].into());
                            i += 2;
                        }
                        "--quality" if i + 1 < tokens.len() => {
                            let fmt = match tokens[i + 1] {
                                "4k" | "2160p" => "bv*[height<=2160]+ba/b",
                                "1080p" => "bv*[height<=1080]+ba/b",
                                "720p" => "bv*[height<=720]+ba/b",
                                _ => "bv*+ba/b",
                            };
                            args.push("-f".into());
                            args.push(fmt.into());
                            i += 2;
                        }
                        "--audio" => {
                            args.push("-x".into());
                            args.push("--audio-format".into());
                            args.push("mp3".into());
                            i += 1;
                        }
                        "--subtitles" => {
                            args.push("--write-subs".into());
                            i += 1;
                        }
                        "--out" if i + 1 < tokens.len() => {
                            args.push("-P".into());
                            args.push(tokens[i + 1].into());
                            i += 2;
                        }
                        other => {
                            args.push(other.into());
                            i += 1;
                        }
                    }
                }
            } else {
                for t in tokens {
                    args.push(t.into());
                }
            }

            let mut child = match hidden_cmd(&bin)
                .current_dir(&cwd)
                .args(&args)
                .stdout(Stdio::piped())
                .stderr(Stdio::piped())
                .spawn()
            {
                Ok(c) => c,
                Err(e) => {
                    let _ = tx.send(TuiEvent::DownloadFinished {
                        id,
                        ok: false,
                        log: format!("[error] Failed to start {bin_name}: {e}"),
                    });
                    return;
                }
            };

            if let Some(stdout) = child.stdout.take() {
                let reader = BufReader::new(stdout);
                for line in reader.lines().map_while(Result::ok) {
                    if let Some((progress, speed, eta)) = parse_ytdlp_progress(&line) {
                        let _ = tx.send(TuiEvent::DownloadProgress {
                            id,
                            progress,
                            speed,
                            eta,
                            log: Some(line),
                        });
                    } else {
                        let _ = tx.send(TuiEvent::DownloadProgress {
                            id,
                            progress: 0.0,
                            speed: "—".into(),
                            eta: "—".into(),
                            log: Some(line),
                        });
                    }
                }
            }

            let status = child.wait();
            let (ok, log) = match status {
                Ok(s) if s.success() => (true, "[info] Finished downloading".to_string()),
                Ok(s) => (false, format!("[error] {bin_name} exited with {s}")),
                Err(e) => (false, format!("[error] Wait failed: {e}")),
            };
            let _ = tx.send(TuiEvent::DownloadFinished { id, ok, log });
        });
    }

    fn submit_url(&mut self) {
        let text = self.input.trim().to_string();
        if text.is_empty() {
            self.input_mode = InputMode::Normal;
            return;
        }
        match self.active_tab {
            1 => {
                let id = self.studio_tools.iter().map(|s| s.id).max().unwrap_or(0) + 1;
                let (op_name, presets) = STUDIO_OPS[self.studio_op % STUDIO_OPS.len()];
                let preset_name = presets[self.studio_preset % presets.len()];
                let out_path = format!("./studio_{id}.mp4");
                self.studio_tools.insert(
                    0,
                    StudioTool {
                        id,
                        name: format!("{op_name}: {text}"),
                        preset: preset_name.into(),
                        input_hint: text.clone(),
                        output_hint: out_path.clone(),
                        progress: 0.0,
                        status: Status::Downloading,
                        log_tail: vec![format!("[ffmpeg] Running {op_name} ({preset_name})…")],
                    },
                );
                self.studio_selected = 0;

                if let Some(tx) = self.tx.clone() {
                    let bin = self.resolver.resolve("ffmpeg");
                    let cwd = self.cwd.clone();
                    let input_file = text.clone();
                    let out_file = out_path;
                    let op_idx = self.studio_op % STUDIO_OPS.len();
                    thread::spawn(move || {
                        let mut cmd = hidden_cmd(&bin);
                        cmd.current_dir(&cwd).args(["-y", "-i", &input_file]);
                        match op_idx {
                            0 => {
                                cmd.args(["-c", "copy", &out_file]);
                            }
                            3 => {
                                cmd.args(["-vn", "-c:a", "flac", &out_file]);
                            }
                            _ => {
                                cmd.args(["-c:v", "libx264", "-crf", "22", &out_file]);
                            }
                        }
                        let res = cmd.output();
                        let (ok, log) = match res {
                            Ok(o) if o.status.success() => {
                                (true, format!("[info] Saved to {out_file}"))
                            }
                            Ok(o) => (
                                false,
                                format!("[error] ffmpeg exited with {}", o.status),
                            ),
                            Err(e) => (false, format!("[error] Failed to run ffmpeg: {e}")),
                        };
                        let _ = tx.send(TuiEvent::StudioFinished { id, ok, log });
                    });
                }
            }
            2 => {
                let id = self.file_tools.iter().map(|f| f.id).max().unwrap_or(0) + 1;
                let input_path = PathBuf::from(&text);
                let stem = input_path
                    .file_stem()
                    .and_then(|s| s.to_str())
                    .unwrap_or("output");
                let ext = input_path
                    .extension()
                    .and_then(|e| e.to_str())
                    .unwrap_or("bin");
                let out_name = format!("{stem}_scrubbed.{ext}");
                self.file_tools.insert(
                    0,
                    FileTool {
                        id,
                        name: text.clone(),
                        action: "EXIF & AI Scrub".into(),
                        input_hint: text.clone(),
                        output_hint: out_name.clone(),
                        progress: 0.0,
                        status: Status::Downloading,
                        log_tail: vec![format!("[ffmpeg] Scrubbing {text}…")],
                    },
                );
                self.files_selected = 0;

                if let Some(tx) = self.tx.clone() {
                    let bin = self.resolver.resolve("ffmpeg");
                    let cwd = self.cwd.clone();
                    thread::spawn(move || {
                        let res = hidden_cmd(&bin)
                            .current_dir(&cwd)
                            .args(["-y", "-i", &text, "-map_metadata", "-1", "-c", "copy", &out_name])
                            .output();
                        let (ok, log) = match res {
                            Ok(o) if o.status.success() => {
                                (true, format!("[info] Scrubbed -> {out_name}"))
                            }
                            Ok(o) => (
                                false,
                                format!("[error] ffmpeg exited with {}", o.status),
                            ),
                            Err(e) => (false, format!("[error] Failed to run ffmpeg: {e}")),
                        };
                        let _ = tx.send(TuiEvent::FileFinished { id, ok, log });
                    });
                }
            }
            _ => {
                let (engine, _) = detect_engine(&text);
                let id = self.next_id;
                self.next_id += 1;
                let title = text
                    .trim_start_matches("https://")
                    .trim_start_matches("http://")
                    .to_string();
                self.queue.insert(
                    0,
                    QueueItem {
                        id,
                        title,
                        url: text.clone(),
                        engine: engine.to_string(),
                        progress: 0.0,
                        speed: "—".into(),
                        eta: "—".into(),
                        status: Status::Downloading,
                        format: "auto".into(),
                        size: "—".into(),
                        output_path: self.cwd.clone(),
                        log_tail: vec![format!("[yt-dlp] Starting {text}")],
                    },
                );
                self.selected = 0;
                self.show_empty = false;
                self.spawn_download(id, text, engine);
            }
        }
        self.input.clear();
        self.cursor = 0;
        self.input_mode = InputMode::Normal;
    }
}

fn truncate(s: &str, max_width: usize) -> String {
    if max_width == 0 {
        return String::new();
    }
    if s.width() <= max_width {
        return s.to_string();
    }
    if max_width == 1 {
        return "…".to_string();
    }
    let target = max_width - 1;
    let mut out = String::new();
    let mut used = 0usize;
    for ch in s.chars() {
        let w = ch.width().unwrap_or(0);
        if used + w > target {
            break;
        }
        out.push(ch);
        used += w;
    }
    out.push('…');
    out
}

fn pane_block(title: &str, focused: bool) -> Block<'_> {
    let border_color = if focused { theme::ACCENT } else { theme::BORDER };
    let title_color = if focused { theme::ACCENT } else { theme::DIM };
    Block::default()
        .borders(Borders::ALL)
        .border_type(BorderType::Rounded)
        .border_style(Style::default().fg(border_color))
        .title(Span::styled(
            format!(" {title} "),
            Style::default().fg(title_color).add_modifier(Modifier::BOLD),
        ))
}

fn mascot_lines(frame_idx: usize) -> [&'static str; 5] {
    let blink = frame_idx % 8 == 7;
    let face = if blink { "  /│ - - │\\  " } else { "  /│ • • │\\  " };
    if frame_idx % 4 == 2 {
        [
            "     ▄█▄     ",
            "    █████    ",
            face,
            "   │  ◡  │   ",
            "    d   b    ",
        ]
    } else {
        [
            "             ",
            "     ▄█▄     ",
            "    █████    ",
            face,
            "   │  ◡  │   ",
        ]
    }
}

fn render_header(app: &App, f: &mut Frame, area: Rect, compact: bool) {
    if compact {
        let max_path = (area.width as usize).saturating_sub(20);
        let left = "RIVULET v0.1.0";
        let right = truncate(&app.cwd, max_path);
        let gap = (area.width as usize).saturating_sub(left.len() + right.chars().count());
        let line = Line::from(vec![
            Span::styled(left, Style::default().fg(theme::ACCENT).add_modifier(Modifier::BOLD)),
            Span::raw(" ".repeat(gap)),
            Span::styled(right, Style::default().fg(theme::DIM)),
        ]);
        f.render_widget(Paragraph::new(line), area);
        return;
    }

    // 1 blank row above the logo on tall terminals
    let rows = Layout::default()
        .direction(Direction::Vertical)
        .constraints([Constraint::Length(1), Constraint::Length(5)])
        .split(area);

    let mascot_w: u16 = 14;
    let logo_w: u16 = if rows[1].width >= 76 { 48 } else { 10 };
    let cols = Layout::default()
        .direction(Direction::Horizontal)
        .constraints([
            Constraint::Length(logo_w),
            Constraint::Min(0),
            Constraint::Length(mascot_w),
        ])
        .split(rows[1]);

    let logo_lines: Vec<Line> = if logo_w >= 46 {
        LOGO.iter()
            .zip(theme::LOGO_GRADIENT.iter())
            .map(|(row, color)| {
                Line::from(Span::styled(
                    *row,
                    Style::default().fg(*color).add_modifier(Modifier::BOLD),
                ))
            })
            .collect()
    } else {
        vec![Line::from(Span::styled(
            "RIVULET",
            Style::default().fg(theme::ACCENT).add_modifier(Modifier::BOLD),
        ))]
    };
    f.render_widget(Paragraph::new(logo_lines), cols[0]);

    let meta_w = cols[1].width as usize;
    let info_line = Line::from(vec![
        Span::styled("  v0.1.0", Style::default().fg(theme::DIM)),
        Span::styled(" · ", Style::default().fg(theme::BORDER)),
        Span::styled(
            truncate(&format!("Saving to: {}", app.cwd), meta_w.saturating_sub(11)),
            Style::default().fg(theme::DIM),
        ),
    ]);
    let meta_lines = vec![
        Line::from(""),
        Line::from(""),
        Line::from(""),
        Line::from(""),
        info_line,
    ];
    f.render_widget(Paragraph::new(meta_lines), cols[1]);

    let mascot: Vec<Line> = mascot_lines(app.frame_idx)
        .into_iter()
        .map(|l| Line::from(Span::styled(l, Style::default().fg(theme::DIM))))
        .collect();
    f.render_widget(Paragraph::new(mascot), cols[2]);
}

fn render_tabs(app: &App, f: &mut Frame, area: Rect) {
    let rows = Layout::default()
        .direction(Direction::Vertical)
        .constraints([Constraint::Length(1), Constraint::Length(1)])
        .split(area);

    let titles: Vec<Line> = TABS.iter().map(|t| Line::from(*t)).collect();
    let tabs = Tabs::new(titles)
        .select(app.active_tab)
        .divider("")
        .padding("", "")
        .style(Style::default().fg(theme::DIM))
        .highlight_style(
            Style::default()
                .fg(theme::DARK_FG)
                .bg(theme::ACCENT)
                .add_modifier(Modifier::BOLD),
        );
    f.render_widget(tabs, rows[0]);

    let rule = "─".repeat(rows[1].width as usize);
    f.render_widget(
        Paragraph::new(Line::from(Span::styled(rule, Style::default().fg(theme::BORDER)))),
        rows[1],
    );
}

fn render_url_bar(app: &App, f: &mut Frame, area: Rect) {
    let focused = app.input_mode == InputMode::Editing;
    let block = pane_block("URL", focused);
    let inner = block.inner(area);
    f.render_widget(block, area);

    let (engine, found) = detect_engine(&app.input);
    let badge_text = if app.input.trim().is_empty() {
        String::new()
    } else {
        let host = app
            .input
            .trim()
            .trim_start_matches("https://")
            .trim_start_matches("http://")
            .split('/')
            .next()
            .unwrap_or("link");
        let mark = if found { "✓" } else { "✗" };
        format!(" {} → {} {} ", truncate(host, 18), engine, mark)
    };

    let badge_w = badge_text.chars().count() as u16;
    let cols = Layout::default()
        .direction(Direction::Horizontal)
        .constraints([Constraint::Length(1), Constraint::Min(0), Constraint::Length(badge_w)])
        .split(inner);

    let display = if app.input.is_empty() && !focused {
        Span::styled(
            truncate(
                "paste a link (e.g. https://youtu.be/... or https://instagram.com/p/...)  ·  / for commands",
                cols[1].width as usize,
            ),
            Style::default().fg(theme::DIM),
        )
    } else {
        let avail = cols[1].width as usize;
        Span::styled(truncate(&app.input, avail), Style::default().fg(theme::TEXT))
    };
    f.render_widget(Paragraph::new(Line::from(display)), cols[1]);

    if !badge_text.is_empty() {
        let badge_color = if found { theme::ACCENT } else { theme::ERR };
        f.render_widget(
            Paragraph::new(Line::from(Span::styled(
                badge_text,
                Style::default().fg(badge_color),
            ))),
            cols[2],
        );
    }

    if focused {
        let x = cols[1].x + (app.cursor as u16).min(cols[1].width.saturating_sub(1));
        f.set_cursor_position((x, cols[1].y));
    }
}

fn status_color(status: Status) -> Color {
    match status {
        Status::Done => theme::OK,
        Status::Paused => theme::WARN,
        Status::Failed => theme::ERR,
        Status::Downloading => theme::ACCENT,
        Status::Queued => theme::DIM,
    }
}

fn progress_line(progress: f32, status: Status, bar_cells: usize) -> Line<'static> {
    let clamped = if status == Status::Queued {
        0.0
    } else {
        progress.clamp(0.0, 1.0)
    };
    let filled = (clamped * bar_cells as f32).round() as usize;
    let empty = bar_cells.saturating_sub(filled);
    let pct = (clamped * 100.0).round() as u8;
    let pct_color = if status == Status::Queued {
        theme::DIM
    } else {
        theme::TEXT
    };
    Line::from(vec![
        Span::styled("━".repeat(filled), Style::default().fg(status_color(status))),
        Span::styled("─".repeat(empty), Style::default().fg(theme::BORDER)),
        Span::styled(format!(" {pct:>3}%"), Style::default().fg(pct_color)),
    ])
}

fn progress_cell(progress: f32, status: Status) -> Cell<'static> {
    Cell::from(progress_line(progress, status, 8))
}

fn render_download_tab(app: &App, f: &mut Frame, area: Rect) {
    let chunks = Layout::default()
        .direction(Direction::Vertical)
        .constraints([Constraint::Length(3), Constraint::Min(0)])
        .split(area);

    render_url_bar(app, f, chunks[0]);

    let split_pct = if area.width >= 140 {
        [Constraint::Percentage(65), Constraint::Percentage(35)]
    } else {
        [Constraint::Percentage(60), Constraint::Percentage(40)]
    };
    let body = Layout::default()
        .direction(Direction::Horizontal)
        .constraints(split_pct)
        .split(chunks[1]);

    let queue_focused = app.input_mode == InputMode::Normal;
    let queue_block = pane_block("Queue", queue_focused);

    if app.queue.is_empty() || app.show_empty {
        let empty = Paragraph::new(Line::from(Span::styled(
            "Paste a URL and hit Enter",
            Style::default().fg(theme::DIM),
        )))
        .block(queue_block);
        f.render_widget(empty, body[0]);

        let details = Paragraph::new(Line::from(Span::styled(
            "No item selected",
            Style::default().fg(theme::DIM),
        )))
        .block(pane_block("Details", false));
        f.render_widget(details, body[1]);
        return;
    }

    let table_w = body[0].width;
    let show_id = table_w >= 68;
    let show_speed = table_w >= 82;
    let show_engine = table_w >= 96;
    let show_eta = table_w >= 112;

    let mut header_cells = vec![""];
    if show_id {
        header_cells.push("#");
    }
    header_cells.push("Title");
    if show_engine {
        header_cells.push("Engine");
    }
    header_cells.push("Progress");
    if show_speed {
        header_cells.push("Speed");
    }
    if show_eta {
        header_cells.push("ETA");
    }
    header_cells.push("Status");

    let header = Row::new(header_cells)
        .style(Style::default().fg(theme::DIM).add_modifier(Modifier::BOLD))
        .bottom_margin(1);

    let mut col_count = 4usize; // gutter, Title, Progress, Status
    if show_id {
        col_count += 1;
    }
    if show_engine {
        col_count += 1;
    }
    if show_speed {
        col_count += 1;
    }
    if show_eta {
        col_count += 1;
    }
    let spacing_total = col_count.saturating_sub(1) * 2;
    let fixed_w: usize = 2 // gutter
        + 13 // Progress (8+1+4)
        + 13 // Status
        + spacing_total
        + if show_id { 3 } else { 0 }
        + if show_engine { 11 } else { 0 }
        + if show_speed { 11 } else { 0 }
        + if show_eta { 5 } else { 0 };
    let inner_table_w = table_w.saturating_sub(2) as usize;
    let title_w = inner_table_w.saturating_sub(fixed_w).max(20);

    let rows: Vec<Row> = app
        .queue
        .iter()
        .enumerate()
        .map(|(idx, item)| {
            let is_selected = idx == app.selected;
            let active = item.status == Status::Downloading;
            let meta_style = if is_selected || active {
                Style::default().fg(theme::TEXT)
            } else {
                Style::default().fg(theme::DIM)
            };
            let title_style = if is_selected || active || item.status == Status::Failed {
                Style::default().fg(theme::TEXT)
            } else {
                Style::default().fg(theme::DIM)
            };
            let gutter = if is_selected {
                Span::styled("▶ ", Style::default().fg(theme::ACCENT).add_modifier(Modifier::BOLD))
            } else {
                Span::raw("  ")
            };

            let speed_str = if active { item.speed.as_str() } else { "—" };
            let eta_str = if active { item.eta.as_str() } else { "—" };

            let mut cells = vec![Cell::from(gutter)];
            if show_id {
                cells.push(Cell::from(Span::styled(item.id.to_string(), meta_style)));
            }
            cells.push(Cell::from(Span::styled(truncate(&item.title, title_w), title_style)));
            if show_engine {
                cells.push(Cell::from(Span::styled(truncate(&item.engine, 11), meta_style)));
            }
            cells.push(progress_cell(item.progress, item.status));
            if show_speed {
                cells.push(Cell::from(Span::styled(truncate(speed_str, 11), meta_style)));
            }
            if show_eta {
                cells.push(Cell::from(Span::styled(truncate(eta_str, 5), meta_style)));
            }
            cells.push(Cell::from(Span::styled(
                item.status.label(),
                Style::default().fg(status_color(item.status)),
            )));

            Row::new(cells)
        })
        .collect();

    let mut widths = vec![Constraint::Length(2)];
    if show_id {
        widths.push(Constraint::Length(3));
    }
    widths.push(Constraint::Min(20));
    if show_engine {
        widths.push(Constraint::Length(11));
    }
    widths.push(Constraint::Length(13));
    if show_speed {
        widths.push(Constraint::Length(11));
    }
    if show_eta {
        widths.push(Constraint::Length(5));
    }
    widths.push(Constraint::Length(13));

    let table = Table::new(rows, widths)
        .header(header)
        .column_spacing(2)
        .block(queue_block)
        .row_highlight_style(Style::default().bg(theme::SEL_BG));

    let mut state = TableState::default();
    state.select(Some(app.selected));
    f.render_stateful_widget(table, body[0], &mut state);

    let detail_w = body[1].width.saturating_sub(4) as usize;
    if let Some(item) = app.queue.get(app.selected) {
        let active = item.status == Status::Downloading;
        let speed_val = if active { item.speed.as_str() } else { "—" };
        let eta_val = if active { item.eta.as_str() } else { "—" };
        let bar_w = detail_w.saturating_sub(6).min(20).max(8);

        let mut lines = vec![
            Line::from(Span::styled(
                format!(" {} ", item.status.label()),
                Style::default()
                    .fg(theme::DARK_FG)
                    .bg(status_color(item.status))
                    .add_modifier(Modifier::BOLD),
            )),
            Line::from(""),
            progress_line(item.progress, item.status, bar_w),
            Line::from(""),
            Line::from(vec![
                Span::styled("URL:    ", Style::default().fg(theme::DIM)),
                Span::styled(truncate(&item.url, detail_w.saturating_sub(8)), Style::default().fg(theme::TEXT)),
            ]),
            Line::from(vec![
                Span::styled("Engine: ", Style::default().fg(theme::DIM)),
                Span::styled(truncate(&item.engine, detail_w.saturating_sub(8)), Style::default().fg(theme::TEXT)),
            ]),
            Line::from(vec![
                Span::styled("Format: ", Style::default().fg(theme::DIM)),
                Span::styled(truncate(&item.format, detail_w.saturating_sub(8)), Style::default().fg(theme::TEXT)),
            ]),
            Line::from(vec![
                Span::styled("Output: ", Style::default().fg(theme::DIM)),
                Span::styled(truncate(&item.output_path, detail_w.saturating_sub(8)), Style::default().fg(theme::TEXT)),
            ]),
            Line::from(vec![
                Span::styled("Speed:  ", Style::default().fg(theme::DIM)),
                Span::styled(speed_val, Style::default().fg(theme::TEXT)),
                Span::styled("   ETA: ", Style::default().fg(theme::DIM)),
                Span::styled(eta_val, Style::default().fg(theme::TEXT)),
            ]),
            Line::from(vec![
                Span::styled("Size:   ", Style::default().fg(theme::DIM)),
                Span::styled(truncate(&item.size, detail_w.saturating_sub(8)), Style::default().fg(theme::TEXT)),
            ]),
            Line::from(""),
            Line::from(Span::styled("Log Tail:", Style::default().fg(theme::DIM))),
        ];
        for log in &item.log_tail {
            let color = if log.starts_with("[error]") {
                theme::ERR
            } else if log.starts_with("[hint]") {
                theme::ACCENT
            } else {
                theme::DIM
            };
            lines.push(Line::from(Span::styled(
                truncate(log, detail_w),
                Style::default().fg(color),
            )));
        }
        f.render_widget(Paragraph::new(lines).block(pane_block("Details", false)), body[1]);
    }
}



const STUDIO_OPS: [(&str, [&str; 3]); 4] = [
    ("Trim Clip", ["stream-copy (-c copy)", "re-encode (H.264)", "frame-accurate"]),
    ("Convert Media", ["H.265 CRF 22", "H.264 CRF 20", "WebM VP9"]),
    ("Cover → Video", ["1080p still + FLAC", "1080p still + MP3", "720p fast"]),
    ("Extract Audio", ["FLAC lossless", "MP3 320k", "Opus 160k"]),
];

fn render_studio_tab(app: &App, f: &mut Frame, area: Rect) {
    let chunks = Layout::default()
        .direction(Direction::Vertical)
        .constraints([
            Constraint::Length(3), // Input bar
            Constraint::Length(4), // Operation & Preset bar
            Constraint::Min(0),    // Queue + Details
        ])
        .split(area);

    let focused = app.input_mode == InputMode::Editing;
    let block = pane_block("Input", focused);
    let inner = block.inner(chunks[0]);
    f.render_widget(block, chunks[0]);
    let cols_in = Layout::default()
        .direction(Direction::Horizontal)
        .constraints([Constraint::Length(1), Constraint::Min(0)])
        .split(inner);
    let display = if app.input.is_empty() && !focused {
        Span::styled("enter media file path (e.g. clip.mp4)…", Style::default().fg(theme::DIM))
    } else {
        Span::styled(truncate(&app.input, cols_in[1].width as usize), Style::default().fg(theme::TEXT))
    };
    f.render_widget(Paragraph::new(Line::from(display)), cols_in[1]);
    if focused {
        let x = cols_in[1].x + (app.cursor as u16).min(cols_in[1].width.saturating_sub(1));
        f.set_cursor_position((x, cols_in[1].y));
    }

    let (op_name, presets) = STUDIO_OPS[app.studio_op % STUDIO_OPS.len()];
    let preset_name = presets[app.studio_preset % presets.len()];
    let op_lines = vec![
        Line::from(vec![
            Span::styled(" Operation: ", Style::default().fg(theme::DIM)),
            Span::styled(op_name, Style::default().fg(theme::ACCENT).add_modifier(Modifier::BOLD)),
            Span::styled("   Preset: ", Style::default().fg(theme::DIM)),
            Span::styled(preset_name, Style::default().fg(theme::TEXT).add_modifier(Modifier::BOLD)),
        ]),
        Line::from(Span::styled(
            " Press o to cycle operation · t to cycle preset · i to enter file & run",
            Style::default().fg(theme::DIM),
        )),
    ];
    f.render_widget(
        Paragraph::new(op_lines).block(pane_block("Operation & Preset", false)),
        chunks[1],
    );

    let split_pct = if area.width >= 140 {
        [Constraint::Percentage(65), Constraint::Percentage(35)]
    } else {
        [Constraint::Percentage(60), Constraint::Percentage(40)]
    };
    let body = Layout::default()
        .direction(Direction::Horizontal)
        .constraints(split_pct)
        .split(chunks[2]);

    let header = Row::new(vec!["", "#", "Job", "Preset", "Progress", "Status"])
        .style(Style::default().fg(theme::DIM).add_modifier(Modifier::BOLD))
        .bottom_margin(1);

    let table_w = body[0].width.saturating_sub(2) as usize;
    let job_w = table_w.saturating_sub(54).max(12);

    let rows: Vec<Row> = app
        .studio_tools
        .iter()
        .enumerate()
        .map(|(idx, t)| {
            let sel = idx == app.studio_selected;
            let active = t.status == Status::Downloading;
            let text_style = if sel || active {
                Style::default().fg(theme::TEXT)
            } else {
                Style::default().fg(theme::DIM)
            };
            let gutter = if sel {
                Span::styled("▶ ", Style::default().fg(theme::ACCENT).add_modifier(Modifier::BOLD))
            } else {
                Span::raw("  ")
            };
            Row::new(vec![
                Cell::from(gutter),
                Cell::from(Span::styled(t.id.to_string(), text_style)),
                Cell::from(Span::styled(truncate(&t.name, job_w), text_style)),
                Cell::from(Span::styled(truncate(&t.preset, 16), text_style)),
                progress_cell(t.progress, t.status),
                Cell::from(Span::styled(t.status.label(), Style::default().fg(status_color(t.status)))),
            ])
        })
        .collect();

    let table = Table::new(
        rows,
        [
            Constraint::Length(2),
            Constraint::Length(3),
            Constraint::Min(12),
            Constraint::Length(16),
            Constraint::Length(13),
            Constraint::Length(13),
        ],
    )
    .header(header)
    .column_spacing(2)
    .block(pane_block("Studio", !focused))
    .row_highlight_style(Style::default().bg(theme::SEL_BG));

    let mut state = TableState::default();
    state.select(Some(app.studio_selected));
    f.render_stateful_widget(table, body[0], &mut state);

    let detail_w = body[1].width.saturating_sub(4) as usize;
    if let Some(t) = app.studio_tools.get(app.studio_selected) {
        let bar_w = detail_w.saturating_sub(6).min(20).max(8);
        let mut lines = vec![
            Line::from(Span::styled(
                format!(" {} ", t.status.label()),
                Style::default()
                    .fg(theme::DARK_FG)
                    .bg(status_color(t.status))
                    .add_modifier(Modifier::BOLD),
            )),
            Line::from(""),
            progress_line(t.progress, t.status, bar_w),
            Line::from(""),
            Line::from(vec![
                Span::styled("Preset: ", Style::default().fg(theme::DIM)),
                Span::styled(truncate(&t.preset, detail_w.saturating_sub(8)), Style::default().fg(theme::TEXT)),
            ]),
            Line::from(vec![
                Span::styled("Input:  ", Style::default().fg(theme::DIM)),
                Span::styled(truncate(&t.input_hint, detail_w.saturating_sub(8)), Style::default().fg(theme::TEXT)),
            ]),
            Line::from(vec![
                Span::styled("Output: ", Style::default().fg(theme::DIM)),
                Span::styled(truncate(&t.output_hint, detail_w.saturating_sub(8)), Style::default().fg(theme::TEXT)),
            ]),
            Line::from(""),
            Line::from(Span::styled("Log Tail:", Style::default().fg(theme::DIM))),
        ];
        for log in &t.log_tail {
            lines.push(Line::from(Span::styled(
                truncate(log, detail_w),
                Style::default().fg(theme::DIM),
            )));
        }
        f.render_widget(Paragraph::new(lines).block(pane_block("Details", false)), body[1]);
    }
}

fn render_files_tab(app: &App, f: &mut Frame, area: Rect) {
    let chunks = Layout::default()
        .direction(Direction::Vertical)
        .constraints([Constraint::Length(3), Constraint::Min(0)])
        .split(area);

    let focused = app.input_mode == InputMode::Editing;
    let block = pane_block("Input", focused);
    let inner = block.inner(chunks[0]);
    f.render_widget(block, chunks[0]);
    let cols_in = Layout::default()
        .direction(Direction::Horizontal)
        .constraints([Constraint::Length(1), Constraint::Min(0)])
        .split(inner);
    let display = if app.input.is_empty() && !focused {
        Span::styled("enter file path to scrub, merge, or scan…", Style::default().fg(theme::DIM))
    } else {
        Span::styled(truncate(&app.input, cols_in[1].width as usize), Style::default().fg(theme::TEXT))
    };
    f.render_widget(Paragraph::new(Line::from(display)), cols_in[1]);
    if focused {
        let x = cols_in[1].x + (app.cursor as u16).min(cols_in[1].width.saturating_sub(1));
        f.set_cursor_position((x, cols_in[1].y));
    }

    let split_pct = if area.width >= 140 {
        [Constraint::Percentage(65), Constraint::Percentage(35)]
    } else {
        [Constraint::Percentage(60), Constraint::Percentage(40)]
    };
    let body = Layout::default()
        .direction(Direction::Horizontal)
        .constraints(split_pct)
        .split(chunks[1]);

    let header = Row::new(vec!["", "#", "File", "Action", "Progress", "Status"])
        .style(Style::default().fg(theme::DIM).add_modifier(Modifier::BOLD))
        .bottom_margin(1);

    let table_w = body[0].width.saturating_sub(2) as usize;
    let file_w = table_w.saturating_sub(54).max(12);

    let rows: Vec<Row> = app
        .file_tools
        .iter()
        .enumerate()
        .map(|(idx, t)| {
            let sel = idx == app.files_selected;
            let active = t.status == Status::Downloading;
            let text_style = if sel || active || t.status == Status::Failed {
                Style::default().fg(theme::TEXT)
            } else {
                Style::default().fg(theme::DIM)
            };
            let gutter = if sel {
                Span::styled("▶ ", Style::default().fg(theme::ACCENT).add_modifier(Modifier::BOLD))
            } else {
                Span::raw("  ")
            };
            Row::new(vec![
                Cell::from(gutter),
                Cell::from(Span::styled(t.id.to_string(), text_style)),
                Cell::from(Span::styled(truncate(&t.name, file_w), text_style)),
                Cell::from(Span::styled(truncate(&t.action, 16), text_style)),
                progress_cell(t.progress, t.status),
                Cell::from(Span::styled(t.status.label(), Style::default().fg(status_color(t.status)))),
            ])
        })
        .collect();

    let table = Table::new(
        rows,
        [
            Constraint::Length(2),
            Constraint::Length(3),
            Constraint::Min(12),
            Constraint::Length(16),
            Constraint::Length(13),
            Constraint::Length(13),
        ],
    )
    .header(header)
    .column_spacing(2)
    .block(pane_block("Files", !focused))
    .row_highlight_style(Style::default().bg(theme::SEL_BG));

    let mut state = TableState::default();
    state.select(Some(app.files_selected));
    f.render_stateful_widget(table, body[0], &mut state);

    let detail_w = body[1].width.saturating_sub(4) as usize;
    if let Some(t) = app.file_tools.get(app.files_selected) {
        let bar_w = detail_w.saturating_sub(6).min(20).max(8);
        let mut lines = vec![
            Line::from(Span::styled(
                format!(" {} ", t.status.label()),
                Style::default()
                    .fg(theme::DARK_FG)
                    .bg(status_color(t.status))
                    .add_modifier(Modifier::BOLD),
            )),
            Line::from(""),
            progress_line(t.progress, t.status, bar_w),
            Line::from(""),
            Line::from(vec![
                Span::styled("Action: ", Style::default().fg(theme::DIM)),
                Span::styled(truncate(&t.action, detail_w.saturating_sub(8)), Style::default().fg(theme::TEXT)),
            ]),
            Line::from(vec![
                Span::styled("Input:  ", Style::default().fg(theme::DIM)),
                Span::styled(truncate(&t.input_hint, detail_w.saturating_sub(8)), Style::default().fg(theme::TEXT)),
            ]),
            Line::from(vec![
                Span::styled("Output: ", Style::default().fg(theme::DIM)),
                Span::styled(truncate(&t.output_hint, detail_w.saturating_sub(8)), Style::default().fg(theme::TEXT)),
            ]),
            Line::from(""),
            Line::from(Span::styled("Log Tail:", Style::default().fg(theme::DIM))),
        ];
        for log in &t.log_tail {
            let color = if log.starts_with("[error]") {
                theme::ERR
            } else if log.starts_with("[hint]") {
                theme::ACCENT
            } else {
                theme::DIM
            };
            lines.push(Line::from(Span::styled(
                truncate(log, detail_w),
                Style::default().fg(color),
            )));
        }
        f.render_widget(Paragraph::new(lines).block(pane_block("Details", false)), body[1]);
    }
}

fn filtered_commands(query: &str) -> Vec<CommandEntry> {
    let q = query.trim().to_ascii_lowercase();
    let all = command_index();
    if q.is_empty() {
        return all;
    }
    let terms: Vec<&str> = q.split_whitespace().collect();
    all.into_iter()
        .filter(|e| {
            let hay = format!("{} {}", e.cmd, e.desc).to_ascii_lowercase();
            terms.iter().all(|t| hay.contains(t))
        })
        .collect()
}

fn render_palette_overlay(app: &App, f: &mut Frame, area: Rect) {
    let w = (area.width * 85 / 100).clamp(44, 110).min(area.width);
    let h = (area.height * 70 / 100).clamp(10, 26).min(area.height);
    let x = area.x + (area.width.saturating_sub(w)) / 2;
    let y = area.y + (area.height.saturating_sub(h)) / 2;
    let popup = Rect::new(x, y, w, h);

    f.render_widget(ratatui::widgets::Clear, popup);
    let block = pane_block("Command Palette (/ search · ↑/↓ select · Enter apply · Esc close)", true);
    let inner = block.inner(popup);
    f.render_widget(block, popup);

    let rows = Layout::default()
        .direction(Direction::Vertical)
        .constraints([Constraint::Length(1), Constraint::Length(1), Constraint::Min(0)])
        .split(inner);

    let query_line = Line::from(vec![
        Span::styled(" / ", Style::default().fg(theme::ACCENT).add_modifier(Modifier::BOLD)),
        Span::styled(&app.palette_query, Style::default().fg(theme::TEXT)),
    ]);
    f.render_widget(Paragraph::new(query_line), rows[0]);
    f.render_widget(
        Paragraph::new(Line::from(Span::styled(
            "─".repeat(rows[1].width as usize),
            Style::default().fg(theme::BORDER),
        ))),
        rows[1],
    );

    let matches = filtered_commands(&app.palette_query);
    let cmd_w = 38usize.min((rows[2].width as usize) / 2);
    let desc_w = (rows[2].width as usize).saturating_sub(cmd_w + 4);
    let items: Vec<ListItem> = matches
        .iter()
        .enumerate()
        .map(|(i, e)| {
            let sel = i == app.palette_selected;
            let prefix = if sel { "▶ " } else { "  " };
            let cmd_style = if sel {
                Style::default().fg(theme::TEXT).add_modifier(Modifier::BOLD)
            } else {
                Style::default().fg(theme::DIM)
            };
            ListItem::new(Line::from(vec![
                Span::styled(prefix, Style::default().fg(theme::ACCENT)),
                Span::styled(format!("{:<width$}", truncate(e.cmd, cmd_w), width = cmd_w), cmd_style),
                Span::styled("  ", Style::default()),
                Span::styled(truncate(e.desc, desc_w), Style::default().fg(theme::DIM)),
            ]))
        })
        .collect();
    let mut state = ratatui::widgets::ListState::default();
    if !matches.is_empty() {
        state.select(Some(app.palette_selected.min(matches.len() - 1)));
    }
    let list = List::new(items).highlight_style(Style::default().bg(theme::SEL_BG));
    f.render_stateful_widget(list, rows[2], &mut state);
}

fn render_cheatsheet_overlay(f: &mut Frame, area: Rect) {
    let w = area.width.min(72).max(40);
    let h = area.height.min(18).max(12);
    let x = area.x + (area.width.saturating_sub(w)) / 2;
    let y = area.y + (area.height.saturating_sub(h)) / 2;
    let popup = Rect::new(x, y, w, h);

    f.render_widget(ratatui::widgets::Clear, popup);
    let lines = vec![
        Line::from(Span::styled("TUI Keybinds", Style::default().fg(theme::ACCENT).add_modifier(Modifier::BOLD))),
        Line::from(vec![
            Span::styled("  1-4 / Tab   ", Style::default().fg(theme::TEXT)),
            Span::styled("Switch tabs", Style::default().fg(theme::DIM)),
        ]),
        Line::from(vec![
            Span::styled("  i / /       ", Style::default().fg(theme::TEXT)),
            Span::styled("Edit input bar (Enter submit, Esc cancel)", Style::default().fg(theme::DIM)),
        ]),
        Line::from(vec![
            Span::styled("  j / k       ", Style::default().fg(theme::TEXT)),
            Span::styled("Move selection", Style::default().fg(theme::DIM)),
        ]),
        Line::from(vec![
            Span::styled("  p / d / r   ", Style::default().fg(theme::TEXT)),
            Span::styled("Pause / Delete / Retry", Style::default().fg(theme::DIM)),
        ]),
        Line::from(vec![
            Span::styled("  ?           ", Style::default().fg(theme::TEXT)),
            Span::styled("Toggle this cheat sheet", Style::default().fg(theme::DIM)),
        ]),
        Line::from(""),
        Line::from(Span::styled("CLI Commands", Style::default().fg(theme::ACCENT).add_modifier(Modifier::BOLD))),
        Line::from(vec![
            Span::styled("  rivulet status        ", Style::default().fg(theme::TEXT)),
            Span::styled("Check yt-dlp, ffmpeg, aria2c, gallery-dl", Style::default().fg(theme::DIM)),
        ]),
        Line::from(vec![
            Span::styled("  rivulet dl <url>      ", Style::default().fg(theme::TEXT)),
            Span::styled("Download media to current folder", Style::default().fg(theme::DIM)),
        ]),
        Line::from(vec![
            Span::styled("  rivulet scrub <file>  ", Style::default().fg(theme::TEXT)),
            Span::styled("Strip EXIF & AI tags", Style::default().fg(theme::DIM)),
        ]),
    ];
    let p = Paragraph::new(lines).block(pane_block("Cheat Sheet (? or Esc to close)", true));
    f.render_widget(p, popup);
}
fn render_about_tab(app: &App, f: &mut Frame, area: Rect) {
    let body = Layout::default()
        .direction(Direction::Horizontal)
        .constraints([Constraint::Percentage(55), Constraint::Percentage(45)])
        .split(area);

    let mut left_lines = vec![
        Line::from(vec![
            Span::styled("Rivulet CLI ", Style::default().fg(theme::ACCENT).add_modifier(Modifier::BOLD)),
            Span::styled("v0.1.0", Style::default().fg(theme::TEXT)),
        ]),
        Line::from(vec![
            Span::styled("Made with ", Style::default().fg(theme::DIM)),
            Span::styled("♥", Style::default().fg(theme::ERR)),
            Span::styled(" by ", Style::default().fg(theme::DIM)),
            Span::styled("Vishnu V", Style::default().fg(theme::TEXT).add_modifier(Modifier::BOLD)),
        ]),
        Line::from(""),
        Line::from(Span::styled("Powered by & thanks to:", Style::default().fg(theme::DIM))),
        Line::from(Span::styled("  • yt-dlp      github.com/yt-dlp/yt-dlp", Style::default().fg(theme::TEXT))),
        Line::from(Span::styled("  • FFmpeg      ffmpeg.org", Style::default().fg(theme::TEXT))),
        Line::from(Span::styled("  • gallery-dl  github.com/mikf/gallery-dl", Style::default().fg(theme::TEXT))),
        Line::from(Span::styled("  • aria2       aria2.github.io", Style::default().fg(theme::TEXT))),
        Line::from(Span::styled("  • ratatui     ratatui.rs", Style::default().fg(theme::TEXT))),
        Line::from(""),
        Line::from(Span::styled("Local Engines:", Style::default().fg(theme::DIM))),
    ];
    for e in &app.engines {
        let (mark, color) = if e.found { ("✓", theme::OK) } else { ("✗", theme::ERR) };
        let ver = e.version.as_deref().unwrap_or("not found");
        left_lines.push(Line::from(vec![
            Span::styled(format!("  {mark} "), Style::default().fg(color)),
            Span::styled(format!("{:<12}", e.name), Style::default().fg(theme::TEXT)),
            Span::styled(ver, Style::default().fg(theme::DIM)),
        ]));
    }
    f.render_widget(Paragraph::new(left_lines).block(pane_block("About", true)), body[0]);

    let right_lines = vec![
        Line::from(Span::styled("CLI Commands", Style::default().fg(theme::ACCENT).add_modifier(Modifier::BOLD))),
        Line::from(""),
        Line::from(vec![
            Span::styled("rivulet", Style::default().fg(theme::TEXT).add_modifier(Modifier::BOLD)),
            Span::styled("                  Launch TUI", Style::default().fg(theme::DIM)),
        ]),
        Line::from(vec![
            Span::styled("rivulet status", Style::default().fg(theme::TEXT).add_modifier(Modifier::BOLD)),
            Span::styled("           Check engines", Style::default().fg(theme::DIM)),
        ]),
        Line::from(vec![
            Span::styled("rivulet dl <url>", Style::default().fg(theme::TEXT).add_modifier(Modifier::BOLD)),
            Span::styled("         Download media", Style::default().fg(theme::DIM)),
        ]),
        Line::from(vec![
            Span::styled("rivulet scrub <file>", Style::default().fg(theme::TEXT).add_modifier(Modifier::BOLD)),
            Span::styled("     Strip EXIF/AI tags", Style::default().fg(theme::DIM)),
        ]),
    ];
    f.render_widget(Paragraph::new(right_lines).block(pane_block("Commands", false)), body[1]);
}

fn render_status_bar(app: &App, f: &mut Frame, area: Rect) {
    let active = app.queue.iter().filter(|i| i.status == Status::Downloading).count();
    let queued = app.queue.iter().filter(|i| i.status == Status::Queued).count();
    let paused = app.queue.iter().filter(|i| i.status == Status::Paused).count();
    let failed = app.queue.iter().filter(|i| i.status == Status::Failed).count();
    let done = app.queue.iter().filter(|i| i.status == Status::Done).count();
    let speed = app
        .queue
        .iter()
        .find(|i| i.status == Status::Downloading)
        .map(|i| i.speed.as_str())
        .unwrap_or("0 B/s");

    let mut spans = vec![
        Span::styled(format!(" Active {active}"), Style::default().fg(theme::ACCENT)),
        Span::styled(" · ", Style::default().fg(theme::DIM)),
        Span::styled(format!("Queued {queued}"), Style::default().fg(theme::DIM)),
    ];
    if paused > 0 {
        spans.push(Span::styled(" · ", Style::default().fg(theme::DIM)));
        spans.push(Span::styled(format!("Paused {paused}"), Style::default().fg(theme::WARN)));
    }
    if failed > 0 {
        spans.push(Span::styled(" · ", Style::default().fg(theme::DIM)));
        spans.push(Span::styled(format!("Failed {failed}"), Style::default().fg(theme::ERR)));
    }
    spans.push(Span::styled(" · ", Style::default().fg(theme::DIM)));
    spans.push(Span::styled(format!("↓ {speed}"), Style::default().fg(theme::TEXT)));
    spans.push(Span::styled(" · ", Style::default().fg(theme::DIM)));
    spans.push(Span::styled(format!("Done {done}"), Style::default().fg(theme::OK)));

    f.render_widget(
        Paragraph::new(Line::from(spans)).style(Style::default().bg(theme::BAR_BG)),
        area,
    );
}

fn hint_spans<'a>(pairs: &[(&'a str, &'a str)]) -> Line<'a> {
    let mut spans = vec![Span::raw(" ")];
    for (i, (key, desc)) in pairs.iter().enumerate() {
        if i > 0 {
            spans.push(Span::raw("  "));
        }
        spans.push(Span::styled(
            *key,
            Style::default().fg(theme::ACCENT).add_modifier(Modifier::BOLD),
        ));
        spans.push(Span::styled(
            format!(" {desc}"),
            Style::default().fg(theme::DIM),
        ));
    }
    Line::from(spans)
}

fn render_footer(app: &App, f: &mut Frame, area: Rect) {
    let line = match app.input_mode {
        InputMode::Editing => hint_spans(&[
            ("Enter", "Submit"),
            ("Esc", "Normal"),
            ("←/→", "Cursor"),
            ("Ctrl+U", "Clear"),
            ("Ctrl+C", "Quit"),
        ]),
        InputMode::Normal if app.active_tab == 0 => {
            if cfg!(debug_assertions) {
                hint_spans(&[
                    ("i", "Edit URL"),
                    ("j/k", "Select"),
                    ("p", "Pause"),
                    ("d", "Delete"),
                    ("r", "Retry"),
                    ("e", "Empty"),
                    ("1-4", "Tabs"),
                    ("q", "Quit"),
                ])
            } else {
                hint_spans(&[
                    ("i", "Edit URL"),
                    ("j/k", "Select"),
                    ("p", "Pause"),
                    ("d", "Delete"),
                    ("r", "Retry"),
                    ("1-4", "Tabs"),
                    ("q", "Quit"),
                ])
            }
        }
        InputMode::Normal if app.active_tab == 1 => {
            hint_spans(&[
                ("o", "Op"),
                ("t", "Preset"),
                ("i", "Input"),
                ("j/k", "Select"),
                ("?", "Cheat Sheet"),
                ("1-4", "Tabs"),
                ("q", "Quit"),
            ])
        }
        InputMode::Normal if app.active_tab == 2 => {
            hint_spans(&[
                ("i", "Edit Input"),
                ("j/k", "Select"),
                ("p", "Pause"),
                ("d", "Delete"),
                ("r", "Retry"),
                ("?", "Cheat Sheet"),
                ("1-4", "Tabs"),
                ("q", "Quit"),
            ])
        }
        InputMode::Normal => hint_spans(&[("?", "Cheat Sheet"), ("1-4", "Tabs"), ("q", "Quit")]),
    };
    f.render_widget(Paragraph::new(line), area);
}

pub fn render(app: &App, f: &mut Frame) {
    let outer = f.area().inner(Margin {
        horizontal: 1,
        vertical: 0,
    });
    let compact = outer.height < 30;
    let header_h = if compact { 1 } else { 6 };

    let root = Layout::default()
        .direction(Direction::Vertical)
        .constraints([
            Constraint::Length(header_h), // Header
            Constraint::Length(1),        // Blank row between header and tab strip
            Constraint::Length(2),        // Tab strip + thin rule
            Constraint::Min(0),           // Main content
            Constraint::Length(1),        // Status bar
            Constraint::Length(1),        // Footer keybind hints
        ])
        .split(outer);

    render_header(app, f, root[0], compact);
    render_tabs(app, f, root[2]);

    match app.active_tab {
        0 => render_download_tab(app, f, root[3]),
        1 => render_studio_tab(app, f, root[3]),
        2 => render_files_tab(app, f, root[3]),
        _ => render_about_tab(app, f, root[3]),
    }

    render_status_bar(app, f, root[4]);
    render_footer(app, f, root[5]);

    if app.show_palette {
        render_palette_overlay(app, f, f.area());
    } else if app.show_cheatsheet {
        render_cheatsheet_overlay(f, f.area());
    }
}

fn handle_key(app: &mut App, key: KeyEvent) -> bool {
    if key.modifiers.contains(KeyModifiers::CONTROL) && key.code == KeyCode::Char('c') {
        return true;
    }

    if app.show_palette {
        match key.code {
            KeyCode::Esc => app.show_palette = false,
            KeyCode::Up => app.palette_selected = app.palette_selected.saturating_sub(1),
            KeyCode::Down => {
                let len = filtered_commands(&app.palette_query).len();
                if len > 0 && app.palette_selected + 1 < len {
                    app.palette_selected += 1;
                }
            }
            KeyCode::Backspace => {
                app.palette_query.pop();
                app.palette_selected = 0;
            }
            KeyCode::Enter => {
                let matches = filtered_commands(&app.palette_query);
                if let Some(entry) = matches.get(app.palette_selected) {
                    app.active_tab = entry.tab;
                    if !entry.prefill.is_empty() {
                        app.input = entry.prefill.to_string();
                        app.cursor = app.input.chars().count();
                        app.input_mode = InputMode::Editing;
                    }
                }
                app.show_palette = false;
            }
            KeyCode::Char(c) => {
                app.palette_query.push(c);
                app.palette_selected = 0;
            }
            _ => {}
        }
        return false;
    }

    match app.input_mode {
        InputMode::Editing => match key.code {
            KeyCode::Esc => app.input_mode = InputMode::Normal,
            KeyCode::Enter => app.submit_url(),
            KeyCode::Char('u') if key.modifiers.contains(KeyModifiers::CONTROL) => {
                app.input.clear();
                app.cursor = 0;
            }
            KeyCode::Backspace => {
                if app.cursor > 0 {
                    let mut chars: Vec<char> = app.input.chars().collect();
                    chars.remove(app.cursor - 1);
                    app.input = chars.into_iter().collect();
                    app.cursor -= 1;
                }
            }
            KeyCode::Left => app.cursor = app.cursor.saturating_sub(1),
            KeyCode::Right => {
                let len = app.input.chars().count();
                if app.cursor < len {
                    app.cursor += 1;
                }
            }
            KeyCode::Char(c) => {
                let mut chars: Vec<char> = app.input.chars().collect();
                chars.insert(app.cursor, c);
                app.input = chars.into_iter().collect();
                app.cursor += 1;
            }
            _ => {}
        },
        InputMode::Normal => match key.code {
            KeyCode::Char('/') => {
                app.show_palette = true;
                app.palette_query.clear();
                app.palette_selected = 0;
            }
            KeyCode::Char('?') => app.show_cheatsheet = !app.show_cheatsheet,
            KeyCode::Esc if app.show_cheatsheet => app.show_cheatsheet = false,
            KeyCode::Char('q') => return true,
            KeyCode::Tab | KeyCode::Right => app.active_tab = (app.active_tab + 1) % TABS.len(),
            KeyCode::BackTab | KeyCode::Left => {
                app.active_tab = (app.active_tab + TABS.len() - 1) % TABS.len()
            }
            KeyCode::Char('1') => app.active_tab = 0,
            KeyCode::Char('2') => app.active_tab = 1,
            KeyCode::Char('3') => app.active_tab = 2,
            KeyCode::Char('4') => app.active_tab = 3,
            KeyCode::Char('i') if app.active_tab <= 2 => {
                app.input_mode = InputMode::Editing;
            }
            KeyCode::Char('o') if app.active_tab == 1 => {
                app.studio_op = (app.studio_op + 1) % STUDIO_OPS.len();
                app.studio_preset = 0;
            }
            KeyCode::Char('t') if app.active_tab == 1 => {
                let presets_len = STUDIO_OPS[app.studio_op % STUDIO_OPS.len()].1.len();
                app.studio_preset = (app.studio_preset + 1) % presets_len;
            }
            KeyCode::Char('j') | KeyCode::Down if app.active_tab == 1 => {
                if !app.studio_tools.is_empty() && app.studio_selected + 1 < app.studio_tools.len() {
                    app.studio_selected += 1;
                }
            }
            KeyCode::Char('k') | KeyCode::Up if app.active_tab == 1 => {
                app.studio_selected = app.studio_selected.saturating_sub(1);
            }
            KeyCode::Char('j') | KeyCode::Down if app.active_tab == 2 => {
                if !app.file_tools.is_empty() && app.files_selected + 1 < app.file_tools.len() {
                    app.files_selected += 1;
                }
            }
            KeyCode::Char('k') | KeyCode::Up if app.active_tab == 2 => {
                app.files_selected = app.files_selected.saturating_sub(1);
            }
            KeyCode::Char('j') | KeyCode::Down if app.active_tab == 0 => {
                if !app.queue.is_empty() && app.selected + 1 < app.queue.len() {
                    app.selected += 1;
                }
            }
            KeyCode::Char('k') | KeyCode::Up if app.active_tab == 0 => {
                app.selected = app.selected.saturating_sub(1);
            }
            KeyCode::Char('p') if app.active_tab == 0 => {
                if let Some(item) = app.queue.get_mut(app.selected) {
                    item.status = match item.status {
                        Status::Downloading | Status::Queued => Status::Paused,
                        Status::Paused => Status::Downloading,
                        other => other,
                    };
                }
            }
            KeyCode::Char('d') if app.active_tab == 0 => {
                if !app.queue.is_empty() {
                    app.queue.remove(app.selected);
                    app.clamp_selected();
                }
            }
            KeyCode::Char('r') if app.active_tab == 0 => {
                let retry_info = app.queue.get_mut(app.selected).and_then(|item| {
                    if item.status == Status::Failed {
                        item.status = Status::Downloading;
                        item.progress = 0.0;
                        Some((item.id, item.url.clone(), item.engine.clone()))
                    } else {
                        None
                    }
                });
                if let Some((id, url, engine)) = retry_info {
                    app.spawn_download(id, url, &engine);
                }
            }
            KeyCode::Char('e') if app.active_tab == 0 => {
                app.show_empty = !app.show_empty;
            }
            _ => {}
        },
    }
    false
}

pub fn run(resolver: &BinResolver) -> io::Result<()> {
    enable_raw_mode()?;
    let mut stdout = io::stdout();
    execute!(stdout, EnterAlternateScreen)?;
    let backend = CrosstermBackend::new(stdout);
    let mut terminal = Terminal::new(backend)?;

    let cwd = env::current_dir()
        .map(|p| p.display().to_string())
        .unwrap_or_else(|_| ".".to_string());
    let mut app = App::with_runtime(cwd, resolver.clone());

    loop {
        app.poll_events();
        terminal.draw(|f| render(&app, f))?;

        if event::poll(Duration::from_millis(180))? {
            if let Event::Key(key) = event::read()? {
                if key.kind == KeyEventKind::Press && handle_key(&mut app, key) {
                    break;
                }
            }
        } else {
            app.frame_idx = app.frame_idx.wrapping_add(1);
        }
    }

    disable_raw_mode()?;
    execute!(terminal.backend_mut(), LeaveAlternateScreen)?;
    terminal.show_cursor()?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use ratatui::backend::TestBackend;

    #[test]
    fn renders_cleanly_at_80x24_120x35_and_160x45() {
        let app = App::new("D:\\myownweb\\temp_Rivulet".into());
        for (w, h) in [(80, 24), (120, 35), (160, 45)] {
            let backend = TestBackend::new(w, h);
            let mut terminal = Terminal::new(backend).unwrap();
            terminal.draw(|f| render(&app, f)).unwrap();
        }
    }
}
