//! Main window creation, navigation guarding, and error dialogs.

use std::path::Path;
use std::sync::{Arc, OnceLock};

use tauri::webview::PageLoadEvent;
use tauri::window::Color;
use tauri::{AppHandle, Url, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};
use tauri_plugin_opener::OpenerExt;

/// The dark surface of the theme (`--mat-sys-surface` in `dsw.theme.scss`, dark first). The window
/// paints this before the first page, and the splash page uses the same colour (`splash/splash.html`).
const SURFACE_DARK: Color = Color(0x08, 0x09, 0x0a, 0xff);

/// Builds the main window hidden, on the splash page with the launch token injected. It is shown
/// when the first page has finished loading, so it never flashes white before the first paint.
pub(crate) fn create(
    app: &AppHandle,
    port: &Arc<OnceLock<u16>>,
    token: &str,
) -> tauri::Result<WebviewWindow> {
    WebviewWindowBuilder::new(app, "main", WebviewUrl::App("splash.html".into()))
        .title(app.package_info().name.clone())
        .inner_size(1200.0, 800.0)
        .min_inner_size(900.0, 600.0)
        .visible(false)
        .background_color(SURFACE_DARK)
        .initialization_script(format!("window.__APP_TOKEN__ = {token:?};"))
        .on_navigation(navigation_guard(app.clone(), Arc::clone(port)))
        .on_page_load(|window, payload| {
            if payload.event() == PageLoadEvent::Finished {
                if let Err(err) = window.show() {
                    eprintln!("failed to show main window: {err}");
                }
            }
        })
        .build()
}

/// Returns `true` only for `http` and `https` URLs allowed to open in the system browser.
fn opens_in_browser(url: &Url) -> bool {
    matches!(url.scheme(), "http" | "https")
}

/// Returns `true` for the app's own splash origin with no explicit port.
fn is_own_origin(url: &Url) -> bool {
    url.port().is_none()
        && matches!(
            (url.scheme(), url.host_str()),
            ("tauri", Some("localhost")) | ("http" | "https", Some("tauri.localhost"))
        )
}

/// Allows the splash origin and the backend origin; `http`/`https` URLs open in the browser, all other schemes are cancelled.
fn navigation_guard(app: AppHandle, port: Arc<OnceLock<u16>>) -> impl Fn(&Url) -> bool {
    move |url| {
        let own = is_own_origin(url);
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
        if opens_in_browser(url) {
            if let Err(err) = app.opener().open_url(url.as_str(), None::<&str>) {
                eprintln!("failed to open external URL: {err}");
            }
        } else if cfg!(debug_assertions) {
            eprintln!(
                "blocked navigation with disallowed scheme: {}",
                url.scheme()
            );
        }
        false
    }
}

/// Formats the fatal startup dialog body, including a stderr tail when available.
fn failure_message(reason: &str, log_dir: Option<&Path>, stderr_tail: &str) -> String {
    let trimmed = reason.trim_end_matches('.');
    let details = match log_dir.filter(|dir| !dir.as_os_str().is_empty()) {
        Some(dir) => format!("Details are in {}", dir.join("app.log").display()),
        None => "The log folder could not be determined.".to_string(),
    };
    if stderr_tail.is_empty() {
        format!("{trimmed}.\n\n{details}")
    } else {
        format!("{trimmed}.\n\nBackend stderr:\n{stderr_tail}\n\n{details}")
    }
}

/// Shows a fatal startup error dialog and exits the application.
pub(crate) fn fail(app: &AppHandle, log_dir: Option<&Path>, reason: &str, stderr_tail: &str) {
    app.dialog()
        .message(failure_message(reason, log_dir, stderr_tail))
        .title("The app could not start")
        .kind(MessageDialogKind::Error)
        .blocking_show();
    app.exit(1);
}

/// Shows the "Backend stopped" dialog; returns `true` when the user chooses Restart.
pub(crate) fn confirm_restart(app: &AppHandle, log_dir: &Path) -> bool {
    let log = log_dir.join("app.log");
    app.dialog()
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
        .blocking_show()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn opens_in_browser_allows_only_http_and_https() {
        for allowed in [
            "http://example.com",
            "https://example.com/path?a=1",
            "HTTP://EXAMPLE.COM",
            "HTTPS://example.com",
        ] {
            let url = Url::parse(allowed).expect("valid URL");
            assert!(opens_in_browser(&url), "expected {allowed} to open");
        }
        for blocked in [
            "file:///etc/passwd",
            "ms-settings:display?foo=bar",
            "smb://server/share",
            "vscode://file/tmp/a",
            "javascript:alert(1)",
            "data:text/html,hi",
            "mailto:user@example.com",
            "tauri://localhost/",
            "ftp://example.com/file",
        ] {
            let url = Url::parse(blocked).expect("valid URL");
            assert!(!opens_in_browser(&url), "expected {blocked} to be blocked");
        }
    }

    #[test]
    fn is_own_origin_rejects_explicit_ports() {
        for allowed in [
            "tauri://localhost/splash.html",
            "http://tauri.localhost/",
            "https://tauri.localhost/splash.html",
            "http://tauri.localhost:80/",
            "https://tauri.localhost:443/",
        ] {
            let url = Url::parse(allowed).expect("valid URL");
            assert!(is_own_origin(&url), "expected {allowed} to be own origin");
        }
        for rejected in [
            "tauri://localhost:1234/splash.html",
            "http://tauri.localhost:8080/",
            "https://tauri.localhost:8443/",
            "http://tauri.localhost:443/",
            "https://tauri.localhost:80/",
            "http://127.0.0.1:8080/",
            "http://example.com/",
        ] {
            let url = Url::parse(rejected).expect("valid URL");
            assert!(
                !is_own_origin(&url),
                "expected {rejected} not to be own origin"
            );
        }
    }

    #[test]
    fn failure_message_includes_stderr_only_when_non_empty() {
        let log_dir = Path::new("/tmp/logs");
        let without = failure_message("backend stopped", Some(log_dir), "");
        assert!(!without.contains("Backend stderr:"));
        assert!(without.contains("backend stopped."));
        assert!(without.contains("/tmp/logs/app.log"));

        let with = failure_message("backend stopped.", Some(log_dir), "boom");
        assert!(with.contains("backend stopped."));
        assert!(with.contains("Backend stderr:\nboom"));
        assert!(with.contains("/tmp/logs/app.log"));
    }

    #[test]
    fn failure_message_omits_log_path_when_log_dir_is_unknown() {
        let none = failure_message("backend stopped", None, "");
        assert!(!none.contains("app.log"));
        assert!(!none.contains("Details are in"));
        assert!(none.contains("The log folder could not be determined."));

        let empty = failure_message("backend stopped", Some(Path::new("")), "boom");
        assert!(!empty.contains("app.log"));
        assert!(!empty.contains("Details are in"));
        assert!(empty.contains("Backend stderr:\nboom"));
        assert!(empty.contains("The log folder could not be determined."));
    }
}
