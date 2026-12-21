import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, input, model, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { ColumnPickerService } from './column-picker.service';

@Component({
  selector: 'hb-column-picker',
  standalone: true,
  templateUrl: './column-picker.component.html',
  styleUrl: './column-picker.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ColumnPickerComponent implements OnInit {
  readonly items = input<readonly string[]>([]);
  readonly selectedId = model<string | null>(null);

  protected readonly loading = signal(false);
  private readonly service = inject(ColumnPickerService);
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
