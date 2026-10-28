"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Dialog,
  Flex,
  Text,
  Button,
  Select,
  TextArea,
  Badge,
  Callout,
} from "@radix-ui/themes";
import {
  Send,
  Building2,
  UserCheck,
  AlertCircle,
  Loader2,
  FileCheck2,
  Info,
} from "lucide-react";
import type { HomeDepartment, HomePicItem } from "@/integrations/home/types";
import {
  fetchDepartmentPicsAction,
  escalateTicketToHomeAction,
} from "../actions";
import type { WorkOrderDTO } from "../types";

interface EscalateToHomeModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  ticket: {
    id: string;
    ticketNumber: string;
    category: string;
    title: string;
    customerName?: string;
  };
  onSuccess: (workOrder: WorkOrderDTO) => void;
}

const DEPARTMENTS: Array<{
  key: HomeDepartment;
  label: string;
  desc: string;
  badgeColor: "amber" | "blue" | "purple";
}> = [
  {
    key: "PRODUKSI",
    label: "Produksi (Pabrik / QA)",
    desc: "Kualitas teh, kemasan rusak, batch produksi, cacat fisik produk",
    badgeColor: "amber",
  },
  {
    key: "MARKETING",
    label: "Marketing (Brand / Retail)",
    desc: "Pelayanan Tea House, promosi/voucher, keluhan gerai/outlet",
    badgeColor: "blue",
  },
  {
    key: "AUDIT",
    label: "Audit (Compliance)",
    desc: "SOP layanan, investigasi khusus, pelanggaran standar operasional",
    badgeColor: "purple",
  },
];

export function EscalateToHomeModal({
  open,
  onOpenChange,
  ticket,
  onSuccess,
}: EscalateToHomeModalProps) {
  const initialDept: HomeDepartment =
    ticket.category.toUpperCase().includes("KULINER")
      ? "MARKETING"
      : "PRODUKSI";

  const [department, setDepartment] = useState<HomeDepartment>(initialDept);
  const [pics, setPics] = useState<HomePicItem[]>([]);
  const [isLoadingPics, setIsLoadingPics] = useState(false);
  const [selectedPicId, setSelectedPicId] = useState<string>("");
  const [notes, setNotes] = useState<string>("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadPics = useCallback(async (dept: HomeDepartment) => {
    setIsLoadingPics(true);
    setSelectedPicId("");
    setError(null);
    try {
      const res = await fetchDepartmentPicsAction(dept);
      if (res.success && res.data) {
        setPics(res.data);
        if (res.data.length > 0) {
          setSelectedPicId(res.data[0].id);
        }
      } else {
        setError(res.message || "Gagal memuat PIC dari HOME.");
        setPics([]);
      }
    } finally {
      setIsLoadingPics(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      void loadPics(department);
    }
  }, [open, department, loadPics]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPicId) {
      setError("Pilihan PIC (Person In Charge) aktif wajib ditentukan.");
      return;
    }

    const selectedPic = pics.find((p) => p.id === selectedPicId);
    if (!selectedPic) {
      setError("PIC yang dipilih tidak valid.");
      return;
    }

    setIsSubmitting(true);
    setError(null);

    try {
      const res = await escalateTicketToHomeAction({
        ticketId: ticket.id,
        department,
        picId: selectedPic.id,
        picName: selectedPic.name,
        picEmail: selectedPic.email,
        notes: notes.trim() || undefined,
      });

      if (res.success && res.data) {
        onSuccess(res.data);
        onOpenChange(false);
      } else {
        setError(res.message || "Gagal melakukan eskalasi ke HOME.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan sistem.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Content maxWidth="520px" className="!rounded-2xl !p-6 shadow-2xl">
        <Dialog.Title className="text-base font-bold text-neutral-900 flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
            <Building2 size={18} />
          </div>
          <span>Eskalasi Tiket ke Sistem HOME</span>
        </Dialog.Title>

        <Dialog.Description className="text-xs text-neutral-500 mt-1">
          Kirimkan komplain tiket ini sebagai Work Order resmi ke departemen operasional internal HOME.
        </Dialog.Description>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {/* Ticket Header Summary Card */}
          <div className="p-3 bg-neutral-50 border border-neutral-200/80 rounded-xl space-y-1 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-mono font-bold text-neutral-900">
                {ticket.ticketNumber}
              </span>
              <Badge color="jade" variant="soft" className="!text-[10px]">
                {ticket.category}
              </Badge>
            </div>
            <p className="font-medium text-neutral-700 truncate">{ticket.title}</p>
            {ticket.customerName && (
              <span className="text-[11px] text-neutral-400 block">
                Pelanggan: <strong className="text-neutral-600">{ticket.customerName}</strong>
              </span>
            )}
          </div>

          {/* Error Callout */}
          {error && (
            <Callout.Root color="red" size="1" className="!rounded-xl">
              <Callout.Icon>
                <AlertCircle size={14} />
              </Callout.Icon>
              <Callout.Text className="text-xs">{error}</Callout.Text>
            </Callout.Root>
          )}

          {/* 1. Receiving Department Selection */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-neutral-800 flex items-center gap-1.5">
              <span>Departemen Penerima Work Order</span>
              <span className="text-red-500">*</span>
            </label>
            <div className="grid grid-cols-3 gap-2">
              {DEPARTMENTS.map((dept) => {
                const isSelected = department === dept.key;
                return (
                  <button
                    key={dept.key}
                    type="button"
                    onClick={() => setDepartment(dept.key)}
                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                      isSelected
                        ? "border-purple-600 bg-purple-50/80 text-purple-950 ring-2 ring-purple-500/20"
                        : "border-neutral-200 bg-white hover:bg-neutral-50 text-neutral-700"
                    }`}
                  >
                    <span className="font-bold text-xs">{dept.key}</span>
                    <span className="text-[10px] text-neutral-400 leading-tight mt-1 line-clamp-2">
                      {dept.desc}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Mandatory PIC Selection */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-semibold text-neutral-800 flex items-center gap-1.5">
                <UserCheck size={13} className="text-purple-600" />
                <span>Pilih PIC Aktif (Mandatory)</span>
                <span className="text-red-500">*</span>
              </label>
              {isLoadingPics && (
                <span className="text-[10px] text-neutral-400 flex items-center gap-1">
                  <Loader2 size={11} className="animate-spin" />
                  Memuat PIC...
                </span>
              )}
            </div>

            <Select.Root
              size="2"
              value={selectedPicId}
              onValueChange={setSelectedPicId}
              disabled={isLoadingPics || isSubmitting}
            >
              <Select.Trigger
                placeholder="-- Pilih PIC Departemen --"
                className="w-full !rounded-xl !h-10 text-xs"
              />
              <Select.Content position="popper" className="w-[var(--radix-select-trigger-width)] max-h-56 shadow-xl">
                {pics.map((p) => (
                  <Select.Item key={p.id} value={p.id}>
                    <div className="py-0.5">
                      <div className="font-semibold text-neutral-900">{p.name}</div>
                      <div className="text-[10px] text-neutral-400">
                        {p.position || p.email || p.department}
                      </div>
                    </div>
                  </Select.Item>
                ))}
              </Select.Content>
            </Select.Root>
          </div>

          {/* 3. Escalation Notes */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-neutral-800">
              Catatan Instruksi Investigasi (Opsional)
            </label>
            <TextArea
              rows={3}
              placeholder="Tambahkan catatan khusus untuk PIC investigasi (contoh: Mohon uji lab batch teh botol no. batch 20261025)..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="text-xs !rounded-xl"
              disabled={isSubmitting}
            />
          </div>

          {/* Context Notice */}
          <div className="p-3 bg-purple-50/70 border border-purple-200/80 rounded-xl flex items-start gap-2 text-purple-900">
            <Info size={14} className="shrink-0 text-purple-600 mt-0.5" />
            <p className="text-[11px] leading-relaxed text-purple-800">
              Sistem akan otomatis mengirimkan rincian keluhan, jawaban formulir pelanggan, tautan bukti foto/video, serta identitas Anda sebagai agen ke sistem HOME. Status tiket akan bertransisi ke <strong>ESCALATED</strong>.
            </p>
          </div>

          {/* Dialog Actions */}
          <Flex gap="2" justify="end" className="pt-2">
            <Button
              type="button"
              variant="soft"
              color="gray"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
              className="cursor-pointer !rounded-xl"
            >
              Batal
            </Button>
            <Button
              type="submit"
              color="purple"
              disabled={!selectedPicId || isLoadingPics || isSubmitting}
              className="cursor-pointer !rounded-xl font-semibold gap-1.5"
            >
              {isSubmitting ? (
                <>
                  <Loader2 size={13} className="animate-spin" />
                  <span>Mengirimkan ke HOME...</span>
                </>
              ) : (
                <>
                  <Send size={13} />
                  <span>Kirim Eskalasi ke HOME</span>
                </>
              )}
            </Button>
          </Flex>
        </form>
      </Dialog.Content>
    </Dialog.Root>
  );
}

