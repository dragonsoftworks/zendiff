// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-258-g327d808f; rerun bin/preset.
import { loadStylesheet } from "./load-stylesheet";

const links = (path: string): HTMLLinkElement[] => [
  ...document.head.querySelectorAll<HTMLLinkElement>(
    `link[rel="stylesheet"][href$="${path}"]`,
  ),
];

describe("loadStylesheet", () => {
  afterEach(() => {
    document.head.querySelectorAll("link").forEach((link) => {
      link.remove();
    });
  });

  it("adds one link for a URL and resolves every caller on load", async () => {
    const first = loadStylesheet("/once.css");
    const second = loadStylesheet("/once.css");
    expect(links("/once.css").length).toBe(1);
    links("/once.css")[0]?.dispatchEvent(new Event("load"));
    await expect(first).resolves.toBeUndefined();
    await expect(second).resolves.toBeUndefined();
    await loadStylesheet("/once.css");
    expect(links("/once.css").length).toBe(1);
  });

  it("rejects on error, removes the link and tries again on the next call", async () => {
    const failed = loadStylesheet("/broken.css");
    links("/broken.css")[0]?.dispatchEvent(new Event("error"));
    await expect(failed).rejects.toThrow("did not load");
    expect(links("/broken.css").length).toBe(0);
    const retry = loadStylesheet("/broken.css");
    expect(links("/broken.css").length).toBe(1);
    links("/broken.css")[0]?.dispatchEvent(new Event("load"));
    await expect(retry).resolves.toBeUndefined();
  });

  it("refuses another origin and a malformed URL without adding a link", async () => {
    for (const bad of [
      "https://elsewhere.example/a.css",
      "//elsewhere.example/a.css",
      "data:text/css,a{}",
      "http://",
    ]) {
      await expect(loadStylesheet(bad)).rejects.toThrow();
    }
    expect(document.head.querySelectorAll("link").length).toBe(0);
  });
});
