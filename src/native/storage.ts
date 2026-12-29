import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { setStore } from '../core/storage';

/** Everything the player remembers sits under this one key, because an app only gives it back after a moment. */
const KEY = 'prestige-player';

const values = new Map<string, string>();
let writing: Promise<unknown> = Promise.resolve();
let reading: Promise<void> | null = null;
let isReady = false;

function save(): void {
  // One after the other, so an older version never overwrites a newer one.
  writing = writing.then(() => AsyncStorage.setItem(KEY, JSON.stringify(Object.fromEntries(values)))).catch(() => {
    // A full or refused storage: the player then works on without remembering.
  });
}

setStore({
  getItem: (key) => values.get(key) ?? null,
  setItem: (key, value) => {
    values.set(key, value);
    save();
  },
  removeItem: (key) => { if (values.delete(key)) save(); },
});

async function read(): Promise<void> {
  try {
    const stored = JSON.parse((await AsyncStorage.getItem(KEY)) ?? '{}') as Record<string, unknown>;
    for (const [key, value] of Object.entries(stored)) if (typeof value === 'string' && !values.has(key)) values.set(key, value);
  } catch {
    // Unreadable: start with nothing remembered.
  }
  isReady = true;
}

export function loadStorage(): Promise<void> {
  reading ??= read();
  return reading;
}

/** The player waits for this, otherwise it would start before it knows where someone left off. */
export function useStorage(): boolean {
  const [ready, setReady] = useState(isReady);
  useEffect(() => {
    if (ready) return;
    let mounted = true;
    void loadStorage().then(() => { if (mounted) setReady(true); });
    return () => { mounted = false; };
  }, [ready]);
  return ready;
}
