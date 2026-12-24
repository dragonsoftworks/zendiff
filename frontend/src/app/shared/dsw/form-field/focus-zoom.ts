// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-208-g0843a7d2; rerun bin/preset.
import { Platform } from "@angular/cdk/platform";
import { Injectable, inject } from "@angular/core";
import { Meta } from "@angular/platform-browser";

/**
 * Keeps an iPhone from zooming the page when a field with text under 16px takes the focus. Every kit field injects it.
 * iOS alone reads `maximum-scale` this way and still lets people zoom by pinching; elsewhere it would forbid that, so
 * `index.html` never sets it.
 */
@Injectable({ providedIn: "root" })
export class DswFocusZoom {
  constructor() {
    if (!inject(Platform).IOS) return;
    inject(Meta).updateTag({
      name: "viewport",
      content: "width=device-width, initial-scale=1, maximum-scale=1",
    });
  }
}
