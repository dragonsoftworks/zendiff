import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, input, model, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { OnboardingWelcomeService } from './onboarding-welcome.service';

@Component({
  selector: 'hb-onboarding-welcome',
  standalone: true,
  templateUrl: './onboarding-welcome.component.html',
  styleUrl: './onboarding-welcome.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OnboardingWelcomeComponent implements OnInit {
  readonly items = input<readonly string[]>([]);
  readonly selectedId = model<string | null>(null);

  protected readonly loading = signal(false);
  private readonly service = inject(OnboardingWelcomeService);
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
