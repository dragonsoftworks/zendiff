import { Platform } from 'react-native';
import NetInfo from '@react-native-community/netinfo';

const MAX_BACKOFF_MS = 60_000;

export async function syncNotes(api: Api, store: NoteStore): Promise<void> {
  const state = await NetInfo.fetch();
  if (!state.isConnected) {
    return;
  }
  const pending = await store.pending();
  for (const note of pending) {
    try {
      await api.upload(note);
      await store.markSynced(note.id);
    } catch (error) {
      await store.markFailed(note.id, backoff(note.attempts));
      if (Platform.OS === 'ios') {
        console.warn(`upload of ${note.id} failed (${String(error)}), will retry in ${backoff(note.attempts)} ms`);
      }
    }
  }
}

function backoff(attempts: number): number {
  return Math.min(1_000 * 2 ** attempts, MAX_BACKOFF_MS);
}
