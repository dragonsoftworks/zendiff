// Copied from dsw-guidelines presets/angular @ v1.0.0-851-gc7c22e1; do not edit, rerun bin/preset.
import type { ComponentType } from "@angular/cdk/portal";
import type { AfterViewInit, ElementRef } from "@angular/core";
import {
  ChangeDetectionStrategy,
  Component,
  Directive,
  Injectable,
  inject,
  viewChild,
} from "@angular/core";
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogActions,
  MatDialogContent,
  MatDialogRef,
  MatDialogTitle,
} from "@angular/material/dialog";
import { firstValueFrom } from "rxjs";
import { ButtonDirective, DswButtonKind } from "../button/button";

/** The kind of a confirm dialog: `danger` for a destructive ask, `primary` otherwise. */
export enum DswConfirmKind {
  Danger = "danger",
  Primary = "primary",
}

const CONFIRM_KIND: Record<`${DswConfirmKind}`, `${DswButtonKind}`> = {
  danger: DswButtonKind.Danger,
  primary: DswButtonKind.Primary,
};

/** What `DswConfirm.ask` shows. */
export interface DswConfirmOptions {
  readonly title: string;
  readonly message: string;
  readonly confirmLabel: string;
  readonly kind: `${DswConfirmKind}`;
}

/** Title slot of a kit dialog: `<h2 dswDialogTitle>…</h2>`. */
@Directive({
  selector: "[dswDialogTitle]",
  hostDirectives: [MatDialogTitle],
})
export class DswDialogTitleDirective {}

/** Content slot of a kit dialog: `<div dswDialogContent>…</div>`. */
@Directive({
  selector: "[dswDialogContent]",
  hostDirectives: [MatDialogContent],
})
export class DswDialogContentDirective {}

/** Actions slot of a kit dialog: `<div dswDialogActions>` holding `dswButton` buttons, end aligned. */
@Directive({
  selector: "[dswDialogActions]",
  hostDirectives: [{ directive: MatDialogActions, inputs: ["align"] }],
  host: { class: "dsw-dialog-actions" },
})
export class DswDialogActionsDirective {}

/** The slots and services of the kit dialog. */
export const DSW_DIALOG = [
  DswDialogTitleDirective,
  DswDialogContentDirective,
  DswDialogActionsDirective,
] as const;

/**
 * The kit dialog service: wraps Material's `MatDialog` with the kit's surface, radius and spacing (tokens in
 * `dsw.theme.scss`) and takes the component's title, content and actions through `dswDialogTitle`, `dswDialogContent`
 * and `dswDialogActions` (`DSW_DIALOG`). Data reaches the component through `MAT_DIALOG_DATA`, Escape and backdrop
 * close, and the result is the dialog ref Material returns.
 */
@Injectable({ providedIn: "root" })
export class DswDialog {
  private readonly dialog = inject(MatDialog);

  open<T, R = unknown>(
    component: ComponentType<T>,
    data?: unknown,
  ): MatDialogRef<T, R> {
    return this.dialog.open<T, unknown, R>(component, {
      data: data === undefined ? null : data,
      disableClose: false,
    });
  }
}

/** The kit confirm: title, message and one confirm action, returning whether the confirm was chosen. */
@Component({
  selector: "dsw-confirm-dialog",
  imports: [
    ButtonDirective,
    DswDialogTitleDirective,
    DswDialogContentDirective,
    DswDialogActionsDirective,
  ],
  template: `
    <h2 dswDialogTitle>{{ data.title }}</h2>
    <div dswDialogContent>{{ data.message }}</div>
    <div dswDialogActions>
      <button
        [dswButton]="confirmKind"
        size="md"
        class="confirm"
        type="button"
        (click)="close(true)"
      >
        {{ data.confirmLabel }}
      </button>
      <button
        #cancel
        dswButton="quiet"
        tone="accent"
        size="md"
        class="cancel"
        type="button"
        cdkFocusInitial
        i18n="@@dsw.dialog.cancel"
        (click)="close(false)"
      >
        Cancel
      </button>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DswConfirmDialogComponent implements AfterViewInit {
  protected readonly data = inject<DswConfirmOptions>(MAT_DIALOG_DATA);
  protected readonly confirmKind: `${DswButtonKind}` =
    CONFIRM_KIND[this.data.kind];
  private readonly ref =
    inject<MatDialogRef<DswConfirmDialogComponent, boolean>>(MatDialogRef);
  private readonly cancel =
    viewChild.required<ElementRef<HTMLButtonElement>>("cancel");

  ngAfterViewInit(): void {
    this.cancel().nativeElement.focus();
  }

  protected close(result: boolean): void {
    this.ref.close(result);
  }
}

/**
 * The kit confirm service: `await confirm.ask({ title, message, confirmLabel, kind })` returns `true` when the
 * confirm button is chosen and `false` on Cancel, Escape or the backdrop. The safe button (Cancel) has the initial
 * focus for a danger ask.
 */
@Injectable({ providedIn: "root" })
export class DswConfirm {
  private readonly dialog = inject(DswDialog);

  async ask(options: DswConfirmOptions): Promise<boolean> {
    const ref = this.dialog.open<DswConfirmDialogComponent, boolean>(
      DswConfirmDialogComponent,
      options,
    );
    return (await firstValueFrom(ref.afterClosed())) === true;
  }
}
