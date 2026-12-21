import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, input, model, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { KpiGridService } from './kpi-grid.service';

@Component({
  selector: 'hb-kpi-grid',
  standalone: true,
  templateUrl: './kpi-grid.component.html',
  styleUrl: './kpi-grid.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class KpiGridComponent implements OnInit {
  readonly items = input<readonly string[]>([]);
  readonly selectedId = model<string | null>(null);

  protected readonly loading = signal(false);
  private readonly service = inject(KpiGridService);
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
