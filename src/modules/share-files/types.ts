export interface ShareFileDTO {
  id: number;
  name: string;
  slug: string;
  fileName: string;
  mimeType: string;
  size: number;
  shareUrl: string;
  downloads: number;
  isActive: boolean;
  createdByName: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  deletedByName: string | null;
}

export interface ShareFileListResult {
  items: ShareFileDTO[];
  total: number;
  trashCount: number;
}
