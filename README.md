<p align="center">
  <img src="src-tauri/icons/icon.png" alt="ZenDiff" width="120">
</p>

<h1 align="center">A calm, keyboard-first desktop reviewer for Azure DevOps pull requests</h1>
<p align="center">
  Connect once, filter open pull requests locally, and read diffs with inline comments in Monaco Editor.
</p>

## Why ZenDiff?

Browser pull request pages spread a review across tabs, toolbars and slow reloads. Full Git clients bring branches, commits and pipelines you do not need when you only want to read a change and leave a note.

**ZenDiff keeps the review loop quiet and local-first.**

- **Keyboard-first.** Walk the inbox, filter files, jump between changes and comment threads, toggle Unified or Split diff, and mark files viewed without leaving the keyboard. Press `?` for the full list.
- **Fast on screen.** The window paints in about 190 ms and the bundled backend is ready in about 2.5 s. After you open a file, the rest of the pull request is prefetched, so moving between files is instant.
- **Monaco diffs, offline.** Monaco Editor and its workers are bundled inside the app. Split and Unified views, wrapped lines, `+N −M` counts, and Viewed marks that clear when a push changes a file all work without a browser.
- **Inline threads and drafts.** Read, create, reply to, resolve and reopen comment threads inline in the diff or in the Overview. Comment bodies render as sanitized Markdown, and drafts are saved locally.
- **Private by default.** Your personal access token lives only in the OS keychain. Settings, drafts and viewed marks stay in a local SQLite file. The app talks only to your Azure DevOps server over HTTPS (and its own loopback backend). There is no telemetry, no analytics, and no crash reporting; external images in Markdown are not loaded.
- **Multiple connections.** Switch between Azure DevOps organizations or projects from the inbox top bar. Tokens are checked before saving, and expired or revoked tokens prompt you to reconnect.

## Support & maturity

Version `1.0.0` is not yet released.

**What works today**
- **Provider:** Azure DevOps only (cloud `https://dev.azure.com/...` and on-premises server/collection URLs over HTTPS).
- **Inbox (`/inbox`):** open pull requests for the active project with repo tag, author, branches, comments, reviewers and age. Client-side fuzzy filter (`/`, `Ctrl+K` / `⌘K`) and quick filters (`All`, `Created by me`, `Requires my approval`).
- **Review (`/review/<repo>/<id>`):** PR Overview (description and PR-level threads), folder-grouped file list with filter and Viewed marks (`v`), Monaco diff (Split or Unified), inline comment threads with Markdown and local drafts, and review decisions (Approve, Approve with suggestions, Wait for author, Reject, Reset).
- **Themes:** dark (default) and light, saved locally in SQLite.

**Current limits**
- **End-to-end verification:** tested end to end against a recorded stub of the Azure DevOps API. A round trip against a real organization is still pending.
- **Packages:** unsigned for now. No downloadable release exists yet; releases will be published after `v1.0.0`.
- **Single provider:** the internal model is provider-neutral, but Azure DevOps is the only implemented provider.

## Platforms

| Platform | Status | Notes |
|---|:---:|---|
| Linux | ✅ | Builds and runs |
| macOS (`.dmg`) | ⚠️ | Builds in CI; not yet verified on macOS; unsigned |
| Windows (`.msi`) | ⚠️ | Builds in CI; not yet verified on Windows; unsigned |

## See it in action

Screenshots below are taken from the app running against a stub Azure DevOps API.

### Inbox (dark)

![ZenDiff inbox in dark theme](docs/screenshots/inbox.png)

### Review with split diff

![ZenDiff review with split Monaco diff](docs/screenshots/review.png)

### Review overview

![ZenDiff review overview](docs/screenshots/overview.png)

### Inbox (light)

![ZenDiff inbox in light theme](docs/screenshots/inbox-light.png)

## Quick start

There is no installer download yet. Release builds will be attached to GitHub Releases after `v1.0.0`.

### Build from source

Requirements:
- **JDK 25**
- **Node.js 26** (see [`frontend/.nvmrc`](frontend/.nvmrc))
- **Rust** and Cargo
- **`make`**

Install the pinned Tauri CLI once:

```sh
cargo install tauri-cli --version 2.13.1 --locked
```

Build the frontend, jlinked Java runtime and AOT cache:

```sh
make desktop-resources
```

Then run in development mode or build a desktop package from `src-tauri/`:

```sh
cd src-tauri
cargo tauri dev
# or
cargo tauri build
```

### Add a connection

On first launch, select **Add connection** and fill in:
1. **Provider:** Azure DevOps.
2. **Server URL:** an HTTPS URL — for example `https://dev.azure.com/your-organization` or an on-premises collection URL such as `https://devops.example.com/tfs/DefaultCollection`.
3. **Project:** the Azure DevOps project name.
4. **Personal access token:** create a PAT with the **`Code (Read & Write)`** scope. Read access and identity are checked before saving; if write permission (`vso.code_write`) is missing, the first comment or vote reports it.

Your token is stored only in the OS keychain and is never shown again after saving.

## Keyboard reference

Press `?` anywhere outside a text field to open the same list inside ZenDiff. The footer on each screen also shows its active shortcut hints.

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

Shortcuts do not fire while a text field has focus, except `Esc` and `⌘Enter` / `Ctrl+Enter`.

## Further reading

- [CHANGELOG.md](CHANGELOG.md): release notes and feature list for `1.0.0`.
- [docs/desktop.md](docs/desktop.md): desktop architecture, runtime and packaging rules.
- [CLAUDE.md](CLAUDE.md): contributor notes, checks and local development commands.

## Author & Licence

[Dimitrios Bouzoukas](https://github.com/imbacraft) (Dragon Softworks).

Apache-2.0, copyright 2026 Dimitrios Bouzoukas (Dragon Softworks). See [LICENSE](LICENSE).
