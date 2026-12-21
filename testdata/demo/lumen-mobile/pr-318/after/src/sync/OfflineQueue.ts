import { openDatabase } from './db';

export class OfflineQueue {
  private readonly db = openDatabase('queue.db');

  async enqueue(kind: string, payload: unknown): Promise<void> {
    await this.db.run('INSERT INTO queue (kind, payload, created_at) VALUES (?, ?, ?)', [kind, JSON.stringify(payload), Date.now()]);
  }

  async drain(handler: (kind: string, payload: unknown) => Promise<void>): Promise<number> {
    const rows = await this.db.all<{ id: number; kind: string; payload: string }>('SELECT id, kind, payload FROM queue ORDER BY id');
    let done = 0;
    for (const row of rows) {
      await handler(row.kind, JSON.parse(row.payload));
      await this.db.run('DELETE FROM queue WHERE id = ?', [row.id]);
      done++;
    }
    return done;
  }
}
