// Copied from dsw-guidelines presets/angular @ guidelines-v1.0.0-208-g0843a7d2; rerun bin/preset.
import type { ComponentType } from "@angular/cdk/portal";
import {
  ChangeDetectionStrategy,
  Component,
  Directive,
  Injectable,
  inject,
  input,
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
import { DswJustify } from "../layout/layout";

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

/** How `DswDialog.open` opens a dialog. */
export interface DswDialogOptions {
  /** The size token of the dialog's width, never wider than the window; default: its content's, up to the theme's cap. */
  readonly width?: `--${string}`;
  /** Escape and the backdrop do not close it, for work that would be lost; give it a button that does. Default false. */
  readonly disableClose?: boolean;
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

/**
 * Actions slot of a kit dialog: `<div dswDialogActions>` holding `dswButton` buttons, end aligned unless `justify` says
 * `start`, `center` or `between`, the words of `dswCluster`.
 *
 *     <div dswDialogActions justify="between">…</div>
 */
@Directive({
  selector: "[dswDialogActions]",
  hostDirectives: [MatDialogActions],
  host: {
    class: "dsw-dialog-actions",
    "[class.dsw-dialog-actions-justify-start]": "justify() === 'start'",
    "[class.dsw-dialog-actions-justify-center]": "justify() === 'center'",
    "[class.dsw-dialog-actions-justify-between]": "justify() === 'between'",
  },
})
export class DswDialogActionsDirective {
  /** Where the actions sit: `start`, `center`, `end` or `between`; default `end`. */
  readonly justify = input<`${DswJustify}`>(DswJustify.End);
}

/**
 * The kit dialog service: wraps Material's `MatDialog` with the kit's surface, radius and spacing (tokens in
 * `dsw.theme.scss`) and takes the component's title, content and actions through `dswDialogTitle`, `dswDialogContent`
 * and `dswDialogActions` (`DSW_DIALOG`). Data reaches the component through `MAT_DIALOG_DATA`, Escape and backdrop
 * close unless `disableClose`, and the result is the dialog ref Material returns.
 *
 *     dialog.open(EditorDialog, { id }, { width: "--app-editor-width", disableClose: true });
 */
@Injectable({ providedIn: "root" })
export class DswDialog {
  private readonly dialog = inject(MatDialog);

  open<T, R = unknown>(
    component: ComponentType<T>,
    data?: unknown,
    options: DswDialogOptions = {},
  ): MatDialogRef<T, R> {
    const { width, disableClose = false } = options;
    return this.dialog.open<T, unknown, R>(component, {
      data: data === undefined ? null : data,
      disableClose,
      ...(width && {
        width: `var(${width})`,
        maxWidth: "calc(100vw - 2 * var(--dsw-row-pad))",
      }),
    });
  }
}

/** The kit confirm: title, message, Cancel and one confirm action, returning whether the confirm was chosen. */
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
        dswButton="quiet"
        tone="accent"
        class="cancel"
        type="button"
        [attr.cdkFocusInitial]="isDanger ? '' : null"
        i18n="@@dsw.dialog.cancel"
        (click)="close(false)"
      >
        Cancel
      </button>
      <button
        [dswButton]="confirmKind"
        class="confirm"
        type="button"
        [attr.cdkFocusInitial]="isDanger ? null : ''"
        (click)="close(true)"
      >
        {{ data.confirmLabel }}
      </button>
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DswConfirmDialogComponent {
  protected readonly data = inject<DswConfirmOptions>(MAT_DIALOG_DATA);
  protected readonly confirmKind: `${DswButtonKind}` =
    CONFIRM_KIND[this.data.kind];
  protected readonly isDanger = this.data.kind === "danger";
  private readonly ref =
    inject<MatDialogRef<DswConfirmDialogComponent, boolean>>(MatDialogRef);

  protected close(result: boolean): void {
    this.ref.close(result);
  }
}

/**
 * The kit confirm service: `await confirm.ask({ title, message, confirmLabel, kind })` returns `true` when the
 * confirm button is chosen and `false` on Cancel, Escape or the backdrop. Cancel stands first, as in every dialog, and has
 * the initial focus for a danger ask; else the confirm button has it.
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

/** The kit dialog's slots and components: import `DSW_DIALOG` for a dialog; `DswDialog` and `DswConfirm` are its services. */
export const DSW_DIALOG = [
  DswDialogTitleDirective,
  DswDialogContentDirective,
  DswDialogActionsDirective,
  DswConfirmDialogComponent,
] as const;
