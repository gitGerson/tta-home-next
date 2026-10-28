import { prisma } from "@/lib/prisma";
import type {
  DailyScheduleItem,
  DayOfWeek,
  GeneralOfficeHoursDTO,
  UpdateGeneralOfficeHoursInput,
} from "../types";

const SYSTEM_SETTING_KEY = "OFFICE_HOURS_GENERAL";

const DEFAULT_SCHEDULE: DailyScheduleItem[] = [
  { day: "MONDAY", enabled: true, start: "08:00", end: "17:00" },
  { day: "TUESDAY", enabled: true, start: "08:00", end: "17:00" },
  { day: "WEDNESDAY", enabled: true, start: "08:00", end: "17:00" },
  { day: "THURSDAY", enabled: true, start: "08:00", end: "17:00" },
  { day: "FRIDAY", enabled: true, start: "08:00", end: "17:00" },
  { day: "SATURDAY", enabled: false, start: "08:00", end: "12:00" },
  { day: "SUNDAY", enabled: false, start: "08:00", end: "12:00" },
];

const DEFAULT_OUTSIDE_MESSAGE =
  "Terima kasih telah menghubungi Tong Tji Customer Care. Saat ini layanan chat langsung kami sedang berada di luar jam operasional (Senin - Jumat, 08:00 - 17:00 WIB). Pesan Anda telah kami terima dan akan direspon oleh staf kami saat jam kerja kembali dimulai.";

export class OfficeHoursService {
  /**
   * Retrieves general office hours configuration, falling back to canonical defaults.
   */
  async getGeneralOfficeHours(): Promise<GeneralOfficeHoursDTO> {
    const row = await prisma.systemSetting.findUnique({
      where: { key: SYSTEM_SETTING_KEY },
    });

    if (!row || !row.value) {
      return {
        timezone: "Asia/Jakarta",
        schedule: DEFAULT_SCHEDULE,
        outsideHoursMessage: DEFAULT_OUTSIDE_MESSAGE,
        outsideHoursFormTemplateId: null,
      };
    }

    try {
      const parsed = JSON.parse(row.value) as Partial<GeneralOfficeHoursDTO>;
      let formTitle: string | null = null;

      if (parsed.outsideHoursFormTemplateId) {
        const formTemplate = await prisma.formTemplate.findUnique({
          where: { id: parsed.outsideHoursFormTemplateId },
          select: { title: true },
        });
        formTitle = formTemplate?.title || null;
      }

      return {
        timezone: parsed.timezone || "Asia/Jakarta",
        schedule: Array.isArray(parsed.schedule) ? parsed.schedule : DEFAULT_SCHEDULE,
        outsideHoursMessage: parsed.outsideHoursMessage || DEFAULT_OUTSIDE_MESSAGE,
        outsideHoursFormTemplateId: parsed.outsideHoursFormTemplateId || null,
        outsideHoursFormTitle: formTitle,
      };
    } catch {
      return {
        timezone: "Asia/Jakarta",
        schedule: DEFAULT_SCHEDULE,
        outsideHoursMessage: DEFAULT_OUTSIDE_MESSAGE,
        outsideHoursFormTemplateId: null,
      };
    }
  }

  /**
   * Updates general office hours configuration and stores persistently in SystemSetting.
   */
  async updateGeneralOfficeHours(
    input: UpdateGeneralOfficeHoursInput
  ): Promise<GeneralOfficeHoursDTO> {
    const payload = {
      timezone: input.timezone || "Asia/Jakarta",
      schedule: input.schedule,
      outsideHoursMessage: input.outsideHoursMessage.trim(),
      outsideHoursFormTemplateId: input.outsideHoursFormTemplateId || null,
    };

    await prisma.systemSetting.upsert({
      where: { key: SYSTEM_SETTING_KEY },
      create: {
        key: SYSTEM_SETTING_KEY,
        value: JSON.stringify(payload),
        description: "General Customer Care Office Hours & Outside Hours Auto-Response",
      },
      update: {
        value: JSON.stringify(payload),
      },
    });

    return this.getGeneralOfficeHours();
  }

  /**
   * Checks whether the current time in the specified timezone falls within the provided schedule.
   * If schedule is omitted, evaluates against general office hours.
   */
  async isCurrentTimeWithinOfficeHours(
    customSchedule?: DailyScheduleItem[] | null,
    timezone = "Asia/Jakarta"
  ): Promise<boolean> {
    let schedule = customSchedule;
    if (!schedule || schedule.length === 0) {
      const general = await this.getGeneralOfficeHours();
      schedule = general.schedule;
      timezone = general.timezone || timezone;
    }

    const now = new Date();
    const formatter = new Intl.DateTimeFormat("en-US", {
      timeZone: timezone,
      weekday: "long",
      hour: "numeric",
      minute: "numeric",
      hourCycle: "h23",
    });

    const parts = formatter.formatToParts(now);
    let currentDayStr = "";
    let currentHour = 0;
    let currentMinute = 0;

    for (const part of parts) {
      if (part.type === "weekday") {
        currentDayStr = part.value.toUpperCase(); // "MONDAY", "TUESDAY", ...
      } else if (part.type === "hour") {
        currentHour = parseInt(part.value, 10);
      } else if (part.type === "minute") {
        currentMinute = parseInt(part.value, 10);
      }
    }

    const daySchedule = schedule.find(
      (s) => s.day === (currentDayStr as DayOfWeek)
    );

    if (!daySchedule || !daySchedule.enabled) {
      return false;
    }

    const currentTotalMinutes = currentHour * 60 + currentMinute;

    const [startH, startM] = daySchedule.start.split(":").map(Number);
    const [endH, endM] = daySchedule.end.split(":").map(Number);

    const startTotalMinutes = (startH || 0) * 60 + (startM || 0);
    const endTotalMinutes = (endH || 0) * 60 + (endM || 0);

    return (
      currentTotalMinutes >= startTotalMinutes &&
      currentTotalMinutes <= endTotalMinutes
    );
  }
}

export const officeHoursService = new OfficeHoursService();

