"use client";

import { AlertCircle, Check, CheckCheck } from "lucide-react";
import type { MessageStatus } from "@/lib/data/types";

/**
 * Rounded-square clock icon ("jam kotak") representing a queued/sending message
 * before server confirmation (matching WhatsApp's pending clock indicator instead of checkmarks).
 */
export function SquareClockIcon({
  className = "size-3 text-nk-text-inverse/75 shrink-0",
  ariaLabel = "Mengirim...",
}: {
  className?: string;
  ariaLabel?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      role="img"
      aria-label={ariaLabel}
    >
      <rect x="3" y="3" width="18" height="18" rx="4" />
      <path d="M12 7.5V12l3.2 2" />
    </svg>
  );
}

export function MessageStatusIcon({
  status,
  isEn = false,
}: {
  status: MessageStatus;
  isEn?: boolean;
}) {
  if (status === "sending") {
    return (
      <SquareClockIcon
        ariaLabel={isEn ? "Sending..." : "Mengirim..."}
        className="size-3 shrink-0 text-nk-text-inverse/80"
      />
    );
  }
  if (status === "failed") {
    return (
      <AlertCircle
        className="size-3.5 shrink-0 text-[#FFD4CE]"
        aria-label={isEn ? "Failed to send" : "Gagal terkirim"}
      />
    );
  }
  if (status === "sent") {
    return (
      <Check
        className="size-3.5 shrink-0 text-nk-text-inverse/75"
        aria-label={isEn ? "Sent" : "Terkirim"}
      />
    );
  }
  if (status === "delivered") {
    return (
      <CheckCheck
        className="size-3.5 shrink-0 text-nk-text-inverse/75"
        aria-label={isEn ? "Delivered" : "Tersampaikan"}
      />
    );
  }
  return (
    <CheckCheck
      className="size-3.5 shrink-0 text-sky-400"
      aria-label={isEn ? "Read" : "Dibaca"}
    />
  );
}
