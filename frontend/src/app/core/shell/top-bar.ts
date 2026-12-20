import { Injectable, signal } from "@angular/core";

/** Top bar content: a page without connection or sync (Welcome) asks for the bare bar and restores it when destroyed. */
@Injectable({ providedIn: "root" })
export class TopBar {
  private readonly bareState = signal(false);

  private readonly connectionState = signal<string | undefined>(undefined);

  readonly bare = this.bareState.asReadonly();
  /** The active connection's name shown as a plain label; undefined keeps the default label. */
  readonly connection = this.connectionState.asReadonly();

  setBare(bare: boolean): void {
    this.bareState.set(bare);
  }

  setConnection(name: string | undefined): void {
    this.connectionState.set(name);
  }
}
