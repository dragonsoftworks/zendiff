import { DecimalPipe, NgTemplateOutlet } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from "@angular/core";
import { ButtonDirective } from "../../../shared/dsw/button/button";
import { DocumentSkeletonComponent } from "../../../shared/dsw/document-skeleton/document-skeleton.component";
import { EmptyStateComponent } from "../../../shared/dsw/empty-state/empty-state.component";
import { ErrorMessageComponent } from "../../../shared/dsw/error-message/error-message.component";
import { DSW_FOCUS_RING } from "../../../shared/dsw/focus-ring/focus-ring";
import { DSW_ICON } from "../../../shared/dsw/icon/icon.component";
import { DSW_LAYOUT } from "../../../shared/dsw/layout/layout";
import { delayedLoading } from "../../../shared/util/delayed-loading";
import { ChangeKind, FileContentKind } from "../data/review-ui.facade";
import type { FileContentResponse } from "../data/review-ui.facade";
import {
  ByteUnit,
  binaryIconName,
  binaryTitleLabel,
  toByteSizeDisplay,
} from "./file-display";

/** Placeholder panel for non-diffable or pending file states inside the diff pane (PRD FR-9a, UI.md §4). */
@Component({
  selector: "app-file-placeholder",
  imports: [
    ButtonDirective,
    DecimalPipe,
    DocumentSkeletonComponent,
    DSW_FOCUS_RING,
    DSW_ICON,
    DSW_LAYOUT,
    EmptyStateComponent,
    ErrorMessageComponent,
    NgTemplateOutlet,
  ],
  template: `
    <ng-template #byteSize>
      @switch (sizeDisplay().unit) {
        @case (ByteUnit.Bytes) {
          <span i18n="@@review.placeholder.size.bytes"
            >{{ sizeDisplay().value | number: "1.0-0" }} B</span
          >
        }
        @case (ByteUnit.Kilobytes) {
          <span i18n="@@review.placeholder.size.kb"
            >{{ sizeDisplay().value | number: "1.0-1" }} KB</span
          >
        }
        @case (ByteUnit.Megabytes) {
          <span i18n="@@review.placeholder.size.mb"
            >{{ sizeDisplay().value | number: "1.0-1" }} MB</span
          >
        }
      }
    </ng-template>

    @if (loadingState.visible()) {
      <section
        class="placeholder loading"
        role="status"
        aria-live="polite"
        i18n-aria-label="@@review.placeholder.loading"
        aria-label="Loading file"
      >
        <dsw-document-skeleton shape="code" [lines]="8" [heading]="false" />
        @if (loadingState.slow()) {
          <p class="detail" i18n="@@review.placeholder.loadingSlow">
            This is taking longer than expected. Waiting for the provider to
            respond.
          </p>
        }
      </section>
    } @else if (!loading() && error(); as err) {
      <section class="placeholder error" dswStack gap="label" align="center">
        <svg appIcon name="triangle-alert" size="lg" class="state-icon"></svg>
        <dsw-error-message [message]="err">
          <button
            dswErrorActions
            dswButton="secondary"
            type="button"
            (click)="retry.emit()"
          >
            <svg appIcon name="refresh-cw"></svg>
            <span i18n="@@review.placeholder.retry">Retry</span>
          </button>
        </dsw-error-message>
        @if (errorDetail(); as detail) {
          <details class="error-details">
            <summary
              class="error-summary"
              dswFocusRing
              i18n="@@review.placeholder.errorDetails"
            >
              Details
            </summary>
            <pre class="detail-body">{{ detail }}</pre>
          </details>
        }
      </section>
    } @else if (!loading() && content(); as item) {
      @switch (item.kind) {
        @case (FileContentKind.BINARY) {
          <section class="placeholder binary">
            <dsw-empty-state
              [icon]="binaryIcon()"
              [tone]="binaryTone()"
              [heading]="binaryTitle()"
            >
              <span dswStack gap="line" align="center">
                <span class="meta">
                  <ng-container [ngTemplateOutlet]="byteSize" />
                </span>
                <span class="detail" i18n="@@review.placeholder.binaryNote">
                  No diff is shown for binary files.
                </span>
              </span>
            </dsw-empty-state>
          </section>
        }
        @case (FileContentKind.TOO_LARGE) {
          <section class="placeholder too-large">
            <dsw-empty-state
              icon="file"
              tone="warning"
              i18n-heading="@@review.placeholder.tooLargeTitle"
              heading="File collapsed because it is too large."
            >
              <span dswStack gap="line" align="center">
                <span class="meta">
                  <ng-container [ngTemplateOutlet]="byteSize" />
                  <span aria-hidden="true"> · </span>
                  @if (item.lineCount === 1) {
                    <span i18n="@@review.placeholder.lineCount.one"
                      >1 line</span
                    >
                  } @else {
                    <span i18n="@@review.placeholder.lineCount"
                      >{{ item.lineCount | number }} lines</span
                    >
                  }
                </span>
                <span class="detail" i18n="@@review.placeholder.tooLargeNote">
                  Files over 1 MB or 20,000 lines are collapsed to keep
                  reviewing responsive.
                </span>
              </span>
              <button
                dswEmptyStateAction
                dswButton="secondary"
                type="button"
                (click)="loadAnyway.emit()"
                i18n="@@review.placeholder.loadAnyway"
              >
                Load anyway
              </button>
            </dsw-empty-state>
          </section>
        }
      }
    }
  `,
  styleUrl: "./file-placeholder.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FilePlaceholderComponent {
  readonly content = input<FileContentResponse>();
  readonly changeKind = input<ChangeKind>(ChangeKind.MODIFY);
  readonly loading = input(false);
  readonly error = input<string>();
  readonly errorDetail = input<string>();

  readonly loadAnyway = output();
  readonly retry = output();

  protected readonly FileContentKind = FileContentKind;
  protected readonly ByteUnit = ByteUnit;
  protected readonly loadingState = delayedLoading(this.loading);

  protected readonly sizeDisplay = computed(() =>
    toByteSizeDisplay(this.content()?.sizeBytes ?? 0),
  );

  protected readonly binaryIcon = computed(() =>
    binaryIconName(this.changeKind()),
  );

  protected readonly binaryTone = computed(() => {
    switch (this.changeKind()) {
      case ChangeKind.ADD:
        return "success";
      case ChangeKind.DELETE:
        return "danger";
      case ChangeKind.MODIFY:
      case ChangeKind.RENAME:
        return "neutral";
    }
  });

  protected readonly binaryTitle = computed(() =>
    binaryTitleLabel(this.changeKind()),
  );
}
