"use client";

import { useState, useMemo } from "react";
import {
  Flex,
  Box,
  Text,
  TextField,
  TextArea,
  Button,
  Checkbox,
  Badge,
  Callout,
} from "@radix-ui/themes";
import {
  AlertCircle,
  Check,
  Loader2,
  Shield,
  CheckSquare,
  Square,
} from "lucide-react";
import { AppDialog } from "@/components/overlays/AppDialog";
import { createRoleAction, updateRoleAction } from "../actions";
import type { RoleDTO, PermissionDTO } from "../types";

interface RoleModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  role: RoleDTO | null; // null for Create, RoleDTO for Edit
  permissions: PermissionDTO[];
  onSuccess: (savedRole: RoleDTO, isNew: boolean) => void;
}

// Group definitions for clean UI presentation (only for existing modules)
const PERMISSION_DOMAINS: { key: string; label: string; prefix: string }[] = [
  { key: "users", label: "Users Management", prefix: "users." },
  { key: "roles", label: "Roles Management", prefix: "roles." },
  { key: "webhook", label: "Webhook Integration", prefix: "webhook." },
  { key: "conversations", label: "Live Chat & Conversations", prefix: "conversations." },
  { key: "canned_responses", label: "Template Responses", prefix: "canned_responses." },
  { key: "forms", label: "Form Templates", prefix: "forms." },
  { key: "tickets", label: "Tickets Management", prefix: "tickets." },
  { key: "chatbot", label: "Chatbot & Flow Builder", prefix: "chatbot." },
  { key: "agents", label: "Agent Management", prefix: "agents." },
  { key: "office_hours", label: "Office Hours & Response", prefix: "office_hours." },
  { key: "tnc", label: "Terms & Conditions (T&C)", prefix: "tnc." },
  { key: "work_orders", label: "HOME Work Orders", prefix: "work_orders." },
  { key: "reports", label: "Reporting & SLA Analytics", prefix: "reports." },
  { key: "notifications", label: "Push Notifications & PWA", prefix: "notifications." },
];

export function RoleModal({
  open,
  onOpenChange,
  role,
  permissions,
  onSuccess,
}: RoleModalProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [selectedPermissionIds, setSelectedPermissionIds] = useState<number[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const isEditMode = Boolean(role);

  // Sync form state during render
  const [prevOpen, setPrevOpen] = useState(open);
  const [prevRole, setPrevRole] = useState(role);

  if (open !== prevOpen || role !== prevRole) {
    setPrevOpen(open);
    setPrevRole(role);
    if (open) {
      setErrorMessage(null);
      if (role) {
        setName(role.name);
        setDescription(role.description || "");
        setSelectedPermissionIds(role.permissions?.map((p) => p.id) || []);
      } else {
        setName("");
        setDescription("");
        setSelectedPermissionIds([]);
      }
    }
  }

  // Group permissions by domain
  const groupedPermissions = useMemo(() => {
    const groups: Record<string, { label: string; items: PermissionDTO[] }> = {};

    PERMISSION_DOMAINS.forEach((domain) => {
      groups[domain.key] = {
        label: domain.label,
        items: [],
      };
    });

    permissions.forEach((perm) => {
      let matched = false;
      for (const domain of PERMISSION_DOMAINS) {
        if (perm.name.startsWith(domain.prefix)) {
          groups[domain.key].items.push(perm);
          matched = true;
          break;
        }
      }
      if (!matched) {
        if (!groups["other"]) {
          groups["other"] = { label: "General & Other", items: [] };
        }
        groups["other"].items.push(perm);
      }
    });

    // Filter out empty groups
    return Object.entries(groups).filter(([, g]) => g.items.length > 0);
  }, [permissions]);

  const handleTogglePermission = (id: number) => {
    setSelectedPermissionIds((prev) =>
      prev.includes(id) ? prev.filter((pId) => pId !== id) : [...prev, id]
    );
  };

  const handleSelectAll = () => {
    setSelectedPermissionIds(permissions.map((p) => p.id));
  };

  const handleDeselectAll = () => {
    setSelectedPermissionIds([]);
  };

  const handleToggleGroup = (groupItems: PermissionDTO[]) => {
    const groupIds = groupItems.map((p) => p.id);
    const allChecked = groupIds.every((id) => selectedPermissionIds.includes(id));

    if (allChecked) {
      setSelectedPermissionIds((prev) => prev.filter((id) => !groupIds.includes(id)));
    } else {
      setSelectedPermissionIds((prev) => Array.from(new Set([...prev, ...groupIds])));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      if (isEditMode && role) {
        const res = await updateRoleAction(role.id, {
          name: name.trim(),
          description: description.trim() || undefined,
          permissionIds: selectedPermissionIds,
        });

        if (res.success && res.data) {
          onSuccess(res.data, false);
          onOpenChange(false);
        } else {
          setErrorMessage(res.message || "Failed to update role");
        }
      } else {
        const res = await createRoleAction({
          name: name.trim(),
          description: description.trim() || undefined,
          permissionIds: selectedPermissionIds,
        });

        if (res.success && res.data) {
          onSuccess(res.data, true);
          onOpenChange(false);
        } else {
          setErrorMessage(res.message || "Failed to create role");
        }
      }
    } catch {
      setErrorMessage("An unexpected network error occurred.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AppDialog
      open={open}
      onOpenChange={onOpenChange}
      title={isEditMode ? `Edit Role: ${role?.name}` : "Create New Role"}
      description="Define role attributes and granted granular domain permissions"
      maxWidth="680px"
      footer={
        <Flex gap="3" justify="end" width="100%">
          <Button
            type="button"
            variant="soft"
            color="gray"
            disabled={isSubmitting}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            form="role-form"
            color="jade"
            disabled={isSubmitting}
            style={{ minWidth: "110px" }}
          >
            {isSubmitting ? (
              <Flex align="center" gap="2">
                <Loader2 size={14} className="animate-spin" />
                <span>Saving...</span>
              </Flex>
            ) : (
              <Flex align="center" gap="1">
                <Check size={14} />
                <span>{isEditMode ? "Save Changes" : "Create Role"}</span>
              </Flex>
            )}
          </Button>
        </Flex>
      }
    >
      <form id="role-form" onSubmit={handleSubmit}>
        <Flex direction="column" gap="4">
          {errorMessage && (
            <Callout.Root color="red" size="1">
              <Callout.Icon>
                <AlertCircle size={14} />
              </Callout.Icon>
              <Callout.Text size="1">{errorMessage}</Callout.Text>
            </Callout.Root>
          )}

          {/* Role details */}
          <Flex direction="column" gap="1">
            <Text as="label" size="2" weight="medium">
              Role Identifier / Name
            </Text>
            <TextField.Root
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. supervisor_produk or compliance_lead"
              required
              disabled={isSubmitting}
            />
            <Text size="1" color="gray">
              Unique system identifier used for access control and routing.
            </Text>
          </Flex>

          <Flex direction="column" gap="1">
            <Text as="label" size="2" weight="medium">
              Description (Optional)
            </Text>
            <TextArea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Responsible for inspecting escalations and managing team canned responses"
              disabled={isSubmitting}
              rows={2}
            />
          </Flex>

          {/* Permissions Grouping Header */}
          <Flex justify="between" align="center" pt="2" style={{ borderTop: "1px solid var(--gray-a3)" }}>
            <Flex align="center" gap="2">
              <Shield size={16} style={{ color: "var(--jade-11)" }} />
              <Text size="2" weight="medium">
                Granted Permissions
              </Text>
              <Badge size="1" color="jade" variant="surface">
                {selectedPermissionIds.length} of {permissions.length} selected
              </Badge>
            </Flex>

            <Flex gap="2">
              <Button
                type="button"
                variant="ghost"
                color="gray"
                size="1"
                onClick={handleSelectAll}
                disabled={isSubmitting}
              >
                <CheckSquare size={13} />
                <span>Select All</span>
              </Button>
              <Button
                type="button"
                variant="ghost"
                color="gray"
                size="1"
                onClick={handleDeselectAll}
                disabled={isSubmitting}
              >
                <Square size={13} />
                <span>Clear All</span>
              </Button>
            </Flex>
          </Flex>

          {/* Grouped Permissions Checkboxes */}
          <Flex direction="column" gap="3">
            {groupedPermissions.map(([groupKey, group]) => {
              const allChecked = group.items.every((p) => selectedPermissionIds.includes(p.id));
              const someChecked =
                !allChecked && group.items.some((p) => selectedPermissionIds.includes(p.id));

              return (
                <Box
                  key={groupKey}
                  p="3"
                  style={{
                    borderRadius: "6px",
                    border: "1px solid var(--gray-a3)",
                  }}
                >
                  <Flex justify="between" align="center" mb="2">
                    <Flex align="center" gap="2">
                      <Checkbox
                        checked={allChecked ? true : someChecked ? "indeterminate" : false}
                        onCheckedChange={() => handleToggleGroup(group.items)}
                        disabled={isSubmitting}
                      />
                      <Text size="2" weight="medium">
                        {group.label}
                      </Text>
                    </Flex>
                    <Text size="1" color="gray" className="tabular-nums">
                      {group.items.filter((p) => selectedPermissionIds.includes(p.id)).length} /{" "}
                      {group.items.length}
                    </Text>
                  </Flex>

                  <Flex direction="column" gap="1" pl="5">
                    {group.items.map((perm) => {
                      const isChecked = selectedPermissionIds.includes(perm.id);
                      return (
                        <label
                          key={perm.id}
                          style={{
                            display: "flex",
                            alignItems: "flex-start",
                            gap: "8px",
                            padding: "3px 6px",
                            borderRadius: "4px",
                            cursor: "pointer",
                            backgroundColor: isChecked ? "var(--jade-a2)" : "transparent",
                          }}
                        >
                          <div style={{ marginTop: "2px" }}>
                            <Checkbox
                              checked={isChecked}
                              onCheckedChange={() => handleTogglePermission(perm.id)}
                              disabled={isSubmitting}
                            />
                          </div>
                          <Flex direction="column" gap="0">
                            <Text size="2" weight="medium" style={{ fontFamily: "monospace" }}>
                              {perm.name}
                            </Text>
                            {perm.description && (
                              <Text size="1" color="gray">
                                {perm.description}
                              </Text>
                            )}
                          </Flex>
                        </label>
                      );
                    })}
                  </Flex>
                </Box>
              );
            })}
          </Flex>
        </Flex>
      </form>
    </AppDialog>
  );
}
