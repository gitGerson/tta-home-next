"use client";

import { useState, useEffect } from "react";
import {
  Flex,
  Box,
  Text,
  Badge,
  Button,
  TextArea,
  Callout,
} from "@radix-ui/themes";
import { FileText, Send, AlertCircle, Loader2 } from "lucide-react";
import { AppDialog } from "@/components/overlays/AppDialog";
import { listActiveFormTemplatesAction } from "../actions";
import type { FormTemplateDTO } from "../types";

interface SendFormModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSendForm: (template: FormTemplateDTO, customMessage: string) => Promise<void>;
}

export function SendFormModal({
  open,
  onOpenChange,
  onSendForm,
}: SendFormModalProps) {
  const [templates, setTemplates] = useState<FormTemplateDTO[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("");
  const [customMessage, setCustomMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;

    let ignore = false;
    const timer = setTimeout(() => {
      setIsLoading(true);
      setErrorMessage(null);

      listActiveFormTemplatesAction()
        .then((res) => {
          if (!ignore && res.success && res.data) {
            setTemplates(res.data);
            if (res.data.length > 0) {
              setSelectedTemplateId(res.data[0].id);
              setCustomMessage(
                `Mohon kesediaannya untuk melengkapi formulir pengaduan "${res.data[0].title}" berikut agar tim kami dapat segera menindaklanjuti kendala Anda:`
              );
            }
          } else if (!ignore) {
            setErrorMessage(res.message || "Failed to load active form templates.");
          }
        })
        .catch(() => {
          if (!ignore) setErrorMessage("Failed to load active form templates.");
        })
        .finally(() => {
          if (!ignore) setIsLoading(false);
        });
    }, 0);

    return () => {
      ignore = true;
      clearTimeout(timer);
    };
  }, [open]);

  const handleSelectTemplate = (tpl: FormTemplateDTO) => {
    setSelectedTemplateId(tpl.id);
    setCustomMessage(
      `Mohon kesediaannya untuk melengkapi formulir pengaduan "${tpl.title}" berikut agar tim kami dapat segera menindaklanjuti kendala Anda:`
    );
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const selected = templates.find((t) => t.id === selectedTemplateId);
    if (!selected) {
      setErrorMessage("Please select a form template.");
      return;
    }

    setIsSending(true);
    setErrorMessage(null);
    try {
      await onSendForm(selected, customMessage.trim());
      onOpenChange(false);
    } catch (err) {
      const e = err as Error;
      setErrorMessage(e.message || "Failed to send form request.");
    } finally {
      setIsSending(false);
    }
  };

  return (
    <AppDialog
      open={open}
      onOpenChange={onOpenChange}
      title={
        <Flex align="center" gap="2">
          <FileText size={18} className="text-emerald-600" />
          <span>Send Intake Form to Customer</span>
        </Flex>
      }
      description="Send a structured intake or complaint form for the customer to fill out directly within the web chat."
      maxWidth="580px"
      footer={null}
    >
      <form onSubmit={handleSend} className="space-y-4 pt-1">
        {errorMessage && (
          <Callout.Root color="red" size="1">
            <Callout.Icon>
              <AlertCircle size={14} />
            </Callout.Icon>
            <Callout.Text>{errorMessage}</Callout.Text>
          </Callout.Root>
        )}

        {isLoading ? (
          <Flex align="center" justify="center" py="8" gap="2">
            <Loader2 size={20} className="animate-spin text-emerald-600" />
            <Text size="2" color="gray">
              Loading active forms...
            </Text>
          </Flex>
        ) : templates.length === 0 ? (
          <Box className="p-6 text-center border border-dashed border-neutral-300 rounded-xl space-y-2">
            <FileText size={24} className="mx-auto text-neutral-400" />
            <Text size="2" weight="medium" className="text-neutral-700 block">
              No Active Form Templates
            </Text>
            <Text size="1" className="text-neutral-500">
              Create and activate form templates in Settings &gt; Form Templates first.
            </Text>
          </Box>
        ) : (
          <Box className="space-y-3">
            <label className="text-xs font-semibold text-neutral-700 block">
              Select Form Template:
            </label>

            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {templates.map((tpl) => (
                <div
                  key={tpl.id}
                  onClick={() => handleSelectTemplate(tpl)}
                  className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                    selectedTemplateId === tpl.id
                      ? "bg-emerald-50/70 border-emerald-500 ring-2 ring-emerald-500/20"
                      : "bg-white border-neutral-200 hover:border-neutral-300"
                  }`}
                >
                  <Flex justify="between" align="center" className="mb-1">
                    <Text size="2" weight="bold" className="text-neutral-900">
                      {tpl.title}
                    </Text>
                    <Badge
                      size="1"
                      color={
                        tpl.category === "PRODUK"
                          ? "indigo"
                          : tpl.category === "KULINER"
                          ? "orange"
                          : "gray"
                      }
                      variant="soft"
                    >
                      {tpl.category}
                    </Badge>
                  </Flex>
                  {tpl.description && (
                    <Text size="1" className="text-neutral-500 line-clamp-1">
                      {tpl.description}
                    </Text>
                  )}
                  <Flex align="center" gap="2" className="mt-1.5 text-[11px] text-neutral-400">
                    <span className="font-mono">#{tpl.code}</span>
                    <span>&bull;</span>
                    <span>{tpl.fields.length} inputs</span>
                  </Flex>
                </div>
              ))}
            </div>

            <Box className="space-y-1 pt-1">
              <label className="text-xs font-semibold text-neutral-700 block">
                Accompanying Message to Customer:
              </label>
              <TextArea
                rows={3}
                size="2"
                placeholder="Message accompanying the form..."
                value={customMessage}
                onChange={(e) => setCustomMessage(e.target.value)}
              />
            </Box>
          </Box>
        )}

        <Flex justify="end" gap="2" className="pt-2 border-t border-neutral-200">
          <Button
            type="button"
            variant="soft"
            color="gray"
            onClick={() => onOpenChange(false)}
            disabled={isSending}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            color="jade"
            disabled={isSending || templates.length === 0}
            className="cursor-pointer"
          >
            {isSending ? (
              <Flex align="center" gap="1.5">
                <Loader2 size={13} className="animate-spin" />
                <span>Sending...</span>
              </Flex>
            ) : (
              <Flex align="center" gap="1.5">
                <Send size={13} />
                <span>Send Form</span>
              </Flex>
            )}
          </Button>
        </Flex>
      </form>
    </AppDialog>
  );
}

