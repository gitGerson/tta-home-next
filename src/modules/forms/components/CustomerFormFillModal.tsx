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
} from "lucide-react";
import { getFormTemplateByIdAction } from "@/modules/forms/actions";
import { submitCustomerFormAction } from "@/modules/tickets/actions";
import type { FormTemplateDTO, FormFieldDefinition } from "@/modules/forms/types";
import type { TicketDTO } from "@/modules/tickets/types";

interface CustomerFormFillModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  templateId: string;
  sessionToken: string;
  onSuccess: (ticket: TicketDTO) => void;
}

interface UploadedFileState {
  fieldName: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  s3Key: string;
}

export function CustomerFormFillModal({
  open,
  onOpenChange,
  templateId,
  sessionToken,
  onSuccess,
}: CustomerFormFillModalProps) {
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
    }, 0);

    return () => {
      ignore = true;
      clearTimeout(timer);
    };
  }, [open, templateId]);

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

      if (!res.ok) {
        throw new Error("Gagal mengunggah file. Silakan coba lagi.");
      }

      const json = await res.json();
      const s3Key =
        json.data?.key ||
        json.data?.s3Key ||
        json.key ||
        json.s3Key ||
        json.data?.url ||
        `conversations/evidence/${Date.now()}_${file.name}`;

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
        onSuccess(res.data);
      } else {
        setErrorMessage(res.message || "Gagal mengirimkan formulir.");
      }
    } catch {
      setErrorMessage("Terjadi kesalahan saat mengirim formulir. Silakan coba lagi.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="p-4 border-b border-gray-100 flex items-center justify-between bg-emerald-50/50">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shadow-2xs">
              <FileText className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-gray-900 leading-tight">
                {template?.title || "Formulir Pengaduan"}
              </h2>
              <span className="text-[11px] text-emerald-800 font-medium">
                Tong Tji Customer Care
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="p-1 text-gray-400 hover:text-gray-600 rounded-lg hover:bg-gray-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 overflow-y-auto flex-1 space-y-4 text-xs">
          {isLoadingTemplate ? (
            <div className="py-12 flex flex-col items-center justify-center gap-2 text-gray-400">
              <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
              <span>Memuat formulir...</span>
            </div>
          ) : isSuccess && createdTicket ? (
            /* Success State */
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
          ) : (
            /* Interactive Form Fields */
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
                      className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-xs text-gray-900 focus:outline-hidden focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                      placeholder={field.placeholder || `Masukkan ${field.label.toLowerCase()}...`}
                      value={String(formData[field.name] || "")}
                      onChange={(e) => handleInputChange(field.name, e.target.value)}
                    />
                  )}

                  {field.type === "TEXTAREA" && (
                    <textarea
                      rows={3}
                      className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-xs text-gray-900 focus:outline-hidden focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                      placeholder={field.placeholder || `Jelaskan secara lengkap...`}
                      value={String(formData[field.name] || "")}
                      onChange={(e) => handleInputChange(field.name, e.target.value)}
                    />
                  )}

                  {field.type === "NUMBER" && (
                    <input
                      type="number"
                      className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-xs text-gray-900 focus:outline-hidden focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                      placeholder={field.placeholder || "0"}
                      value={String(formData[field.name] || "")}
                      onChange={(e) => handleInputChange(field.name, e.target.value)}
                    />
                  )}

                  {field.type === "DATE" && (
                    <input
                      type="date"
                      className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-xs text-gray-900 focus:outline-hidden focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                      value={String(formData[field.name] || "")}
                      onChange={(e) => handleInputChange(field.name, e.target.value)}
                    />
                  )}

                  {field.type === "SELECT" && (
                    <select
                      className="w-full px-3 py-2 bg-white border border-gray-300 rounded-lg text-xs text-gray-900 focus:outline-hidden focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500"
                      value={String(formData[field.name] || "")}
                      onChange={(e) => handleInputChange(field.name, e.target.value)}
                    >
                      <option value="">Pilih opsi...</option>
                      {(field.options || []).map((opt, i) => (
                        <option key={i} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  )}

                  {field.type === "RADIO" && (
                    <div className="space-y-1.5 pt-0.5">
                      {(field.options || []).map((opt, i) => (
                        <label
                          key={i}
                          className="flex items-center gap-2 cursor-pointer text-gray-700 select-none"
                        >
                          <input
                            type="radio"
                            name={field.name}
                            value={opt}
                            checked={formData[field.name] === opt}
                            onChange={() => handleInputChange(field.name, opt)}
                            className="text-emerald-600 focus:ring-emerald-500"
                          />
                          <span>{opt}</span>
                        </label>
                      ))}
                    </div>
                  )}

                  {field.type === "CHECKBOX" && (
                    <div className="space-y-1.5 pt-0.5">
                      {(field.options || []).map((opt, i) => {
                        const checked = ((formData[field.name] as string[]) || []).includes(opt);
                        return (
                          <label
                            key={i}
                            className="flex items-center gap-2 cursor-pointer text-gray-700 select-none"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => handleCheckboxToggle(field.name, opt)}
                              className="rounded text-emerald-600 focus:ring-emerald-500"
                            />
                            <span>{opt}</span>
                          </label>
                        );
                      })}
                    </div>
                  )}

                  {field.type === "FILE" && (
                    <div className="border border-dashed border-gray-300 rounded-xl p-3 bg-gray-50/50 hover:bg-gray-50 transition-colors">
                      {uploadedFiles.find((f) => f.fieldName === field.name) ? (
                        <div className="flex items-center justify-between p-2 bg-white rounded-lg border border-emerald-200">
                          <div className="flex items-center gap-2 truncate">
                            <Paperclip className="w-4 h-4 text-emerald-600 shrink-0" />
                            <span className="font-medium text-emerald-900 truncate">
                              {uploadedFiles.find((f) => f.fieldName === field.name)?.fileName}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setUploadedFiles((prev) => prev.filter((f) => f.fieldName !== field.name));
                              handleInputChange(field.name, "");
                            }}
                            className="text-gray-400 hover:text-red-500 ml-2"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <label className="flex flex-col items-center justify-center gap-1 cursor-pointer py-2">
                          {uploadingField === field.name ? (
                            <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
                          ) : (
                            <Upload className="w-5 h-5 text-gray-400" />
                          )}
                          <span className="font-semibold text-gray-700 text-[11px]">
                            {uploadingField === field.name ? "Mengunggah..." : "Pilih atau Seret Foto/File"}
                          </span>
                          <span className="text-[10px] text-gray-400">
                            {field.accept || "Foto atau dokumen"} &bull; Maks. {field.maxSizeMb || 10} MB
                          </span>
                          <input
                            type="file"
                            accept={field.accept}
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) void handleFileUpload(field, f);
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

