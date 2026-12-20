import { isApplePlatform } from "../../../shared/util/platform";

/** Modifier requirement for a keyboard binding. */
export enum KeyMod {
  Plain = "plain",
  Primary = "primary",
}

/** Identifies which component owns executing a shortcut binding. */
export enum ShortcutHandler {
  Directive = "directive",
  Composer = "composer",
}

/** Actions handled by `InboxShortcutsDirective`. */
export enum InboxShortcutAction {
  Filter = "filter",
  NavigatePrev = "navigatePrev",
  NavigateNext = "navigateNext",
  PagePrev = "pagePrev",
  PageNext = "pageNext",
  JumpStart = "jumpStart",
  JumpEnd = "jumpEnd",
  Clear = "clear",
  Refresh = "refresh",
  OpenReview = "openReview",
  Sheet = "sheet",
}

/** Actions emitted by `ReviewShortcutsDirective`. */
export enum ReviewShortcutAction {
  BackOrCancel = "backOrCancel",
  Refresh = "refresh",
  Filter = "filter",
  ToggleViewed = "toggleViewed",
  NextFile = "nextFile",
  PrevFile = "prevFile",
  NextChange = "nextChange",
  PrevChange = "prevChange",
  NextThread = "nextThread",
  PrevThread = "prevThread",
  ToggleDiffMode = "toggleDiffMode",
  ExpandThread = "expandThread",
  Sheet = "sheet",
}

/** Review shortcuts handled inside the comment composer instead of the directive. */
export enum ReviewComposerAction {
  SendComment = "sendComment",
}

export interface KeyBinding<TAction extends string = string> {
  readonly key: string;
  readonly action: TAction;
  readonly mod?: KeyMod;
  readonly caseInsensitive?: boolean;
}

interface ShortcutEntryBase {
  readonly id: string;
  readonly keys: (apple: boolean) => string;
  readonly label: () => string;
  readonly allowInTextField?: boolean;
}

export interface DirectiveShortcutEntry<
  TAction extends string = string,
> extends ShortcutEntryBase {
  readonly handledBy: ShortcutHandler.Directive;
  readonly bindings: readonly KeyBinding<TAction>[];
}

export interface ComposerShortcutEntry<
  TAction extends string = string,
> extends ShortcutEntryBase {
  readonly handledBy: ShortcutHandler.Composer;
  readonly bindings: readonly KeyBinding<TAction>[];
}

export type ShortcutEntry<
  TDirective extends string = string,
  TComposer extends string = string,
> = DirectiveShortcutEntry<TDirective> | ComposerShortcutEntry<TComposer>;

export interface ShortcutSection {
  readonly id: string;
  readonly title: () => string;
  readonly entries: readonly ShortcutEntry[];
}

export const NAV_IGNORE_SEL =
  "mat-button-toggle-group, [role='radiogroup'], [role='tablist']";
export const ENTER_IGNORE_SEL = `button, a, [role='button'], ${NAV_IGNORE_SEL}`;

const refreshLabel = (): string =>
  $localize`:@@review.shortcuts.refresh:Refresh`;
const sheetLabel = (): string =>
  $localize`:@@review.shortcuts.sheet:Show shortcuts`;

/** Single source of truth for Inbox shortcuts and their sheet rows. */
export const INBOX_SHORTCUTS: readonly DirectiveShortcutEntry<InboxShortcutAction>[] =
  [
    {
      id: "filter",
      handledBy: ShortcutHandler.Directive,
      bindings: [
        { key: "/", action: InboxShortcutAction.Filter },
        {
          key: "k",
          mod: KeyMod.Primary,
          caseInsensitive: true,
          action: InboxShortcutAction.Filter,
        },
      ],
      keys: (apple) => (apple ? "/  ⌘K" : "/  Ctrl+K"),
      label: () => $localize`:@@review.shortcuts.filter:Focus filter`,
    },
    {
      id: "navigate",
      handledBy: ShortcutHandler.Directive,
      bindings: [
        { key: "ArrowUp", action: InboxShortcutAction.NavigatePrev },
        { key: "ArrowDown", action: InboxShortcutAction.NavigateNext },
        { key: "k", action: InboxShortcutAction.NavigatePrev },
        { key: "j", action: InboxShortcutAction.NavigateNext },
      ],
      keys: () => "↑ / ↓  j / k",
      label: () => $localize`:@@review.shortcuts.navigate:Move selection`,
    },
    {
      id: "page",
      handledBy: ShortcutHandler.Directive,
      bindings: [
        { key: "PageUp", action: InboxShortcutAction.PagePrev },
        { key: "PageDown", action: InboxShortcutAction.PageNext },
      ],
      keys: () => "PgUp / PgDn",
      label: () => $localize`:@@review.shortcuts.page:Move selection by a page`,
    },
    {
      id: "ends",
      handledBy: ShortcutHandler.Directive,
      bindings: [
        { key: "Home", action: InboxShortcutAction.JumpStart },
        { key: "End", action: InboxShortcutAction.JumpEnd },
      ],
      keys: () => "Home / End",
      label: () => $localize`:@@review.shortcuts.ends:Jump to first or last`,
    },
    {
      id: "clear",
      handledBy: ShortcutHandler.Directive,
      bindings: [{ key: "Escape", action: InboxShortcutAction.Clear }],
      keys: () => "Esc",
      label: () => $localize`:@@review.shortcuts.clear:Clear filter`,
      allowInTextField: true,
    },
    {
      id: "refresh",
      handledBy: ShortcutHandler.Directive,
      bindings: [{ key: "r", action: InboxShortcutAction.Refresh }],
      keys: () => "r",
      label: refreshLabel,
    },
    {
      id: "openReview",
      handledBy: ShortcutHandler.Directive,
      bindings: [
        { key: "Enter", action: InboxShortcutAction.OpenReview },
        { key: "o", action: InboxShortcutAction.OpenReview },
      ],
      keys: () => "Enter / o",
      label: () => $localize`:@@review.shortcuts.openReview:Open pull request`,
    },
    {
      id: "sheet",
      handledBy: ShortcutHandler.Directive,
      bindings: [{ key: "?", action: InboxShortcutAction.Sheet }],
      keys: () => "?",
      label: sheetLabel,
    },
  ];

/** Single source of truth for Review shortcuts and their sheet rows. */
export const REVIEW_SHORTCUTS: readonly ShortcutEntry<
  ReviewShortcutAction,
  ReviewComposerAction
>[] = [
  {
    id: "back",
    handledBy: ShortcutHandler.Directive,
    bindings: [{ key: "Escape", action: ReviewShortcutAction.BackOrCancel }],
    keys: () => "Esc",
    label: () =>
      $localize`:@@review.shortcuts.back:Back to Inbox (or cancel reply)`,
    allowInTextField: true,
  },
  {
    id: "refresh",
    handledBy: ShortcutHandler.Directive,
    bindings: [{ key: "r", action: ReviewShortcutAction.Refresh }],
    keys: () => "r",
    label: refreshLabel,
  },
  {
    id: "filter",
    handledBy: ShortcutHandler.Directive,
    bindings: [
      { key: "/", action: ReviewShortcutAction.Filter },
      {
        key: "k",
        mod: KeyMod.Primary,
        caseInsensitive: true,
        action: ReviewShortcutAction.Filter,
      },
    ],
    keys: (apple) => (apple ? "/  ⌘K" : "/  Ctrl+K"),
    label: () => $localize`:@@review.shortcuts.filter:Focus filter`,
  },
  {
    id: "viewed",
    handledBy: ShortcutHandler.Directive,
    bindings: [{ key: "v", action: ReviewShortcutAction.ToggleViewed }],
    keys: () => "v",
    label: () =>
      $localize`:@@review.shortcuts.viewed:Mark file viewed / not viewed`,
  },
  {
    id: "file",
    handledBy: ShortcutHandler.Directive,
    bindings: [
      { key: "j", action: ReviewShortcutAction.NextFile },
      { key: "k", action: ReviewShortcutAction.PrevFile },
      { key: "ArrowDown", action: ReviewShortcutAction.NextFile },
      { key: "ArrowUp", action: ReviewShortcutAction.PrevFile },
    ],
    keys: () => "↑ / ↓  j / k",
    label: () => $localize`:@@review.shortcuts.file:Next / previous file`,
  },
  {
    id: "change",
    handledBy: ShortcutHandler.Directive,
    bindings: [
      { key: "n", action: ReviewShortcutAction.NextChange },
      { key: "p", action: ReviewShortcutAction.PrevChange },
    ],
    keys: () => "n / p",
    label: () => $localize`:@@review.shortcuts.change:Next / previous change`,
  },
  {
    id: "thread",
    handledBy: ShortcutHandler.Directive,
    bindings: [
      { key: "]", action: ReviewShortcutAction.NextThread },
      { key: "[", action: ReviewShortcutAction.PrevThread },
    ],
    keys: () => "] / [",
    label: () => $localize`:@@review.shortcuts.thread:Next / previous comment`,
  },
  {
    id: "diffMode",
    handledBy: ShortcutHandler.Directive,
    bindings: [{ key: "u", action: ReviewShortcutAction.ToggleDiffMode }],
    keys: () => "u",
    label: () => $localize`:@@review.shortcuts.diffMode:Toggle Unified / Split`,
  },
  {
    id: "expandThread",
    handledBy: ShortcutHandler.Directive,
    bindings: [{ key: "Enter", action: ReviewShortcutAction.ExpandThread }],
    keys: () => "Enter",
    label: () =>
      $localize`:@@review.shortcuts.expandThread:Expand collapsed thread`,
  },
  {
    id: "sendComment",
    handledBy: ShortcutHandler.Composer,
    bindings: [
      {
        key: "Enter",
        mod: KeyMod.Primary,
        action: ReviewComposerAction.SendComment,
      },
    ],
    keys: (apple) => (apple ? "⌘Enter" : "Ctrl+Enter"),
    label: () =>
      $localize`:@@review.shortcuts.sendComment:Send comment / reply`,
    allowInTextField: true,
  },
  {
    id: "sheet",
    handledBy: ShortcutHandler.Directive,
    bindings: [{ key: "?", action: ReviewShortcutAction.Sheet }],
    keys: () => "?",
    label: sheetLabel,
  },
];

/** Grouped screen definitions rendered by `ShortcutSheetDialogComponent`. */
export const SHORTCUT_SECTIONS: readonly ShortcutSection[] = [
  {
    id: "inbox",
    title: () => $localize`:@@review.shortcuts.group.inbox:Inbox`,
    entries: INBOX_SHORTCUTS,
  },
  {
    id: "review",
    title: () => $localize`:@@review.shortcuts.group.review:Review`,
    entries: REVIEW_SHORTCUTS,
  },
];

/** True when the event target is a text input control or editable element. */
export function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) {
    return false;
  }
  if (target.matches("input, textarea, select")) {
    return true;
  }
  if (target instanceof HTMLElement && target.isContentEditable) {
    return true;
  }
  // Fallback for jsdom, where HTMLElement.isContentEditable is undefined.
  const host = target.closest(
    "[contenteditable]:not([contenteditable='inherit'])",
  );
  if (host === null) {
    return false;
  }
  const value = host.getAttribute("contenteditable")?.toLowerCase() ?? "";
  return value === "" || value === "true" || value === "plaintext-only";
}

/** True when the event target is inside an element matching `selector`. */
export function isInteractiveTarget(
  target: EventTarget | null,
  selector: string,
): boolean {
  return target instanceof Element && target.closest(selector) !== null;
}

/** True when `event` matches the binding's key and modifier requirements. */
export function matchesBinding(
  event: KeyboardEvent,
  binding: KeyBinding,
): boolean {
  const mod = binding.mod ?? KeyMod.Plain;
  if (mod === KeyMod.Primary) {
    if (event.altKey || (!event.metaKey && !event.ctrlKey)) {
      return false;
    }
  } else if (event.metaKey || event.ctrlKey || event.altKey) {
    return false;
  }
  const actual =
    binding.caseInsensitive === true ? event.key.toLowerCase() : event.key;
  const expected =
    binding.caseInsensitive === true ? binding.key.toLowerCase() : binding.key;
  return actual === expected;
}

/** Finds the first directive-owned shortcut binding matching `event`. */
export function findDirectiveShortcut<TDirective extends string>(
  event: KeyboardEvent,
  entries: readonly ShortcutEntry<TDirective>[],
):
  | {
      readonly entry: DirectiveShortcutEntry<TDirective>;
      readonly action: TDirective;
    }
  | undefined {
  for (const entry of entries) {
    if (entry.handledBy !== ShortcutHandler.Directive) {
      continue;
    }
    for (const binding of entry.bindings) {
      if (matchesBinding(event, binding)) {
        return { entry, action: binding.action };
      }
    }
  }
  return undefined;
}

/** Resolves the platform-appropriate key label for a shortcut entry. */
export function formatShortcutKeys(
  entry: ShortcutEntry,
  apple: boolean = isApplePlatform(),
): string {
  return entry.keys(apple);
}
