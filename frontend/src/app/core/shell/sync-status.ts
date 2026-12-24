import {
  Injectable,
  InjectionToken,
  computed,
  inject,
  signal,
} from "@angular/core";
import type { Signal } from "@angular/core";
import { CLOCK as SYSTEM_CLOCK } from "../clock";

/** Current time in epoch ms; specs replace it with a fake clock. */
export const CLOCK = new InjectionToken<() => number>("CLOCK", {
  providedIn: "root",
  factory: () => {
    const clock = inject(SYSTEM_CLOCK);
    return () => clock.now();
  },
});

/** What the page behind the shell offers the top bar: when its data loaded and how to reload it. */
export interface SyncSource {
  loadedAt: Signal<number | undefined>;
  /** True while the last load failed and the page shows the rows of an earlier one. */
  stale?: Signal<boolean>;
  /** True while a background refresh is in flight over already-loaded rows. */
  refreshing?: Signal<boolean>;
  refresh: () => void;
}

/** The top bar's sync slot: a page registers its source and clears it (`undefined`) when destroyed. */
@Injectable({ providedIn: "root" })
export class SyncStatus {
  private readonly sourceState = signal<SyncSource | undefined>(undefined);

  readonly loadedAt = computed(() => this.sourceState()?.loadedAt());
  readonly stale = computed(() => this.sourceState()?.stale?.() ?? false);
  readonly refreshing = computed(
    () => this.sourceState()?.refreshing?.() ?? false,
  );
  readonly available = computed(() => this.sourceState() !== undefined);

  setSource(source: SyncSource | undefined): void {
    this.sourceState.set(source);
  }

  refresh(): void {
    this.sourceState()?.refresh();
  }
}
