// Copied from dsw-guidelines presets/angular @ v1.0.0-851-gc7c22e1; do not edit, rerun bin/preset.
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
} from "@angular/core";

/** The tone of a tag: accent (default, Zendiff's repository tag), success, warning, danger or neutral. */
export enum DswTagTone {
  Accent = "accent",
  Success = "success",
  Warning = "warning",
  Danger = "danger",
  Neutral = "neutral",
}

/**
 * A static tag (`dsw-tag`) and a clickable one (`button[dswTag]`, `a[dswTag]`): Zendiff's 16px chip,
 * 0 6px padding, label-small text, 2px corners, tag surface and accent text by default.
 *
 *     <dsw-tag>harbor-api</dsw-tag>
 *     <dsw-tag tone="success">Ready</dsw-tag>
 *     <button dswTag type="button" (click)="filterRepo()">harbor-api</button>
 *     <button dswTag="danger" type="button">Blocked</button>
 *
 * The button takes the tone from `tone` or from the `dswTag` attribute value (`dswTag="success"`), default accent.
 */
@Component({
  selector: "dsw-tag",
  template: `<ng-content />`,
  styleUrl: "./tag.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: "dsw-tag",
    "[class.dsw-tag-accent]": "resolvedTone() === 'accent'",
    "[class.dsw-tag-success]": "resolvedTone() === 'success'",
    "[class.dsw-tag-warning]": "resolvedTone() === 'warning'",
    "[class.dsw-tag-danger]": "resolvedTone() === 'danger'",
    "[class.dsw-tag-neutral]": "resolvedTone() === 'neutral'",
  },
})
export class DswTagComponent {
  /** `accent`, `success`, `warning`, `danger` or `neutral`; default accent. */
  readonly tone = input<`${DswTagTone}` | "">("");
  protected readonly resolvedTone = computed(
    (): `${DswTagTone}` => this.tone() || DswTagTone.Accent,
  );
}

/**
 * The clickable tag: `<button dswTag>harbor-api</button>` or `<a dswTag href="…">`. A native button or link,
 * so Enter, Space, click and focus are the browser's; the kit adds the tag look and focus ring.
 */
@Component({
  selector: "button[dswTag], a[dswTag]",
  template: `<ng-content />`,
  styleUrl: "./tag.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: "dsw-tag dsw-tag-button",
    "[class.dsw-tag-accent]": "resolvedTone() === 'accent'",
    "[class.dsw-tag-success]": "resolvedTone() === 'success'",
    "[class.dsw-tag-warning]": "resolvedTone() === 'warning'",
    "[class.dsw-tag-danger]": "resolvedTone() === 'danger'",
    "[class.dsw-tag-neutral]": "resolvedTone() === 'neutral'",
  },
})
export class DswTagButtonComponent {
  /** `accent`, `success`, `warning`, `danger` or `neutral`; default accent. */
  readonly tone = input<`${DswTagTone}` | "">("");
  /** The attribute value: `dswTag="success"` is a shorthand for `tone="success"`. */
  readonly dswTag = input<`${DswTagTone}` | "">("");
  protected readonly resolvedTone = computed(
    (): `${DswTagTone}` => this.tone() || this.dswTag() || DswTagTone.Accent,
  );
}

export const DSW_TAG = [DswTagComponent, DswTagButtonComponent] as const;
