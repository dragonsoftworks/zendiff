import { DOCUMENT } from "@angular/common";
import { Injectable, inject, signal } from "@angular/core";

/** Dark/light choice: toggles the `light` class on `html`. Lasts for the session; persisting it needs a backend setting. */
@Injectable({ providedIn: "root" })
export class Theme {
  private readonly document = inject(DOCUMENT);
  private readonly lightState = signal(false);

  readonly light = this.lightState.asReadonly();

  toggle(): void {
    const light = !this.lightState();
    this.lightState.set(light);
    this.document.documentElement.classList.toggle("light", light);
  }
}
