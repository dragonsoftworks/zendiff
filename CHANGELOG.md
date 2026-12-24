# Changelog

All notable changes to ZenDiff. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Changed
- Every screen is drawn from one shared set of parts, so buttons, fields, rows and spacing match across the app.
- The theme control in the top bar shows System, Light and Dark side by side.
- Inbox rows show the age, the repository tag and the link to the pull request together at the right edge.

### Fixed
- Links and inline code in Markdown no longer carry a stray space at their ends.

## [1.2.0] - 2026-12-21

### Added
- Inbox filter: `repo:` and `author:` qualifiers, a clickable repository tag, and a hint panel that lists the qualifiers with examples.
- Copy code button on Markdown code blocks.
- Syntax highlighting in Markdown code blocks and diffs using the shared design theme.
- The review page now has the same interactive connection switcher as the inbox.
- The connection form warns before you leave with unsaved edits.
- Reviewer chips show their own status in a tooltip; the rename header shows git's rename form with the shared parts once.

### Changed
- Faster typing in the inbox filter and smoother files pane on large pull requests: rows are prepared once, not on every keystroke.
- The desktop window starts hidden in dark mode behind a splash screen until the app is ready.
- Azure DevOps group reviewer names drop their leading `[scope]\` prefix.
- Files in a `docs` folder and root `LICENSE`, `CHANGELOG` and `NOTICE` files group under Other; app images stay under Application code.
- The skipped-files note now uses proper singular/plural wording.
- A background step that fails (such as announcing a theme change) is retried every minute instead of waiting for the next start, and finished steps no longer pile up in the local database.
- The files sidebar marks renames with an icon instead of a Renamed badge.
- Tooltips and focus rings follow the shared design guidelines; inbox filter toggles wrap instead of scrolling sideways.
- Connections are saved last-write-wins; the app theme reaches the window after a save commits.

### Fixed
- Failed copy, theme, file and project-list loads, and failed code highlighting, are reported with their cause instead of being dropped.
- A failed draft load no longer hides its cause; the error message from Azure DevOps reaches the debug log.
- Server errors (5xx) always show the same generic message; no exception text reaches the screen.
- Vote events read in words and are centred; Reply lines up with the comment text; inline icons sit on the text line in buttons.

## [1.1.0] - 2026-12-21

### Added
- Project picker: once the server URL and token are filled, the Project field offers the projects the token can see, filtered as you type. A single project is prefilled; free text still works, a check confirms a known project, and a quiet hint shows when the list cannot be loaded.

### Changed
- Code is drawn in JetBrains Mono SemiBold (bundled, OFL), without ligatures.
- The welcome page shows the ZenDiff mark.
- The window title bar follows the app's theme; the window has a minimum size (900×600).
- The diff uses Monaco's own look, configured only through its API: no scrollbars, Monaco's change signs and word highlights.
- macOS 14 Sonoma or later is required (the installer says so on older systems).

### Fixed
- The packaged app's diff showed no line numbers, change colours or +/- marks, and its hidden-lines bars overlapped code: Monaco's stylesheet is now linked by an absolute URL (the production build left it unlinked).
- macOS matches Linux and Windows: form fields use the app font.

## [1.0.0] - 2026-12-20

First release: a calm, keyboard-first desktop reviewer for Azure DevOps pull requests.

### Connections
- Connect to Azure DevOps with a server URL, project and personal access token; the token is checked before it is saved and kept only in the OS keychain.
- Several connections; switch from the top bar, and picking one opens its inbox. Manage, edit and delete them on one page.

### Inbox (`/inbox`)
- Open pull requests of the active project with repo tag, author, branches, comments, reviewers and age.
- Fuzzy text filter (`/`, Ctrl/⌘+K) and quick filters: All, Created by me, Requires my approval.
- Arrows and `j`/`k` walk the list; Enter or a click opens the review.
- Calm skeleton, empty, error and token-rejected states.

### Review (`/review/<repo>/<id>`)
- Header: title, repo, author, `target ← source`, reviewers with their votes; approve, approve with suggestions, wait for author, reject.
- Files pane: Overview plus changed files grouped by folder, with a filter and Viewed marks that clear when a push changes the file (`v`).
- Monaco diff, split or unified (`u`), wrapped lines, `+N −M` per file; every file is prefetched after the open one.
- Comment threads inline in the code: new threads from a line number, replies, resolve and reopen, Markdown rendering. Drafts are saved locally.
- Navigation: `n`/`p` next change, `]`/`[` next comment, `r` refresh, Esc back to the inbox; `?` lists every key.
- One calm skeleton while loading and no layout shift.

### App
- Light and dark theme (default dark), stored with the other settings in local SQLite.
- Desktop builds for Windows, macOS and Linux (Tauri 2 shell with a bundled Java runtime).
