import { useMemo } from 'react';
import { popularityLevels, popularityPath } from '../core/popularity';

/** Graph above the timeline with the parts that viewers watch the most. */
export function Popularity({ values }: { values: number[] | undefined }) {
  const path = useMemo(() => {
    const levels = popularityLevels(values);
    return levels && popularityPath(levels);
  }, [values]);
  if (!path) return null;
  return <svg className="pp-popularity" viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true"><path d={path} /></svg>;
}
