// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-208-g0843a7d2; rerun bin/preset.
import { ButtonGroupComponent } from "./button-group.component";
import { ButtonGroupItemComponent } from "./button-group-item.component";

/** Everything a template imports to use a button group. */
export const DSW_BUTTON_GROUP = [
  ButtonGroupComponent,
  ButtonGroupItemComponent,
] as const;
