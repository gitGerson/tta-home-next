import { cannedResponseRepository } from "../repositories/canned-response.repository";
import type {
  CannedResponseDTO,
  CannedResponseFilterInput,
  PaginatedResult,
} from "../types";

function mapDTO(raw: {
  id: string;
  shortcut: string;
  title: string;
  content: string;
  category: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}): CannedResponseDTO {
  return {
    id: raw.id,
    shortcut: raw.shortcut,
    title: raw.title,
    content: raw.content,
    category: raw.category,
    isActive: raw.isActive,
    createdAt: raw.createdAt.toISOString(),
    updatedAt: raw.updatedAt.toISOString(),
  };
}

export const cannedResponseService = {
  async list(filter: CannedResponseFilterInput = {}): Promise<PaginatedResult<CannedResponseDTO>> {
    const result = await cannedResponseRepository.findMany(filter);
    return {
      ...result,
      data: result.data.map(mapDTO),
    };
  },

  async listActive(): Promise<CannedResponseDTO[]> {
    const list = await cannedResponseRepository.findActiveAll();
    return list.map(mapDTO);
  },

  async getById(id: string): Promise<CannedResponseDTO | null> {
    const item = await cannedResponseRepository.findById(id);
    return item ? mapDTO(item) : null;
  },

  async create(data: {
    shortcut: string;
    title: string;
    content: string;
    category?: string;
    isActive?: boolean;
  }): Promise<CannedResponseDTO> {
    const cleanShortcut = data.shortcut.trim().toLowerCase();
    const existing = await cannedResponseRepository.findByShortcut(cleanShortcut);
    if (existing) {
      throw new Error(`Shortcut "/${cleanShortcut}" sudah digunakan. Gunakan shortcut lain.`);
    }

    const created = await cannedResponseRepository.create({
      ...data,
      shortcut: cleanShortcut,
    });
    return mapDTO(created);
  },

  async update(
    id: string,
    data: {
      shortcut?: string;
      title?: string;
      content?: string;
      category?: string;
      isActive?: boolean;
    }
  ): Promise<CannedResponseDTO> {
    const existing = await cannedResponseRepository.findById(id);
    if (!existing) {
      throw new Error("Respon cepat tidak ditemukan.");
    }

    if (data.shortcut) {
      const cleanShortcut = data.shortcut.trim().toLowerCase();
      if (cleanShortcut !== existing.shortcut) {
        const duplicate = await cannedResponseRepository.findByShortcut(cleanShortcut);
        if (duplicate && duplicate.id !== id) {
          throw new Error(`Shortcut "/${cleanShortcut}" sudah digunakan. Gunakan shortcut lain.`);
        }
      }
      data.shortcut = cleanShortcut;
    }

    const updated = await cannedResponseRepository.update(id, data);
    return mapDTO(updated);
  },

  async toggleActive(id: string): Promise<CannedResponseDTO> {
    const existing = await cannedResponseRepository.findById(id);
    if (!existing) {
      throw new Error("Respon cepat tidak ditemukan.");
    }
    const updated = await cannedResponseRepository.update(id, {
      isActive: !existing.isActive,
    });
    return mapDTO(updated);
  },

  async delete(id: string): Promise<void> {
    const existing = await cannedResponseRepository.findById(id);
    if (!existing) {
      throw new Error("Respon cepat tidak ditemukan.");
    }
    await cannedResponseRepository.delete(id);
  },
};

