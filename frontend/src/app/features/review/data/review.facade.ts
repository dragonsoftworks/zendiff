import {
  Injectable,
  InjectionToken,
  LOCALE_ID,
  computed,
  inject,
  signal,
} from "@angular/core";
import { rxResource } from "@angular/core/rxjs-interop";
import { map, of } from "rxjs";
import type { Observable } from "rxjs";
import { fakePullRequests } from "./review.fixture";
import { QuickFilter, ageLabel, filterPullRequests } from "./review.model";
import type { PullRequest, PullRequestRow } from "./review.model";

export { QuickFilter } from "./review.model";
export type { PullRequest, PullRequestRow } from "./review.model";

/** Where the facade gets the open pull requests from; defaults to the fake fixture until M2. */
export const PULL_REQUEST_SOURCE = new InjectionToken<
  (now: number) => Observable<PullRequest[]>
>("PULL_REQUEST_SOURCE", {
  providedIn: "root",
  factory: () => (now) => of(fakePullRequests(now)),
});

/** Review inbox state: the open pull requests, the filters and the selection. */
@Injectable({ providedIn: "root" })
export class ReviewFacade {
  private readonly locale = inject(LOCALE_ID);
  private readonly source = inject(PULL_REQUEST_SOURCE);

  /** The loaded list with the moment it arrived; ages are measured from that moment. */
  private readonly loaded = rxResource({
    params: () => ({}),
    stream: () => {
      const now = Date.now();
      return this.source(now).pipe(map((list) => ({ now, list })));
    },
  });
  readonly loading = this.loaded.isLoading;
  /** Epoch ms the list last arrived, or undefined before the first load. */
  readonly loadedAt = computed(() =>
    this.loaded.hasValue() ? this.loaded.value().now : undefined,
  );
  readonly error = this.loaded.error;
  private readonly all = computed(() =>
    this.loaded.hasValue() ? this.loaded.value().list : [],
  );
  /** Text for the footer once the list is loaded. */
  readonly statusMessage = computed(() =>
    this.loaded.hasValue()
      ? $localize`:@@review.status.loaded:Loaded · ${this.loaded.value().list.length}:count: PRs`
      : "",
  );

  private readonly textState = signal("");
  private readonly quickState = signal<QuickFilter>(QuickFilter.All);
  private readonly selectedIdState = signal<number | undefined>(undefined);

  readonly text = this.textState.asReadonly();
  readonly quick = this.quickState.asReadonly();

  private readonly textMatches = computed(() =>
    filterPullRequests(this.all(), this.text()),
  );
  readonly allCount = computed(() => this.textMatches().length);
  readonly mineCount = computed(
    () => this.textMatches().filter((pr) => pr.mine).length,
  );
  readonly rows = computed<PullRequestRow[]>(() => {
    const quick = this.quick();
    let matches: PullRequest[];
    switch (quick) {
      case QuickFilter.All:
        matches = this.textMatches();
        break;
      case QuickFilter.Mine:
        matches = this.textMatches().filter((pr) => pr.mine);
        break;
      default: {
        const unreachable: never = quick;
        return unreachable;
      }
    }
    const now = this.loaded.hasValue() ? this.loaded.value().now : 0;
    return matches.map((pr) => ({
      ...pr,
      age: ageLabel(pr.updatedAt, now, this.locale),
    }));
  });
  /** The chosen row; when it is not in the list (or none is chosen) the first row. */
  readonly selectedId = computed(() => {
    const rows = this.rows();
    const chosen = this.selectedIdState();
    return rows.some((pr) => pr.id === chosen) ? chosen : rows[0]?.id;
  });
  readonly selected = computed(() =>
    this.rows().find((pr) => pr.id === this.selectedId()),
  );
  /** Position of the selected row in `rows`, or -1. */
  readonly selectedIndex = computed(() =>
    this.rows().findIndex((pr) => pr.id === this.selectedId()),
  );

  /** Loads the list again. */
  reload(): void {
    this.loaded.reload();
  }

  setText(text: string): void {
    this.textState.set(text);
  }

  setQuick(quick: QuickFilter): void {
    this.quickState.set(quick);
  }

  select(id: number | undefined): void {
    this.selectedIdState.set(id);
  }

  /** Moves the selection by `delta` rows, staying inside the list. */
  move(delta: number): void {
    const rows = this.rows();
    const next = Math.min(
      rows.length - 1,
      Math.max(0, this.selectedIndex() + delta),
    );
    this.selectedIdState.set(rows[next]?.id);
  }
}
