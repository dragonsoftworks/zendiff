import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, input, model, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { LocalePickerService } from './locale-picker.service';

@Component({
  selector: 'hb-locale-picker',
  standalone: true,
  templateUrl: './locale-picker.component.html',
  styleUrl: './locale-picker.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LocalePickerComponent implements OnInit {
  readonly items = input<readonly string[]>([]);
  readonly selectedId = model<string | null>(null);

  protected readonly loading = signal(false);
  private readonly service = inject(LocalePickerService);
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
