// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
import { ChangeDetectionStrategy, Component, input } from "@angular/core";
import { IconComponent } from "../icon/icon.component";
import type { DswIconName } from "../icon/icons";

/** The colour of the icon: neutral (default), success, warning or danger. */
export enum DswEmptyStateTone {
  Neutral = "neutral",
  Success = "success",
  Warning = "warning",
  Danger = "danger",
}

/**
 * A centred panel for nothing to show: an icon, a title, an explaining text and an optional action.
 *
 *     <dsw-empty-state icon="file" title="No files yet">
 *       Files you add show up here.
 *       <button dswEmptyStateAction dswButton="secondary" type="button">Add a file</button>
 *     </dsw-empty-state>
 *
 * The default content is the text; an element with `dswEmptyStateAction` is the action row below it.
 * `tone` colours the icon. Without a title the panel shows only the icon and text.
 */
@Component({
  selector: "dsw-empty-state",
  imports: [IconComponent],
  template: `
    @if (icon(); as name) {
      <svg appIcon [name]="name" size="lg" class="icon"></svg>
    }
    @if (title(); as heading) {
      <p class="title">{{ heading }}</p>
    }
    <p class="text"><ng-content /></p>
    <div class="action"><ng-content select="[dswEmptyStateAction]" /></div>
  `,
  styleUrl: "./empty-state.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: "dsw-empty-state",
    "[class.dsw-empty-state-success]": "tone() === 'success'",
    "[class.dsw-empty-state-warning]": "tone() === 'warning'",
    "[class.dsw-empty-state-danger]": "tone() === 'danger'",
  },
})
export class EmptyStateComponent {
  /** A kit icon name, such as `file`. */
  readonly icon = input<DswIconName>();
  /** The short heading, already in the user's language. */
  readonly title = input<string>();
  /** `neutral` (default), `success`, `warning` or `danger`. */
  readonly tone = input<`${DswEmptyStateTone}`>(DswEmptyStateTone.Neutral);
}
