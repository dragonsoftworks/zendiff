import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { MatButtonModule } from "@angular/material/button";
import { MAT_DIALOG_DATA, MatDialogModule } from "@angular/material/dialog";

/** Asks before a connection and its keychain token are deleted; Cancel has the focus. Closes with `true` on Delete. */
@Component({
  selector: "app-delete-connection-dialog",
  imports: [MatButtonModule, MatDialogModule],
  template: `
    <h2 mat-dialog-title i18n="@@connections.delete.title">
      Delete “{{ data.name }}”?
    </h2>
    <mat-dialog-content i18n="@@connections.delete.body">
      Its token is removed from the keychain.
    </mat-dialog-content>
    <mat-dialog-actions [align]="'end'">
      <button
        mat-flat-button
        type="button"
        class="delete"
        [mat-dialog-close]="true"
        i18n="@@connections.delete.confirm"
      >
        Delete
      </button>
      <button
        mat-button
        type="button"
        class="cancel"
        cdkFocusInitial
        [mat-dialog-close]="false"
        i18n="@@connections.delete.cancel"
      >
        Cancel
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .delete {
      --mat-button-filled-container-color: var(--app-danger);
      --mat-button-filled-label-text-color: var(--mat-sys-surface);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DeleteConnectionDialogComponent {
  protected readonly data = inject<{ name: string }>(MAT_DIALOG_DATA);
}
