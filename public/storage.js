import { emptyState, validateState } from './domain.js';

export const STORAGE_KEY = 'splittrail.v1';

export function loadState(storage) {
  const raw = storage.getItem(STORAGE_KEY);
  return raw === null ? emptyState() : validateState(JSON.parse(raw));
}

export function saveState(storage, state) {
  validateState(state);
  // A single atomic write: the UI only accepts a change after this succeeds.
  storage.setItem(STORAGE_KEY, JSON.stringify(state));
}
