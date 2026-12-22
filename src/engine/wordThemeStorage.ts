import { WORD_THEME_STORAGE_KEY } from './config';
import type { WordTheme } from './types';

function getSafeStorage(): Storage | null {
  try {
    const storage =
      typeof window !== 'undefined' ? window.localStorage : globalThis.localStorage;
    if (
      storage !== undefined &&
      storage !== null &&
      typeof storage.getItem === 'function' &&
      typeof storage.setItem === 'function'
    ) {
      return storage;
    }
    return null;
  } catch {
    return null;
  }
}

export function loadWordTheme(): WordTheme {
  try {
    const storage = getSafeStorage();
    if (storage === null) {
      return 'all';
    }
    const raw = storage.getItem(WORD_THEME_STORAGE_KEY);
    return raw === 'noel' ? 'noel' : 'all';
  } catch {
    return 'all';
  }
}

export function saveWordTheme(theme: WordTheme): void {
  try {
    const storage = getSafeStorage();
    if (storage === null) {
      return;
    }
    storage.setItem(WORD_THEME_STORAGE_KEY, theme);
  } catch {
    return;
  }
}
