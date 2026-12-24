// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
/** Returns `url` only when it parses as an `http:` or `https:` URL. */
function safeHttpUrl(url: string | undefined): string | undefined {
  const text = url?.trim();
  if (!text || !URL.canParse(text)) return undefined;
  const parsed = new URL(text);
  return parsed.protocol === "https:" || parsed.protocol === "http:"
    ? parsed.toString()
    : undefined;
}

/**
 * The one way to open an external link (external-links-through-one-helper): only `http:` and `https:` URLs, everything else is refused.
 * Clicks a plain anchor without a target, so the desktop navigation handler forwards it to the system browser.
 * Returns `true` when the link was opened, `false` when the URL was missing or unsafe.
 */
export function openExternalUrl(url: string | undefined): boolean {
  const safe = safeHttpUrl(url);
  if (safe === undefined) return false;
  const link = document.createElement("a");
  link.href = safe;
  link.click();
  return true;
}
