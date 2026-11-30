import { describe, expect, it } from "vitest";
import type { Conversation, ConversationMessage } from "@/lib/data/types";
import {
  appendOptimisticMessage,
  createOptimisticMessage,
  mergeConversationsPreservingPending,
  reconcileSentMessage,
  resolveMessageStatus,
} from "./chat-messages";

function makeConversation(overrides: Partial<Conversation> = {}): Conversation {
  return {
    id: "conv-1",
    name: "Budi",
    channel: "telegram",
    telegramConnected: true,
    unread: 2,
    messages: [
      {
        id: "srv-1",
        from: "contact",
        text: "Halo, masih ada kamar?",
        at: "2026-11-30T10:00:00.000Z",
        channel: "telegram",
      },
    ],
    ...overrides,
  };
}

describe("chat-messages deep module", () => {
  it("appends an optimistic message immediately with status sending and clears unread", () => {
    const initial = [makeConversation({ unread: 3 })];
    const pending = createOptimisticMessage({
      tempId: "temp-1",
      from: "owner",
      text: "Masih tersedia kak",
      channel: "telegram",
      at: "2026-11-30T10:01:00.000Z",
    });

    const next = appendOptimisticMessage(initial, "conv-1", pending);

    expect(next[0].unread).toBe(0);
    expect(next[0].messages).toHaveLength(2);
    expect(next[0].messages[1]).toMatchObject({
      id: "temp-1",
      text: "Masih tersedia kak",
      status: "sending",
    });
  });

  it("preserves in-flight sending messages when server polling returns older snapshot", () => {
    const serverSnapshot = [makeConversation({ unread: 1 })];
    const pending = createOptimisticMessage({
      tempId: "temp-99",
      from: "owner",
      text: "Tunggu sebentar ya",
      channel: "telegram",
      at: "2026-11-30T10:02:00.000Z",
    });
    const localThreads = appendOptimisticMessage(serverSnapshot, "conv-1", pending);

    // Polling returns before POST finishes — serverSnapshot still has only 1 message
    const merged = mergeConversationsPreservingPending(serverSnapshot, localThreads);

    expect(merged[0].messages).toHaveLength(2);
    expect(merged[0].messages[1]).toMatchObject({
      id: "temp-99",
      text: "Tunggu sebentar ya",
      status: "sending",
    });
  });

  it("preserves recently confirmed sent message against a stale overlapping poll snapshot", () => {
    const serverSnapshot = [makeConversation({ unread: 0 })];
    const confirmedLocal: Conversation[] = [
      makeConversation({
        unread: 0,
        messages: [
          makeConversation().messages[0],
          {
            id: "srv-new-55",
            from: "owner",
            text: "Baru saja terkirim",
            at: "2026-11-30T10:02:05.000Z",
            channel: "telegram",
            status: "sent",
          },
        ],
      }),
    ];

    const nowMs = new Date("2026-11-30T10:02:08.000Z").getTime();
    const merged = mergeConversationsPreservingPending(serverSnapshot, confirmedLocal, nowMs);

    expect(merged[0].messages).toHaveLength(2);
    expect(merged[0].messages[1]).toMatchObject({
      id: "srv-new-55",
      status: "sent",
    });
  });

  it("deduplicates pending optimistic message once server snapshot contains saved message", () => {
    const pending = createOptimisticMessage({
      tempId: "temp-99",
      from: "owner",
      text: "Sudah saya cek",
      channel: "telegram",
      at: "2026-11-30T10:02:00.000Z",
    });
    const localThreads = appendOptimisticMessage([makeConversation()], "conv-1", pending);

    const serverWithSaved = [
      makeConversation({
        unread: 0,
        messages: [
          makeConversation().messages[0],
          {
            id: "srv-saved-2",
            from: "owner",
            text: "Sudah saya cek",
            at: "2026-11-30T10:02:01.000Z",
            channel: "telegram",
            status: "delivered",
          },
        ],
      }),
    ];

    const merged = mergeConversationsPreservingPending(serverWithSaved, localThreads);

    expect(merged[0].messages).toHaveLength(2);
    expect(merged[0].messages[1].id).toBe("srv-saved-2");
  });

  it("reconciles optimistic message to sent/delivered on success and failed on error", () => {
    const pending = createOptimisticMessage({
      tempId: "temp-1",
      from: "owner",
      text: "Halo kak",
      channel: "email",
      at: "2026-11-30T10:05:00.000Z",
    });
    const threads = appendOptimisticMessage([makeConversation()], "conv-1", pending);

    const succeeded = reconcileSentMessage(threads, "conv-1", "temp-1", {
      ok: true,
      id: "srv-real-1",
      status: "sent",
    });
    expect(succeeded[0].messages[1]).toMatchObject({
      id: "srv-real-1",
      status: "sent",
    });

    const failed = reconcileSentMessage(threads, "conv-1", "temp-1", { ok: false });
    expect(failed[0].messages[1]).toMatchObject({
      id: "temp-1",
      status: "failed",
    });
  });

  it("prioritizes sending and failed statuses ahead of read inference", () => {
    const all: ConversationMessage[] = [
      {
        id: "temp-1",
        from: "owner",
        text: "Baru dikirim",
        at: "2026-11-30T10:00:00.000Z",
        channel: "telegram",
        status: "sending",
      },
      {
        id: "reply-after",
        from: "contact",
        text: "Balasan",
        at: "2026-11-30T10:01:00.000Z",
        channel: "telegram",
      },
    ];

    expect(resolveMessageStatus(all[0], all, true)).toBe("sending");
    expect(resolveMessageStatus({ ...all[0], status: "failed" }, all, true)).toBe("failed");
    expect(resolveMessageStatus({ ...all[0], status: "sent" }, all, true)).toBe("read");
  });
});
