"use client";

import { useState, useEffect, useCallback } from "react";
import {
  Box,
  Flex,
  Text,
  TextField,
  Button,
  Table,
  Badge,
  Callout,
  Select,
} from "@radix-ui/themes";
import {
  Search,
  RotateCw,
  Edit2,
  Users as UsersIcon,
  AlertCircle,
  CheckCircle2,
  Loader2,
} from "lucide-react";
import { listUsersAction } from "../actions";
import { listRolesAction } from "@/modules/rbac/actions";
import { EditUserModal } from "./EditUserModal";
import type { UserListItemDTO } from "../types";
import type { RoleDTO } from "@/modules/rbac/types";

export function UsersTab() {
  const [users, setUsers] = useState<UserListItemDTO[]>([]);
  const [roles, setRoles] = useState<RoleDTO[]>([]);
  const [search, setSearch] = useState("");
  const [selectedRoleId, setSelectedRoleId] = useState<string>("all");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Edit modal state
  const [editingUser, setEditingUser] = useState<UserListItemDTO | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);

  const showFeedback = (text: string, type: "success" | "error" = "success") => {
    setFeedback({ text, type });
    setTimeout(() => setFeedback(null), 4000);
  };

  const fetchUsers = useCallback(async () => {
    setIsLoading(true);
    try {
      const roleIdFilter = selectedRoleId === "all" ? undefined : parseInt(selectedRoleId, 10);
      const res = await listUsersAction({
        search: search.trim() || undefined,
        roleId: roleIdFilter,
        page,
        limit: 15,
      });

      if (res.success && res.data) {
        setUsers(res.data.data);
        setTotalPages(res.data.totalPages || 1);
        setTotalCount(res.data.total);
      } else {
        showFeedback(res.message || "Failed to load users", "error");
      }
    } catch {
      showFeedback("Network error while loading users", "error");
    } finally {
      setIsLoading(false);
    }
  }, [search, selectedRoleId, page]);

  useEffect(() => {
    let ignore = false;
    async function loadRoles() {
      try {
        const res = await listRolesAction();
        if (!ignore && res.success && res.data) {
          setRoles(res.data);
        }
      } catch {
        // silently handle
      }
    }
    void loadRoles();
    return () => {
      ignore = true;
    };
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchUsers();
    }, 250);
    return () => clearTimeout(timer);
  }, [fetchUsers]);

  const handleUserUpdated = (updatedUser: UserListItemDTO) => {
    setUsers((prev) =>
      prev.map((u) => (u.id === updatedUser.id ? updatedUser : u))
    );
    showFeedback(`User ${updatedUser.name} updated successfully!`, "success");
  };

  const getRoleBadgeColor = (roleName: string) => {
    switch (roleName.toLowerCase()) {
      case "super_admin":
        return "purple";
      case "admin":
        return "jade";
      case "agent_produk":
        return "blue";
      case "agent_kuliner":
        return "amber";
      default:
        return "gray";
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
        style={{ width: "100%" }}
      >
        <Flex gap="3" align="center" style={{ flex: 1 }}>
          <TextField.Root
            placeholder="Search by name, username, or email..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            style={{ flex: 1, maxWidth: "460px" }}
          >
            <TextField.Slot>
              <Search size={15} style={{ color: "var(--gray-9)" }} />
            </TextField.Slot>
          </TextField.Root>

          <Select.Root
            value={selectedRoleId}
            onValueChange={(val) => {
              setSelectedRoleId(val);
              setPage(1);
            }}
          >
            <Select.Trigger placeholder="Filter by Role" style={{ minWidth: "150px" }} />
            <Select.Content>
              <Select.Item value="all">All Roles</Select.Item>
              {roles.map((r) => (
                <Select.Item key={r.id} value={r.id.toString()}>
                  {r.name}
                </Select.Item>
              ))}
            </Select.Content>
          </Select.Root>
        </Flex>

        <Flex align="center" gap="2" justify={{ initial: "end", sm: "start" }}>
          <Button
            variant="soft"
            color="gray"
            onClick={() => fetchUsers()}
            disabled={isLoading}
            aria-label="Refresh user list"
          >
            <RotateCw size={14} className={isLoading ? "animate-spin" : ""} />
            <span>Refresh</span>
          </Button>
        </Flex>
      </Flex>

      {/* User Table Card */}
      <Box
        style={{
          border: "1px solid var(--gray-a3)",
          borderRadius: "8px",
          backgroundColor: "var(--color-surface)",
          overflow: "hidden",
        }}
      >
        <Table.Root variant="surface">
          <Table.Header>
            <Table.Row>
              <Table.ColumnHeaderCell>User</Table.ColumnHeaderCell>
              <Table.ColumnHeaderCell>Display Name</Table.ColumnHeaderCell>
              <Table.ColumnHeaderCell>Contact</Table.ColumnHeaderCell>
              <Table.ColumnHeaderCell>Account Type</Table.ColumnHeaderCell>
              <Table.ColumnHeaderCell>Assigned Roles</Table.ColumnHeaderCell>
              <Table.ColumnHeaderCell>Registered</Table.ColumnHeaderCell>
              <Table.ColumnHeaderCell style={{ textAlign: "right" }}>Actions</Table.ColumnHeaderCell>
            </Table.Row>
          </Table.Header>

          <Table.Body>
            {isLoading && users.length === 0 ? (
              <Table.Row>
                <Table.Cell colSpan={7}>
                  <Flex align="center" justify="center" gap="2" py="6">
                    <Loader2 size={18} className="animate-spin" style={{ color: "var(--jade-11)" }} />
                    <Text size="2" color="gray">
                      Loading user accounts...
                    </Text>
                  </Flex>
                </Table.Cell>
              </Table.Row>
            ) : users.length === 0 ? (
              <Table.Row>
                <Table.Cell colSpan={7}>
                  <Flex direction="column" align="center" justify="center" py="8" gap="2">
                    <UsersIcon size={32} style={{ color: "var(--gray-8)" }} />
                    <Text size="2" weight="medium" color="gray">
                      No users found
                    </Text>
                    <Text size="1" color="gray">
                      {search ? "Try adjusting your search criteria" : "No users exist in the system yet"}
                    </Text>
                  </Flex>
                </Table.Cell>
              </Table.Row>
            ) : (
              users.map((user) => (
                <Table.Row key={user.id} align="center">
                  <Table.Cell>
                    <Flex align="center" gap="3">
                      <div
                        style={{
                          width: "34px",
                          height: "34px",
                          borderRadius: "50%",
                          backgroundColor: "var(--jade-a3)",
                          color: "var(--jade-11)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontWeight: 600,
                          fontSize: "13px",
                          flexShrink: 0,
                        }}
                      >
                        {user.name ? user.name.slice(0, 2).toUpperCase() : "U"}
                      </div>
                      <Flex direction="column" gap="0">
                        <Flex align="center" gap="2">
                          <Text size="2" weight="medium">
                            {user.name}
                          </Text>
                          {!user.isActive && (
                            <Badge color="red" size="1">
                              Disabled
                            </Badge>
                          )}
                        </Flex>
                        <Text size="1" color="gray">
                          @{user.username}
                        </Text>
                      </Flex>
                    </Flex>
                  </Table.Cell>

                  <Table.Cell>
                    {user.displayName ? (
                      <Text size="2" weight="medium">
                        {user.displayName}
                      </Text>
                    ) : (
                      <Text size="1" color="gray" style={{ fontStyle: "italic" }}>
                        {user.name} (default)
                      </Text>
                    )}
                  </Table.Cell>

                  <Table.Cell>
                    <Flex direction="column" gap="0">
                      <Text size="2">{user.email}</Text>
                      {user.phone ? (
                        <Text size="1" color="gray">
                          {user.phone}
                        </Text>
                      ) : (
                        <Text size="1" color="gray">
                          No phone
                        </Text>
                      )}
                    </Flex>
                  </Table.Cell>

                  <Table.Cell>
                    <Badge color={user.domain ? "blue" : "gray"} size="1">
                      {user.domain ? "Active Directory / LDAP" : "Local Database"}
                    </Badge>
                  </Table.Cell>

                  <Table.Cell>
                    <Flex wrap="wrap" gap="1">
                      {user.roles.length > 0 ? (
                        user.roles.map((r) => (
                          <Badge key={r} color={getRoleBadgeColor(r)} size="1">
                            {r}
                          </Badge>
                        ))
                      ) : (
                        <Text size="1" color="gray" style={{ fontStyle: "italic" }}>
                          No roles assigned
                        </Text>
                      )}
                    </Flex>
                  </Table.Cell>

                  <Table.Cell>
                    <Text size="1" color="gray" className="tabular-nums">
                      {new Date(user.createdAt).toLocaleDateString("id-ID", {
                        year: "numeric",
                        month: "short",
                        day: "numeric",
                      })}
                    </Text>
                  </Table.Cell>

                  <Table.Cell style={{ textAlign: "right" }}>
                    <Button
                      variant="soft"
                      color="gray"
                      size="1"
                      onClick={() => {
                        setEditingUser(user);
                        setIsEditModalOpen(true);
                      }}
                    >
                      <Edit2 size={13} />
                      <span>Edit</span>
                    </Button>
                  </Table.Cell>
                </Table.Row>
              ))
            )}
          </Table.Body>
        </Table.Root>

        {/* Pagination Bar */}
        <Flex
          justify="between"
          align="center"
          px="4"
          py="3"
          style={{ borderTop: "1px solid var(--gray-a3)", backgroundColor: "var(--gray-a1)" }}
        >
          <Text size="1" color="gray" className="tabular-nums">
            Showing {users.length} of {totalCount} users
          </Text>

          <Flex gap="2" align="center">
            <Button
              variant="soft"
              color="gray"
              size="1"
              disabled={page <= 1 || isLoading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Previous
            </Button>
            <Text size="1" color="gray" className="tabular-nums">
              Page {page} of {totalPages}
            </Text>
            <Button
              variant="soft"
              color="gray"
              size="1"
              disabled={page >= totalPages || isLoading}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </Flex>
        </Flex>
      </Box>

      {/* Edit User Modal */}
      <EditUserModal
        open={isEditModalOpen}
        onOpenChange={setIsEditModalOpen}
        user={editingUser}
        roles={roles}
        onSuccess={handleUserUpdated}
      />
    </Box>
  );
}
