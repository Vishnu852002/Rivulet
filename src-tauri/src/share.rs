use serde::Serialize;
use std::fs::{self, File};
use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream, UdpSocket};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SharedFileEntry {
    pub index: usize,
    pub name: String,
    pub size: u64,
    #[serde(skip_serializing)]
    pub path: PathBuf,
}

#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PhoneDropInfo {
    pub url: String,
    pub ip: String,
    pub port: u16,
    pub token: String,
    pub files: Vec<SharedFileEntry>,
}

pub struct PhoneDropManager {
    stop_flag: Mutex<Option<Arc<AtomicBool>>>,
    current: Mutex<Option<PhoneDropInfo>>,
}

impl PhoneDropManager {
    pub fn new() -> Self {
        Self {
            stop_flag: Mutex::new(None),
            current: Mutex::new(None),
        }
    }

    pub fn stop(&self) {
        if let Some(flag) = self.stop_flag.lock().unwrap().take() {
            flag.store(true, Ordering::SeqCst);
        }
        *self.current.lock().unwrap() = None;
    }

    pub fn start(&self, file_paths: Vec<String>) -> Result<PhoneDropInfo, String> {
        self.stop();

        let mut entries = Vec::new();
        for (idx, p) in file_paths.into_iter().enumerate() {
            let pb = PathBuf::from(&p);
            if !pb.exists() || !pb.is_file() {
                continue;
            }
            let meta = fs::metadata(&pb).map_err(|e| e.to_string())?;
            let name = pb
                .file_name()
                .and_then(|n| n.to_str())
                .unwrap_or("file")
                .to_string();
            entries.push(SharedFileEntry {
                index: idx,
                name,
                size: meta.len(),
                path: pb,
            });
        }

        if entries.is_empty() {
            return Err("No valid files selected to share.".into());
        }

        let listener = TcpListener::bind("0.0.0.0:0").map_err(|e| e.to_string())?;
        listener.set_nonblocking(true).map_err(|e| e.to_string())?;
        let port = listener.local_addr().map_err(|e| e.to_string())?.port();
        let ip = detect_lan_ip();
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_nanos())
            .unwrap_or(12345);
        let token = format!("{:x}", (nanos & 0xFFFF_FFFF) as u32);
        let url = format!("http://{}:{}/?t={}", ip, port, token);

        let info = PhoneDropInfo {
            url,
            ip,
            port,
            token: token.clone(),
            files: entries.clone(),
        };

        let stop = Arc::new(AtomicBool::new(false));
        *self.stop_flag.lock().unwrap() = Some(stop.clone());
        *self.current.lock().unwrap() = Some(info.clone());

        std::thread::spawn(move || {
            while !stop.load(Ordering::SeqCst) {
                match listener.accept() {
                    Ok((stream, _)) => {
                        let files_clone = entries.clone();
                        let tok_clone = token.clone();
                        std::thread::spawn(move || {
                            handle_client(stream, &files_clone, &tok_clone);
                        });
                    }
                    Err(ref e) if e.kind() == std::io::ErrorKind::WouldBlock => {
                        std::thread::sleep(Duration::from_millis(80));
                    }
                    Err(_) => break,
                }
            }
        });

        Ok(info)
    }
}

fn detect_lan_ip() -> String {
    if let Ok(sock) = UdpSocket::bind("0.0.0.0:0") {
        if sock.connect("8.8.8.8:80").is_ok() {
            if let Ok(addr) = sock.local_addr() {
                return addr.ip().to_string();
            }
        }
    }
    "127.0.0.1".into()
}

fn format_bytes(bytes: u64) -> String {
    if bytes < 1024 {
        return format!("{} B", bytes);
    }
    let kb = bytes as f64 / 1024.0;
    if kb < 1024.0 {
        return format!("{:.1} KB", kb);
    }
    let mb = kb / 1024.0;
    if mb < 1024.0 {
        return format!("{:.1} MB", mb);
    }
    format!("{:.2} GB", mb / 1024.0)
}

fn escape_html(s: &str) -> String {
    s.replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
}

fn handle_client(mut stream: TcpStream, files: &[SharedFileEntry], token: &str) {
    let _ = stream.set_read_timeout(Some(Duration::from_secs(5)));
    let mut buf = [0u8; 4096];
    let n = match stream.read(&mut buf) {
        Ok(n) if n > 0 => n,
        _ => return,
    };
    let req = String::from_utf8_lossy(&buf[..n]);
    let first_line = req.lines().next().unwrap_or("");
    let path = first_line.split_whitespace().nth(1).unwrap_or("/");

    if !path.contains(&format!("t={}", token)) {
        let body = "<h1>403 Forbidden</h1><p>Invalid or expired Rivulet Phone Drop link.</p>";
        let resp = format!(
            "HTTP/1.1 403 Forbidden\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
            body.len(),
            body
        );
        let _ = stream.write_all(resp.as_bytes());
        return;
    }

    if let Some(rest) = path.strip_prefix("/download/") {
        let idx_str = rest.split('?').next().unwrap_or("");
        if let Ok(idx) = idx_str.parse::<usize>() {
            if let Some(entry) = files.iter().find(|f| f.index == idx) {
                if let Ok(mut file) = File::open(&entry.path) {
                    let safe_name = entry.name.replace('"', "_");
                    let header = format!(
                        "HTTP/1.1 200 OK\r\nContent-Type: application/octet-stream\r\nContent-Disposition: attachment; filename=\"{}\"\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                        safe_name, entry.size
                    );
                    if stream.write_all(header.as_bytes()).is_err() {
                        return;
                    }
                    let mut chunk = [0u8; 65536];
                    while let Ok(read_bytes) = file.read(&mut chunk) {
                        if read_bytes == 0 {
                            break;
                        }
                        if stream.write_all(&chunk[..read_bytes]).is_err() {
                            break;
                        }
                    }
                    return;
                }
            }
        }
        let _ = stream.write_all(b"HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\nNot found");
        return;
    }

    let mut rows = String::new();
    for entry in files {
        rows.push_str(&format!(
            r#"<div class="card"><div class="meta"><div class="name">{}</div><div class="size">{}</div></div><a class="btn" href="/download/{}?t={}">Download</a></div>"#,
            escape_html(&entry.name),
            format_bytes(entry.size),
            entry.index,
            token
        ));
    }

    let html = format!(
        r#"<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Rivulet Phone Drop</title>
<style>
  body {{ margin: 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: #0c0d10; color: #f1f5f9; padding: 24px 18px; }}
  .wrap {{ max-width: 460px; margin: 0 auto; }}
  .badge {{ display: inline-block; font-size: 11px; font-weight: 600; letter-spacing: 0.06em; text-transform: uppercase; color: #38bdf8; background: rgba(56,189,248,0.12); border: 1px solid rgba(56,189,248,0.3); padding: 4px 10px; border-radius: 99px; }}
  h1 {{ font-size: 22px; margin: 12px 0 6px; letter-spacing: -0.02em; }}
  p {{ margin: 0 0 20px; color: #94a3b8; font-size: 14px; }}
  .card {{ display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 14px; border-radius: 14px; background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.1); margin-bottom: 10px; }}
  .meta {{ min-width: 0; flex: 1; }}
  .name {{ font-size: 14px; font-weight: 600; word-break: break-word; }}
  .size {{ font-size: 12px; color: #94a3b8; margin-top: 3px; }}
  .btn {{ flex-shrink: 0; text-decoration: none; background: #0ea5e9; color: #fff; font-size: 13px; font-weight: 600; padding: 9px 14px; border-radius: 10px; }}
</style>
</head>
<body>
  <div class="wrap">
    <span class="badge">Rivulet Wi-Fi Drop</span>
    <h1>Ready on your device</h1>
    <p>Tap Download to save directly over your local Wi-Fi.</p>
    {}
  </div>
</body>
</html>"#,
        rows
    );

    let resp = format!(
        "HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
        html.len(),
        html
    );
    let _ = stream.write_all(resp.as_bytes());
}
