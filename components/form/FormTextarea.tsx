"use client";

import { useId, type ReactNode } from "react";
import { TextArea } from "@radix-ui/themes";
import { FormGroup } from "./FormGroup";

export interface FormTextareaProps {
  id?: string;
  name?: string;
  label?: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  rows?: number;
  required?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  maxLength?: number;
  error?: string | null;
  help?: ReactNode;
  labelAside?: ReactNode;
  size?: "1" | "2" | "3";
}

export function FormTextarea({
  id,
  name,
  label,
  value,
  onChange,
  placeholder,
  rows = 3,
  required = false,
  disabled = false,
  readOnly = false,
  maxLength,
  error,
  help,
  labelAside,
  size = "2",
}: FormTextareaProps) {
  const autoId = useId();
  const fieldId = id ?? name ?? autoId;
  const describedBy = [help ? `${fieldId}-help` : null, error ? `${fieldId}-error` : null]
    .filter(Boolean)
    .join(" ");

  return (
    <FormGroup
      htmlFor={fieldId}
      label={label}
      required={required}
      error={error}
      help={help}
      labelAside={labelAside}
    >
      <TextArea
        id={fieldId}
        name={name}
        size={size}
        rows={rows}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        required={required}
        disabled={disabled}
        readOnly={readOnly}
        maxLength={maxLength}
        color={error ? "red" : undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
      />
    </FormGroup>
  );
}
