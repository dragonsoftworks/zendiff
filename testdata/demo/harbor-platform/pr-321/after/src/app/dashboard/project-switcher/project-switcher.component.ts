import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, input, model, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { ProjectSwitcherService } from './project-switcher.service';

@Component({
  selector: 'hb-project-switcher',
  standalone: true,
  templateUrl: './project-switcher.component.html',
  styleUrl: './project-switcher.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectSwitcherComponent implements OnInit {
  readonly items = input<readonly string[]>([]);
  readonly selectedId = model<string | null>(null);

  protected readonly loading = signal(false);
  private readonly service = inject(ProjectSwitcherService);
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
