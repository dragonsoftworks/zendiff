import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, input, model, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { InvoiceTableService } from './invoice-table.service';

@Component({
  selector: 'hb-invoice-table',
  standalone: true,
  templateUrl: './invoice-table.component.html',
  styleUrl: './invoice-table.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class InvoiceTableComponent implements OnInit {
  readonly items = input<readonly string[]>([]);
  readonly selectedId = model<string | null>(null);

  protected readonly loading = signal(false);
  private readonly service = inject(InvoiceTableService);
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
