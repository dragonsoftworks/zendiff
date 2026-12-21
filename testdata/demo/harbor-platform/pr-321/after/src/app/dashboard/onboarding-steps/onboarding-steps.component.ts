import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, input, model, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { OnboardingStepsService } from './onboarding-steps.service';

@Component({
  selector: 'hb-onboarding-steps',
  standalone: true,
  templateUrl: './onboarding-steps.component.html',
  styleUrl: './onboarding-steps.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OnboardingStepsComponent implements OnInit {
  readonly items = input<readonly string[]>([]);
  readonly selectedId = model<string | null>(null);

  protected readonly loading = signal(false);
  private readonly service = inject(OnboardingStepsService);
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
