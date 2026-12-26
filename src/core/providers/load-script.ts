const pending = new Map<string, Promise<void>>();

/** Loads a script once per page. After an error a next attempt may load it again. */
export function loadScript(url: string): Promise<void> {
  const known = pending.get(url);
  if (known) return known;
  const promise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = url;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      pending.delete(url);
      script.remove();
      reject(new Error(`Loading failed: ${url}`));
    };
    document.head.append(script);
  });
  pending.set(url, promise);
  return promise;
}
