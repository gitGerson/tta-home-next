"use client";

import { useState } from "react";
import {
  Flex,
  Text,
  Button,
  Select,
  RadioGroup,
  Switch,
  Callout,
} from "@radix-ui/themes";
import {
  UserCheck,
  AlertCircle,
  Loader2,
  Calendar,
  Layers,
} from "lucide-react";
import { AppDialog } from "@/components/overlays/AppDialog";
import { saveAgentAction } from "../actions";
import type { AgentDTO, CandidateUserDTO, AgentSpecialization } from "../types";
import type { DailyScheduleItem, DayOfWeek } from "@/modules/office-hours/types";

interface AgentModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  agent: AgentDTO | null; // null for Add, AgentDTO for Edit
  candidateUsers: CandidateUserDTO[];
  onSuccess: (saved: AgentDTO, isNew: boolean) => void;
}

const ORDERED_DAYS: DayOfWeek[] = [
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
  "SUNDAY",
];

const DAY_LABELS: Record<DayOfWeek, string> = {
  MONDAY: "Senin",
  TUESDAY: "Selasa",
  WEDNESDAY: "Rabu",
  THURSDAY: "Kamis",
  FRIDAY: "Jumat",
  SATURDAY: "Sabtu",
  SUNDAY: "Minggu",
};

const DEFAULT_SCHEDULE: DailyScheduleItem[] = [
  { day: "MONDAY", enabled: true, start: "08:00", end: "17:00" },
  { day: "TUESDAY", enabled: true, start: "08:00", end: "17:00" },
  { day: "WEDNESDAY", enabled: true, start: "08:00", end: "17:00" },
  { day: "THURSDAY", enabled: true, start: "08:00", end: "17:00" },
  { day: "FRIDAY", enabled: true, start: "08:00", end: "17:00" },
  { day: "SATURDAY", enabled: false, start: "08:00", end: "12:00" },
  { day: "SUNDAY", enabled: false, start: "08:00", end: "12:00" },
];

export function AgentModal({
  open,
  onOpenChange,
  agent,
  candidateUsers,
  onSuccess,
}: AgentModalProps) {
  const isEditing = Boolean(agent);
  const defaultCandidate = candidateUsers.find((u) => !u.isAlreadyAgent);

  const [selectedUserId, setSelectedUserId] = useState<string>(
    agent ? String(agent.userId) : defaultCandidate ? String(defaultCandidate.id) : ""
  );
  const [specialization, setSpecialization] = useState<AgentSpecialization>(
    agent?.specialization || "PRODUK"
  );
  const [useCustomHours, setUseCustomHours] = useState(agent?.useCustomHours || false);
  const [schedule, setSchedule] = useState<DailyScheduleItem[]>(
    agent?.workingHours && agent.workingHours.length > 0 ? agent.workingHours : DEFAULT_SCHEDULE
  );
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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

  const handleSubmit = async () => {
    if (!selectedUserId) {
      setErrorMsg("Silakan pilih user akun internal.");
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      const res = await saveAgentAction({
        userId: parseInt(selectedUserId, 10),
        specialization,
        useCustomHours,
        workingHours: useCustomHours ? schedule : null,
      });

      if (res.success && res.data) {
        onSuccess(res.data, !isEditing);
        onOpenChange(false);
      } else {
        setErrorMsg(res.message || "Gagal menyimpan data agent.");
      }
    } catch {
      setErrorMsg("Terjadi kesalahan sistem saat menyimpan agent.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AppDialog
      open={open}
      onOpenChange={onOpenChange}
      title={
        <Flex align="center" gap="2">
          <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
            <UserCheck size={18} />
          </div>
          <div>
            <div className="text-base font-bold text-neutral-900 leading-tight">
              {isEditing ? "Edit Konfigurasi Agent" : "Tambah Agent Baru"}
            </div>
            <div className="text-xs text-neutral-500 font-normal">
              Atur spesialisasi kategori layanan dan jadwal kerja aktif agen.
            </div>
          </div>
        </Flex>
      }
      maxWidth="580px"
      footer={
        <Flex justify="end" gap="2" width="100%">
          <Button
            variant="soft"
            color="gray"
            size="2"
            disabled={isSubmitting}
            onClick={() => onOpenChange(false)}
            className="!rounded-xl cursor-pointer"
          >
            Batal
          </Button>
          <Button
            size="2"
            onClick={handleSubmit}
            disabled={isSubmitting || (!isEditing && !selectedUserId)}
            className="!bg-emerald-700 hover:!bg-emerald-800 text-white !rounded-xl cursor-pointer"
          >
            {isSubmitting ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <UserCheck className="w-3.5 h-3.5" />
            )}
            <span>{isEditing ? "Simpan Perubahan" : "Simpan Agent"}</span>
          </Button>
        </Flex>
      }
    >
      <div className="space-y-4 pt-1">
        {errorMsg && (
          <Callout.Root size="1" color="red" className="!rounded-xl">
            <Callout.Icon>
              <AlertCircle size={14} />
            </Callout.Icon>
            <Callout.Text className="text-xs">{errorMsg}</Callout.Text>
          </Callout.Root>
        )}

        {/* 1. Pilih User */}
        <div className="space-y-1.5">
          <label className="text-xs font-semibold text-neutral-800 flex items-center justify-between">
            <span>Pilih User Akun</span>
            {isEditing && (
              <span className="text-[10px] text-neutral-400 font-normal">Akun tidak dapat diubah</span>
            )}
          </label>

          {isEditing ? (
            <div className="p-2.5 px-3 bg-neutral-100/80 border border-neutral-200 rounded-xl text-xs text-neutral-800 font-medium">
              {agent?.name} ({agent?.email})
            </div>
          ) : (
            <Select.Root
              size="2"
              value={selectedUserId}
              onValueChange={setSelectedUserId}
            >
              <Select.Trigger
                className="w-full !rounded-xl max-w-full [&_.rt-SelectTriggerInner]:min-w-0 [&_.rt-SelectTriggerInner]:truncate text-xs"
                placeholder="Pilih user akun internal..."
              />
              <Select.Content position="popper" className="w-[var(--radix-select-trigger-width)] max-h-60 shadow-lg">
                {candidateUsers.map((u) => (
                  <Select.Item
                    key={u.id}
                    value={String(u.id)}
                    disabled={u.isAlreadyAgent}
                  >
                    <div className="flex items-center gap-2 truncate">
                      <span className="font-semibold text-neutral-800">{u.name}</span>
                      <span className="text-neutral-400 text-[11px]">({u.email})</span>
                      {u.isAlreadyAgent && (
                        <span className="text-[10px] px-1.5 py-0.2 rounded bg-neutral-100 text-neutral-500 font-mono">
                          Sudah Agent
                        </span>
                      )}
                    </div>
                  </Select.Item>
                ))}
              </Select.Content>
            </Select.Root>
          )}
        </div>

        {/* 2. Specialization Category */}
        <div className="space-y-1.5 pt-2 border-t border-neutral-100">
          <label className="text-xs font-semibold text-neutral-800 flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-emerald-700" />
            <span>Kategori Spesialisasi Layanan</span>
          </label>
          <Text size="1" color="gray" className="block mb-2">
            Percakapan dari alur bot dengan kategori terkait akan otomatis dialihkan ke agen ini secara Round-Robin.
          </Text>

          <RadioGroup.Root
            value={specialization}
            onValueChange={(val) => setSpecialization(val as AgentSpecialization)}
            className="grid grid-cols-1 sm:grid-cols-3 gap-2"
          >
            {/* PRODUK */}
            <label
              className={`p-3 rounded-xl border flex flex-col gap-1 cursor-pointer transition-all ${
                specialization === "PRODUK"
                  ? "bg-emerald-50/70 border-emerald-500 ring-2 ring-emerald-500/20 shadow-2xs"
                  : "bg-white border-neutral-200 hover:bg-neutral-50"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-emerald-950">PRODUK</span>
                <RadioGroup.Item value="PRODUK" />
              </div>
              <span className="text-[10px] text-neutral-500 leading-tight">
                Teh celup, kemasan ritel & kualitas daun teh.
              </span>
            </label>

            {/* KULINER */}
            <label
              className={`p-3 rounded-xl border flex flex-col gap-1 cursor-pointer transition-all ${
                specialization === "KULINER"
                  ? "bg-amber-50/70 border-amber-500 ring-2 ring-amber-500/20 shadow-2xs"
                  : "bg-white border-neutral-200 hover:bg-neutral-50"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-amber-950">KULINER</span>
                <RadioGroup.Item value="KULINER" />
              </div>
              <span className="text-[10px] text-neutral-500 leading-tight">
                Tea House, restoran F&B, dan reservasi outlet.
              </span>
            </label>

            {/* ALL */}
            <label
              className={`p-3 rounded-xl border flex flex-col gap-1 cursor-pointer transition-all ${
                specialization === "ALL"
                  ? "bg-purple-50/70 border-purple-500 ring-2 ring-purple-500/20 shadow-2xs"
                  : "bg-white border-neutral-200 hover:bg-neutral-50"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-purple-950">SEMUA (ALL)</span>
                <RadioGroup.Item value="ALL" />
              </div>
              <span className="text-[10px] text-neutral-500 leading-tight">
                Melayani Produk & Kuliner secara fleksibel.
              </span>
            </label>
          </RadioGroup.Root>
        </div>

        {/* 3. Office Hours & Schedule Mode */}
        <div className="space-y-3 pt-2 border-t border-neutral-100">
          <div className="flex items-center justify-between">
            <label className="text-xs font-semibold text-neutral-800 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-emerald-700" />
              <span>Jam Kerja Agen</span>
            </label>

            <div className="flex items-center gap-2">
              <span className="text-[11px] text-neutral-500">
                {useCustomHours ? "Jadwal Khusus Agen" : "Mengikuti Jam Umum"}
              </span>
              <Switch
                size="1"
                checked={useCustomHours}
                onCheckedChange={setUseCustomHours}
                color="green"
                className="cursor-pointer"
              />
            </div>
          </div>

          {!useCustomHours ? (
            <div className="p-3 bg-neutral-50/80 border border-neutral-200 rounded-xl text-xs text-neutral-600 leading-relaxed">
              Agen ini akan otomatis aktif dan menerima giliran chat mengikuti <strong>General Office Hours</strong> Customer Care Tong Tji.
            </div>
          ) : (
            <div className="border border-neutral-200 rounded-xl overflow-hidden bg-neutral-50/40 divide-y divide-neutral-200/70 text-xs">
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
                    className={`p-2 px-3 flex items-center justify-between gap-3 transition-colors ${
                      item.enabled ? "bg-white" : "bg-neutral-50/80 text-neutral-400"
                    }`}
                  >
                    <div className="flex items-center gap-2 w-24 shrink-0">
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
                      <div className="flex items-center gap-1.5">
                        <input
                          type="time"
                          value={item.start}
                          onChange={(e) => handleTimeChange(day, "start", e.target.value)}
                          className="px-2 py-0.5 bg-white border border-neutral-200 rounded-lg text-xs font-mono text-neutral-800"
                        />
                        <span className="text-neutral-400 text-xs">-</span>
                        <input
                          type="time"
                          value={item.end}
                          onChange={(e) => handleTimeChange(day, "end", e.target.value)}
                          className="px-2 py-0.5 bg-white border border-neutral-200 rounded-lg text-xs font-mono text-neutral-800"
                        />
                      </div>
                    ) : (
                      <span className="text-[10px] text-neutral-400 italic">Libur</span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </AppDialog>
  );
}

