import { ChangeDetectionStrategy, Component } from "@angular/core";
import { DSW_PAGE } from "../../shared/dsw/page/page.component";

/** A 401 means the launch token no longer matches the running backend. */
@Component({
  selector: "app-restart-page",
  imports: [DSW_PAGE],
  template: `
    <dsw-page
      i18n-heading="@@core.restart.title"
      heading="Please restart the app"
    >
      <p i18n="@@core.restart.body">
        The app lost its connection to its engine. Close it and open it again.
      </p>
    </dsw-page>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RestartPage {}
