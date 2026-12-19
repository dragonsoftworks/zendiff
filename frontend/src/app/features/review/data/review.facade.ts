import {
  Injectable,
  InjectionToken,
  LOCALE_ID,
  computed,
  inject,
  signal,
} from "@angular/core";
import { ORIGINAL, MODIFIED } from "./diff-demo.fixture";
import { fakePullRequests } from "./review.fixture";
import { QuickFilter, ageLabel, filterPullRequests } from "./review.model";
import type { PullRequest, PullRequestRow } from "./review.model";

export { QuickFilter } from "./review.model";
export type { PullRequest, PullRequestRow } from "./review.model";

/** Where the facade gets the open pull requests from; defaults to the fake fixture until M2. */
export const PULL_REQUEST_SOURCE = new InjectionToken<
  (now: number) => PullRequest[]
>("PULL_REQUEST_SOURCE", {
  providedIn: "root",
  factory: () => fakePullRequests,
});

/** Review inbox state: the open pull requests, the filters and the selection. */
@Injectable({ providedIn: "root" })
export class ReviewFacade {
  /** Moment the list was loaded; ages are measured from it. */
  private readonly now = Date.now();
  private readonly locale = inject(LOCALE_ID);
  private readonly all = inject(PULL_REQUEST_SOURCE)(this.now);

  /** Sample texts of the diff demo page. */
  readonly demoDiff = { original: ORIGINAL, modified: MODIFIED };

  private readonly textState = signal("");
  private readonly quickState = signal<QuickFilter>(QuickFilter.All);
  private readonly selectedIdState = signal<number | undefined>(undefined);

  readonly text = this.textState.asReadonly();
  readonly quick = this.quickState.asReadonly();

  private readonly textMatches = computed(() =>
    filterPullRequests(this.all, this.text()),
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
    return matches.map((pr) => ({
      ...pr,
      age: ageLabel(pr.updatedAt, this.now, this.locale),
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
