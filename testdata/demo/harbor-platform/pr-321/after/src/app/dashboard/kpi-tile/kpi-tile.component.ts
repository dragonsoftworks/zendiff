import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, input, model, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { KpiTileService } from './kpi-tile.service';

@Component({
  selector: 'hb-kpi-tile',
  standalone: true,
  templateUrl: './kpi-tile.component.html',
  styleUrl: './kpi-tile.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class KpiTileComponent implements OnInit {
  readonly items = input<readonly string[]>([]);
  readonly selectedId = model<string | null>(null);

  protected readonly loading = signal(false);
  private readonly service = inject(KpiTileService);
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
