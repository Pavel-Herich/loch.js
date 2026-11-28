#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use std::path::PathBuf;

/// A model opened by double-clicking it (file association): the first argument that is a file.
fn launch_file() -> Option<PathBuf> {
    std::env::args_os().skip(1).map(PathBuf::from).find(|path| path.is_file())
}

/// Name of the file the app was started with, if any.
#[tauri::command]
fn opened_file_name() -> Option<String> {
    launch_file().and_then(|path| path.file_name().map(|name| name.to_string_lossy().into_owned()))
}

/// Contents of that file, sent to the page as raw bytes (an ArrayBuffer, not a JSON array).
#[tauri::command]
fn opened_file_bytes() -> Result<tauri::ipc::Response, String> {
    let path = launch_file().ok_or_else(|| "No file was opened with the app.".to_string())?;
    std::fs::read(&path).map(tauri::ipc::Response::new).map_err(|error| error.to_string())
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![opened_file_name, opened_file_bytes])
        .setup(|app| {
            // Native initialization runs even when an old service worker serves cached HTML.
            tauri::WebviewWindowBuilder::from_config(app.handle(), &app.config().app.windows[0])?
                .initialization_script(include_str!("../desktop-cache-reset.js"))
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("Tauri launch failed");
}
