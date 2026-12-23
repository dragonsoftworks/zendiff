// Copied from dsw-guidelines presets/angular @ v1.0.0-818-gf240c2a; do not edit, rerun bin/preset.
import { computed, Directive, inject, input } from "@angular/core";
import { MatIconButton } from "@angular/material/button";

/**
 * The Material variants an app may not define itself (rule 44). Each directive puts one kit class on its Material
 * element; the look lives in `variants.scss`, which the app loads once from `styles.scss`:
 * `@use "./app/shared/dsw/variants/variants";`. Import `DSW_VARIANTS` (or one directive) in a component.
 */

/** Danger filled button (a destructive confirm): `<button mat-flat-button dswDanger>Delete</button>`. */
@Directive({
  selector: "[dswDanger]",
  host: { class: "dsw-control dsw-danger-button" },
})
export class DangerButtonDirective {}

/** The tone of a decision button. */
export enum DswDecisionTone {
  Success = "success",
  Warning = "warning",
  Danger = "danger",
  Neutral = "neutral",
}

/**
 * Compact outlined decision button, 1.75rem tall with body-small text, in the decision's tone:
 * `<button mat-stroked-button dswDecision="success">Approve</button>`.
 */
@Directive({
  selector: "[dswDecision]",
  host: {
    class: "dsw-control dsw-decision-button",
    "[class.dsw-decision-success]": "tone() === 'success'",
    "[class.dsw-decision-warning]": "tone() === 'warning'",
    "[class.dsw-decision-danger]": "tone() === 'danger'",
    "[class.dsw-decision-neutral]": "tone() === 'neutral'",
  },
})
export class DecisionButtonDirective {
  /** `success`, `warning`, `danger` or `neutral` (DswDecisionTone); an empty attribute is neutral. */
  readonly dswDecision = input<`${DswDecisionTone}` | "">("");
  protected readonly tone = computed(
    (): `${DswDecisionTone}` => this.dswDecision() || DswDecisionTone.Neutral,
  );
}

/** Compact checkbox for bars and headers: `<mat-checkbox dswCompact>Viewed</mat-checkbox>`. */
@Directive({
  selector: "mat-checkbox[dswCompact]",
  host: { class: "dsw-compact-checkbox" },
})
export class CompactCheckboxDirective {}

/** Control-xs (1.5rem) icon button with a control-xs icon (copy on a code block): `<button mat-icon-button dswSmallIconButton>`. */
@Directive({
  selector: "[dswSmallIconButton]",
  host: { class: "dsw-control dsw-small-icon-button" },
})
export class SmallIconButtonDirective {}

/**
 * A button in a bar (the top bar, a file header): `<button mat-button dswBarButton>` or
 * `<button mat-icon-button dswBarButton>`. Text buttons read in body-medium on-surface; icon buttons are muted.
 */
@Directive({
  selector: "[dswBarButton]",
  host: {
    class: "dsw-control",
    "[class.dsw-bar-icon-button]": "icon",
    "[class.dsw-bar-text-button]": "!icon",
  },
})
export class BarButtonDirective {
  protected readonly icon =
    inject(MatIconButton, { self: true, optional: true }) !== null;
}

/**
 * Compact text button for toolbar menu triggers: `<button mat-button dswCompactButton>`. Control-md tall (1.75rem), body-small,
 * 2.5 × space-1 inset (Zendiff's decision button).
 */
@Directive({
  selector: "[dswCompactButton]",
  host: { class: "dsw-control dsw-compact-text-button" },
})
export class CompactTextButtonDirective {}

/**
 * Quiet header action with an icon and its text:
 * `<button mat-button dswQuietButton><svg appIcon name="plus"></svg>New page</button>`. Control-sm (1.625rem) tall,
 * body-small on-surface-variant, space-2 inset, space-1 icon gap.
 */
@Directive({
  selector: "[dswQuietButton]",
  host: { class: "dsw-control dsw-quiet-button" },
})
export class QuietButtonDirective {}

/** The class of a dense menu panel: `<mat-menu [class]="DSW_DENSE_MENU">` or `<mat-menu class="dsw-dense-menu">`. */
export const DSW_DENSE_MENU = "dsw-dense-menu";

export const DSW_VARIANTS = [
  DangerButtonDirective,
  DecisionButtonDirective,
  CompactCheckboxDirective,
  SmallIconButtonDirective,
  BarButtonDirective,
  CompactTextButtonDirective,
  QuietButtonDirective,
] as const;
