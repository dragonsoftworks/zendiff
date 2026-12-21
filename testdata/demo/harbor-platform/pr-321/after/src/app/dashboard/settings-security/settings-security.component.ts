import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, input, model, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { SettingsSecurityService } from './settings-security.service';

@Component({
  selector: 'hb-settings-security',
  standalone: true,
  templateUrl: './settings-security.component.html',
  styleUrl: './settings-security.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SettingsSecurityComponent implements OnInit {
  readonly items = input<readonly string[]>([]);
  readonly selectedId = model<string | null>(null);

  protected readonly loading = signal(false);
  private readonly service = inject(SettingsSecurityService);
  private readonly destroyRef = inject(DestroyRef);

  ngOnInit(): void {
    this.loading.set(true);
    this.service
      .load()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.loading.set(false));
  }

  protected select(id: string): void {
    this.selectedId.set(id);
  }
}
