"use client";

import { useId, type ReactNode } from "react";
import { Flex, Switch, Text } from "@radix-ui/themes";

export interface FormSwitchProps {
  id?: string;
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  error?: string | null;
  help?: ReactNode;
  /** Wrap switch inside a subtle bordered card row (default: true) */
  card?: boolean;
  color?: "jade" | "red" | "amber" | "blue" | "gray";
}

export function FormSwitch({
  id,
  label,
  description,
  checked,
  onChange,
  disabled = false,
  error,
  help,
  card = true,
  color = "jade",
}: FormSwitchProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;

  const row = (
    <Flex
      align="center"
      justify="between"
      gap="3"
      px={card ? "3" : "0"}
      py={card ? "2" : "0"}
      style={
        card
          ? {
              borderRadius: "8px",
              border: "1px solid var(--gray-a4)",
              backgroundColor: "var(--gray-a2)",
            }
          : undefined
      }
    >
      <Flex direction="column" gap="0">
        <Text as="label" htmlFor={fieldId} size="2" weight="medium" style={{ cursor: disabled ? "not-allowed" : "pointer" }}>
          {label}
        </Text>
        {description && (
          <Text size="1" color="gray">
            {description}
          </Text>
        )}
      </Flex>
      <Switch
        id={fieldId}
        checked={checked}
        onCheckedChange={onChange}
        disabled={disabled}
        color={color}
        style={{ cursor: disabled ? "not-allowed" : "pointer", flexShrink: 0 }}
      />
    </Flex>
  );

  if (!error && !help) return row;

  return (
    <Flex direction="column" gap="1">
      {row}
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
