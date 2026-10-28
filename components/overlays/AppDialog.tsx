"use client";

import type { ReactNode } from "react";
import { Dialog, Flex, Button, ScrollArea } from "@radix-ui/themes";
import { X } from "lucide-react";

export interface AppDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: string;
  children: ReactNode;
  footer?: ReactNode | null;
  maxWidth?: string;
}

export function AppDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  maxWidth = "640px",
}: AppDialogProps) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Content maxWidth={maxWidth}>
        <Flex align="start" justify="between" gap="3" mb="2">
          <div>
            <Dialog.Title mb={description ? "1" : "0"}>{title}</Dialog.Title>
            {description && (
              <Dialog.Description size="2" color="gray">
                {description}
              </Dialog.Description>
            )}
          </div>
          <Dialog.Close>
            <Button variant="ghost" color="gray" size="1" aria-label="Close dialog">
              <X size={16} />
            </Button>
          </Dialog.Close>
        </Flex>

        <ScrollArea type="auto" scrollbars="vertical" style={{ maxHeight: "65vh" }}>
          <Flex direction="column" gap="3" py="2">
            {children}
          </Flex>
        </ScrollArea>

        {footer !== null && (
          <Flex gap="3" mt="4" justify="end" align="center">
            {footer ?? (
              <Dialog.Close>
                <Button variant="soft" color="gray">
                  Close
                </Button>
              </Dialog.Close>
            )}
          </Flex>
        )}
      </Dialog.Content>
    </Dialog.Root>
  );
}

export default AppDialog;

