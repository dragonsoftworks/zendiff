import { Injectable, computed, inject } from "@angular/core";
import { rxResource } from "@angular/core/rxjs-interop";
import { SettingsService } from "../../../api";
import { AppError } from "../../../shared/util/app-error";

/** Settings state for the UI: the status of every setting, read through the generated client. */
@Injectable({ providedIn: "root" })
export class SettingsFacade {
  private readonly api = inject(SettingsService);
  private readonly statusResource = rxResource({
    stream: () => this.api.settingsStatus(),
  });

  readonly loading = this.statusResource.isLoading;
  readonly settings = computed(() =>
    this.statusResource.hasValue() ? this.statusResource.value().settings : [],
  );
  readonly complete = computed(
    () =>
      this.statusResource.hasValue() && this.statusResource.value().complete,
  );
  readonly error = computed(() => {
    const error = this.statusResource.error();
    return error ? AppError.from(error) : undefined;
  });

  reload(): void {
    this.statusResource.reload();
  }
}
