// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-208-g0843a7d2; rerun bin/preset.
import {
  afterNextRender,
  DestroyRef,
  type ElementRef,
  inject,
  Injector,
  type Signal,
} from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { NavigationEnd, NavigationStart, Router } from "@angular/router";

/** How long a restored position waits for content that loads after the route. */
const RESTORE_MS = 5000;

const USER_SCROLLS = ["wheel", "touchstart", "pointerdown", "keydown"] as const;

const pathOf = (url: string): string => url.split(/[?#]/, 1)[0] ?? "";

/**
 * Does for the shell's main region what the router's own scroll restoration does for the window, which never scrolls
 * here: a new path starts at the top, back and forward return to the position left behind. A change of the query or the
 * fragment alone, and a navigation with `scroll: "manual"`, leave main where it is.
 */
export class RouteScroll {
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly main: Signal<ElementRef<HTMLElement>>;
  /** Scroll offsets by the id of the navigation that opened the page. */
  private readonly left = new Map<number, number>();
  private pageId = this.router.lastSuccessfulNavigation()?.id ?? 0;
  private path = pathOf(this.router.url);
  private popped = false;
  private restored: number | undefined;
  private stopWaiting: (() => void) | undefined;

  constructor(main: Signal<ElementRef<HTMLElement>>) {
    this.main = main;
    this.router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event instanceof NavigationStart) this.leave(event);
      else if (event instanceof NavigationEnd) this.arrive(event);
    });
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  /** Gives up a restore that still waits for content: someone else moves main now. */
  stop(): void {
    this.stopWaiting?.();
    this.stopWaiting = undefined;
  }

  private leave(event: NavigationStart): void {
    this.stop();
    this.left.set(this.pageId, this.main().nativeElement.scrollTop);
    this.popped = event.navigationTrigger === "popstate";
    this.restored = this.left.get(event.restoredState?.navigationId ?? -1);
  }

  private arrive(event: NavigationEnd): void {
    const path = pathOf(event.urlAfterRedirects);
    const isNew = path !== this.path;
    this.path = path;
    this.pageId = event.id;
    if (this.router.currentNavigation()?.extras.scroll === "manual") return;
    const top = (this.popped ? this.restored : undefined) ?? (isNew ? 0 : null);
    if (top === null) return;
    afterNextRender(() => this.reach(top), { injector: this.injector });
  }

  /** Scrolls to `top`; while the content is still too short for it, tries again as the content grows. */
  private reach(top: number): void {
    this.stop();
    const main = this.main().nativeElement;
    const arrived = (): boolean => {
      main.scrollTop = top;
      return main.scrollTop >= top - 1;
    };
    if (arrived()) return;
    const stop = (): void => this.stop();
    const observer = new MutationObserver(() => {
      if (arrived()) stop();
    });
    observer.observe(main, { childList: true, subtree: true });
    const timer = setTimeout(stop, RESTORE_MS);
    for (const type of USER_SCROLLS)
      main.addEventListener(type, stop, { passive: true });
    this.stopWaiting = () => {
      observer.disconnect();
      clearTimeout(timer);
      for (const type of USER_SCROLLS) main.removeEventListener(type, stop);
    };
  }
}
