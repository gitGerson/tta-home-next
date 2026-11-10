export function getMaskedMediaUrl(params: {
  url?: string | null;
  key?: string | null;
  fileName?: string | null;
  download?: boolean;
  /** Customer room token — required for customer-side (web chat) rendering. */
  customerToken?: string | null;
}): string {
  if (!params.url && !params.key) return "#";
  const search = new URLSearchParams();
  if (params.key) search.set("key", params.key);
  if (params.url) search.set("url", params.url);
  if (params.fileName) search.set("name", params.fileName);
  if (params.download) search.set("download", "true");
  if (params.customerToken) search.set("t", params.customerToken);
  return `/api/conversations/media/preview?${search.toString()}`;
}

