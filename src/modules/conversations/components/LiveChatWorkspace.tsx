"use client";

import { useState, useEffect, useCallback } from "react";
import { useSearchParams } from "next/navigation";
import { Box, Flex } from "@radix-ui/themes";
import { realtimeClient } from "@/realtime/client";
import {
  listConversationsAction,
  listMyConversationGroupsAction,
} from "../actions";
import {
  ConversationListPane,
  type FilterTabKey,
} from "./ConversationListPane";
import { ChatStreamPane } from "./ChatStreamPane";
import type {
  ConversationGroupDTO,
  ConversationGroupStateDTO,
  ConversationSessionDTO,
} from "../types";

export function LiveChatWorkspace() {
  const searchParams = useSearchParams();
  const deepLinkSessionId = searchParams.get("sessionId");
  const [sessions, setSessions] = useState<ConversationSessionDTO[]>([]);
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(
    deepLinkSessionId || null
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<FilterTabKey>("ALL");
  const [groups, setGroups] = useState<ConversationGroupDTO[]>([]);
  const [groupAssignments, setGroupAssignments] = useState<Record<string, string>>({});
  const [activeGroupFilter, setActiveGroupFilter] = useState<string>("ALL");
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isRealtimeConnected, setIsRealtimeConnected] = useState(false);

  const loadConversations = useCallback(async () => {
    try {
      const res = await listConversationsAction({});
      if (res.success && res.data) {
        setSessions(res.data);
      }
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  const handleGroupsUpdated = useCallback((state: ConversationGroupStateDTO) => {
    setGroups(state.groups);
    setGroupAssignments(state.assignments);
  }, []);

  useEffect(() => {
    let ignore = false;
    async function init() {
      const [convRes, groupRes] = await Promise.all([
        listConversationsAction({}),
        listMyConversationGroupsAction(),
      ]);
      if (ignore) return;
      if (convRes.success && convRes.data) {
        setSessions(convRes.data);
      }
      if (groupRes.success && groupRes.data) {
        setGroups(groupRes.data.groups);
        setGroupAssignments(groupRes.data.assignments);
      }
      setIsLoading(false);
    }
    void init();
    return () => {
      ignore = true;
    };
  }, []);

  // Synchronize selectedSessionId when deep-linked via ?sessionId=...
  useEffect(() => {
    if (deepLinkSessionId) {
      setSelectedSessionId(deepLinkSessionId);
      setActiveFilter("ALL");
    }
  }, [deepLinkSessionId]);

  // Subscribe to real-time connection state and conversation list updates
  useEffect(() => {
    const unsubState = realtimeClient.onStateChange((state) => {
      setIsRealtimeConnected(state === "CONNECTED");
    });

    const unsubList = realtimeClient.subscribe("conversations:list", () => {
      void loadConversations();
    });

    return () => {
      unsubState();
      unsubList();
    };
  }, [loadConversations]);

  const handleSelectSession = (session: ConversationSessionDTO) => {
    setSelectedSessionId(session.id);
    // Optimistically clear unread badge in list
    if (session.unreadCount > 0) {
      setSessions((prev) =>
        prev.map((s) => (s.id === session.id ? { ...s, unreadCount: 0 } : s))
      );
    }
  };

  const handleSessionUpdated = (updated: ConversationSessionDTO) => {
    setSessions((prev) => {
      const exists = prev.some((s) => s.id === updated.id);
      if (!exists) return [updated, ...prev];
      const next = prev.map((s) => (s.id === updated.id ? updated : s));
      return next.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    });
  };

  const handleRefresh = () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    void loadConversations();
  };

  const selectedSession =
    sessions.find((s) => s.id === selectedSessionId) || null;

  return (
    <Flex
      style={{
        width: "100%",
        height: "100dvh",
        maxHeight: "100dvh",
        overflow: "hidden",
        backgroundColor: "var(--gray-1)",
      }}
    >
      {/* Column 1: Conversation Queue List */}
      <Box
        display={{
          initial: selectedSession ? "none" : "block",
          md: "block",
        }}
        width={{ initial: "100%", md: "350px" }}
        minWidth={{ initial: "0px", md: "320px" }}
        style={{
          maxWidth: "100%",
          height: "100%",
          flexShrink: 0,
          contain: "layout paint",
        }}
      >
        <ConversationListPane
          sessions={sessions}
          selectedSessionId={selectedSessionId}
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          activeFilter={activeFilter}
          onFilterChange={setActiveFilter}
          groups={groups}
          groupAssignments={groupAssignments}
          activeGroupFilter={activeGroupFilter}
          onGroupFilterChange={setActiveGroupFilter}
          onSelectSession={handleSelectSession}
          onRefresh={handleRefresh}
          isLoading={isLoading}
          isRefreshing={isRefreshing}
          isRealtimeConnected={isRealtimeConnected}
        />
      </Box>

      {/* Column 2: Active Chat Stream */}
      <Flex
        display={{
          initial: selectedSession ? "flex" : "none",
          md: "flex",
        }}
        style={{
          flex: 1,
          minWidth: 0,
          height: "100%",
        }}
      >
        <ChatStreamPane
          selectedSession={selectedSession}
          onSessionUpdated={handleSessionUpdated}
          onBackMobile={() => setSelectedSessionId(null)}
          groups={groups}
          groupAssignments={groupAssignments}
          onGroupsUpdated={handleGroupsUpdated}
        />
      </Flex>
    </Flex>
  );
}
