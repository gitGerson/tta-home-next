"use client";

import { useId, type ReactNode } from "react";
import { Select } from "@radix-ui/themes";
import { FormGroup } from "./FormGroup";

export interface FormSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface FormSelectProps {
  id?: string;
  name?: string;
  label?: string;
  value: string;
  onChange: (value: string) => void;
  options: FormSelectOption[];
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  error?: string | null;
  help?: ReactNode;
  labelAside?: ReactNode;
  size?: "1" | "2" | "3";
}

export function FormSelect({
  id,
  name,
  label,
  value,
  onChange,
  options,
  placeholder = "Select an option",
  required = false,
  disabled = false,
  error,
  help,
  labelAside,
  size = "2",
}: FormSelectProps) {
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
      <Select.Root
        size={size}
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        name={name}
        required={required}
      >
        <Select.Trigger
          id={fieldId}
          placeholder={placeholder}
          color={error ? "red" : undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy || undefined}
          style={{ width: "100%" }}
        />
        <Select.Content>
          {options.map((opt) => (
            <Select.Item
              key={opt.value}
              value={opt.value}
              disabled={opt.disabled}
            >
              {opt.label}
            </Select.Item>
          ))}
        </Select.Content>
      </Select.Root>
    </FormGroup>
  );
}
