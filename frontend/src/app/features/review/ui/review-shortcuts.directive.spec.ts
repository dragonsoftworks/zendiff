import { ChangeDetectionStrategy, Component } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { ReviewShortcutsDirective } from "./review-shortcuts.directive";
import { ReviewShortcutAction } from "./shortcut-keymap";

@Component({
  imports: [ReviewShortcutsDirective],
  template: `<div appReviewShortcuts (shortcut)="onShortcut($event)"></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class HostComponent {
  readonly actions: ReviewShortcutAction[] = [];

  onShortcut(action: ReviewShortcutAction): void {
    this.actions.push(action);
  }
}

function setup() {
  const fixture = TestBed.createComponent(HostComponent);
  fixture.detectChanges();
  return { fixture, host: fixture.componentInstance };
}

function press(target: EventTarget, init: KeyboardEventInit): KeyboardEvent {
  const event = new KeyboardEvent("keydown", {
    bubbles: true,
    cancelable: true,
    ...init,
  });
  target.dispatchEvent(event);
  return event;
}

const ALL_REVIEW_KEYS: readonly [string, ReviewShortcutAction][] = [
  ["Escape", ReviewShortcutAction.BackOrCancel],
  ["r", ReviewShortcutAction.Refresh],
  ["o", ReviewShortcutAction.OpenExternal],
  ["j", ReviewShortcutAction.NextFile],
  ["k", ReviewShortcutAction.PrevFile],
  ["n", ReviewShortcutAction.NextChange],
  ["p", ReviewShortcutAction.PrevChange],
  ["]", ReviewShortcutAction.NextThread],
  ["[", ReviewShortcutAction.PrevThread],
  ["c", ReviewShortcutAction.Comment],
  ["u", ReviewShortcutAction.ToggleDiffMode],
  ["Enter", ReviewShortcutAction.ExpandThread],
  ["?", ReviewShortcutAction.Sheet],
];

describe("ReviewShortcutsDirective keys", () => {
  it.each(ALL_REVIEW_KEYS)(
    "emits the typed action and prevents default for %s",
    (key, expected) => {
      const { host } = setup();
      const event = press(document.body, { key });
      expect(event.defaultPrevented).toBe(true);
      expect(host.actions).toEqual([expected]);
    },
  );

  it("ignores Cmd+Enter and Ctrl+Enter because the composer owns sending", () => {
    const { host } = setup();
    const meta = press(document.body, { key: "Enter", metaKey: true });
    const ctrl = press(document.body, { key: "Enter", ctrlKey: true });
    expect(meta.defaultPrevented).toBe(false);
    expect(ctrl.defaultPrevented).toBe(false);
    expect(host.actions).toEqual([]);
  });

  it("ignores modifier combinations for review shortcuts", () => {
    const { host } = setup();
    press(document.body, { key: "r", ctrlKey: true });
    press(document.body, { key: "o", metaKey: true });
    press(document.body, { key: "j", altKey: true });
    press(document.body, { key: "Escape", ctrlKey: true });
    press(document.body, { key: "Escape", metaKey: true });
    press(document.body, { key: "Escape", altKey: true });
    expect(host.actions).toEqual([]);
  });
});

describe("ReviewShortcutsDirective text-field and overlay rules", () => {
  it("suppresses all shortcuts except Esc while a text field has focus", () => {
    const { host } = setup();
    const input = document.createElement("input");
    const textarea = document.createElement("textarea");
    const select = document.createElement("select");
    const editable = document.createElement("div");
    editable.setAttribute("contenteditable", "true");
    document.body.append(input, textarea, select, editable);

    try {
      for (const el of [input, textarea, select, editable]) {
        for (const [key] of ALL_REVIEW_KEYS) {
          if (key === "Escape") {
            continue;
          }
          const event = press(el, { key });
          expect(event.defaultPrevented).toBe(false);
        }
        press(el, { key: "Enter", metaKey: true });
        press(el, { key: "Enter", ctrlKey: true });
      }
      expect(host.actions).toEqual([]);

      const escFromInput = press(input, { key: "Escape" });
      expect(escFromInput.defaultPrevented).toBe(true);
      expect(host.actions).toEqual([ReviewShortcutAction.BackOrCancel]);
    } finally {
      input.remove();
      textarea.remove();
      select.remove();
      editable.remove();
    }
  });

  it("suppresses every key including Esc inside an open overlay", () => {
    const { host } = setup();
    const selectors = [
      ["div", "role", "menu"],
      ["div", "role", "dialog"],
      ["div", "class", "cdk-overlay-pane"],
    ] as const;

    for (const [tag, attr, value] of selectors) {
      const overlay = document.createElement(tag);
      overlay.setAttribute(attr, value);
      const child = document.createElement("button");
      overlay.appendChild(child);
      document.body.appendChild(overlay);
      try {
        for (const [key] of ALL_REVIEW_KEYS) {
          const event = press(child, { key });
          expect(event.defaultPrevented).toBe(false);
        }
      } finally {
        overlay.remove();
      }
    }
    expect(host.actions).toEqual([]);
  });
});

describe("ReviewShortcutsDirective control suppression", () => {
  it("ignores already-prevented events including Esc from a composer", () => {
    const { host } = setup();
    const textarea = document.createElement("textarea");
    document.body.appendChild(textarea);
    try {
      const prevented = new KeyboardEvent("keydown", {
        key: "Escape",
        bubbles: true,
        cancelable: true,
      });
      prevented.preventDefault();
      textarea.dispatchEvent(prevented);
      expect(host.actions).toEqual([]);
    } finally {
      textarea.remove();
    }
  });

  it("does not emit ExpandThread when Enter is pressed on interactive controls", () => {
    const { host } = setup();
    const button = document.createElement("button");
    const link = document.createElement("a");
    const roleBtn = document.createElement("div");
    roleBtn.setAttribute("role", "button");
    const tabs = document.createElement("div");
    tabs.setAttribute("role", "tablist");
    const tab = document.createElement("div");
    tabs.appendChild(tab);
    document.body.append(button, link, roleBtn, tabs);
    try {
      for (const el of [button, link, roleBtn, tab]) {
        const event = press(el, { key: "Enter" });
        expect(event.defaultPrevented).toBe(false);
      }
      expect(host.actions).toEqual([]);
    } finally {
      button.remove();
      link.remove();
      roleBtn.remove();
      tabs.remove();
    }
  });
});

describe("ReviewShortcutsDirective lifecycle", () => {
  it("removes its document keydown listener when destroyed", () => {
    const { fixture, host } = setup();
    press(document.body, { key: "j" });
    expect(host.actions).toEqual([ReviewShortcutAction.NextFile]);

    fixture.destroy();
    const event = press(document.body, { key: "k" });
    expect(event.defaultPrevented).toBe(false);
    expect(host.actions).toEqual([ReviewShortcutAction.NextFile]);
  });
});
