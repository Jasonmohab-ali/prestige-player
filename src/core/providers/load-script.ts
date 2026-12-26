const pending = new Map<string, Promise<void>>();

/** Laadt een script één keer per pagina. Na een fout mag een volgende poging opnieuw laden. */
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
      reject(new Error(`Laden mislukt: ${url}`));
    };
    document.head.append(script);
  });
  pending.set(url, promise);
  return promise;
}
