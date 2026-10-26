export function getMaskedMediaUrl(params: {
  url?: string | null;
  key?: string | null;
  fileName?: string | null;
  download?: boolean;
}): string {
  if (!params.url && !params.key) return "#";
  const search = new URLSearchParams();
  if (params.key) search.set("key", params.key);
  if (params.url) search.set("url", params.url);
  if (params.fileName) search.set("name", params.fileName);
  if (params.download) search.set("download", "true");
  return `/api/conversations/media/preview?${search.toString()}`;
}

