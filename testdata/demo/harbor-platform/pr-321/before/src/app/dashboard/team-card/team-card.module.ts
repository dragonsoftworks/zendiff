import { CommonModule } from '@angular/common';
import { NgModule } from '@angular/core';

import { TeamCardComponent } from './team-card.component';

@NgModule({
  declarations: [TeamCardComponent],
  imports: [CommonModule],
  exports: [TeamCardComponent],
})
export class TeamCardModule {}
