"use client";

import { useState } from "react";
import { Flex, Box, Text, TextField, Button, Checkbox, Badge, Callout } from "@radix-ui/themes";
import { AlertCircle, Check, Loader2, Shield, User as UserIcon } from "lucide-react";
import { AppDialog } from "@/components/overlays/AppDialog";
import { updateManagedUserAction } from "../actions";
import type { UserListItemDTO } from "../types";
import type { RoleDTO } from "@/modules/rbac/types";

interface EditUserModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: UserListItemDTO | null;
  roles: RoleDTO[];
  onSuccess: (updatedUser: UserListItemDTO) => void;
}

export function EditUserModal({
  open,
  onOpenChange,
  user,
  roles,
  onSuccess,
}: EditUserModalProps) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [selectedRoleIds, setSelectedRoleIds] = useState<number[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Sync state with props during render without triggering effect cascaded renders
  const [prevOpen, setPrevOpen] = useState(open);
  const [prevUser, setPrevUser] = useState(user);

  if (open !== prevOpen || user !== prevUser) {
    setPrevOpen(open);
    setPrevUser(user);
    if (user && open) {
      setName(user.name);
      setPhone(user.phone || "");
      const matchingIds = roles
        .filter((r) => user.roles.includes(r.name))
        .map((r) => r.id);
      setSelectedRoleIds(matchingIds);
      setErrorMessage(null);
    }
  }

  const handleToggleRole = (roleId: number) => {
    setSelectedRoleIds((prev) =>
      prev.includes(roleId) ? prev.filter((id) => id !== roleId) : [...prev, roleId]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      const res = await updateManagedUserAction(user.id, {
        name: name.trim(),
        phone: phone.trim() ? phone.trim() : null,
        roleIds: selectedRoleIds,
      });

      if (res.success && res.data) {
        onSuccess(res.data);
        onOpenChange(false);
      } else {
        setErrorMessage(res.message || "Failed to update user");
      }
    } catch {
      setErrorMessage("An unexpected network error occurred.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!user) return null;

  return (
    <AppDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Edit User Account"
      description={`Manage profile details and access roles for @${user.username}`}
      maxWidth="540px"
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
            form="edit-user-form"
            color="jade"
            disabled={isSubmitting}
            style={{ minWidth: "100px" }}
          >
            {isSubmitting ? (
              <Flex align="center" gap="2">
                <Loader2 size={14} className="animate-spin" />
                <span>Saving...</span>
              </Flex>
            ) : (
              <Flex align="center" gap="1">
                <Check size={14} />
                <span>Save Changes</span>
              </Flex>
            )}
          </Button>
        </Flex>
      }
    >
      <form id="edit-user-form" onSubmit={handleSubmit}>
        <Flex direction="column" gap="4">
          {errorMessage && (
            <Callout.Root color="red" size="1">
              <Callout.Icon>
                <AlertCircle size={14} />
              </Callout.Icon>
              <Callout.Text size="1">{errorMessage}</Callout.Text>
            </Callout.Root>
          )}

          {/* User metadata header */}
          <Box p="3" style={{ backgroundColor: "var(--gray-a2)", borderRadius: "8px" }}>
            <Flex align="center" gap="3">
              <div
                style={{
                  width: "40px",
                  height: "40px",
                  borderRadius: "50%",
                  backgroundColor: "var(--jade-a3)",
                  color: "var(--jade-11)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontWeight: 600,
                  fontSize: "14px",
                }}
              >
                {user.name ? user.name.slice(0, 2).toUpperCase() : <UserIcon size={18} />}
              </div>
              <Flex direction="column" gap="1">
                <Flex align="center" gap="2">
                  <Text weight="medium" size="2">
                    {user.name}
                  </Text>
                  <Badge color={user.domain ? "blue" : "gray"} size="1">
                    {user.domain ? "LDAP Account" : "Local Account"}
                  </Badge>
                </Flex>
                <Text size="1" color="gray">
                  {user.email} &bull; @{user.username}
                </Text>
              </Flex>
            </Flex>
          </Box>

          {/* Form fields */}
          <Flex direction="column" gap="1">
            <Text as="label" size="2" weight="medium">
              Full Name
            </Text>
            <TextField.Root
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Budi Santoso"
              required
              disabled={isSubmitting}
            />
          </Flex>

          <Flex direction="column" gap="1">
            <Text as="label" size="2" weight="medium">
              Phone Number
            </Text>
            <TextField.Root
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="e.g. +628123456789"
              disabled={isSubmitting}
            />
          </Flex>

          {/* Roles selection */}
          <Flex direction="column" gap="2">
            <Flex align="center" gap="2">
              <Shield size={16} style={{ color: "var(--gray-11)" }} />
              <Text size="2" weight="medium">
                Assigned Roles
              </Text>
            </Flex>
            <Text size="1" color="gray">
              Roles grant permissions across customer chats, tickets, bot editor, and management tools.
            </Text>

            <Flex direction="column" gap="2" mt="1">
              {roles.map((r) => {
                const checked = selectedRoleIds.includes(r.id);
                return (
                  <label
                    key={r.id}
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: "10px",
                      padding: "8px 12px",
                      borderRadius: "6px",
                      border: checked ? "1px solid var(--jade-a5)" : "1px solid var(--gray-a3)",
                      backgroundColor: checked ? "var(--jade-a2)" : "transparent",
                      cursor: "pointer",
                      transition: "all 0.15s ease",
                    }}
                  >
                    <div style={{ marginTop: "2px" }}>
                      <Checkbox
                        checked={checked}
                        onCheckedChange={() => handleToggleRole(r.id)}
                        disabled={isSubmitting}
                      />
                    </div>
                    <Flex direction="column" gap="0">
                      <Flex align="center" gap="2">
                        <Text size="2" weight="medium">
                          {r.name}
                        </Text>
                        <Badge size="1" color={checked ? "jade" : "gray"}>
                          {r.permissions?.length || 0} permissions
                        </Badge>
                      </Flex>
                      {r.description && (
                        <Text size="1" color="gray">
                          {r.description}
                        </Text>
                      )}
                    </Flex>
                  </label>
                );
              })}
            </Flex>
          </Flex>
        </Flex>
      </form>
    </AppDialog>
  );
}
