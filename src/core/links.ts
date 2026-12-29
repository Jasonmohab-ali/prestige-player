/** Only lets regular links through, so no javascript: addresses from a database. */
export function safeHref(link: string | undefined): string | undefined {
  return link && /^(https?:|mailto:|tel:|\/|#|\.)/i.test(link.trim()) ? link.trim() : undefined;
}
