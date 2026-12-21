import { Component, EventEmitter, Input, OnDestroy, OnInit, Output } from '@angular/core';
import { Subscription } from 'rxjs';

import { ToastHostService } from './toast-host.service';

@Component({
  selector: 'hb-toast-host',
  templateUrl: './toast-host.component.html',
  styleUrls: ['./toast-host.component.scss'],
})
export class ToastHostComponent implements OnInit, OnDestroy {
  @Input() items: readonly string[] = [];
  @Input() selectedId: string | null = null;
  @Output() selectedIdChange = new EventEmitter<string | null>();

  loading = false;
  private subscription = new Subscription();

  constructor(private readonly service: ToastHostService) {}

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
