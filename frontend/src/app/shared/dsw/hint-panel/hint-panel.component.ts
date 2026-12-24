// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-208-g0843a7d2; rerun bin/preset.
import {
  ChangeDetectionStrategy,
  Component,
  Directive,
  computed,
  ErrorHandler,
  inject,
  InjectionToken,
  input,
  type OnInit,
  output,
  signal,
} from "@angular/core";
import { ButtonDirective } from "../button/button";
import type { DswIconName } from "../icon/icons";
import { IconComponent } from "../icon/icon.component";

/**
 * Where dismissed hints are remembered: the app's preferences port. `isDismissed` resolves true once the hint with
 * that id was dismissed; `dismiss` remembers it. The default keeps them in memory for the session; an app provides
 * one backed by its settings (desktop keeps no browser storage).
 */
export interface DswHintStore {
  isDismissed(id: string): Promise<boolean>;
  dismiss(id: string): Promise<void>;
}

export const DSW_HINT_STORE = new InjectionToken<DswHintStore>(
  "DSW_HINT_STORE",
  {
    factory: (): DswHintStore => {
      const kept = new Set<string>();
      return {
        isDismissed: (id) => Promise.resolve(kept.has(id)),
        dismiss: (id) => {
          kept.add(id);
          return Promise.resolve();
        },
      };
    },
  },
);

/** Marks the element projected into the action slot of a hint panel (a button or link). */
@Directive({ selector: "[dswHintAction]", host: { class: "dsw-hint-action" } })
export class HintActionDirective {}

/**
 * A dismissible inline hint (`dsw-hint-panel`): icon, title, text and an optional action. Dismissal is remembered
 * by `hintId` through `DSW_HINT_STORE`, so a dismissed hint stays gone. The panel stays hidden until the store has
 * answered, so a dismissed hint never flashes; hidden, it takes no room, not even a gap.
 *
 *     <dsw-hint-panel hintId="inbox-filters" heading="Filter the inbox" icon="info">
 *       Type a repository name to narrow the list.
 *       <button dswHintAction dswButton="quiet" size="sm" type="button">Show me</button>
 *     </dsw-hint-panel>
 *
 * A failed store write brings the hint back and reports the error.
 */
@Component({
  selector: "dsw-hint-panel",
  imports: [ButtonDirective, IconComponent],
  template: `
    @if (shown()) {
      <section class="panel" role="note" [attr.aria-label]="heading()">
        <svg appIcon [name]="icon()" class="icon"></svg>
        <div class="body">
          <p class="title">{{ heading() }}</p>
          <p class="text"><ng-content /></p>
        </div>
        <div class="end">
          <ng-content select="[dswHintAction]" />
          <button
            dswButton="quiet"
            size="xs"
            icon
            class="dismiss"
            type="button"
            aria-label="Dismiss"
            i18n-aria-label="@@dsw.hint-panel.dismiss"
            (click)="dismiss()"
          >
            <svg appIcon name="x"></svg>
          </button>
        </div>
      </section>
    }
  `,
  styleUrl: "./hint-panel.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: "dsw-hint-panel", "[class.dsw-nothing]": "!shown()" },
})
export class HintPanelComponent implements OnInit {
  private readonly store = inject(DSW_HINT_STORE);
  private readonly errors = inject(ErrorHandler);
  private readonly dismissedState = signal<boolean | undefined>(undefined);

  /** The key the dismissal is remembered under; unique per hint in the app. */
  readonly hintId = input.required<string>();
  readonly heading = input.required<string>();
  /** A kit icon name; default `info`. */
  readonly icon = input<DswIconName>("info");
  /** Fires after the user dismissed the hint, before the store has answered. */
  readonly dismissed = output();

  /** True once the store said the hint is not dismissed, and until the user dismisses it. */
  protected readonly shown = computed(() => this.dismissedState() === false);

  /** Settles when the store has answered (for specs). */
  ready: Promise<void> = Promise.resolve();

  ngOnInit(): void {
    this.ready = this.load();
  }

  private async load(): Promise<void> {
    try {
      this.dismissedState.set(await this.store.isDismissed(this.hintId()));
    } catch (error) {
      // The memory is unreadable: show the hint, and report why.
      this.dismissedState.set(false);
      this.errors.handleError(error);
    }
  }

  protected async dismiss(): Promise<void> {
    this.dismissedState.set(true);
    this.dismissed.emit();
    try {
      await this.store.dismiss(this.hintId());
    } catch (error) {
      this.dismissedState.set(false);
      this.errors.handleError(error);
    }
  }
}

export const DSW_HINT_PANEL = [
  HintPanelComponent,
  HintActionDirective,
] as const;
