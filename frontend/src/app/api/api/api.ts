export * from './connections.service';
import { ConnectionsService } from './connections.service';
export * from './settings.service';
import { SettingsService } from './settings.service';
export const APIS = [ConnectionsService, SettingsService];
