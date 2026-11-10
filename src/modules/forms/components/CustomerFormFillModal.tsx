"use client";

import { useState, useEffect } from "react";
import {
  FileText,
  Upload,
  X,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Paperclip,
  ExternalLink,
  Download,
  Eye,
} from "lucide-react";
import { getFormTemplateByIdAction } from "@/modules/forms/actions";
import {
  submitCustomerFormAction,
  getCustomerFormSubmissionAction,
} from "@/modules/tickets/actions";
import type { FormTemplateDTO, FormFieldDefinition } from "@/modules/forms/types";
import type { TicketDTO } from "@/modules/tickets/types";

interface CustomerFormFillModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  templateId: string;
  sessionToken: string;
  onSuccess?: (ticket: TicketDTO) => void;
  mode?: "fill" | "view";
  ticketId?: string;
}

interface UploadedFileState {
  fieldName: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  s3Key: string;
}

const TICKET_STATUS_LABELS: Record<string, { label: string; className: string }> = {
  NEW: { label: "Menunggu Tindak Lanjut", className: "bg-blue-50 text-blue-700 border-blue-200" },
  IN_PROGRESS: { label: "Sedang Diproses", className: "bg-amber-50 text-amber-700 border-amber-200" },
  ESCALATED: { label: "Dalam Investigasi", className: "bg-purple-50 text-purple-700 border-purple-200" },
  RESOLVED: { label: "Selesai", className: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  CLOSED: { label: "Ditutup", className: "bg-gray-50 text-gray-700 border-gray-200" },
};

export function CustomerFormFillModal({
  open,
  onOpenChange,
  templateId,
  sessionToken,
  onSuccess,
  mode = "fill",
  ticketId,
}: CustomerFormFillModalProps) {
  const isViewMode = mode === "view";
  const [template, setTemplate] = useState<FormTemplateDTO | null>(null);
  const [formData, setFormData] = useState<Record<string, unknown>>({});
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFileState[]>([]);
  const [uploadingField, setUploadingField] = useState<string | null>(null);

  const [isLoadingTemplate, setIsLoadingTemplate] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);
  const [createdTicket, setCreatedTicket] = useState<TicketDTO | null>(null);

  useEffect(() => {
    if (!open || !templateId) return;

    let ignore = false;
    const timer = setTimeout(() => {
      setIsLoadingTemplate(true);
      setErrorMessage(null);
      setIsSuccess(false);
      setCreatedTicket(null);
      setFormData({});
      setUploadedFiles([]);

      if (isViewMode) {
        // Fetch submitted form and ticket details
        getCustomerFormSubmissionAction({
          sessionToken,
          templateId,
          ticketId,
        })
          .then((res) => {
            if (!ignore && res.success && res.data) {
              setTemplate(res.data.template);
              setCreatedTicket(res.data.ticket);
              setFormData((res.data.ticket.formData as Record<string, unknown>) || {});
            } else if (!ignore) {
              setErrorMessage(res.message || "Gagal memuat rincian data formulir.");
            }
          })
          .catch(() => {
            if (!ignore) setErrorMessage("Gagal memuat rincian data formulir.");
          })
          .finally(() => {
            if (!ignore) setIsLoadingTemplate(false);
          });
      } else {
        // Fetch empty template for filling
        getFormTemplateByIdAction(templateId, sessionToken)
          .then((res) => {
            if (!ignore && res.success && res.data) {
              setTemplate(res.data);
              // Initialize default form fields
              const initial: Record<string, unknown> = {};
              res.data.fields.forEach((f) => {
                if (f.type === "CHECKBOX") initial[f.name] = [];
                else initial[f.name] = "";
              });
              setFormData(initial);
            } else if (!ignore) {
              setErrorMessage(res.message || "Gagal memuat formulir.");
            }
          })
          .catch(() => {
            if (!ignore) setErrorMessage("Gagal memuat formulir. Silakan coba lagi.");
          })
          .finally(() => {
            if (!ignore) setIsLoadingTemplate(false);
          });
      }
    }, 0);

    return () => {
      ignore = true;
      clearTimeout(timer);
    };
  }, [open, templateId, sessionToken, isViewMode, ticketId]);

  if (!open) return null;

  const handleInputChange = (fieldName: string, value: unknown) => {
    setFormData((prev) => ({ ...prev, [fieldName]: value }));
  };

  const handleCheckboxToggle = (fieldName: string, optionValue: string) => {
    const current = (formData[fieldName] as string[]) || [];
    const exists = current.includes(optionValue);
    const updated = exists
      ? current.filter((item) => item !== optionValue)
      : [...current, optionValue];
    handleInputChange(fieldName, updated);
  };

  const handleFileUpload = async (
    field: FormFieldDefinition,
    file: File
  ) => {
    const maxSize = (field.maxSizeMb || 10) * 1024 * 1024;
    if (file.size > maxSize) {
      setErrorMessage(`Ukuran file melebihi batas maksimal ${field.maxSizeMb || 10} MB.`);
      return;
    }

    setUploadingField(field.name);
    setErrorMessage(null);

    try {
      const data = new FormData();
      data.append("file", file);
      data.append("token", sessionToken);

      const res = await fetch("/api/conversations/upload", {
        method: "POST",
        headers: {
          "x-session-token": sessionToken,
        },
        body: data,
      });

      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.error || "Gagal mengunggah file. Silakan coba lagi.");
      }

      const s3Key: string | undefined = json.data?.key;
      if (!json.success || !s3Key) {
        throw new Error(json.error || "Gagal mengunggah file. Silakan coba lagi.");
      }

      setUploadedFiles((prev) => [
        ...prev.filter((f) => f.fieldName !== field.name),
        {
          fieldName: field.name,
          fileName: file.name,
          fileSize: file.size,
          mimeType: file.type || "application/octet-stream",
          s3Key,
        },
      ]);
      handleInputChange(field.name, file.name);
    } catch (err) {
      const e = err as Error;
      setErrorMessage(e.message || "Gagal mengunggah file.");
    } finally {
      setUploadingField(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!template) return;
    setErrorMessage(null);

    // Validate mandatory fields
    for (const field of template.fields) {
      if (field.required) {
        const val = formData[field.name];
        if (
          val === undefined ||
          val === null ||
          val === "" ||
          (Array.isArray(val) && val.length === 0)
        ) {
          setErrorMessage(`Kolom "${field.label}" wajib diisi.`);
          return;
        }
      }
    }

    setIsSubmitting(true);
    try {
      const res = await submitCustomerFormAction({
        sessionToken,
        templateId: template.id,
        formData,
        attachments: uploadedFiles.map((f) => ({
          fileName: f.fileName,
          fileSize: f.fileSize,
          mimeType: f.mimeType,
          s3Key: f.s3Key,
        })),
      });

      if (res.success && res.data) {
        setIsSuccess(true);
        setCreatedTicket(res.data);
        onSuccess?.(res.data);
      } else {
        setErrorMessage(res.message || "Gagal mengirimkan formulir.");
      }
    } catch {
      setErrorMessage("Terjadi kesalahan saat mengirim formulir. Silakan coba lagi.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const statusBadge = createdTicket?.status
    ? TICKET_STATUS_LABELS[createdTicket.status] || {
        label: createdTicket.status,
        className: "bg-gray-100 text-gray-700 border-gray-200",
      }
    : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="p-4 border-b border-gray-100 flex items-center justify-between bg-emerald-50/50">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shadow-2xs shrink-0">
              {isViewMode ? <Eye className="w-4 h-4" /> : <FileText className="w-4 h-4" />}
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-gray-900 leading-tight truncate">
                {isViewMode ? "Rincian Data Pengaduan" : template?.title || "Formulir Pengaduan"}
              </h2>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span className="text-[11px] text-emerald-800 font-medium">
                  Tong Tji Customer Care
                </span>
                {createdTicket && (
                  <>
                    <span className="text-gray-300 text-[10px]">•</span>
                    <span className="font-mono text-[11px] font-semibold text-gray-700">
                      #{createdTicket.ticketNumber}
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="p-1 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-100 cursor-pointer shrink-0 ml-2"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4 text-xs">
          {isLoadingTemplate ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-gray-400">
              <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
              <span>Memuat data...</span>
            </div>
          ) : isSuccess && createdTicket ? (
            /* Success State (after filling) */
            <div className="py-8 flex flex-col items-center text-center space-y-3">
              <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <h3 className="text-base font-bold text-gray-900">
                Formulir Berhasil Terkirim!
              </h3>
              <p className="text-gray-600 max-w-xs leading-relaxed text-xs">
                Terima kasih atas informasi yang Anda berikan. Laporan Anda telah dicatat dengan nomor tiket:
              </p>
              <div className="p-2.5 px-4 bg-emerald-50 border border-emerald-200 rounded-xl font-mono font-bold text-emerald-800 text-sm">
                #{createdTicket.ticketNumber}
              </div>
              <p className="text-gray-400 text-[11px]">
                Tim Customer Care kami akan segera meninjau dan menindaklanjuti keluhan Anda.
              </p>
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                className="mt-3 px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-semibold shadow-xs transition-colors cursor-pointer"
              >
                Tutup & Kembali ke Chat
              </button>
            </div>
          ) : isViewMode ? (
            /* Read-Only View Mode */
            <div className="space-y-4">
              {/* Ticket Status Summary Card */}
              {createdTicket && (
                <div className="p-3.5 bg-emerald-50/60 border border-emerald-100 rounded-xl flex items-center justify-between gap-2">
                  <div>
                    <span className="text-[10px] text-gray-500 uppercase tracking-wider font-semibold block">
                      Nomor Tiket
                    </span>
                    <span className="font-mono font-bold text-sm text-emerald-950">
                      #{createdTicket.ticketNumber}
                    </span>
                  </div>
                  {statusBadge && (
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold border ${statusBadge.className}`}
                    >
                      {statusBadge.label}
                    </span>
                  )}
                </div>
              )}

              {template?.description && (
                <div className="p-3 bg-gray-50 border border-gray-200/80 rounded-xl text-gray-600 text-xs leading-relaxed">
                  {template.description}
                </div>
              )}

              {errorMessage && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {template?.fields.map((field) => {
                const rawVal = formData[field.name];
                return (
                  <div key={field.id} className="space-y-1.5">
                    <span className="font-semibold text-gray-700 block text-xs">
                      {field.label}
                    </span>

                    {field.type === "CHECKBOX" ? (
                      <div className="flex flex-wrap gap-1.5">
                        {Array.isArray(rawVal) && rawVal.length > 0 ? (
                          rawVal.map((item, idx) => (
                            <span
                              key={idx}
                              className="px-2.5 py-1 bg-emerald-50 text-emerald-800 border border-emerald-200 rounded-lg text-xs font-medium"
                            >
                              {String(item)}
                            </span>
                          ))
                        ) : (
                          <span className="text-gray-400 italic text-xs">-</span>
                        )}
                      </div>
                    ) : field.type === "FILE" ? (
                      <div className="space-y-2">
                        {createdTicket?.attachments && createdTicket.attachments.length > 0 ? (
                          createdTicket.attachments.map((att) => (
                            <div
                              key={att.id}
                              className="p-2.5 bg-gray-50 border border-gray-200 rounded-xl flex items-center justify-between gap-2"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <Paperclip className="w-4 h-4 text-emerald-600 shrink-0" />
                                <span className="text-xs text-gray-800 font-medium truncate">
                                  {att.fileName}
                                </span>
                              </div>
                              {att.downloadUrl && (
                                <a
                                  href={att.downloadUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 shrink-0 hover:underline"
                                >
                                  <span>Lihat</span>
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              )}
                            </div>
                          ))
                        ) : rawVal ? (
                          <div className="p-2.5 bg-gray-50 border border-gray-200 rounded-xl flex items-center gap-2">
                            <Paperclip className="w-4 h-4 text-emerald-600 shrink-0" />
                            <span className="text-xs text-gray-800 font-medium truncate">
                              {String(rawVal)}
                            </span>
                          </div>
                        ) : (
                          <span className="text-gray-400 italic text-xs">
                            Tidak ada lampiran berkas
                          </span>
                        )}
                      </div>
                    ) : (
                      <div className="p-2.5 bg-gray-50 border border-gray-200/80 rounded-xl text-gray-800 text-xs font-medium whitespace-pre-wrap">
                        {rawVal !== undefined && rawVal !== null && String(rawVal).trim() !== ""
                          ? String(rawVal)
                          : "-"}
                      </div>
                    )}
                  </div>
                );
              })}

              <div className="pt-3 border-t border-gray-100 flex items-center justify-end">
                <button
                  type="button"
                  onClick={() => onOpenChange(false)}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-semibold shadow-xs transition-colors cursor-pointer"
                >
                  Tutup
                </button>
              </div>
            </div>
          ) : (
            /* Interactive Form Fields (Fill Mode) */
            <form onSubmit={handleSubmit} className="space-y-4">
              {template?.description && (
                <div className="p-3 bg-gray-50 border border-gray-200/80 rounded-xl text-gray-600 text-xs leading-relaxed">
                  {template.description}
                </div>
              )}

              {errorMessage && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-red-700 text-xs flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {template?.fields.map((field) => (
                <div key={field.id} className="space-y-1.5">
                  <label className="font-semibold text-gray-800 block text-xs">
                    {field.label}
                    {field.required && (
                      <span className="text-red-500 ml-1">*</span>
                    )}
                  </label>

                  {field.type === "TEXT" && (
                    <input
                      type="text"
                      placeholder={field.placeholder || "Masukkan jawaban Anda"}
                      value={(formData[field.name] as string) || ""}
                      onChange={(e) => handleInputChange(field.name, e.target.value)}
                      className="w-full px-3 py-2 border border-gray-200 rounded-xl focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 focus:outline-none transition-all text-xs"
                      required={field.required}
                    />
                  )}

                  {field.type === "TEXTAREA" && (
                    <textarea
                      placeholder={field.placeholder || "Jelaskan secara rinci..."}
                      value={(formData[field.name] as string) || ""}
                      onChange={(e) => handleInputChange(field.name, e.target.value)}
                      rows={3}
                      className="w-full px-3 py-2 border border-gray-200 rounded-xl focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 focus:outline-none transition-all text-xs resize-none"
                      required={field.required}
                    />
                  )}

                  {field.type === "NUMBER" && (
                    <input
                      type="number"
                      placeholder={field.placeholder || "0"}
                      value={(formData[field.name] as string) || ""}
                      onChange={(e) => handleInputChange(field.name, e.target.value)}
                      className="w-full px-3 py-2 border border-gray-200 rounded-xl focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 focus:outline-none transition-all text-xs"
                      required={field.required}
                    />
                  )}

                  {field.type === "DATE" && (
                    <input
                      type="date"
                      value={(formData[field.name] as string) || ""}
                      onChange={(e) => handleInputChange(field.name, e.target.value)}
                      className="w-full px-3 py-2 border border-gray-200 rounded-xl focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 focus:outline-none transition-all text-xs"
                      required={field.required}
                    />
                  )}

                  {field.type === "SELECT" && (
                    <select
                      value={(formData[field.name] as string) || ""}
                      onChange={(e) => handleInputChange(field.name, e.target.value)}
                      className="w-full px-3 py-2 border border-gray-200 rounded-xl focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 focus:outline-none transition-all text-xs bg-white"
                      required={field.required}
                    >
                      <option value="">-- Pilih opsi --</option>
                      {field.options?.map((opt, i) => (
                        <option key={i} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  )}

                  {field.type === "RADIO" && (
                    <div className="space-y-2 pt-1">
                      {field.options?.map((opt, i) => (
                        <label
                          key={i}
                          className="flex items-center gap-2.5 cursor-pointer text-gray-700"
                        >
                          <input
                            type="radio"
                            name={field.name}
                            value={opt}
                            checked={formData[field.name] === opt}
                            onChange={(e) => handleInputChange(field.name, e.target.value)}
                            className="text-emerald-600 focus:ring-emerald-500 w-4 h-4 cursor-pointer"
                            required={field.required}
                          />
                          <span className="text-xs">{opt}</span>
                        </label>
                      ))}
                    </div>
                  )}

                  {field.type === "CHECKBOX" && (
                    <div className="space-y-2 pt-1">
                      {field.options?.map((opt, i) => {
                        const checked = ((formData[field.name] as string[]) || []).includes(opt);
                        return (
                          <label
                            key={i}
                            className="flex items-center gap-2.5 cursor-pointer text-gray-700"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => handleCheckboxToggle(field.name, opt)}
                              className="rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4 cursor-pointer"
                            />
                            <span className="text-xs">{opt}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}

                  {field.type === "FILE" && (
                    <div className="space-y-2">
                      {uploadedFiles.find((f) => f.fieldName === field.name) ? (
                        <div className="p-2.5 border border-emerald-200 bg-emerald-50/50 rounded-xl flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Paperclip className="w-4 h-4 text-emerald-600" />
                            <span className="font-medium text-emerald-900 text-xs">
                              {uploadedFiles.find((f) => f.fieldName === field.name)?.fileName}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setUploadedFiles((prev) => prev.filter((f) => f.fieldName !== field.name));
                              handleInputChange(field.name, "");
                            }}
                            className="text-gray-400 hover:text-red-500"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <label className="border-2 border-dashed border-gray-200 hover:border-emerald-500/50 rounded-xl p-3 flex flex-col items-center justify-center gap-1.5 cursor-pointer hover:bg-gray-50/50 transition-colors">
                          {uploadingField === field.name ? (
                            <Loader2 className="w-5 h-5 text-emerald-600 animate-spin" />
                          ) : (
                            <Upload className="w-5 h-5 text-gray-400" />
                          )}
                          <span className="text-xs text-gray-600 font-medium">
                            {uploadingField === field.name ? "Mengunggah berkas..." : "Pilih berkas untuk diunggah"}
                          </span>
                          <span className="text-[10px] text-gray-400">
                            Maksimal {field.maxSizeMb || 10} MB (Foto/PDF)
                          </span>
                          <input
                            type="file"
                            className="hidden"
                            accept={field.accept || "image/*,application/pdf"}
                            disabled={uploadingField === field.name}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) void handleFileUpload(field, file);
                              e.target.value = "";
                            }}
                          />
                        </label>
                      )}
                    </div>
                  )}

                  {field.helperText && (
                    <span className="text-[11px] text-gray-500 block italic">
                      {field.helperText}
                    </span>
                  )}
                </div>
              ))}

              {/* Submit Buttons */}
              <div className="pt-3 border-t border-gray-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => onOpenChange(false)}
                  className="px-4 py-2 border border-gray-300 rounded-xl font-medium text-gray-700 hover:bg-gray-50 transition-colors cursor-pointer"
                  disabled={isSubmitting}
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-semibold shadow-xs transition-colors flex items-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Mengirimkan...</span>
                    </>
                  ) : (
                    <span>Kirim Formulir</span>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
