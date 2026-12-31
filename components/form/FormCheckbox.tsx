"use client";

import { useId, type ReactNode } from "react";
import { Checkbox, Flex, Text } from "@radix-ui/themes";

export interface FormCheckboxProps {
  id?: string;
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  error?: string | null;
  help?: ReactNode;
}

export function FormCheckbox({
  id,
  label,
  description,
  checked,
  onChange,
  disabled = false,
  error,
  help,
}: FormCheckboxProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;

  return (
    <Flex direction="column" gap="1">
      <Flex
        asChild
        align={description ? "start" : "center"}
        gap="2"
        style={{ cursor: disabled ? "not-allowed" : "pointer" }}
      >
        <label htmlFor={fieldId}>
          <Checkbox
            id={fieldId}
            checked={checked}
            onCheckedChange={(val) => onChange(Boolean(val))}
            disabled={disabled}
            color="jade"
            style={{ marginTop: description ? "2px" : 0 }}
          />
          <Flex direction="column" gap="0">
            <Text size="2" weight="medium">
              {label}
            </Text>
            {description && (
              <Text size="1" color="gray">
                {description}
              </Text>
            )}
          </Flex>
        </label>
      </Flex>

      {error && (
        <Text size="1" role="alert" style={{ color: "var(--red-11)" }}>
          {error}
        </Text>
      )}
      {help && (
        <Text size="1" color="gray" as="div">
          {help}
        </Text>
      )}
    </Flex>
  );
}
