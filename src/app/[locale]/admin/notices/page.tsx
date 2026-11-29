"use client";

import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  Bell,
  Building2,
  Loader2,
  Megaphone,
  RefreshCw,
  Send,
  Users,
} from "lucide-react";
import AdminPageShell, { useAdminToast } from "@/components/admin/AdminPageShell";
import {
  AdminEmptyState,
  AdminGuardBanners,
  AdminKpiStrip,
  AdminKpiStripSkeleton,
  AdminSurface,
} from "@/components/admin/AdminPrimitives";
import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { formatReviewDate } from "@/lib/adminReviewStore";
import { cn } from "@/lib/utils";

type TargetAudience = "owner" | "seeker" | "semua";

interface NoticeBroadcastItem {
  id: string;
  title: string;
  body: string;
  target: TargetAudience | string;
  recipients: number;
  sentAt: string;
}

interface AudienceCounts {
  owners: number;
  seekers: number;
  total: number;
}

async function fetchNoticesSnapshot(): Promise<
  | { kind: "ok"; items: NoticeBroadcastItem[]; counts: AudienceCounts }
  | { kind: "auth" | "server" }
> {
  try {
    const [usersRes, noticesRes] = await Promise.all([
      fetch("/api/admin/users", { cache: "no-store" }),
      fetch("/api/admin/notices", { cache: "no-store" }),
    ]);

    if (
      usersRes.status === 401 ||
      usersRes.status === 403 ||
      noticesRes.status === 401 ||
      noticesRes.status === 403
    ) {
      return { kind: "auth" };
    }
    if (!usersRes.ok || !noticesRes.ok) {
      return { kind: "server" };
    }

    const usersJson = (await usersRes.json()) as {
      data?: Array<{ role?: string; status?: string }>;
    };
    const noticesJson = (await noticesRes.json()) as {
      data?: NoticeBroadcastItem[];
    };

    const userRows = Array.isArray(usersJson.data) ? usersJson.data : [];
    const owners = userRows.filter(
      (u) => u.role === "OWNER" && u.status === "ACTIVE",
    ).length;
    const seekers = userRows.filter(
      (u) => u.role === "SEEKER" && u.status === "ACTIVE",
    ).length;

    return {
      kind: "ok",
      items: Array.isArray(noticesJson.data) ? noticesJson.data : [],
      counts: { owners, seekers, total: owners + seekers },
    };
  } catch {
    return { kind: "server" };
  }
}

function NoticesLoadingSkeleton({ title }: { title: string }) {
  return (
    <AdminPageShell
      title={title}
      actions={<Skeleton className="h-8 w-24 rounded-lg" />}
    >
      <div aria-busy="true" className="space-y-7">
        <AdminKpiStripSkeleton kpis={3} />

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <Card className="overflow-hidden rounded-xl border-[#E5E4DE] shadow-[0_1px_3px_rgba(28,25,23,0.04)]">
            <CardHeader className="flex flex-row items-start gap-3 border-b border-nk-border bg-[#FAF8F4] px-5 py-4">
              <Skeleton className="size-9 shrink-0 rounded-lg" />
              <div className="space-y-1.5">
                <Skeleton className="h-5 w-40" />
                <Skeleton className="h-3.5 w-64 max-w-full" />
              </div>
            </CardHeader>
            <CardContent className="space-y-4 p-5">
              <div className="space-y-2">
                <Skeleton className="h-3.5 w-28" />
                <Skeleton className="h-9 w-full" />
                <Skeleton className="h-3 w-40" />
              </div>
              <div className="space-y-2">
                <Skeleton className="h-3.5 w-20" />
                <Skeleton className="h-9 w-full" />
              </div>
              <div className="space-y-2">
                <Skeleton className="h-3.5 w-24" />
                <Skeleton className="h-24 w-full" />
              </div>
              <div className="flex items-center justify-between pt-2">
                <Skeleton className="h-3.5 w-48" />
                <Skeleton className="h-9 w-28 rounded-lg" />
              </div>
            </CardContent>
          </Card>

          <Card className="overflow-hidden rounded-xl border-[#E5E4DE] shadow-[0_1px_3px_rgba(28,25,23,0.04)]">
            <CardHeader className="flex flex-row items-start gap-3 border-b border-nk-border bg-[#FAF8F4] px-5 py-4">
              <Skeleton className="size-9 shrink-0 rounded-lg" />
              <div className="space-y-1.5">
                <Skeleton className="h-5 w-44" />
                <Skeleton className="h-3.5 w-60 max-w-full" />
              </div>
            </CardHeader>
            <CardContent className="divide-y divide-nk-border p-0">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="flex items-start gap-3 px-5 py-4">
                  <Skeleton className="size-9 shrink-0 rounded-lg" />
                  <div className="flex-1 space-y-2">
                    <div className="flex items-center gap-2">
                      <Skeleton className="h-4 w-48" />
                      <Skeleton className="h-5 w-20 rounded-full" />
                    </div>
                    <Skeleton className="h-3.5 w-full max-w-md" />
                    <Skeleton className="h-3 w-36" />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </AdminPageShell>
  );
}

export default function AdminNoticesPage() {
  const t = useTranslations("admin.notices");
  const ts = useTranslations("admin.shared");
  const locale = useLocale();
  const { show } = useAdminToast();

  const [notices, setNotices] = useState<NoticeBroadcastItem[]>([]);
  const [counts, setCounts] = useState<AudienceCounts>({
    owners: 0,
    seekers: 0,
    total: 0,
  });
  const [isLoading, setIsLoading] = useState(true);
  const [authError, setAuthError] = useState<"auth" | "server" | null>(null);

  const [target, setTarget] = useState<TargetAudience>("owner");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [formError, setFormError] = useState(false);
  const [isSending, setIsSending] = useState(false);

  const applyOutcome = useCallback(
    (
      outcome:
        | { kind: "ok"; items: NoticeBroadcastItem[]; counts: AudienceCounts }
        | { kind: "auth" | "server" },
    ) => {
      if (outcome.kind === "ok") {
        setAuthError(null);
        setNotices(outcome.items);
        setCounts(outcome.counts);
      } else {
        setAuthError(outcome.kind);
        if (outcome.kind === "auth") setNotices([]);
      }
      setIsLoading(false);
    },
    [],
  );

  const reloadNotices = useCallback(async () => {
    setIsLoading(true);
    setAuthError(null);
    const outcome = await fetchNoticesSnapshot();
    applyOutcome(outcome);
  }, [applyOutcome]);

  useEffect(() => {
    let active = true;
    fetchNoticesSnapshot().then((outcome) => {
      if (active) applyOutcome(outcome);
    });
    return () => {
      active = false;
    };
  }, [applyOutcome]);

  const audienceLabelKey = (v: string) =>
    v === "owner" ? "targetOwner" : v === "seeker" ? "targetSeeker" : "targetAll";

  const estimatedRecipients =
    target === "owner"
      ? counts.owners
      : target === "seeker"
        ? counts.seekers
        : counts.total;

  const handleSend = async () => {
    if (isSending) return;
    if (title.trim().length < 4 || body.trim().length < 10) {
      setFormError(true);
      return;
    }

    setIsSending(true);
    try {
      const res = await fetch("/api/admin/notices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          target,
          title: title.trim(),
          body: body.trim(),
        }),
      });
      if (!res.ok) throw new Error("POST failed");

      const json = (await res.json()) as { data?: { count?: number } };
      const sentCount = json.data?.count ?? estimatedRecipients;
      show(t("toastSent", { count: sentCount }));
      setTitle("");
      setBody("");
      setFormError(false);

      const refreshed = await fetchNoticesSnapshot();
      applyOutcome(refreshed);
    } catch {
      show(t("sendError"), "error");
    } finally {
      setIsSending(false);
    }
  };

  if (isLoading) {
    return <NoticesLoadingSkeleton title={t("title")} />;
  }

  return (
    <AdminPageShell
      title={t("title")}
      actions={
        <Button
          variant="outline"
          size="sm"
          onClick={reloadNotices}
          disabled={isLoading}
        >
          <RefreshCw
            className={cn("size-3.5", isLoading && "animate-spin")}
            aria-hidden="true"
          />
          {ts("refreshBtn")}
        </Button>
      }
    >
      <AdminGuardBanners authError={authError} onRetry={reloadNotices} />

      <AdminKpiStrip
        ariaLabel={t("title")}
        items={[
          {
            label: t("statSent"),
            value: notices.length,
            note: t("statSentNote"),
            icon: Megaphone,
            tone: "terracotta",
          },
          {
            label: t("statOwners"),
            value: counts.owners,
            note: t("statOwnersNote"),
            icon: Building2,
            tone: "green",
          },
          {
            label: t("statSeekers"),
            value: counts.seekers,
            note: t("statSeekersNote"),
            icon: Users,
            tone: "neutral",
          },
        ]}
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        {/* Composer */}
        <AdminSurface
          title={t("composeTitle")}
          subtitle={t("composeSubtitle")}
          icon={Send}
        >
          <div className="space-y-4 p-5">
            <div className="space-y-2">
              <Label htmlFor="bc-target">{t("targetLabelFull")}</Label>
              <Select
                value={target}
                onValueChange={(v) => setTarget(v as TargetAudience)}
                items={[
                  { label: t("targetOwner"), value: "owner" },
                  { label: t("targetSeeker"), value: "seeker" },
                  { label: t("targetAll"), value: "semua" },
                ]}
              >
                <SelectTrigger
                  id="bc-target"
                  className="h-9 w-full border-nk-border bg-nk-surface"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="owner">{t("targetOwner")}</SelectItem>
                  <SelectItem value="seeker">{t("targetSeeker")}</SelectItem>
                  <SelectItem value="semua">{t("targetAll")}</SelectItem>
                </SelectContent>
              </Select>
              <div className="pt-0.5">
                <span className="inline-flex items-center gap-1.5 rounded-md border border-[#F3DFD7] bg-[#FDF8F6] px-2.5 py-1 text-xs font-medium text-[#9A4928] tabular-nums">
                  <Users className="size-3.5" aria-hidden="true" />
                  {t("estimate", { count: estimatedRecipients })}
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="bc-title">{t("titleLabel")}</Label>
                <span className="text-xs text-nk-text-muted tabular-nums">
                  {title.length}/80
                </span>
              </div>
              <Input
                id="bc-title"
                value={title}
                maxLength={80}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (formError) setFormError(false);
                }}
                placeholder={t("titlePlaceholder")}
                aria-invalid={formError}
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <Label htmlFor="bc-body">{t("bodyLabel")}</Label>
                <span className="text-xs text-nk-text-muted tabular-nums">
                  {body.length}/280
                </span>
              </div>
              <Textarea
                id="bc-body"
                rows={4}
                maxLength={280}
                value={body}
                onChange={(e) => {
                  setBody(e.target.value);
                  if (formError) setFormError(false);
                }}
                placeholder={t("bodyPlaceholder")}
                aria-invalid={formError}
              />
            </div>

            {formError && (
              <p className="text-xs text-[#9C3B32]">{t("formError")}</p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-nk-border pt-4">
              <p className="text-xs text-nk-text-muted">{t("sendHint")}</p>
              <Button
                size="sm"
                disabled={isSending}
                onClick={handleSend}
                className="border-transparent bg-[#C2633B] text-white shadow-xs hover:bg-[#A3502E]"
              >
                {isSending ? (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Send className="size-3.5" aria-hidden="true" />
                )}
                {isSending ? t("sending") : t("send")}
              </Button>
            </div>
          </div>
        </AdminSurface>

        {/* Broadcast History */}
        <AdminSurface
          title={t("historyTitle")}
          subtitle={t("historySubtitle")}
          icon={Bell}
        >
          {notices.length === 0 ? (
            <AdminEmptyState icon={Megaphone} title={t("empty")} />
          ) : (
            <div className="divide-y divide-nk-border">
              {notices.map((b) => (
                <div
                  key={b.id}
                  className="flex items-start gap-3 px-5 py-4 transition-colors hover:bg-[#FAF7F2]/80"
                >
                  <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg border border-[#EAD9D1] bg-[#FDF8F6] text-[#C2633B]">
                    <Megaphone className="size-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-medium text-nk-text">
                        {b.title}
                      </p>
                      <StatusBadge
                        color={
                          b.target === "owner"
                            ? "blue"
                            : b.target === "seeker"
                              ? "green"
                              : "gray"
                        }
                      >
                        {t(audienceLabelKey(b.target))}
                      </StatusBadge>
                    </div>
                    <p className="text-xs leading-relaxed text-nk-text-muted">
                      {b.body}
                    </p>
                    <p className="text-xs text-nk-text-muted tabular-nums">
                      {t("sentTo", { count: b.recipients })} ·{" "}
                      {b.sentAt
                        ? formatReviewDate(b.sentAt.slice(0, 10), locale)
                        : "—"}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </AdminSurface>
      </div>
    </AdminPageShell>
  );
}
