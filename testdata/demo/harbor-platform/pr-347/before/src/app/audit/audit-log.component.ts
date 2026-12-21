import { Component, inject } from '@angular/core';

import { AuditApi } from './audit.api';

@Component({
  selector: 'hb-audit-log',
  templateUrl: './audit-log.component.html',
})
export class AuditLogComponent {
  private readonly api = inject(AuditApi);
  protected readonly rows = this.api.rows;
}
