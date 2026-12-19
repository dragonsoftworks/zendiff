// Bundles Monaco's editor worker as a local entry so the component can reference
// it with a relative URL: esbuild's `new Worker(new URL(..., import.meta.url))`
// resolves relative paths only, never package specifiers.
export * from "monaco-editor/editor/editor.worker.js";
