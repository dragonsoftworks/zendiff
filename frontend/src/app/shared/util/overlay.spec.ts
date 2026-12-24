// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
import { inOverlay } from "./overlay";

describe("inOverlay", () => {
  it("returns false for null and non-Element targets", () => {
    expect(inOverlay(null)).toBe(false);
    expect(inOverlay(document)).toBe(false);
    expect(inOverlay(new EventTarget())).toBe(false);
  });

  it("returns false for an element outside any overlay", () => {
    const button = document.createElement("button");
    expect(inOverlay(button)).toBe(false);
  });

  it.each([
    ["class", "cdk-overlay-container"],
    ["role", "dialog"],
    ["role", "menu"],
  ])("returns true inside [%s=%s]", (attr, value) => {
    const root = document.createElement("div");
    root.setAttribute(attr, value);
    const child = document.createElement("button");
    root.appendChild(child);

    expect(inOverlay(root)).toBe(true);
    expect(inOverlay(child)).toBe(true);
  });
});
