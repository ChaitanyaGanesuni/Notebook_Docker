fn main() {
    // whisper.cpp reads the registry on Windows. whisper-rs-sys links this only for native builds.
    if std::env::var("CARGO_CFG_WINDOWS").is_ok() {
        println!("cargo:rustc-link-lib=advapi32");
    }
    tauri_build::build()
}
