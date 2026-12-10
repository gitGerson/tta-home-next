"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronRight,
  Home,
  MessageSquare,
  Bot,
  Ticket,
  Settings,
  LogOut,
  X,
} from "lucide-react";
import { Box, Flex, Text, Tooltip, IconButton } from "@radix-ui/themes";
import { logoutAction } from "@/modules/auth/actions";
import { PwaNotificationController } from "@/modules/notifications/components/PwaNotificationController";
import { hasAnyPerm, ROUTE_PERMISSIONS } from "@/modules/rbac/navigation";
import { useSidebar } from "./SidebarContext";

interface NavItem {
  title: string;
  href: string;
  icon: typeof Home;
  requiredPermissions: readonly string[];
}

const navItems: NavItem[] = [
  { title: "Dashboard", href: "/", icon: Home, requiredPermissions: ROUTE_PERMISSIONS.dashboard },
  { title: "Live Chat", href: "/live-chat", icon: MessageSquare, requiredPermissions: ROUTE_PERMISSIONS.liveChat },
  { title: "Chatbot", href: "/chatbot", icon: Bot, requiredPermissions: ROUTE_PERMISSIONS.chatbot },
  { title: "Tickets", href: "/tickets", icon: Ticket, requiredPermissions: ROUTE_PERMISSIONS.tickets },
  { title: "Settings", href: "/settings", icon: Settings, requiredPermissions: ROUTE_PERMISSIONS.settings },
];

export function Sidebar({
  userId,
  permissions = [],
}: {
  userId?: number | null;
  permissions?: string[];
}) {
  const visibleNavItems = navItems.filter((item) =>
    hasAnyPerm(permissions, item.requiredPermissions)
  );
  const [collapsed, setCollapsed] = useState(false);
  const [hoveredNav, setHoveredNav] = useState<string | null>(null);
  const { isMobileOpen, closeMobileSidebar } = useSidebar();
  const pathname = usePathname();

  const easeCurve = "cubic-bezier(0.4, 0, 0.2, 1)";
  const transitionDuration = "0.2s";

  return (
    <>
      {/* ========================================================================= */}
      {/* 1. MOBILE OFF-CANVAS DRAWER (< 768px): Takes 0px when closed, full-bleed  */}
      {/* ========================================================================= */}
      <Box display={{ initial: "block", md: "none" }}>
        {isMobileOpen && (
          <div
            onClick={closeMobileSidebar}
            style={{
              position: "fixed",
              inset: 0,
              backgroundColor: "rgba(0, 0, 0, 0.5)",
              zIndex: 70,
              backdropFilter: "blur(2px)",
            }}
            aria-hidden="true"
          />
        )}

        <aside
          style={{
            position: "fixed",
            top: 0,
            bottom: 0,
            left: 0,
            width: "270px",
            maxWidth: "85vw",
            height: "100dvh",
            maxHeight: "100dvh",
            backgroundColor: "var(--color-surface)",
            borderRight: "1px solid var(--gray-a4)",
            display: "flex",
            flexDirection: "column",
            zIndex: 75,
            boxShadow: isMobileOpen ? "4px 0 24px rgba(0,0,0,0.2)" : "none",
            transform: isMobileOpen ? "translateX(0)" : "translateX(-100%)",
            transition: `transform 0.25s ${easeCurve}`,
            pointerEvents: isMobileOpen ? "auto" : "none",
          }}
          aria-label="Mobile Navigation"
        >
        {/* Mobile Header with brand logos and explicit close button */}
        <Flex
          align="center"
          justify="between"
          px="3"
          style={{
            height: "64px",
            borderBottom: "1px solid var(--gray-a3)",
            flexShrink: 0,
          }}
        >
          <Link
            href="/"
            onClick={closeMobileSidebar}
            style={{
              display: "flex",
              alignItems: "center",
              gap: "8px",
              textDecoration: "none",
            }}
          >
            <Image
              src="/assets/logo.png"
              alt="Tong Tji Logo"
              width={90}
              height={34}
              style={{ objectFit: "contain", height: "32px", width: "auto" }}
            />
            <Image
              src="/assets/logo-2.png"
              alt="CRM Logo"
              width={60}
              height={30}
              style={{ objectFit: "contain", height: "28px", width: "auto" }}
            />
          </Link>

          <IconButton
            variant="ghost"
            color="gray"
            size="2"
            onClick={closeMobileSidebar}
            aria-label="Close navigation menu"
            style={{ cursor: "pointer" }}
          >
            <X size={18} />
          </IconButton>
        </Flex>

        {/* Mobile Nav Links */}
        <Flex
          direction="column"
          gap="2"
          p="3"
          align="stretch"
          style={{
            flex: 1,
            overflowY: "auto",
          }}
        >
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href;

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={closeMobileSidebar}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "12px",
                  width: "100%",
                  height: "44px",
                  padding: "0 12px",
                  borderRadius: "var(--radius-3)",
                  textDecoration: "none",
                  backgroundColor: isActive ? "var(--jade-9)" : "transparent",
                  color: isActive ? "#ffffff" : "var(--gray-12)",
                  fontWeight: isActive ? 600 : 500,
                  boxShadow: isActive ? "0 1px 3px rgba(0, 0, 0, 0.1)" : "none",
                  transition: "background-color 0.15s ease",
                }}
              >
                <Icon size={20} color={isActive ? "#ffffff" : "currentColor"} />
                <Text size="2">{item.title}</Text>
              </Link>
            );
          })}
        </Flex>

        {/* Mobile Footer: PWA + Sign Out */}
        <Flex
          direction="column"
          gap="2"
          p="3"
          style={{
            borderTop: "1px solid var(--gray-a3)",
          }}
        >
          <PwaNotificationController collapsed={false} userId={userId} />
          <form action={logoutAction} style={{ width: "100%" }}>
            <button
              type="submit"
              style={{
                width: "100%",
                height: "40px",
                display: "flex",
                alignItems: "center",
                gap: "12px",
                padding: "0 12px",
                borderRadius: "var(--radius-3)",
                border: "none",
                backgroundColor: "transparent",
                color: "var(--red-11)",
                cursor: "pointer",
              }}
            >
              <LogOut size={18} />
              <Text size="2" weight="medium">
                Sign Out
              </Text>
            </button>
          </form>
        </Flex>
      </aside>
      </Box>

      {/* ========================================================================= */}
      {/* 2. DESKTOP STICKY SIDEBAR (>= 768px): Preserves standard 64px / 240px     */}
      {/* ========================================================================= */}
      <Flex
        display={{ initial: "none", md: "flex" }}
        style={{
          flexShrink: 0,
          height: "100dvh",
          maxHeight: "100dvh",
          position: "sticky",
          top: 0,
          zIndex: 40,
        }}
      >
        <aside
          style={{
            width: collapsed ? "64px" : "240px",
            height: "100dvh",
            maxHeight: "100dvh",
            backgroundColor: "var(--color-surface)",
            borderRight: "1px solid var(--gray-a3)",
            display: "flex",
            flexDirection: "column",
            transition: `width ${transitionDuration} ${easeCurve}`,
            willChange: "width",
            overflow: "visible",
            position: "relative",
          }}
          aria-label="Desktop Main Navigation"
        >
        {/* Floating Border Rail Toggle Button — desktop only */}
        <Tooltip content={collapsed ? "Expand sidebar" : "Collapse sidebar"} side="right" sideOffset={8}>
          <button
            type="button"
            onClick={() => setCollapsed(!collapsed)}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            style={{
              position: "absolute",
              top: "20px",
              right: "-11px",
              width: "22px",
              height: "22px",
              borderRadius: "50%",
              backgroundColor: "var(--color-surface)",
              border: "1px solid var(--gray-a5)",
              boxShadow: "0 1px 3px rgba(0, 0, 0, 0.12)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
              color: "var(--gray-11)",
              zIndex: 50,
              transition: "background-color 0.15s ease, color 0.15s ease, transform 0.15s ease",
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = "var(--gray-a3)";
              e.currentTarget.style.color = "var(--gray-12)";
              e.currentTarget.style.transform = "scale(1.08)";
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = "var(--color-surface)";
              e.currentTarget.style.color = "var(--gray-11)";
              e.currentTarget.style.transform = "scale(1)";
            }}
          >
            <div
              style={{
                transform: collapsed ? "rotate(0deg)" : "rotate(180deg)",
                transition: `transform ${transitionDuration} ${easeCurve}`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <ChevronRight size={13} />
            </div>
          </button>
        </Tooltip>

        {/* Desktop Header */}
        <Flex
          align="center"
          style={{
            height: "64px",
            borderBottom: "1px solid var(--gray-a3)",
            flexShrink: 0,
            position: "relative",
            overflow: "hidden",
            paddingLeft: collapsed ? "12px" : "16px",
            paddingRight: collapsed ? "12px" : "16px",
            transition: `padding ${transitionDuration} ${easeCurve}`,
          }}
        >
          <Link
            href="/"
            onClick={(e) => {
              if (collapsed) {
                e.preventDefault();
                setCollapsed(false);
              }
            }}
            style={{
              display: "flex",
              alignItems: "center",
              textDecoration: "none",
              flexShrink: 0,
              height: "100%",
              overflow: "visible",
              width: "100%",
              justifyContent: "center",
            }}
            title={collapsed ? "Expand Sidebar / Home" : "Tong Tji CRM Home"}
          >
            <div
              style={{
                width: collapsed ? "0px" : "94px",
                height: "36px",
                opacity: collapsed ? 0 : 1,
                overflow: "hidden",
                marginRight: collapsed ? "0px" : "6px",
                transform: collapsed ? "translateX(-20px)" : "translateX(0)",
                transition: `width ${transitionDuration} ${easeCurve}, opacity ${transitionDuration} ${easeCurve}, margin-right ${transitionDuration} ${easeCurve}, transform ${transitionDuration} ${easeCurve}`,
                flexShrink: 0,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Image
                src="/assets/logo.png"
                alt="Tong Tji Logo"
                width={94}
                height={36}
                style={{
                  objectFit: "contain",
                  width: "94px",
                  height: "36px",
                  display: "block",
                }}
                priority
              />
            </div>

            <div
              style={{
                height: "36px",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                flexShrink: 0,
                transform: collapsed ? "translateY(0)" : "translateY(-1px)",
                transition: `transform ${transitionDuration} ${easeCurve}`,
              }}
            >
              <Image
                src="/assets/logo-2.png"
                alt="CRM Logo"
                width={67}
                height={35}
                style={{
                  objectFit: "contain",
                  width: collapsed ? "46px" : "67px",
                  height: collapsed ? "24px" : "35px",
                  transition: `width ${transitionDuration} ${easeCurve}, height ${transitionDuration} ${easeCurve}`,
                  display: "block",
                }}
                priority
              />
            </div>
          </Link>
        </Flex>

        {/* Desktop Nav Items */}
        <Flex
          direction="column"
          gap="2"
          p="3"
          align="stretch"
          style={{
            flex: 1,
            overflowY: "auto",
            overflowX: "hidden",
          }}
        >
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href;

            return (
              <Tooltip
                key={item.href}
                content={item.title}
                side="right"
                sideOffset={10}
                open={collapsed && hoveredNav === item.href}
                onOpenChange={(isOpen) => {
                  if (!collapsed) return;
                  setHoveredNav(isOpen ? item.href : null);
                }}
              >
                <Link
                  href={item.href}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    width: "100%",
                    height: "40px",
                    borderRadius: "var(--radius-3)",
                    textDecoration: "none",
                    backgroundColor: isActive ? "var(--jade-9)" : "transparent",
                    color: isActive ? "#ffffff" : "var(--gray-11)",
                    boxShadow: isActive ? "0 1px 2px rgba(0, 0, 0, 0.08)" : "none",
                    transition: "background-color 0.15s ease, color 0.15s ease",
                    flexShrink: 0,
                    overflow: "hidden",
                    whiteSpace: "nowrap",
                    padding: 0,
                  }}
                  onMouseEnter={(e) => {
                    if (!isActive) {
                      e.currentTarget.style.backgroundColor = "var(--gray-a3)";
                      e.currentTarget.style.color = "var(--gray-12)";
                    }
                  }}
                  onMouseLeave={(e) => {
                    if (!isActive) {
                      e.currentTarget.style.backgroundColor = "transparent";
                      e.currentTarget.style.color = "var(--gray-11)";
                    }
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      width: "40px",
                      height: "40px",
                      flexShrink: 0,
                    }}
                  >
                    <Icon
                      size={18}
                      color={isActive ? "#ffffff" : "currentColor"}
                      style={{ flexShrink: 0 }}
                    />
                  </div>

                  <span
                    style={{
                      opacity: collapsed ? 0 : 1,
                      transform: collapsed ? "translateX(-6px)" : "translateX(0)",
                      transition: `opacity 0.2s ease, transform ${transitionDuration} ${easeCurve}`,
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      pointerEvents: collapsed ? "none" : "auto",
                    }}
                  >
                    <Text
                      size="2"
                      weight={isActive ? "bold" : "medium"}
                      style={{
                        whiteSpace: "nowrap",
                        color: isActive ? "#ffffff" : "inherit",
                      }}
                    >
                      {item.title}
                    </Text>
                  </span>
                </Link>
              </Tooltip>
            );
          })}
        </Flex>

        {/* Desktop Footer */}
        <Flex
          direction="column"
          gap="1"
          p="3"
          style={{
            borderTop: "1px solid var(--gray-a3)",
          }}
        >
          <PwaNotificationController collapsed={collapsed} userId={userId} />
          <form action={logoutAction} style={{ width: "100%" }}>
            <Tooltip
              content="Sign Out"
              side="right"
              sideOffset={10}
              open={collapsed && hoveredNav === "logout"}
              onOpenChange={(isOpen) => {
                if (!collapsed) return;
                setHoveredNav(isOpen ? "logout" : null);
              }}
            >
              <button
                type="submit"
                style={{
                  width: "100%",
                  height: "40px",
                  display: "flex",
                  alignItems: "center",
                  borderRadius: "var(--radius-3)",
                  border: "none",
                  backgroundColor: "transparent",
                  color: "var(--gray-11)",
                  cursor: "pointer",
                  transition: "background-color 0.15s ease, color 0.15s ease",
                  overflow: "hidden",
                  whiteSpace: "nowrap",
                  padding: 0,
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = "var(--red-a3)";
                  e.currentTarget.style.color = "var(--red-11)";
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = "transparent";
                  e.currentTarget.style.color = "var(--gray-11)";
                }}
                aria-label="Sign Out"
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    width: "40px",
                    height: "40px",
                    flexShrink: 0,
                  }}
                >
                  <LogOut size={18} style={{ flexShrink: 0 }} />
                </div>

                <span
                  style={{
                    opacity: collapsed ? 0 : 1,
                    maxWidth: collapsed ? 0 : "120px",
                    transform: collapsed ? "translateX(-6px)" : "translateX(0)",
                    transition: `opacity 0.2s ease, transform ${transitionDuration} ${easeCurve}`,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    pointerEvents: collapsed ? "none" : "auto",
                  }}
                >
                  <Text size="2" weight="medium">
                    Sign Out
                  </Text>
                </span>
              </button>
            </Tooltip>
          </form>
        </Flex>
      </aside>
      </Flex>
    </>
  );
}
