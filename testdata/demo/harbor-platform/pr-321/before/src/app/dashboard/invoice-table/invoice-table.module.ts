import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';

import { InvoiceTableComponent } from './invoice-table.component';

@NgModule({
  declarations: [InvoiceTableComponent],
  imports: [CommonModule],
  exports: [InvoiceTableComponent],
})
export class InvoiceTableModule {}
