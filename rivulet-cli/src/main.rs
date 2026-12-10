mod mock;
mod theme;
mod tui;

use std::io::{self, Write};
use std::path::PathBuf;
use std::process::Stdio;
use clap::{Parser, Subcommand};
use rivulet_core::{default_bin_dir, hidden_cmd, BinResolver};

#[derive(Parser)]
#[command(
    name = "rivulet",
    version = "0.1.0",
    about = "Rivulet CLI & TUI — 100% local media, file, and download utility",
    long_about = "Rivulet CLI & TUI — 100% local media, file, and download utility.\n\n\
        Run `rivulet` with no arguments to launch the interactive TUI dashboard.\n\
        Use subcommands below for fast one-liners and scripting.",
    after_help = "EXAMPLES:\n  \
        rivulet                                  Launch interactive TUI\n  \
        rivulet status                           Check yt-dlp, ffmpeg, aria2c, gallery-dl\n  \
        rivulet dl https://youtu.be/jiC-FwD3KwY  Download video to current folder\n  \
        rivulet scrub photo.jpg                  Strip EXIF/AI metadata to photo_scrubbed.jpg"
)]
struct Cli {
    /// Custom directory containing yt-dlp, ffmpeg, aria2c, gallery-dl (checked before PATH)
    #[arg(long, global = true, value_name = "DIR")]
    bin_dir: Option<PathBuf>,

    #[command(subcommand)]
    command: Option<Commands>,
}

#[derive(Subcommand)]
enum Commands {
    /// Check availability of external engines (yt-dlp, ffmpeg, aria2c, gallery-dl)
    #[command(long_about = "Checks whether yt-dlp, ffmpeg, aria2c, and gallery-dl are available in --bin-dir or system PATH.")]
    Status,
    /// Interactive setup to download missing engines into Rivulet's local bin folder
    #[command(long_about = "Checks for missing engines and downloads them into Rivulet's local bin folder.")]
    Setup {
        /// Install all missing engines without prompting
        #[arg(long)]
        all: bool,
    },
    /// Download a video, audio track, or file from a URL
    #[command(
        long_about = "Downloads media from a URL using yt-dlp (auto-detecting best available format).",
        after_help = "EXAMPLES:\n  rivulet dl https://youtu.be/jiC-FwD3KwY\n  rivulet dl https://youtu.be/jiC-FwD3KwY --out D:\\Downloads"
    )]
    Dl {
        /// URL to download
        url: String,
        /// Output directory (defaults to current working directory)
        #[arg(short, long, value_name = "DIR")]
        out: Option<PathBuf>,
    },
    /// Strip EXIF & embedded metadata from an image or video using ffmpeg
    #[command(
        long_about = "Strips all EXIF, XMP, and generation metadata from an image or video without re-encoding (-map_metadata -1 -c copy).",
        after_help = "EXAMPLES:\n  rivulet scrub photo.jpg\n  rivulet scrub clip.mp4 --out clean_clip.mp4"
    )]
    Scrub {
        /// Input file path
        input: PathBuf,
        /// Output file path (defaults to <name>_scrubbed.<ext>)
        #[arg(short, long, value_name = "FILE")]
        out: Option<PathBuf>,
    },
    /// Remove Rivulet's local bin folder and downloaded engines
    #[command(long_about = "Removes Rivulet's local bin folder (yt-dlp, ffmpeg, aria2c, gallery-dl) and prints winget uninstall instructions if installed via winget.")]
    Uninstall,
}

fn check_bin(resolver: &BinResolver, name: &str, version_arg: &str) -> bool {
    let bin = resolver.resolve(name);
    hidden_cmd(&bin)
        .arg(version_arg)
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .status()
        .map(|s| s.success())
        .unwrap_or(false)
}

fn main() {
    let cli = Cli::parse();
    let resolver = BinResolver::new(cli.bin_dir);

    let Some(command) = cli.command else {
        if let Err(e) = tui::run(&resolver) {
            eprintln!("TUI error: {e}");
            std::process::exit(1);
        }
        return;
    };

    match command {
        Commands::Status => {
            println!("Rivulet CLI v0.1.0 — Engine Status:");
            for (name, flag) in [
                ("yt-dlp", "--version"),
                ("ffmpeg", "-version"),
                ("aria2c", "--version"),
                ("gallery-dl", "--version"),
            ] {
                let ok = check_bin(&resolver, name, flag);
                println!("  {:<12} {}", name, if ok { "OK" } else { "missing" });
            }
        }
        Commands::Setup { all } => {
            let Some(bin_dir) = default_bin_dir() else {
                eprintln!("Could not determine local data directory.");
                std::process::exit(1);
            };
            if let Err(e) = std::fs::create_dir_all(&bin_dir) {
                eprintln!("Failed to create {}: {e}", bin_dir.display());
                std::process::exit(1);
            }
            println!("Rivulet Setup — Target folder: {}", bin_dir.display());
            let engines = [
                ("yt-dlp", "--version", "https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe"),
            ];
            let missing: Vec<_> = engines
                .iter()
                .filter(|(name, flag, _)| !check_bin(&resolver, name, flag))
                .collect();

            if missing.is_empty() {
                println!("yt-dlp is already installed!");
            } else {
                println!("Missing engines:");
                for (i, (name, _, _)) in missing.iter().enumerate() {
                    println!("  [{}] {}", i + 1, name);
                }

                let install_all = if all {
                    true
                } else {
                    print!("Install missing yt-dlp? [Y/n]: ");
                    let _ = io::stdout().flush();
                    let mut ans = String::new();
                    let _ = io::stdin().read_line(&mut ans);
                    let a = ans.trim().to_ascii_lowercase();
                    a.is_empty() || a == "y" || a == "yes"
                };

                if install_all {
                    for (name, _, url) in missing {
                        let exe = if cfg!(windows) { format!("{name}.exe") } else { name.to_string() };
                        let dest = bin_dir.join(&exe);
                        println!("Downloading {name} -> {} ...", dest.display());
                        match reqwest::blocking::get(*url) {
                            Ok(resp) if resp.status().is_success() => {
                                match resp.bytes() {
                                    Ok(bytes) => {
                                        if let Err(e) = std::fs::write(&dest, &bytes) {
                                            eprintln!("  Failed to write {exe}: {e}");
                                        } else {
                                            println!("  Installed {name} ({} bytes)", bytes.len());
                                        }
                                    }
                                    Err(e) => eprintln!("  Failed to read {name}: {e}"),
                                }
                            }
                            Ok(resp) => eprintln!("  Download failed ({}): {url}", resp.status()),
                            Err(e) => eprintln!("  Request failed: {e}"),
                        }
                    }
                }
            }

            // Check ffmpeg & aria2c via winget on Windows
            if cfg!(windows) {
                let winget_pkgs = [
                    ("ffmpeg", "-version", "Gyan.FFmpeg"),
                    ("aria2c", "--version", "aria2.aria2"),
                ];
                let missing_wg: Vec<_> = winget_pkgs
                    .iter()
                    .filter(|(name, flag, _)| !check_bin(&resolver, name, flag))
                    .collect();

                if !missing_wg.is_empty() {
                    let has_winget = hidden_cmd(&PathBuf::from("winget"))
                        .arg("--version")
                        .stdout(Stdio::null())
                        .stderr(Stdio::null())
                        .status()
                        .map(|s| s.success())
                        .unwrap_or(false);

                    if has_winget {
                        let do_wg = if all {
                            true
                        } else {
                            print!("Install missing ffmpeg/aria2c via winget? [Y/n]: ");
                            let _ = io::stdout().flush();
                            let mut ans = String::new();
                            let _ = io::stdin().read_line(&mut ans);
                            let a = ans.trim().to_ascii_lowercase();
                            a.is_empty() || a == "y" || a == "yes"
                        };
                        if do_wg {
                            for (name, _, id) in missing_wg {
                                println!("Installing {name} via winget ({id})...");
                                let _ = hidden_cmd(&PathBuf::from("winget"))
                                    .args(["install", "-e", "--id", id, "--accept-source-agreements", "--accept-package-agreements"])
                                    .stdout(Stdio::inherit())
                                    .stderr(Stdio::inherit())
                                    .status();
                            }
                        }
                    } else {
                        println!("Optional engines (place in {}):", bin_dir.display());
                        for (name, _, id) in missing_wg {
                            println!("  {name}: winget install -e --id {id}");
                        }
                    }
                }
            }
        }
        Commands::Dl { url, out } => {
            let save_dir = out.clone().unwrap_or_else(|| {
                std::env::current_dir().unwrap_or_else(|_| PathBuf::from("."))
            });
            println!("Note: Saving to {}", save_dir.display());
            let bin = resolver.resolve("yt-dlp");
            let mut cmd = hidden_cmd(&bin);
            cmd.arg(&url);
            if let Some(dir) = out {
                cmd.current_dir(dir);
            }
            let status = cmd
                .stdin(Stdio::inherit())
                .stdout(Stdio::inherit())
                .stderr(Stdio::inherit())
                .status();

            match status {
                Ok(s) if s.success() => println!("Done."),
                Ok(s) => {
                    eprintln!("yt-dlp exited with status: {s}");
                    std::process::exit(s.code().unwrap_or(1));
                }
                Err(e) => {
                    eprintln!("Failed to run yt-dlp: {e}");
                    std::process::exit(1);
                }
            }
        }
        Commands::Scrub { input, out } => {
            let output = out.unwrap_or_else(|| {
                let stem = input.file_stem().and_then(|s| s.to_str()).unwrap_or("output");
                let ext = input.extension().and_then(|e| e.to_str()).unwrap_or("bin");
                input.with_file_name(format!("{stem}_scrubbed.{ext}"))
            });

            let bin = resolver.resolve("ffmpeg");
            let status = hidden_cmd(&bin)
                .args(["-y", "-i"])
                .arg(&input)
                .args(["-map_metadata", "-1", "-c", "copy"])
                .arg(&output)
                .stdout(Stdio::inherit())
                .stderr(Stdio::inherit())
                .status();

            match status {
                Ok(s) if s.success() => println!("Scrubbed -> {}", output.display()),
                Ok(s) => {
                    eprintln!("ffmpeg exited with status: {s}");
                    std::process::exit(s.code().unwrap_or(1));
                }
                Err(e) => {
                    eprintln!("Failed to run ffmpeg: {e}");
                    std::process::exit(1);
                }
            }
        }
        Commands::Uninstall => {
            if let Some(bin_dir) = default_bin_dir() {
                if bin_dir.exists() {
                    match std::fs::remove_dir_all(&bin_dir) {
                        Ok(()) => println!("Removed local bin folder: {}", bin_dir.display()),
                        Err(e) => {
                            eprintln!("Failed to remove {}: {e}", bin_dir.display());
                            std::process::exit(1);
                        }
                    }
                } else {
                    println!("No local bin folder found at {}", bin_dir.display());
                }
            } else {
                println!("Could not determine local bin folder path.");
            }
            println!("If installed via winget, run: winget uninstall VishnuVeenadharan.Rivulet");
        }
    }
}
