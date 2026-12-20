export * from './connections.service';
import { ConnectionsService } from './connections.service';
export * from './review.service';
import { ReviewService } from './review.service';
export * from './settings.service';
import { SettingsService } from './settings.service';
export const APIS = [ConnectionsService, ReviewService, SettingsService];
