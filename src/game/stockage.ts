import { type KeyValueStore, MemoryStore } from '../save/storage';

/** Stockage du navigateur, ou en mémoire s'il est interdit (navigation privée stricte) : le jeu se joue quand même. */
export function storage(): KeyValueStore {
  try {
    const k = '__kevnova_test__';
    localStorage.setItem(k, '1');
    localStorage.removeItem(k);
    return localStorage;
  } catch {
    return new MemoryStore();
  }
}
