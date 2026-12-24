// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-271-g2ab60fd8; rerun bin/preset.
import { CdkScrollable } from "@angular/cdk/scrolling";
import {
  afterNextRender,
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  Directive,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  model,
  type OnInit,
  signal,
  type Signal,
  untracked,
  viewChild,
} from "@angular/core";
import { Layout, WindowClass } from "../../../core/layout/window-class";
import { WINDOW_CLASS_RANK } from "../layout/layout";
import { RouteScroll } from "./route-scroll";

/** A side panel of the shell. */
export enum DswShellPanel {
  Start = "start",
  End = "end",
}

/** Which side panels have a hairline towards the main region. */
export enum DswShellLines {
  None = "none",
  Start = "start",
  End = "end",
  Both = "both",
}

/** Which side panels a wide window can close. */
export enum DswShellClosable {
  None = "none",
  Start = "start",
  End = "end",
  Both = "both",
}

let nextShellId = 0;

const panelIds = (
  id: string,
): Readonly<Record<`${DswShellPanel}`, string>> => ({
  start: `${id}-start`,
  end: `${id}-end`,
});

/**
 * The app's frame: a header, a scrolling main, optional start panel, end rail and a bottom dock, by content projection.
 *
 *     <dsw-app-shell>
 *       <dsw-top-bar dswShellHeader>
 *         <button type="button" dswButton="quiet" icon dswShellToggle="start" dswTopBarStart aria-label="Menu">
 *           <svg appIcon name="menu"></svg>
 *         </button>
 *         …
 *       </dsw-top-bar>
 *       <nav dswShellStart>…</nav>
 *       <router-outlet />
 *       <aside dswShellEnd>…</aside>
 *       <div dswShellDock>…format bar…</div>
 *     </dsw-app-shell>
 *
 * Header (`dswShellHeader`), start panel (`dswShellStart`), end rail (`dswShellEnd`) and dock (`dswShellDock`) are
 * optional; unmarked content is the main region: the one scroll region and the focus target for skip links
 * (`tabindex="-1"`, no ring). Main, not the document, scrolls: it is a `cdkScrollable`, so the CDK `ScrollDispatcher`
 * sees it, and a page moves it with `scrollTo`, focuses it with `focusMain` and reads or restores its position
 * through `scrollable`. A new route starts at the top, back and forward return to where the page was left, and a new query
 * or fragment alone moves nothing; `scroll: "manual"` on a navigation leaves main to the app. The shell is as high as the window and pads its bottom by `--_keyboard-inset`, the pixels an
 * on-screen keyboard hides (also set on the host, so children can read it), so the dock stays above the keyboard.
 *
 * In a window narrower than `drawerBelow` a panel that has a `dswShellToggle` is a drawer over the main region, below
 * the header, that slides in from its side while main dims. The toggle opens and closes it; Escape, a click beside it and following a link close it. What it covers
 * is inert, so the keyboard stays in the header and the drawer. A panel without a toggle stays beside the main region.
 *
 * `closable` names the panels a wide window can close too; their toggle then shows there and closes and opens them.
 * `startClosed` and `endClosed` hold that, two-way, for the app to store or to set from its own shortcut; the shell
 * stores nothing:
 *
 *     <dsw-app-shell closable="start" [(startClosed)]="sidebarClosed">
 *
 * A closed panel is kept, with its state and scroll position, but is inert: out of the tab order and hidden from screen
 * readers. Focus in a panel that closes moves to its toggle. Main takes the width at once while the panel slides out
 * over it. A panel closed from the start, or after the window changes, does not slide. Escape does not close it. The
 * drawer is separate: it neither reads nor changes this state.
 *
 * Widths: `--dsw-shell-panel-width` for a panel beside main (default: its content's), `--dsw-shell-drawer-width` for
 * a drawer. `panelLines` names the panels with a hairline towards main. A panel the
 * app does not fill takes no space; where its content comes and goes, keep the marked element itself in place and the
 * panel keeps its width, so main never moves.
 *
 * In print main is as long as its content, on as many sheets as it takes; header, panels and dock stay out.
 */
@Component({
  selector: "dsw-app-shell",
  imports: [CdkScrollable],
  template: `
    <div class="header"><ng-content select="[dswShellHeader]" /></div>
    @if (narrow()) {
      <div class="scrim" [class.is-open]="open()"></div>
    }
    <div
      #start
      class="start"
      [id]="ids.start"
      [class.is-drawer]="startDrawer()"
      [class.is-lined]="startLined()"
      [class.is-open]="open() === 'start'"
      [class.is-closed]="startAway()"
      [class.is-sliding]="startSliding()"
      [attr.tabindex]="startDrawer() ? -1 : null"
      [attr.inert]="
        startAway() || (startDrawer() && open() !== 'start') ? '' : null
      "
    >
      <ng-content select="[dswShellStart]" />
    </div>
    <main
      cdkScrollable
      #main
      class="main"
      id="main"
      tabindex="-1"
      [attr.inert]="open() ? '' : null"
    >
      <ng-content />
    </main>
    <div
      #end
      class="end"
      [id]="ids.end"
      [class.is-drawer]="endDrawer()"
      [class.is-lined]="endLined()"
      [class.is-open]="open() === 'end'"
      [class.is-closed]="endAway()"
      [class.is-sliding]="endSliding()"
      [attr.tabindex]="endDrawer() ? -1 : null"
      [attr.inert]="endAway() || (endDrawer() && open() !== 'end') ? '' : null"
    >
      <ng-content select="[dswShellEnd]" />
    </div>
    <div class="dock" [attr.inert]="open() ? '' : null">
      <ng-content select="[dswShellDock]" />
    </div>
  `,
  styleUrl: "./app-shell.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    "[style.--_keyboard-inset.px]": "keyboardInset()",
    "(click)": "onClick($event)",
    "(keydown.escape)": "close()",
  },
})
export class AppShellComponent {
  /** The window class from which the panels sit beside the main region; below it they are drawers. Default `expanded`. */
  readonly drawerBelow = input<`${WindowClass}`>(WindowClass.Expanded);
  /** Which side panels have a hairline towards the main region: `none`, `start`, `end` or `both`; default `none`. */
  readonly panelLines = input<`${DswShellLines}`>(DswShellLines.None);
  /** Which side panels a wide window can close: `none`, `start`, `end` or `both`; default `none`. */
  readonly closable = input<`${DswShellClosable}`>(DswShellClosable.None);
  /** Whether the start panel is closed in a wide window; counts only while `closable` names it. */
  readonly startClosed = model(false);
  /** Whether the end rail is closed in a wide window; counts only while `closable` names it. */
  readonly endClosed = model(false);
  /** The ids of the panels, for `aria-controls`. */
  readonly ids = panelIds(`dsw-shell-${nextShellId++}`);
  /** Pixels hidden at the bottom by an on-screen keyboard. */
  readonly keyboardInset = signal(0);

  /** The main region as a scroll box: `measureScrollOffset("top")`, `scrollTo`, `elementScrolled()`. */
  readonly scrollable = viewChild(CdkScrollable);

  private readonly windowClass = inject(Layout).windowClass;
  private readonly injector = inject(Injector);
  private readonly toggles = signal<readonly ShellToggleDirective[]>([]);
  private readonly start = viewChild.required<ElementRef<HTMLElement>>("start");
  private readonly main = viewChild.required<ElementRef<HTMLElement>>("main");
  private readonly end = viewChild.required<ElementRef<HTMLElement>>("end");
  private readonly routeScroll = new RouteScroll(this.main);
  /** Whether the window is too narrow for the panels to sit beside the main region. */
  readonly narrow = computed(
    () =>
      WINDOW_CLASS_RANK[this.windowClass()] <
      WINDOW_CLASS_RANK[this.drawerBelow()],
  );
  protected readonly startLined = computed(() =>
    ["start", "both"].includes(this.panelLines()),
  );
  protected readonly endLined = computed(() =>
    ["end", "both"].includes(this.panelLines()),
  );
  protected readonly startDrawer = computed(() => this.isDrawer("start"));
  protected readonly endDrawer = computed(() => this.isDrawer("end"));
  protected readonly startAway = computed(() => this.isAway("start"));
  protected readonly endAway = computed(() => this.isAway("end"));
  protected readonly startSliding = this.slides("start");
  protected readonly endSliding = this.slides("end");
  private readonly opened = linkedSignal<
    boolean,
    `${DswShellPanel}` | undefined
  >({ source: this.narrow, computation: () => undefined });
  /** The open drawer, if any. */
  readonly open = this.opened.asReadonly();

  constructor() {
    for (const [panel, away] of [
      [DswShellPanel.Start, this.startAway],
      [DswShellPanel.End, this.endAway],
    ] as const) {
      // After the render, before the browser takes the focus from what became inert.
      afterRenderEffect(() => {
        if (away()) untracked(() => this.rescueFocus(panel));
      });
    }
    const viewport = window.visualViewport;
    if (!viewport) return;
    const update = (): void => {
      this.keyboardInset.set(
        Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop),
      );
    };
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    inject(DestroyRef).onDestroy(() => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
    });
  }

  /** Whether a wide window can close the panel. */
  isClosable(panel: `${DswShellPanel}`): boolean {
    return [panel, "both"].includes(this.closable());
  }

  /** Whether what the panel's toggle controls is shown: the drawer, or in a wide window the closable panel. */
  isExpanded(panel: `${DswShellPanel}`): boolean {
    if (this.narrow() || !this.isClosable(panel)) return this.open() === panel;
    return !this.closedModel(panel)();
  }

  /**
   * Opens the drawer and moves the focus into it, or closes it. In a wide window it closes or opens a closable panel.
   */
  toggle(panel: `${DswShellPanel}`): void {
    if (!this.narrow() && this.isClosable(panel)) {
      this.closedModel(panel).update((closed) => !closed);
      return;
    }
    if (this.open() === panel) {
      this.close();
      return;
    }
    if (!this.isDrawer(panel)) return;
    this.opened.set(panel);
    const element = panel === "start" ? this.start() : this.end();
    this.focus(element.nativeElement);
  }

  /** Closes the open drawer and gives the focus back to its toggle. */
  close(): void {
    const panel = this.open();
    if (!panel) return;
    this.opened.set(undefined);
    this.toggles()
      .find((toggle) => toggle.dswShellToggle() === panel)
      ?.focus();
  }

  /** Scrolls the main region. */
  scrollTo(options: { top: number }): void {
    this.routeScroll.stop();
    this.scrollable()?.scrollTo(options);
  }

  /** Moves the focus to the main region without scrolling it. */
  focusMain(): void {
    this.main().nativeElement.focus({ preventScroll: true });
  }

  /** Makes a panel a drawer in a narrow window; returns the function that lets it go. */
  register(toggle: ShellToggleDirective): () => void {
    this.toggles.update((toggles) => [...toggles, toggle]);
    return () =>
      this.toggles.update((toggles) => toggles.filter((t) => t !== toggle));
  }

  private isDrawer(panel: `${DswShellPanel}`): boolean {
    return (
      this.narrow() &&
      this.toggles().some((toggle) => toggle.dswShellToggle() === panel)
    );
  }

  private closedModel(panel: `${DswShellPanel}`) {
    return panel === "start" ? this.startClosed : this.endClosed;
  }

  private isAway(panel: `${DswShellPanel}`): boolean {
    return (
      !this.narrow() && this.isClosable(panel) && this.closedModel(panel)()
    );
  }

  /** Whether the panel animates: once it was closed or opened in a wide window, until the window changes. */
  private slides(panel: `${DswShellPanel}`): Signal<boolean> {
    return linkedSignal<{ narrow: boolean; away: boolean }, boolean>({
      source: () => ({ narrow: this.narrow(), away: this.isAway(panel) }),
      computation: (now, before) =>
        before !== undefined &&
        !now.narrow &&
        !before.source.narrow &&
        (before.value || now.away !== before.source.away),
    });
  }

  private rescueFocus(panel: `${DswShellPanel}`): void {
    const element = (panel === "start" ? this.start() : this.end())
      .nativeElement;
    if (!element.contains(document.activeElement)) return;
    const toggle = this.toggles().find(
      (t) => t.dswShellToggle() === panel && !t.isInside(element),
    );
    if (toggle) toggle.focus();
    else this.focusMain();
  }

  protected onClick(event: Event): void {
    if (!this.open() || !(event.target instanceof Element)) return;
    if (event.target.classList.contains("scrim")) this.close();
    else if (event.target.closest("a")) {
      this.opened.set(undefined);
      this.focus(this.main().nativeElement);
    }
  }

  private focus(element: HTMLElement): void {
    afterNextRender(
      () => {
        element.focus({ preventScroll: true });
      },
      { injector: this.injector },
    );
  }
}

/**
 * The button that opens a panel of the shell as a drawer; it shows while the window is too narrow for the panel. For a
 * panel the shell's `closable` names it shows in a wide window too, and closes and opens the panel there. It works anywhere inside the shell, also in the app's own header component. Give it an `aria-label`.
 *
 *     <button type="button" dswButton="quiet" icon dswShellToggle="start" aria-label="Menu">…</button>
 */
@Directive({
  selector: "button[dswShellToggle]",
  host: {
    "[style.display]":
      "shell.narrow() || shell.isClosable(dswShellToggle()) ? null : 'none'",
    "[attr.aria-expanded]": "shell.isExpanded(dswShellToggle())",
    "[attr.aria-controls]": "shell.ids[dswShellToggle()]",
    "(click)": "shell.toggle(dswShellToggle())",
  },
})
export class ShellToggleDirective implements OnInit {
  /** The panel it opens: `start` or `end`. */
  readonly dswShellToggle = input.required<`${DswShellPanel}`>();
  protected readonly shell = inject(AppShellComponent);
  private readonly element =
    inject<ElementRef<HTMLButtonElement>>(ElementRef).nativeElement;
  private readonly destroyRef = inject(DestroyRef);

  ngOnInit(): void {
    this.destroyRef.onDestroy(this.shell.register(this));
  }

  /** Whether the button sits in `element`. */
  isInside(element: Element): boolean {
    return element.contains(this.element);
  }

  /** Moves the focus to the button. */
  focus(): void {
    this.element.focus();
  }
}

export const DSW_APP_SHELL = [AppShellComponent, ShellToggleDirective] as const;
