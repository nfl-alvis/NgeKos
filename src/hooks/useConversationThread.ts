"use client";

import { useEffect, useRef, useState } from "react";
import {
  appendOptimisticMessage,
  createOptimisticMessage,
  createTempMessageId,
  fetchConversationsList,
  fetchTelegramConnStatus,
  markMessageRead,
  mergeConversationsPreservingPending,
  reconcileSentMessage,
  sendChatMessage,
} from "@/lib/chat-messages";
import type { Conversation, MessageStatus } from "@/lib/data/types";

interface UseConversationThreadOptions {
  senderRole: "owner" | "contact";
  targetPropertySlug?: string | null;
}

/**
 * Shared stateful hook managing conversation polling, optimistic instant sends,
 * retry on failure, read marking, and immediate auto-scroll without duplication
 * across Owner and User chat views.
 */
export function useConversationThread({
  senderRole,
  targetPropertySlug,
}: UseConversationThreadOptions) {
  const [threads, setThreads] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [telegramStatus, setTelegramStatus] = useState<{
    connected: boolean;
    username: string | null;
  }>({
    connected: false,
    username: null,
  });
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    const otherRole = senderRole === "owner" ? "contact" : "owner";

    const sync = () => {
      fetchConversationsList(controller.signal)
        .then((incoming) => {
          if (!incoming) return;
          setThreads((prev) => mergeConversationsPreservingPending(incoming, prev));
          if (targetPropertySlug) {
            const matched = incoming.find((c) => c.propertySlug === targetPropertySlug);
            if (matched) {
              setActiveId((prev) => {
                if (!prev) {
                  fetch(`/api/conversations/${matched.id}/read`, { method: "POST" }).catch(() => {});
                }
                return prev ?? matched.id;
              });
              setThreads((prev) =>
                prev.map((c) =>
                  c.id === matched.id
                    ? {
                        ...c,
                        unread: 0,
                        messages: c.messages.map((m) =>
                          m.from === otherRole
                            ? { ...m, readAt: m.readAt || new Date().toISOString() }
                            : m
                        ),
                      }
                    : c
                )
              );
            }
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setLoading(false);
          }
        });
    };

    sync();
    fetchTelegramConnStatus(controller.signal).then((tg) => {
      if (tg) setTelegramStatus(tg);
    });
    const interval = setInterval(sync, 8000);
    return () => {
      controller.abort();
      clearInterval(interval);
    };
  }, [senderRole, targetPropertySlug]);

  const active = threads.find((c) => c.id === activeId) ?? null;
  const activeMessageCount = active?.messages.length ?? 0;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "auto" });
  }, [activeId, activeMessageCount]);

  const selectConversation = (id: string | null) => {
    setActiveId(id);
    if (!id) return;
    const otherRole = senderRole === "owner" ? "contact" : "owner";
    fetch(`/api/conversations/${id}/read`, { method: "POST" }).catch(() => {});
    setThreads((prev) =>
      prev.map((c) =>
        c.id === id
          ? {
              ...c,
              unread: 0,
              messages: c.messages.map((m) =>
                m.from === otherRole
                  ? { ...m, readAt: m.readAt || new Date().toISOString() }
                  : m
              ),
            }
          : c
      )
    );
  };

  const dispatchMessage = async (
    conversationId: string,
    tempId: string,
    text: string,
    telegramConnected: boolean
  ) => {
    const outcome = await sendChatMessage(conversationId, text, {
      tempId,
      telegramConnected,
    });
    setThreads((prev) => reconcileSentMessage(prev, conversationId, tempId, outcome));

    if (outcome.ok && outcome.status === "delivered") {
      setTimeout(() => {
        setThreads((prev) => markMessageRead(prev, conversationId, outcome.id));
      }, 3000);
    }
  };

  const send = () => {
    if (!draft.trim() || !active) return;
    const currentDraft = draft.trim();
    const convId = active.id;
    const telegramConnected = Boolean(active.telegramConnected);
    const tempMsgId = createTempMessageId();
    setDraft("");

    const newMsg = createOptimisticMessage({
      tempId: tempMsgId,
      from: senderRole,
      ...(senderRole === "contact" ? { isMe: true } : {}),
      text: currentDraft,
      channel: active.channel,
    });

    setThreads((prev) => appendOptimisticMessage(prev, convId, newMsg));
    void dispatchMessage(convId, tempMsgId, currentDraft, telegramConnected);
  };

  const retryFailedMessage = (
    conversationId: string,
    failedMsgId: string,
    text: string,
    telegramConnected: boolean
  ) => {
    setThreads((prev) =>
      prev.map((c) =>
        c.id === conversationId
          ? {
              ...c,
              messages: c.messages.map((m) =>
                m.id === failedMsgId ? { ...m, status: "sending" as MessageStatus } : m
              ),
            }
          : c
      )
    );
    void dispatchMessage(conversationId, failedMsgId, text, telegramConnected);
  };

  const removeConversation = (id: string) => {
    setThreads((prev) => prev.filter((c) => c.id !== id));
    if (activeId === id) setActiveId(null);
  };

  return {
    threads,
    activeId,
    active,
    draft,
    setDraft,
    loading,
    telegramStatus,
    bottomRef,
    selectConversation,
    send,
    retryFailedMessage,
    removeConversation,
  };
}
