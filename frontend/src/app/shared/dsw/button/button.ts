// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-208-g0843a7d2; rerun bin/preset.
import {
  afterNextRender,
  booleanAttribute,
  computed,
  Directive,
  afterRenderEffect,
  ElementRef,
  inject,
  input,
  isDevMode,
} from "@angular/core";
import { FocusMonitor } from "@angular/cdk/a11y";

/** The kinds of button: primary (filled accent), secondary (outlined), quiet (text), danger (filled danger). */
export enum DswButtonKind {
  Primary = "primary",
  Secondary = "secondary",
  Quiet = "quiet",
  Danger = "danger",
}

/** The tone of a decision: a `secondary` button in the tone's colour. */
export enum DswButtonTone {
  Success = "success",
  Warning = "warning",
  Danger = "danger",
  Neutral = "neutral",
  /** The accent colour (for example an approve toggle that renders its success in the accent). */
  Accent = "accent",
}

/**
 * Marks the wrapper of a split button, `<span dswButtonSplit>`: a `secondary` button and its `secondary icon` toggle.
 * The pair rounds only its outer corners.
 */
@Directive({
  selector: "[dswButtonSplit]",
  host: { class: "dsw-button-split", role: "group" },
})
export class ButtonSplitDirective {}

/** The control scale (--dsw-control-xs|sm|md|lg). */
export enum DswButtonSize {
  Xs = "xs",
  Sm = "sm",
  Md = "md",
  Lg = "lg",
}

/** Which kinds take a tone on their label. */
const TONED: Record<`${DswButtonKind}`, boolean> = {
  primary: false,
  secondary: true,
  quiet: true,
  danger: false,
};

/**
 * The kit button (kit.md "Controls"): a plain `<button type="button">` or `<a>` styled by `button.scss` from tokens, which `styles.scss`
 * loads once: `@use "./app/shared/dsw/button/button";`.
 * `<button type="button" dswButton>Save</button>` is primary at the context size (default sm); `dswButton="quiet"`, `size="md"`;
 * `<button type="button" dswButton="quiet" icon aria-label="Undo"><svg appIcon name="undo-2"></svg></button>` is square and needs a label.
 * `<button type="button" dswButton="quiet" icon flush="end" aria-label="Close">` puts the glyph on the container's edge.
 * Without `size` the button takes the size a container sets (`data-dsw-size`, the top bar sets sm).
 * `disabled` sets aria-disabled (the button keeps focus and ignores clicks); `busy` sets aria-busy, pulses, keeps the width and
 * ignores clicks.
 */
@Directive({
  selector: "button[dswButton], a[dswButton]",
  host: {
    class: "dsw-button",
    "[class.dsw-button-primary]": "resolved() === 'primary'",
    "[class.dsw-button-secondary]": "resolved() === 'secondary'",
    "[class.dsw-button-quiet]": "resolved() === 'quiet'",
    "[class.dsw-button-danger]": "resolved() === 'danger'",
    "[class.dsw-button-success]": "tone() === 'success' && toned()",
    "[class.dsw-button-warning]": "tone() === 'warning' && toned()",
    "[class.dsw-button-tone-danger]": "tone() === 'danger' && toned()",
    "[class.dsw-button-accent]": "tone() === 'accent' && toned()",
    "[class.dsw-button-neutral]": "tone() === 'neutral' && toned()",
    "[attr.data-dsw-size]": "size() || null",
    "[class.dsw-button-xs]": "size() === 'xs'",
    "[class.dsw-button-sm]": "size() === 'sm'",
    "[class.dsw-button-md]": "size() === 'md'",
    "[class.dsw-button-lg]": "size() === 'lg'",
    "[class.dsw-button-icon]": "icon()",
    "[class.dsw-button-busy]": "busy()",
    "[class.dsw-button-pressed]": "pressed() === true",
    "[class.dsw-button-block]": "block()",
    "[class.dsw-button-flush-start]": "flush() === 'start'",
    "[class.dsw-button-flush-end]": "flush() === 'end'",
    "[attr.aria-pressed]": "ariaPressed()",
    "[attr.aria-disabled]": "disabled() ? 'true' : null",
    "[attr.aria-busy]": "busy() ? 'true' : null",
  },
})
export class ButtonDirective {
  private readonly el =
    inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  /** `primary` (default), `secondary`, `quiet` or `danger`; the attribute value. */
  readonly kind = input<`${DswButtonKind}` | "">("", { alias: "dswButton" });
  /** A tone colours the label of a `secondary` or `quiet` button. */
  readonly tone = input<`${DswButtonTone}` | "">("");
  /** `xs`, `sm`, `md` or `lg`; unset follows the size the surrounding container sets, else sm. */
  readonly size = input<`${DswButtonSize}` | "">("");
  /** Square, for an icon alone; needs an `aria-label`. */
  readonly icon = input(false, { transform: booleanAttribute });
  /** Waiting on a result: aria-busy, a calm pulse, same width, clicks ignored. */
  readonly busy = input(false, { transform: booleanAttribute });
  /** A toggle button: sets aria-pressed and, when true, the selected fill of the toggle button group. Unset: no aria-pressed. */
  readonly pressed = input<boolean | null, boolean | string | null | undefined>(
    null,
    {
      transform: (value) =>
        value === null || value === undefined ? null : booleanAttribute(value),
    },
  );
  /** Full width of the container, content start-aligned (a bar-style button). */
  readonly block = input(false, { transform: booleanAttribute });
  /**
   * `start` or `end`: the glyph (`icon`) or text lies on that edge of the container; the box, hover tint and click area
   * reach past it by the button's own padding. For `quiet` and `icon` buttons, which draw no box at rest.
   */
  readonly flush = input<"start" | "end" | "">("");
  /** Disabled with aria-disabled, so the button keeps focus. */
  readonly disabled = input(false, { transform: booleanAttribute });

  protected readonly resolved = computed(
    (): `${DswButtonKind}` => this.kind() || DswButtonKind.Primary,
  );
  protected readonly ariaPressed = computed(() => {
    const pressed = this.pressed();
    return pressed === null ? null : pressed ? "true" : "false";
  });
  protected readonly toned = computed(() => TONED[this.resolved()]);

  constructor() {
    inject(FocusMonitor).monitor(this.el);
    // Registered before the template's own listeners (constructors run first), so it can stop them.
    this.el.addEventListener("click", (event) => {
      if (this.disabled() || this.busy()) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    });
    // afterRenderEffect, like the toolbar: it reads layout (getBoundingClientRect), so it runs after render, not in a
    // plain effect during change detection.
    afterRenderEffect(() => {
      // Keeps the width: the busy button holds the width of its idle content.
      if (this.busy()) {
        this.el.style.minInlineSize = `${this.el.getBoundingClientRect().width}px`;
      } else {
        this.el.style.minInlineSize = "";
      }
    });
    if (isDevMode()) {
      afterNextRender(() => {
        if (
          this.icon() &&
          !this.el.hasAttribute("aria-label") &&
          !this.el.hasAttribute("aria-labelledby")
        ) {
          throw new Error(
            'dswButton icon needs an aria-label (kit.md "Controls")',
          );
        }
      });
    }
  }
}

export const DSW_BUTTON = [ButtonDirective, ButtonSplitDirective] as const;
