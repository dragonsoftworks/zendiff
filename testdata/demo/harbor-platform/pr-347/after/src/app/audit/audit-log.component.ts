import { Component, inject } from '@angular/core';

import { AuditApi } from './audit.api';
import { toCsv } from './csv';

@Component({
  selector: 'hb-audit-log',
  templateUrl: './audit-log.component.html',
})
export class AuditLogComponent {
  private readonly api = inject(AuditApi);
  protected readonly rows = this.api.rows;

  protected exportCsv(): void {
    const csv = toCsv(this.rows(), ['timestamp', 'actor', 'action', 'target']);
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `audit-log-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }
}
