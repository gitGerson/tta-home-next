export interface ShortLinkDTO {
  id: number;
  name: string;
  slug: string;
  redirectLink: string;
  shortUrl: string;
  clicks: number;
  isActive: boolean;
  createdByName: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  deletedByName: string | null;
}

export interface ShortLinkListResult {
  items: ShortLinkDTO[];
  total: number;
  trashCount: number;
}
