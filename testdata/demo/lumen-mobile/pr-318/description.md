## Offline queue for note sync

Notes written without a connection are now stored in a local SQLite queue and uploaded when the network returns.

- `OfflineQueue.enqueue` writes, `drain` uploads in order
- failed uploads back off exponentially up to **60 s**
- iOS logs the failure for support

```ts
await queue.enqueue('note.create', note);
const sent = await queue.drain((kind, payload) => api.send(kind, payload));
```
