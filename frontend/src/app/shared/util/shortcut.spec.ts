// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
import { hasModifier, isCommandChord, isEditableTarget } from "./shortcut";

function key(init: KeyboardEventInit): KeyboardEvent {
  return new KeyboardEvent("keydown", init);
}

describe("hasModifier", () => {
  it.each([{ ctrlKey: true }, { metaKey: true }, { altKey: true }])(
    "is true with %j",
    (init) => {
      expect(hasModifier(key(init))).toBe(true);
    },
  );

  it("is false for a bare key and for Shift alone", () => {
    expect(hasModifier(key({}))).toBe(false);
    expect(hasModifier(key({ shiftKey: true }))).toBe(false);
  });

  it("reads a mouse event the same way", () => {
    expect(hasModifier(new MouseEvent("click", { metaKey: true }))).toBe(true);
    expect(hasModifier(new MouseEvent("click"))).toBe(false);
  });
});

describe("isCommandChord", () => {
  it("is true for Ctrl or Meta, with or without Shift", () => {
    expect(isCommandChord(key({ ctrlKey: true }))).toBe(true);
    expect(isCommandChord(key({ metaKey: true, shiftKey: true }))).toBe(true);
  });

  it("is false for a bare key, Alt alone and Ctrl with Alt", () => {
    expect(isCommandChord(key({}))).toBe(false);
    expect(isCommandChord(key({ altKey: true }))).toBe(false);
    expect(isCommandChord(key({ ctrlKey: true, altKey: true }))).toBe(false);
  });
});

describe("isEditableTarget", () => {
  function make(
    tag: string,
    attributes: Record<string, string> = {},
  ): HTMLElement {
    const made = document.createElement(tag);
    for (const [name, value] of Object.entries(attributes)) {
      made.setAttribute(name, value);
    }
    return made;
  }

  it("is false for null, a non-element and a plain element", () => {
    expect(isEditableTarget(null)).toBe(false);
    expect(isEditableTarget(document)).toBe(false);
    expect(isEditableTarget(document.createElement("button"))).toBe(false);
  });

  it.each<[string, Record<string, string>]>([
    ["input", {}],
    ["textarea", {}],
    ["select", {}],
    ["div", { contenteditable: "true" }],
    ["div", { contenteditable: "" }],
    ["div", { role: "listbox" }],
  ])("is true for %s %j", (tag, attributes) => {
    expect(isEditableTarget(make(tag, attributes))).toBe(true);
  });

  it("is true for an element inside an editable region or a listbox", () => {
    const region = make("div", { contenteditable: "true" });
    const list = make("div", { role: "listbox" });
    expect(isEditableTarget(region.appendChild(make("p")))).toBe(true);
    expect(isEditableTarget(list.appendChild(make("a")))).toBe(true);
  });

  it("is false for contenteditable=false", () => {
    expect(isEditableTarget(make("div", { contenteditable: "false" }))).toBe(
      false,
    );
  });
});
