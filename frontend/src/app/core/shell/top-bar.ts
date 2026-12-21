import { Injectable, signal } from "@angular/core";

/** Back-navigation link shown on the left of the top bar (e.g. Review -> Inbox). */
export interface TopBarBack {
  readonly label: string;
  readonly shortcut: string;
  readonly route: string;
}

/** Top bar content: a page without connection or sync (Welcome) asks for the bare bar and restores it when destroyed. */
@Injectable({ providedIn: "root" })
export class TopBar {
  private readonly bareState = signal(false);

  private readonly backState = signal<TopBarBack | undefined>(undefined);

  readonly bare = this.bareState.asReadonly();
  /** Back link slot for detail pages; undefined hides it. */
  readonly back = this.backState.asReadonly();

  setBare(bare: boolean): void {
    this.bareState.set(bare);
  }

  setBack(back: TopBarBack | undefined): void {
    this.backState.set(back);
  }
}
