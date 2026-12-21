import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, input, model, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { ShortcutSheetService } from './shortcut-sheet.service';

@Component({
  selector: 'hb-shortcut-sheet',
  standalone: true,
  templateUrl: './shortcut-sheet.component.html',
  styleUrl: './shortcut-sheet.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShortcutSheetComponent implements OnInit {
  readonly items = input<readonly string[]>([]);
  readonly selectedId = model<string | null>(null);

  protected readonly loading = signal(false);
  private readonly service = inject(ShortcutSheetService);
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
