// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-120-gb6b66e5f; rerun bin/preset.
import {
  ChangeDetectionStrategy,
  Component,
  input,
  model,
} from "@angular/core";
import { ButtonGroupComponent } from "../button-group/button-group.component";
import type { DswButtonGroupValue } from "../button-group/button-group.component";
import { ButtonGroupItemComponent } from "../button-group/button-group-item.component";
import { IconComponent } from "../icon/icon.component";

/** The colour scheme choice: follow the system, or force light or dark. */
export enum DswThemeChoice {
  System = "system",
  Light = "light",
  Dark = "dark",
}

/** True when `value` is one of the three choices. */
export function isDswThemeChoice(value: unknown): value is `${DswThemeChoice}` {
  return Object.values(DswThemeChoice).some((choice) => choice === value);
}

/**
 * The theme switch: a three-way button group (system, light, dark) with an icon and a label each. It holds no
 * state of its own beyond `choice`; the app's theme service applies and stores the choice.
 *
 *     <dsw-theme-switch [(choice)]="theme.choice" />
 */
@Component({
  selector: "dsw-theme-switch",
  imports: [ButtonGroupComponent, ButtonGroupItemComponent, IconComponent],
  template: `
    <dsw-button-group
      [value]="choice()"
      [disabled]="disabled()"
      i18n-aria-label="@@dsw.theme-switch.label"
      aria-label="Theme"
      (valueChange)="onValue($event)"
    >
      <button dswButtonGroupItem type="button" value="system" class="system">
        <span class="item"
          ><svg appIcon name="monitor" size="sm"></svg
          ><span i18n="@@dsw.theme-switch.system">System</span></span
        >
      </button>
      <button dswButtonGroupItem type="button" value="light" class="light">
        <span class="item"
          ><svg appIcon name="sun" size="sm"></svg
          ><span i18n="@@dsw.theme-switch.light">Light</span></span
        >
      </button>
      <button dswButtonGroupItem type="button" value="dark" class="dark">
        <span class="item"
          ><svg appIcon name="moon" size="sm"></svg
          ><span i18n="@@dsw.theme-switch.dark">Dark</span></span
        >
      </button>
    </dsw-button-group>
  `,
  styleUrl: "./theme-switch.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "dsw-theme-switch" },
})
export class ThemeSwitchComponent {
  /** The chosen scheme; two-way bind with `[(choice)]`. */
  readonly choice = model<`${DswThemeChoice}`>(DswThemeChoice.System);
  readonly disabled = input(false);

  protected onValue(value: DswButtonGroupValue): void {
    if (isDswThemeChoice(value)) this.choice.set(value);
  }
}

export const DSW_THEME_SWITCH = [ThemeSwitchComponent] as const;
