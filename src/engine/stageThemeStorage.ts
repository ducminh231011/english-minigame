import { STAGE_THEME_STORAGE_KEY } from './config';
import type { StageTheme } from './types';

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

export function loadStageTheme(): StageTheme {
  try {
    const storage = getSafeStorage();
    if (storage === null) {
      return 'newton';
    }
    const raw = storage.getItem(STAGE_THEME_STORAGE_KEY);
    return raw === 'santa' ? 'santa' : 'newton';
  } catch {
    return 'newton';
  }
}

export function saveStageTheme(theme: StageTheme): void {
  try {
    const storage = getSafeStorage();
    if (storage === null) {
      return;
    }
    storage.setItem(STAGE_THEME_STORAGE_KEY, theme);
  } catch {
    return;
  }
}
