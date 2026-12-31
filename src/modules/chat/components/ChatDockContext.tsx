"use client";

import React, { createContext, useCallback, useContext, useState } from "react";

interface ChatDockContextValue {
  isOpen: boolean;
  openChat: () => void;
  closeChat: () => void;
  toggleChat: () => void;
  unreadCount: number;
  setUnreadCount: React.Dispatch<React.SetStateAction<number>>;
}

const ChatDockContext = createContext<ChatDockContextValue>({
  isOpen: false,
  openChat: () => {},
  closeChat: () => {},
  toggleChat: () => {},
  unreadCount: 0,
  setUnreadCount: () => {},
});

export function ChatDockProvider({
  initialUnreadCount = 0,
  children,
}: {
  initialUnreadCount?: number;
  children: React.ReactNode;
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(initialUnreadCount);

  const openChat = useCallback(() => setIsOpen(true), []);
  const closeChat = useCallback(() => setIsOpen(false), []);
  const toggleChat = useCallback(() => setIsOpen((prev) => !prev), []);

  return (
    <ChatDockContext.Provider
      value={{
        isOpen,
        openChat,
        closeChat,
        toggleChat,
        unreadCount,
        setUnreadCount,
      }}
    >
      {children}
    </ChatDockContext.Provider>
  );
}

export function useChatDock() {
  return useContext(ChatDockContext);
}
