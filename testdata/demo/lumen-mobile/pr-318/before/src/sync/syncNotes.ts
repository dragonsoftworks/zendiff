import { Platform } from 'react-native';

export async function syncNotes(api: Api, store: NoteStore): Promise<void> {
  const pending = await store.pending();
  for (const note of pending) {
    await api.upload(note);
    await store.markSynced(note.id);
  }
}
