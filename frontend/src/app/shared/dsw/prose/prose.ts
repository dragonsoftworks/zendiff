// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-132-gaebc4b8d; rerun bin/preset.
import { computed, Directive, input } from "@angular/core";

/** How a `dswProse` reads: `document` for long-form reading, `compact` for text inside the UI. */
export enum DswProseSize {
  Document = "document",
  Compact = "compact",
}

/**
 * Styles HTML the component does not write (innerHTML, a server-rendered body, an editor's contenteditable): headings,
 * paragraphs, lists and task lists, links, code, quotes, rules, tables, images and figures, with one vertical rhythm per
 * size and no outer space. The sizes are the `--dsw-prose-*` tokens; an app sets only `--dsw-reading-font`.
 *
 * The classes are public, so a server may write them: `dsw-prose`, `dsw-prose-compact`, and `dsw-prose-scroll` on the
 * box round a wide table (with `tabindex="0"`, so the keyboard scrolls it). A task list is a checkbox first in its `li`,
 * or a `label` with the checkbox beside the text's box.
 *
 *     <article dswProse [innerHTML]="body()"></article>
 *     <div dswProse size="compact" [innerHTML]="comment()"></div>
 */
@Directive({
  selector: "[dswProse]",
  host: {
    class: "dsw-prose",
    "[class.dsw-prose-compact]": "compact()",
  },
})
export class ProseDirective {
  /** `document` (default) or `compact`. */
  readonly size = input<`${DswProseSize}`>(DswProseSize.Document);
  protected readonly compact = computed(() => this.size() === "compact");
}
