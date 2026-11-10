"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Box,
  Flex,
  Text,
  Button,
  Badge,
  Callout,
  Grid,
} from "@radix-ui/themes";
import {
  Shield,
  Plus,
  Edit2,
  Trash2,
  RotateCw,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Sparkles,
  Users as UsersIcon,
  ShieldCheck,
} from "lucide-react";
import { ConfirmDialog } from "@/components/overlays/ConfirmDialog";
import { RoleModal } from "./RoleModal";
import {
  listRolesAction,
  listPermissionsAction,
  deleteRoleAction,
  seedRbacAction,
  getRbacCapabilitiesAction,
} from "../actions";
import { ROLES } from "../constants";
import type { RoleDTO, PermissionDTO } from "../types";

const SYSTEM_ROLES: string[] = [
  ROLES.SUPER_ADMIN,
];

export function RolesTab() {
  const [roles, setRoles] = useState<RoleDTO[]>([]);
  const [permissions, setPermissions] = useState<PermissionDTO[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSeeding, setIsSeeding] = useState(false);
  // Seeding is super_admin-only; hidden until the server confirms the capability
  const [canSeedDefaults, setCanSeedDefaults] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Role Modal state (create / edit)
  const [selectedRole, setSelectedRole] = useState<RoleDTO | null>(null);
  const [isRoleModalOpen, setIsRoleModalOpen] = useState(false);

  // Delete confirm state
  const [roleToDelete, setRoleToDelete] = useState<RoleDTO | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const showFeedback = (text: string, type: "success" | "error" = "success") => {
    setFeedback({ text, type });
    setTimeout(() => setFeedback(null), 4000);
  };

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [rolesRes, permsRes] = await Promise.all([
        listRolesAction(),
        listPermissionsAction(),
      ]);

      if (rolesRes.success && rolesRes.data) {
        setRoles(rolesRes.data);
      } else {
        showFeedback(rolesRes.message || "Failed to load roles", "error");
      }

      if (permsRes.success && permsRes.data) {
        setPermissions(permsRes.data);
      }
    } catch {
      showFeedback("Failed to load roles and permissions", "error");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let ignore = false;
    async function init() {
      try {
        const [rolesRes, permsRes, capsRes] = await Promise.all([
          listRolesAction(),
          listPermissionsAction(),
          getRbacCapabilitiesAction(),
        ]);

        if (ignore) return;
        setCanSeedDefaults(Boolean(capsRes.success && capsRes.data?.canSeedDefaults));
        if (rolesRes.success && rolesRes.data) {
          setRoles(rolesRes.data);
        } else {
          showFeedback(rolesRes.message || "Failed to load roles", "error");
        }

        if (permsRes.success && permsRes.data) {
          setPermissions(permsRes.data);
        }
      } catch {
        if (!ignore) showFeedback("Failed to load roles and permissions", "error");
      } finally {
        if (!ignore) setIsLoading(false);
      }
    }

    void init();
    return () => {
      ignore = true;
    };
  }, []);

  const handleCreateRole = () => {
    setSelectedRole(null);
    setIsRoleModalOpen(true);
  };

  const handleEditRole = (role: RoleDTO) => {
    setSelectedRole(role);
    setIsRoleModalOpen(true);
  };

  const handleRoleSaved = (savedRole: RoleDTO, isNew: boolean) => {
    showFeedback(
      isNew
        ? `Role "${savedRole.name}" created successfully!`
        : `Role "${savedRole.name}" updated successfully!`,
      "success"
    );
    void fetchData();
  };

  const handleDeleteRole = async () => {
    if (!roleToDelete) return;
    setIsDeleting(true);

    try {
      const res = await deleteRoleAction(roleToDelete.id);
      if (res.success) {
        showFeedback(`Role "${roleToDelete.name}" deleted successfully.`, "success");
        setRoleToDelete(null);
        void fetchData();
      } else {
        showFeedback(res.message || "Cannot delete role", "error");
      }
    } catch {
      showFeedback("Network error while deleting role", "error");
    } finally {
      setIsDeleting(false);
    }
  };

  const handleSeedDefaults = async () => {
    setIsSeeding(true);
    try {
      const res = await seedRbacAction();
      if (res.success) {
        showFeedback(res.message || "Default RBAC seeded successfully!", "success");
        void fetchData();
      } else {
        showFeedback(res.message || "Failed to seed RBAC", "error");
      }
    } catch {
      showFeedback("Network error while seeding RBAC", "error");
    } finally {
      setIsSeeding(false);
    }
  };

  return (
    <Box>
      {/* Toast Feedback */}
      {feedback && (
        <Box mb="4">
          <Callout.Root color={feedback.type === "success" ? "jade" : "red"} size="1">
            <Callout.Icon>
              {feedback.type === "success" ? (
                <CheckCircle2 size={16} />
              ) : (
                <AlertCircle size={16} />
              )}
            </Callout.Icon>
            <Callout.Text size="2">{feedback.text}</Callout.Text>
          </Callout.Root>
        </Box>
      )}

      {/* Toolbar */}
      <Flex
        direction={{ initial: "column", sm: "row" }}
        align={{ initial: "stretch", sm: "center" }}
        justify="between"
        gap="3"
        mb="4"
      >
        <Flex direction="column" gap="0">
          <Text size="3" weight="bold">
            Roles & Domain Access
          </Text>
          <Text size="1" color="gray">
            Configure system roles and define granular permission boundaries for CRM agents.
          </Text>
        </Flex>

        <Flex align="center" gap="2" wrap="wrap">
          <Button
            variant="soft"
            color="gray"
            onClick={() => fetchData()}
            disabled={isLoading}
            aria-label="Refresh roles"
          >
            <RotateCw size={14} className={isLoading ? "animate-spin" : ""} />
            <span>Refresh</span>
          </Button>

          {canSeedDefaults && (
            <Button
              variant="soft"
              color="amber"
              onClick={handleSeedDefaults}
              disabled={isSeeding || isLoading}
            >
              {isSeeding ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Sparkles size={14} />
              )}
              <span>Seed Defaults</span>
            </Button>
          )}

          <Button color="jade" onClick={handleCreateRole}>
            <Plus size={14} />
            <span>New Role</span>
          </Button>
        </Flex>
      </Flex>

      {/* Loading state */}
      {isLoading && roles.length === 0 ? (
        <Flex align="center" justify="center" gap="2" py="9">
          <Loader2 size={20} className="animate-spin" style={{ color: "var(--jade-11)" }} />
          <Text size="2" color="gray">
            Loading roles and permissions...
          </Text>
        </Flex>
      ) : roles.length === 0 ? (
        <Box
          p="6"
          style={{
            border: "1px dashed var(--gray-a6)",
            borderRadius: "8px",
            textAlign: "center",
          }}
        >
          <Shield size={36} style={{ margin: "0 auto 8px auto", color: "var(--gray-8)" }} />
          <Text size="3" weight="medium" color="gray">
            No roles found in database
          </Text>
          <Text size="2" color="gray" mt="1" mb="4">
            {canSeedDefaults
              ? "Get started by seeding initial CRM roles and permissions or create a custom role."
              : "Create a custom role, or ask a super admin to seed the default CRM roles."}
          </Text>
          {canSeedDefaults && (
            <Button color="jade" onClick={handleSeedDefaults} disabled={isSeeding}>
              <Sparkles size={14} />
              <span>Seed Default CRM Roles</span>
            </Button>
          )}
        </Box>
      ) : (
        /* Roles Grid */
        <Grid columns={{ initial: "1", md: "2", xl: "3" }} gap="4">
          {roles.map((role) => {
            const isSystemRole = SYSTEM_ROLES.includes(role.name);
            const permissionsList = role.permissions || [];

            return (
              <Box
                key={role.id}
                p="4"
                style={{
                  display: "flex",
                  flexDirection: "column",
                  justifyContent: "space-between",
                  backgroundColor: "var(--color-surface)",
                  border: "1px solid var(--gray-a3)",
                  borderRadius: "8px",
                  transition: "border-color 0.15s ease",
                }}
              >
                <Flex direction="column" gap="3">
                  {/* Card Header */}
                  <Flex justify="between" align="start" gap="2">
                    <Flex align="center" gap="3">
                      <div
                        style={{
                          width: "34px",
                          height: "34px",
                          borderRadius: "6px",
                          backgroundColor: isSystemRole ? "var(--jade-a3)" : "var(--gray-a2)",
                          color: isSystemRole ? "var(--jade-11)" : "var(--gray-11)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          flexShrink: 0,
                        }}
                      >
                        <ShieldCheck size={18} />
                      </div>
                      <Flex direction="column" gap="0">
                        <Flex align="center" gap="2">
                          <Text size="2" weight="bold">
                            {role.name}
                          </Text>
                          <Badge
                            size="1"
                            color={isSystemRole ? "jade" : "blue"}
                            variant="surface"
                          >
                            {isSystemRole ? "System Default" : "Custom Role"}
                          </Badge>
                        </Flex>
                        <Text size="1" color="gray">
                          {role.description || "No description provided"}
                        </Text>
                      </Flex>
                    </Flex>
                  </Flex>

                  {/* Role Meta stats */}
                  <Flex gap="4" align="center" pt="1">
                    <Flex align="center" gap="1">
                      <UsersIcon size={13} style={{ color: "var(--gray-9)" }} />
                      <Text size="1" color="gray" className="tabular-nums">
                        <strong style={{ color: "var(--gray-12)" }}>
                          {role.userCount ?? 0}
                        </strong>{" "}
                        assigned users
                      </Text>
                    </Flex>
                    <Flex align="center" gap="1">
                      <Shield size={13} style={{ color: "var(--jade-10)" }} />
                      <Text size="1" color="gray" className="tabular-nums">
                        <strong style={{ color: "var(--gray-12)" }}>
                          {permissionsList.length}
                        </strong>{" "}
                        permissions
                      </Text>
                    </Flex>
                  </Flex>

                  {/* Permissions sample chips */}
                  <Box pt="1">
                    <Text size="1" weight="medium" color="gray" mb="1" as="div">
                      Granted Permissions:
                    </Text>
                    <Flex wrap="wrap" gap="1">
                      {role.name === ROLES.SUPER_ADMIN ? (
                        <Badge size="1" color="purple">
                          All Permissions Granted (Full Access Bypass)
                        </Badge>
                      ) : permissionsList.length > 0 ? (
                        <>
                          {permissionsList.slice(0, 4).map((p) => (
                            <Badge
                              key={p.id}
                              size="1"
                              color="jade"
                              style={{ fontFamily: "monospace" }}
                            >
                              {p.name}
                            </Badge>
                          ))}
                          {permissionsList.length > 4 && (
                            <Badge size="1" color="gray">
                              +{permissionsList.length - 4} more
                            </Badge>
                          )}
                        </>
                      ) : (
                        <Text size="1" color="gray" style={{ fontStyle: "italic" }}>
                          No explicit permissions assigned
                        </Text>
                      )}
                    </Flex>
                  </Box>
                </Flex>

                {/* Card Actions Footer */}
                <Flex
                  justify="end"
                  align="center"
                  gap="2"
                  mt="4"
                  pt="3"
                  style={{ borderTop: "1px solid var(--gray-a3)" }}
                >
                  <Button
                    variant="soft"
                    color="gray"
                    size="1"
                    onClick={() => handleEditRole(role)}
                  >
                    <Edit2 size={13} />
                    <span>Edit Permissions</span>
                  </Button>

                  {!isSystemRole && (
                    <Button
                      variant="soft"
                      color="red"
                      size="1"
                      onClick={() => setRoleToDelete(role)}
                    >
                      <Trash2 size={13} />
                      <span>Delete</span>
                    </Button>
                  )}
                </Flex>
              </Box>
            );
          })}
        </Grid>
      )}

      {/* Role Create / Edit Modal */}
      <RoleModal
        open={isRoleModalOpen}
        onOpenChange={setIsRoleModalOpen}
        role={selectedRole}
        permissions={permissions}
        onSuccess={handleRoleSaved}
      />

      {/* Confirm Delete Dialog */}
      <ConfirmDialog
        open={Boolean(roleToDelete)}
        onOpenChange={(open) => {
          if (!open) setRoleToDelete(null);
        }}
        title={`Delete Role "${roleToDelete?.name}"?`}
        description="Are you sure you want to delete this custom role? Users currently assigned to this role will lose its permissions immediately."
        confirmLabel="Yes, Delete Role"
        cancelLabel="Cancel"
        color="red"
        busy={isDeleting}
        onConfirm={handleDeleteRole}
      />
    </Box>
  );
}
