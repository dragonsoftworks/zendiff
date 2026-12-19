import { ChangeDetectionStrategy, Component, inject } from "@angular/core";
import { ErrorMessageComponent } from "../../../shared/ui/error-message.component";
import { SettingsFacade } from "../data/settings.facade";

@Component({
  selector: "app-settings-page",
  imports: [ErrorMessageComponent],
  template: `
    <h1 i18n="@@settings.title">Settings</h1>
    <app-error-message [error]="facade.error()" />
    @if (facade.loading()) {
      <p i18n="@@settings.loading">Loading…</p>
    } @else {
      @if (facade.complete()) {
        <p i18n="@@settings.complete">Setup is complete.</p>
      } @else {
        <p i18n="@@settings.incomplete">Some required settings are missing.</p>
      }
      <ul>
        @for (setting of facade.settings(); track setting.key) {
          <li>
            {{ setting.key }}:
            @if (!setting.set) {
              <span i18n="@@settings.notSet">not set</span>
            } @else if (setting.works === true) {
              <span i18n="@@settings.works">works</span>
            } @else if (setting.works === false) {
              <span i18n="@@settings.broken">set, not working</span>
            } @else {
              <span i18n="@@settings.set">set</span>
            }
          </li>
        } @empty {
          <li i18n="@@settings.empty">Nothing to configure yet.</li>
        }
      </ul>
    }
  `,
  styles: `
    :host {
      padding: 24px;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SettingsPage {
  protected readonly facade = inject(SettingsFacade);
}
