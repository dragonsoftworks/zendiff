//! Backend JVM lifecycle: spawn, stdin lifeline, readiness wait, crash watch, and stop.

use std::borrow::Cow;
use std::collections::VecDeque;
use std::io::{BufRead, BufReader, ErrorKind, Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::mpsc::{self, Receiver, RecvTimeoutError, Sender};
use std::sync::{Arc, Condvar, Mutex, OnceLock};
use std::thread;
use std::time::{Duration, Instant};

use tauri::{AppHandle, Manager, Theme, Url, WebviewWindow};

use crate::window;

const MAIN_CLASS: &str = "com.dragonsoftworks.zendiff.ZendiffApplication";
const READY_PREFIX: &str = "APP_READY port=";
const THEME_PREFIX: &str = "APP_THEME ";
const READY_TIMEOUT: Duration = Duration::from_secs(30);
const STOP_TIMEOUT: Duration = Duration::from_secs(5);
const STDERR_TAIL_LIMIT: usize = 2048;
const STDOUT_LINE_LIMIT: usize = 4096;
const STDERR_WAIT_TIMEOUT: Duration = Duration::from_millis(200);

/// The running backend; stdin is its lifeline, dropping it asks Spring to stop.
#[derive(Default)]
pub(crate) struct Backend {
    child: Option<Child>,
    stdin: Option<ChildStdin>,
}

pub(crate) type SharedBackend = Mutex<Backend>;

enum Startup {
    Ready(u16),
    Theme(Theme),
    Exited,
}

#[derive(Default)]
struct StderrState {
    bytes: VecDeque<u8>,
    done: bool,
}

struct StderrBuffer {
    state: Mutex<StderrState>,
    condvar: Condvar,
}

impl StderrBuffer {
    fn new() -> Self {
        Self {
            state: Mutex::new(StderrState::default()),
            condvar: Condvar::new(),
        }
    }

    fn push(&self, chunk: &[u8]) {
        if let Ok(mut state) = self.state.lock() {
            append_tail(&mut state.bytes, chunk, STDERR_TAIL_LIMIT);
        }
    }

    fn finish(&self) {
        if let Ok(mut state) = self.state.lock() {
            state.done = true;
            self.condvar.notify_all();
        }
    }

    fn snapshot(&self, timeout: Duration) -> String {
        let Ok(state) = self.state.lock() else {
            return String::new();
        };
        let state = self
            .condvar
            .wait_timeout_while(state, timeout, |s| !s.done)
            .map_or_else(|e| e.into_inner().0, |(s, _)| s);
        let bytes: Vec<u8> = state.bytes.iter().copied().collect();
        String::from_utf8_lossy(&bytes).trim().to_string()
    }
}

fn append_tail(tail: &mut VecDeque<u8>, chunk: &[u8], limit: usize) {
    if limit == 0 {
        return;
    }
    if chunk.len() >= limit {
        tail.clear();
        tail.extend(&chunk[chunk.len() - limit..]);
        return;
    }
    let overflow = (tail.len() + chunk.len()).saturating_sub(limit);
    tail.drain(..overflow);
    tail.extend(chunk);
}

fn kill_child(child: &mut Child) {
    match child.kill() {
        Ok(()) => {}
        Err(err) if err.kind() == ErrorKind::InvalidInput => {}
        Err(err) => eprintln!("failed to kill backend process: {err}"),
    }
    if let Err(err) = child.wait() {
        eprintln!("failed to wait for backend process: {err}");
    }
}

/// Spawns the backend, writes the launch token, and monitors startup and crashes.
pub(crate) fn launch(
    app: &AppHandle,
    window: WebviewWindow,
    port: &Arc<OnceLock<u16>>,
    data_dir: &Path,
    log_dir: &Path,
    token: &str,
) -> Result<(), Box<dyn std::error::Error>> {
    let resource_dir = app.path().resource_dir()?;
    let child = spawn_backend(&resource_dir, data_dir, log_dir)?;
    let (rx, stderr_buf) = attach_backend(app, child, token)?;

    let app = app.clone();
    let port = Arc::clone(port);
    let log_dir = log_dir.to_path_buf();
    thread::spawn(move || watch(&app, &window, &port, &log_dir, &rx, &stderr_buf));
    Ok(())
}

fn attach_backend(
    app: &AppHandle,
    mut child: Child,
    token: &str,
) -> Result<(Receiver<Startup>, Arc<StderrBuffer>), Box<dyn std::error::Error>> {
    let prep = (|| -> Result<_, Box<dyn std::error::Error>> {
        let mut stdin = child.stdin.take().ok_or("backend stdin missing")?;
        writeln!(stdin, "{token}")?;
        stdin.flush()?;
        let stdout = child.stdout.take().ok_or("backend stdout missing")?;
        let stderr = child.stderr.take().ok_or("backend stderr missing")?;
        Ok((stdin, stdout, stderr))
    })();
    let (stdin, stdout, stderr) = match prep {
        Ok(pipes) => pipes,
        Err(error) => {
            kill_child(&mut child);
            return Err(error);
        }
    };
    let state = app.state::<SharedBackend>();
    let Ok(mut backend) = state.lock() else {
        drop(stdin);
        kill_child(&mut child);
        return Err("backend state poisoned".into());
    };
    let (tx, rx) = mpsc::channel();
    let stderr_buf = Arc::new(StderrBuffer::new());
    drain_stdout(stdout, tx);
    drain_stderr(stderr, Arc::clone(&stderr_buf));
    backend.child = Some(child);
    backend.stdin = Some(stdin);
    Ok((rx, stderr_buf))
}

fn navigate_ready<E: std::fmt::Display>(
    port: u16,
    navigate: impl FnOnce(Url) -> Result<(), E>,
) -> Result<(), String> {
    let url = Url::parse(&format!("http://127.0.0.1:{port}/"))
        .map_err(|_| "the backend reported an invalid port".to_string())?;
    navigate(url).map_err(|error| format!("the app window could not load the backend ({error})"))
}

fn watch(
    app: &AppHandle,
    window: &WebviewWindow,
    port: &Arc<OnceLock<u16>>,
    log_dir: &Path,
    rx: &Receiver<Startup>,
    stderr_buf: &StderrBuffer,
) {
    let deadline = Instant::now() + READY_TIMEOUT;
    let first = loop {
        let left = deadline.saturating_duration_since(Instant::now());
        match rx.recv_timeout(left) {
            // A theme line may only come after ready; apply it anyway and keep waiting.
            Ok(Startup::Theme(theme)) => {
                if let Err(err) = window.set_theme(Some(theme)) {
                    eprintln!("failed to apply backend theme: {err}");
                }
            }
            other => break other,
        }
    };
    match first {
        Ok(Startup::Ready(p)) => {
            if port.set(p).is_err() {
                eprintln!("backend port was already recorded");
            }
            if let Err(reason) = navigate_ready(p, |url| window.navigate(url)) {
                stop(app);
                window::fail(app, Some(log_dir), &reason, "");
                return;
            }
        }
        Ok(Startup::Exited) | Err(RecvTimeoutError::Disconnected) => {
            let stderr = stderr_buf.snapshot(STDERR_WAIT_TIMEOUT);
            window::fail(
                app,
                Some(log_dir),
                "the backend stopped during start",
                &stderr,
            );
            return;
        }
        Ok(Startup::Theme(_)) => return,
        Err(RecvTimeoutError::Timeout) => {
            stop(app);
            let stderr = stderr_buf.snapshot(STDERR_WAIT_TIMEOUT);
            let reason = format!(
                "the backend did not start within {} seconds",
                READY_TIMEOUT.as_secs()
            );
            window::fail(app, Some(log_dir), &reason, &stderr);
            return;
        }
    }
    // Ready: keep listening; an exit we did not ask for is a crash.
    while let Ok(event) = rx.recv() {
        if let Startup::Theme(theme) = event {
            if let Err(err) = window.set_theme(Some(theme)) {
                eprintln!("failed to apply backend theme: {err}");
            }
            continue;
        }
        let running = app
            .state::<SharedBackend>()
            .lock()
            .is_ok_and(|b| b.child.is_some());
        if is_crash(&event, running) {
            let restart = window::confirm_restart(app, log_dir);
            stop(app);
            if restart {
                app.restart();
            }
            app.exit(1);
            return;
        }
    }
}

/// An exit is a crash only while we still hold the child (`stop` takes it first).
fn is_crash(event: &Startup, child_held: bool) -> bool {
    matches!(event, Startup::Exited) && child_held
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
        .arg("-Djava.net.useSystemProxies=true");
    if let Some(arg) = trust_store_arg() {
        command.arg(arg);
    }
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

fn trust_store_arg() -> Option<&'static str> {
    if cfg!(windows) {
        Some("-Djavax.net.ssl.trustStoreType=Windows-ROOT")
    } else if cfg!(target_os = "macos") {
        Some("-Djavax.net.ssl.trustStoreType=KeychainStore-ROOT")
    } else {
        None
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

/// Decodes one stdout line lossily so non-UTF-8 bytes never abort draining.
fn decode_stdout_line(bytes: &[u8]) -> Cow<'_, str> {
    String::from_utf8_lossy(bytes)
}

/// Parses a non-zero backend port from a decoded `APP_READY` line.
fn parse_ready_port(line: &str) -> Option<u16> {
    line.strip_prefix(READY_PREFIX)?
        .trim()
        .parse::<u16>()
        .ok()
        .filter(|&port| port > 0)
}

enum LineRead {
    Eof,
    Line,
    Truncated,
}

/// Reads at most `limit` bytes up to the next `\n`; longer lines are discarded through `\n`.
fn read_bounded_line(
    reader: &mut impl BufRead,
    buf: &mut Vec<u8>,
    limit: usize,
) -> std::io::Result<LineRead> {
    buf.clear();
    let mut truncated = false;
    loop {
        let available = match reader.fill_buf() {
            Ok(bytes) => bytes,
            Err(err) if err.kind() == ErrorKind::Interrupted => continue,
            Err(err) => return Err(err),
        };
        if available.is_empty() {
            return Ok(if truncated {
                LineRead::Truncated
            } else if buf.is_empty() {
                LineRead::Eof
            } else {
                LineRead::Line
            });
        }
        let newline = available.iter().position(|&b| b == b'\n');
        let slice = match newline {
            Some(idx) => &available[..=idx],
            None => available,
        };
        if !truncated {
            if buf.len() + slice.len() <= limit {
                buf.extend_from_slice(slice);
            } else {
                buf.clear();
                truncated = true;
            }
        }
        let consumed = slice.len();
        reader.consume(consumed);
        if newline.is_some() {
            return Ok(if truncated {
                LineRead::Truncated
            } else {
                LineRead::Line
            });
        }
    }
}

/// Parses the theme from a decoded `APP_THEME dark|light` line.
fn parse_theme(line: &str) -> Option<Theme> {
    match line.strip_prefix(THEME_PREFIX)?.trim() {
        "dark" => Some(Theme::Dark),
        "light" => Some(Theme::Light),
        _ => None,
    }
}

/// Reads stdout to the end (an undrained pipe blocks the JVM) and reports the ready line.
fn drain_stdout(stdout: impl Read + Send + 'static, tx: Sender<Startup>) {
    thread::spawn(move || {
        let mut reader = BufReader::new(stdout);
        let mut buf = Vec::new();
        loop {
            match read_bounded_line(&mut reader, &mut buf, STDOUT_LINE_LIMIT) {
                Ok(LineRead::Truncated) => {}
                Ok(LineRead::Line) => {
                    let line = decode_stdout_line(&buf);
                    if let Some(port) = parse_ready_port(&line) {
                        if let Err(err) = tx.send(Startup::Ready(port)) {
                            eprintln!("backend watcher closed before ready event: {err}");
                        }
                    } else if let Some(theme) = parse_theme(&line) {
                        if let Err(err) = tx.send(Startup::Theme(theme)) {
                            eprintln!("backend watcher closed before theme event: {err}");
                        }
                    }
                }
                Ok(LineRead::Eof) | Err(_) => break,
            }
        }
        if let Err(err) = tx.send(Startup::Exited) {
            eprintln!("backend watcher closed before exit event: {err}");
        }
    });
}

fn drain_stderr(stderr: impl Read + Send + 'static, buffer: Arc<StderrBuffer>) {
    thread::spawn(move || {
        let mut reader = BufReader::new(stderr);
        let mut chunk = [0u8; 1024];
        loop {
            match reader.read(&mut chunk) {
                Ok(0) => break,
                Ok(n) => buffer.push(&chunk[..n]),
                Err(err) if err.kind() == ErrorKind::Interrupted => {}
                Err(_) => break,
            }
        }
        buffer.finish();
    });
}

/// Drops stdin so Spring shuts down, waits up to 5 s, then kills the process.
pub(crate) fn stop(app: &AppHandle) {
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
    kill_child(&mut child);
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

    #[test]
    fn decode_stdout_line_replaces_invalid_utf8() {
        assert_eq!(decode_stdout_line(b"hello\n"), "hello\n");
        let decoded = decode_stdout_line(b"bad \xff\xfe bytes\n");
        assert!(decoded.starts_with("bad "));
        assert!(decoded.ends_with(" bytes\n"));
        assert!(decoded.contains('\u{FFFD}'));
    }

    #[test]
    fn parse_ready_port_accepts_only_nonzero_ports() {
        assert_eq!(parse_ready_port("APP_READY port=8080\n"), Some(8080));
        assert_eq!(parse_ready_port("APP_READY port=1\r\n"), Some(1));
        assert_eq!(parse_ready_port("APP_READY port=65535"), Some(65535));
        assert_eq!(parse_ready_port("APP_READY port=0\n"), None);
        assert_eq!(parse_ready_port("APP_READY port=65536\n"), None);
        assert_eq!(parse_ready_port("APP_READY port=-1\n"), None);
        assert_eq!(parse_ready_port("APP_READY port=\n"), None);
        assert_eq!(parse_ready_port("APP_READY port=abc\n"), None);
        assert_eq!(parse_ready_port("APP_READY port=80\u{FFFD}0\n"), None);
        assert_eq!(parse_ready_port("OTHER port=8080\n"), None);
    }

    #[test]
    fn drain_stdout_discards_oversized_lines_and_keeps_reading() {
        let (tx, rx) = mpsc::channel();
        let mut data = vec![b'x'; STDOUT_LINE_LIMIT + 1024];
        data.push(b'\n');
        data.extend_from_slice(b"APP_READY port=4321\n");
        drain_stdout(std::io::Cursor::new(data), tx);
        assert!(matches!(
            rx.recv_timeout(Duration::from_secs(2)),
            Ok(Startup::Ready(4321))
        ));
        assert!(matches!(
            rx.recv_timeout(Duration::from_secs(2)),
            Ok(Startup::Exited)
        ));
    }

    #[test]
    fn read_bounded_line_enforces_limit_without_growing_buffer() {
        let mut buf = Vec::new();
        let mut oversized = vec![b'a'; 32];
        oversized.extend_from_slice(b"\nshort\n");
        let mut reader = BufReader::with_capacity(5, std::io::Cursor::new(oversized));

        assert!(matches!(
            read_bounded_line(&mut reader, &mut buf, 16),
            Ok(LineRead::Truncated)
        ));
        assert!(buf.is_empty());
        assert!(buf.capacity() <= 16);

        assert!(matches!(
            read_bounded_line(&mut reader, &mut buf, 16),
            Ok(LineRead::Line)
        ));
        assert_eq!(buf, b"short\n");

        assert!(matches!(
            read_bounded_line(&mut reader, &mut buf, 16),
            Ok(LineRead::Eof)
        ));
    }

    #[test]
    fn parse_theme_accepts_only_dark_and_light() {
        assert_eq!(parse_theme("APP_THEME dark\n"), Some(Theme::Dark));
        assert_eq!(parse_theme("APP_THEME light\r\n"), Some(Theme::Light));
        assert_eq!(parse_theme("APP_THEME Dark\n"), None);
        assert_eq!(parse_theme("APP_THEME\n"), None);
        assert_eq!(parse_theme("APP_THEME blue\n"), None);
        assert_eq!(parse_theme("OTHER dark\n"), None);
    }

    #[test]
    fn drain_stdout_reports_theme_lines_after_ready() {
        let (tx, rx) = mpsc::channel();
        let data = b"APP_READY port=4321\nAPP_THEME light\nAPP_THEME nope\nAPP_THEME dark\n";
        drain_stdout(std::io::Cursor::new(data.to_vec()), tx);
        let events: Vec<_> = rx.iter().take(4).collect();
        assert!(matches!(events[0], Startup::Ready(4321)));
        assert!(matches!(events[1], Startup::Theme(Theme::Light)));
        assert!(matches!(events[2], Startup::Theme(Theme::Dark)));
        assert!(matches!(events[3], Startup::Exited));
    }

    #[test]
    fn drain_stdout_survives_invalid_utf8_before_ready_line() {
        let (tx, rx) = mpsc::channel();
        let data = b"noise \xff\xfe line\nAPP_READY port=0\nAPP_READY port=4321\r\n";
        drain_stdout(std::io::Cursor::new(data.to_vec()), tx);
        assert!(matches!(
            rx.recv_timeout(Duration::from_secs(2)),
            Ok(Startup::Ready(4321))
        ));
        assert!(matches!(
            rx.recv_timeout(Duration::from_secs(2)),
            Ok(Startup::Exited)
        ));
    }

    #[test]
    fn navigate_ready_navigates_to_loopback_port_and_reports_errors() {
        let mut seen = None;
        let ok = navigate_ready(4321, |url| {
            seen = Some(url.to_string());
            Ok::<(), &str>(())
        });
        assert_eq!(ok, Ok(()));
        assert_eq!(seen.as_deref(), Some("http://127.0.0.1:4321/"));

        let err = navigate_ready(4321, |_| Err("webview closed"));
        assert_eq!(
            err,
            Err("the app window could not load the backend (webview closed)".to_string())
        );
    }

    #[test]
    fn append_tail_keeps_only_last_limit_bytes() {
        let mut tail = VecDeque::new();
        append_tail(&mut tail, b"abcd", 6);
        append_tail(&mut tail, b"efgh", 6);
        assert_eq!(tail.iter().copied().collect::<Vec<_>>(), b"cdefgh");
        append_tail(&mut tail, b"0123456789", 6);
        assert_eq!(tail.iter().copied().collect::<Vec<_>>(), b"456789");
    }
}
