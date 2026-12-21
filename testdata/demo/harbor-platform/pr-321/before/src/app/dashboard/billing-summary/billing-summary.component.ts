import { Component, EventEmitter, Input, OnDestroy, OnInit, Output } from '@angular/core';
import { Subscription } from 'rxjs';

import { BillingSummaryService } from './billing-summary.service';

@Component({
  selector: 'hb-billing-summary',
  templateUrl: './billing-summary.component.html',
  styleUrls: ['./billing-summary.component.scss'],
})
export class BillingSummaryComponent implements OnInit, OnDestroy {
  @Input() items: readonly string[] = [];
  @Input() selectedId: string | null = null;
  @Output() selectedIdChange = new EventEmitter<string | null>();

  loading = false;
  private subscription = new Subscription();

  constructor(private readonly service: BillingSummaryService) {}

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
