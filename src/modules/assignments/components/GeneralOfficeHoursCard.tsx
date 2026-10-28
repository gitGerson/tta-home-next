"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Box,
  Flex,
  Text,
  Button,
  Switch,
  Select,
  Callout,
} from "@radix-ui/themes";
import {
  Clock,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Save,
  MessageSquare,
  FileText,
} from "lucide-react";
import {
  getGeneralOfficeHoursAction,
  updateGeneralOfficeHoursAction,
} from "@/modules/office-hours/actions";
import { listActiveFormTemplatesAction } from "@/modules/forms/actions";
import type { DailyScheduleItem, DayOfWeek } from "@/modules/office-hours/types";

const DAY_LABELS: Record<DayOfWeek, string> = {
  MONDAY: "Senin",
  TUESDAY: "Selasa",
  WEDNESDAY: "Rabu",
  THURSDAY: "Kamis",
  FRIDAY: "Jumat",
  SATURDAY: "Sabtu",
  SUNDAY: "Minggu",
};

const ORDERED_DAYS: DayOfWeek[] = [
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
  "SUNDAY",
];

export function GeneralOfficeHoursCard() {
  const [schedule, setSchedule] = useState<DailyScheduleItem[]>([]);
  const [outsideHoursMessage, setOutsideHoursMessage] = useState("");
  const [outsideHoursFormId, setOutsideHoursFormId] = useState<string>("NONE");
  const [formTemplates, setFormTemplates] = useState<Array<{ id: string; title: string; category?: string }>>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const loadData = useCallback(async (showLoading = true) => {
    if (showLoading) setIsLoading(true);
    try {
      const [hoursRes, formsRes] = await Promise.all([
        getGeneralOfficeHoursAction(),
        listActiveFormTemplatesAction(),
      ]);

      if (hoursRes.success && hoursRes.data) {
        setSchedule(hoursRes.data.schedule);
        setOutsideHoursMessage(hoursRes.data.outsideHoursMessage);
        setOutsideHoursFormId(hoursRes.data.outsideHoursFormTemplateId || "NONE");
      }

      if (formsRes.success && formsRes.data) {
        setFormTemplates(
          formsRes.data.map((f) => ({
            id: f.id,
            title: f.title,
            category: f.category,
          }))
        );
      }
    } catch {
      setFeedback({ type: "error", text: "Gagal memuat jadwal operasional." });
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  const handleToggleDay = (day: DayOfWeek, enabled: boolean) => {
    setSchedule((prev) =>
      prev.map((item) => (item.day === day ? { ...item, enabled } : item))
    );
  };

  const handleTimeChange = (day: DayOfWeek, field: "start" | "end", val: string) => {
    setSchedule((prev) =>
      prev.map((item) => (item.day === day ? { ...item, [field]: val } : item))
    );
  };

  const handleSave = async () => {
    if (!outsideHoursMessage.trim()) {
      setFeedback({ type: "error", text: "Pesan balasan di luar jam kerja tidak boleh kosong." });
      return;
    }

    setIsSaving(true);
    setFeedback(null);
    try {
      const res = await updateGeneralOfficeHoursAction({
        timezone: "Asia/Jakarta",
        schedule,
        outsideHoursMessage,
        outsideHoursFormTemplateId: outsideHoursFormId === "NONE" ? null : outsideHoursFormId,
      });

      if (res.success) {
        setFeedback({ type: "success", text: "Jadwal operasional & pesan di luar jam kerja berhasil disimpan." });
        setTimeout(() => setFeedback(null), 4000);
      } else {
        setFeedback({ type: "error", text: res.message || "Gagal menyimpan jadwal operasional." });
      }
    } catch {
      setFeedback({ type: "error", text: "Terjadi kesalahan sistem saat menyimpan." });
    } finally {
      setIsSaving(false);
    }
  };

  if (isLoading) {
    return (
      <Box p="4" className="bg-white border border-neutral-200/80 rounded-2xl flex items-center justify-center min-h-[220px]">
        <Flex align="center" gap="2" className="text-neutral-500 text-xs">
          <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
          <span>Memuat pengaturan jam operasional...</span>
        </Flex>
      </Box>
    );
  }

  return (
    <Box className="bg-white border border-neutral-200/80 rounded-2xl p-5 shadow-2xs space-y-5">
      {/* Header */}
      <Flex justify="between" align="start" wrap="wrap" gap="3">
        <div>
          <Flex align="center" gap="2">
            <Clock className="w-4 h-4 text-emerald-700" />
            <Text size="3" weight="bold" className="text-neutral-900">
              General Office Hours & Outside Hours Response
            </Text>
          </Flex>
          <Text size="1" color="gray" className="mt-0.5">
            Jadwal operasional utama layanan Customer Care Tong Tji (WIB) & pesan otomatis jika pelanggan diarahkan di luar jam operasional.
          </Text>
        </div>

        <Button
          size="2"
          onClick={handleSave}
          disabled={isSaving}
          className="!bg-emerald-700 hover:!bg-emerald-800 text-white !rounded-xl cursor-pointer"
        >
          {isSaving ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Save className="w-3.5 h-3.5" />
          )}
          <span>Simpan Jadwal</span>
        </Button>
      </Flex>

      {/* Inline Feedback */}
      {feedback && (
        <Callout.Root
          size="1"
          color={feedback.type === "success" ? "green" : "red"}
          className="!rounded-xl"
        >
          <Callout.Icon>
            {feedback.type === "success" ? (
              <CheckCircle2 className="w-3.5 h-3.5" />
            ) : (
              <AlertCircle className="w-3.5 h-3.5" />
            )}
          </Callout.Icon>
          <Callout.Text className="text-xs">{feedback.text}</Callout.Text>
        </Callout.Root>
      )}

      {/* Grid: 2 Columns on desktop (Schedule Table on Left, Outside Response on Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 pt-2">
        {/* Left Col: Weekly Schedule (7 Cols) */}
        <div className="lg:col-span-7 space-y-3">
          <Text size="2" weight="bold" className="text-neutral-800 block">
            Jadwal Mingguan Operasional
          </Text>

          <div className="border border-neutral-200/90 rounded-xl overflow-hidden bg-neutral-50/40 divide-y divide-neutral-200/70">
            {ORDERED_DAYS.map((day) => {
              const item = schedule.find((s) => s.day === day) || {
                day,
                enabled: false,
                start: "08:00",
                end: "17:00",
              };

              return (
                <div
                  key={day}
                  className={`p-2.5 px-3.5 flex items-center justify-between gap-3 text-xs transition-colors ${
                    item.enabled ? "bg-white" : "bg-neutral-50/80 text-neutral-400"
                  }`}
                >
                  <div className="flex items-center gap-3 w-28 shrink-0">
                    <Switch
                      size="1"
                      checked={item.enabled}
                      onCheckedChange={(checked) => handleToggleDay(day, checked)}
                      color="green"
                      className="cursor-pointer"
                    />
                    <span className={`font-semibold ${item.enabled ? "text-neutral-900" : "text-neutral-400"}`}>
                      {DAY_LABELS[day]}
                    </span>
                  </div>

                  {item.enabled ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="time"
                        value={item.start}
                        onChange={(e) => handleTimeChange(day, "start", e.target.value)}
                        className="px-2 py-1 bg-white border border-neutral-200 rounded-lg text-xs font-mono text-neutral-800 focus:outline-none focus:border-emerald-600/60"
                      />
                      <span className="text-neutral-400 text-xs font-medium">s/d</span>
                      <input
                        type="time"
                        value={item.end}
                        onChange={(e) => handleTimeChange(day, "end", e.target.value)}
                        className="px-2 py-1 bg-white border border-neutral-200 rounded-lg text-xs font-mono text-neutral-800 focus:outline-none focus:border-emerald-600/60"
                      />
                    </div>
                  ) : (
                    <span className="text-[11px] font-medium text-neutral-400 italic">
                      Libur / Tidak Aktif
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Col: Outside Hours Auto-Response (5 Cols) */}
        <div className="lg:col-span-5 space-y-3 flex flex-col">
          <div className="space-y-1">
            <Text size="2" weight="bold" className="text-neutral-800 flex items-center gap-1.5">
              <MessageSquare className="w-3.5 h-3.5 text-amber-700" />
              <span>Respon Di Luar Jam Kerja</span>
            </Text>
            <Text size="1" color="gray">
              Pesan ini otomatis dikirimkan ke pelanggan jika bot mencapai aksi Handover saat kantor tutup.
            </Text>
          </div>

          <textarea
            value={outsideHoursMessage}
            onChange={(e) => setOutsideHoursMessage(e.target.value)}
            rows={5}
            placeholder="Tulis pesan otomatis untuk pelanggan di luar jam operasional..."
            className="w-full p-3 bg-neutral-50/70 border border-neutral-200 rounded-xl text-xs text-neutral-800 placeholder-neutral-400 focus:outline-none focus:border-emerald-600/60 focus:bg-white transition-all leading-relaxed"
          />

          <div className="space-y-1.5 pt-1">
            <label className="text-xs font-semibold text-neutral-800 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-emerald-700" />
              <span>Formulir Pengaduan Cadangan (Opsional)</span>
            </label>
            <p className="text-[11px] text-neutral-500">
              Pelanggan dapat langsung mengisi formulir ini saat di luar jam kerja agar keluhannya tercatat sebagai tiket.
            </p>

            <Select.Root
              size="2"
              value={outsideHoursFormId}
              onValueChange={setOutsideHoursFormId}
            >
              <Select.Trigger
                className="w-full !rounded-xl max-w-full [&_.rt-SelectTriggerInner]:min-w-0 [&_.rt-SelectTriggerInner]:truncate text-xs"
                placeholder="Pilih formulir cadangan..."
              />
              <Select.Content position="popper" className="w-[var(--radix-select-trigger-width)] max-h-60 shadow-lg">
                <Select.Item value="NONE">-- Tidak Menyertakan Form --</Select.Item>
                {formTemplates.map((ft) => (
                  <Select.Item key={ft.id} value={ft.id}>
                    <span className="truncate block max-w-[280px]">
                      {ft.category ? `[${ft.category}] ` : ""}{ft.title}
                    </span>
                  </Select.Item>
                ))}
              </Select.Content>
            </Select.Root>
          </div>
        </div>
      </div>
    </Box>
  );
}
