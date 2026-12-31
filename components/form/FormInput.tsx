"use client";

import { useId, type ReactNode } from "react";
import { Box, Flex, TextField } from "@radix-ui/themes";
import { FormGroup } from "./FormGroup";

export type FormInputType =
  | "text"
  | "email"
  | "password"
  | "url"
  | "number"
  | "date"
  | "datetime-local"
  | "time"
  | "tel"
  | "search";

export interface FormInputProps {
  id?: string;
  name?: string;
  label?: string;
  type?: FormInputType;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  autoFocus?: boolean;
  maxLength?: number;
  min?: string | number;
  max?: string | number;
  step?: string | number;
  error?: string | null;
  help?: ReactNode;
  labelAside?: ReactNode;
  leftSlot?: ReactNode;
  rightSlot?: ReactNode;
  /** Optional sibling button/action beside the input (e.g. Generate slug) */
  action?: ReactNode;
  size?: "1" | "2" | "3";
}

export function FormInput({
  id,
  name,
  label,
  type = "text",
  value,
  onChange,
  placeholder,
  required = false,
  disabled = false,
  readOnly = false,
  autoFocus = false,
  maxLength,
  min,
  max,
  step,
  error,
  help,
  labelAside,
  leftSlot,
  rightSlot,
  action,
  size = "2",
}: FormInputProps) {
  const autoId = useId();
  const fieldId = id ?? name ?? autoId;
  const describedBy = [help ? `${fieldId}-help` : null, error ? `${fieldId}-error` : null]
    .filter(Boolean)
    .join(" ");

  const inputEl = (
    <TextField.Root
      id={fieldId}
      name={name}
      type={type}
      size={size}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      placeholder={placeholder}
      required={required}
      disabled={disabled}
      readOnly={readOnly}
      autoFocus={autoFocus}
      maxLength={maxLength}
      min={min}
      max={max}
      step={step}
      color={error ? "red" : undefined}
      aria-invalid={error ? true : undefined}
      aria-describedby={describedBy || undefined}
    >
      {leftSlot && <TextField.Slot side="left">{leftSlot}</TextField.Slot>}
      {rightSlot && <TextField.Slot side="right">{rightSlot}</TextField.Slot>}
    </TextField.Root>
  );

  return (
    <FormGroup
      htmlFor={fieldId}
      label={label}
      required={required}
      error={error}
      help={help}
      labelAside={labelAside}
    >
      {action ? (
        <Flex gap="2" align="center">
          <Box style={{ flex: 1, minWidth: 0 }}>{inputEl}</Box>
          {action}
        </Flex>
      ) : (
        inputEl
      )}
    </FormGroup>
  );
}
