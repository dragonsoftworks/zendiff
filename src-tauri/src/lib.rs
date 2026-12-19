//! The shell: launch the backend, wait for it, guard navigation, stop it (desktop.md section 2).

use std::io::{BufRead, BufReader, Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::mpsc::{self, RecvTimeoutError, Sender};
use std::sync::{Arc, Mutex, OnceLock};
use std::thread;
use std::time::{Duration, Instant};

use tauri::{AppHandle, Manager, RunEvent, Url, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};
use tauri_plugin_opener::OpenerExt;

const MAIN_CLASS: &str = "com.dragonsoftworks.zendiff.ZendiffApplication";
const READY_PREFIX: &str = "APP_READY port=";
const READY_TIMEOUT: Duration = Duration::from_secs(30);
const STOP_TIMEOUT: Duration = Duration::from_secs(5);

/// The running backend; stdin is its lifeline, dropping it asks Spring to stop.
#[derive(Default)]
struct Backend {
    child: Option<Child>,
    stdin: Option<ChildStdin>,
}

type SharedBackend = Mutex<Backend>;

enum Startup {
    Ready(u16),
    Exited,
}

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
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .manage(SharedBackend::default())
        .setup(move |app| {
            if let Err(error) = setup(app.handle(), &port) {
                // The dialog blocks, so it must not run on the main thread that drives setup.
                let app = app.handle().clone();
                let log_dir = app.path().app_log_dir().unwrap_or_default();
                let reason = format!("the backend could not start ({error})");
                thread::spawn(move || fail(&app, &log_dir, &reason));
            }
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("failed to build the Tauri app")
        .run(|app, event| {
            if let RunEvent::Exit = event {
                stop(app);
            }
        });
}

fn setup(app: &AppHandle, port: &Arc<OnceLock<u16>>) -> Result<(), Box<dyn std::error::Error>> {
    let data_dir = app.path().app_local_data_dir()?;
    let log_dir = app.path().app_log_dir()?;
    std::fs::create_dir_all(&data_dir)?;
    std::fs::create_dir_all(&log_dir)?;
    let token = launch_token()?;

    let window = WebviewWindowBuilder::new(app, "main", WebviewUrl::App("splash.html".into()))
        .title(app.package_info().name.clone())
        .inner_size(1200.0, 800.0)
        .initialization_script(format!("window.__APP_TOKEN__ = {token:?};"))
        .on_navigation(navigation_guard(app.clone(), Arc::clone(port)))
        .build()?;

    let resource_dir = app.path().resource_dir()?;
    let mut child = spawn_backend(&resource_dir, &data_dir, &log_dir)?;
    let mut stdin = child.stdin.take().ok_or("backend stdin missing")?;
    writeln!(stdin, "{token}")?;
    stdin.flush()?;

    let (tx, rx) = mpsc::channel();
    drain_stdout(child.stdout.take().ok_or("backend stdout missing")?, tx);
    drain(child.stderr.take().ok_or("backend stderr missing")?);
    let state = app.state::<SharedBackend>();
    let mut backend = state.lock().map_err(|_| "backend state poisoned")?;
    backend.child = Some(child);
    backend.stdin = Some(stdin);
    drop(backend);

    let app = app.clone();
    let port = Arc::clone(port);
    thread::spawn(move || {
        match rx.recv_timeout(READY_TIMEOUT) {
            Ok(Startup::Ready(p)) => {
                let _ = port.set(p);
                if let Ok(url) = Url::parse(&format!("http://127.0.0.1:{p}/")) {
                    let _ = window.navigate(url);
                } else {
                    fail(&app, &log_dir, "the backend reported an invalid port");
                    return;
                }
            }
            Ok(Startup::Exited) | Err(RecvTimeoutError::Disconnected) => {
                fail(&app, &log_dir, "the backend stopped during start");
                return;
            }
            Err(RecvTimeoutError::Timeout) => {
                fail(
                    &app,
                    &log_dir,
                    "the backend did not start within 30 seconds",
                );
                return;
            }
        }
        // Ready: keep listening; an exit we did not ask for is a crash.
        while let Ok(event) = rx.recv() {
            let running = app
                .state::<SharedBackend>()
                .lock()
                .is_ok_and(|b| b.child.is_some());
            if is_crash(&event, running) {
                backend_stopped(&app, &log_dir);
                return;
            }
        }
    });
    Ok(())
}

/// An exit is a crash only while we still hold the child (`stop` takes it first).
fn is_crash(event: &Startup, child_held: bool) -> bool {
    matches!(event, Startup::Exited) && child_held
}

/// "Backend stopped" dialog: restart relaunches the app, otherwise quit.
fn backend_stopped(app: &AppHandle, log_dir: &Path) {
    let log = log_dir.join("app.log");
    let restart = app
        .dialog()
        .message(format!(
            "The backend stopped.\n\nDetails are in {}",
            log.display()
        ))
        .title("Backend stopped")
        .kind(MessageDialogKind::Error)
        .buttons(MessageDialogButtons::OkCancelCustom(
            "Restart".into(),
            "Quit".into(),
        ))
        .blocking_show();
    stop(app);
    if restart {
        app.restart();
    }
    app.exit(1);
}

/// 32 random bytes, hex: the only key to the local API.
fn launch_token() -> Result<String, getrandom::Error> {
    let mut bytes = [0u8; 32];
    getrandom::fill(&mut bytes)?;
    Ok(hex::encode(bytes))
}

fn spawn_backend(resource_dir: &Path, data_dir: &Path, log_dir: &Path) -> std::io::Result<Child> {
    let mut command = Command::new(java_path(resource_dir));
    command
        .current_dir(resource_dir)
        .args([
            "-XX:AOTCache=app.aot",
            "-XX:+UseSerialGC",
            "-XX:+UseCompactObjectHeaders",
            "-Xms128m",
            "-Xmx1g",
            "-XX:+ExitOnOutOfMemoryError",
            "-XX:-UsePerfData",
        ])
        .arg(format!(
            "-XX:ErrorFile={}",
            log_dir.join("hs_err_%p.log").display()
        ))
        .arg("-Djava.net.useSystemProxies=true")
        .arg(trust_store_arg());
    if cfg!(target_os = "macos") {
        command.args([
            "-Djna.boot.library.path=natives",
            "-Dorg.sqlite.lib.path=natives",
        ]);
    }
    command
        .args(["-cp", "app/app.jar", MAIN_CLASS, "--server.port=0"])
        .env("APP_DATA_DIR", data_dir)
        .env("APP_LOG_DIR", log_dir)
        .env_remove("APP_LAUNCH_TOKEN")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    hide_console(&mut command);
    command.spawn()
}

fn java_path(resource_dir: &Path) -> PathBuf {
    let bin = resource_dir.join("jre").join("bin");
    if cfg!(windows) {
        bin.join("javaw.exe")
    } else {
        bin.join("java")
    }
}

fn trust_store_arg() -> &'static str {
    if cfg!(windows) {
        "-Djavax.net.ssl.trustStoreType=Windows-ROOT"
    } else {
        "-Djavax.net.ssl.trustStoreType=KeychainStore-ROOT"
    }
}

#[cfg(windows)]
fn hide_console(command: &mut Command) {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    command.creation_flags(CREATE_NO_WINDOW);
}

#[cfg(not(windows))]
fn hide_console(_command: &mut Command) {}

/// Reads stdout to the end (an undrained pipe blocks the JVM) and reports the ready line.
fn drain_stdout(stdout: impl Read + Send + 'static, tx: Sender<Startup>) {
    thread::spawn(move || {
        for line in BufReader::new(stdout).lines().map_while(Result::ok) {
            if let Some(port) = line.strip_prefix(READY_PREFIX) {
                if let Ok(port) = port.trim().parse() {
                    let _ = tx.send(Startup::Ready(port));
                }
            }
        }
        let _ = tx.send(Startup::Exited);
    });
}

fn drain(stream: impl Read + Send + 'static) {
    thread::spawn(move || {
        let _ = std::io::copy(&mut BufReader::new(stream), &mut std::io::sink());
    });
}

/// Allows the splash origin and the backend origin; anything else opens in the browser.
fn navigation_guard(app: AppHandle, port: Arc<OnceLock<u16>>) -> impl Fn(&Url) -> bool {
    move |url| {
        let own = matches!(
            (url.scheme(), url.host_str()),
            ("tauri", Some("localhost")) | ("http" | "https", Some("tauri.localhost"))
        );
        let backend = port.get().is_some_and(|p| {
            url.scheme() == "http" && url.host_str() == Some("127.0.0.1") && url.port() == Some(*p)
        });
        // `tauri dev` serves the splash from its own dev server; release builds use tauri://.
        let dev = cfg!(debug_assertions)
            && app
                .config()
                .build
                .dev_url
                .as_ref()
                .is_some_and(|d| d.origin() == url.origin());
        if own || backend || dev {
            return true;
        }
        let _ = app.opener().open_url(url.as_str(), None::<&str>);
        false
    }
}

fn fail(app: &AppHandle, log_dir: &Path, reason: &str) {
    let log = log_dir.join("app.log");
    app.dialog()
        .message(format!("{reason}.\n\nDetails are in {}", log.display()))
        .title("The app could not start")
        .kind(MessageDialogKind::Error)
        .blocking_show();
    app.exit(1);
}

/// Drops stdin so Spring shuts down, waits up to 5 s, then kills the process.
fn stop(app: &AppHandle) {
    let state = app.state::<SharedBackend>();
    let Ok(mut backend) = state.lock() else {
        return;
    };
    drop(backend.stdin.take());
    let Some(mut child) = backend.child.take() else {
        return;
    };
    let deadline = Instant::now() + STOP_TIMEOUT;
    while Instant::now() < deadline {
        if matches!(child.try_wait(), Ok(Some(_))) {
            return;
        }
        thread::sleep(Duration::from_millis(100));
    }
    let _ = child.kill();
    let _ = child.wait();
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn exit_is_a_crash_only_while_the_child_is_held() {
        assert!(is_crash(&Startup::Exited, true));
        assert!(!is_crash(&Startup::Exited, false));
        assert!(!is_crash(&Startup::Ready(1), true));
    }
}
