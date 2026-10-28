import { formTemplateRepository } from "../repositories/form-template.repository";
import { publishRealtimeEvent } from "@/realtime/publisher";
import type {
  FormTemplateDTO,
  FormFieldDefinition,
  FormTemplateFilterInput,
  PaginatedResult,
} from "../types";

function mapDTO(raw: {
  id: string;
  code: string;
  title: string;
  description: string | null;
  category: string;
  fields: unknown;
  isActive: boolean;
  _count?: { tickets: number };
  createdAt: Date;
  updatedAt: Date;
}): FormTemplateDTO {
  return {
    id: raw.id,
    code: raw.code,
    title: raw.title,
    description: raw.description,
    category: raw.category,
    fields: (Array.isArray(raw.fields) ? raw.fields : []) as FormFieldDefinition[],
    isActive: raw.isActive,
    ticketCount: raw._count?.tickets ?? 0,
    createdAt: raw.createdAt.toISOString(),
    updatedAt: raw.updatedAt.toISOString(),
  };
}

export const formTemplateService = {
  async list(filter: FormTemplateFilterInput = {}): Promise<PaginatedResult<FormTemplateDTO>> {
    // If no templates exist, seed default templates automatically
    const countCheck = await formTemplateRepository.findMany({ limit: 1 });
    if (countCheck.total === 0) {
      await this.seedDefaults();
    }

    const result = await formTemplateRepository.findMany(filter);
    return {
      ...result,
      data: result.data.map(mapDTO),
    };
  },

  async listActive(): Promise<FormTemplateDTO[]> {
    const list = await formTemplateRepository.findActiveAll();
    if (list.length === 0) {
      await this.seedDefaults();
      const recheck = await formTemplateRepository.findActiveAll();
      return recheck.map(mapDTO);
    }
    return list.map(mapDTO);
  },

  async getById(id: string): Promise<FormTemplateDTO | null> {
    const item = await formTemplateRepository.findById(id);
    return item ? mapDTO(item) : null;
  },

  async getByCode(code: string): Promise<FormTemplateDTO | null> {
    const item = await formTemplateRepository.findByCode(code);
    return item ? mapDTO(item) : null;
  },

  async create(data: {
    code: string;
    title: string;
    description?: string | null;
    category?: string;
    fields: FormFieldDefinition[];
    isActive?: boolean;
  }): Promise<FormTemplateDTO> {
    const cleanCode = data.code.trim().toLowerCase();
    const existing = await formTemplateRepository.findByCode(cleanCode);
    if (existing) {
      throw new Error(`Template code "${cleanCode}" is already in use. Please choose a different code.`);
    }

    const created = await formTemplateRepository.create({
      ...data,
      code: cleanCode,
      fields: data.fields as unknown as object[],
    });
    const dto = mapDTO(created);

    await publishRealtimeEvent<FormTemplateDTO>({
      type: "form_template.created",
      scope: "forms:list",
      entityId: dto.id,
      payload: dto,
    });

    return dto;
  },

  async update(
    id: string,
    data: {
      code?: string;
      title?: string;
      description?: string | null;
      category?: string;
      fields?: FormFieldDefinition[];
      isActive?: boolean;
    }
  ): Promise<FormTemplateDTO> {
    const existing = await formTemplateRepository.findById(id);
    if (!existing) {
      throw new Error("Form template not found.");
    }

    if (data.code) {
      const cleanCode = data.code.trim().toLowerCase();
      if (cleanCode !== existing.code) {
        const duplicate = await formTemplateRepository.findByCode(cleanCode);
        if (duplicate && duplicate.id !== id) {
          throw new Error(`Template code "${cleanCode}" is already in use.`);
        }
      }
      data.code = cleanCode;
    }

    const updated = await formTemplateRepository.update(id, {
      ...data,
      fields: data.fields ? (data.fields as unknown as object[]) : undefined,
    });
    const dto = mapDTO(updated);

    await publishRealtimeEvent<FormTemplateDTO>({
      type: "form_template.updated",
      scope: "forms:list",
      entityId: dto.id,
      payload: dto,
    });

    return dto;
  },

  async toggleActive(id: string): Promise<FormTemplateDTO> {
    const existing = await formTemplateRepository.findById(id);
    if (!existing) {
      throw new Error("Form template not found.");
    }
    const updated = await formTemplateRepository.update(id, {
      isActive: !existing.isActive,
    });
    const dto = mapDTO(updated);

    await publishRealtimeEvent<FormTemplateDTO>({
      type: "form_template.updated",
      scope: "forms:list",
      entityId: dto.id,
      payload: dto,
    });

    return dto;
  },

  async delete(id: string): Promise<void> {
    const existing = await formTemplateRepository.findById(id);
    if (!existing) {
      throw new Error("Form template not found.");
    }
    if (existing._count?.tickets && existing._count.tickets > 0) {
      throw new Error(
        `Cannot delete this form template because it is linked to ${existing._count.tickets} ticket(s). Deactivate it instead.`
      );
    }
    await formTemplateRepository.delete(id);

    await publishRealtimeEvent<{ id: string; code: string }>({
      type: "form_template.deleted",
      scope: "forms:list",
      entityId: id,
      payload: { id, code: existing.code },
    });
  },

  async seedDefaults(): Promise<void> {
    const defaultTemplates = [
      {
        code: "complaint_product",
        title: "Product Quality & Packaging Complaint",
        description: "Form for customers reporting taste defects, packaging damages, or foreign objects in Tong Tji tea products.",
        category: "PRODUK",
        fields: [
          {
            id: "f_product_name",
            name: "product_name",
            label: "Product Name / Variant",
            type: "TEXT" as const,
            placeholder: "e.g. Teh Celup Melati 25s, Teh Seduh Premium",
            required: true,
          },
          {
            id: "f_batch_code",
            name: "batch_code",
            label: "Batch Number & Expiry Date",
            type: "TEXT" as const,
            placeholder: "Printed on packaging box, e.g. EXP 12/2027 LOT 04",
            required: true,
            helperText: "Helps QA team inspect production records",
          },
          {
            id: "f_purchase_place",
            name: "purchase_place",
            label: "Purchase Location / Store",
            type: "TEXT" as const,
            placeholder: "e.g. Indomaret Veteran Solo, Superindo, Tokopedia",
            required: false,
          },
          {
            id: "f_issue_description",
            name: "issue_description",
            label: "Issue Description",
            type: "TEXTAREA" as const,
            placeholder: "Please explain the defect, taste issue, or packaging problem in detail...",
            required: true,
          },
          {
            id: "f_photo_evidence",
            name: "photo_evidence",
            label: "Photo Evidence / Video",
            type: "FILE" as const,
            accept: "image/*,.pdf",
            maxSizeMb: 10,
            required: false,
            helperText: "Photo of packaging, batch code, or product contents (max. 10 MB)",
          },
        ],
      },
      {
        code: "culinary_inquiry",
        title: "Tea House / F&B Culinary Inquiry & Feedback",
        description: "Form for Tea House & Tea Bar outlet experiences, menu feedback, service complaints, or event reservations.",
        category: "KULINER",
        fields: [
          {
            id: "f_outlet_name",
            name: "outlet_name",
            label: "Tea House / Tea Bar Outlet",
            type: "TEXT" as const,
            placeholder: "e.g. Tong Tji Tea House Solo Paragon, Grand Indonesia",
            required: true,
          },
          {
            id: "f_visit_date",
            name: "visit_date",
            label: "Date of Visit",
            type: "DATE" as const,
            required: true,
          },
          {
            id: "f_inquiry_type",
            name: "inquiry_type",
            label: "Inquiry Type",
            type: "SELECT" as const,
            options: ["Food / Drink Quality", "Staff Service", "Cleanliness / Facility", "Large Reservation / Catering", "Other"],
            required: true,
          },
          {
            id: "f_details",
            name: "details",
            label: "Details & Comments",
            type: "TEXTAREA" as const,
            placeholder: "Describe your experience or reservation requirements...",
            required: true,
          },
          {
            id: "f_receipt_evidence",
            name: "receipt_evidence",
            label: "Bill Receipt / Photo Evidence",
            type: "FILE" as const,
            accept: "image/*,.pdf",
            maxSizeMb: 10,
            required: false,
            helperText: "Optional payment receipt or photo (max. 10 MB)",
          },
        ],
      },
    ];

    for (const t of defaultTemplates) {
      const exists = await formTemplateRepository.findByCode(t.code);
      if (!exists) {
        await formTemplateRepository.create({
          code: t.code,
          title: t.title,
          description: t.description,
          category: t.category,
          fields: t.fields as unknown as object[],
          isActive: true,
        });
      }
    }
  },
};

