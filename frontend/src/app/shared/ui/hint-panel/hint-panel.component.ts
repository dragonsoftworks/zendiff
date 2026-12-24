import { CdkConnectedOverlay } from "@angular/cdk/overlay";
import type { ElementRef } from "@angular/core";
import {
  ChangeDetectionStrategy,
  Component,
  input,
  output,
  viewChild,
} from "@angular/core";

/** One row of a hint panel: a chip that inserts `insert` and the text that explains it. */
export interface HintItem {
  /** Chip label, shown in the code role. */
  readonly code: string;
  /** Text inserted into the field when the chip is chosen. */
  readonly insert: string;
  /** One short line saying what the chip does. */
  readonly text: string;
  /** A sample of the chip in use, shown muted under the text in the code role. */
  readonly example: string;
}

let nextId = 0;

/**
 * A panel under a field that lists what the field accepts. It never takes focus
 * on its own: the field keeps it, and the host calls `focusFirst()` (for example on Tab).
 */
@Component({
  selector: "app-hint-panel",
  imports: [CdkConnectedOverlay],
  templateUrl: "./hint-panel.component.html",
  styleUrl: "./hint-panel.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HintPanelComponent {
  readonly id = `app-hint-panel-${nextId++}`;
  readonly open = input.required<boolean>();
  /** The element the panel hangs under. */
  readonly origin = input.required<Element>();
  readonly heading = input.required<string>();
  readonly items = input.required<readonly HintItem[]>();

  readonly picked = output<HintItem>();
  /** Focus left the panel, Escape was pressed inside it, or the page outside it was clicked. */
  readonly dismissed = output<{ readonly refocus: boolean }>();

  private readonly panel = viewChild<ElementRef<HTMLElement>>("panel");

  /** True when `node` lies inside the open panel. */
  contains(node: EventTarget | null): boolean {
    return (
      node instanceof Node &&
      this.panel()?.nativeElement.contains(node) === true
    );
  }

  /** Moves focus onto the first chip. */
  focusFirst(): void {
    this.chips()[0]?.focus();
  }

  protected onOutsideClick(event: MouseEvent): void {
    if (!this.contains(event.target)) {
      this.dismissed.emit({ refocus: false });
    }
  }

  protected onFocusOut(event: FocusEvent): void {
    if (event.relatedTarget !== null && !this.contains(event.relatedTarget)) {
      this.dismissed.emit({ refocus: false });
    }
  }

  protected onKey(event: KeyboardEvent): void {
    const chips = this.chips();
    const target = event.target;
    const at = target instanceof HTMLElement ? chips.indexOf(target) : -1;
    if (event.key === "Escape") {
      this.dismissed.emit({ refocus: true });
    } else if (event.key === "ArrowDown" && at >= 0) {
      chips[Math.min(at + 1, chips.length - 1)]?.focus();
    } else if (event.key === "ArrowUp" && at >= 0) {
      if (at === 0) {
        this.dismissed.emit({ refocus: true });
        return;
      }
      chips[at - 1]?.focus();
    } else {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
  }

  private chips(): HTMLElement[] {
    const root = this.panel()?.nativeElement;
    return root
      ? Array.from(root.querySelectorAll<HTMLButtonElement>("button"))
      : [];
  }
}
