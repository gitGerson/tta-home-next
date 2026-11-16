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
  Badge,
  Tabs,
} from "@radix-ui/themes";
import {
  AlertCircle,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  FileText,
  Eye,
  Save,
  Loader2,
} from "lucide-react";
import { AppDialog } from "@/components/overlays/AppDialog";
import { createFormTemplateAction, updateFormTemplateAction } from "../actions";
import type {
  FormTemplateDTO,
  FormFieldDefinition,
  FormFieldType,
} from "../types";

const DEFAULT_STARTER_FIELDS: FormFieldDefinition[] = [
  {
    id: "f_starter_1",
    name: "customer_name",
    label: "Customer Full Name",
    type: "TEXT",
    placeholder: "Enter customer full name",
    required: true,
  },
  {
    id: "f_starter_2",
    name: "issue_details",
    label: "Complaint / Inquiry Details",
    type: "TEXTAREA",
    placeholder: "Describe the incident or inquiry in detail",
    required: true,
  },
];

interface FormBuilderModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  template: FormTemplateDTO | null; // null for Create, FormTemplateDTO for Edit
  onSuccess: (saved: FormTemplateDTO, isNew: boolean) => void;
}

const FIELD_TYPES: { label: string; value: FormFieldType }[] = [
  { label: "Short Text", value: "TEXT" },
  { label: "Long Text (Text Area)", value: "TEXTAREA" },
  { label: "Dropdown Select", value: "SELECT" },
  { label: "Single Choice (Radio)", value: "RADIO" },
  { label: "Multiple Choice (Checkbox)", value: "CHECKBOX" },
  { label: "Date Picker", value: "DATE" },
  { label: "Number Input", value: "NUMBER" },
  { label: "File / Evidence Upload", value: "FILE" },
];

function generateFieldKey(label: string): string {
  return (
    label
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, "_")
      .replace(/_+/g, "_")
      .replace(/^_+/, "")
      .slice(0, 32)
      .replace(/_+$/, "") || "field"
  );
}

export function FormBuilderModal({
  open,
  onOpenChange,
  template,
  onSuccess,
}: FormBuilderModalProps) {
  const isEditMode = Boolean(template);

  // Form State
  const [code, setCode] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("GENERAL");
  const [isActive, setIsActive] = useState(true);
  const [fields, setFields] = useState<FormFieldDefinition[]>([]);
  const [activeTab, setActiveTab] = useState<"builder" | "preview">("builder");
  // Field ids whose key still follows the label. Keys of saved fields are never
  // auto-renamed, otherwise answers on existing tickets lose their label.
  const [autoKeyIds, setAutoKeyIds] = useState<Set<string>>(new Set());

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Reset state when opening/switching template
  const [prevOpen, setPrevOpen] = useState(open);
  const [prevTemplate, setPrevTemplate] = useState(template);

  if (open !== prevOpen || template !== prevTemplate) {
    setPrevOpen(open);
    setPrevTemplate(template);
    if (open) {
      if (template) {
        setCode(template.code);
        setTitle(template.title);
        setDescription(template.description || "");
        setCategory(template.category);
        setIsActive(template.isActive);
        setFields(JSON.parse(JSON.stringify(template.fields)));
        setAutoKeyIds(new Set());
      } else {
        setCode("");
        setTitle("");
        setDescription("");
        setCategory("GENERAL");
        setIsActive(true);
        // Default with 2 starter fields
        setFields(JSON.parse(JSON.stringify(DEFAULT_STARTER_FIELDS)));
        setAutoKeyIds(new Set(DEFAULT_STARTER_FIELDS.map((f) => f.id)));
      }
      setErrorMessage(null);
      setActiveTab("builder");
    }
  }

  // Field manipulation helpers
  const handleAddField = () => {
    const id = `f_${Date.now()}_${fields.length + 1}`;
    setFields((prev) => [
      ...prev,
      {
        id,
        name: `field_${prev.length + 1}`,
        label: `New Field ${prev.length + 1}`,
        type: "TEXT",
        required: false,
      },
    ]);
    setAutoKeyIds((prev) => new Set(prev).add(id));
  };

  const handleKeyManuallyEdited = (id: string) => {
    setAutoKeyIds((prev) => {
      if (!prev.has(id)) return prev;
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  };

  const handleUpdateField = (
    index: number,
    patch: Partial<FormFieldDefinition>
  ) => {
    setFields((prev) => {
      const copy = [...prev];
      copy[index] = { ...copy[index], ...patch };
      return copy;
    });
  };

  const handleRemoveField = (index: number) => {
    if (fields.length <= 1) {
      setErrorMessage("At least one form field is required.");
      return;
    }
    setFields((prev) => prev.filter((_, i) => i !== index));
  };

  const handleMoveField = (index: number, direction: "up" | "down") => {
    setFields((prev) => {
      const copy = [...prev];
      const targetIndex = direction === "up" ? index - 1 : index + 1;
      if (targetIndex < 0 || targetIndex >= copy.length) return prev;
      const temp = copy[index];
      copy[index] = copy[targetIndex];
      copy[targetIndex] = temp;
      return copy;
    });
  };

  // Submit Handler
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    // Basic frontend checks
    if (!title.trim()) {
      setErrorMessage("Please enter a form title.");
      return;
    }

    const cleanCode = code.trim().toLowerCase();
    if (!cleanCode) {
      setErrorMessage("Please enter a unique template code.");
      return;
    }

    if (fields.length === 0) {
      setErrorMessage("At least one field is required in the form template.");
      return;
    }

    // Validate and sanitize fields
    const sanitizedFields: FormFieldDefinition[] = [];
    for (let i = 0; i < fields.length; i++) {
      const f = fields[i];
      if (!f.label.trim()) {
        setErrorMessage(`Field #${i + 1} must have a label.`);
        return;
      }
      const fieldKey = f.name.trim() || generateFieldKey(f.label);
      if (["SELECT", "RADIO", "CHECKBOX"].includes(f.type)) {
        if (!f.options || f.options.length === 0) {
          setErrorMessage(
            `Field "${f.label}" (${f.type}) requires at least one option.`
          );
          return;
        }
      }
      sanitizedFields.push({ ...f, name: fieldKey });
    }

    const seenKeys = new Set<string>();
    for (const f of sanitizedFields) {
      if (seenKeys.has(f.name)) {
        setErrorMessage(
          `Field key "${f.name}" is used more than once. Each field needs a unique key.`
        );
        return;
      }
      seenKeys.add(f.name);
    }

    setIsSubmitting(true);
    try {
      if (isEditMode && template) {
        const res = await updateFormTemplateAction({
          id: template.id,
          code: cleanCode,
          title: title.trim(),
          description: description.trim() || null,
          category,
          fields: sanitizedFields,
          isActive,
        });

        if (res.success && res.data) {
          onSuccess(res.data, false);
          onOpenChange(false);
        } else {
          setErrorMessage(res.message || "Failed to update form template.");
        }
      } else {
        const res = await createFormTemplateAction({
          code: cleanCode,
          title: title.trim(),
          description: description.trim() || null,
          category,
          fields: sanitizedFields,
          isActive,
        });

        if (res.success && res.data) {
          onSuccess(res.data, true);
          onOpenChange(false);
        } else {
          setErrorMessage(res.message || "Failed to create form template.");
        }
      }
    } catch (err) {
      const e = err as Error;
      setErrorMessage(e.message || "An unexpected error occurred.");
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
          <FileText size={18} className="text-emerald-600" />
          <span>{isEditMode ? "Edit Form Template" : "New Form Template"}</span>
        </Flex>
      }
      description="Design custom intake forms sent to customers in chat to gather structured complaints, inquiries, and evidence."
      maxWidth="780px"
      footer={null}
    >
      <form onSubmit={handleSubmit} className="space-y-4 pt-1">
        {errorMessage && (
          <Callout.Root color="red" size="1">
            <Callout.Icon>
              <AlertCircle size={14} />
            </Callout.Icon>
            <Callout.Text>{errorMessage}</Callout.Text>
          </Callout.Root>
        )}

        {/* Tab switch between Editor and Preview */}
        <Flex justify="between" align="center" className="border-b border-neutral-200 pb-2">
          <Tabs.Root
            value={activeTab}
            onValueChange={(v) => setActiveTab(v as "builder" | "preview")}
          >
            <Tabs.List size="1">
              <Tabs.Trigger value="builder">
                <FileText size={13} className="mr-1.5" />
                Form Builder
              </Tabs.Trigger>
              <Tabs.Trigger value="preview">
                <Eye size={13} className="mr-1.5" />
                Live Preview ({fields.length} fields)
              </Tabs.Trigger>
            </Tabs.List>
          </Tabs.Root>

          <Flex align="center" gap="2">
            <Checkbox
              id="active-toggle"
              checked={isActive}
              onCheckedChange={(c) => setIsActive(c === true)}
            />
            <label
              htmlFor="active-toggle"
              className="text-xs font-medium text-neutral-700 cursor-pointer select-none"
            >
              Active Template
            </label>
          </Flex>
        </Flex>

        {activeTab === "builder" ? (
          <Box className="space-y-4 max-h-[64vh] overflow-y-auto pr-1">
            {/* Template Header Attributes */}
            <Box className="p-3.5 bg-neutral-50/70 border border-neutral-200 rounded-lg space-y-3">
              <Flex gap="3" className="flex-col sm:flex-row">
                <Box className="flex-1 space-y-1">
                  <label className="text-xs font-semibold text-neutral-700">
                    Template Title <span className="text-red-500">*</span>
                  </label>
                  <TextField.Root
                    size="2"
                    placeholder="e.g. Product Defect & Packaging Complaint"
                    value={title}
                    onChange={(e) => {
                      setTitle(e.target.value);
                      if (!isEditMode && !code) {
                        setCode(generateFieldKey(e.target.value));
                      }
                    }}
                    required
                  />
                </Box>

                <Box className="w-full sm:w-48 space-y-1">
                  <label className="text-xs font-semibold text-neutral-700">
                    Template Code <span className="text-red-500">*</span>
                  </label>
                  <TextField.Root
                    size="2"
                    placeholder="e.g. complaint_product"
                    value={code}
                    onChange={(e) =>
                      setCode(
                        e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, "")
                      )
                    }
                    disabled={isEditMode}
                    className="font-mono text-xs"
                    required
                  />
                </Box>

                <Box className="w-full sm:w-36 space-y-1">
                  <label className="text-xs font-semibold text-neutral-700">
                    Category
                  </label>
                  <Select.Root
                    size="2"
                    value={category}
                    onValueChange={(val) => setCategory(val)}
                  >
                    <Select.Trigger className="w-full" />
                    <Select.Content>
                      <Select.Item value="GENERAL">General</Select.Item>
                      <Select.Item value="PRODUK">Produk</Select.Item>
                      <Select.Item value="KULINER">Kuliner</Select.Item>
                    </Select.Content>
                  </Select.Root>
                </Box>
              </Flex>

              <Box className="space-y-1">
                <label className="text-xs font-semibold text-neutral-700">
                  Description / Customer Instructions
                </label>
                <TextArea
                  size="2"
                  rows={2}
                  placeholder="Explain the purpose of this form and what information the customer should provide..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </Box>
            </Box>

            {/* Dynamic Fields Section */}
            <Box className="space-y-3">
              <Flex justify="between" align="center">
                <Flex align="center" gap="2">
                  <Text size="2" weight="bold" className="text-neutral-900">
                    Form Fields ({fields.length})
                  </Text>
                  <Badge size="1" color="gray" variant="soft">
                    Intake Inputs
                  </Badge>
                </Flex>

                <Button
                  type="button"
                  size="1"
                  variant="surface"
                  color="jade"
                  onClick={handleAddField}
                >
                  <Plus size={13} className="mr-1" />
                  Add Field
                </Button>
              </Flex>

              {fields.map((field, idx) => (
                <FieldEditorItem
                  key={field.id}
                  field={field}
                  index={idx}
                  total={fields.length}
                  autoKey={autoKeyIds.has(field.id)}
                  onKeyManuallyEdited={() => handleKeyManuallyEdited(field.id)}
                  onChange={(patch) => handleUpdateField(idx, patch)}
                  onRemove={() => handleRemoveField(idx)}
                  onMove={(dir) => handleMoveField(idx, dir)}
                />
              ))}

              <Button
                type="button"
                variant="outline"
                color="gray"
                size="2"
                onClick={handleAddField}
                className="w-full border-dashed py-2"
              >
                <Plus size={14} className="mr-1.5" />
                Add Another Field
              </Button>
            </Box>
          </Box>
        ) : (
          /* Live Preview Mode */
          <Box className="space-y-4 max-h-[64vh] overflow-y-auto pr-1">
            <Box className="p-3.5 bg-emerald-50/70 border border-emerald-100 rounded-lg">
              <Flex align="center" justify="between" className="mb-1">
                <Text size="2" weight="bold" className="text-emerald-950 font-mono">
                  #{code || "code_placeholder"}
                </Text>
                <Badge size="1" color="indigo" variant="soft">
                  {category}
                </Badge>
              </Flex>
              <Text size="3" weight="bold" className="text-emerald-950 block">
                {title || "Untitled Form"}
              </Text>
              {description && (
                <Text size="2" className="text-emerald-900 leading-relaxed mt-1">
                  {description}
                </Text>
              )}
            </Box>

            <Box className="space-y-3">
              {fields.map((field, idx) => (
                <Box
                  key={field.id || idx}
                  className="p-3 bg-neutral-50/80 border border-neutral-200/80 rounded-lg space-y-1.5"
                >
                  <Flex align="center" justify="between">
                    <label className="text-xs font-semibold text-neutral-800">
                      {field.label}
                      {field.required && (
                        <span className="text-red-500 ml-1">*</span>
                      )}
                    </label>
                    <span className="text-[10px] font-mono text-neutral-400 uppercase">
                      {field.type}
                    </span>
                  </Flex>

                  {field.type === "TEXT" && (
                    <TextField.Root
                      placeholder={field.placeholder || `Enter ${field.label}...`}
                      size="2"
                      disabled
                    />
                  )}
                  {field.type === "TEXTAREA" && (
                    <TextArea
                      placeholder={field.placeholder || `Enter ${field.label}...`}
                      size="2"
                      rows={2}
                      disabled
                    />
                  )}
                  {field.type === "NUMBER" && (
                    <TextField.Root
                      type="number"
                      placeholder="0"
                      size="2"
                      disabled
                    />
                  )}
                  {field.type === "DATE" && (
                    <TextField.Root type="date" size="2" disabled />
                  )}
                  {field.type === "SELECT" && (
                    <Select.Root disabled defaultValue={field.options?.[0] || ""}>
                      <Select.Trigger
                        placeholder="Choose option..."
                        className="w-full"
                      />
                      <Select.Content>
                        {(field.options || []).map((o, i) => (
                          <Select.Item key={i} value={o}>
                            {o}
                          </Select.Item>
                        ))}
                      </Select.Content>
                    </Select.Root>
                  )}
                  {field.type === "FILE" && (
                    <Box className="border-2 border-dashed border-neutral-300 rounded p-3 text-center bg-white text-xs text-neutral-500">
                      Upload evidence ({field.accept || "Images & documents"}) &bull; Max {field.maxSizeMb || 10} MB
                    </Box>
                  )}
                </Box>
              ))}
            </Box>
          </Box>
        )}

        {/* Dialog Actions */}
        <Flex justify="end" gap="2" className="pt-2 border-t border-neutral-200">
          <Button
            type="button"
            variant="soft"
            color="gray"
            onClick={() => onOpenChange(false)}
            disabled={isSubmitting}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            color="jade"
            disabled={isSubmitting}
            className="cursor-pointer"
          >
            {isSubmitting ? (
              <Flex align="center" gap="2">
                <Loader2 size={14} className="animate-spin" />
                <span>Saving...</span>
              </Flex>
            ) : (
              <Flex align="center" gap="2">
                <Save size={14} />
                <span>{isEditMode ? "Save Changes" : "Create Template"}</span>
              </Flex>
            )}
          </Button>
        </Flex>
      </form>
    </AppDialog>
  );
}

// Single Field Editor Component
function FieldEditorItem({
  field,
  index,
  total,
  autoKey,
  onKeyManuallyEdited,
  onChange,
  onRemove,
  onMove,
}: {
  field: FormFieldDefinition;
  index: number;
  total: number;
  autoKey: boolean;
  onKeyManuallyEdited: () => void;
  onChange: (patch: Partial<FormFieldDefinition>) => void;
  onRemove: () => void;
  onMove: (direction: "up" | "down") => void;
}) {
  const [optionInput, setOptionInput] = useState("");

  const handleAddOption = () => {
    if (!optionInput.trim()) return;
    const current = field.options || [];
    onChange({ options: [...current, optionInput.trim()] });
    setOptionInput("");
  };

  const handleRemoveOption = (optIdx: number) => {
    const current = field.options || [];
    onChange({ options: current.filter((_, i) => i !== optIdx) });
  };

  return (
    <Box className="p-3 bg-white border border-neutral-200 rounded-lg shadow-xs space-y-2.5">
      {/* Field Header / Controls */}
      <Flex justify="between" align="center">
        <Flex align="center" gap="2">
          <span className="w-5 h-5 rounded-full bg-neutral-100 text-neutral-600 text-[11px] font-bold flex items-center justify-center">
            {index + 1}
          </span>
          <Text size="2" weight="medium" className="text-neutral-800">
            {field.label || `Field ${index + 1}`}
          </Text>
        </Flex>

        <Flex align="center" gap="1">
          <Button
            type="button"
            variant="ghost"
            color="gray"
            size="1"
            disabled={index === 0}
            onClick={() => onMove("up")}
            title="Move Up"
          >
            <ArrowUp size={13} />
          </Button>
          <Button
            type="button"
            variant="ghost"
            color="gray"
            size="1"
            disabled={index === total - 1}
            onClick={() => onMove("down")}
            title="Move Down"
          >
            <ArrowDown size={13} />
          </Button>
          <Button
            type="button"
            variant="ghost"
            color="red"
            size="1"
            onClick={onRemove}
            title="Delete Field"
          >
            <Trash2 size={13} />
          </Button>
        </Flex>
      </Flex>

      {/* Field Main Inputs */}
      <Flex gap="2" className="flex-col sm:flex-row">
        <Box className="flex-1 space-y-1">
          <label className="text-[11px] font-semibold text-neutral-600">
            Label
          </label>
          <TextField.Root
            size="1"
            placeholder="Field Label"
            value={field.label}
            onChange={(e) => {
              const label = e.target.value;
              onChange(
                autoKey ? { label, name: generateFieldKey(label) } : { label }
              );
            }}
          />
        </Box>

        <Box className="w-full sm:w-44 space-y-1">
          <label className="text-[11px] font-semibold text-neutral-600">
            Key Name
          </label>
          <TextField.Root
            size="1"
            placeholder="field_key"
            value={field.name}
            onChange={(e) => {
              onKeyManuallyEdited();
              onChange({
                name: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""),
              });
            }}
            className="font-mono text-xs"
          />
        </Box>

        <Box className="w-full sm:w-40 space-y-1">
          <label className="text-[11px] font-semibold text-neutral-600">
            Field Type
          </label>
          <Select.Root
            size="1"
            value={field.type}
            onValueChange={(val) => {
              const type = val as FormFieldType;
              const patch: Partial<FormFieldDefinition> = { type };
              if (
                ["SELECT", "RADIO", "CHECKBOX"].includes(type) &&
                (!field.options || field.options.length === 0)
              ) {
                patch.options = ["Option 1", "Option 2"];
              }
              if (type === "FILE") {
                patch.accept = "image/*,.pdf";
                patch.maxSizeMb = 10;
              }
              onChange(patch);
            }}
          >
            <Select.Trigger className="w-full" />
            <Select.Content>
              {FIELD_TYPES.map((t) => (
                <Select.Item key={t.value} value={t.value}>
                  {t.label}
                </Select.Item>
              ))}
            </Select.Content>
          </Select.Root>
        </Box>
      </Flex>

      {/* Extra options row */}
      <Flex gap="2" align="center" className="pt-0.5">
        <Box className="flex-1">
          <TextField.Root
            size="1"
            placeholder="Placeholder or input prompt..."
            value={field.placeholder || ""}
            onChange={(e) => onChange({ placeholder: e.target.value })}
          />
        </Box>
        <Flex align="center" gap="2" className="px-1">
          <Checkbox
            id={`req-${field.id}`}
            checked={field.required}
            onCheckedChange={(c) => onChange({ required: c === true })}
          />
          <label
            htmlFor={`req-${field.id}`}
            className="text-[11px] font-medium text-neutral-700 cursor-pointer select-none"
          >
            Mandatory
          </label>
        </Flex>
      </Flex>

      {/* Options Builder for Select / Radio / Checkbox */}
      {["SELECT", "RADIO", "CHECKBOX"].includes(field.type) && (
        <Box className="p-2 bg-neutral-50 border border-neutral-200 rounded space-y-1.5">
          <label className="text-[11px] font-semibold text-neutral-600">
            Choice Options:
          </label>
          <Flex wrap="wrap" gap="1">
            {(field.options || []).map((opt, oIdx) => (
              <Badge
                key={oIdx}
                size="1"
                variant="surface"
                color="gray"
                className="flex items-center gap-1 pr-1"
              >
                <span>{opt}</span>
                <button
                  type="button"
                  onClick={() => handleRemoveOption(oIdx)}
                  className="hover:text-red-600 text-neutral-400 cursor-pointer"
                >
                  &times;
                </button>
              </Badge>
            ))}
          </Flex>

          <Flex gap="2" className="pt-1">
            <TextField.Root
              size="1"
              placeholder="Add option..."
              value={optionInput}
              onChange={(e) => setOptionInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAddOption();
                }
              }}
              className="flex-1"
            />
            <Button
              type="button"
              size="1"
              variant="soft"
              onClick={handleAddOption}
            >
              Add
            </Button>
          </Flex>
        </Box>
      )}

      {/* File Upload config */}
      {field.type === "FILE" && (
        <Flex gap="2" className="pt-1">
          <Box className="flex-1">
            <TextField.Root
              size="1"
              placeholder="Accepted MIME types (e.g. image/*,.pdf)"
              value={field.accept || ""}
              onChange={(e) => onChange({ accept: e.target.value })}
            />
          </Box>
          <Box className="w-28">
            <TextField.Root
              size="1"
              type="number"
              placeholder="Max MB"
              value={field.maxSizeMb?.toString() || "10"}
              onChange={(e) =>
                onChange({ maxSizeMb: parseInt(e.target.value, 10) || 10 })
              }
            />
          </Box>
        </Flex>
      )}
    </Box>
  );
}

