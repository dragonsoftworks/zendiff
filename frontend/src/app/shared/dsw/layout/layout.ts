// Copied from dsw-guidelines presets/angular @ v1.0.0-818-gf240c2a; do not edit, rerun bin/preset.
import { computed, Directive, inject, input } from "@angular/core";
import { Layout, WindowClass } from "../../../core/layout/window-class";

/** A step of the --dsw-space-* scale a layout primitive's `gap` takes. */
export enum DswSpaceStep {
  One = "1",
  OneHalf = "1h",
  Two = "2",
  TwoHalf = "2h",
  Three = "3",
  Four = "4",
  Five = "5",
  Six = "6",
}

/** The horizontal alignment of a cluster's children. */
export enum DswJustify {
  Start = "start",
  Center = "center",
  End = "end",
  Between = "between",
}

const rank = (windowClass: string): number =>
  windowClass === "large"
    ? 3
    : windowClass === "expanded"
      ? 2
      : windowClass === "medium"
        ? 1
        : 0;

const spaceVar = (step: string): string => `var(--dsw-space-${step})`;

/**
 * Vertical layout: children in one column, the space step between them and no child margins.
 *
 *     <div dswStack>…</div>
 *     <div dswStack gap="5">…</div>
 */
@Directive({
  selector: "[dswStack]",
  host: {
    class: "dsw-stack",
    "[style.--dsw-stack-gap]": "gapVar()",
  },
})
export class StackDirective {
  /** The gap between children: a space step (`1`, `1h`, `2`, `2h`, `3`, `4`, `5`, `6`); default `3`. */
  readonly gap = input<`${DswSpaceStep}`>(DswSpaceStep.Three);
  protected readonly gapVar = computed(() => spaceVar(this.gap()));
}

/**
 * Horizontal row: children wrap and align at center, with a gap step and an optional justify.
 *
 *     <div dswCluster gap="2">…</div>
 *     <div dswCluster justify="between">…</div>
 */
@Directive({
  selector: "[dswCluster]",
  host: {
    class: "dsw-cluster",
    "[style.--dsw-cluster-gap]": "gapVar()",
    "[class.dsw-cluster-justify-start]": "justify() === 'start'",
    "[class.dsw-cluster-justify-center]": "justify() === 'center'",
    "[class.dsw-cluster-justify-end]": "justify() === 'end'",
    "[class.dsw-cluster-justify-between]": "justify() === 'between'",
  },
})
export class ClusterDirective {
  /** The gap between children: a space step; default `3`. */
  readonly gap = input<`${DswSpaceStep}`>(DswSpaceStep.Three);
  /** Main-axis alignment: `start`, `center`, `end` or `between`; default `start`. */
  readonly justify = input<`${DswJustify}`>(DswJustify.Start);
  protected readonly gapVar = computed(() => spaceVar(this.gap()));
}

/**
 * Two parts: the first child takes the free width, the last keeps its width; below `stackBelow` they stack vertically.
 *
 *     <div dswSplit>
 *       <h2>…</h2>
 *       <div dswCluster>…</div>
 *     </div>
 *     <div dswSplit stackBelow="expanded">…</div>
 */
@Directive({
  selector: "[dswSplit]",
  host: {
    class: "dsw-split",
    "[class.dsw-split-stacked]": "stacked()",
    "[style.--dsw-split-gap]": "gapVar()",
  },
})
export class SplitDirective {
  /** The window class at which the two parts sit side by side; below it they stack; default `medium`. */
  readonly stackBelow = input<`${WindowClass}`>(WindowClass.Medium);
  /** The gap between the two parts: a space step; default `3`. */
  readonly gap = input<`${DswSpaceStep}`>(DswSpaceStep.Three);
  private readonly windowClass = inject(Layout).windowClass;
  protected readonly stacked = computed(
    () => rank(this.windowClass()) < rank(this.stackBelow()),
  );
  protected readonly gapVar = computed(() => spaceVar(this.gap()));
}

/**
 * Centred column of at most one width token: inline padding space-3 on compact windows, space-4 from medium up.
 *
 *     <div dswCenter>…</div>
 *     <div dswCenter maxWidth="--dsw-reading-width">…</div>
 */
@Directive({
  selector: "[dswCenter]",
  host: {
    class: "dsw-center",
    "[class.dsw-center-wide]": "wide()",
    "[style.--dsw-center-max-width]": "maxWidthVar()",
  },
})
export class CenterDirective {
  /** The max-width token for the column; default `--dsw-page-width`. */
  readonly maxWidth = input("--dsw-page-width");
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

export const DSW_LAYOUT = [
  StackDirective,
  ClusterDirective,
  SplitDirective,
  CenterDirective,
] as const;
