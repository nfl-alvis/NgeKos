import type {
  Conversation,
  ConversationMessage,
  MessageChannel,
  MessageStatus,
} from "@/lib/data/types";

export interface OptimisticMessageInput {
  tempId: string;
  from: "owner" | "contact";
  text: string;
  channel: MessageChannel;
  at?: string;
  isMe?: boolean;
}

export type SendOutcome =
  | { ok: true; id: string; status: Extract<MessageStatus, "sent" | "delivered"> }
  | { ok: false };

const RECENT_SENT_GRACE_MS = 15_000;

/** Generate a temporary client-side ID for an optimistic outgoing message. */
export function createTempMessageId(): string {
  return `m-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

/** Create an optimistic message rendered immediately in pending state before server confirmation. */
export function createOptimisticMessage(input: OptimisticMessageInput): ConversationMessage {
  return {
    id: input.tempId,
    from: input.from,
    ...(input.isMe !== undefined ? { isMe: input.isMe } : {}),
    text: input.text,
    at: input.at ?? new Date().toISOString(),
    channel: input.channel,
    status: "sending",
  };
}

/** Append an optimistic message to the active conversation without waiting for network completion. */
export function appendOptimisticMessage<T extends Conversation>(
  threads: T[],
  conversationId: string,
  message: ConversationMessage
): T[] {
  return threads.map((conv) =>
    conv.id === conversationId
      ? {
          ...conv,
          unread: 0,
          messages: [...conv.messages, message],
        }
      : conv
  );
}

/** Reconcile a previously appended optimistic message with the server's delivery outcome. */
export function reconcileSentMessage<T extends Conversation>(
  threads: T[],
  conversationId: string,
  tempId: string,
  outcome: SendOutcome
): T[] {
  return threads.map((conv) =>
    conv.id === conversationId
      ? {
          ...conv,
          messages: conv.messages.map((m) =>
            m.id !== tempId
              ? m
              : outcome.ok
                ? { ...m, id: outcome.id, status: outcome.status }
                : { ...m, status: "failed" as const }
          ),
        }
      : conv
  );
}

/** Promote a delivered message to read status cleanly while preserving other states. */
export function markMessageRead<T extends Conversation>(
  threads: T[],
  conversationId: string,
  messageId: string
): T[] {
  return threads.map((conv) =>
    conv.id === conversationId
      ? {
          ...conv,
          messages: conv.messages.map((m) =>
            m.id === messageId ? { ...m, status: "read" as const } : m
          ),
        }
      : conv
  );
}

function isLocalMessageToPreserve(m: ConversationMessage, nowMs: number): boolean {
  if (m.status === "sending" || m.status === "failed") return true;
  if (m.status === "sent" || m.status === "delivered") {
    const sentAtMs = new Date(m.at).getTime();
    return !Number.isNaN(sentAtMs) && nowMs - sentAtMs <= RECENT_SENT_GRACE_MS;
  }
  return false;
}

/**
 * Merge a `/api/conversations` poll snapshot with local threads while preserving both
 * in-flight (`sending`/`failed`) and recently confirmed outgoing messages so stale
 * overlapping GET polls never cause sent bubbles to disappear momentarily.
 */
export function mergeConversationsPreservingPending<T extends Conversation>(
  serverThreads: T[],
  localThreads: T[],
  nowMs = Date.now()
): T[] {
  const localById = new Map(localThreads.map((t) => [t.id, t]));

  return serverThreads.map((serverConv) => {
    const localConv = localById.get(serverConv.id);
    if (!localConv) return serverConv;

    const preservedLocal = localConv.messages.filter((m) => isLocalMessageToPreserve(m, nowMs));
    if (preservedLocal.length === 0) return serverConv;

    const remainingLocal = preservedLocal.filter((localMsg) => {
      const localAtMs = new Date(localMsg.at).getTime();
      return !serverConv.messages.some((srv) => {
        if (srv.id === localMsg.id) return true;
        if (srv.from !== localMsg.from || srv.text !== localMsg.text) return false;
        const srvAtMs = new Date(srv.at).getTime();
        if (Number.isNaN(localAtMs) || Number.isNaN(srvAtMs)) return true;
        return Math.abs(srvAtMs - localAtMs) <= 60_000;
      });
    });

    if (remainingLocal.length === 0) return serverConv;

    return {
      ...serverConv,
      messages: [...serverConv.messages, ...remainingLocal],
    };
  });
}

/** Determine effective message status while keeping sending/failed priority ahead of reply read inference. */
export function resolveMessageStatus(
  msg: Pick<ConversationMessage, "from" | "at" | "status" | "readAt">,
  allMessages: Array<Pick<ConversationMessage, "from" | "at">>,
  telegramConnected?: boolean
): MessageStatus {
  if (msg.status === "sending" || msg.status === "failed") return msg.status;
  if (msg.readAt || msg.status === "read") return "read";

  const msgMs = new Date(msg.at).getTime();
  const hasReply = allMessages.some(
    (other) => other.from !== msg.from && new Date(other.at).getTime() >= msgMs
  );
  if (hasReply) return "read";

  if (msg.status === "delivered" || telegramConnected) return "delivered";
  return "sent";
}

export async function fetchConversationsList(
  signal?: AbortSignal
): Promise<Conversation[] | null> {
  try {
    const res = await fetch("/api/conversations", { signal });
    if (!res.ok) return null;
    const json = await res.json();
    return Array.isArray(json?.data) ? (json.data as Conversation[]) : null;
  } catch {
    return null;
  }
}

export async function fetchTelegramConnStatus(
  signal?: AbortSignal
): Promise<{ connected: boolean; username: string | null } | null> {
  try {
    const res = await fetch("/api/me", { signal });
    if (!res.ok) return null;
    const json = await res.json();
    return json?.data?.telegram ?? null;
  } catch {
    return null;
  }
}

export async function sendChatMessage(
  conversationId: string,
  text: string,
  options: { tempId: string; telegramConnected?: boolean }
): Promise<SendOutcome> {
  try {
    const res = await fetch(`/api/conversations/${conversationId}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });
    if (!res.ok) return { ok: false };
    const json = await res.json().catch(() => ({}));
    const realId = json?.data?.id || options.tempId;
    const isDelivered = Boolean(json?.data?.telegramSent || options.telegramConnected);
    return {
      ok: true,
      id: realId,
      status: isDelivered ? "delivered" : "sent",
    };
  } catch {
    return { ok: false };
  }
}

function diffCalendarDays(target: Date, now: Date): number {
  const targetMidnight = new Date(target.getFullYear(), target.getMonth(), target.getDate()).getTime();
  const todayMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Math.round((todayMidnight - targetMidnight) / (24 * 60 * 60 * 1000));
}

export function formatChatTime(iso: string): string {
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return "";
    return `${d.getHours().toString().padStart(2, "0")}:${d.getMinutes().toString().padStart(2, "0")}`;
  } catch {
    return "";
  }
}

export function formatChatListTime(iso: string, locale: string): string {
  try {
    const target = new Date(iso);
    if (isNaN(target.getTime())) return "";
    const diffDays = diffCalendarDays(target, new Date());

    if (diffDays <= 0) return formatChatTime(iso);
    if (diffDays === 1) return locale === "id" ? "Kemarin" : "Yesterday";
    if (diffDays < 7) {
      return target.toLocaleDateString(locale === "id" ? "id-ID" : "en-US", { weekday: "long" });
    }
    return target.toLocaleDateString(locale === "id" ? "id-ID" : "en-US", {
      day: "numeric",
      month: "short",
    });
  } catch {
    return "";
  }
}

export function formatChatDayLabel(iso: string, locale: string): string {
  try {
    const target = new Date(iso);
    if (isNaN(target.getTime())) return "";
    const diffDays = diffCalendarDays(target, new Date());

    if (diffDays <= 0) return locale === "id" ? "Hari ini" : "Today";
    if (diffDays === 1) return locale === "id" ? "Kemarin" : "Yesterday";
    if (diffDays < 7) {
      return target.toLocaleDateString(locale === "id" ? "id-ID" : "en-US", { weekday: "long" });
    }
    return target.toLocaleDateString(locale === "id" ? "id-ID" : "en-GB", {
      day: "numeric",
      month: "long",
      year: "numeric",
    });
  } catch {
    return "";
  }
}
