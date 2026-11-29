"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { ExternalLink, Hourglass } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { StatusBadge } from "@/components/StatusBadge";
import FacilityIcon from "@/components/FacilityIcon";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { getPropertyBySlug } from "@/lib/data/properties";
import { FACILITY_META } from "@/lib/data/facilities";
import type { AdminReviewEntry } from "@/lib/data/types";
import { ageInDays, formatReviewDate } from "@/lib/adminReviewStore";
import { formatDistance, formatIDR } from "@/lib/utils";
import { getKosImage } from "@/lib/kosImages";

const GENDER_KEYS = {
  mixed: "genderMixed",
  male: "genderMale",
  female: "genderFemale",
} as const;

function resolvePropertyCover(entry: AdminReviewEntry): string {
  const realUpload = entry.images?.find(
    (u) => Boolean(u) && !u.includes("/storage/v1/object/public/property-images/defaults/"),
  );
  return realUpload || getKosImage(entry.propertySlug || entry.propertyName, "main");
}

/**
 * Modal detail verifikasi - dipakai halaman antrian (mode "review", lengkap
 * dengan aksi approve/reject + alasan wajib) dan riwayat (mode "detail",
 * baca-saja + hasil keputusan). Sumber data: entri antrian/riwayat +
 * snapshot properti asli (properties.ts) agar admin menilai dari data penuh.
 */
export default function VerificationDetailDialog({
  entry,
  mode,
  onOpenChange,
  onDecide,
}: {
  entry: AdminReviewEntry | null;
  mode: "review" | "detail";
  onOpenChange: (open: boolean) => void;
  onDecide?: (decision: "approved" | "rejected", reason?: string) => void;
}) {
  const t = useTranslations("admin.queue");
  const th = useTranslations("admin.history");
  const tl = useTranslations("list");
  const locale = useLocale();
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [reasonError, setReasonError] = useState(false);
  const [approveConfirm, setApproveConfirm] = useState(false);

  const staticProperty = entry ? getPropertyBySlug(entry.propertySlug) : undefined;
  const waiting = entry ? ageInDays(entry.submittedAt) : 0;

  const displayAddress = staticProperty?.address || entry?.address;
  const rawGender = (staticProperty?.gender || entry?.gender || "").toLowerCase();
  const genderKey =
    rawGender === "male" || rawGender === "female" || rawGender === "mixed"
      ? GENDER_KEYS[rawGender]
      : null;
  const displayPrice = staticProperty?.minPrice ?? entry?.minPrice;
  const displayDistance = staticProperty?.distanceToCampusM ?? entry?.distanceToCampusM;
  const displayRoomsSummary = staticProperty
    ? staticProperty.roomTypes.map((r) => `${r.name} (${r.available}/${r.total})`).join(" · ")
    : entry?.roomTypes?.length
      ? entry.roomTypes
          .map((r) =>
            typeof r.total === "number"
              ? `${r.name} (${r.total})`
              : `${r.name} (${formatIDR(r.pricePerMonth)})`,
          )
          .join(" · ")
      : undefined;
  const displayDeposit =
    staticProperty?.depositInfo ??
    (entry?.depositAmount != null && entry.depositAmount > 0
      ? formatIDR(entry.depositAmount)
      : undefined);
  const canViewListing =
    Boolean(entry?.propertySlug) &&
    (Boolean(staticProperty?.verified) || entry?.isVerified || entry?.decision === "approved");
  const hasPropertyDetails = Boolean(
    displayAddress ||
      genderKey ||
      (displayPrice && displayPrice > 0) ||
      displayRoomsSummary ||
      displayDeposit ||
      staticProperty?.facilities.length,
  );

  return (
    <Dialog
      open={entry !== null}
      onOpenChange={(o) => {
        if (!o) onOpenChange(false);
        else onOpenChange(true);
      }}
    >
      <DialogContent className="max-w-lg max-h-[88vh] overflow-y-auto border-nk-border bg-nk-surface">
        {entry && (
          <>
            <div>
              <h2 className="pr-8 text-lg font-semibold tracking-tight text-nk-text">
                {mode === "review" ? t("detailTitle") : th("detailTitle")}
              </h2>
              <p className="mt-0.5 font-mono text-xs text-nk-text-muted">{entry.id}</p>
            </div>

            {/* snapshot properti: gambar + identitas */}
            <div className="flex items-start gap-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={resolvePropertyCover(entry)}
                alt={entry.propertyName}
                width={96}
                height={64}
                onError={(e) => {
                  const fallback = getKosImage(entry.propertySlug || entry.propertyName, "main");
                  if (e.currentTarget.src !== window.location.origin + fallback) {
                    e.currentTarget.src = fallback;
                  }
                }}
                className="h-16 w-24 shrink-0 rounded-md object-cover ring-1 ring-nk-border"
              />
              <div className="min-w-0">
                <p className="truncate text-base font-semibold text-nk-text">
                  {entry.propertyName}
                </p>
                <p className="truncate text-sm text-nk-text-muted">
                  {[entry.district, entry.city].filter(Boolean).join(", ") || "—"}
                </p>
                {mode === "review" ? (
                  <p className="mt-1.5">
                    <StatusBadge color={waiting >= 5 ? "red" : "yellow"}>
                      <Hourglass className="mr-1 size-3" aria-hidden="true" />
                      {t("daysWaiting", { count: waiting })}
                    </StatusBadge>
                  </p>
                ) : (
                  entry.decision && (
                    <p className="mt-1.5">
                      <StatusBadge color={entry.decision === "approved" ? "green" : "red"}>
                        {entry.decision === "approved"
                          ? th("statusApproved")
                          : th("statusRejected")}
                      </StatusBadge>
                    </p>
                  )
                )}
              </div>
            </div>

            {/* data properti lengkap dari API / fallback seed */}
            {hasPropertyDetails && (
              <section className="rounded-lg border border-nk-border bg-nk-bg/50 p-4">
                <h3 className="text-sm font-semibold text-nk-text">{t("propertyData")}</h3>
                <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                  {displayAddress && (
                    <>
                      <dt className="text-nk-text-muted">{t("address")}</dt>
                      <dd className="text-right text-nk-text">{displayAddress}</dd>
                    </>
                  )}
                  {genderKey && (
                    <>
                      <dt className="text-nk-text-muted">{tl("gender")}</dt>
                      <dd className="text-right text-nk-text">{tl(genderKey)}</dd>
                    </>
                  )}
                  {displayPrice != null && displayPrice > 0 && (
                    <>
                      <dt className="text-nk-text-muted">{t("priceFrom")}</dt>
                      <dd className="text-right tabular-nums text-nk-text">
                        {formatIDR(displayPrice)} · {t("perMonth")}
                      </dd>
                    </>
                  )}
                  {displayDistance != null && displayDistance > 0 && (
                    <>
                      <dt className="text-nk-text-muted">{t("toCampus")}</dt>
                      <dd className="text-right tabular-nums text-nk-text">
                        {formatDistance(displayDistance)}
                      </dd>
                    </>
                  )}
                  {displayRoomsSummary && (
                    <>
                      <dt className="text-nk-text-muted">{t("roomTypes")}</dt>
                      <dd className="text-right text-nk-text">{displayRoomsSummary}</dd>
                    </>
                  )}
                  {displayDeposit && (
                    <>
                      <dt className="text-nk-text-muted">{t("deposit")}</dt>
                      <dd className="text-right tabular-nums text-nk-text">{displayDeposit}</dd>
                    </>
                  )}
                </dl>
                {staticProperty?.facilities.length ? (
                  <>
                    <p className="mt-4 text-xs font-medium text-nk-text-muted">
                      {t("facilities")}
                    </p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {staticProperty.facilities.map((f) => (
                        <span
                          key={f}
                          className="inline-flex items-center gap-1.5 rounded-md border border-nk-border bg-nk-surface px-2 py-1 text-xs text-nk-text"
                        >
                          <FacilityIcon facility={f} />
                          {locale === "id"
                            ? FACILITY_META[f]?.labelId
                            : FACILITY_META[f]?.labelEn}
                        </span>
                      ))}
                    </div>
                  </>
                ) : null}
                {canViewListing && (
                  <a
                    href={`/${locale}/kost/${entry.propertySlug}`}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium text-nk-accent underline underline-offset-4 hover:opacity-80"
                  >
                    <ExternalLink className="size-3.5" aria-hidden="true" />
                    {t("viewListing")}
                  </a>
                )}
              </section>
            )}

            {/* data owner */}
            <section>
              <h3 className="mb-2 text-sm font-semibold text-nk-text">{t("ownerData")}</h3>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
                <dt className="text-nk-text-muted">{t("colOwner")}</dt>
                <dd className="text-right font-medium text-nk-text">{entry.ownerName}</dd>
                <dt className="text-nk-text-muted">Email</dt>
                <dd className="truncate text-right text-nk-text">{entry.ownerEmail}</dd>
                <dt className="text-nk-text-muted">{t("ownerJoined")}</dt>
                <dd className="text-right tabular-nums text-nk-text">
                  {formatReviewDate(entry.ownerJoinedAt, locale)}
                </dd>
                <dt className="text-nk-text-muted">{t("colDate")}</dt>
                <dd className="text-right tabular-nums text-nk-text">
                  {formatReviewDate(entry.submittedAt, locale)}
                </dd>
              </dl>
            </section>

            {/* hasil keputusan (mode detail/riwayat) */}
            {mode === "detail" && entry.decidedAt && (
              <section className="rounded-lg border border-nk-border bg-nk-warm p-4">
                <h3 className="text-sm font-semibold text-nk-text">{t("decisionResult")}</h3>
                <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
                  <dt className="text-nk-text-muted">{th("colDecided")}</dt>
                  <dd className="text-right tabular-nums text-nk-text">
                    {formatReviewDate(entry.decidedAt, locale)}
                  </dd>
                  <dt className="text-nk-text-muted">{th("colBy")}</dt>
                  <dd className="text-right text-nk-text">
                    <span className="font-medium">{entry.decidedBy ?? "-"}</span>
                    {entry.decidedByEmail && (
                      <span className="block text-xs text-nk-text-muted">
                        {entry.decidedByEmail}
                      </span>
                    )}
                  </dd>
                  {entry.decision === "rejected" && entry.rejectionReason && (
                    <div className="col-span-2 mt-1 rounded-md border border-[#EBC4C0] bg-[#FAEAE8] p-3">
                      <p className="text-xs font-medium text-[#9C3B32]">
                        {th("rejectionReason")}
                      </p>
                      <p className="mt-1 text-sm text-nk-text">{entry.rejectionReason}</p>
                    </div>
                  )}
                </dl>
              </section>
            )}

            {/* alur keputusan (mode review) */}
            {mode === "review" && !rejectOpen && !approveConfirm && (
              <div className="mt-2 flex gap-3">
                <Button
                  variant="success"
                  className="flex-1"
                  onClick={() => setApproveConfirm(true)}
                >
                  {t("approve")}
                </Button>
                <Button
                  variant="destructive"
                  className="flex-1"
                  onClick={() => setRejectOpen(true)}
                >
                  {t("reject")}
                </Button>
              </div>
            )}

            {mode === "review" && approveConfirm && (
              <div className="mt-2 rounded-lg border border-[#BFDCC5] bg-[#E9F4EC] p-4">
                <p className="text-sm font-medium text-[#2F6B3C]">{t("approveConfirmTitle")}</p>
                <p className="mt-1 text-xs text-[#2F6B3C]/80">{t("approveConfirmBody")}</p>
                <div className="mt-3 flex gap-2">
                  <Button
                    variant="success"
                    size="sm"
                    onClick={() => onDecide?.("approved")}
                  >
                    {t("approveConfirmCta")}
                  </Button>
                  <Button variant="outline" size="sm" onClick={() => setApproveConfirm(false)}>
                    {t("cancel")}
                  </Button>
                </div>
              </div>
            )}

            {mode === "review" && rejectOpen && (
              <div className="mt-2 rounded-lg border border-[#EBC4C0] bg-[#FAEAE8] p-4">
                <p className="text-sm font-medium text-[#9C3B32]">{t("rejectTitle")}</p>
                <label
                  htmlFor="admin-reject-reason"
                  className="mt-3 block text-xs font-medium text-[#9C3B32]"
                >
                  {t("rejectReason")}
                </label>
                <Textarea
                  id="admin-reject-reason"
                  rows={3}
                  value={rejectReason}
                  onChange={(e) => {
                    setRejectReason(e.target.value);
                    setReasonError(false);
                  }}
                  aria-invalid={reasonError || undefined}
                  className="mt-1.5 bg-nk-surface"
                />
                {reasonError && (
                  <p className="mt-1.5 text-xs font-medium text-[#9C3B32]" role="alert">
                    {t("rejectReasonRequired")}
                  </p>
                )}
                <div className="mt-3 flex gap-2">
                  <Button
                    size="sm"
                    className="bg-[#9C3B32] text-white hover:opacity-90"
                    onClick={() => {
                      if (!rejectReason.trim()) {
                        setReasonError(true);
                        return;
                      }
                      onDecide?.("rejected", rejectReason.trim());
                    }}
                  >
                    {t("rejectConfirm")}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setRejectOpen(false);
                      setReasonError(false);
                    }}
                  >
                    {t("cancel")}
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
