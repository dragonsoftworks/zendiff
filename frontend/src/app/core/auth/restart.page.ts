import { ChangeDetectionStrategy, Component } from "@angular/core";

/** A 401 means the launch token no longer matches the running backend (desktop.md section 4). */
@Component({
  selector: "app-restart-page",
  template: `
    <h1 i18n="@@restart.title">Please restart the app</h1>
    <p i18n="@@restart.body">
      The app lost its connection to its engine. Close it and open it again.
    </p>
  `,
  styles: `
    :host {
      padding: 24px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RestartPage {}
