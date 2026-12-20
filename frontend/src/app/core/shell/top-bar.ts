import { Injectable, signal } from "@angular/core";

/** Top bar content: a page without connection or sync (Welcome) asks for the bare bar and restores it when destroyed. */
@Injectable({ providedIn: "root" })
export class TopBar {
  private readonly bareState = signal(false);

  readonly bare = this.bareState.asReadonly();

  setBare(bare: boolean): void {
    this.bareState.set(bare);
  }
}
