"use client";

import { useState } from "react";
import { Flex, Box, Text, TextField, Button, Checkbox, Badge, Callout } from "@radix-ui/themes";
import {
  AlertCircle,
  Check,
  Loader2,
  LogOut,
  Power,
  Shield,
  User as UserIcon,
  UserCheck,
  UserX,
} from "lucide-react";
import { AppDialog } from "@/components/overlays/AppDialog";
import {
  revokeUserSessionsAction,
  setUserActiveAction,
  updateManagedUserAction,
} from "../actions";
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
  const [displayName, setDisplayName] = useState("");
  const [phone, setPhone] = useState("");
  const [selectedRoleIds, setSelectedRoleIds] = useState<number[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Account access (disable / sign out everywhere) with inline confirmation
  const [pendingAccessAction, setPendingAccessAction] = useState<
    "disable" | "enable" | "signout" | null
  >(null);
  const [isAccessBusy, setIsAccessBusy] = useState(false);
  const [accessNotice, setAccessNotice] = useState<string | null>(null);

  // Sync state with props during render without triggering effect cascaded renders
  const [prevOpen, setPrevOpen] = useState(open);
  const [prevUser, setPrevUser] = useState(user);

  if (open !== prevOpen || user !== prevUser) {
    setPrevOpen(open);
    setPrevUser(user);
    if (user && open) {
      setName(user.name);
      setDisplayName(user.displayName || "");
      setPhone(user.phone || "");
      const matchingIds = roles
        .filter((r) => user.roles.includes(r.name))
        .map((r) => r.id);
      setSelectedRoleIds(matchingIds);
      setErrorMessage(null);
      setPendingAccessAction(null);
      setAccessNotice(null);
    }
  }

  const handleConfirmAccessAction = async () => {
    if (!user || !pendingAccessAction || isAccessBusy) return;
    setIsAccessBusy(true);
    setErrorMessage(null);
    setAccessNotice(null);
    try {
      const res =
        pendingAccessAction === "signout"
          ? await revokeUserSessionsAction(user.id)
          : await setUserActiveAction(user.id, pendingAccessAction === "enable");
      if (!res.success) {
        setErrorMessage(res.message || "Failed to update account access.");
        return;
      }
      setAccessNotice(res.message || "Account access updated.");
      if (pendingAccessAction !== "signout") {
        onSuccess({ ...user, isActive: pendingAccessAction === "enable" });
      }
      setPendingAccessAction(null);
    } catch {
      setErrorMessage("An unexpected network error occurred.");
    } finally {
      setIsAccessBusy(false);
    }
  };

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
        displayName: displayName.trim() ? displayName.trim() : null,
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
                  {!user.isActive && (
                    <Badge color="red" size="1">
                      Disabled
                    </Badge>
                  )}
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
              Display Name (Live Chat)
            </Text>
            <TextField.Root
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder={name || "e.g. Budi - Customer Care"}
              maxLength={100}
              disabled={isSubmitting}
            />
            <Text size="1" color="gray">
              Shown to customers and agents in live chat. Defaults to full name if empty.
            </Text>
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

          {/* Account access */}
          <Flex direction="column" gap="2">
            <Flex align="center" gap="2">
              <Power size={16} style={{ color: "var(--gray-11)" }} />
              <Text size="2" weight="medium">
                Account Access
              </Text>
            </Flex>
            <Text size="1" color="gray">
              {user.isActive
                ? "Disabling blocks sign-in and immediately signs this user out of every device, including live chat."
                : "This account is disabled and cannot sign in."}
            </Text>

            {accessNotice && (
              <Callout.Root color="jade" size="1">
                <Callout.Icon>
                  <Check size={14} />
                </Callout.Icon>
                <Callout.Text size="1">{accessNotice}</Callout.Text>
              </Callout.Root>
            )}

            {pendingAccessAction ? (
              <Callout.Root color={pendingAccessAction === "enable" ? "jade" : "red"} size="1" role="alertdialog">
                <Callout.Icon>
                  <AlertCircle size={14} />
                </Callout.Icon>
                <Flex direction="column" gap="2">
                  <Callout.Text size="1">
                    {pendingAccessAction === "disable" &&
                      `Disable @${user.username}? They will be signed out everywhere and cannot sign in until re-enabled.`}
                    {pendingAccessAction === "enable" && `Re-enable @${user.username}? They will be able to sign in again.`}
                    {pendingAccessAction === "signout" &&
                      `Sign @${user.username} out of all devices? They can sign in again immediately.`}
                  </Callout.Text>
                  <Flex gap="2">
                    <Button
                      type="button"
                      size="1"
                      color={pendingAccessAction === "enable" ? "jade" : "red"}
                      disabled={isAccessBusy}
                      onClick={handleConfirmAccessAction}
                    >
                      {isAccessBusy ? <Loader2 size={12} className="animate-spin" /> : "Confirm"}
                    </Button>
                    <Button
                      type="button"
                      size="1"
                      variant="soft"
                      color="gray"
                      disabled={isAccessBusy}
                      onClick={() => setPendingAccessAction(null)}
                    >
                      Cancel
                    </Button>
                  </Flex>
                </Flex>
              </Callout.Root>
            ) : (
              <Flex gap="2" wrap="wrap">
                {user.isActive ? (
                  <Button
                    type="button"
                    size="1"
                    variant="soft"
                    color="red"
                    disabled={isSubmitting}
                    onClick={() => setPendingAccessAction("disable")}
                  >
                    <UserX size={14} />
                    Disable account
                  </Button>
                ) : (
                  <Button
                    type="button"
                    size="1"
                    variant="soft"
                    color="jade"
                    disabled={isSubmitting}
                    onClick={() => setPendingAccessAction("enable")}
                  >
                    <UserCheck size={14} />
                    Enable account
                  </Button>
                )}
                <Button
                  type="button"
                  size="1"
                  variant="soft"
                  color="gray"
                  disabled={isSubmitting || !user.isActive}
                  onClick={() => setPendingAccessAction("signout")}
                >
                  <LogOut size={14} />
                  Sign out all devices
                </Button>
              </Flex>
            )}
          </Flex>
        </Flex>
      </form>
    </AppDialog>
  );
}
