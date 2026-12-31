"use client";

import type { ReactNode } from "react";
import { Flex, Text } from "@radix-ui/themes";

export interface FormGroupProps {
  /** HTML id matching the input element */
  htmlFor?: string;
  /** Visible field label */
  label?: string;
  /** Show required asterisk marker */
  required?: boolean;
  /** Inline validation error message */
  error?: string | null;
  /** Helper caption rendered under the input */
  help?: ReactNode;
  /** Optional element aligned to the right of the label row (e.g. action button) */
  labelAside?: ReactNode;
  children: ReactNode;
}

export function FormGroup({
  htmlFor,
  label,
  required = false,
  error,
  help,
  labelAside,
  children,
}: FormGroupProps) {
  return (
    <Flex direction="column" gap="1">
      {(label || labelAside) && (
        <Flex align="center" justify="between" gap="2">
          {label ? (
            <Text as="label" htmlFor={htmlFor} size="2" weight="medium">
              {label}
              {required && (
                <span style={{ color: "var(--red-10)", marginLeft: "2px" }} aria-hidden="true">
                  *
                </span>
              )}
            </Text>
          ) : (
            <span />
          )}
          {labelAside}
        </Flex>
      )}

      {children}

      {error && (
        <Text
          id={htmlFor ? `${htmlFor}-error` : undefined}
          size="1"
          role="alert"
          style={{ color: "var(--red-11)" }}
        >
          {error}
        </Text>
      )}

      {help && (
        <Text
          id={htmlFor ? `${htmlFor}-help` : undefined}
          size="1"
          color="gray"
          as="div"
        >
          {help}
        </Text>
      )}
    </Flex>
  );
}
