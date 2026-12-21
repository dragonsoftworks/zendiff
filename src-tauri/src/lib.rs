//! The shell: launch the backend, wait for it, guard navigation, stop it (desktop.md section 2).

mod backend;
mod token;
mod window;

use std::sync::{Arc, OnceLock};
use std::thread;

use tauri::{AppHandle, Manager, RunEvent};

/// Entry point called by `main.rs`.
///
/// # Panics
/// When the Tauri runtime cannot start.
pub fn run() {
    let port: Arc<OnceLock<u16>> = Arc::new(OnceLock::new());
    tauri::Builder::default()
        // Registered first: a second launch focuses the running window and exits.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                if let Err(err) = window.set_focus() {
                    eprintln!("failed to focus main window: {err}");
                }
            }
        }))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .manage(backend::SharedBackend::default())
        .setup(move |app| {
            if let Err(error) = setup(app.handle(), &port) {
                // The dialog blocks, so it must not run on the main thread that drives setup.
                let app = app.handle().clone();
                let log_dir = app.path().app_log_dir().ok();
                let reason = format!("the backend could not start ({error})");
                thread::spawn(move || window::fail(&app, log_dir.as_deref(), &reason, ""));
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("failed to build the Tauri app")
        .run(|app, event| {
            if let RunEvent::Exit = event {
                backend::stop(app);
            }
        });
}

fn setup(app: &AppHandle, port: &Arc<OnceLock<u16>>) -> Result<(), Box<dyn std::error::Error>> {
    let data_dir = app.path().app_local_data_dir()?;
    let log_dir = app.path().app_log_dir()?;
    std::fs::create_dir_all(&data_dir)?;
    std::fs::create_dir_all(&log_dir)?;
    let token = token::launch_token()?;
    let main_window = window::create(app, port, &token)?;
    backend::launch(app, main_window, port, &data_dir, &log_dir, &token)
}
