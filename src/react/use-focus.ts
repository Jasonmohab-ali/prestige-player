import { useEffect, useRef, type RefObject } from 'react';

/**
 * Moves the focus to an element when it appears. `autoFocus` only does this in React: the standalone build runs on
 * Preact, where it is a plain attribute that browsers ignore for elements added later.
 */
export function useFocus<T extends HTMLElement>(enabled = true): RefObject<T | null> {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (enabled) ref.current?.focus();
  }, [enabled]);
  return ref;
}
