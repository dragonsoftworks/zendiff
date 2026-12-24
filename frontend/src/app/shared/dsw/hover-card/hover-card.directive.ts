// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-271-g2ab60fd8; rerun bin/preset.
import { InputModalityDetector } from "@angular/cdk/a11y";
import type { OverlayRef } from "@angular/cdk/overlay";
import { Overlay } from "@angular/cdk/overlay";
import { ComponentPortal } from "@angular/cdk/portal";
import { DOCUMENT } from "@angular/common";
import type { ComponentRef, TemplateRef } from "@angular/core";
import {
  DestroyRef,
  Directive,
  ElementRef,
  Injectable,
  inject,
  input,
  output,
} from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { NavigationStart, Router } from "@angular/router";
import { filter, type Subscription } from "rxjs";
import {
  bindPopoverOverlay,
  popoverOverlayConfig,
} from "../popover/popover-overlay";
import { DswHoverCardComponent } from "./hover-card.component";

/** The pointer or focus rests this long on a link before its card opens. */
export const DSW_HOVER_CARD_OPEN_DELAY = 400;
/** The card stays this long after pointer and focus left, so the pointer can cross onto it. */
export const DSW_HOVER_CARD_CLOSE_DELAY = 200;

/** One card at a time on the page: the one that opens closes the other. */
@Injectable({ providedIn: "root" })
class OpenHoverCard {
  close: (() => void) | null = null;
}

interface OpenState {
  readonly link: HTMLAnchorElement;
  readonly ref: OverlayRef;
  readonly panel: ComponentRef<DswHoverCardComponent>;
  readonly subs: Subscription;
}

/**
 * Shows a read-only preview card beside a link while the pointer rests on it, or while it has keyboard focus. Put it on
 * the link, or on any element around links, injected HTML included: it serves every `a[href]` in and at its host. The
 * body is a template; its `$implicit` is what `dswHoverCardFor` returns for the link (default: the link itself), and
 * null or undefined means no card for that link. The function runs when a card opens.
 *
 *     <article dswProse [innerHTML]="body()" [dswHoverCard]="preview" [dswHoverCardFor]="previewOf"></article>
 *     <ng-template #preview let-item><strong>{{ item.title }}</strong> {{ item.summary }}</ng-template>
 *
 * The card never takes focus and is hidden from screen readers, so its body holds no control and nothing a user needs
 * that the linked page lacks. It opens below the link, above when there is no room. It closes when pointer and focus
 * left link and card, on Escape, scrolling, a press on the link, a press outside, navigation and destroy. Touch never
 * opens it. A body that loads its content shows a placeholder of about the final size.
 */
@Directive({
  selector: "[dswHoverCard]",
  exportAs: "dswHoverCard",
  host: {
    "(pointerover)": "pointerOver($event)",
    "(pointerout)": "pointerOut($event)",
    "(focusin)": "focusIn($event)",
    "(focusout)": "focusOut($event)",
    "(pointerdown)": "dismiss($event)",
    "(click)": "dismiss($event)",
    "(keydown.escape)": "cancel()",
  },
})
export class DswHoverCardDirective {
  /** The body template. */
  readonly dswHoverCard = input.required<TemplateRef<unknown>>();
  /** The body's `$implicit` for a link; null or undefined: no card. */
  readonly dswHoverCardFor = input<(link: HTMLAnchorElement) => unknown>(
    (link) => link,
  );
  /** Fires whenever an open card closes, except on destroy. */
  readonly closed = output();

  private readonly overlay = inject(Overlay);
  private readonly host =
    inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly document = inject(DOCUMENT);
  private readonly modality = inject(InputModalityDetector);
  private readonly shown = inject(OpenHoverCard);

  private state: OpenState | null = null;
  /** Closed cards that still fade out. */
  private readonly leaving = new Set<OverlayRef>();
  private pending: HTMLAnchorElement | null = null;
  /** The link under the pointer and the one with keyboard focus: each keeps its card open. */
  private hovered: HTMLAnchorElement | null = null;
  private focused: HTMLAnchorElement | null = null;
  private onCard = false;
  private openTimer: ReturnType<typeof setTimeout> | undefined;
  private closeTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    const onScroll = (event: Event): void => {
      const target = event.target;
      if (this.state) {
        if (
          target instanceof Node &&
          this.state.ref.overlayElement.contains(target)
        )
          return;
        this.close();
      }
      // Focusing a link may scroll it into view; that must not drop the card the focus asked for.
      if (this.pending !== this.focused) this.cancel();
    };
    this.document.addEventListener("scroll", onScroll, {
      capture: true,
      passive: true,
    });
    inject(Router)
      .events.pipe(
        filter((event) => event instanceof NavigationStart),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        this.close();
      });
    inject(DestroyRef).onDestroy(() => {
      this.document.removeEventListener("scroll", onScroll, { capture: true });
      this.detach();
      this.cancel();
      this.leaving.forEach((ref) => {
        this.remove(ref);
      });
    });
  }

  /** Closes an open card and drops a pending one. Focus does not move. */
  close(): void {
    this.cancel();
    this.shut();
  }

  protected pointerOver(event: PointerEvent): void {
    if (event.pointerType === "touch") return;
    if (this.state && !this.state.link.isConnected) this.close();
    const link = this.linkOf(event.target);
    if (!link || link === this.hovered) return;
    this.hovered = link;
    this.want(link);
  }

  protected pointerOut(event: PointerEvent): void {
    const link = this.linkOf(event.target);
    if (!link || this.linkOf(event.relatedTarget) === link) return;
    this.hovered = null;
    this.leave(link);
  }

  protected focusIn(event: FocusEvent): void {
    const link = this.linkOf(event.target);
    if (!link || this.modality.mostRecentModality !== "keyboard") return;
    this.focused = link;
    this.want(link);
  }

  protected focusOut(event: FocusEvent): void {
    const link = this.linkOf(event.target);
    if (!link || link !== this.focused) return;
    this.focused = null;
    this.leave(link);
  }

  /** A press on a link follows it: no card until pointer and focus have left and come back. */
  protected dismiss(event: Event): void {
    if (this.linkOf(event.target)) this.close();
  }

  protected cancel(): void {
    clearTimeout(this.openTimer);
    this.pending = null;
  }

  private linkOf(target: EventTarget | null): HTMLAnchorElement | null {
    if (!(target instanceof Element)) return null;
    const link = target.closest<HTMLAnchorElement>("a[href]");
    return link && this.host.contains(link) ? link : null;
  }

  private want(link: HTMLAnchorElement): void {
    if (this.state?.link === link) {
      clearTimeout(this.closeTimer);
      this.cancel();
      return;
    }
    this.cancel();
    this.pending = link;
    this.openTimer = setTimeout(() => {
      this.open(link);
    }, DSW_HOVER_CARD_OPEN_DELAY);
  }

  private leave(link: HTMLAnchorElement): void {
    if (this.pending === link && this.hovered !== link && this.focused !== link)
      this.cancel();
    this.scheduleClose();
  }

  private scheduleClose(): void {
    const link = this.state?.link;
    if (!link || this.onCard || this.hovered === link || this.focused === link)
      return;
    clearTimeout(this.closeTimer);
    this.closeTimer = setTimeout(() => {
      // Not `close()`: a card pending for another link stays pending.
      this.shut();
    }, DSW_HOVER_CARD_CLOSE_DELAY);
  }

  private open(link: HTMLAnchorElement): void {
    this.pending = null;
    if (!link.isConnected) return;
    const value = this.dswHoverCardFor()(link);
    if (value === null || value === undefined) return;
    this.close();
    this.shown.close?.();
    const ref = this.overlay.create(
      popoverOverlayConfig(
        this.overlay,
        link,
        this.overlay.scrollStrategies.noop(),
      ),
    );
    const panel = ref.attach(new ComponentPortal(DswHoverCardComponent));
    panel.setInput("content", this.dswHoverCard());
    panel.setInput("value", value);
    panel.changeDetectorRef.detectChanges();
    ref.updatePosition();
    const subs = bindPopoverOverlay(ref, link, this.document, () => {
      this.close();
    });

    const card = ref.overlayElement;
    const enter = (): void => {
      this.onCard = true;
      clearTimeout(this.closeTimer);
    };
    const exit = (): void => {
      this.onCard = false;
      this.scheduleClose();
    };
    card.addEventListener("pointerenter", enter);
    card.addEventListener("pointerleave", exit);
    subs.add(() => {
      card.removeEventListener("pointerenter", enter);
      card.removeEventListener("pointerleave", exit);
    });
    // Content that arrives after opening changes the size, so the card is placed again.
    if (typeof ResizeObserver === "function") {
      const resize = new ResizeObserver(() => {
        ref.updatePosition();
      });
      resize.observe(card);
      subs.add(() => {
        resize.disconnect();
      });
    }

    this.state = { link, ref, panel, subs };
    this.shown.close = () => {
      this.close();
    };
  }

  private shut(): void {
    if (this.detach()) this.closed.emit();
  }

  /** Removes the card; true when one was open. */
  private detach(): boolean {
    const current = this.state;
    if (!current) return false;
    this.state = null;
    this.onCard = false;
    clearTimeout(this.closeTimer);
    this.shown.close = null;
    current.subs.unsubscribe();
    this.fadeOut(current);
    return true;
  }

  private fadeOut({ ref, panel }: OpenState): void {
    this.leaving.add(ref);
    panel.setInput("leaving", true);
    panel.changeDetectorRef.detectChanges();
    const card = ref.overlayElement.querySelector("dsw-hover-card");
    // Asking for them also starts the fade; there is none with reduced motion.
    const running = card && "getAnimations" in card ? card.getAnimations() : [];
    if (running.length === 0) {
      this.remove(ref);
      return;
    }
    const done = (): void => {
      this.remove(ref);
    };
    // A fade that was cut short ends the card too.
    Promise.all(running.map((fade) => fade.finished)).then(done, done);
  }

  private remove(ref: OverlayRef): void {
    if (this.leaving.delete(ref)) ref.dispose();
  }
}
