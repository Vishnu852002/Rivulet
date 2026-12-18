mod share;
mod tasks;

use serde::Deserialize;
use serde_json::{json, Value};
use share::PhoneDropManager;
use std::collections::HashMap;
use std::fs;
use std::io::{BufRead, BufReader};
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use tasks::{BackgroundTask, TaskKind, TaskManager};
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_autostart::MacosLauncher;

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x08000000;

struct AppState {
    procs: Mutex<HashMap<u64, Child>>,
    studio_proc: Mutex<Option<Child>>,
    next_id: AtomicU64,
    store_lock: Mutex<()>,
    clip_enabled: Arc<AtomicBool>,
    tray_enabled: Arc<AtomicBool>,
    power_mode: Arc<Mutex<String>>,
}

fn hidden_cmd(bin: &Path) -> Command {
    let mut cmd = Command::new(bin);
    cmd.env("PYTHONIOENCODING", "utf-8");
    #[cfg(windows)]
    cmd.creation_flags(CREATE_NO_WINDOW);
    cmd
}

fn bin_path(app: &AppHandle, name: &str) -> PathBuf {
    if let Ok(res_dir) = app.path().resource_dir() {
        let candidates = [
            res_dir.join("_up_").join("bin").join(name),
            res_dir.join("bin").join(name),
            res_dir.join(name),
        ];
        for c in candidates {
            if c.exists() {
                return c;
            }
        }
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(dir) = exe.parent() {
            let p = dir.join("bin").join(name);
            if p.exists() {
                return p;
            }
            let p2 = dir.join(name);
            if p2.exists() {
                return p2;
            }
        }
    }
    let dev_path = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .map(|p| p.join("bin").join(name))
        .unwrap_or_else(|| PathBuf::from("bin").join(name));
    if dev_path.exists() {
        return dev_path;
    }
    PathBuf::from(name)
}

fn store_path(app: &AppHandle) -> PathBuf {
    let dir = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| dirs::data_dir().unwrap_or_else(|| PathBuf::from(".")).join("Rivulet"));
    let _ = fs::create_dir_all(&dir);
    dir.join("settings.json")
}

fn load_store(app: &AppHandle) -> Value {
    let p = store_path(app);
    if let Ok(text) = fs::read_to_string(&p) {
        if let Ok(v) = serde_json::from_str::<Value>(&text) {
            return v;
        }
    }
    let dl = dirs::download_dir()
        .map(|d| d.to_string_lossy().to_string())
        .unwrap_or_default();
    let mut base = json!({
        "downloadFolder": dl,
        "theme": "dark",
        "history": [],
        "queue": [],
        "cookiesBrowser": "none",
        "cookiesFile": "",
        "maxConcurrent": 1,
        "minimizeToTray": false,
        "clipboardWatcher": true,
        "smartFolders": false,
        "lastSeenVersion": ""
    });
    if let Some(roaming) = dirs::config_dir() {
        for legacy_dir in ["rivulet", "Rivulet"] {
            let legacy_cfg = roaming.join(legacy_dir).join("config.json");
            if let Ok(legacy_txt) = fs::read_to_string(&legacy_cfg) {
                if let Ok(Value::Object(legacy_map)) = serde_json::from_str::<Value>(&legacy_txt) {
                    if let Some(base_map) = base.as_object_mut() {
                        for (k, v) in legacy_map {
                            base_map.insert(k, v);
                        }
                    }
                    let _ = fs::write(&p, serde_json::to_string_pretty(&base).unwrap_or_default());
                    break;
                }
            }
        }
    }
    base
}

#[tauri::command]
fn store_get(app: AppHandle, state: tauri::State<AppState>, key: String) -> Value {
    let _g = state.store_lock.lock().unwrap();
    let data = load_store(&app);
    data.get(&key).cloned().unwrap_or(Value::Null)
}

#[tauri::command]
fn store_get_all(app: AppHandle, state: tauri::State<AppState>) -> Value {
    let _g = state.store_lock.lock().unwrap();
    load_store(&app)
}

#[tauri::command]
fn store_set(app: AppHandle, state: tauri::State<AppState>, key: String, value: Value) -> bool {
    let _g = state.store_lock.lock().unwrap();
    let mut data = load_store(&app);
    if let Some(obj) = data.as_object_mut() {
        obj.insert(key, value);
    }
    let _ = fs::write(store_path(&app), serde_json::to_string_pretty(&data).unwrap_or_default());
    true
}

#[tauri::command]
fn get_app_version() -> String {
    env!("CARGO_PKG_VERSION").to_string()
}

#[tauri::command]
fn get_build_info() -> Value {
    json!({
        "version": env!("CARGO_PKG_VERSION"),
        "build": env!("RIVULET_BUILD_NUMBER"),
        "commit": env!("RIVULET_COMMIT_HASH"),
    })
}

#[tauri::command]
fn list_tasks(task_mgr: tauri::State<TaskManager>) -> Vec<BackgroundTask> {
    task_mgr.list()
}

#[tauri::command]
fn cancel_task(
    app: AppHandle,
    state: tauri::State<AppState>,
    task_mgr: tauri::State<TaskManager>,
    id: String,
) -> bool {
    let cancelled = task_mgr.cancel(&app, &id);
    if let Some(raw_id) = id.strip_prefix("dl-") {
        if let Ok(num_id) = raw_id.parse::<u64>() {
            if let Some(mut child) = state.procs.lock().unwrap().remove(&num_id) {
                let _ = child.kill();
                return true;
            }
        }
    } else if id.starts_with("media-") {
        if let Some(mut child) = state.studio_proc.lock().unwrap().take() {
            let _ = child.kill();
            return true;
        }
    }
    cancelled
}

#[tauri::command]
fn clear_finished_tasks(task_mgr: tauri::State<TaskManager>) -> usize {
    task_mgr.clear_finished()
}

#[tauri::command]
fn get_downloads_dir() -> String {
    dirs::download_dir()
        .map(|d| d.to_string_lossy().to_string())
        .unwrap_or_default()
}

#[tauri::command]
fn get_engine_status(app: AppHandle) -> Value {
    json!({
        "ytdlp": bin_path(&app, "yt-dlp.exe").exists(),
        "ffmpeg": bin_path(&app, "ffmpeg.exe").exists(),
        "galleryDl": bin_path(&app, "gallery-dl.exe").exists(),
        "aria2c": bin_path(&app, "aria2c.exe").exists(),
        "spotdl": bin_path(&app, "spotdl.exe").exists(),
    })
}

fn is_cookie_lock(msg: &str) -> bool {
    let m = msg.to_lowercase();
    m.contains("cookie database") || m.contains("dpapi") || m.contains("app-bound")
}

fn friendly_cookie_msg(browser: &str) -> String {
    let name = if browser.is_empty() || browser == "none" {
        "Your browser".to_string()
    } else {
        let mut c = browser.chars();
        match c.next() {
            None => "Your browser".to_string(),
            Some(f) => f.to_uppercase().collect::<String>() + c.as_str(),
        }
    };
    format!(
        "{} locked its cookie database while open. Try: (1) Sign in to Site, (2) Try Without Login for public posts, or (3) Use Firefox / cookies.txt in Settings.",
        name
    )
}

fn parse_cookies_file_sessions(path: &Path) -> (bool, bool, bool, bool, bool) {
    let mut instagram = false;
    let mut youtube = false;
    let mut x = false;
    let mut tiktok = false;
    let mut reddit = false;

    if !path.exists() {
        return (instagram, youtube, x, tiktok, reddit);
    }
    if let Ok(content) = fs::read_to_string(path) {
        let now = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(0);
        for line in content.lines() {
            let l = line.trim();
            if l.is_empty() || l.starts_with('#') {
                continue;
            }
            let cols: Vec<&str> = l.split('\t').collect();
            if cols.len() < 7 {
                continue;
            }
            let domain = cols[0].to_lowercase();
            let expiry: u64 = cols[4].parse().unwrap_or(0);
            let name = cols[5].trim();
            let val = cols[6].trim();
            if val.is_empty() || (expiry != 0 && expiry < now) {
                continue;
            }
            if domain.contains("instagram.com") && matches!(name, "sessionid" | "ds_user_id") {
                instagram = true;
            }
            if (domain.contains("youtube.com") || domain.contains("google.com"))
                && matches!(name, "SID" | "HSID" | "SSID" | "APISID" | "SAPISID" | "__Secure-1PSID" | "__Secure-3PSID" | "LOGIN_INFO")
            {
                youtube = true;
            }
            if (domain.contains("x.com") || domain.contains("twitter.com"))
                && matches!(name, "auth_token" | "twid")
            {
                x = true;
            }
            if domain.contains("tiktok.com")
                && matches!(name, "sessionid" | "sessionid_ss" | "sid_tt" | "uid_tt")
            {
                tiktok = true;
            }
            if domain.contains("reddit.com")
                && matches!(name, "reddit_session" | "token_v2")
            {
                reddit = true;
            }
        }
    }
    (instagram, youtube, x, tiktok, reddit)
}

fn append_cookies(args: &mut Vec<String>, cookies_file: &str, cookies_browser: &str, target_url: &str) {
    let has_browser = !cookies_browser.is_empty() && cookies_browser != "none";
    if !cookies_file.is_empty() && Path::new(cookies_file).exists() {
        let low = target_url.to_lowercase();
        let (ig, yt, x, tt, rd) = parse_cookies_file_sessions(Path::new(cookies_file));
        let known_site_has_auth = if low.contains("instagram.com") {
            Some(ig)
        } else if low.contains("youtube.com") || low.contains("youtu.be") {
            Some(yt)
        } else if low.contains("x.com") || low.contains("twitter.com") {
            Some(x)
        } else if low.contains("tiktok.com") {
            Some(tt)
        } else if low.contains("reddit.com") {
            Some(rd)
        } else {
            None
        };

        // Only override the user's browser with cookies.txt when cookies.txt actually has a valid session for that site (or no browser is selected)
        if known_site_has_auth == Some(true) || !has_browser {
            args.push("--cookies".into());
            args.push(cookies_file.into());
            return;
        }
    }
    if has_browser {
        args.push("--cookies-from-browser".into());
        args.push(cookies_browser.into());
    }
}

#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct FetchOpts {
    mode: Option<String>,
    cookies_browser: Option<String>,
    cookies_file: Option<String>,
}

#[tauri::command]
async fn fetch_metadata(app: AppHandle, url: String, options: Option<FetchOpts>) -> Value {
    let clean = url.trim().to_string();
    if clean.is_empty() {
        return json!({ "success": false, "error": "Please enter a URL" });
    }
    let opts = options.unwrap_or_default();
    let mode = opts.mode.unwrap_or_else(|| "auto".into());
    let c_browser = opts.cookies_browser.unwrap_or_else(|| "none".into());
    let c_file = opts.cookies_file.unwrap_or_default();

    let lower = clean.to_lowercase();
    if mode == "music"
        || (mode == "auto" && (lower.contains("open.spotify.com/") || lower.contains("music.apple.com/")))
    {
        let mut title = if lower.contains("/playlist/") {
            "Spotify Playlist".to_string()
        } else if lower.contains("/album/") {
            "Spotify Album".to_string()
        } else {
            "Spotify / Music Track".to_string()
        };
        let mut thumbnail: Option<String> = None;

        if lower.contains("open.spotify.com/") {
            if let Ok(client) = reqwest::Client::builder()
                .timeout(std::time::Duration::from_secs(5))
                .build()
            {
                if let Ok(resp) = client
                    .get("https://open.spotify.com/oembed")
                    .query(&[("url", clean.as_str())])
                    .send()
                    .await
                {
                    if let Ok(meta) = resp.json::<Value>().await {
                        if let Some(t) = meta.get("title").and_then(|v| v.as_str()) {
                            let trimmed = t.trim();
                            if !trimmed.is_empty() {
                                title = trimmed.to_string();
                            }
                        }
                        if let Some(thumb) = meta.get("thumbnail_url").and_then(|v| v.as_str()) {
                            let trimmed = thumb.trim();
                            if !trimmed.is_empty() {
                                thumbnail = Some(trimmed.to_string());
                            }
                        }
                    }
                }
            }
        }

        return json!({
            "success": true,
            "data": {
                "type": "audio-track",
                "engine": "spotdl",
                "title": title,
                "uploader": "spotDL (Matches & tags audio with album art)",
                "thumbnail": thumbnail,
                "url": clean
            }
        });
    }

    let is_direct = lower.starts_with("magnet:?")
        || [".zip", ".rar", ".7z", ".tar", ".gz", ".exe", ".msi", ".iso", ".pdf", ".epub", ".apk", ".dmg", ".csv"]
            .iter()
            .any(|ext| lower.split('?').next().unwrap_or("").ends_with(ext));

    if mode == "file" || (mode == "auto" && is_direct) {
        let title = if lower.starts_with("magnet:?") {
            "Magnet Download".to_string()
        } else {
            clean
                .split('?')
                .next()
                .and_then(|s| s.rsplit('/').next())
                .filter(|s| !s.is_empty())
                .unwrap_or("Direct File Download")
                .to_string()
        };
        return json!({
            "success": true,
            "data": {
                "type": "file",
                "engine": "aria2c",
                "title": title,
                "uploader": if lower.starts_with("magnet:?") { "Magnet / Torrent (aria2c)" } else { "Direct File (aria2c 16x)" },
                "thumbnail": null,
                "url": clean
            }
        });
    }

    let likely_gallery = (lower.contains("instagram.com/") && (lower.contains("/p/") || lower.contains("/stories/")))
        || lower.contains("pixiv.net")
        || lower.contains("imgur.com")
        || lower.contains("pinterest.")
        || lower.contains("deviantart.com");

    if mode == "images" || (mode == "auto" && likely_gallery) {
        return fetch_gallery_meta(&app, &clean, &c_file, &c_browser);
    }

    // Try yt-dlp
    let ytdlp_bin = bin_path(&app, "yt-dlp.exe");
    let mut args = vec![
        "--dump-json".into(),
        "--flat-playlist".into(),
        "--no-warnings".into(),
        "--ignore-no-formats-error".into(),
        "--js-runtimes".into(), "node".into(),
        "--remote-components".into(), "ejs:github".into(),
    ];
    append_cookies(&mut args, &c_file, &c_browser, &clean);
    args.push(clean.clone());

    let out = tauri::async_runtime::spawn_blocking(move || hidden_cmd(&ytdlp_bin).args(&args).output())
        .await
        .ok()
        .and_then(|r| r.ok());

    match out {
        Some(o) if o.status.success() => {
            let stdout = String::from_utf8_lossy(&o.stdout);
            let entries: Vec<Value> = stdout
                .lines()
                .filter(|l| !l.trim().is_empty())
                .filter_map(|l| serde_json::from_str::<Value>(l).ok())
                .collect();

            if entries.len() == 1 {
                let info = &entries[0];
                let has_formats = info
                    .get("formats")
                    .and_then(|v| v.as_array())
                    .map(|a| !a.is_empty())
                    .unwrap_or(false)
                    || info.get("url").and_then(|v| v.as_str()).map(|s| !s.is_empty()).unwrap_or(false);
                if !has_formats && mode == "auto" {
                    let g = fetch_gallery_meta(&app, &clean, &c_file, &c_browser);
                    if g.get("success").and_then(|v| v.as_bool()).unwrap_or(false) {
                        return g;
                    }
                }
                return json!({
                    "success": true,
                    "data": {
                        "type": "video",
                        "engine": "ytdlp",
                        "id": info.get("id"),
                        "title": info.get("title").or(info.get("fulltitle")).and_then(|v| v.as_str()).unwrap_or("Unknown Title"),
                        "thumbnail": info.get("thumbnail"),
                        "duration": info.get("duration").and_then(|v| v.as_f64()).unwrap_or(0.0),
                        "uploader": info.get("uploader").or(info.get("channel")).and_then(|v| v.as_str()).unwrap_or("Unknown"),
                        "url": clean
                    }
                });
            } else if entries.len() > 1 {
                let first = &entries[0];
                let mapped: Vec<Value> = entries
                    .iter()
                    .enumerate()
                    .map(|(i, e)| {
                        let id = e.get("id").and_then(|v| v.as_str()).unwrap_or("");
                        let u = e.get("url").or(e.get("webpage_url")).and_then(|v| v.as_str()).map(|s| s.to_string()).unwrap_or_else(|| format!("https://www.youtube.com/watch?v={}", id));
                        json!({
                            "id": id,
                            "title": e.get("title").and_then(|v| v.as_str()).unwrap_or(&format!("Video {}", i + 1)),
                            "thumbnail": e.get("thumbnail"),
                            "duration": e.get("duration").and_then(|v| v.as_f64()).unwrap_or(0.0),
                            "uploader": e.get("uploader").or(e.get("channel")).and_then(|v| v.as_str()).unwrap_or("Unknown"),
                            "url": u
                        })
                    })
                    .collect();
                return json!({
                    "success": true,
                    "data": {
                        "type": "playlist",
                        "engine": "ytdlp",
                        "title": first.get("playlist_title").or(first.get("title")).and_then(|v| v.as_str()).unwrap_or("Playlist"),
                        "videoCount": mapped.len(),
                        "entries": mapped,
                        "url": clean
                    }
                });
            }
            if mode == "auto" && (lower.contains("x.com/") || lower.contains("twitter.com/") || lower.contains("instagram.com/") || lower.contains("reddit.com/")) {
                let g = fetch_gallery_meta(&app, &clean, &c_file, &c_browser);
                if g.get("success").and_then(|v| v.as_bool()).unwrap_or(false) {
                    return g;
                }
            }
            json!({ "success": false, "error": "Could not read video metadata." })
        }
        Some(o) => {
            let err = String::from_utf8_lossy(&o.stderr).to_string();
            if is_cookie_lock(&err) {
                return json!({ "success": false, "error": friendly_cookie_msg(&c_browser) });
            }
            if mode == "auto" && (err.to_lowercase().contains("no video formats") || lower.contains("x.com/") || lower.contains("twitter.com/")) {
                let g = fetch_gallery_meta(&app, &clean, &c_file, &c_browser);
                if g.get("success").and_then(|v| v.as_bool()).unwrap_or(false) {
                    return g;
                }
            }
            json!({ "success": false, "error": err.lines().find(|l| l.contains("ERROR:")).unwrap_or(err.trim()) })
        }
        None => json!({ "success": false, "error": "Could not start yt-dlp.exe" }),
    }
}

fn fetch_gallery_meta(app: &AppHandle, url: &str, c_file: &str, c_browser: &str) -> Value {
    let gdl = bin_path(app, "gallery-dl.exe");
    if !gdl.exists() {
        return json!({ "success": false, "error": "gallery-dl.exe not found in bin/" });
    }
    let mut args = vec!["--dump-json".into(), "--range".into(), "1-20".into()];
    append_cookies(&mut args, c_file, c_browser, url);
    args.push(url.to_string());

    if let Ok(o) = hidden_cmd(&gdl).args(&args).output() {
        let stderr = String::from_utf8_lossy(&o.stderr).to_string();
        if is_cookie_lock(&stderr) {
            return json!({ "success": false, "error": friendly_cookie_msg(c_browser) });
        }
        if !o.status.success() && o.stdout.is_empty() {
            return json!({ "success": false, "error": stderr.trim() });
        }
        let stdout = String::from_utf8_lossy(&o.stdout);
        let mut count = 0usize;
        let mut title = "Image / Gallery Post".to_string();
        let mut uploader = "gallery-dl".to_string();
        let mut thumb: Option<String> = None;
        let mut items: Vec<Value> = Vec::new();

        // Extract Instagram username from URL as fallback (instagram.com/<user>/p/...)
        if let Some(after_ig) = url.split("instagram.com/").nth(1) {
            let seg = after_ig.split('/').next().unwrap_or("");
            if !seg.is_empty() && !["p", "reel", "reels", "tv", "stories", "accounts"].contains(&seg) {
                uploader = format!("@{}", seg);
            }
        }
        let mut gdl_err: Option<String> = None;
        if let Ok(Value::Array(arr)) = serde_json::from_str::<Value>(&stdout) {
            for item in arr {
                if let Some(pair) = item.as_array() {
                    let kind = pair.first().and_then(|v| v.as_i64());
                    if kind == Some(-1) {
                        if let Some(m) = pair.get(1) {
                            if let Some(msg) = m.get("message").and_then(|v| v.as_str()) {
                                gdl_err = Some(msg.to_string());
                            }
                        }
                        continue;
                    }
                    let meta = if kind == Some(2) { pair.get(1) } else if kind == Some(3) { count += 1; pair.get(2).or_else(|| pair.get(1)) } else { None };
                    if let Some(m) = meta.filter(|v| v.is_object()) {
                        if let Some(t) = m.get("description").or(m.get("title")).or(m.get("filename")).and_then(|v| v.as_str()) {
                            if !t.is_empty() && title == "Image / Gallery Post" { title = t.to_string(); }
                        }
                        if let Some(u) = m.get("username").or(m.get("uploader")).or(m.get("owner").and_then(|o| o.get("username"))).and_then(|v| v.as_str()) {
                            if !u.is_empty() { uploader = format!("@{}", u.trim_start_matches('@')); }
                        }
                        let item_url = pair.get(1).and_then(|v| v.as_str()).unwrap_or("").to_string();
                        let item_thumb = m.get("display_url").or(m.get("thumbnail")).and_then(|v| v.as_str()).map(|s| s.to_string()).or_else(|| if item_url.starts_with("http") { Some(item_url.clone()) } else { None });
                        if thumb.is_none() {
                            thumb = item_thumb.clone();
                        }
                        if kind == Some(3) {
                            let ext = m.get("extension").and_then(|v| v.as_str()).unwrap_or("").to_lowercase();
                            let is_video = ext == "mp4" || ext == "webm" || ext == "mov" || item_url.contains(".mp4");
                            let fname = m.get("filename").and_then(|v| v.as_str()).unwrap_or("Media").to_string();
                            items.push(json!({
                                "index": count,
                                "url": item_url,
                                "thumbnail": item_thumb,
                                "isVideo": is_video,
                                "ext": if ext.is_empty() { if is_video { "mp4".to_string() } else { "jpg".to_string() } } else { ext },
                                "label": format!("{} {}", if is_video { "Video" } else { "Photo" }, count),
                                "filename": fname
                            }));
                        }
                    }
                }
            }
        }
        if count == 0 {
            let err_msg = gdl_err.unwrap_or_else(|| {
                if !stderr.trim().is_empty() { stderr.trim().to_string() }
                else { "This post requires a sign-in or could not be loaded.".to_string() }
            });
            return json!({ "success": false, "error": err_msg });
        }
        return json!({
            "success": true,
            "data": {
                "type": "gallery",
                "engine": "gallery-dl",
                "title": title,
                "uploader": uploader,
                "thumbnail": thumb,
                "itemCount": count.max(1),
                "items": items,
                "url": url
            }
        });
    }
    json!({ "success": false, "error": "Could not start gallery-dl.exe" })
}

#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct DownloadOpts {
    engine: Option<String>,
    url: String,
    title: Option<String>,
    format: Option<String>,
    quality: Option<String>,
    output_dir: Option<String>,
    output_path: Option<String>,
    embed_thumbnail: Option<bool>,
    trim_start: Option<String>,
    trim_end: Option<String>,
    embed_metadata: Option<bool>,
    speed_limit: Option<String>,
    cookies_browser: Option<String>,
    cookies_file: Option<String>,
}

#[tauri::command]
fn start_download(app: AppHandle, state: tauri::State<AppState>, options: DownloadOpts) -> Value {
    let id = state.next_id.fetch_add(1, Ordering::SeqCst) + 1;
    let engine = options.engine.clone().unwrap_or_else(|| "ytdlp".into());
    let dl_dir = options
        .output_dir
        .clone()
        .filter(|s| !s.is_empty())
        .unwrap_or_else(get_downloads_dir);
    let _ = fs::create_dir_all(&dl_dir);

    let (bin, args) = if engine == "gallery-dl" {
        let mut out_dir = dl_dir.clone();
        let mut fname_fmt: Option<String> = None;
        if let Some(op) = &options.output_path {
            let p = Path::new(op);
            if let Some(parent) = p.parent() {
                out_dir = parent.to_string_lossy().to_string();
            }
            if let Some(stem) = p.file_stem().and_then(|s| s.to_str()) {
                if !stem.is_empty() {
                    fname_fmt = Some(format!("{}.{{extension}}", stem));
                }
            }
        } else if let Some(t) = &options.title {
            let cleaned: String = t
                .chars()
                .map(|c| if c.is_alphanumeric() || c == ' ' || c == '-' || c == '_' { c } else { ' ' })
                .collect();
            let collapsed = cleaned.split_whitespace().collect::<Vec<_>>().join(" ");
            let truncated: String = collapsed.chars().take(70).collect();
            let stem = truncated.trim();
            if !stem.is_empty() {
                fname_fmt = Some(format!("{}_{{num}}.{{extension}}", stem));
            }
        }
        let _ = fs::create_dir_all(&out_dir);
        let mut a = vec!["--windows-filenames".into(), "-D".into(), out_dir];
        if let Some(fmt) = fname_fmt {
            a.push("-f".into());
            a.push(fmt);
        }
        append_cookies(
            &mut a,
            options.cookies_file.as_deref().unwrap_or(""),
            options.cookies_browser.as_deref().unwrap_or("none"),
            &options.url,
        );
        a.push(options.url.clone());
        (bin_path(&app, "gallery-dl.exe"), a)
    } else if engine == "aria2c" {
        let out_dir = options
            .output_path
            .as_ref()
            .and_then(|p| Path::new(p).parent())
            .map(|p| p.to_string_lossy().to_string())
            .unwrap_or_else(|| dl_dir.clone());
        let mut a = vec![
            "-x".into(), "16".into(),
            "-s".into(), "16".into(),
            "-k".into(), "1M".into(),
            "-c".into(),
            "--summary-interval=1".into(),
            "--seed-time=0".into(),
            "-d".into(), out_dir,
        ];
        if let Some(op) = &options.output_path {
            if let Some(name) = Path::new(op).file_name() {
                a.push("-o".into());
                a.push(name.to_string_lossy().to_string());
            }
        }
        if let Some(sl) = &options.speed_limit {
            if !sl.is_empty() {
                a.push(format!("--max-overall-download-limit={}", sl));
            }
        }
        a.push(options.url.clone());
        (bin_path(&app, "aria2c.exe"), a)
    } else if engine == "spotdl" {
        let fmt = options.format.clone().unwrap_or_else(|| "mp3".into());
        let ffmpeg = bin_path(&app, "ffmpeg.exe").to_string_lossy().to_string();
        let out_tmpl = Path::new(&dl_dir)
            .join("{artists} - {title}.{output-ext}")
            .to_string_lossy()
            .to_string();
        let a = vec![
            "download".into(),
            options.url.clone(),
            "--output".into(), out_tmpl,
            "--ffmpeg".into(), ffmpeg,
            "--format".into(), fmt,
        ];
        (bin_path(&app, "spotdl.exe"), a)
    } else {
        let ffmpeg = bin_path(&app, "ffmpeg.exe").to_string_lossy().to_string();
        let mut a = vec![
            "--ffmpeg-location".into(), ffmpeg,
            "-N".into(), "8".into(),
            "--js-runtimes".into(), "node".into(),
            "--remote-components".into(), "ejs:github".into(),
            "--no-warnings".into(),
            "--windows-filenames".into(),
            "--trim-filenames".into(), "180".into(),
            "--newline".into(),
            "--progress-template".into(),
            "download:{\"status\":\"downloading\",\"percentage\":\"%(progress._percent_str)s\",\"speed\":\"%(progress._speed_str)s\",\"eta\":\"%(progress._eta_str)s\",\"downloaded\":\"%(progress._downloaded_bytes_str)s\",\"total\":\"%(progress._total_bytes_str)s\"}".into(),
        ];
        if let Some(op) = &options.output_path {
            a.push("-o".into());
            a.push(op.clone());
        } else {
            a.push("-o".into());
            a.push(Path::new(&dl_dir).join("%(title)s.%(ext)s").to_string_lossy().to_string());
        }
        let fmt = options.format.as_deref().unwrap_or("mp4");
        let qual = options.quality.as_deref().unwrap_or("best");
        match fmt {
            "mp3" | "m4a" | "aac" | "flac" | "wav" | "opus" => {
                a.push("-x".into());
                a.push("--audio-format".into());
                a.push(fmt.into());
                a.push("--audio-quality".into());
                a.push("0".into());
                if fmt == "mp3" && options.embed_thumbnail.unwrap_or(false) {
                    a.push("--embed-thumbnail".into());
                }
            }
            "webm" => {
                if qual != "best" {
                    a.push("-f".into());
                    a.push(format!("bestvideo[height<={}][ext=webm]+bestaudio[ext=webm]/best", qual));
                }
            }
            _ => {
                if qual != "best" {
                    a.push("-f".into());
                    a.push(format!("bestvideo[height<={}][ext=mp4]+bestaudio[ext=m4a]/bestvideo[height<={}]+bestaudio/best[height<={}]/bv*+ba/b", qual, qual, qual));
                } else {
                    a.push("-f".into());
                    a.push("bestvideo[ext=mp4]+bestaudio[ext=m4a]/bestvideo+bestaudio/bv*+ba/b".into());
                }
                a.push("--merge-output-format".into());
                a.push("mp4".into());
            }
        }
        if options.trim_start.is_some() || options.trim_end.is_some() {
            let s = options.trim_start.as_deref().filter(|x| !x.is_empty()).unwrap_or("0:00:00");
            let e = options.trim_end.as_deref().filter(|x| !x.is_empty()).unwrap_or("inf");
            a.push("--download-sections".into());
            a.push(format!("*{}-{}", s, e));
        }
        if options.embed_metadata.unwrap_or(false) {
            a.push("--embed-metadata".into());
        }
        if let Some(sl) = &options.speed_limit {
            if !sl.is_empty() {
                a.push("--limit-rate".into());
                a.push(sl.clone());
            }
        }
        append_cookies(
            &mut a,
            options.cookies_file.as_deref().unwrap_or(""),
            options.cookies_browser.as_deref().unwrap_or("none"),
            &options.url,
        );
        a.push(options.url.clone());
        (bin_path(&app, "yt-dlp.exe"), a)
    };

    let mut cmd = hidden_cmd(&bin);
    cmd.args(&args).stdout(Stdio::piped()).stderr(Stdio::piped());

    match cmd.spawn() {
        Ok(mut child) => {
            let stdout = child.stdout.take();
            let stderr = child.stderr.take();
            let app_clone = app.clone();
            let dl_dir_scan = dl_dir.clone();
            let dl_started_at = std::time::SystemTime::now();
            let out_fallback = options.output_path.clone().unwrap_or(dl_dir);

            let task_id = format!("dl-{}", id);
            let task_title = options
                .output_path
                .as_deref()
                .and_then(|p| Path::new(p).file_name())
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or_else(|| options.url.clone());
            app.state::<TaskManager>()
                .create(&app, Some(task_id.clone()), TaskKind::Download, task_title);

            {
                let mut map = state.procs.lock().unwrap();
                map.insert(id, child);
            }

            let err_buf = std::sync::Arc::new(std::sync::Mutex::new(String::new()));
            let err_buf_clone = err_buf.clone();
            let err_handle = std::thread::spawn(move || {
                if let Some(err) = stderr {
                    let reader = BufReader::new(err);
                    for line in reader.lines().map_while(Result::ok) {
                        let t = line.trim().to_string();
                        if !t.is_empty() {
                            let mut guard = err_buf_clone.lock().unwrap();
                            *guard = t;
                        }
                    }
                }
            });

            std::thread::spawn(move || {
                let mut last_file = out_fallback;
                if let Some(out) = stdout {
                    let reader = BufReader::new(out);
                    for line in reader.lines().map_while(Result::ok) {
                        let trimmed = line.trim();
                        if trimmed.starts_with('{') && trimmed.contains("\"status\"") {
                            if let Ok(v) = serde_json::from_str::<Value>(trimmed) {
                                let pct_str = v.get("percentage").and_then(|x| x.as_str()).unwrap_or("0");
                                let pct = pct_str.replace('%', "").trim().parse::<f64>().unwrap_or(0.0);
                                let spd = v.get("speed").and_then(|x| x.as_str()).unwrap_or("").trim();
                                let eta = v.get("eta").and_then(|x| x.as_str()).unwrap_or("").trim();
                                let detail = match (spd.is_empty(), eta.is_empty()) {
                                    (false, false) => Some(format!("{} · ETA {}", spd, eta)),
                                    (false, true) => Some(spd.to_string()),
                                    _ => None,
                                };
                                app_clone
                                    .state::<TaskManager>()
                                    .update_progress(&app_clone, &task_id, pct, detail);
                                let _ = app_clone.emit("ytdlp:download-progress", json!({
                                    "id": id,
                                    "percentage": pct,
                                    "speed": spd,
                                    "eta": eta,
                                    "downloaded": v.get("downloaded").and_then(|x| x.as_str()).unwrap_or("").trim(),
                                    "total": v.get("total").and_then(|x| x.as_str()).unwrap_or("").trim(),
                                }));
                            }
                        } else if let Some(idx) = trimmed.find("Destination:") {
                            last_file = trimmed[idx + 12..].trim().replace('"', "");
                        } else if let Some(idx) = trimmed.find("Merging formats into") {
                            last_file = trimmed[idx + 20..].trim().replace('"', "");
                        } else if engine == "spotdl" {
                            if trimmed.contains("Downloaded") || trimmed.contains("Skipping") {
                                app_clone.state::<TaskManager>().update_progress(&app_clone, &task_id, 95.0, Some("Tagging audio...".into()));
                                let _ = app_clone.emit("ytdlp:download-progress", json!({
                                    "id": id,
                                    "percentage": 95.0,
                                    "speed": "",
                                    "eta": "",
                                }));
                            } else if trimmed.contains("Found") || trimmed.contains("Processing") {
                                app_clone.state::<TaskManager>().update_progress(&app_clone, &task_id, 30.0, Some("Matching track...".into()));
                                let _ = app_clone.emit("ytdlp:download-progress", json!({
                                    "id": id,
                                    "percentage": 30.0,
                                    "speed": "",
                                    "eta": "",
                                }));
                            }
                        } else if engine == "gallery-dl" {
                            let candidate = trimmed.trim_start_matches('#').trim().trim_matches('"');
                            if !candidate.is_empty() && Path::new(candidate).is_file() {
                                last_file = candidate.to_string();
                            }
                        }
                    }
                }

                let _ = err_handle.join();
                let last_err = err_buf.lock().unwrap().clone();
                let state_ref = app_clone.state::<AppState>();
                let child_opt = state_ref.procs.lock().unwrap().remove(&id);
                if let Some(mut c) = child_opt {
                    match c.wait() {
                        Ok(status) if status.success() => {
                            if engine == "spotdl" && !Path::new(&last_file).is_file() {
                                if let Ok(entries) = fs::read_dir(&dl_dir_scan) {
                                    let audio_exts = ["mp3", "flac", "m4a", "opus", "ogg", "wav"];
                                    let mut best: Option<(std::time::SystemTime, String)> = None;
                                    for entry in entries.flatten() {
                                        let p = entry.path();
                                        if !p.is_file() {
                                            continue;
                                        }
                                        let ext_ok = p
                                            .extension()
                                            .and_then(|e| e.to_str())
                                            .map(|e| audio_exts.contains(&e.to_lowercase().as_str()))
                                            .unwrap_or(false);
                                        if !ext_ok {
                                            continue;
                                        }
                                        if let Ok(meta) = entry.metadata() {
                                            if let Ok(mtime) = meta.modified() {
                                                if mtime + std::time::Duration::from_secs(2) >= dl_started_at {
                                                    if best.as_ref().map(|(bt, _)| mtime > *bt).unwrap_or(true) {
                                                        best = Some((mtime, p.to_string_lossy().to_string()));
                                                    }
                                                }
                                            }
                                        }
                                    }
                                    if let Some((_, found_path)) = best {
                                        last_file = found_path;
                                    }
                                }
                            }
                            app_clone.state::<TaskManager>().complete(
                                &app_clone,
                                &task_id,
                                Some(last_file.clone()),
                                None,
                            );
                            let _ = app_clone.emit("ytdlp:download-complete", json!({ "id": id, "filePath": last_file }));
                        }
                        _ => {
                            let msg = if last_err.is_empty() {
                                "Download failed or was cancelled.".to_string()
                            } else {
                                last_err
                            };
                            app_clone
                                .state::<TaskManager>()
                                .fail(&app_clone, &task_id, msg.clone());
                            let _ = app_clone.emit("ytdlp:download-error", json!({ "id": id, "message": msg }));
                        }
                    }
                }
            });

            json!({ "success": true, "processId": id })
        }
        Err(e) => json!({ "success": false, "error": format!("Failed to start engine: {}", e) }),
    }
}

#[tauri::command]
fn cancel_download(app: AppHandle, state: tauri::State<AppState>, task_mgr: tauri::State<TaskManager>, id: u64) -> bool {
    task_mgr.cancel(&app, &format!("dl-{}", id));
    let mut map = state.procs.lock().unwrap();
    if let Some(mut child) = map.remove(&id) {
        let _ = child.kill();
        return true;
    }
    false
}

#[tauri::command]
fn get_ytdlp_version(app: AppHandle) -> Value {
    let bin = bin_path(&app, "yt-dlp.exe");
    match hidden_cmd(&bin).arg("--version").output() {
        Ok(o) if o.status.success() => json!({ "success": true, "version": String::from_utf8_lossy(&o.stdout).trim() }),
        _ => json!({ "success": false, "error": "Could not run yt-dlp.exe" }),
    }
}

#[tauri::command]
async fn check_ytdlp_update(app: AppHandle) -> Value {
    let current = match get_ytdlp_version(app).get("version").and_then(|v| v.as_str()) {
        Some(v) => v.to_string(),
        None => "unknown".to_string(),
    };
    let res = tauri::async_runtime::spawn_blocking(move || {
        let client = reqwest::blocking::Client::builder().user_agent("Rivulet-App").build().ok()?;
        let rel: Value = client.get("https://api.github.com/repos/yt-dlp/yt-dlp/releases/latest").send().ok()?.json().ok()?;
        rel.get("tag_name").and_then(|v| v.as_str()).map(|s| s.to_string())
    }).await.ok().flatten();

    match res {
        Some(latest) => json!({
            "success": true,
            "data": {
                "updateAvailable": latest != current,
                "currentVersion": current,
                "latestVersion": latest,
                "downloadUrl": format!("https://github.com/yt-dlp/yt-dlp/releases/download/{}/yt-dlp.exe", latest)
            }
        }),
        None => json!({ "success": false, "error": "Could not check GitHub for updates." }),
    }
}

#[tauri::command]
async fn perform_ytdlp_update(app: AppHandle, download_url: String) -> Value {
    let bin = bin_path(&app, "yt-dlp.exe");
    let res = tauri::async_runtime::spawn_blocking(move || {
        let client = reqwest::blocking::Client::builder().user_agent("Rivulet-App").build().map_err(|e| e.to_string())?;
        let resp = client.get(&download_url).send().map_err(|e| e.to_string())?;
        if !resp.status().is_success() {
            return Err(format!("Download failed (HTTP {})", resp.status()));
        }
        let bytes = resp.bytes().map_err(|e| e.to_string())?;
        if bytes.len() < 100_000 || !bytes.starts_with(b"MZ") {
            return Err("Downloaded file was not a valid Windows executable".into());
        }
        if let Some(parent) = bin.parent() {
            let _ = fs::create_dir_all(parent);
        }
        fs::write(&bin, &bytes).map_err(|e| e.to_string())?;
        Ok::<(), String>(())
    }).await;

    match res {
        Ok(Ok(())) => get_ytdlp_version(app),
        Ok(Err(e)) => json!({ "success": false, "error": e }),
        Err(e) => json!({ "success": false, "error": e.to_string() }),
    }
}

#[tauri::command]
fn get_gallerydl_version(app: AppHandle) -> Value {
    let bin = bin_path(&app, "gallery-dl.exe");
    match hidden_cmd(&bin).arg("--version").output() {
        Ok(o) if o.status.success() => json!({ "success": true, "version": String::from_utf8_lossy(&o.stdout).trim() }),
        _ => json!({ "success": false, "version": "Not installed" }),
    }
}

fn parse_semver_tuple(s: &str) -> (u64, u64, u64) {
    let core = s.trim_start_matches('v').split(&['-', ':'][..]).next().unwrap_or("");
    let mut parts = core.split('.').filter_map(|p| p.parse::<u64>().ok());
    (
        parts.next().unwrap_or(0),
        parts.next().unwrap_or(0),
        parts.next().unwrap_or(0),
    )
}

#[tauri::command]
async fn check_gallerydl_update(app: AppHandle) -> Value {
    let current = match get_gallerydl_version(app).get("version").and_then(|v| v.as_str()) {
        Some(v) => v.to_string(),
        None => "unknown".to_string(),
    };
    let res = tauri::async_runtime::spawn_blocking(move || {
        let client = reqwest::blocking::Client::builder().user_agent("Rivulet-App").build().ok()?;
        let rel: Value = client.get("https://api.github.com/repos/mikf/gallery-dl/releases/latest").send().ok()?.json().ok()?;
        let tag = rel.get("tag_name").and_then(|v| v.as_str())?.to_string();
        let exe_url = rel.get("assets")
            .and_then(|a| a.as_array())
            .and_then(|arr| arr.iter().find_map(|item| {
                let name = item.get("name")?.as_str()?.to_lowercase();
                if name.ends_with(".exe") {
                    item.get("browser_download_url")?.as_str().map(|s| s.to_string())
                } else {
                    None
                }
            }));
        Some((tag, exe_url))
    }).await.ok().flatten();

    match res {
        Some((tag, Some(exe_url))) => {
            let is_newer = parse_semver_tuple(&tag) > parse_semver_tuple(&current);
            json!({
                "success": true,
                "data": {
                    "updateAvailable": is_newer,
                    "currentVersion": current,
                    "latestVersion": tag,
                    "downloadUrl": exe_url
                }
            })
        }
        Some((tag, None)) => json!({
            "success": true,
            "data": {
                "updateAvailable": false,
                "currentVersion": current,
                "latestVersion": tag,
                "downloadUrl": Value::Null
            }
        }),
        None => json!({ "success": false, "error": "Could not check GitHub for updates." }),
    }
}

#[tauri::command]
async fn perform_gallerydl_update(app: AppHandle, download_url: String) -> Value {
    let bin = bin_path(&app, "gallery-dl.exe");
    let res = tauri::async_runtime::spawn_blocking(move || {
        let client = reqwest::blocking::Client::builder().user_agent("Rivulet-App").build().map_err(|e| e.to_string())?;
        let resp = client.get(&download_url).send().map_err(|e| e.to_string())?;
        if !resp.status().is_success() {
            return Err(format!("Download failed (HTTP {})", resp.status()));
        }
        let bytes = resp.bytes().map_err(|e| e.to_string())?;
        if bytes.len() < 100_000 || !bytes.starts_with(b"MZ") {
            return Err("Downloaded file was not a valid Windows executable".into());
        }
        if let Some(parent) = bin.parent() {
            let _ = fs::create_dir_all(parent);
        }
        fs::write(&bin, &bytes).map_err(|e| e.to_string())?;
        Ok::<(), String>(())
    }).await;

    match res {
        Ok(Ok(())) => get_gallerydl_version(app),
        Ok(Err(e)) => json!({ "success": false, "error": e }),
        Err(e) => json!({ "success": false, "error": e.to_string() }),
    }
}

#[tauri::command]
fn select_folder() -> Option<String> {
    rfd::FileDialog::new().pick_folder().map(|p| p.to_string_lossy().to_string())
}

#[tauri::command]
fn select_save_file(default_path: Option<String>) -> Option<String> {
    let mut d = rfd::FileDialog::new();
    if let Some(name) = default_path {
        d = d.set_file_name(&name);
    }
    d.save_file().map(|p| p.to_string_lossy().to_string())
}

#[tauri::command]
fn select_cookies_file() -> Option<String> {
    rfd::FileDialog::new()
        .add_filter("Cookies File", &["txt"])
        .pick_file()
        .map(|p| p.to_string_lossy().to_string())
}

#[tauri::command]
fn select_media_file() -> Option<Value> {
    let path = rfd::FileDialog::new()
        .add_filter("Media Files", &["mp4", "mkv", "webm", "mov", "avi", "mp3", "m4a", "wav", "flac", "ogg"])
        .pick_file()?;
    Some(json!({ "filePath": path.to_string_lossy().to_string(), "duration": 0 }))
}

#[tauri::command]
fn select_multiple_files() -> Vec<String> {
    rfd::FileDialog::new()
        .pick_files()
        .unwrap_or_default()
        .into_iter()
        .map(|p| p.to_string_lossy().to_string())
        .collect()
}

#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct ImgOpts {
    input_path: String,
    output_format: Option<String>,
    quality: Option<u32>,
    max_width: Option<u32>,
    output_dir: Option<String>,
}

fn short_ffmpeg_err(stderr: &str, fallback: &str) -> String {
    let lines: Vec<&str> = stderr
        .lines()
        .map(|l| l.trim())
        .filter(|l| {
            !l.is_empty()
                && !l.starts_with("ffmpeg version")
                && !l.starts_with("built with")
                && !l.starts_with("configuration:")
                && !l.starts_with("lib")
        })
        .collect();
    let msg = lines.last().copied().unwrap_or(fallback);
    if msg.len() > 180 {
        format!("{}...", &msg[..177])
    } else {
        msg.to_string()
    }
}

#[tauri::command]
async fn convert_image(app: AppHandle, options: ImgOpts) -> Value {
    let ffmpeg = bin_path(&app, "ffmpeg.exe");
    let inp = PathBuf::from(&options.input_path);
    let stem = inp.file_stem().and_then(|s| s.to_str()).unwrap_or("image");
    let ext = options.output_format.unwrap_or_else(|| "webp".into()).to_lowercase();
    let out_dir = options.output_dir.filter(|s| !s.is_empty()).map(PathBuf::from).unwrap_or_else(|| inp.parent().unwrap_or(Path::new(".")).to_path_buf());
    let out_path = out_dir.join(format!("{}_converted.{}", stem, ext));

    let mut args = vec![
        "-hide_banner".into(),
        "-loglevel".into(),
        "error".into(),
        "-y".into(),
        "-i".into(),
        options.input_path.clone(),
    ];

    let mw = options.max_width.unwrap_or(0);
    if ext == "ico" {
        let cap = if mw > 0 && mw < 256 { mw } else { 256 };
        args.push("-vf".into());
        args.push(format!("scale={}:{}:force_original_aspect_ratio=decrease", cap, cap));
    } else if mw > 0 {
        args.push("-vf".into());
        args.push(format!("scale='min({},iw)':-1", mw));
    }

    let q = options.quality.unwrap_or(85).clamp(1, 100);
    if ext == "webp" {
        args.push("-quality".into());
        args.push(q.to_string());
    } else if ext == "jpg" || ext == "jpeg" {
        let qv = (((100 - q) as f32 / 100.0) * 29.0).round() as u32 + 2;
        args.push("-q:v".into());
        args.push(qv.clamp(2, 31).to_string());
    }
    args.push(out_path.to_string_lossy().to_string());

    let res = tauri::async_runtime::spawn_blocking(move || hidden_cmd(&ffmpeg).args(&args).output()).await;
    match res {
        Ok(Ok(o)) if o.status.success() => json!({ "success": true, "filePath": out_path.to_string_lossy().to_string() }),
        Ok(Ok(o)) => json!({ "success": false, "error": short_ffmpeg_err(&String::from_utf8_lossy(&o.stderr), "Image conversion failed") }),
        _ => json!({ "success": false, "error": "Image conversion failed" }),
    }
}

#[tauri::command]
fn read_clipboard() -> String {
    arboard::Clipboard::new().ok().and_then(|mut c| c.get_text().ok()).unwrap_or_default()
}

#[tauri::command]
fn open_path(file_path: String) {
    #[cfg(windows)]
    {
        if Path::new(&file_path).exists() {
            let _ = Command::new("explorer").arg(&file_path).spawn();
        }
    }
}

#[tauri::command]
fn show_item_in_folder(file_path: String) -> Value {
    let p = Path::new(&file_path);
    if p.exists() {
        #[cfg(windows)]
        let _ = Command::new("explorer").args(["/select,", &file_path]).spawn();
        return json!({ "success": true, "exact": true });
    }
    let mut fallback = p.parent();
    while let Some(dir) = fallback {
        if dir.exists() {
            #[cfg(windows)]
            let _ = Command::new("explorer").arg(dir).spawn();
            return json!({ "success": true, "exact": false });
        }
        fallback = dir.parent();
    }
    let dl = get_downloads_dir();
    #[cfg(windows)]
    let _ = Command::new("explorer").arg(&dl).spawn();
    json!({ "success": true, "exact": false })
}

#[tauri::command]
fn open_external(url: String) {
    let clean = url.trim();
    if !(clean.starts_with("https://") || clean.starts_with("http://"))
        || clean.chars().any(|c| c.is_control() || c == '"')
    {
        return;
    }
    #[cfg(windows)]
    let _ = Command::new("rundll32")
        .args(["url.dll,FileProtocolHandler", clean])
        .creation_flags(CREATE_NO_WINDOW)
        .spawn();
}

#[tauri::command]
fn read_file_bytes(path: String) -> Result<Vec<u8>, String> {
    fs::read(&path).map_err(|e| e.to_string())
}

#[tauri::command]
fn write_file_bytes(path: String, bytes: Vec<u8>) -> Result<bool, String> {
    fs::write(&path, &bytes).map_err(|e| e.to_string())?;
    Ok(true)
}

fn resolve_login_url(input: &str) -> String {
    let u = input.to_lowercase();
    if u.contains("instagram.com") { return "https://www.instagram.com/accounts/login/".into(); }
    if u.contains("x.com") || u.contains("twitter.com") { return "https://x.com/i/flow/login".into(); }
    if u.contains("youtube.com") || u.contains("youtu.be") { return "https://accounts.google.com/ServiceLogin?service=youtube".into(); }
    if u.contains("tiktok.com") { return "https://www.tiktok.com/login".into(); }
    if u.contains("reddit.com") { return "https://www.reddit.com/login/".into(); }
    if u.starts_with("http") { return input.to_string(); }
    "https://www.instagram.com/accounts/login/".into()
}

#[tauri::command]
async fn open_auth_window(app: AppHandle, url: String) -> Value {
    let login_url = resolve_login_url(&url);
    let parsed: tauri::Url = match login_url.parse() {
        Ok(u) => u,
        Err(e) => return json!({ "success": false, "error": e.to_string() }),
    };
    let (tx, rx) = std::sync::mpsc::channel();
    let app_clone = app.clone();
    let label = format!("auth-{}", std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis()).unwrap_or(1));

    let web_data = app.path().app_data_dir().unwrap_or_else(|_| PathBuf::from(".")).join("auth-webview");
    let _ = fs::create_dir_all(&web_data);
    let builder = tauri::WebviewWindowBuilder::new(&app, &label, tauri::WebviewUrl::External(parsed))
        .title("Rivulet — Sign in, then close this window")
        .data_directory(web_data)
        .inner_size(980.0, 720.0)
        .center();

    match builder.build() {
        Ok(win) => {
            let win_clone = win.clone();
            let parsed_for_cookies = login_url.parse::<tauri::Url>().ok();
            win.on_window_event(move |event| {
                if let tauri::WindowEvent::CloseRequested { .. } = event {
                    let mut lines = vec!["# Netscape HTTP Cookie File".to_string(), "# Exported by Rivulet".to_string(), "".to_string()];
                    let mut count = 0usize;
                    let _ = &parsed_for_cookies;
                    if let Ok(cookies) = win_clone.cookies() {
                        for c in cookies {
                            count += 1;
                            let domain = c.domain().unwrap_or("");
                            let dom = if domain.starts_with('.') { domain.to_string() } else { format!(".{}", domain) };
                            let path = c.path().unwrap_or("/");
                            let secure = if c.secure().unwrap_or(false) { "TRUE" } else { "FALSE" };
                            let exp = c.expires().and_then(|e| e.datetime()).map(|dt| dt.unix_timestamp()).unwrap_or(1893456000);
                            lines.push(format!("{}\tTRUE\t{}\t{}\t{}\t{}\t{}", dom, path, secure, exp, c.name(), c.value()));
                        }
                    }
                    let dir = app_clone.path().app_data_dir().unwrap_or_else(|_| PathBuf::from("."));
                    let _ = fs::create_dir_all(&dir);
                    let out = dir.join("rivulet-cookies.txt");
                    let _ = fs::write(&out, lines.join("\n"));
                    let _ = tx.send(json!({ "success": true, "filePath": out.to_string_lossy().to_string(), "count": count }));
                }
            });
            let _ = win.set_focus();
            tauri::async_runtime::spawn_blocking(move || rx.recv().unwrap_or_else(|_| json!({ "success": false })))
                .await
                .unwrap_or_else(|_| json!({ "success": false }))
        }
        Err(e) => json!({ "success": false, "error": e.to_string() }),
    }
}

#[tauri::command]
async fn run_ocr(image_path: String) -> Value {
    if !Path::new(&image_path).exists() {
        return json!({ "success": false, "error": "Image file not found." });
    }
    if image_path.to_lowercase().ends_with(".pdf") {
        return json!({ "success": false, "error": "Scan OCR currently supports images (PNG, JPG, WebP, BMP) — not PDFs." });
    }
    let ps_script = format!(
        "$ErrorActionPreference='Stop';         Add-Type -AssemblyName System.Runtime.WindowsRuntime;         $null = [Windows.Storage.StorageFile,Windows.Storage,ContentType=WindowsRuntime];         $null = [Windows.Graphics.Imaging.BitmapDecoder,Windows.Graphics.Imaging,ContentType=WindowsRuntime];         $null = [Windows.Media.Ocr.OcrEngine,Windows.Media.Ocr,ContentType=WindowsRuntime];         function Await($op, $type) {{             $m = [System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {{ $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.IsGenericMethod }} | Select-Object -First 1;             $task = $m.MakeGenericMethod($type).Invoke($null, @($op));             $task.Wait(); return $task.Result         }};         $file = Await ([Windows.Storage.StorageFile]::GetFileFromPathAsync('{}')) ([Windows.Storage.StorageFile]);         $stream = Await ($file.OpenAsync([Windows.Storage.FileAccessMode]::Read)) ([Windows.Storage.Streams.IRandomAccessStream]);         $decoder = Await ([Windows.Graphics.Imaging.BitmapDecoder]::CreateAsync($stream)) ([Windows.Graphics.Imaging.BitmapDecoder]);         $bmp = Await ($decoder.GetSoftwareBitmapAsync()) ([Windows.Graphics.Imaging.SoftwareBitmap]);         $engine = [Windows.Media.Ocr.OcrEngine]::TryCreateFromUserProfileLanguages();         $res = Await ($engine.RecognizeAsync($bmp)) ([Windows.Media.Ocr.OcrResult]);         Write-Output $res.Text",
        image_path.replace('\'', "''")
    );

    let out = tauri::async_runtime::spawn_blocking(move || {
        let mut cmd = Command::new("powershell");
        #[cfg(windows)]
        cmd.creation_flags(CREATE_NO_WINDOW);
        cmd.args(["-NoProfile", "-NonInteractive", "-Command", &ps_script]).output()
    }).await;

    match out {
        Ok(Ok(o)) if o.status.success() => {
            let text = String::from_utf8_lossy(&o.stdout).trim().to_string();
            json!({ "success": true, "text": text })
        }
        Ok(Ok(o)) => json!({ "success": false, "error": String::from_utf8_lossy(&o.stderr).trim() }),
        _ => json!({ "success": false, "error": "Windows OCR failed." }),
    }
}

fn detect_ai_metadata(path: &PathBuf) -> Vec<String> {
    let mut found = Vec::new();
    let Ok(bytes) = std::fs::read(path) else { return found; };
    let slice = if bytes.len() > 512 * 1024 { &bytes[..512 * 1024] } else { &bytes[..] };
    let text = String::from_utf8_lossy(slice);
    let lower = text.to_lowercase();

    if lower.contains("c2pa") || lower.contains("jumb") || lower.contains("content credentials") {
        found.push("C2PA Content Credentials".to_string());
    }
    if text.contains("Negative prompt:") && (text.contains("Steps:") || text.contains("Sampler:")) {
        found.push("Stable Diffusion / A1111".to_string());
    }
    if lower.contains("comfyui") || (lower.contains("\"class_type\"") && lower.contains("\"inputs\"")) {
        found.push("ComfyUI Workflow".to_string());
    }
    if lower.contains("midjourney") {
        found.push("Midjourney".to_string());
    }
    if lower.contains("dall-e") || lower.contains("dall·e") {
        found.push("DALL-E".to_string());
    }
    if lower.contains("firefly") {
        found.push("Adobe Firefly".to_string());
    }
    if lower.contains("novelai") {
        found.push("NovelAI".to_string());
    }
    found
}

#[tauri::command]
async fn read_exif(app: AppHandle, input_path: String) -> Value {
    let inp = PathBuf::from(&input_path);
    if !inp.exists() {
        return json!({ "success": false, "error": "Input file not found." });
    }
    let ai_tags = detect_ai_metadata(&inp);
    let ext = inp.extension().and_then(|s| s.to_str()).unwrap_or("").to_lowercase();
    let is_image = matches!(ext.as_str(), "jpg" | "jpeg" | "png" | "tiff" | "tif" | "bmp" | "gif");

    if is_image {
        #[cfg(windows)]
        {
            let path_str = input_path.clone();
            let res = tauri::async_runtime::spawn_blocking(move || {
                let ps = format!(
                    "Add-Type -AssemblyName System.Drawing; $img = [System.Drawing.Image]::FromFile('{}'); $map = @{{}}; foreach ($p in $img.PropertyItems) {{ $name = switch ($p.Id) {{ 0x010F {{'Camera Make'}} 0x0110 {{'Camera Model'}} 0x0131 {{'Software'}} 0x0132 {{'Date Taken'}} 0x9003 {{'Original Date'}} 0x013B {{'Artist'}} 0x8298 {{'Copyright'}} 0x9286 {{'User Comment'}} 0x0002 {{'GPS Latitude'}} 0x0004 {{'GPS Longitude'}} default {{ \"Tag 0x{{0:X4}}\" -f $p.Id }} }}; $val = if ($p.Type -eq 2) {{ [System.Text.Encoding]::UTF8.GetString($p.Value).Trim([char]0).Trim() }} else {{ \"$($p.Len) bytes\" }}; if ($val) {{ $map[$name] = $val }} }}; $img.Dispose(); $map | ConvertTo-Json -Compress",
                    path_str.replace('\'', "''")
                );
                let mut cmd = Command::new("powershell");
                cmd.args(["-NoProfile", "-NonInteractive", "-Command", &ps]);
                #[cfg(windows)]
                cmd.creation_flags(0x08000000);
                cmd.output()
            }).await;
            if let Ok(Ok(o)) = res {
                if o.status.success() {
                    let text = String::from_utf8_lossy(&o.stdout).trim().to_string();
                    if !text.is_empty() && text != "null" {
                        if let Ok(tags) = serde_json::from_str::<Value>(&text) {
                            if tags.is_object() {
                                return json!({ "success": true, "tags": tags, "aiTags": ai_tags });
                            }
                        }
                    }
                }
            }
        }
    }

    let ffprobe = bin_path(&app, "ffprobe.exe");
    let args = vec![
        "-v".into(), "quiet".into(),
        "-print_format".into(), "json".into(),
        "-show_format".into(),
        "-show_streams".into(),
        input_path,
    ];
    let res = tauri::async_runtime::spawn_blocking(move || hidden_cmd(&ffprobe).args(&args).output()).await;
    match res {
        Ok(Ok(o)) if o.status.success() => {
            let parsed: Value = serde_json::from_slice(&o.stdout).unwrap_or(json!({}));
            let mut tags = serde_json::Map::new();
            if let Some(fmt_tags) = parsed.pointer("/format/tags").and_then(|v| v.as_object()) {
                for (k, v) in fmt_tags {
                    tags.insert(k.clone(), v.clone());
                }
            }
            if let Some(streams) = parsed.pointer("/streams").and_then(|v| v.as_array()) {
                for s in streams {
                    if let Some(st_tags) = s.get("tags").and_then(|v| v.as_object()) {
                        for (k, v) in st_tags {
                            tags.entry(k.clone()).or_insert_with(|| v.clone());
                        }
                    }
                }
            }
            json!({ "success": true, "tags": tags })
        }
        _ => json!({ "success": false, "tags": {} }),
    }
}

#[tauri::command]
async fn scrub_exif(app: AppHandle, input_path: String, output_dir: Option<String>) -> Value {
    let inp = PathBuf::from(&input_path);
    if !inp.exists() {
        return json!({ "success": false, "error": "Input file not found." });
    }
    let ffmpeg = bin_path(&app, "ffmpeg.exe");
    let stem = inp.file_stem().and_then(|s| s.to_str()).unwrap_or("file");
    let ext = inp.extension().and_then(|s| s.to_str()).unwrap_or("jpg");
    let out_dir = output_dir.filter(|s| !s.is_empty()).map(PathBuf::from).unwrap_or_else(|| inp.parent().unwrap_or(Path::new(".")).to_path_buf());
    let out_path = out_dir.join(format!("{}_clean.{}", stem, ext));

    let args = vec![
        "-hide_banner".into(),
        "-loglevel".into(),
        "error".into(),
        "-y".into(),
        "-i".into(), input_path.clone(),
        "-map_metadata".into(), "-1".into(),
        "-c".into(), "copy".into(),
        out_path.to_string_lossy().to_string(),
    ];
    let res = tauri::async_runtime::spawn_blocking(move || hidden_cmd(&ffmpeg).args(&args).output()).await;
    match res {
        Ok(Ok(o)) if o.status.success() => json!({ "success": true, "filePath": out_path.to_string_lossy().to_string() }),
        Ok(Ok(o)) => json!({ "success": false, "error": short_ffmpeg_err(&String::from_utf8_lossy(&o.stderr), "Failed to scrub metadata.") }),
        _ => json!({ "success": false, "error": "Failed to scrub metadata." }),
    }
}

#[tauri::command]
fn get_context_menu_status() -> bool {
    #[cfg(windows)]
    {
        let mut cmd = Command::new("reg");
        cmd.creation_flags(CREATE_NO_WINDOW);
        cmd.args(["query", r"HKCU\Software\Classes\*\shell\Rivulet"])
            .output()
            .map(|o| o.status.success())
            .unwrap_or(false)
    }
    #[cfg(not(windows))]
    false
}

#[tauri::command]
fn set_context_menu(enabled: bool) -> bool {
    #[cfg(windows)]
    {
        if enabled {
            if let Ok(exe) = std::env::current_exe() {
                let exe_str = exe.to_string_lossy().to_string();
                let mut c1 = Command::new("reg");
                c1.creation_flags(CREATE_NO_WINDOW);
                let _ = c1.args(["add", r"HKCU\Software\Classes\*\shell\Rivulet", "/ve", "/d", "Send to Rivulet", "/f"]).output();
                let mut c2 = Command::new("reg");
                c2.creation_flags(CREATE_NO_WINDOW);
                let _ = c2.args(["add", r"HKCU\Software\Classes\*\shell\Rivulet", "/v", "Icon", "/d", &exe_str, "/f"]).output();
                let mut c3 = Command::new("reg");
                c3.creation_flags(CREATE_NO_WINDOW);
                let _ = c3.args(["add", r"HKCU\Software\Classes\*\shell\Rivulet\command", "/ve", "/d", &format!("\"{}\" \"%1\"", exe_str), "/f"]).output();
                return true;
            }
            false
        } else {
            let mut c = Command::new("reg");
            c.creation_flags(CREATE_NO_WINDOW);
            let _ = c.args(["delete", r"HKCU\Software\Classes\*\shell\Rivulet", "/f"]).output();
            true
        }
    }
    #[cfg(not(windows))]
    false
}

#[tauri::command]
fn get_launch_file() -> Option<String> {
    std::env::args().skip(1).find(|a| !a.starts_with('-') && Path::new(a).exists())
}

#[tauri::command]
fn set_tray_enabled(state: tauri::State<AppState>, enabled: bool) -> bool {
    state.tray_enabled.store(enabled, Ordering::SeqCst);
    true
}

#[derive(serde::Serialize, Clone)]
#[serde(rename_all = "camelCase")]
struct SystemMemoryInfo {
    used_percent: u32,
    total_mb: u64,
    available_mb: u64,
}

#[cfg(windows)]
fn query_system_memory() -> SystemMemoryInfo {
    #[repr(C)]
    #[allow(non_snake_case)]
    struct MEMORYSTATUSEX {
        dwLength: u32,
        dwMemoryLoad: u32,
        ullTotalPhys: u64,
        ullAvailPhys: u64,
        ullTotalPageFile: u64,
        ullAvailPageFile: u64,
        ullTotalVirtual: u64,
        ullAvailVirtual: u64,
        ullAvailExtendedVirtual: u64,
    }
    extern "system" {
        fn GlobalMemoryStatusEx(lpBuffer: *mut MEMORYSTATUSEX) -> i32;
    }
    let mut mem = MEMORYSTATUSEX {
        dwLength: std::mem::size_of::<MEMORYSTATUSEX>() as u32,
        dwMemoryLoad: 0,
        ullTotalPhys: 0,
        ullAvailPhys: 0,
        ullTotalPageFile: 0,
        ullAvailPageFile: 0,
        ullTotalVirtual: 0,
        ullAvailVirtual: 0,
        ullAvailExtendedVirtual: 0,
    };
    let ok = unsafe { GlobalMemoryStatusEx(&mut mem) };
    if ok != 0 {
        SystemMemoryInfo {
            used_percent: mem.dwMemoryLoad,
            total_mb: mem.ullTotalPhys / (1024 * 1024),
            available_mb: mem.ullAvailPhys / (1024 * 1024),
        }
    } else {
        SystemMemoryInfo { used_percent: 0, total_mb: 0, available_mb: 0 }
    }
}

#[cfg(not(windows))]
fn query_system_memory() -> SystemMemoryInfo {
    SystemMemoryInfo { used_percent: 0, total_mb: 0, available_mb: 0 }
}

#[tauri::command]
fn get_system_memory() -> SystemMemoryInfo {
    query_system_memory()
}

#[tauri::command]
fn set_power_mode(state: tauri::State<AppState>, mode: String) -> bool {
    if let Ok(mut guard) = state.power_mode.lock() {
        *guard = mode;
    }
    true
}

fn show_or_recreate_main_window(app: &tauri::AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_focus();
        return;
    }
    if let Some(cfg) = app.config().app.windows.first() {
        if let Ok(builder) = tauri::WebviewWindowBuilder::from_config(app, cfg) {
            if let Ok(win) = builder.build() {
                let _ = win.show();
                let _ = win.set_focus();
            }
        }
    }
}

#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase")]
struct StudioOpts {
    input_path: String,
    mode: Option<String>,
    output_format: Option<String>,
    target_size_mb: Option<f64>,
    trim_start: Option<String>,
    trim_end: Option<String>,
    trim_silence: Option<bool>,
    output_dir: Option<String>,
    aspect_ratio: Option<String>,
    skip_ranges: Option<Vec<[f64; 2]>>,
    cover_path: Option<String>,
}

fn get_duration_secs(ffmpeg: &Path, input: &str) -> f64 {
    if let Ok(o) = hidden_cmd(ffmpeg).args(["-i", input]).output() {
        let s = String::from_utf8_lossy(&o.stderr);
        if let Some(idx) = s.find("Duration:") {
            let sub = s[idx + 9..].trim();
            let parts: Vec<&str> = sub.split(',').next().unwrap_or("").trim().split(':').collect();
            if parts.len() == 3 {
                let h: f64 = parts[0].parse().unwrap_or(0.0);
                let m: f64 = parts[1].parse().unwrap_or(0.0);
                let sec: f64 = parts[2].parse().unwrap_or(0.0);
                return h * 3600.0 + m * 60.0 + sec;
            }
        }
    }
    0.0
}

#[tauri::command]
async fn run_studio_task(app: AppHandle, state: tauri::State<'_, AppState>, options: StudioOpts) -> Result<Value, String> {
    let ffmpeg = bin_path(&app, "ffmpeg.exe");
    let inp = PathBuf::from(&options.input_path);
    if !inp.exists() {
        return Ok(json!({ "success": false, "error": "Input file does not exist." }));
    }
    if inp.is_dir() {
        return Ok(json!({ "success": false, "error": "Selected path is a folder, not a media file. Pick the audio/video file directly or re-download." }));
    }
    let mode = options.mode.unwrap_or_else(|| "convert".into());
    let inp_ext = inp.extension().and_then(|s| s.to_str()).unwrap_or("mp4").to_lowercase();
    let inp_is_audio = matches!(inp_ext.as_str(), "mp3" | "m4a" | "flac" | "wav" | "opus" | "aac" | "ogg");
    let ext = if mode == "compress" {
        if inp_is_audio { "mp3".into() } else { "mp4".into() }
    } else if mode == "cover-video" {
        "mp4".into()
    } else if mode == "normalize" {
        let requested = options.output_format.unwrap_or_else(|| "same".into());
        if requested == "same" || requested.is_empty() { inp_ext } else { requested }
    } else {
        options.output_format.unwrap_or_else(|| "mp4".into())
    };
    let stem = inp.file_stem().and_then(|s| s.to_str()).unwrap_or("media");
    let out_dir = options.output_dir.filter(|s| !s.is_empty()).map(PathBuf::from).unwrap_or_else(|| inp.parent().unwrap_or(Path::new(".")).to_path_buf());
    let out_path = out_dir.join(format!("{}_{}.{}", stem, mode, ext));

    let total_dur = get_duration_secs(&ffmpeg, &options.input_path);
    let mut args = vec!["-y".into()];
    if mode == "cover-video" {
        let cover = options.cover_path.clone().unwrap_or_default();
        if cover.is_empty() || !PathBuf::from(&cover).exists() {
            return Ok(json!({ "success": false, "error": "Please select a cover image." }));
        }
        args.extend([
            "-loop".into(), "1".into(),
            "-i".into(), cover,
            "-i".into(), options.input_path.clone(),
            "-c:v".into(), "libx264".into(),
            "-tune".into(), "stillimage".into(),
            "-c:a".into(), "aac".into(),
            "-b:a".into(), "192k".into(),
            "-pix_fmt".into(), "yuv420p".into(),
            "-shortest".into(),
        ]);
    } else {
        if let Some(ts) = &options.trim_start { if !ts.is_empty() { args.push("-ss".into()); args.push(ts.clone()); } }
        args.push("-i".into());
        args.push(options.input_path.clone());
        if let Some(te) = &options.trim_end { if !te.is_empty() { args.push("-to".into()); args.push(te.clone()); } }
    }

    if mode == "compress" {
        let mb = options.target_size_mb.unwrap_or(25.0).max(1.0);
        let dur = if total_dur > 0.0 { total_dur } else { 60.0 };
        if inp_is_audio {
            let a_kbps = ((mb * 8192.0) / dur) as i64;
            let clamped_kbps = a_kbps.clamp(64, 320);
            args.extend(["-vn".into(), "-c:a".into(), "libmp3lame".into(), "-b:a".into(), format!("{}k", clamped_kbps)]);
        } else {
            let v_kbps = (((mb * 8192.0) / dur) as i64 - 128).max(150);
            args.extend(["-c:v".into(), "libx264".into(), "-b:v".into(), format!("{}k", v_kbps), "-preset".into(), "fast".into(), "-c:a".into(), "aac".into(), "-b:a".into(), "128k".into()]);
        }
    } else if mode == "cut-sponsors" {
        let ranges = options.skip_ranges.unwrap_or_default();
        if !ranges.is_empty() {
            let expr: Vec<String> = ranges
                .iter()
                .filter(|r| r[1] > r[0])
                .map(|r| format!("between(t\\,{:.3}\\,{:.3})", r[0], r[1]))
                .collect();
            if !expr.is_empty() {
                let joined = expr.join("+");
                let vf = format!("select='not({})',setpts=N/FRAME_RATE/TB", joined);
                let af = format!("aselect='not({})',asetpts=N/SR/TB", joined);
                args.extend([
                    "-vf".into(), vf,
                    "-af".into(), af,
                    "-c:v".into(), "libx264".into(), "-preset".into(), "fast".into(), "-crf".into(), "21".into(),
                    "-c:a".into(), "aac".into(), "-b:a".into(), "192k".into(),
                ]);
            }
        }
    } else if mode == "normalize" {
        let mut af = String::from("loudnorm=I=-16:TP=-1.5:LRA=11");
        if options.trim_silence.unwrap_or(false) {
            af = format!("silenceremove=start_periods=1:start_silence=0.15:start_threshold=-45dB,{}", af);
        }
        let is_video = matches!(ext.as_str(), "mp4" | "mkv" | "webm" | "mov" | "avi");
        if is_video {
            args.extend(["-c:v".into(), "copy".into(), "-af".into(), af, "-c:a".into(), "aac".into(), "-b:a".into(), "192k".into()]);
        } else {
            args.extend(["-vn".into(), "-af".into(), af]);
            if ext == "mp3" { args.extend(["-c:a".into(), "libmp3lame".into(), "-q:a".into(), "0".into()]); }
            else if ext == "flac" { args.extend(["-c:a".into(), "flac".into()]); }
            else if ext == "wav" { args.extend(["-c:a".into(), "pcm_s16le".into()]); }
            else { args.extend(["-c:a".into(), "aac".into(), "-b:a".into(), "192k".into()]); }
        }
    } else if ext == "mp3" {
        args.extend(["-vn".into(), "-c:a".into(), "libmp3lame".into(), "-q:a".into(), "0".into()]);
    } else if ext == "gif" {
        args.extend(["-vf".into(), "fps=15,scale=640:-1:flags=lanczos".into()]);
    } else if ext == "flac" {
        args.extend(["-vn".into(), "-c:a".into(), "flac".into()]);
    } else if ext == "wav" {
        args.extend(["-vn".into(), "-c:a".into(), "pcm_s16le".into()]);
    } else if ext == "mp4" {
        if let Some(ar) = options.aspect_ratio.as_deref() {
            if ar == "9:16" {
                args.extend(["-vf".into(), "crop=min(iw\\,ih*9/16):ih:(iw-min(iw\\,ih*9/16))/2:0,scale=1080:1920:force_original_aspect_ratio=decrease,pad=1080:1920:(ow-iw)/2:(oh-ih)/2".into()]);
            } else if ar == "1:1" {
                args.extend(["-vf".into(), "crop=min(iw\\,ih):min(iw\\,ih):(iw-min(iw\\,ih))/2:(ih-min(iw\\,ih))/2,scale=1080:1080".into()]);
            }
        }
        args.extend(["-c:v".into(), "libx264".into(), "-preset".into(), "fast".into(), "-crf".into(), "22".into(), "-c:a".into(), "aac".into(), "-b:a".into(), "192k".into()]);
    }
    args.push(out_path.to_string_lossy().to_string());

    let media_seq = state.next_id.fetch_add(1, Ordering::SeqCst);
    let task_id = format!("media-{}", media_seq);
    let task_title = format!(
        "{}: {}",
        mode,
        inp.file_name().map(|n| n.to_string_lossy().to_string()).unwrap_or_else(|| "Media".into())
    );
    app.state::<TaskManager>()
        .create(&app, Some(task_id.clone()), TaskKind::Media, task_title);

    let mut cmd = hidden_cmd(&ffmpeg);
    cmd.args(&args).stderr(Stdio::piped());
    let mut child = match cmd.spawn() {
        Ok(c) => c,
        Err(e) => {
            app.state::<TaskManager>().fail(&app, &task_id, e.to_string());
            return Err(e.to_string());
        }
    };
    let stderr = child.stderr.take();
    *state.studio_proc.lock().unwrap() = Some(child);

    let app_clone = app.clone();
    let task_id_clone = task_id.clone();
    let res = tauri::async_runtime::spawn_blocking(move || {
        if let Some(err) = stderr {
            let reader = BufReader::new(err);
            for line in reader.lines().map_while(Result::ok) {
                if let Some(idx) = line.find("time=") {
                    let sub = line[idx + 5..].split_whitespace().next().unwrap_or("");
                    let parts: Vec<&str> = sub.split(':').collect();
                    if parts.len() == 3 && total_dur > 0.0 {
                        let h: f64 = parts[0].parse().unwrap_or(0.0);
                        let m: f64 = parts[1].parse().unwrap_or(0.0);
                        let s: f64 = parts[2].parse().unwrap_or(0.0);
                        let pct = ((h * 3600.0 + m * 60.0 + s) / total_dur * 100.0).clamp(1.0, 99.0);
                        app_clone.state::<TaskManager>().update_progress(
                            &app_clone,
                            &task_id_clone,
                            pct,
                            Some(format!("{}%", pct.round())),
                        );
                        let _ = app_clone.emit("studio:progress", json!({ "percentage": pct }));
                    }
                }
            }
        }
        let st = app_clone.state::<AppState>();
        let mut guard = st.studio_proc.lock().unwrap();
        if let Some(mut c) = guard.take() {
            return c.wait().map(|s| s.success()).unwrap_or(false);
        }
        false
    }).await.unwrap_or(false);

    if res {
        let out_str = out_path.to_string_lossy().to_string();
        app.state::<TaskManager>().complete(&app, &task_id, Some(out_str.clone()), None);
        let _ = app.emit("studio:progress", json!({ "percentage": 100 }));
        Ok(json!({ "success": true, "filePath": out_str, "taskId": task_id }))
    } else {
        app.state::<TaskManager>().fail(&app, &task_id, "FFmpeg processing failed or was cancelled.");
        Ok(json!({ "success": false, "error": "FFmpeg processing failed or was cancelled." }))
    }
}

#[tauri::command]
fn cancel_studio_task(state: tauri::State<AppState>) -> bool {
    if let Some(mut child) = state.studio_proc.lock().unwrap().take() {
        let _ = child.kill();
        return true;
    }
    false
}

#[tauri::command]
fn set_clipboard_watcher(state: tauri::State<AppState>, enabled: bool) -> bool {
    state.clip_enabled.store(enabled, Ordering::SeqCst);
    true
}

#[tauri::command]
async fn webpage_to_pdf(url: String, output_dir: Option<String>) -> Value {
    let clean = url.trim().to_string();
    if !clean.starts_with("http://") && !clean.starts_with("https://") {
        return json!({ "success": false, "error": "Enter a valid http:// or https:// URL" });
    }
    let dir = output_dir
        .filter(|s| !s.trim().is_empty())
        .unwrap_or_else(get_downloads_dir);
    let _ = fs::create_dir_all(&dir);
    let ts = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let out_path = PathBuf::from(&dir).join(format!("webpage_{}.pdf", ts));

    let edge_candidates = [
        r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
        r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    ];
    let browser = match edge_candidates.iter().find(|p| Path::new(p).exists()) {
        Some(p) => PathBuf::from(p),
        None => return json!({ "success": false, "error": "Microsoft Edge or Chrome was not found on this PC." }),
    };

    let out_str = out_path.to_string_lossy().to_string();
    let res = tauri::async_runtime::spawn_blocking(move || {
        hidden_cmd(&browser)
            .args([
                "--headless",
                "--disable-gpu",
                "--no-sandbox",
                &format!("--print-to-pdf={}", out_str),
                &clean,
            ])
            .output()
    })
    .await;

    match res {
        Ok(Ok(o)) if o.status.success() && out_path.exists() => {
            json!({ "success": true, "filePath": out_path.to_string_lossy().to_string() })
        }
        Ok(Ok(o)) => json!({ "success": false, "error": String::from_utf8_lossy(&o.stderr).trim().to_string() }),
        _ => json!({ "success": false, "error": "Failed to render webpage to PDF" }),
    }
}

fn check_browser_cookie_db(browser: &str) -> Value {
    let b = browser.trim().to_lowercase();
    if b.is_empty() || b == "none" {
        return json!({ "name": "none", "installed": false, "readable": false, "locked": false });
    }
    let local = dirs::data_local_dir().unwrap_or_else(|| PathBuf::from("."));
    let roaming = dirs::data_dir().unwrap_or_else(|| PathBuf::from("."));

    let db_path: Option<PathBuf> = match b.as_str() {
        "chrome" => Some(local.join("Google\\Chrome\\User Data\\Default\\Network\\Cookies")),
        "edge" => Some(local.join("Microsoft\\Edge\\User Data\\Default\\Network\\Cookies")),
        "brave" => Some(local.join("BraveSoftware\\Brave-Browser\\User Data\\Default\\Network\\Cookies")),
        "vivaldi" => Some(local.join("Vivaldi\\User Data\\Default\\Network\\Cookies")),
        "helium" => {
            let p1 = local.join("imput\\Helium\\User Data\\Default\\Network\\Cookies");
            let p2 = local.join("Helium\\User Data\\Default\\Network\\Cookies");
            if p1.exists() { Some(p1) } else { Some(p2) }
        }
        "opera" => Some(roaming.join("Opera Software\\Opera Stable\\Network\\Cookies")),
        "zen" => {
            let prof_dir = roaming.join("zen\\Profiles");
            fs::read_dir(&prof_dir).ok().and_then(|entries| {
                entries
                    .filter_map(|e| e.ok().map(|x| x.path()))
                    .find(|p| p.is_dir() && p.join("cookies.sqlite").exists())
                    .map(|p| p.join("cookies.sqlite"))
            })
        }
        "firefox" => {
            let prof_dir = roaming.join("Mozilla\\Firefox\\Profiles");
            fs::read_dir(&prof_dir).ok().and_then(|entries| {
                entries
                    .filter_map(|e| e.ok().map(|x| x.path()))
                    .find(|p| p.is_dir() && p.join("cookies.sqlite").exists())
                    .map(|p| p.join("cookies.sqlite"))
            })
        }
        _ => None,
    };

    match db_path {
        Some(p) if p.exists() => {
            let readable = fs::File::open(&p).is_ok();
            json!({
                "name": b,
                "installed": true,
                "readable": readable,
                "locked": !readable,
            })
        }
        _ => json!({ "name": b, "installed": false, "readable": false, "locked": false }),
    }
}

#[tauri::command]
fn detect_best_browser() -> Value {
    let candidates = ["firefox", "zen", "brave", "helium", "vivaldi", "edge", "chrome", "opera"];
    let mut first_installed: Option<Value> = None;
    for name in candidates {
        let info = check_browser_cookie_db(name);
        let installed = info.get("installed").and_then(|v| v.as_bool()).unwrap_or(false);
        let readable = info.get("readable").and_then(|v| v.as_bool()).unwrap_or(false);
        if installed && readable {
            return info;
        }
        if installed && first_installed.is_none() {
            first_installed = Some(info);
        }
    }
    first_installed.unwrap_or_else(|| json!({ "name": "none", "installed": false, "readable": false, "locked": false }))
}

#[tauri::command]
fn list_system_fonts() -> Value {
    #[cfg(windows)]
    {
        let ps = "Add-Type -AssemblyName System.Drawing; (New-Object System.Drawing.Text.InstalledFontCollection).Families | ForEach-Object { $_.Name } | Sort-Object -Unique | ConvertTo-Json -Compress";
        let mut cmd = Command::new("powershell");
        cmd.args(["-NoProfile", "-NonInteractive", "-Command", ps]);
        cmd.creation_flags(0x08000000);
        if let Ok(o) = cmd.output() {
            if o.status.success() {
                let text = String::from_utf8_lossy(&o.stdout).trim().to_string();
                if let Ok(arr) = serde_json::from_str::<Value>(&text) {
                    if arr.is_array() {
                        return arr;
                    }
                }
            }
        }
    }
    json!([])
}

#[tauri::command]
fn list_installed_browsers() -> Value {
    let candidates = ["firefox", "zen", "brave", "helium", "vivaldi", "edge", "chrome", "opera"];
    let found: Vec<Value> = candidates
        .iter()
        .map(|name| check_browser_cookie_db(name))
        .filter(|info| info.get("installed").and_then(|v| v.as_bool()).unwrap_or(false))
        .collect();
    json!(found)
}

#[tauri::command]
fn rename_or_move_file(src_path: String, dest_path: String) -> Value {
    let src = PathBuf::from(&src_path);
    let dest = PathBuf::from(&dest_path);
    if !src.exists() {
        return json!({ "success": false, "error": "Source file not found" });
    }
    if let Some(parent) = dest.parent() {
        let _ = fs::create_dir_all(parent);
    }
    match fs::rename(&src, &dest) {
        Ok(()) => json!({ "success": true, "filePath": dest.to_string_lossy().to_string() }),
        Err(_) => match fs::copy(&src, &dest) {
            Ok(_) => {
                let _ = fs::remove_file(&src);
                json!({ "success": true, "filePath": dest.to_string_lossy().to_string() })
            }
            Err(e) => json!({ "success": false, "error": e.to_string() }),
        },
    }
}

#[tauri::command]
fn save_text_file(path: String, content: String) -> Value {
    let dest = PathBuf::from(&path);
    if let Some(parent) = dest.parent() {
        let _ = fs::create_dir_all(parent);
    }
    match fs::write(&dest, content) {
        Ok(()) => json!({ "success": true, "filePath": dest.to_string_lossy().to_string() }),
        Err(e) => json!({ "success": false, "error": e.to_string() }),
    }
}

#[tauri::command]
fn get_cookie_sessions(app: AppHandle, cookies_file: Option<String>, cookies_browser: Option<String>) -> Value {
    let default_path = app
        .path()
        .app_data_dir()
        .unwrap_or_else(|_| PathBuf::from("."))
        .join("rivulet-cookies.txt");
    let target = cookies_file
        .filter(|s| !s.trim().is_empty())
        .map(PathBuf::from)
        .unwrap_or(default_path);

    let has_file = target.exists();
    let (instagram, youtube, x, tiktok, reddit) = parse_cookies_file_sessions(&target);

    let browser_info = check_browser_cookie_db(cookies_browser.as_deref().unwrap_or("none"));

    json!({
        "hasFile": has_file,
        "instagram": instagram,
        "youtube": youtube,
        "x": x,
        "tiktok": tiktok,
        "reddit": reddit,
        "browser": browser_info,
    })
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct SyncSubOpts {
    url: String,
    cookies_browser: Option<String>,
    cookies_file: Option<String>,
    limit: Option<u32>,
}

#[tauri::command]
async fn sync_subscription(app: AppHandle, options: SyncSubOpts) -> Result<Value, String> {
    let ytdlp = bin_path(&app, "yt-dlp.exe");
    let clean = options.url.trim().to_string();
    if !clean.starts_with("http://") && !clean.starts_with("https://") {
        return Ok(json!({ "success": false, "error": "Invalid subscription URL" }));
    }
    let limit = options.limit.unwrap_or(10).clamp(1, 50).to_string();
    let mut args = vec![
        "--flat-playlist".into(),
        "--dump-single-json".into(),
        "--no-warnings".into(),
        "--playlist-end".into(),
        limit,
    ];
    if let Some(cf) = &options.cookies_file {
        if !cf.trim().is_empty() && Path::new(cf).exists() {
            args.push("--cookies".into());
            args.push(cf.clone());
        }
    } else if let Some(cb) = &options.cookies_browser {
        if !cb.trim().is_empty() && cb != "none" {
            args.push("--cookies-from-browser".into());
            args.push(cb.clone());
        }
    }
    args.push(clean);

    let out = tauri::async_runtime::spawn_blocking(move || hidden_cmd(&ytdlp).args(&args).output())
        .await
        .map_err(|e| e.to_string())?
        .map_err(|e| e.to_string())?;

    if !out.status.success() {
        let err = String::from_utf8_lossy(&out.stderr).trim().to_string();
        return Ok(json!({ "success": false, "error": if err.is_empty() { "Failed to fetch channel/playlist".into() } else { err } }));
    }

    let raw = String::from_utf8_lossy(&out.stdout);
    let parsed: Value = serde_json::from_str(&raw).unwrap_or(Value::Null);
    let title = parsed.get("title").and_then(|v| v.as_str()).unwrap_or("Channel / Playlist").to_string();
    let entries = parsed.get("entries").and_then(|v| v.as_array()).cloned().unwrap_or_default();
    let mut items = Vec::new();
    for e in entries {
        let id = e.get("id").and_then(|v| v.as_str()).unwrap_or("").to_string();
        let item_url = e.get("url").and_then(|v| v.as_str())
            .or_else(|| e.get("webpage_url").and_then(|v| v.as_str()))
            .map(|s| if s.starts_with("http") { s.to_string() } else if !id.is_empty() { format!("https://www.youtube.com/watch?v={}", id) } else { String::new() })
            .unwrap_or_default();
        if item_url.is_empty() { continue; }
        let item_title = e.get("title").and_then(|v| v.as_str()).unwrap_or("Untitled").to_string();
        let thumb = e.get("thumbnails").and_then(|t| t.as_array()).and_then(|a| a.last()).and_then(|x| x.get("url")).and_then(|u| u.as_str()).unwrap_or("").to_string();
        items.push(json!({ "id": id, "url": item_url, "title": item_title, "thumbnail": thumb }));
    }
    Ok(json!({ "success": true, "channelTitle": title, "items": items }))
}

#[tauri::command]
fn start_phone_drop(state: tauri::State<PhoneDropManager>, paths: Vec<String>) -> Value {
    match state.start(paths) {
        Ok(info) => json!({ "success": true, "info": info }),
        Err(e) => json!({ "success": false, "error": e }),
    }
}

#[tauri::command]
fn stop_phone_drop(state: tauri::State<PhoneDropManager>) -> bool {
    state.stop();
    true
}

#[tauri::command]
fn save_frame_grab(app: AppHandle, file_path: String, bytes: Vec<u8>, timestamp_secs: f64) -> Value {
    let inp = PathBuf::from(&file_path);
    let stem = inp.file_stem().and_then(|s| s.to_str()).unwrap_or("frame");
    let out_dir = inp
        .parent()
        .filter(|p| p.exists())
        .map(|p| p.to_path_buf())
        .or_else(|| app.path().download_dir().ok())
        .unwrap_or_else(|| PathBuf::from("."));
    let ts_label = format!("{:.2}", timestamp_secs).replace('.', "_");
    let out_path = out_dir.join(format!("{}_frame_{}s.png", stem, ts_label));
    match fs::write(&out_path, &bytes) {
        Ok(_) => json!({ "success": true, "filePath": out_path.to_string_lossy().to_string() }),
        Err(e) => json!({ "success": false, "error": e.to_string() }),
    }
}

#[tauri::command]
fn find_sidecar_subtitles(video_path: String) -> Value {
    let p = PathBuf::from(&video_path);
    let parent = match p.parent() {
        Some(dir) => dir,
        None => return json!({ "success": false }),
    };
    let stem = match p.file_stem().and_then(|s| s.to_str()) {
        Some(s) => s,
        None => return json!({ "success": false }),
    };
    let candidates = [
        format!("{}.srt", stem),
        format!("{}.vtt", stem),
        format!("{}.en.srt", stem),
        format!("{}.en.vtt", stem),
    ];
    for c in candidates {
        let sub_path = parent.join(&c);
        if sub_path.exists() {
            if let Ok(content) = fs::read_to_string(&sub_path) {
                return json!({
                    "success": true,
                    "path": sub_path.to_string_lossy().to_string(),
                    "content": content
                });
            }
        }
    }
    json!({ "success": false })
}

#[tauri::command]
fn read_text_file(path: String) -> Value {
    match fs::read_to_string(&path) {
        Ok(content) => json!({ "success": true, "content": content, "path": path }),
        Err(e) => json!({ "success": false, "error": e.to_string() }),
    }
}

#[tauri::command]
async fn fetch_sponsorblock(video_id: String) -> Value {
    let clean = video_id.trim();
    if clean.is_empty() {
        return json!({ "success": false, "error": "Missing YouTube video ID" });
    }
    let url = format!(
        "https://sponsor.ajay.app/api/skipSegments?videoID={}&categories=[\"sponsor\",\"intro\",\"outro\",\"selfpromo\",\"interaction\",\"music_offtopic\"]",
        clean
    );
    let client = reqwest::Client::new();
    match client.get(&url).send().await {
        Ok(resp) => {
            if resp.status().as_u16() == 404 {
                return json!({ "success": true, "segments": [] });
            }
            if !resp.status().is_success() {
                return json!({ "success": false, "error": format!("SponsorBlock HTTP {}", resp.status()) });
            }
            match resp.json::<Value>().await {
                Ok(v) => json!({ "success": true, "segments": v }),
                Err(e) => json!({ "success": false, "error": e.to_string() }),
            }
        }
        Err(e) => json!({ "success": false, "error": e.to_string() }),
    }
}

#[tauri::command]
fn check_files_exist(paths: Vec<String>) -> Value {
    let mut map = serde_json::Map::new();
    for p in paths {
        let exists = !p.is_empty() && Path::new(&p).exists();
        map.insert(p, Value::Bool(exists));
    }
    Value::Object(map)
}

#[tauri::command]
fn get_file_sizes(paths: Vec<String>) -> Value {
    let mut map = serde_json::Map::new();
    for p in paths {
        let size = fs::metadata(&p).map(|m| m.len()).unwrap_or(0);
        map.insert(p, json!(size));
    }
    Value::Object(map)
}

#[tauri::command]
fn delete_local_files(paths: Vec<String>) -> Value {
    let mut deleted = 0usize;
    let mut failed = 0usize;
    for p in paths {
        let path = Path::new(&p);
        if path.exists() && path.is_file() {
            if fs::remove_file(path).is_ok() {
                deleted += 1;
            } else {
                failed += 1;
            }
        }
    }
    json!({ "success": true, "deleted": deleted, "failed": failed })
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let clip_flag = Arc::new(AtomicBool::new(true));
    let tray_flag = Arc::new(AtomicBool::new(false));
    let power_flag = Arc::new(Mutex::new("auto".to_string()));
    let state = AppState {
        procs: Mutex::new(HashMap::new()),
        studio_proc: Mutex::new(None),
        next_id: AtomicU64::new(0),
        store_lock: Mutex::new(()),
        clip_enabled: clip_flag.clone(),
        tray_enabled: tray_flag.clone(),
        power_mode: power_flag.clone(),
    };

    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, args, _cwd| {
            show_or_recreate_main_window(app);
            if let Some(file_arg) = args.iter().skip(1).find(|a| !a.starts_with('-') && Path::new(a).exists()) {
                let _ = app.emit("app:open-file", file_arg.clone());
            }
        }))
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            Some(vec!["--minimized"]),
        ))
        .plugin(tauri_plugin_notification::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .manage(state)
        .manage(PhoneDropManager::new())
        .on_window_event(|window, event| {
            if window.label() == "main" {
                let state = window.state::<AppState>();
                if !state.tray_enabled.load(Ordering::SeqCst) {
                    return;
                }
                let mode = state.power_mode.lock().map(|g| g.clone()).unwrap_or_else(|_| "auto".to_string());
                let should_unload = mode != "performance";

                match event {
                    tauri::WindowEvent::CloseRequested { api, .. } => {
                        if should_unload {
                            api.prevent_close();
                            let _ = window.destroy();
                        } else {
                            api.prevent_close();
                            let _ = window.hide();
                        }
                    }
                    _ => {}
                }
            }
        })
        .setup(move |app| {
            let handle = app.handle().clone();
            app.manage(TaskManager::load(&handle));
            let saved = load_store(&handle);
            let initial_clip = saved.get("clipboardWatcher").and_then(|v| v.as_bool()).unwrap_or(true);
            let initial_tray = saved.get("minimizeToTray").and_then(|v| v.as_bool()).unwrap_or(false);
            clip_flag.store(initial_clip, Ordering::SeqCst);
            tray_flag.store(initial_tray, Ordering::SeqCst);

            if initial_tray && std::env::args().any(|a| a == "--minimized") {
                if let Some(win) = app.get_webview_window("main") {
                    let _ = win.hide();
                }
            }

            let show_item = MenuItem::with_id(app, "show", "Show / Hide Rivulet", true, None::<&str>)?;
            let paste_item = MenuItem::with_id(app, "paste", "Paste && Fetch URL", true, None::<&str>)?;
            let downloads_item = MenuItem::with_id(app, "downloads", "Open Downloads Folder", true, None::<&str>)?;
            let sep_item = PredefinedMenuItem::separator(app)?;
            let quit_item = MenuItem::with_id(app, "quit", "Quit Rivulet", true, None::<&str>)?;
            let tray_menu = Menu::with_items(app, &[&show_item, &paste_item, &downloads_item, &sep_item, &quit_item])?;

            let mut tray_builder = TrayIconBuilder::with_id("rivulet-tray")
                .menu(&tray_menu)
                .tooltip("Rivulet — All-in-One Utility")
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => {
                        if let Some(win) = app.get_webview_window("main") {
                            let visible = win.is_visible().unwrap_or(true);
                            let minimized = win.is_minimized().unwrap_or(false);
                            if visible && !minimized {
                                let _ = win.hide();
                            } else {
                                let _ = win.unminimize();
                                let _ = win.show();
                                let _ = win.set_focus();
                            }
                        } else {
                            show_or_recreate_main_window(app);
                        }
                    }
                    "paste" => {
                        show_or_recreate_main_window(app);
                        let _ = app.emit("tray:paste", ());
                    }
                    "downloads" => {
                        let saved = load_store(app);
                        let dir = saved.get("downloadFolder").and_then(|v| v.as_str()).map(PathBuf::from)
                            .unwrap_or_else(|| PathBuf::from(get_downloads_dir()));
                        let _ = Command::new("explorer").arg(dir).spawn();
                    }
                    "quit" => {
                        app.state::<AppState>().tray_enabled.store(false, Ordering::SeqCst);
                        app.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    let should_open = matches!(
                        event,
                        TrayIconEvent::Click {
                            button: MouseButton::Left,
                            button_state: MouseButtonState::Up,
                            ..
                        } | TrayIconEvent::DoubleClick {
                            button: MouseButton::Left,
                            ..
                        }
                    );
                    if should_open {
                        show_or_recreate_main_window(tray.app_handle());
                    }
                });

            if let Some(icon) = app.default_window_icon().cloned() {
                tray_builder = tray_builder.icon(icon);
            }
            let _ = tray_builder.build(app)?;

            let flag = clip_flag.clone();
            std::thread::spawn(move || {
                let mut last_clip = String::new();
                loop {
                    std::thread::sleep(std::time::Duration::from_millis(1500));
                    if !flag.load(Ordering::SeqCst) {
                        continue;
                    }
                    if let Ok(mut cb) = arboard::Clipboard::new() {
                        if let Ok(txt) = cb.get_text() {
                            let clean = txt.trim().to_string();
                            if !clean.is_empty()
                                && clean != last_clip
                                && (clean.starts_with("http://")
                                    || clean.starts_with("https://")
                                    || clean.starts_with("magnet:?"))
                            {
                                last_clip = clean.clone();
                                let _ = handle.emit("clipboard:url", clean);
                            }
                        }
                    }
                }
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            store_get,
            store_get_all,
            store_set,
            get_app_version,
            get_build_info,
            list_tasks,
            cancel_task,
            clear_finished_tasks,
            get_downloads_dir,
            get_engine_status,
            fetch_metadata,
            start_download,
            cancel_download,
            get_ytdlp_version,
            check_ytdlp_update,
            perform_ytdlp_update,
            get_gallerydl_version,
            check_gallerydl_update,
            perform_gallerydl_update,
            select_folder,
            select_save_file,
            select_cookies_file,
            select_media_file,
            select_multiple_files,
            convert_image,
            read_clipboard,
            open_path,
            show_item_in_folder,
            open_external,
            read_file_bytes,
            write_file_bytes,
            run_studio_task,
            cancel_studio_task,
            open_auth_window,
            run_ocr,
            read_exif,
            scrub_exif,
            get_context_menu_status,
            set_context_menu,
            get_launch_file,
            set_tray_enabled,
            get_system_memory,
            set_power_mode,
            set_clipboard_watcher,
            get_cookie_sessions,
            detect_best_browser,
            list_installed_browsers,
            list_system_fonts,
            rename_or_move_file,
            save_text_file,
            webpage_to_pdf,
            sync_subscription,
            start_phone_drop,
            stop_phone_drop,
            save_frame_grab,
            find_sidecar_subtitles,
            read_text_file,
            fetch_sponsorblock,
            check_files_exist,
            get_file_sizes,
            delete_local_files,
        ])
        .build(tauri::generate_context!())
        .expect("error while building Rivulet Tauri application")
        .run(|app_handle, event| {
            if let tauri::RunEvent::ExitRequested { api, .. } = event {
                if app_handle.state::<AppState>().tray_enabled.load(Ordering::SeqCst) {
                    api.prevent_exit();
                }
            }
        });
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn temp_file(name: &str, contents: &[u8]) -> PathBuf {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(0);
        let path = std::env::temp_dir().join(format!("rivulet_test_{}_{}", nanos, name));
        let mut f = fs::File::create(&path).expect("create temp file");
        f.write_all(contents).expect("write temp file");
        path
    }

    #[test]
    fn parse_semver_tuple_handles_prefixes_and_suffixes() {
        assert_eq!(parse_semver_tuple("v2.3.0"), (2, 3, 0));
        assert_eq!(parse_semver_tuple("1.14.2-beta.1"), (1, 14, 2));
        assert_eq!(parse_semver_tuple("2026.12.11:tag"), (2026, 12, 11));
        assert_eq!(parse_semver_tuple("3.4"), (3, 4, 0));
        assert_eq!(parse_semver_tuple("invalid"), (0, 0, 0));
    }

    #[test]
    fn is_cookie_lock_matches_known_errors_case_insensitively() {
        assert!(is_cookie_lock("ERROR: Could not copy Chrome cookie database"));
        assert!(is_cookie_lock("DPAPI decryption failed"));
        assert!(is_cookie_lock("Failed due to App-Bound encryption"));
        assert!(!is_cookie_lock("HTTP Error 404: Not Found"));
    }

    #[test]
    fn friendly_cookie_msg_capitalizes_browser_or_falls_back() {
        assert!(friendly_cookie_msg("chrome").starts_with("Chrome locked its cookie database"));
        assert!(friendly_cookie_msg("").starts_with("Your browser locked its cookie database"));
        assert!(friendly_cookie_msg("none").starts_with("Your browser locked its cookie database"));
    }

    #[test]
    fn parse_cookies_file_sessions_detects_active_and_ignores_expired() {
        let missing = std::env::temp_dir().join("rivulet_definitely_missing_cookies.txt");
        assert_eq!(
            parse_cookies_file_sessions(&missing),
            (false, false, false, false, false)
        );

        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(0);
        let future = now + 86_400;
        let past = now.saturating_sub(86_400);

        let content = format!(
            "# Netscape HTTP Cookie File\n\
             .instagram.com\tTRUE\t/\tTRUE\t{future}\tsessionid\tabc123\n\
             .youtube.com\tTRUE\t/\tTRUE\t0\tLOGIN_INFO\ttok\n\
             .x.com\tTRUE\t/\tTRUE\t{past}\tauth_token\texpired\n\
             .tiktok.com\tTRUE\t/\tTRUE\t{future}\tsid_tt\t\n\
             .reddit.com\tTRUE\t/\tTRUE\t{future}\treddit_session\tvalid\n"
        );
        let path = temp_file("cookies.txt", content.as_bytes());
        let sessions = parse_cookies_file_sessions(&path);
        let _ = fs::remove_file(&path);

        assert_eq!(sessions, (true, true, false, false, true));
    }

    #[test]
    fn resolve_login_url_maps_known_hosts_and_keeps_custom_http() {
        assert_eq!(
            resolve_login_url("https://www.instagram.com/reel/123"),
            "https://www.instagram.com/accounts/login/"
        );
        assert_eq!(resolve_login_url("https://twitter.com/user"), "https://x.com/i/flow/login");
        assert_eq!(
            resolve_login_url("https://youtu.be/dQw4w9WgXcQ"),
            "https://accounts.google.com/ServiceLogin?service=youtube"
        );
        assert_eq!(resolve_login_url("https://www.tiktok.com/@a"), "https://www.tiktok.com/login");
        assert_eq!(resolve_login_url("https://www.reddit.com/r/rust"), "https://www.reddit.com/login/");
        assert_eq!(resolve_login_url("https://example.com/login"), "https://example.com/login");
        assert_eq!(resolve_login_url("not-a-url"), "https://www.instagram.com/accounts/login/");
    }

    #[test]
    fn detect_ai_metadata_finds_known_markers_and_handles_missing_files() {
        let missing = std::env::temp_dir().join("rivulet_missing_ai_image.png");
        assert!(detect_ai_metadata(&missing).is_empty());

        let clean = temp_file("clean.png", b"plain image bytes with no generator tags");
        assert!(detect_ai_metadata(&clean).is_empty());
        let _ = fs::remove_file(&clean);

        let payload = b"header C2PA manifest Negative prompt: blurry Steps: 20 ComfyUI midjourney";
        let tagged = temp_file("tagged.png", payload);
        let tags = detect_ai_metadata(&tagged);
        let _ = fs::remove_file(&tagged);

        assert!(tags.contains(&"C2PA Content Credentials".to_string()));
        assert!(tags.contains(&"Stable Diffusion / A1111".to_string()));
        assert!(tags.contains(&"ComfyUI Workflow".to_string()));
        assert!(tags.contains(&"Midjourney".to_string()));
    }

    #[test]
    fn short_ffmpeg_err_skips_banner_and_truncates_long_lines() {
        let stderr = "ffmpeg version 7.0\nbuilt with gcc\nconfiguration: --enable\nlibx264\nActual failure line";
        assert_eq!(short_ffmpeg_err(stderr, "fallback"), "Actual failure line");
        assert_eq!(short_ffmpeg_err("ffmpeg version 7.0\n", "fallback"), "fallback");

        let long = "x".repeat(220);
        let shortened = short_ffmpeg_err(&long, "fallback");
        assert_eq!(shortened.len(), 180);
        assert!(shortened.ends_with("..."));
    }
}
