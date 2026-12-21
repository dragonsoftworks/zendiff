# demo

The data set behind `make demo` (served by `DemoWorld` and `AzureDevOpsDemoClient` in the backend tests). The unit tests do not use it; they pin `../azuredevops/`.

- `index.json`: project folders, in connection order.
- `<project>/project.json`: organization, project, repositories, pull request ids.
- `<project>/pr-<id>/`: `pr.json` (detail, without description), `description.md`, `threads.json`, `iterations.json`, `changes.json` (one entry per file; `iterations` limits it to some iterations, `skipped` makes a change without path), and `before/` + `after/` file trees.
- Dates written as `"now-PT5H"` (ISO duration) are resolved at startup, so ages stay fresh.
- All names, people and content are invented.
