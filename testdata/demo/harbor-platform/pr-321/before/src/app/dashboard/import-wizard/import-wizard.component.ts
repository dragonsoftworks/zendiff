import { Component, EventEmitter, Input, OnDestroy, OnInit, Output } from '@angular/core';
import { Subscription } from 'rxjs';

import { ImportWizardService } from './import-wizard.service';

@Component({
  selector: 'hb-import-wizard',
  templateUrl: './import-wizard.component.html',
  styleUrls: ['./import-wizard.component.scss'],
})
export class ImportWizardComponent implements OnInit, OnDestroy {
  @Input() items: readonly string[] = [];
  @Input() selectedId: string | null = null;
  @Output() selectedIdChange = new EventEmitter<string | null>();

  loading = false;
  private subscription = new Subscription();

  constructor(private readonly service: ImportWizardService) {}

  ngOnInit(): void {
    this.loading = true;
    this.subscription.add(
      this.service.load().subscribe(() => {
        this.loading = false;
      }),
    );
  }

  ngOnDestroy(): void {
    this.subscription.unsubscribe();
  }

  select(id: string): void {
    this.selectedId = id;
    this.selectedIdChange.emit(id);
  }
}
