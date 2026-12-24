// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-208-g0843a7d2; rerun bin/preset.
import { DswPopoverAtDirective } from "./popover-at";
import {
  DswPopoverComponent,
  DswPopoverTemplateDirective,
  DswPopoverTriggerDirective,
} from "./popover.component";

/** Everything a template imports to use a popover, its trigger or `dswPopoverAt`. */
export const DSW_POPOVER = [
  DswPopoverComponent,
  DswPopoverTemplateDirective,
  DswPopoverTriggerDirective,
  DswPopoverAtDirective,
] as const;
