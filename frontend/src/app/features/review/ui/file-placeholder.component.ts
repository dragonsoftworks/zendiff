import { DecimalPipe, NgTemplateOutlet } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { IconComponent } from "../../../shared/ui/icon/icon.component";
import { delayedLoading } from "../../../shared/util/delayed-loading";
import { ChangeKind, FileContentKind } from "../data/file-content";
import type { FileContentResponse } from "../data/file-content";
import { ByteUnit, toByteSizeDisplay } from "./file-display";

/** Placeholder panel for non-diffable or pending file states inside the diff pane (PRD FR-9a, UI.md §4). */
@Component({
  selector: "app-file-placeholder",
  imports: [DecimalPipe, IconComponent, MatButtonModule, NgTemplateOutlet],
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
        [attr.aria-live]="'polite'"
      >
        <div class="skeleton" aria-hidden="true">
          <div class="skeleton-line wide"></div>
          <div class="skeleton-line medium"></div>
          <div class="skeleton-line narrow"></div>
          <div class="skeleton-line wide"></div>
        </div>
        <p class="title" i18n="@@review.placeholder.loading">Loading file…</p>
        @if (loadingState.slow()) {
          <p class="detail" i18n="@@review.placeholder.loadingSlow">
            This is taking longer than expected. Waiting for the provider to
            respond.
          </p>
        }
      </section>
    } @else if (!loading() && error(); as err) {
      <section class="placeholder error" role="alert">
        <svg
          appIcon
          name="triangle-alert"
          [size]="20"
          class="state-icon danger"
        ></svg>
        <p class="title">{{ err }}</p>
        @if (errorDetail(); as detail) {
          <details class="error-details">
            <summary i18n="@@review.placeholder.errorDetails">Details</summary>
            <pre class="detail-body">{{ detail }}</pre>
          </details>
        }
        <button
          mat-stroked-button
          type="button"
          class="action-btn"
          (click)="retry.emit()"
        >
          <svg appIcon name="refresh-cw" [size]="14"></svg>
          <span i18n="@@review.placeholder.retry">Retry</span>
        </button>
      </section>
    } @else if (!loading() && content(); as item) {
      @switch (item.kind) {
        @case (FileContentKind.BINARY) {
          <section class="placeholder binary" [attr.data-state]="'binary'">
            <svg
              appIcon
              [name]="binaryIcon()"
              [size]="20"
              class="state-icon"
              [class.success]="changeKind() === ChangeKind.ADD"
              [class.danger]="changeKind() === ChangeKind.DELETE"
            ></svg>
            <p class="title">{{ binaryTitle() }}</p>
            <p class="meta">
              <ng-container [ngTemplateOutlet]="byteSize" />
            </p>
            <p class="detail" i18n="@@review.placeholder.binaryNote">
              No diff is shown for binary files.
            </p>
          </section>
        }
        @case (FileContentKind.TOO_LARGE) {
          <section
            class="placeholder too-large"
            [attr.data-state]="'too-large'"
          >
            <svg
              appIcon
              name="file"
              [size]="20"
              class="state-icon warning"
            ></svg>
            <p class="title" i18n="@@review.placeholder.tooLargeTitle">
              File collapsed because it is too large
            </p>
            <p class="meta">
              <ng-container [ngTemplateOutlet]="byteSize" />
              <span class="sep" aria-hidden="true">·</span>
              @if (item.lineCount === 1) {
                <span i18n="@@review.placeholder.lineCount.one">1 line</span>
              } @else {
                <span i18n="@@review.placeholder.lineCount"
                  >{{ item.lineCount | number }} lines</span
                >
              }
            </p>
            <p class="detail" i18n="@@review.placeholder.tooLargeNote">
              Files over 1 MB or 20,000 lines are collapsed to keep reviewing
              responsive.
            </p>
            <button
              mat-stroked-button
              type="button"
              class="action-btn"
              (click)="loadAnyway.emit()"
              i18n="@@review.placeholder.loadAnyway"
            >
              Load anyway
            </button>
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

  readonly loadAnyway = output<void>();
  readonly retry = output<void>();

  protected readonly ChangeKind = ChangeKind;
  protected readonly FileContentKind = FileContentKind;
  protected readonly ByteUnit = ByteUnit;
  protected readonly loadingState = delayedLoading(this.loading);

  protected readonly sizeDisplay = computed(() =>
    toByteSizeDisplay(this.content()?.sizeBytes ?? 0),
  );

  protected readonly binaryIcon = computed(() => {
    const kind = this.changeKind();
    switch (kind) {
      case ChangeKind.ADD:
        return "file-plus";
      case ChangeKind.DELETE:
        return "file-minus";
      case ChangeKind.MODIFY:
      case ChangeKind.RENAME:
        return "file";
      default: {
        const exhaustive: never = kind;
        return exhaustive;
      }
    }
  });

  protected readonly binaryTitle = computed(() => {
    const kind = this.changeKind();
    switch (kind) {
      case ChangeKind.ADD:
        return $localize`:@@review.placeholder.binaryAdded:Binary file added`;
      case ChangeKind.DELETE:
        return $localize`:@@review.placeholder.binaryDeleted:Binary file deleted`;
      case ChangeKind.MODIFY:
      case ChangeKind.RENAME:
        return $localize`:@@review.placeholder.binary:Binary file`;
      default: {
        const exhaustive: never = kind;
        return exhaustive;
      }
    }
  });
}
