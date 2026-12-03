use std::path::Path;
use std::process::Command;

fn git_out(args: &[&str]) -> Option<String> {
    Command::new("git")
        .args(args)
        .output()
        .ok()
        .filter(|o| o.status.success())
        .and_then(|o| String::from_utf8(o.stdout).ok())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
}

fn main() {
    println!("cargo:rerun-if-changed=icons/icon.ico");
    println!("cargo:rerun-if-changed=icons/32x32.png");
    println!("cargo:rerun-if-env-changed=RIVULET_BUILD_NUMBER");
    println!("cargo:rerun-if-env-changed=GITHUB_RUN_NUMBER");

    for git_ref in ["../.git/HEAD", "../.git/logs/HEAD"] {
        if Path::new(git_ref).exists() {
            println!("cargo:rerun-if-changed={git_ref}");
        }
    }

    let commit_hash = git_out(&["rev-parse", "--short", "HEAD"]).unwrap_or_else(|| "nogit".to_string());

    let env_build = std::env::var("RIVULET_BUILD_NUMBER")
        .ok()
        .or_else(|| std::env::var("GITHUB_RUN_NUMBER").ok())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty());

    let build_number = if let Some(b) = env_build {
        b
    } else {
        let is_shallow = git_out(&["rev-parse", "--is-shallow-repository"]).as_deref() == Some("true");
        if !is_shallow {
            git_out(&["rev-list", "--count", "HEAD"]).unwrap_or_else(|| commit_hash.clone())
        } else {
            commit_hash.clone()
        }
    };

    println!("cargo:rustc-env=RIVULET_BUILD_NUMBER={build_number}");
    println!("cargo:rustc-env=RIVULET_COMMIT_HASH={commit_hash}");

    tauri_build::build()
}
