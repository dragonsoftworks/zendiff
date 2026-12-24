// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
import { openExternalUrl } from "./open-external-url";

describe("openExternalUrl", () => {
  it("clicks a plain anchor for http and https URLs", () => {
    const clicked: { href: string; target: string }[] = [];
    const spy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(function (this: HTMLAnchorElement) {
        clicked.push({ href: this.href, target: this.target });
      });
    try {
      expect(openExternalUrl("https://example.test/a")).toBe(true);
      expect(openExternalUrl("http://example.test/b")).toBe(true);
      expect(clicked).toEqual([
        { href: "https://example.test/a", target: "" },
        { href: "http://example.test/b", target: "" },
      ]);
    } finally {
      spy.mockRestore();
    }
  });

  it("refuses missing, non-http(s), relative and malformed URLs without clicking", () => {
    const spy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => undefined);
    try {
      for (const bad of [
        undefined,
        "",
        "javascript:alert(1)",
        " javascript:alert(1)",
        "data:text/html,hi",
        "file:///etc/passwd",
        "/relative/path",
        "http://",
      ]) {
        expect(openExternalUrl(bad)).toBe(false);
      }
      expect(spy).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });
});
