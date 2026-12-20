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

  private readonly connectionState = signal<string | undefined>(undefined);
  private readonly backState = signal<TopBarBack | undefined>(undefined);

  readonly bare = this.bareState.asReadonly();
  /** The active connection's name shown as a plain label; undefined keeps the default label. */
  readonly connection = this.connectionState.asReadonly();
  /** Back link slot for detail pages; undefined hides it. */
  readonly back = this.backState.asReadonly();

  setBare(bare: boolean): void {
    this.bareState.set(bare);
  }

  setConnection(name: string | undefined): void {
    this.connectionState.set(name);
  }

  setBack(back: TopBarBack | undefined): void {
    this.backState.set(back);
  }
}
