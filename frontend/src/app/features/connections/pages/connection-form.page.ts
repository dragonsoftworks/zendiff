import { ChangeDetectionStrategy, Component } from "@angular/core";

/** Placeholder for the connection form (comes later); only the heading. */
@Component({
  selector: "app-connection-form-page",
  template: `<h1 i18n="@@connections.form.title.add">Add connection</h1>`,
  styles: `
    h1 {
      margin: 48px auto 0;
      font: var(--mat-sys-headline-small);
    }
    :host {
      display: block;
      max-width: 480px;
      margin: 0 auto;
      width: 100%;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConnectionFormPage {}
