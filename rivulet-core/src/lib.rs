use std::path::{Path, PathBuf};
use std::process::Command;

/// Default local bin directory (`%LOCALAPPDATA%\Rivulet\bin` on Windows, `~/.local/share/Rivulet/bin` on Linux).
pub fn default_bin_dir() -> Option<PathBuf> {
    dirs::data_local_dir().map(|d| d.join("Rivulet").join("bin"))
}

/// Resolves external tool binaries (`yt-dlp`, `gallery-dl`, `aria2c`, `ffmpeg`).
#[derive(Debug, Clone, Default)]
pub struct BinResolver {
    /// Optional custom directory to search before falling back to system `PATH`.
    pub bin_dir: Option<PathBuf>,
}

impl BinResolver {
    pub fn new(bin_dir: Option<PathBuf>) -> Self {
        Self { bin_dir }
    }

    /// Resolve a binary by name (without `.exe` suffix).
    pub fn resolve(&self, name: &str) -> PathBuf {
        let exe_name = if cfg!(windows) && !name.ends_with(".exe") {
            format!("{name}.exe")
        } else {
            name.to_string()
        };

        if let Some(dir) = &self.bin_dir {
            let candidate = dir.join(&exe_name);
            if candidate.exists() {
                return candidate;
            }
        }

        if let Some(dir) = default_bin_dir() {
            let candidate = dir.join(&exe_name);
            if candidate.exists() {
                return candidate;
            }
        }

        // Fall back to system PATH
        PathBuf::from(exe_name)
    }
}

/// Create a `Command` that hides the console window on Windows.
pub fn hidden_cmd(bin: &Path) -> Command {
    #[allow(unused_mut)]
    let mut cmd = Command::new(bin);
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x08000000); // CREATE_NO_WINDOW
    }
    cmd
}

/// Progress/status callback payload emitted by long-running core tasks.
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct ProgressEvent {
    pub task_id: String,
    pub stage: String,
    pub percent: Option<f64>,
    pub message: Option<String>,
}
