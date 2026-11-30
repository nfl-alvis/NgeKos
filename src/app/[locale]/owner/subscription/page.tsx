"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { AlertCircle, Check, Loader2, RefreshCw } from "lucide-react";
import DashboardShell from "@/components/DashboardShell";
import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { toast } from "@/hooks/use-toast";
import { formatIDR, cn } from "@/lib/utils";

interface Plan {
  id: string;
  code: string;
  name: string;
  priceMonthly: number;
  maxProperties: number;
  maxRooms: number;
  advancedAnalytics: boolean;
  recommended?: boolean;
}

interface SubscriptionInfo {
  id: string;
  planId: string;
  planCode: string;
  planName: string;
  status: "TRIAL" | "ACTIVE" | "GRACE_PERIOD" | "EXPIRED" | "CANCELLED";
  trialDaysLeft: number;
  activeUntil: string;
}

function getErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

async function requestSubscription(isEn: boolean, signal?: AbortSignal): Promise<{
  subscription: SubscriptionInfo | null;
  plans: Plan[];
}> {
  const res = await fetch("/api/owner/subscription", { signal });
  if (!res.ok) {
    throw new Error(isEn ? "Unable to load subscription plans." : "Gagal memuat paket langganan.");
  }
  const json = await res.json();
  return {
    subscription: json.data?.subscription ?? null,
    plans: json.data?.plans ?? [],
  };
}

function SubscriptionSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex items-center gap-3">
        <Skeleton className="h-6 w-20 rounded-full" />
        <Skeleton className="h-4 w-44" />
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {[1, 2, 3].map((idx) => (
          <div
            key={idx}
            className="flex flex-col rounded-xl border border-[#E5E4DE] bg-nk-surface p-6 space-y-4"
          >
            <Skeleton className="h-5 w-28" />
            <Skeleton className="h-8 w-40" />
            <div className="space-y-2.5 pt-2">
              <Skeleton className="h-4 w-full" />
              <Skeleton className="h-4 w-5/6" />
              <Skeleton className="h-4 w-4/5" />
              <Skeleton className="h-4 w-3/4" />
            </div>
            <Skeleton className="mt-auto h-10 w-full rounded-lg" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function OwnerSubscriptionPage() {
  const t = useTranslations("owner.subscription");
  const locale = useLocale();
  const isEn = locale === "en";

  const [plans, setPlans] = useState<Plan[]>([]);
  const [subscription, setSubscription] = useState<SubscriptionInfo | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);

  async function reloadSubscription() {
    try {
      setIsRefreshing(true);
      setErrorMessage(null);
      const data = await requestSubscription(isEn);
      setSubscription(data.subscription);
      setPlans(data.plans);
    } catch (err: unknown) {
      setErrorMessage(getErrorMessage(err, isEn ? "Failed to load data" : "Gagal memuat data"));
    } finally {
      setIsRefreshing(false);
      setIsLoading(false);
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    requestSubscription(isEn, controller.signal)
      .then((data) => {
        setErrorMessage(null);
        setSubscription(data.subscription);
        setPlans(data.plans);
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setErrorMessage(getErrorMessage(err, isEn ? "Failed to load data" : "Gagal memuat data"));
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoading(false);
        }
      });
    return () => controller.abort();
  }, [isEn]);

  async function handleSelectPlan(planId: string) {
    try {
      setIsSubmitting(true);
      setErrorMessage(null);
      const res = await fetch("/api/owner/subscription", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "change_plan", planId }),
      });
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(
          errJson.error?.message ||
            errJson.message ||
            (isEn ? "Failed to update subscription plan." : "Gagal mengubah paket.")
        );
      }
      const json = await res.json();
      if (json.data?.requiresPayment && json.data?.redirectUrl) {
        window.location.assign(json.data.redirectUrl);
        return;
      }
      await reloadSubscription();
      toast.success(isEn ? "Subscription plan updated." : "Paket langganan berhasil diperbarui.");
    } catch (err: unknown) {
      const msg = getErrorMessage(
        err,
        isEn ? "Failed to process subscription." : "Gagal memproses langganan."
      );
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  }

  async function handleCancel() {
    try {
      setIsSubmitting(true);
      setErrorMessage(null);
      const res = await fetch("/api/owner/subscription", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "cancel" }),
      });
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(
          errJson.error?.message ||
            errJson.message ||
            (isEn ? "Failed to cancel subscription." : "Gagal membatalkan langganan.")
        );
      }
      setCancelOpen(false);
      await reloadSubscription();
      toast.success(isEn ? "Subscription cancelled." : "Paket langganan berhasil dibatalkan.");
    } catch (err: unknown) {
      const msg = getErrorMessage(
        err,
        isEn ? "Failed to cancel plan." : "Gagal membatalkan paket."
      );
      setErrorMessage(msg);
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  }

  const renderStatusBadge = () => {
    if (!subscription) return null;
    switch (subscription.status) {
      case "TRIAL":
        return <StatusBadge color="yellow">{t("statusTrial")}</StatusBadge>;
      case "ACTIVE":
        return <StatusBadge color="green">{t("statusActive")}</StatusBadge>;
      case "GRACE_PERIOD":
        return <StatusBadge color="red">{t("statusGrace")}</StatusBadge>;
      default:
        return <StatusBadge color="gray">{t("statusExpired")}</StatusBadge>;
    }
  };

  const endDate = !subscription
    ? ""
    : subscription.status === "TRIAL"
      ? t("trialLeft", { days: subscription.trialDaysLeft ?? 0 })
      : t("activeUntil", { date: subscription.activeUntil ?? "" });

  return (
    <DashboardShell role="owner">
      <div className="space-y-6">
        <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-[-0.02em] text-nk-text sm:text-[28px]">
              {t("title")}
            </h1>
            <p className="mt-1 max-w-2xl text-sm text-nk-text-muted">
              {isEn
                ? "Manage your kost portfolio quota, analytics features, and active billing cycle."
                : "Kelola kuota properti kost, fitur analitik lanjutan, dan siklus penagihan paket Anda."}
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={reloadSubscription}
            disabled={isRefreshing}
            className="w-fit"
          >
            <RefreshCw className={isRefreshing ? "size-3.5 animate-spin" : "size-3.5"} aria-hidden="true" />
            {isEn ? "Refresh" : "Segarkan"}
          </Button>
        </header>

        {errorMessage && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EBC4C0] bg-[#FAEAE8] px-4 py-3 text-xs text-[#9C3B32]"
          >
            <span className="flex items-center gap-2 font-medium">
              <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
              {errorMessage}
            </span>
            <Button type="button" variant="outline" size="sm" onClick={reloadSubscription} disabled={isRefreshing}>
              <RefreshCw className={isRefreshing ? "size-3.5 animate-spin" : "size-3.5"} aria-hidden="true" />
              {isEn ? "Retry" : "Coba Lagi"}
            </Button>
          </div>
        )}

        {isLoading ? (
          <SubscriptionSkeleton />
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#E5E4DE] bg-nk-surface px-5 py-3.5 shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
              {renderStatusBadge()}
              <span className="text-sm tabular-nums text-nk-text-muted">{endDate}</span>
            </div>

            {/* Plan cards */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {plans.map((plan) => {
                const isCurrent =
                  subscription?.planId === plan.id || subscription?.planCode === plan.code;
                const highlighted = plan.recommended;
                return (
                  <article
                    key={plan.id}
                    className={cn(
                      "relative flex flex-col rounded-xl border bg-nk-surface p-6 shadow-[0_1px_2px_rgba(28,25,23,0.04)]",
                      highlighted
                        ? "border-nk-accent ring-1 ring-nk-accent/25"
                        : "border-[#E5E4DE]"
                    )}
                  >
                    {highlighted && (
                      <span className="absolute -top-3 left-5 rounded-full bg-nk-accent px-3 py-0.5 text-xs font-medium text-nk-text-inverse">
                        {t("recommended")}
                      </span>
                    )}
                    <h2 className="text-lg font-semibold text-nk-text">{plan.name}</h2>
                    <p className="mt-1.5 flex items-baseline gap-1">
                      <span className="text-3xl font-semibold tracking-tight text-nk-text tabular-nums">
                        {formatIDR(plan.priceMonthly)}
                      </span>
                      <span className="text-sm text-nk-text-muted">
                        {isEn ? "/mo" : "/bln"}
                      </span>
                    </p>

                    <ul className="mt-6 flex flex-1 flex-col gap-2.5 text-sm text-nk-text">
                      <li className="flex items-start gap-2.5">
                        <Check className="mt-0.5 size-4 shrink-0 text-[#2F6B3C]" aria-hidden="true" />
                        <span className="tabular-nums">
                          {plan.maxProperties === 0
                            ? t("maxPropertiesUnlimited")
                            : t("maxProperties", { count: plan.maxProperties })}
                        </span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <Check className="mt-0.5 size-4 shrink-0 text-[#2F6B3C]" aria-hidden="true" />
                        <span className="tabular-nums">
                          {plan.maxRooms === 0
                            ? t("maxRoomsUnlimited")
                            : t("maxRooms", { count: plan.maxRooms })}
                        </span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <Check className="mt-0.5 size-4 shrink-0 text-[#2F6B3C]" aria-hidden="true" />
                        <span>
                          {t("analytics")}: {plan.advancedAnalytics ? t("yes") : t("no")}
                        </span>
                      </li>
                      <li className="flex items-start gap-2.5">
                        <Check className="mt-0.5 size-4 shrink-0 text-[#2F6B3C]" aria-hidden="true" />
                        <span>
                          {t("autoMessages")}: {t("yes")}
                        </span>
                      </li>
                    </ul>

                    {isCurrent ? (
                      <div className="mt-6 rounded-lg border border-nk-border bg-nk-section px-4 py-2.5 text-center text-sm font-medium text-nk-text-muted">
                        {t("currentPlan")}
                      </div>
                    ) : (
                      <Button
                        type="button"
                        variant={highlighted ? "primary" : "outline"}
                        disabled={isSubmitting}
                        onClick={() => handleSelectPlan(plan.id)}
                        className="mt-6 w-full"
                      >
                        {isSubmitting && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
                        {subscription?.status === "TRIAL" ? t("choose") : t("renew")}
                      </Button>
                    )}
                  </article>
                );
              })}
            </div>

            {subscription?.status === "ACTIVE" && (
              <div className="border-t border-nk-border pt-6">
                <button
                  type="button"
                  onClick={() => setCancelOpen(true)}
                  className="text-sm font-medium text-[#9C3B32] underline underline-offset-4 transition-opacity hover:opacity-80 cursor-pointer"
                >
                  {t("cancelTitle")}
                </button>
              </div>
            )}

            <Dialog open={cancelOpen} onOpenChange={(o) => !o && setCancelOpen(false)}>
              <DialogContent className="max-w-sm">
                <DialogHeader>
                  <DialogTitle>{t("cancelTitle")}</DialogTitle>
                  <DialogDescription className="text-sm text-nk-text-muted">
                    {t("cancelBody", { date: subscription?.activeUntil ?? "" })}
                  </DialogDescription>
                </DialogHeader>
                <DialogFooter className="mt-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setCancelOpen(false)}
                    disabled={isSubmitting}
                  >
                    {isEn ? "Keep Plan" : "Pertahankan Paket"}
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    disabled={isSubmitting}
                    onClick={handleCancel}
                    className="bg-[#9C3B32] hover:bg-[#7F2F28]"
                  >
                    {isSubmitting
                      ? isEn
                        ? "Cancelling..."
                        : "Memproses..."
                      : t("cancelConfirm")}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </>
        )}
      </div>
    </DashboardShell>
  );
}
