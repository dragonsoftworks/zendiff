import { ChangeDetectionStrategy, Component } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { ReviewShortcutsDirective } from "./review-shortcuts.directive";
import {
  INBOX_SHORTCUTS,
  InboxShortcutAction,
  KeyMod,
  REVIEW_SHORTCUTS,
  ReviewComposerAction,
  ReviewShortcutAction,
  SHORTCUT_SECTIONS,
  ShortcutHandler,
  formatShortcutKeys,
} from "./shortcut-keymap";
import type { DirectiveShortcutEntry, KeyBinding } from "./shortcut-keymap";
import { ShortcutSheetDialogComponent } from "./shortcut-sheet-dialog.component";

@Component({
  imports: [ReviewShortcutsDirective],
  template: `<div appReviewShortcuts (shortcut)="actions.push($event)"></div>`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class ReviewHostComponent {
  readonly actions: ReviewShortcutAction[] = [];
}

function bindingToEventInit(binding: KeyBinding): KeyboardEventInit {
  return {
    key: binding.key,
    metaKey: binding.mod === KeyMod.Primary,
    bubbles: true,
    cancelable: true,
  };
}

function sheetKeysForSection(
  root: HTMLElement,
  heading: string,
): readonly string[] {
  const section = Array.from(root.querySelectorAll("section.group")).find(
    (el) => el.querySelector("h3")?.textContent?.trim() === heading,
  );
  if (section === undefined) {
    throw new Error(`Missing shortcut section: ${heading}`);
  }
  return Array.from(section.querySelectorAll("dt")).map(
    (dt) => dt.textContent?.trim() ?? "",
  );
}

describe("ShortcutSheetDialogComponent", () => {
  it("lists every key the inbox handles, including paging and jump keys", () => {
    const fixture = TestBed.createComponent(ShortcutSheetDialogComponent);
    fixture.detectChanges();
    const keys = sheetKeysForSection(
      fixture.nativeElement as HTMLElement,
      "Inbox",
    );
    expect(keys).toContain("PgUp / PgDn");
    expect(keys).toContain("Home / End");
    expect(keys).toContain("Enter");
    expect(keys).toContain("o");
  });

  it("groups entries by Inbox and Review directly from the shared keymap definitions", () => {
    const fixture = TestBed.createComponent(ShortcutSheetDialogComponent);
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const headings = Array.from(root.querySelectorAll("h3")).map((h) =>
      h.textContent?.trim(),
    );
    expect(headings).toEqual(["Inbox", "Review"]);

    for (const section of SHORTCUT_SECTIONS) {
      const rendered = sheetKeysForSection(root, section.title());
      const expected = section.entries.map((entry) =>
        formatShortcutKeys(entry),
      );
      expect(rendered).toEqual(expected);
    }
  });

  it("formats platform-specific modifier labels for Apple and non-Apple platforms", () => {
    const filter = INBOX_SHORTCUTS.find((e) => e.id === "filter");
    const send = REVIEW_SHORTCUTS.find((e) => e.id === "sendComment");
    expect(filter?.keys(true)).toBe("/  ⌘K");
    expect(filter?.keys(false)).toBe("/  Ctrl+K");
    expect(send?.keys(true)).toBe("⌘Enter");
    expect(send?.keys(false)).toBe("Ctrl+Enter");
  });
});

describe("Shortcut keymap completeness", () => {
  it("covers every InboxShortcutAction enum value in INBOX_SHORTCUTS and vice versa", () => {
    const mapped = new Set<string>(
      INBOX_SHORTCUTS.flatMap((entry) => entry.bindings.map((b) => b.action)),
    );
    expect(mapped).toEqual(new Set(Object.values(InboxShortcutAction)));
  });

  it("maps every ReviewShortcutAction to the directive and keeps SendComment in the composer", () => {
    const fixture = TestBed.createComponent(ReviewHostComponent);
    fixture.detectChanges();
    const host = fixture.componentInstance;

    const directiveEntries = REVIEW_SHORTCUTS.filter(
      (entry): entry is DirectiveShortcutEntry<ReviewShortcutAction> =>
        entry.handledBy === ShortcutHandler.Directive,
    );
    const composerEntries = REVIEW_SHORTCUTS.filter(
      (entry) => entry.handledBy === ShortcutHandler.Composer,
    );

    const emittedActions = new Set<ReviewShortcutAction>();
    for (const entry of directiveEntries) {
      for (const binding of entry.bindings) {
        host.actions.length = 0;
        const event = new KeyboardEvent("keydown", bindingToEventInit(binding));
        document.body.dispatchEvent(event);
        expect(host.actions).toEqual([binding.action]);
        emittedActions.add(binding.action);
      }
    }
    expect(emittedActions).toEqual(
      new Set(Object.values(ReviewShortcutAction)),
    );

    const composerActions = new Set<string>();
    for (const entry of composerEntries) {
      for (const binding of entry.bindings) {
        host.actions.length = 0;
        const event = new KeyboardEvent("keydown", bindingToEventInit(binding));
        document.body.dispatchEvent(event);
        expect(host.actions).toEqual([]);
        expect(event.defaultPrevented).toBe(false);
        composerActions.add(binding.action);
      }
    }
    expect(composerActions).toEqual(
      new Set(Object.values(ReviewComposerAction)),
    );
  });
});
