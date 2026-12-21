import { Component, EventEmitter, Input, OnDestroy, OnInit, Output } from '@angular/core';
import { Subscription } from 'rxjs';

import { InvoiceTableService } from './invoice-table.service';

@Component({
  selector: 'hb-invoice-table',
  templateUrl: './invoice-table.component.html',
  styleUrls: ['./invoice-table.component.scss'],
})
export class InvoiceTableComponent implements OnInit, OnDestroy {
  @Input() items: readonly string[] = [];
  @Input() selectedId: string | null = null;
  @Output() selectedIdChange = new EventEmitter<string | null>();

  loading = false;
  private subscription = new Subscription();

  constructor(private readonly service: InvoiceTableService) {}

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
