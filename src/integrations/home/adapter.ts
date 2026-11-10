import crypto from "node:crypto";
import { createHomeClient, getHomeApiKey } from "./client";
import {
  homePicListResponseSchema,
  homeWorkOrderResponseSchema,
  type createHomeWorkOrderInputSchema,
} from "./schemas";
import type {
  HomeDepartment,
  HomePicItem,
  CreateHomeWorkOrderInput,
  CreateHomeWorkOrderResult,
} from "./types";
import { z } from "zod";

// Realistic fallback PICs when running in development or when HOME server is in intranet
const MOCK_PICS_BY_DEPARTMENT: Record<HomeDepartment, HomePicItem[]> = {
  PRODUKSI: [
    {
      id: "pic_prod_01",
      name: "Budi Santoso",
      email: "budi.santoso@tongtji.com",
      department: "PRODUKSI",
      active: true,
      position: "Head of Quality Assurance (Pabrik Tegal)",
    },
    {
      id: "pic_prod_02",
      name: "Siti Rahmawati",
      email: "siti.rahmawati@tongtji.com",
      department: "PRODUKSI",
      active: true,
      position: "Packaging Line Supervisor",
    },
    {
      id: "pic_prod_03",
      name: "Hendra Wijaya",
      email: "hendra.wijaya@tongtji.com",
      department: "PRODUKSI",
      active: true,
      position: "QC Raw Material & Formulation Specialist",
    },
  ],
  MARKETING: [
    {
      id: "pic_mkt_01",
      name: "Diana Lestari",
      email: "diana.lestari@tongtji.com",
      department: "MARKETING",
      active: true,
      position: "Brand Experience & Promotion Lead",
    },
    {
      id: "pic_mkt_02",
      name: "Arif Kurniawan",
      email: "arif.kurniawan@tongtji.com",
      department: "MARKETING",
      active: true,
      position: "F&B Tea House Customer Relations",
    },
    {
      id: "pic_mkt_03",
      name: "Rina Octavia",
      email: "rina.octavia@tongtji.com",
      department: "MARKETING",
      active: true,
      position: "Retail Campaign & Voucher Specialist",
    },
  ],
  AUDIT: [
    {
      id: "pic_aud_01",
      name: "Agus Prasetyo",
      email: "agus.prasetyo@tongtji.com",
      department: "AUDIT",
      active: true,
      position: "Internal Compliance & SOP Auditor",
    },
    {
      id: "pic_aud_02",
      name: "Maya Kusuma",
      email: "maya.kusuma@tongtji.com",
      department: "AUDIT",
      active: true,
      position: "Outlet Service Standards Auditor",
    },
  ],
};

/**
 * Mock mode is opt-in for local development only (HOME_MOCK=true outside
 * production). A missing API key no longer silently switches to mock: that
 * produced fake WO IDs and marked tickets ESCALATED without contacting HOME.
 */
export function isMockMode(): boolean {
  return process.env.HOME_MOCK === "true" && process.env.NODE_ENV !== "production";
}

function assertHomeConfigured(): void {
  if (!getHomeApiKey()) {
    throw new Error("HOME_API_KEY is not configured; cannot contact the HOME API.");
  }
}

export async function fetchDepartmentPics(
  department: HomeDepartment
): Promise<HomePicItem[]> {
  if (isMockMode()) {
    // Simulate brief network latency for realistic UX
    await new Promise((res) => setTimeout(res, 80));
    return MOCK_PICS_BY_DEPARTMENT[department] || [];
  }

  assertHomeConfigured();

  // No silent fallback to sample PICs: an escalation must target a real PIC.
  let raw: unknown;
  try {
    const client = createHomeClient();
    raw = await client.get(`api/v1/departments/${encodeURIComponent(department)}/pics`).json();
  } catch (err) {
    console.warn(`[HOME Adapter] Failed to fetch PICs from HOME API: ${err instanceof Error ? err.message : String(err)}`);
    throw new Error("Gagal memuat daftar PIC dari HOME. Silakan coba lagi.");
  }

  const parsed = homePicListResponseSchema.safeParse(raw);
  if (parsed.success) {
    return parsed.data.data.filter((p) => p.active);
  }

  // Direct array response
  const directParsed = z.array(homePicListResponseSchema.shape.data.element).safeParse(raw);
  if (directParsed.success) {
    return directParsed.data.filter((p) => p.active);
  }

  console.warn("[HOME Adapter] Invalid PIC list format received from HOME API.");
  throw new Error("Format daftar PIC dari HOME tidak valid.");
}

export async function createWorkOrder(
  payload: CreateHomeWorkOrderInput,
  options?: { idempotencyKey?: string }
): Promise<CreateHomeWorkOrderResult> {
  if (isMockMode()) {
    // Generate deterministic yet unique HOME WO ID
    const todayStr = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const randSuffix = Math.floor(1000 + Math.random() * 9000);
    const mockWoId = `WO-HOME-${todayStr}-${randSuffix}`;

    console.info(`[HOME Adapter (Mock)] Created Work Order ${mockWoId} for ticket ${payload.ticketNumber}. Assigned PIC: ${payload.picName} (${payload.department}).`);

    return {
      success: true,
      woId: mockWoId,
      httpCode: 201,
      message: `Work Order ${mockWoId} created successfully in HOME system.`,
      assignedPic: {
        id: payload.picId,
        name: payload.picName,
      },
      rawResponse: {
        status: "success",
        wo_id: mockWoId,
        created_at: new Date().toISOString(),
      },
    };
  }

  try {
    assertHomeConfigured();
    const client = createHomeClient();
    const response = await client
      .post("api/v1/work-orders", {
        // Lets HOME deduplicate a retried creation of the same escalation attempt
        headers: options?.idempotencyKey ? { "Idempotency-Key": options.idempotencyKey } : undefined,
        json: {
          ticket_number: payload.ticketNumber,
          category: payload.category,
          title: payload.title,
          description: payload.description,
          department: payload.department,
          pic_id: payload.picId,
          pic_name: payload.picName,
          customer: payload.customer,
          form_responses: payload.formResponses,
          evidence_urls: payload.evidenceUrls,
          originating_agent: payload.originatingAgent,
          notes: payload.notes,
        },
      });

    const rawData = (await response.json().catch(() => null)) as Record<string, unknown> | null;
    const parsed = homeWorkOrderResponseSchema.safeParse(rawData);

    if (parsed.success && parsed.data.status === "success") {
      const woId =
        parsed.data.data?.woId ||
        parsed.data.data?.wo_id ||
        parsed.data.data?.id ||
        `WO-${payload.ticketNumber}`;

      return {
        success: true,
        woId,
        httpCode: response.status,
        message: parsed.data.message || `Work Order ${woId} created successfully.`,
        assignedPic: {
          id: payload.picId,
          name: payload.picName,
        },
        rawResponse: rawData || undefined,
      };
    }

    return {
      success: false,
      httpCode: response.status,
      message:
        (rawData?.message as string) ||
        `HOME system returned status ${parsed.success ? parsed.data.status : "unknown"}.`,
      rawResponse: rawData || undefined,
    };
  } catch (err) {
    const isTimeout = err instanceof Error && ["TimeoutError", "AbortError"].includes(err.name);
    return {
      success: false,
      httpCode: isTimeout ? 504 : 500,
      message: isTimeout
        ? "Timed out while contacting HOME Work Order API."
        : err instanceof Error
          ? err.message
          : "Failed to connect to HOME API.",
    };
  }
}

export function verifyHomeWebhookSignature(
  rawBody: string,
  signatureHeader: string | null,
  secret = process.env.HOME_WEBHOOK_SECRET || "tongtji_home_secret"
): boolean {
  if (!signatureHeader) return false;
  try {
    const hmac = crypto.createHmac("sha256", secret);
    const computed = hmac.update(rawBody).digest("hex");
    return crypto.timingSafeEqual(Buffer.from(computed), Buffer.from(signatureHeader));
  } catch {
    return false;
  }
}

