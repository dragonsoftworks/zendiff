import { safeHttpUrl } from "./app-error";

/**
 * Opens an `http:` or `https:` URL through a plain anchor click (no target attribute),
 * so the desktop navigation handler forwards it to the system browser.
 * Returns `true` when the link was opened, `false` when the URL was missing or unsafe.
 */
export function openExternalUrl(url: string | undefined): boolean {
  const safe = safeHttpUrl(url);
  if (safe === undefined) {
    return false;
  }
  const link = document.createElement("a");
  link.href = safe;
  link.click();
  return true;
}
