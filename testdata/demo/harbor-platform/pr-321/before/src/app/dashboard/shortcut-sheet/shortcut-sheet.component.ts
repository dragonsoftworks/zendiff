import { Component, EventEmitter, Input, OnDestroy, OnInit, Output } from '@angular/core';
import { Subscription } from 'rxjs';

import { ShortcutSheetService } from './shortcut-sheet.service';

@Component({
  selector: 'hb-shortcut-sheet',
  templateUrl: './shortcut-sheet.component.html',
  styleUrls: ['./shortcut-sheet.component.scss'],
})
export class ShortcutSheetComponent implements OnInit, OnDestroy {
  @Input() items: readonly string[] = [];
  @Input() selectedId: string | null = null;
  @Output() selectedIdChange = new EventEmitter<string | null>();

  loading = false;
  private subscription = new Subscription();

  constructor(private readonly service: ShortcutSheetService) {}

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
