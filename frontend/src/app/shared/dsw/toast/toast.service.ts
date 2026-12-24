// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-208-g0843a7d2; rerun bin/preset.
import type { GlobalPositionStrategy } from "@angular/cdk/overlay";
import { Overlay, type OverlayRef } from "@angular/cdk/overlay";
import { ComponentPortal } from "@angular/cdk/portal";
import { inject, Injectable, Injector } from "@angular/core";
import { DSW_TOAST_TIMEOUT_MS, ToastComponent } from "./toast.component";

/** What a toast shows. */
export interface DswToastOptions {
  /** The text shown in the toast. */
  message: string;
  /** Optional trailing action label, e.g. "Undo". */
  action?: string;
  /** Milliseconds before the toast dismisses itself; 0 keeps it until dismissed or acted on. Default 5000, and 0 for an error or a toast with an action. */
  duration?: number;
  /** An error: the error colours, role="alert" and an assertive live region. */
  error?: boolean;
}

interface ActiveToast {
  finish(taken: boolean): void;
}

/**
 * One toast at a time, bottom-centre on a CDK overlay and above a phone's on-screen keyboard (visualViewport).
 * A plain toast passes after 5 s; an error and a toast with an action stay, with a Dismiss button, so nobody misses them.
 * `show()` resolves `true` when the action is chosen and `false` when the toast times out, is dismissed
 * (its button, Escape or `dismiss()`), or is replaced by a newer toast. Focus stays where it is.
 *
 *     const undo = await toast.show({ message: "Message archived", action: "Undo" });
 *     if (undo) restore();
 */
@Injectable({ providedIn: "root" })
export class DswToast {
  private readonly overlay = inject(Overlay);
  private readonly injector = inject(Injector);
  private active: ActiveToast | undefined;

  /** Shows a toast, replacing any current one (which resolves `false`). Resolves `true` if the action is taken. */
  show(options: DswToastOptions): Promise<boolean> {
    this.dismiss();
    const position = this.overlay
      .position()
      .global()
      .centerHorizontally()
      .bottom(`${this.keyboardInset()}px`);
    const overlayRef = this.overlay.create({
      positionStrategy: position,
      scrollStrategy: this.overlay.scrollStrategies.noop(),
      hasBackdrop: false,
    });
    const componentRef = overlayRef.attach(
      new ComponentPortal(ToastComponent, null, this.injector),
    );
    componentRef.setInput("message", options.message);
    componentRef.setInput("action", options.action ?? "");
    const stays = options.error === true || Boolean(options.action);
    componentRef.setInput(
      "duration",
      options.duration ?? (stays ? 0 : DSW_TOAST_TIMEOUT_MS),
    );
    componentRef.setInput("error", options.error ?? false);

    return new Promise<boolean>((resolve) => {
      const cleanups: Array<() => void> = [];
      let done = false;
      const finish = (taken: boolean): void => {
        if (done) return;
        done = true;
        for (const cleanup of cleanups) cleanup();
        this.active = undefined;
        overlayRef.dispose();
        resolve(taken);
      };
      cleanups.push(this.followKeyboard(overlayRef, position));
      const actions = componentRef.instance.actionTriggered.subscribe(() =>
        finish(true),
      );
      const dismissed = componentRef.instance.dismissed.subscribe(() =>
        finish(false),
      );
      cleanups.push(() => actions.unsubscribe());
      cleanups.push(() => dismissed.unsubscribe());
      this.active = { finish };
    });
  }

  /** Dismisses the current toast, resolving its promise `false`. */
  dismiss(): void {
    this.active?.finish(false);
  }

  /** Keeps the toast above an on-screen keyboard: the bottom offset follows visualViewport. */
  private followKeyboard(
    overlayRef: OverlayRef,
    position: GlobalPositionStrategy,
  ): () => void {
    const update = (): void => {
      position.bottom(`${this.keyboardInset()}px`);
      overlayRef.updatePosition();
    };
    const listen = (): Array<() => void> => {
      const stops: Array<() => void> = [];
      const add = (target: EventTarget | null, type: string): void => {
        if (!target) return;
        target.addEventListener(type, update);
        stops.push(() => target.removeEventListener(type, update));
      };
      add(window.visualViewport, "resize");
      add(window.visualViewport, "scroll");
      add(window, "resize");
      return stops;
    };
    const stops = listen();
    return () => {
      for (const stop of stops) stop();
    };
  }

  /** Pixels hidden at the bottom by the on-screen keyboard. */
  private keyboardInset(): number {
    const viewport = window.visualViewport;
    if (!viewport) return 0;
    return Math.max(
      0,
      window.innerHeight - viewport.height - viewport.offsetTop,
    );
  }
}
