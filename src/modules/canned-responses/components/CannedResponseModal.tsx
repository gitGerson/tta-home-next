"use client";

import { useState } from "react";
import {
  Flex,
  Box,
  Text,
  TextField,
  TextArea,
  Select,
  Button,
  Checkbox,
  Callout,
} from "@radix-ui/themes";
import { AlertCircle, Check, Loader2 } from "lucide-react";
import { AppDialog } from "@/components/overlays/AppDialog";
import { createCannedResponseAction, updateCannedResponseAction } from "../actions";
import type { CannedResponseDTO } from "../types";

interface CannedResponseModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  responseItem: CannedResponseDTO | null; // null for Create, CannedResponseDTO for Edit
  onSuccess: (saved: CannedResponseDTO, isNew: boolean) => void;
}

export function CannedResponseModal({
  open,
  onOpenChange,
  responseItem,
  onSuccess,
}: CannedResponseModalProps) {
  const [shortcut, setShortcut] = useState("");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [category, setCategory] = useState("GENERAL");
  const [isActive, setIsActive] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isEditMode = Boolean(responseItem);

  const [prevOpen, setPrevOpen] = useState(open);
  const [prevItem, setPrevItem] = useState(responseItem);

  if (open !== prevOpen || responseItem !== prevItem) {
    setPrevOpen(open);
    setPrevItem(responseItem);
    if (open) {
      if (responseItem) {
        setShortcut(responseItem.shortcut);
        setTitle(responseItem.title);
        setContent(responseItem.content);
        setCategory(responseItem.category);
        setIsActive(responseItem.isActive);
      } else {
        setShortcut("");
        setTitle("");
        setContent("");
        setCategory("GENERAL");
        setIsActive(true);
      }
      setErrorMessage(null);
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const cleanShortcut = shortcut.trim().replace(/^\//, "").toLowerCase();
    if (!cleanShortcut) {
      setErrorMessage("Shortcut wajib diisi.");
      return;
    }
    if (!title.trim()) {
      setErrorMessage("Judul respon wajib diisi.");
      return;
    }
    if (!content.trim()) {
      setErrorMessage("Konten respon wajib diisi.");
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      if (isEditMode && responseItem) {
        const res = await updateCannedResponseAction({
          id: responseItem.id,
          shortcut: cleanShortcut,
          title: title.trim(),
          content: content.trim(),
          category,
          isActive,
        });

        if (!res.success || !res.data) {
          setErrorMessage(res.message || "Gagal memperbarui respon cepat.");
          return;
        }

        onSuccess(res.data, false);
        onOpenChange(false);
      } else {
        const res = await createCannedResponseAction({
          shortcut: cleanShortcut,
          title: title.trim(),
          content: content.trim(),
          category,
          isActive,
        });

        if (!res.success || !res.data) {
          setErrorMessage(res.message || "Gagal menambahkan respon cepat.");
          return;
        }

        onSuccess(res.data, true);
        onOpenChange(false);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Terjadi kesalahan internal.";
      setErrorMessage(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AppDialog
      open={open}
      onOpenChange={onOpenChange}
      title={isEditMode ? "Ubah Respon Cepat" : "Tambah Respon Cepat"}
      description={
        isEditMode
          ? `Sesuaikan shortcut, judul, atau template pesan untuk /${responseItem?.shortcut}.`
          : "Buat balasan cepat baru yang dapat disisipkan agen ke editor percakapan menggunakan tanda slash (/)."
      }
      maxWidth="540px"
    >
      <form onSubmit={handleSubmit}>
        <Flex direction="column" gap="4">
          {errorMessage && (
            <Callout.Root color="red" size="1">
              <Callout.Icon>
                <AlertCircle size={15} />
              </Callout.Icon>
              <Callout.Text>{errorMessage}</Callout.Text>
            </Callout.Root>
          )}

          {/* Shortcut & Category row */}
          <Flex gap="3" direction={{ initial: "column", sm: "row" }}>
            <Box style={{ flex: 1 }}>
              <Text as="label" size="2" weight="medium" mb="1" style={{ display: "block" }}>
                Shortcut <Text color="red">*</Text>
              </Text>
              <TextField.Root
                value={shortcut}
                onChange={(e) => setShortcut(e.target.value.replace(/^\//, ""))}
                placeholder="salam-pembuka"
                disabled={isSubmitting}
                required
              >
                <TextField.Slot>
                  <Text size="2" color="gray" weight="bold">
                    /
                  </Text>
                </TextField.Slot>
              </TextField.Root>
              <Text size="1" color="gray" mt="1">
                Ketik / diikuti shortcut ini di kotak chat.
              </Text>
            </Box>

            <Box style={{ width: "160px" }}>
              <Text as="label" size="2" weight="medium" mb="1" style={{ display: "block" }}>
                Kategori
              </Text>
              <Select.Root
                value={category}
                onValueChange={setCategory}
                disabled={isSubmitting}
              >
                <Select.Trigger style={{ width: "100%" }} />
                <Select.Content>
                  <Select.Item value="GENERAL">General</Select.Item>
                  <Select.Item value="PRODUK">Produk</Select.Item>
                  <Select.Item value="KULINER">Kuliner</Select.Item>
                </Select.Content>
              </Select.Root>
            </Box>
          </Flex>

          {/* Title */}
          <Box>
            <Text as="label" size="2" weight="medium" mb="1" style={{ display: "block" }}>
              Judul Respon <Text color="red">*</Text>
            </Text>
            <TextField.Root
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Salam Pembuka Ramah Pelanggan"
              disabled={isSubmitting}
              required
            />
          </Box>

          {/* Content */}
          <Box>
            <Text as="label" size="2" weight="medium" mb="1" style={{ display: "block" }}>
              Isi Template Pesan <Text color="red">*</Text>
            </Text>
            <TextArea
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Halo, terima kasih telah menghubungi Tong Tji Customer Care. Ada yang dapat kami bantu terkait produk teh favorit Anda hari ini?"
              disabled={isSubmitting}
              rows={5}
              required
              style={{
                fontFamily: "inherit",
                fontSize: "13px",
                lineHeight: "1.5",
              }}
            />
            <Text size="1" color="gray" mt="1">
              Template ini akan otomatis disalin ke editor ketika shortcut dipilih.
            </Text>
          </Box>

          {/* Is Active */}
          <Flex align="center" gap="2" mt="1">
            <Checkbox
              checked={isActive}
              onCheckedChange={(checked) => setIsActive(Boolean(checked))}
              disabled={isSubmitting}
            />
            <Text size="2" style={{ cursor: "pointer" }} onClick={() => setIsActive(!isActive)}>
              Aktifkan template ini agar dapat digunakan agen di Live Chat
            </Text>
          </Flex>

          {/* Modal Footer Actions */}
          <Flex justify="end" gap="2" pt="3" style={{ borderTop: "1px solid var(--gray-a4)" }}>
            <Button
              type="button"
              variant="soft"
              color="gray"
              disabled={isSubmitting}
              onClick={() => onOpenChange(false)}
            >
              Batal
            </Button>
            <Button type="submit" variant="solid" color="jade" disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <Loader2 size={15} className="animate-spin" />
                  <span>Menyimpan...</span>
                </>
              ) : (
                <>
                  <Check size={15} />
                  <span>{isEditMode ? "Simpan Perubahan" : "Tambah Respon"}</span>
                </>
              )}
            </Button>
          </Flex>
        </Flex>
      </form>
    </AppDialog>
  );
}
