"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { formatIDR } from "@/lib/utils";

/** Shared API call to approve or reject a mutual early lease termination request. */
export async function confirmTerminationApi(
  bookingId: string,
  action: "APPROVE" | "REJECT",
  rejectionReason?: string
): Promise<void> {
  const res = await fetch(`/api/bookings/${bookingId}/terminate-confirm`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action,
      ...(rejectionReason?.trim() ? { rejectionReason: rejectionReason.trim() } : {}),
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      data?.error?.message || data?.message || "Gagal memproses permohonan berhenti sewa"
    );
  }
}

/** Reusable modal for reviewing and approving/rejecting an incoming early termination request. */
export function TerminationReviewDialog({
  open,
  onOpenChange,
  isEn,
  rolePerspective,
  subtitle,
  reason,
  refundAmount,
  isLoading,
  onApprove,
  onOpenReject,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isEn: boolean;
  rolePerspective: "owner" | "tenant";
  subtitle: string;
  reason?: string | null;
  refundAmount?: number | null;
  isLoading: boolean;
  onApprove: () => void;
  onOpenReject: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>
            {isEn
              ? "Review Early Termination Request"
              : rolePerspective === "owner"
                ? "Tinjau Permohonan Berhenti Sewa"
                : "Persetujuan Berhenti Sewa Kos"}
          </DialogTitle>
          <DialogDescription className="text-xs">{subtitle}</DialogDescription>
        </DialogHeader>
        <div className="mt-2 space-y-3 rounded-xl border border-[#EAD9A8] bg-[#FBF3DC] p-3.5 text-xs">
          <div>
            <span className="font-semibold text-[#8A6A1F]">
              {rolePerspective === "owner"
                ? isEn
                  ? "Tenant Reason:"
                  : "Alasan Penyewa:"
                : isEn
                  ? "Owner Reason:"
                  : "Alasan Pemilik Kos:"}
            </span>
            <p className="mt-1 text-nk-text">{reason || "-"}</p>
          </div>
          <div className="border-t border-[#EAD9A8]/70 pt-2.5">
            <span className="text-nk-text-muted">
              {isEn
                ? "Estimated prorated rent + deposit refund:"
                : "Estimasi refund prorata sisa sewa + deposit:"}
            </span>
            <p className="mt-0.5 text-base font-semibold tabular-nums text-[#2F6B3C]">
              {formatIDR(refundAmount || 0)}
            </p>
            <p className="mt-0.5 text-[11px] text-nk-text-muted">
              {rolePerspective === "owner"
                ? isEn
                  ? "Upon approval, the room becomes vacant immediately and refund is credited to the tenant wallet."
                  : "Jika disetujui, kamar otomatis menjadi Kosong dan dana refund masuk ke dompet penyewa."
                : isEn
                  ? "Upon approval, your prorated refund + deposit is credited immediately to your wallet balance."
                  : "Jika disetujui, dana refund prorata sisa sewa + deposit langsung masuk ke saldo dompet Anda."}
            </p>
          </div>
        </div>
        <DialogFooter className="mt-3 gap-2">
          <Button
            type="button"
            variant={rolePerspective === "owner" ? "destructive" : "outline"}
            size="sm"
            disabled={isLoading}
            onClick={onOpenReject}
          >
            {isEn ? "Reject" : "Tolak"}
          </Button>
          <Button
            type="button"
            variant="success"
            size="sm"
            disabled={isLoading}
            onClick={onApprove}
          >
            {isLoading && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
            {rolePerspective === "owner"
              ? isEn
                ? "Approve Termination"
                : "Setujui Berhenti Sewa"
              : isEn
                ? "Approve & Receive Refund"
                : "Setujui & Terima Refund"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Reusable modal for collecting an optional rejection reason before rejecting termination. */
export function TerminationRejectDialog({
  open,
  onOpenChange,
  isEn,
  subtitle,
  placeholder,
  isLoading,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isEn: boolean;
  subtitle: string;
  placeholder?: string;
  isLoading: boolean;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState("");

  const handleClose = (nextOpen: boolean) => {
    if (!nextOpen) setReason("");
    onOpenChange(nextOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>
            {isEn ? "Reject Early Termination" : "Tolak Permohonan Berhenti Sewa"}
          </DialogTitle>
          <DialogDescription className="text-xs">{subtitle}</DialogDescription>
        </DialogHeader>
        <div className="mt-2 space-y-1.5">
          <Label htmlFor="shared-term-reject-reason" className="text-xs font-medium text-nk-text">
            {isEn ? "Rejection Reason (Optional)" : "Alasan Penolakan (Opsional)"}
          </Label>
          <Textarea
            id="shared-term-reject-reason"
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={
              placeholder ||
              (isEn
                ? "e.g. Minimum notice period is required per contract."
                : "Contoh: Sesuai kesepakatan kontrak, pemberitahuan minimal 14 hari sebelumnya.")
            }
            className="resize-none bg-nk-surface text-xs"
          />
        </div>
        <DialogFooter className="mt-3">
          <Button type="button" variant="outline" size="sm" onClick={() => handleClose(false)}>
            {isEn ? "Cancel" : "Batal"}
          </Button>
          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={isLoading}
            onClick={() => {
              onConfirm(reason);
              setReason("");
            }}
          >
            {isLoading && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
            {isEn ? "Confirm Rejection" : "Konfirmasi Tolak"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
