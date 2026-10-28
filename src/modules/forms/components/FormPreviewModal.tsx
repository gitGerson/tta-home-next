"use client";

import {
  Flex,
  Box,
  Text,
  Badge,
  TextField,
  TextArea,
  Select,
  RadioGroup,
  Checkbox,
  Button,
} from "@radix-ui/themes";
import { AppDialog } from "@/components/overlays/AppDialog";
import { FileUp, Eye } from "lucide-react";
import type { FormTemplateDTO, FormFieldDefinition } from "../types";

interface FormPreviewModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  template: FormTemplateDTO | null;
}

export function FormPreviewModal({
  open,
  onOpenChange,
  template,
}: FormPreviewModalProps) {
  if (!template) return null;

  return (
    <AppDialog
      open={open}
      onOpenChange={onOpenChange}
      title={
        <Flex align="center" gap="2">
          <Eye size={18} className="text-emerald-600" />
          <span>Form Preview: {template.title}</span>
        </Flex>
      }
      description="This is an interactive preview of how the customer sees and fills this form in the web chat."
      maxWidth="620px"
      footer={
        <Flex justify="end">
          <Button variant="soft" color="gray" onClick={() => onOpenChange(false)}>
            Close Preview
          </Button>
        </Flex>
      }
    >
      <Box className="space-y-4 py-1 max-h-[68vh] overflow-y-auto pr-1">
        {/* Header summary banner */}
        <Box className="p-3.5 bg-emerald-50/70 border border-emerald-100 rounded-lg">
          <Flex align="center" justify="between" className="mb-1">
            <Text size="2" weight="bold" className="text-emerald-950 font-mono">
              #{template.code}
            </Text>
            <Badge
              size="1"
              color={
                template.category === "PRODUK"
                  ? "indigo"
                  : template.category === "KULINER"
                  ? "orange"
                  : "gray"
              }
              variant="soft"
            >
              {template.category}
            </Badge>
          </Flex>
          {template.description && (
            <Text size="2" className="text-emerald-900 leading-relaxed">
              {template.description}
            </Text>
          )}
        </Box>

        {/* Dynamic Fields List */}
        <Box className="space-y-4 pt-1">
          {template.fields.map((field, idx) => (
            <FieldPreviewItem key={field.id || idx} field={field} />
          ))}
        </Box>
      </Box>
    </AppDialog>
  );
}

function FieldPreviewItem({
  field,
}: {
  field: FormFieldDefinition;
}) {
  return (
    <Box className="p-3 bg-neutral-50/80 border border-neutral-200/80 rounded-lg space-y-1.5">
      <Flex align="center" justify="between">
        <label className="text-xs font-semibold text-neutral-800">
          {field.label}
          {field.required && <span className="text-red-500 ml-1">*</span>}
        </label>
        <span className="text-[10px] font-mono text-neutral-400 uppercase tracking-wider">
          {field.type}
        </span>
      </Flex>

      {field.type === "TEXT" && (
        <TextField.Root
          placeholder={field.placeholder || `Enter ${field.label.toLowerCase()}...`}
          size="2"
        />
      )}

      {field.type === "TEXTAREA" && (
        <TextArea
          placeholder={field.placeholder || `Provide details for ${field.label.toLowerCase()}...`}
          size="2"
          rows={3}
        />
      )}

      {field.type === "NUMBER" && (
        <TextField.Root
          type="number"
          placeholder={field.placeholder || "0"}
          size="2"
        />
      )}

      {field.type === "DATE" && (
        <TextField.Root
          type="date"
          size="2"
        />
      )}

      {field.type === "SELECT" && (
        <Select.Root defaultValue={field.options?.[0] || ""}>
          <Select.Trigger placeholder="Select an option..." className="w-full" />
          <Select.Content>
            {(field.options || []).map((opt, i) => (
              <Select.Item key={i} value={opt}>
                {opt}
              </Select.Item>
            ))}
          </Select.Content>
        </Select.Root>
      )}

      {field.type === "RADIO" && (
        <RadioGroup.Root defaultValue={field.options?.[0] || ""}>
          <Flex direction="column" gap="1.5" className="pt-1">
            {(field.options || []).map((opt, i) => (
              <Flex key={i} align="center" gap="2">
                <RadioGroup.Item value={opt} id={`preview-${field.id}-${i}`} />
                <label
                  htmlFor={`preview-${field.id}-${i}`}
                  className="text-xs text-neutral-700 cursor-pointer select-none"
                >
                  {opt}
                </label>
              </Flex>
            ))}
          </Flex>
        </RadioGroup.Root>
      )}

      {field.type === "CHECKBOX" && (
        <Flex direction="column" gap="1.5" className="pt-1">
          {(field.options || []).map((opt, i) => (
            <Flex key={i} align="center" gap="2">
              <Checkbox id={`preview-chk-${field.id}-${i}`} />
              <label
                htmlFor={`preview-chk-${field.id}-${i}`}
                className="text-xs text-neutral-700 cursor-pointer select-none"
              >
                {opt}
              </label>
            </Flex>
          ))}
        </Flex>
      )}

      {field.type === "FILE" && (
        <Box className="border-2 border-dashed border-neutral-300 rounded-lg p-3 text-center bg-white hover:bg-neutral-50 cursor-pointer transition-colors">
          <Flex direction="column" align="center" gap="1">
            <FileUp size={20} className="text-neutral-400" />
            <Text size="1" className="text-neutral-600 font-medium">
              Click or drag files here to upload
            </Text>
            <Text size="1" className="text-neutral-400 text-[11px]">
              {field.accept ? `Accepted: ${field.accept}` : "Photos, PDFs or documents"} &bull; Max {field.maxSizeMb || 10} MB
            </Text>
          </Flex>
        </Box>
      )}

      {field.helperText && (
        <Text size="1" className="text-neutral-500 text-[11px] block italic pt-0.5">
          {field.helperText}
        </Text>
      )}
    </Box>
  );
}

