export type DayOfWeek =
  | "MONDAY"
  | "TUESDAY"
  | "WEDNESDAY"
  | "THURSDAY"
  | "FRIDAY"
  | "SATURDAY"
  | "SUNDAY";

export interface DailyScheduleItem {
  day: DayOfWeek;
  enabled: boolean;
  start: string; // "HH:mm" e.g. "08:00"
  end: string;   // "HH:mm" e.g. "17:00"
}

export interface GeneralOfficeHoursDTO {
  timezone: string; // "Asia/Jakarta"
  schedule: DailyScheduleItem[];
  outsideHoursMessage: string;
  outsideHoursFormTemplateId?: string | null;
  outsideHoursFormTitle?: string | null;
}

export interface UpdateGeneralOfficeHoursInput {
  timezone?: string;
  schedule: DailyScheduleItem[];
  outsideHoursMessage: string;
  outsideHoursFormTemplateId?: string | null;
}

