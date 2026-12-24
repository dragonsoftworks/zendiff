// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-246-g31b2f97b; rerun bin/preset.
import { NgTemplateOutlet } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  Directive,
  TemplateRef,
  computed,
  contentChildren,
  effect,
  inject,
  input,
  model,
} from "@angular/core";
import { Tab, TabContent, TabList, TabPanel, Tabs } from "@angular/aria/tabs";

/** The control-scale sizes of the tab list (--dsw-control-xs|sm|md|lg). */
export enum DswTabsSize {
  Xs = "xs",
  Sm = "sm",
  Md = "md",
  Lg = "lg",
}

/** `automatic` selects a tab when focus moves to it; `manual` waits for click, Enter or Space. */
export enum DswTabsActivation {
  Automatic = "automatic",
  Manual = "manual",
}

/** One tab in a `dsw-tabs` list: `value` links it to the `<ng-template dswTabPanel="value">` body. */
export interface DswTab {
  readonly value: string;
  readonly label: string;
  readonly disabled?: boolean;
}

/** Marks a template as the body of the tab with this value: `<ng-template dswTabPanel="files">…</ng-template>`. */
@Directive({ selector: "ng-template[dswTabPanel]" })
export class DswTabPanelDirective {
  /** The value of the `DswTab` this template belongs to. */
  readonly value = input.required<string>({ alias: "dswTabPanel" });
  readonly templateRef = inject<TemplateRef<unknown>>(TemplateRef);
}

/**
 * Tabs on Angular Aria Tabs (kit.md "Catalogue"): a horizontal tab list and its panels, roving focus with arrow keys,
 * Home/End, automatic or manual activation, disabled tabs, and the selected tab's segmented highlight
 * (`--dsw-tabs-selected-bg`, `--dsw-tabs-selected-ring`). Sizes follow the control model (`xs|sm|md|lg`, unset follows the context);
 * the default sm is the segmented quick filter.
 *
 *     <dsw-tabs [tabs]="[{ value: 'all', label: 'All' }]" [(selected)]="tab" ariaLabel="Filter">
 *       <ng-template dswTabPanel="all">…</ng-template>
 *     </dsw-tabs>
 *
 * `selected` falls back to the first enabled tab when unset or no longer present. Panels render lazily through
 * Aria's `ngTabContent`; an inactive panel is inert and hidden. Import `DSW_TABS`.
 */
@Component({
  selector: "dsw-tabs",
  imports: [NgTemplateOutlet, Tabs, TabList, Tab, TabPanel, TabContent],
  template: `
    <div ngTabs>
      <div
        ngTabList
        class="tab-list"
        [selectedTab]="activeValue()"
        (selectedTabChange)="onSelectedTab($event)"
        [selectionMode]="selectionMode()"
        [softDisabled]="false"
        [attr.aria-label]="ariaLabel() || null"
      >
        @for (row of rows(); track row.value) {
          <div
            ngTab
            class="tab"
            [class.dsw-tab-selected]="row.value === activeValue()"
            [value]="row.value"
            [disabled]="row.disabled ?? false"
          >
            <span class="segment"
              ><span class="text">{{ row.label }}</span></span
            >
          </div>
        }
      </div>
      @for (row of rows(); track row.value) {
        <div class="dsw-tab-panel" ngTabPanel [value]="row.value">
          <ng-template ngTabContent>
            @if (row.panel; as panel) {
              <ng-container [ngTemplateOutlet]="panel" />
            }
          </ng-template>
        </div>
      }
    </div>
  `,
  styleUrl: "./tabs.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: "dsw-tabs",
    "[class.dsw-tabs-xs]": "size() === 'xs'",
    "[class.dsw-tabs-sm]": "size() === 'sm'",
    "[class.dsw-tabs-md]": "size() === 'md'",
    "[class.dsw-tabs-lg]": "size() === 'lg'",
    "[attr.data-dsw-size]": "size() || null",
  },
})
export class DswTabsComponent {
  /** The tabs in order; each value needs a matching `dswTabPanel` template to show content. */
  readonly tabs = input.required<readonly DswTab[]>();
  /** Value of the selected tab; two-way. Falls back to the first enabled tab when unset. */
  readonly selected = model<string | undefined>(undefined);
  /** `automatic` (default) selects on focus; `manual` selects on click, Enter or Space. */
  readonly activation = input<`${DswTabsActivation}`>(
    DswTabsActivation.Automatic,
  );
  /** Control-scale size: `xs`, `sm`, `md` or `lg`; unset follows the size the container sets, else md. */
  readonly size = input<`${DswTabsSize}` | "">("");
  /** Accessible name of the tab list, when no visible heading labels it. */
  readonly ariaLabel = input<string>();

  private readonly panelTemplates = contentChildren(DswTabPanelDirective);
  private readonly panels = computed(
    () =>
      new Map(
        this.panelTemplates().map((panel) => [
          panel.value(),
          panel.templateRef,
        ]),
      ),
  );
  protected readonly rows = computed(() => {
    const panels = this.panels();
    return this.tabs().map((tab) => ({ ...tab, panel: panels.get(tab.value) }));
  });
  protected readonly activeValue = computed<string | undefined>(() => {
    const tabs = this.tabs();
    const current = this.selected();
    return (
      tabs.find((tab) => tab.value === current && !tab.disabled)?.value ??
      tabs.find((tab) => !tab.disabled)?.value
    );
  });
  protected readonly selectionMode = computed<"follow" | "explicit">(() =>
    this.activation() === "automatic" ? "follow" : "explicit",
  );

  constructor() {
    effect(() => {
      const active = this.activeValue();
      if (active !== undefined && active !== this.selected()) {
        this.selected.set(active);
      }
    });
  }

  protected onSelectedTab(value: string | undefined): void {
    if (value !== undefined && value !== this.selected()) {
      this.selected.set(value);
    }
  }
}

export const DSW_TABS = [DswTabsComponent, DswTabPanelDirective] as const;
