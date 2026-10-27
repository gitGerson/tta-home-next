import { cannedResponseRepository } from "../repositories/canned-response.repository";
import { publishRealtimeEvent } from "@/realtime/publisher";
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
      throw new Error(`Shortcut "/${cleanShortcut}" is already in use. Please choose a different shortcut.`);
    }

    const created = await cannedResponseRepository.create({
      ...data,
      shortcut: cleanShortcut,
    });
    const dto = mapDTO(created);

    // Publish WebSocket realtime event
    await publishRealtimeEvent<CannedResponseDTO>({
      type: "canned_response.created",
      scope: "canned_responses:list",
      entityId: dto.id,
      payload: dto,
    });

    return dto;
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
      throw new Error("Template response not found.");
    }

    if (data.shortcut) {
      const cleanShortcut = data.shortcut.trim().toLowerCase();
      if (cleanShortcut !== existing.shortcut) {
        const duplicate = await cannedResponseRepository.findByShortcut(cleanShortcut);
        if (duplicate && duplicate.id !== id) {
          throw new Error(`Shortcut "/${cleanShortcut}" is already in use. Please choose a different shortcut.`);
        }
      }
      data.shortcut = cleanShortcut;
    }

    const updated = await cannedResponseRepository.update(id, data);
    const dto = mapDTO(updated);

    // Publish WebSocket realtime event
    await publishRealtimeEvent<CannedResponseDTO>({
      type: "canned_response.updated",
      scope: "canned_responses:list",
      entityId: dto.id,
      payload: dto,
    });

    return dto;
  },

  async toggleActive(id: string): Promise<CannedResponseDTO> {
    const existing = await cannedResponseRepository.findById(id);
    if (!existing) {
      throw new Error("Template response not found.");
    }
    const updated = await cannedResponseRepository.update(id, {
      isActive: !existing.isActive,
    });
    const dto = mapDTO(updated);

    // Publish WebSocket realtime event
    await publishRealtimeEvent<CannedResponseDTO>({
      type: "canned_response.updated",
      scope: "canned_responses:list",
      entityId: dto.id,
      payload: dto,
    });

    return dto;
  },

  async delete(id: string): Promise<void> {
    const existing = await cannedResponseRepository.findById(id);
    if (!existing) {
      throw new Error("Template response not found.");
    }
    await cannedResponseRepository.delete(id);

    // Publish WebSocket realtime event
    await publishRealtimeEvent<{ id: string; shortcut: string }>({
      type: "canned_response.deleted",
      scope: "canned_responses:list",
      entityId: id,
      payload: { id, shortcut: existing.shortcut },
    });
  },
};

