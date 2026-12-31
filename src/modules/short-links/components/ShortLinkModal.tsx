"use client";

import { useEffect, useState } from "react";
import { Box, Button, Callout, Flex, Text } from "@radix-ui/themes";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Dices,
  Loader2,
} from "lucide-react";
import { AppDialog } from "@/components/overlays/AppDialog";
import { FormInput, FormSwitch } from "@/components/form";
import {
  checkSlugAvailabilityAction,
  createShortLinkAction,
  updateShortLinkAction,
} from "../actions";
import type { ShortLinkDTO } from "../types";

interface ShortLinkModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  editingLink: ShortLinkDTO | null;
  onSaved: (link: ShortLinkDTO, isNew: boolean) => void;
}

function generateRandomSlug(length = 6): string {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  let result = "";
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

export function ShortLinkModal({
  open,
  onOpenChange,
  editingLink,
  onSaved,
}: ShortLinkModalProps) {
  const isEdit = Boolean(editingLink);

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [redirectLink, setRedirectLink] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [slugStatus, setSlugStatus] = useState<{
    checking: boolean;
    available: boolean | null;
    message: string;
  }>({ checking: false, available: null, message: "" });

  // Sync form state when dialog opens
  const [prevOpen, setPrevOpen] = useState(open);
  const [prevLink, setPrevLink] = useState(editingLink);
  if (open !== prevOpen || editingLink !== prevLink) {
    setPrevOpen(open);
    setPrevLink(editingLink);
    if (open) {
      setError(null);
      setSlugStatus({ checking: false, available: null, message: "" });
      if (editingLink) {
        setName(editingLink.name);
        setSlug(editingLink.slug);
        setRedirectLink(editingLink.redirectLink);
        setIsActive(editingLink.isActive);
      } else {
        setName("");
        setSlug("");
        setRedirectLink("https://");
        setIsActive(true);
      }
    }
  }

  const normalizedSlug = slug.trim().toLowerCase();
  const slugChanged = Boolean(
    editingLink && normalizedSlug && normalizedSlug !== editingLink.slug
  );

  // Live debounced slug check
  useEffect(() => {
    if (!open || !normalizedSlug) return;
    if (editingLink && normalizedSlug === editingLink.slug) return;

    let cancelled = false;
    const timer = setTimeout(async () => {
      setSlugStatus({ checking: true, available: null, message: "Checking..." });
      const res = await checkSlugAvailabilityAction(normalizedSlug, editingLink?.id);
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
  }, [open, normalizedSlug, editingLink]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    setSubmitting(true);

    try {
      const res =
        isEdit && editingLink
          ? await updateShortLinkAction({
              id: editingLink.id,
              name: name.trim(),
              slug: normalizedSlug,
              redirectLink: redirectLink.trim(),
              isActive,
            })
          : await createShortLinkAction({
              name: name.trim(),
              slug: normalizedSlug,
              redirectLink: redirectLink.trim(),
              isActive,
            });

      if (!res.success) {
        setError(res.error);
        return;
      }

      onSaved(res.data, !isEdit);
      onOpenChange(false);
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
      title={isEdit ? "Edit Short Link" : "Add Short Link"}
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
            form="short-link-form"
            color="jade"
            size="2"
            disabled={submitting || slugStatus.available === false}
            style={{ cursor: "pointer" }}
          >
            {submitting && <Loader2 size={14} className="animate-spin" />}
            <span>{isEdit ? "Save Changes" : "Save"}</span>
          </Button>
        </Flex>
      }
    >
      <form id="short-link-form" onSubmit={(e) => void handleSubmit(e)}>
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
            id="sl-name"
            label="Name"
            placeholder="e.g. Official Instagram"
            value={name}
            onChange={setName}
            required
            maxLength={255}
          />

          <FormInput
            id="sl-slug"
            label="Slug"
            placeholder="tongtji-ig"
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

          {/* Soft Green URL Preview Box */}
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
              {previewBase}/s/
              <strong style={{ color: "var(--gray-12)" }}>
                {normalizedSlug || "your-slug"}
              </strong>
            </Text>
          </Box>

          {/* Slug Changed Warning (Edit mode) */}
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

          <FormInput
            id="sl-url"
            type="url"
            label="Redirect Link"
            placeholder="https://example.com"
            value={redirectLink}
            onChange={setRedirectLink}
            required
            maxLength={2048}
            help="Enter the full URL starting with https:// or http://"
          />

          <FormSwitch
            label="Active"
            description="Inactive links return a 404 page."
            checked={isActive}
            onChange={setIsActive}
          />
        </Flex>
      </form>
    </AppDialog>
  );
}
