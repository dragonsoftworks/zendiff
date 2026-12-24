// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-246-g31b2f97b; rerun bin/preset.
import {
  booleanAttribute,
  computed,
  DestroyRef,
  Directive,
  effect,
  ElementRef,
  inject,
  input,
  signal,
} from "@angular/core";
import { Layout, WindowClass } from "../../../core/layout/window-class";

/** What a gap separates, tightest first. Each name is one `--dsw-space-*` token. */
export enum DswGap {
  /** Parts that touch: icon buttons in a row, rows of a list. */
  None = "none",
  /** Lines of one item: a title and its detail. */
  Line = "line",
  /** Parts of one item: an icon and its label, buttons in a row. */
  Label = "label",
  /** Between a frame's edge and its content. */
  Card = "card",
  /** Items or groups side by side: form fields, cards, toolbar groups. */
  Group = "group",
  /** Sections of a page. */
  Section = "section",
  /** The columns of a page. */
  Page = "page",
}

/** The horizontal alignment of a cluster's children. */
export enum DswJustify {
  Start = "start",
  Center = "center",
  End = "end",
  Between = "between",
}

/** Where a cluster's children sit across it. */
export enum DswRowAlign {
  Center = "center",
  /** A control or icon beside a text of several lines. */
  Start = "start",
  /** Texts of different sizes on one line. */
  Baseline = "baseline",
}

/** Where a stack's children sit across it. */
export enum DswAlign {
  /** As wide as the stack: text, fields, cards. */
  Stretch = "stretch",
  Start = "start",
  Center = "center",
  End = "end",
}

/** Order of the window classes. A `Record` over `WindowClass`, so a new member fails to compile until it is ranked. */
export const WINDOW_CLASS_RANK: Record<`${WindowClass}`, number> = {
  [WindowClass.Compact]: 0,
  [WindowClass.Medium]: 1,
  [WindowClass.Expanded]: 2,
  [WindowClass.Large]: 3,
};

const rank = (windowClass: `${WindowClass}`): number =>
  WINDOW_CLASS_RANK[windowClass];

const spaceVar = (gap: `${DswGap}`): string =>
  gap === "none" ? "0" : `var(--dsw-space-${gap})`;

/**
 * Vertical layout: children in one column with one gap between them and no child margins.
 *
 *     <div dswStack>…</div>
 *     <div dswStack gap="section">…</div>
 *     <div dswStack align="start">…text, then a button as wide as its label…</div>
 */
@Directive({
  selector: "[dswStack]",
  host: {
    class: "dsw-stack",
    "[style.--_stack-gap]": "gapVar()",
    "[class.dsw-stack-align-start]": "align() === 'start'",
    "[class.dsw-stack-align-center]": "align() === 'center'",
    "[class.dsw-stack-align-end]": "align() === 'end'",
  },
})
export class StackDirective {
  /** What the gap separates: `none`, `line`, `label`, `card`, `group`, `section` or `page`; default `group`. */
  readonly gap = input<`${DswGap}`>(DswGap.Group);
  /** Across the stack: `stretch` (default), `start`, `center` or `end`. Only `stretch` widens a child. */
  readonly align = input<`${DswAlign}`>(DswAlign.Stretch);
  protected readonly gapVar = computed(() => spaceVar(this.gap()));
}

/**
 * Horizontal row: children wrap and align at center, with one gap and an optional justify. Mark one child
 * `dswClusterFill` to give it the free width; bind it to give the width only while an optional neighbour is missing.
 * `nowrap` keeps one line, for a row inside a bar whose height is fixed: a text in it truncates (`dswTruncate`).
 *
 *     <div dswCluster gap="label">…</div>
 *     <div dswCluster><h2 dswClusterFill>Title</h2>…actions…</div>
 *     <div dswCluster><h2 [dswClusterFill]="!note()">Title</h2>@if (note()) {...}</div>
 *     <span dswToolbarEnd dswCluster nowrap gap="label">…</span>
 */
@Directive({
  selector: "[dswCluster]",
  host: {
    class: "dsw-cluster",
    "[style.--_cluster-gap]": "gapVar()",
    "[class.dsw-cluster-nowrap]": "nowrap()",
    "[class.dsw-cluster-align-start]": "align() === 'start'",
    "[class.dsw-cluster-align-baseline]": "align() === 'baseline'",
    "[class.dsw-cluster-justify-start]": "justify() === 'start'",
    "[class.dsw-cluster-justify-center]": "justify() === 'center'",
    "[class.dsw-cluster-justify-end]": "justify() === 'end'",
    "[class.dsw-cluster-justify-between]": "justify() === 'between'",
  },
})
export class ClusterDirective {
  /** What the gap separates; default `group`. */
  readonly gap = input<`${DswGap}`>(DswGap.Group);
  /** Main-axis alignment: `start`, `center`, `end` or `between`; default `start`. */
  readonly justify = input<`${DswJustify}`>(DswJustify.Start);
  /** Across the row: `center` (default), `start` or `baseline`. */
  readonly align = input<`${DswRowAlign}`>(DswRowAlign.Center);
  /** One line at every width, for a row inside a bar. */
  readonly nowrap = input(false, { transform: booleanAttribute });
  protected readonly gapVar = computed(() => spaceVar(this.gap()));
}

/**
 * One child of a `dswCluster` takes the free width of the row. Bind the input to take it only while an optional
 * neighbour is missing: `<h2 [dswClusterFill]="!note()">Title</h2>`.
 */
@Directive({
  selector: "[dswClusterFill]",
  host: {
    "[class.dsw-cluster-fill]": "dswClusterFill()",
  },
})
export class ClusterFillDirective {
  /** Whether this item takes the free width; default true. */
  readonly dswClusterFill = input(true, { transform: booleanAttribute });
}

/**
 * Two parts: the first child takes the free width, the last keeps its width; when the split itself is narrower than
 * `stackBelow` they stack, so it also works in a narrow panel of a wide window. With `startWidth` it is mirrored: the
 * first child is that wide, in a column shared by sibling splits of one token, at the top, and the last takes the rest.
 *
 *     <div dswSplit>
 *       <h2>…</h2>
 *       <div dswCluster>…</div>
 *     </div>
 *     <div dswSplit stackBelow="expanded">…</div>
 *     <section dswSplit startWidth="--app-month-width"><h2>…</h2><div dswGrid>…</div></section>
 */
@Directive({
  selector: "[dswSplit]",
  host: {
    class: "dsw-split",
    "[class.dsw-split-medium]": "stackBelow() === 'medium'",
    "[class.dsw-split-expanded]": "stackBelow() === 'expanded'",
    "[class.dsw-split-large]": "stackBelow() === 'large'",
    "[class.dsw-split-start-width]": "startWidth() !== undefined",
    "[style.--_split-start]": "startVar()",
    "[style.--_split-gap]": "gapVar()",
  },
})
export class SplitDirective {
  /** The width of the split, named as a window class, from which its parts sit side by side; `compact` never stacks. Default `medium`. */
  readonly stackBelow = input<`${WindowClass}`>(WindowClass.Medium);
  /** What the gap separates; default `group`. */
  readonly gap = input<`${DswGap}`>(DswGap.Group);
  /** The size token of the first part's width, which lets the last grow; default none, so the first grows. */
  readonly startWidth = input<`--${string}`>();
  protected readonly gapVar = computed(() => spaceVar(this.gap()));
  protected readonly startVar = computed(() => {
    const token = this.startWidth();
    return token ? `var(${token})` : null;
  });
}

/**
 * Centred column of at most one width token: inline padding `group` on compact windows, `section` from medium up.
 * `vertical` also centres the children on the block axis and fills at least the parent's height; on the page's own
 * `<main>`, which is a page root outside the shell, at least the window's.
 *
 *     <div dswCenter>…</div>
 *     <main dswCenter vertical>…</main>
 *     <div dswCenter maxWidth="--app-form-width">…</div>
 */
@Directive({
  selector: "[dswCenter]",
  host: {
    class: "dsw-center",
    "[class.dsw-center-wide]": "wide()",
    "[class.dsw-center-vertical]": "vertical()",
    "[style.--_center-max-width]": "maxWidthVar()",
  },
})
export class CenterDirective {
  /** The width token of the column's text, sides not counted; default `--dsw-page-width`. */
  readonly maxWidth = input("--dsw-page-width");
  /** Also centre on the block axis and fill the parent's height, or the window's on a `<main>`. */
  readonly vertical = input(false, { transform: booleanAttribute });
  private readonly windowClass = inject(Layout).windowClass;
  protected readonly wide = computed(
    () => rank(this.windowClass()) >= rank(WindowClass.Medium),
  );
  protected readonly maxWidthVar = computed(() => {
    const token = this.maxWidth();
    if (token.startsWith("var(")) return token;
    return `var(${token.startsWith("--") ? token : `--${token}`})`;
  });
}

/**
 * Cards or tiles of one kind: as many equal columns as fit, one on a narrow screen, with no query.
 *
 *     <div dswGrid>…</div>
 *     <div dswGrid minWidth="--app-tile" gap="label">…</div>
 */
@Directive({
  selector: "[dswGrid]",
  host: {
    class: "dsw-grid",
    "[style.--_grid-min]": "minVar()",
    "[style.--_grid-gap]": "gapVar()",
  },
})
export class GridDirective {
  /** The size token below which a column is not made; default `--dsw-menu-max-width`. */
  readonly minWidth = input<`--${string}`>("--dsw-menu-max-width");
  /** What the gap separates; default `group`. */
  readonly gap = input<`${DswGap}`>(DswGap.Group);
  protected readonly minVar = computed(() => `var(${this.minWidth()})`);
  protected readonly gapVar = computed(() => spaceVar(this.gap()));
}

/**
 * Children share one grid cell, so one sits over another without `position`: a skeleton over content, a line over a
 * bar. The first child sets the size; `dswOverlapTop` on a child lifts it above its siblings.
 *
 *     <div dswOverlap><img … /><span dswOverlapTop>Badge</span></div>
 */
@Directive({ selector: "[dswOverlap]", host: { class: "dsw-overlap" } })
export class OverlapDirective {}

/** Lifts one child of a `dswOverlap` above its siblings (`--dsw-z-raised`). */
@Directive({ selector: "[dswOverlapTop]", host: { class: "dsw-overlap-top" } })
export class OverlapTopDirective {}

/**
 * A row of equal columns counted at run time: the days of a month, the hours of a day. Children place themselves with
 * `dswTrack`; rows of one count line up under each other.
 *
 *     <div [dswTracks]="days().length" minWidth="--app-day">
 *       <div [dswTrack]="loan.day" [span]="loan.days">…</div>
 *     </div>
 */
@Directive({
  selector: "[dswTracks]",
  host: {
    class: "dsw-tracks",
    "[style.--_tracks]": "dswTracks()",
    "[style.--_tracks-min]": "minVar()",
  },
})
export class TracksDirective {
  /** The number of columns. */
  readonly dswTracks = input.required<number>();
  /** The size token a column never gets narrower than; default none, so columns shrink with the row. */
  readonly minWidth = input<`--${string}`>();
  protected readonly minVar = computed(() => {
    const token = this.minWidth();
    return token ? `var(${token})` : null;
  });
}

/** Places a child of `dswTracks`: its first column, from 1, and how many it spans. All share the first row. */
@Directive({
  selector: "[dswTrack]",
  host: {
    class: "dsw-track",
    "[style.--_track]": "dswTrack()",
    "[style.--_track-span]": "span()",
  },
})
export class TrackDirective {
  /** The first column, from 1. */
  readonly dswTrack = input.required<number>();
  /** The number of columns covered; default 1. */
  readonly span = input(1);
}

/** The edge a sticky element sticks to. */
export enum DswStickyEdge {
  Top = "top",
  Bottom = "bottom",
  Start = "start",
}

/** Which axes a `dswScroll` region scrolls on: `block` (default) is vertical only, `both` also scrolls sideways. */
export enum DswScrollAxis {
  Block = "block",
  Both = "both",
}

/**
 * A scroll region on the block axis. What `dswSticky` pins inside it never covers the focused element: the region keeps
 * the measured size of each pinned edge free when the browser scrolls to focus. Long words wrap inside it. Give it a
 * `max-block-size` to scroll vertically, or `axis="both"` for a wide surface such as a chart. No element shows a
 * scrollbar; `scrollbar` shows this one's, for a surface that needs it.
 *
 *     <div dswScroll class="days"><div dswSticky>…</div>…</div>
 *     <div dswScroll axis="both" class="chart">…</div>
 */
@Directive({
  selector: "[dswScroll]",
  host: {
    class: "dsw-scroll",
    "[class.dsw-scroll-bar]": "scrollbar()",
    "[class.dsw-scroll-both]": "axis() === 'both'",
    "[style.--_scroll-top.px]": "sizes().top",
    "[style.--_scroll-bottom.px]": "sizes().bottom",
    "[style.--_scroll-start.px]": "sizes().start",
  },
})
export class ScrollDirective {
  /** Which axes scroll: `block` (default, vertical only) or `both` (also sideways for a wide surface). */
  readonly axis = input<`${DswScrollAxis}`>(DswScrollAxis.Block);
  /** Shows the region's scrollbar, which the theme hides everywhere. */
  readonly scrollbar = input(false, { transform: booleanAttribute });
  protected readonly sizes = signal<Record<`${DswStickyEdge}`, number>>({
    top: 0,
    bottom: 0,
    start: 0,
  });
  private readonly pinned = new Map<
    Element,
    { edge: `${DswStickyEdge}`; size: number }
  >();
  private readonly observer =
    typeof ResizeObserver === "undefined"
      ? undefined
      : new ResizeObserver((entries) => this.measure(entries));

  constructor() {
    inject(DestroyRef).onDestroy(() => this.observer?.disconnect());
  }

  /** Keeps the size of a pinned element free at its edge; returns the function that lets it go. */
  pin(element: Element, edge: `${DswStickyEdge}`): () => void {
    this.pinned.set(element, { edge, size: 0 });
    this.observer?.observe(element);
    return () => {
      this.observer?.unobserve(element);
      this.pinned.delete(element);
      this.update();
    };
  }

  private measure(entries: readonly ResizeObserverEntry[]): void {
    for (const { target, borderBoxSize } of entries) {
      const pin = this.pinned.get(target);
      const box = borderBoxSize[0];
      if (pin && box)
        pin.size = pin.edge === "start" ? box.inlineSize : box.blockSize;
    }
    this.update();
  }

  private update(): void {
    const sizes = { top: 0, bottom: 0, start: 0 };
    for (const { edge, size } of this.pinned.values())
      sizes[edge] = Math.max(sizes[edge], size);
    this.sizes.set(sizes);
  }
}

/**
 * Sticks to an edge of its scroll container, above the content (`--dsw-z-bar`); a start edge stays under a top or bottom
 * one, so a pinned column slides below a pinned header. Inside a `dswScroll` focus stays clear of it.
 *
 *     <nav dswSticky>…</nav>
 *     <div dswSticky edge="start">…</div>
 */
@Directive({
  selector: "[dswSticky]",
  host: {
    class: "dsw-sticky",
    "[class.dsw-sticky-bottom]": "edge() === 'bottom'",
    "[class.dsw-sticky-start]": "edge() === 'start'",
  },
})
export class StickyDirective {
  /** The edge to stick to: `top`, `bottom` or `start`; default `top`. */
  readonly edge = input<`${DswStickyEdge}`>(DswStickyEdge.Top);

  constructor() {
    const scroll = inject(ScrollDirective, { optional: true });
    const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    effect((onCleanup) => {
      if (scroll) onCleanup(scroll.pin(element, this.edge()));
    });
  }
}

export const DSW_LAYOUT = [
  StackDirective,
  ClusterDirective,
  ClusterFillDirective,
  SplitDirective,
  CenterDirective,
  GridDirective,
  OverlapDirective,
  OverlapTopDirective,
  TracksDirective,
  TrackDirective,
  ScrollDirective,
  StickyDirective,
] as const;
