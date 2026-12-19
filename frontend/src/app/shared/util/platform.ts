/** True on macOS and iOS, where the shortcut key is ⌘ instead of Ctrl. */
export function isApplePlatform(): boolean {
  return /mac|iphone|ipad/i.test(navigator.userAgent);
}
