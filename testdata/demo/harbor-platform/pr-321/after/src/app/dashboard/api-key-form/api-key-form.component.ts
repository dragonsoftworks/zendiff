import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, input, model, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { ApiKeyFormService } from './api-key-form.service';

@Component({
  selector: 'hb-api-key-form',
  standalone: true,
  templateUrl: './api-key-form.component.html',
  styleUrl: './api-key-form.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ApiKeyFormComponent implements OnInit {
  readonly items = input<readonly string[]>([]);
  readonly selectedId = model<string | null>(null);

  protected readonly loading = signal(false);
  private readonly service = inject(ApiKeyFormService);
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
