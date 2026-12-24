// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-208-g0843a7d2; rerun bin/preset.
import {
  ChangeDetectionStrategy,
  Component,
  Directive,
  input,
} from "@angular/core";
import { EyebrowDirective } from "../eyebrow/eyebrow";

/**
 * A form's one layout: one column, `group` space between its children, fields as wide as the column, which is at most
 * `--dsw-form-width` and sits at the start. Its error message stands between the last field and the actions. A
 * search box or a one-line bar form is not one. In a dialog it stands in `dswDialogContent`, and the submit button in
 * `dswDialogActions` names it: `<button type="submit" form="profile" dswButton>`.
 *
 *     <form dswForm [formGroup]="form" (ngSubmit)="save()">
 *       <dsw-form-field formControlName="name" label="Name" />
 *       <div dswFormRow>…two or three short fields…</div>
 *       <dsw-form-group heading="Social links">…fields…</dsw-form-group>
 *       <app-error-message [error]="error()" />
 *       <div dswFormActions>
 *         <button type="submit" dswButton>Save</button>
 *         <button type="button" dswButton="quiet" (click)="cancel()">Cancel</button>
 *       </div>
 *     </form>
 */
@Directive({
  selector: "form[dswForm]",
  host: { class: "dsw-form" },
})
export class DswFormDirective {}

/** Fields under one heading: a real `fieldset` named by its `legend`, set apart from what stands before and after. */
@Component({
  selector: "dsw-form-group",
  imports: [EyebrowDirective],
  template: `
    <fieldset class="dsw-form-fieldset">
      <legend class="dsw-form-legend" dswEyebrow>{{ heading() }}</legend>
      <ng-content />
    </fieldset>
  `,
  host: { class: "dsw-form-group" },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DswFormGroupComponent {
  /** The group's name, shown as its legend. */
  readonly heading = input.required<string>();
}

/** Short fields side by side, in equal columns; they wrap where a field would get too narrow. */
@Directive({
  selector: "[dswFormRow]",
  host: { class: "dsw-form-row" },
})
export class DswFormRowDirective {}

/** The form's last row, on the fields' left edge: the main button first, then a `quiet` Cancel. It wraps. */
@Directive({
  selector: "[dswFormActions]",
  host: { class: "dsw-form-actions" },
})
export class DswFormActionsDirective {}

/** The kit form's parts: import `DSW_FORM`. */
export const DSW_FORM = [
  DswFormDirective,
  DswFormGroupComponent,
  DswFormRowDirective,
  DswFormActionsDirective,
] as const;
