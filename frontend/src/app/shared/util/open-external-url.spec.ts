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
      expect(openExternalUrl("https://example.test/pr/42")).toBe(true);
      expect(openExternalUrl("http://example.test/pr/7")).toBe(true);
      expect(clicked).toEqual([
        { href: "https://example.test/pr/42", target: "" },
        { href: "http://example.test/pr/7", target: "" },
      ]);
    } finally {
      spy.mockRestore();
    }
  });

  it("ignores missing or non-http(s) URLs without clicking", () => {
    const spy = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => undefined);
    try {
      for (const bad of [
        undefined,
        "",
        "javascript:alert(1)",
        "data:text/html,hi",
        "file:///etc/passwd",
        "/relative/path",
      ]) {
        expect(openExternalUrl(bad)).toBe(false);
      }
      expect(spy).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });
});
