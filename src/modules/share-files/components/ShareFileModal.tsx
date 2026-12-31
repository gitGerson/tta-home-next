"use client";

import { useEffect, useRef, useState } from "react";
import { Box, Button, Callout, Flex, Text } from "@radix-ui/themes";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Dices,
  FileUp,
  Loader2,
} from "lucide-react";
import { AppDialog } from "@/components/overlays/AppDialog";
import { FormGroup, FormInput, FormSwitch } from "@/components/form";
import { checkShareFileSlugAction } from "../actions";
import type { ShareFileDTO } from "../types";

interface ShareFileModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingFile: ShareFileDTO | null;
  onSaved: (item: ShareFileDTO, isNew: boolean) => void;
}

function generateRandomSlug(length = 6): string {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  let result = "";
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ShareFileModal({
  open,
  onOpenChange,
  editingFile,
  onSaved,
}: ShareFileModalProps) {
  const isEdit = Boolean(editingFile);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isActive, setIsActive] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [slugStatus, setSlugStatus] = useState<{
    checking: boolean;
    available: boolean | null;
    message: string;
  }>({ checking: false, available: null, message: "" });

  const [prevOpen, setPrevOpen] = useState(open);
  const [prevFile, setPrevFile] = useState(editingFile);
  if (open !== prevOpen || editingFile !== prevFile) {
    setPrevOpen(open);
    setPrevFile(editingFile);
    if (open) {
      setError(null);
      setSelectedFile(null);
      setSlugStatus({ checking: false, available: null, message: "" });
      if (editingFile) {
        setName(editingFile.name);
        setSlug(editingFile.slug);
        setIsActive(editingFile.isActive);
      } else {
        setName("");
        setSlug("");
        setIsActive(true);
      }
    }
  }

  const normalizedSlug = slug.trim().toLowerCase();
  const slugChanged = Boolean(
    editingFile && normalizedSlug && normalizedSlug !== editingFile.slug
  );

  useEffect(() => {
    if (!open || !normalizedSlug) return;
    if (editingFile && normalizedSlug === editingFile.slug) return;

    let cancelled = false;
    const timer = setTimeout(async () => {
      setSlugStatus({ checking: true, available: null, message: "Checking..." });
      const res = await checkShareFileSlugAction(normalizedSlug, editingFile?.id);
      if (cancelled) return;
      if (res.success) {
        setSlugStatus({
          checking: false,
          available: res.data.available,
          message: res.data.message,
        });
      } else {
        setSlugStatus({ checking: false, available: null, message: "" });
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [open, normalizedSlug, editingFile]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    if (!isEdit && !selectedFile) {
      setError("Please select a file to upload.");
      return;
    }

    setError(null);
    setSubmitting(true);

    try {
      const formData = new FormData();
      if (isEdit && editingFile) formData.append("id", String(editingFile.id));
      formData.append("name", name.trim());
      formData.append("slug", normalizedSlug);
      formData.append("isActive", String(isActive));
      if (selectedFile) formData.append("file", selectedFile);

      const res = await fetch("/api/share-files", {
        method: isEdit ? "PATCH" : "POST",
        body: formData,
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Failed to save shared file.");
        return;
      }

      onSaved(json.item as ShareFileDTO, !isEdit);
      onOpenChange(false);
    } catch {
      setError("Network error while saving file.");
    } finally {
      setSubmitting(false);
    }
  };

  const previewBase =
    typeof window !== "undefined" ? window.location.origin : "http://localhost:3000";

  return (
    <AppDialog
      open={open}
      onOpenChange={onOpenChange}
      title={isEdit ? "Edit Shared File" : "Upload Shared File"}
      maxWidth="480px"
      footer={
        <Flex gap="2" align="center">
          <Button
            type="button"
            variant="outline"
            color="gray"
            size="2"
            onClick={() => onOpenChange(false)}
            disabled={submitting}
            style={{ cursor: "pointer" }}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form="share-file-form"
            color="jade"
            size="2"
            disabled={submitting || slugStatus.available === false}
            style={{ cursor: "pointer" }}
          >
            {submitting && <Loader2 size={14} className="animate-spin" />}
            <span>{isEdit ? "Save Changes" : "Upload & Save"}</span>
          </Button>
        </Flex>
      }
    >
      <form id="share-file-form" onSubmit={(e) => void handleSubmit(e)}>
        <Flex direction="column" gap="3">
          {error && (
            <Callout.Root color="red" size="1">
              <Callout.Icon>
                <AlertCircle size={14} />
              </Callout.Icon>
              <Callout.Text>{error}</Callout.Text>
            </Callout.Root>
          )}

          <FormInput
            id="sf-name"
            label="Name"
            placeholder="e.g. Company Profile 2027"
            value={name}
            onChange={setName}
            required
            maxLength={255}
          />

          <FormInput
            id="sf-slug"
            label="Slug"
            placeholder="company-profile"
            value={slug}
            onChange={(val) => {
              setSlug(val.toLowerCase().replace(/[^a-z0-9-]/g, ""));
              setSlugStatus({ checking: false, available: null, message: "" });
            }}
            required
            maxLength={100}
            error={slugStatus.available === false ? slugStatus.message : null}
            action={
              <Button
                type="button"
                variant="outline"
                color="gray"
                size="2"
                onClick={() => setSlug(generateRandomSlug())}
                style={{ cursor: "pointer", flexShrink: 0 }}
              >
                <Dices size={14} />
                <span>Generate</span>
              </Button>
            }
            help={
              <Flex direction="column" gap="1">
                <span>Lowercase letters, numbers, and hyphens (-) only.</span>
                {slugStatus.message && slugStatus.available !== false && (
                  <Flex align="center" gap="1">
                    {slugStatus.checking ? (
                      <Loader2 size={12} className="animate-spin" />
                    ) : (
                      <CheckCircle2 size={12} style={{ color: "var(--jade-11)" }} />
                    )}
                    <Text
                      size="1"
                      style={{
                        color: slugStatus.checking
                          ? "var(--gray-10)"
                          : "var(--jade-11)",
                      }}
                    >
                      {slugStatus.message}
                    </Text>
                  </Flex>
                )}
              </Flex>
            }
          />

          <Box
            px="3"
            py="2"
            style={{
              borderRadius: "8px",
              backgroundColor: "var(--jade-a3)",
              border: "1px solid var(--jade-a4)",
            }}
          >
            <Text
              size="2"
              style={{
                color: "var(--gray-11)",
                fontFamily: "ui-monospace, monospace",
                wordBreak: "break-all",
              }}
            >
              {previewBase}/f/
              <strong style={{ color: "var(--gray-12)" }}>
                {normalizedSlug || "your-slug"}
              </strong>
            </Text>
          </Box>

          {slugChanged && (
            <Callout.Root color="amber" size="1">
              <Callout.Icon>
                <AlertTriangle size={14} />
              </Callout.Icon>
              <Callout.Text>
                Slug changed. Previously shared links may stop working.
              </Callout.Text>
            </Callout.Root>
          )}

          <FormGroup
            htmlFor="sf-file"
            label={isEdit ? "Replace File (optional)" : "File"}
            required={!isEdit}
            help="Allowed: images, PDF, TXT, CSV, Office docs, ZIP (max 25 MB)."
          >
            <input
              ref={fileInputRef}
              id="sf-file"
              type="file"
              accept="image/*,.pdf,.txt,.csv,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip"
              style={{ display: "none" }}
              onChange={(e) => {
                const f = e.target.files?.[0] ?? null;
                setSelectedFile(f);
                if (f && !name.trim()) {
                  setName(f.name.replace(/\.[^.]+$/, ""));
                }
                e.target.value = "";
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              style={{
                width: "100%",
                padding: "12px",
                borderRadius: "10px",
                border: "1px dashed var(--gray-a6)",
                backgroundColor: "var(--gray-a2)",
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "8px",
                color: "var(--gray-11)",
              }}
            >
              <FileUp size={16} style={{ color: "var(--jade-11)" }} />
              <Text size="2" truncate>
                {selectedFile
                  ? `${selectedFile.name} (${formatBytes(selectedFile.size)})`
                  : editingFile
                    ? `Current: ${editingFile.fileName} (${formatBytes(editingFile.size)}) — click to replace`
                    : "Click to choose a file"}
              </Text>
            </button>
          </FormGroup>

          <FormSwitch
            label="Active"
            description="Inactive files return a 404 page."
            checked={isActive}
            onChange={setIsActive}
          />
        </Flex>
      </form>
    </AppDialog>
  );
}
