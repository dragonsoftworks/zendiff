<h1 align="center">
  <img src="src-tauri/icons/icon.png" alt="" width="56" valign="middle">&nbsp;ZenDiff
</h1>

<p align="center">
  <b>Pull request review, without the noise.</b><br>
  A calm, private, keyboard-first desktop app for reviewing pull requests. Your inbox, the diff and its comment threads in
  one quiet window. Azure DevOps today, more Git hosts to follow.
</p>

<p align="center">
  <a href="LICENSE"><img alt="License: Apache-2.0" src="https://img.shields.io/badge/license-Apache--2.0-blue"></a>
  <img alt="macOS, Windows and Linux" src="https://img.shields.io/badge/desktop-macOS%20%C2%B7%20Windows%20%C2%B7%20Linux-2be09b">
  <img alt="Built with Tauri 2" src="https://img.shields.io/badge/shell-Tauri%202-24c8db?logo=tauri&logoColor=white">
  <img alt="Spring Boot 4" src="https://img.shields.io/badge/backend-Spring%20Boot%204-6db33f?logo=springboot&logoColor=white">
  <img alt="Angular" src="https://img.shields.io/badge/frontend-Angular-dd0031?logo=angular&logoColor=white">
</p>

<p align="center">
  <a href="#install"><b>Install</b></a>
  ·
  <a href="#keyboard">Keyboard</a>
  ·
  <a href="#build-from-source">Build</a>
  ·
  <a href="CHANGELOG.md">Changelog</a>
  ·
  <a href="LICENSE">Licence</a>
</p>

<p align="center">
  <img src="docs/screenshots/review.png" alt="Reviewing a pull request in ZenDiff: split Monaco diff with the file list">
</p>

## Why ZenDiff?

Web pull request pages spread a review across tabs, toolbars and reloads. ZenDiff gives the review its own window.

- **Zen.** One screen for the inbox, one for the review. No notifications, no clutter, every action on a key.
- **Private.** Your token stays in the OS keychain, your data in a local file. No telemetry, no ZenDiff server.
- **Fast.** The window paints in about 190 ms; the rest of the pull request is prefetched, so files open instantly.

## Features

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/inbox.png" alt="The inbox: open pull requests with repo, author, reviewers and age">
      <p><b>One quiet inbox.</b> Open pull requests for the project with repo, author, branches, reviewers and
      age. Fuzzy filter with <code>/</code> or <code>Ctrl+K</code>, quick filters for <i>Created by me</i> and
      <i>Requires my approval</i>, and several connections one click apart.</p>
    </td>
    <td width="50%" valign="top">
      <img src="docs/screenshots/overview.png" alt="The review Overview: description and pull request threads">
      <p><b>Threads where you read.</b> Create, reply to, resolve and reopen comment threads inline in the diff
      or in the Overview. Bodies render as sanitized Markdown, drafts are kept locally, and you vote without
      leaving the window.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="docs/screenshots/inbox-light.png" alt="The same inbox in the light theme">
      <p><b>Dark and light.</b> Both themes are tuned for long reading, with diff colours that stay legible in
      either. Your choice is saved locally.</p>
    </td>
    <td width="50%" valign="top">
      <p><b>Keyboard-first.</b> Walk the inbox, jump between files, changes and threads, switch Split or
      Unified, and mark files viewed without the mouse. Press <code>?</code> for the full list.</p>
      <p><b>Monaco diffs, offline.</b> Monaco Editor ships inside the app: wrapped lines, <code>+N −M</code>
      counts, and Viewed marks that clear when a push changes a file.</p>
    </td>
  </tr>
</table>

## Providers

| Provider | Supported |
| :-- | :-: |
| Azure DevOps (Services and Server) | ✅ |
| GitHub | Coming |
| GitLab | Coming |
| Bitbucket | Coming |

## Install

1. Download the installer for your system from [GitHub Releases](https://github.com/dragonsoftworks/zendiff/releases):
   `.dmg` for macOS, `.msi` for Windows, `.deb` or `.AppImage` for Linux.
2. The first builds are not signed yet.
   - **macOS** (14 Sonoma or later, Apple silicon): drag ZenDiff to Applications. If macOS says *"ZenDiff.app" is damaged and can't be opened*, the file
     is fine: macOS says this about unsigned apps downloaded from a browser. Choose **Cancel**, then run once in
     Terminal: `xattr -dr com.apple.quarantine /Applications/ZenDiff.app`
   - **Windows:** choose **More info → Run anyway** in the SmartScreen prompt.
3. Choose **Add connection** and enter your server URL (`https://dev.azure.com/your-organization`, or an on-premises
   collection such as `https://devops.example.com/tfs/DefaultCollection`), the project, and a Personal Access Token
   with the **Code (Read & Write)** scope.

ZenDiff checks the token before saving and keeps it in the OS keychain (on Linux: GNOME Keyring or KWallet); it is
never shown again. Add as many organizations or projects as you like and switch between them from the top bar.

## Keyboard

Press `?` anywhere outside a text field for the full list; each screen's footer shows its own hints.

| Key | Inbox | Review |
|---|---|---|
| `/` or `⌘K` / `Ctrl+K` | Focus filter | Focus file filter |
| `↑` / `↓`, `j` / `k` | Move selection | Next / previous file |
| `PgUp` / `PgDn` | Move selection by a page | — |
| `Home` / `End` | Jump to first or last | — |
| `Enter` | Open pull request | Expand collapsed thread |
| `o` | Open pull request | — |
| `Esc` | Clear filter | Back to Inbox (or cancel reply) |
| `r` | Refresh | Refresh |
| `v` | — | Mark file viewed / not viewed |
| `n` / `p` | — | Next / previous change |
| `]` / `[` | — | Next / previous comment |
| `u` | — | Toggle Unified / Split |
| `⌘Enter` / `Ctrl+Enter` | — | Send comment / reply |
| `?` | Show shortcuts | Show shortcuts |

Shortcuts wait while a text field has focus, except `Esc` and `⌘Enter` / `Ctrl+Enter`.

# Build from source

## Layout

| Part | Where | Stack |
| :-- | :-- | :-- |
| Shell | `src-tauri/` | Tauri 2 (Rust): window, OS keychain, starts the backend |
| Backend | `backend/` | Spring Boot 4 on Java 25, SQLite, talks to the Git host |
| Frontend | `frontend/` | Angular, Angular Material, Monaco Editor |

The shell starts the bundled backend on loopback with a per-launch token; the frontend only ever calls that backend.

## Prerequisites

- JDK 25
- Node.js 26 (see [`frontend/.nvmrc`](frontend/.nvmrc))
- Rust with Cargo, and `make`
- The pinned Tauri CLI: `cargo install tauri-cli --version 2.13.1 --locked`

## Build and run

```sh
make desktop-resources      # frontend build, jlinked Java runtime, AOT cache
cd src-tauri
cargo tauri dev             # run the app
cargo tauri build           # or build the package for this platform
```

### Fast loop in the browser

```sh
# backend/
APP_LAUNCH_TOKEN=dev APP_DATA_DIR=./.data APP_LOG_DIR=./.data/logs \
  ./mvnw spring-boot:run -Dspring-boot.run.arguments=--server.port=8080

# frontend/ (the dev proxy adds the launch token)
npm start
```

## Licence

Apache-2.0, copyright 2026 [Dimitrios Bouzoukas](https://github.com/imbacraft) (Dragon Softworks). See [LICENSE](LICENSE).

Bundled font: [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono) 2.304 (SIL Open Font License 1.1, `frontend/public/assets/fonts/OFL.txt`).
