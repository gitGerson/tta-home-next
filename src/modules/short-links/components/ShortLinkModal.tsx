"use client";

import { useEffect, useState } from "react";
import {
  Box,
  Button,
  Callout,
  Flex,
  Switch,
  Text,
  TextField,
} from "@radix-ui/themes";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Dices,
  Loader2,
} from "lucide-react";
import { AppDialog } from "@/components/overlays/AppDialog";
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
  const slugChanged = Boolean(editingLink && normalizedSlug && normalizedSlug !== editingLink.slug);

  // Live debounced slug check
  useEffect(() => {
    if (!open) return;
    if (!normalizedSlug) return;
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

          {/* Name */}
          <Flex direction="column" gap="1">
            <Text as="label" htmlFor="sl-name" size="2" weight="medium">
              Name <span style={{ color: "var(--red-10)" }}>*</span>
            </Text>
            <TextField.Root
              id="sl-name"
              placeholder="e.g. Official Instagram"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              maxLength={255}
            />
          </Flex>

          {/* Slug + Generate */}
          <Flex direction="column" gap="1">
            <Text as="label" htmlFor="sl-slug" size="2" weight="medium">
              Slug <span style={{ color: "var(--red-10)" }}>*</span>
            </Text>
            <Flex gap="2" align="center">
              <Box style={{ flex: 1 }}>
                <TextField.Root
                  id="sl-slug"
                  placeholder="tongtji-ig"
                  value={slug}
                  onChange={(e) => {
                    setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""));
                    setSlugStatus({ checking: false, available: null, message: "" });
                  }}
                  required
                  maxLength={100}
                />
              </Box>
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
            </Flex>
            <Text size="1" color="gray">
              Lowercase letters, numbers, and hyphens (-) only.
            </Text>
            {slugStatus.message && (
              <Flex align="center" gap="1">
                {slugStatus.checking ? (
                  <Loader2 size={12} className="animate-spin" />
                ) : slugStatus.available ? (
                  <CheckCircle2 size={12} style={{ color: "var(--jade-11)" }} />
                ) : (
                  <AlertCircle size={12} style={{ color: "var(--red-11)" }} />
                )}
                <Text
                  size="1"
                  style={{
                    color: slugStatus.checking
                      ? "var(--gray-10)"
                      : slugStatus.available
                        ? "var(--jade-11)"
                        : "var(--red-11)",
                  }}
                >
                  {slugStatus.message}
                </Text>
              </Flex>
            )}
          </Flex>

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

          {/* Redirect Link */}
          <Flex direction="column" gap="1">
            <Text as="label" htmlFor="sl-url" size="2" weight="medium">
              Redirect Link <span style={{ color: "var(--red-10)" }}>*</span>
            </Text>
            <TextField.Root
              id="sl-url"
              type="url"
              placeholder="https://example.com"
              value={redirectLink}
              onChange={(e) => setRedirectLink(e.target.value)}
              required
              maxLength={2048}
            />
            <Text size="1" color="gray">
              Enter the full URL starting with https:// or http://
            </Text>
          </Flex>

          {/* Direct Active Toggle */}
          <Flex
            align="center"
            justify="between"
            px="3"
            py="2"
            style={{
              borderRadius: "8px",
              border: "1px solid var(--gray-a4)",
              backgroundColor: "var(--gray-a2)",
            }}
          >
            <Flex direction="column">
              <Text size="2" weight="medium">
                Active
              </Text>
              <Text size="1" color="gray">
                Inactive links return a 404 page.
              </Text>
            </Flex>
            <Switch
              checked={isActive}
              onCheckedChange={setIsActive}
              color="jade"
              style={{ cursor: "pointer" }}
            />
          </Flex>
        </Flex>
      </form>
    </AppDialog>
  );
}
