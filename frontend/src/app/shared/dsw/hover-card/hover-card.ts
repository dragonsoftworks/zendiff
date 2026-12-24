// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-271-g2ab60fd8; rerun bin/preset.
import { DswHoverCardComponent } from "./hover-card.component";
import { DswHoverCardDirective } from "./hover-card.directive";

/** Everything a template imports to use a hover card. */
export const DSW_HOVER_CARD = [
  DswHoverCardComponent,
  DswHoverCardDirective,
] as const;
