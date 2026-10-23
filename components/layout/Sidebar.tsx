"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  ChevronRight,
  Home,
  MessageSquare,
  Ticket,
  Users,
  Settings,
  Bot,
  LogOut,
} from "lucide-react";
import { Box, Flex, Text, Tooltip } from "@radix-ui/themes";
import { logoutAction } from "@/modules/auth/actions";

interface NavItem {
  title: string;
  href: string;
  icon: typeof Home;
}

const navItems: NavItem[] = [
  { title: "Dashboard", href: "/", icon: Home },
  { title: "Live Chat", href: "/qontak", icon: MessageSquare },
  { title: "Tickets", href: "/tickets", icon: Ticket },
  { title: "Chatbot Builder", href: "/chatbot-builder", icon: Bot },
  { title: "Customers", href: "/customers", icon: Users },
  { title: "Settings", href: "/settings", icon: Settings },
];

export function Sidebar() {
  const [collapsed, setCollapsed] = useState(false);
  const pathname = usePathname();

  const easeCurve = "cubic-bezier(0.2, 0.8, 0.2, 1)";
  const transitionDuration = "0.35s";

  return (
    <aside
      style={{
        width: collapsed ? "64px" : "240px",
        minHeight: "100vh",
        backgroundColor: "var(--color-surface)",
        borderRight: "1px solid var(--gray-a4)",
        display: "flex",
        flexDirection: "column",
        transition: `width ${transitionDuration} ${easeCurve}`,
        position: "relative",
        flexShrink: 0,
        zIndex: 40,
      }}
      aria-label="Main Navigation"
    >
      {/* Floating Border Rail Toggle Button — single definitive toggle */}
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

      {/* Header / Brand — clean logo anchored smoothly at left */}
      <Flex
        align="center"
        px="3"
        style={{
          height: "64px",
          borderBottom: "1px solid var(--gray-a3)",
          flexShrink: 0,
          position: "relative",
          overflow: "hidden",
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
          }}
        >
          <Image
            src="/assets/logo.png"
            alt="Tong Tji Logo"
            width={96}
            height={32}
            style={{
              objectFit: "contain",
              width: collapsed ? "40px" : "96px",
              height: collapsed ? "22px" : "32px",
              transition: `width ${transitionDuration} ${easeCurve}, height ${transitionDuration} ${easeCurve}`,
              display: "block",
            }}
            priority
          />
        </Link>
      </Flex>

      {/* Nav List with seamless width transition and persistent DOM hierarchy */}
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
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = pathname === item.href;

          return (
            <Tooltip
              key={item.href}
              content={item.title}
              side="right"
              sideOffset={10}
              open={collapsed ? undefined : false}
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

      {/* Footer / Logout */}
      <Box
        p="3"
        style={{
          borderTop: "1px solid var(--gray-a3)",
        }}
      >
        <form action={logoutAction} style={{ width: "100%" }}>
          <Tooltip
            content="Sign Out"
            side="right"
            sideOffset={10}
            open={collapsed ? undefined : false}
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
      </Box>
    </aside>
  );
}

