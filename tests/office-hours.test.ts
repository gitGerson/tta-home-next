import assert from "node:assert/strict";
import { test } from "node:test";
import { OfficeHoursService } from "../src/modules/office-hours/services/office-hours.service";
import type { DailyScheduleItem } from "../src/modules/office-hours/types";

test("OfficeHoursService evaluates schedule correctly for active and inactive windows", async () => {
  const service = new OfficeHoursService();

  // Test schedule with all days enabled 00:00 to 23:59 (always active)
  const alwaysActiveSchedule: DailyScheduleItem[] = [
    { day: "MONDAY", enabled: true, start: "00:00", end: "23:59" },
    { day: "TUESDAY", enabled: true, start: "00:00", end: "23:59" },
    { day: "WEDNESDAY", enabled: true, start: "00:00", end: "23:59" },
    { day: "THURSDAY", enabled: true, start: "00:00", end: "23:59" },
    { day: "FRIDAY", enabled: true, start: "00:00", end: "23:59" },
    { day: "SATURDAY", enabled: true, start: "00:00", end: "23:59" },
    { day: "SUNDAY", enabled: true, start: "00:00", end: "23:59" },
  ];

  const isActive = await service.isCurrentTimeWithinOfficeHours(alwaysActiveSchedule, "Asia/Jakarta");
  assert.equal(isActive, true, "Should be active when all days are 00:00-23:59");

  // Test schedule with all days disabled
  const alwaysDisabledSchedule: DailyScheduleItem[] = [
    { day: "MONDAY", enabled: false, start: "08:00", end: "17:00" },
    { day: "TUESDAY", enabled: false, start: "08:00", end: "17:00" },
    { day: "WEDNESDAY", enabled: false, start: "08:00", end: "17:00" },
    { day: "THURSDAY", enabled: false, start: "08:00", end: "17:00" },
    { day: "FRIDAY", enabled: false, start: "08:00", end: "17:00" },
    { day: "SATURDAY", enabled: false, start: "08:00", end: "17:00" },
    { day: "SUNDAY", enabled: false, start: "08:00", end: "17:00" },
  ];

  const isInactive = await service.isCurrentTimeWithinOfficeHours(alwaysDisabledSchedule, "Asia/Jakarta");
  assert.equal(isInactive, false, "Should be inactive when all days are disabled");
});

