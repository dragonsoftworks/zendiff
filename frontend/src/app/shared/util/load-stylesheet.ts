// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-258-g327d808f; rerun bin/preset.
const loading = new Map<string, Promise<void>>();

/**
 * Adds one same-origin `<link rel="stylesheet">` and resolves when it has loaded; a second call for the same URL shares
 * the first. Rejects when the sheet fails to load, and a later call tries again, or when the URL has another origin.
 *
 * Only for a library that ships its own stylesheet and loads lazily; an app's own styles live in `styleUrl` files and
 * the build's global styles.
 */
export function loadStylesheet(url: string): Promise<void> {
  if (!URL.canParse(url, document.baseURI))
    return Promise.reject(new Error(`Not a stylesheet URL: ${url}`));
  const parsed = new URL(url, document.baseURI);
  if (parsed.origin !== location.origin)
    return Promise.reject(
      new Error(`A stylesheet of another origin is refused: ${url}`),
    );
  const href = parsed.toString();
  let sheet = loading.get(href);
  if (!sheet) {
    sheet = new Promise((resolve, reject) => {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = href;
      link.addEventListener("load", () => {
        resolve();
      });
      link.addEventListener("error", () => {
        loading.delete(href);
        link.remove();
        reject(new Error(`The stylesheet did not load: ${url}`));
      });
      document.head.append(link);
    });
    loading.set(href, sheet);
  }
  return sheet;
}
