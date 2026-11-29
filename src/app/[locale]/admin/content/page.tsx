"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import {
  ArrowUpRight,
  Ban,
  Building2,
  Eye,
  EyeOff,
  FileText,
  HelpCircle,
  MapPin,
  RefreshCw,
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
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatReviewDate } from "@/lib/reviewDates";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

interface CitySummary {
  name: string;
  slug: string;
  propertyCount: number;
  roomCount: number;
  status: "tayang" | "disembunyikan";
}

interface ContentFaqGroup {
  key: string;
  itemCount: number;
  updatedAt: string | null;
}

interface ContentPolicyDoc {
  slug: string;
  href: string;
  status: "tayang" | "disembunyikan";
}

interface ContentSnapshot {
  cities: CitySummary[];
  faqGroups: ContentFaqGroup[];
  policyDocs: ContentPolicyDoc[];
}

async function fetchContentSnapshot(): Promise<
  { kind: "ok"; snapshot: ContentSnapshot } | { kind: "auth" | "server" }
> {
  try {
    const res = await fetch("/api/admin/content", { cache: "no-store" });
    if (res.status === 401 || res.status === 403) return { kind: "auth" };
    if (!res.ok) return { kind: "server" };

    const json = (await res.json()) as { data?: ContentSnapshot };
    return {
      kind: "ok",
      snapshot: {
        cities: Array.isArray(json.data?.cities) ? json.data.cities : [],
        faqGroups: Array.isArray(json.data?.faqGroups) ? json.data.faqGroups : [],
        policyDocs: Array.isArray(json.data?.policyDocs) ? json.data.policyDocs : [],
      },
    };
  } catch {
    return { kind: "server" };
  }
}

function ContentLoadingSkeleton({ title }: { title: string }) {
  return (
    <AdminPageShell
      title={title}
      actions={<Skeleton className="h-8 w-24 rounded-lg" />}
    >
      <div aria-busy="true" className="space-y-7">
        <AdminKpiStripSkeleton kpis={3} />

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <Card className="overflow-hidden rounded-xl border-[#E5E4DE] shadow-[0_1px_3px_rgba(28,25,23,0.04)]">
            <CardHeader className="flex flex-row items-start gap-3 border-b border-nk-border bg-[#FAF8F4] px-5 py-4">
              <Skeleton className="size-9 shrink-0 rounded-lg" />
              <div className="space-y-1.5">
                <Skeleton className="h-5 w-36" />
                <Skeleton className="h-3.5 w-64 max-w-full" />
              </div>
            </CardHeader>
            <CardContent className="divide-y divide-nk-border p-0">
              {[0, 1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="flex items-center justify-between gap-4 px-5 py-3.5"
                >
                  <Skeleton className="h-4 w-28" />
                  <Skeleton className="h-4 w-12" />
                  <Skeleton className="h-4 w-12" />
                  <Skeleton className="h-6 w-20 rounded-full" />
                </div>
              ))}
            </CardContent>
          </Card>

          <div className="space-y-6">
            <Card className="overflow-hidden rounded-xl border-[#E5E4DE] shadow-[0_1px_3px_rgba(28,25,23,0.04)]">
              <CardHeader className="flex flex-row items-start gap-3 border-b border-nk-border bg-[#FAF8F4] px-5 py-4">
                <Skeleton className="size-9 shrink-0 rounded-lg" />
                <div className="space-y-1.5">
                  <Skeleton className="h-5 w-32" />
                  <Skeleton className="h-3.5 w-56 max-w-full" />
                </div>
              </CardHeader>
              <CardContent className="divide-y divide-nk-border p-0">
                {[0, 1, 2].map((i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between gap-4 px-5 py-3.5"
                  >
                    <Skeleton className="h-4 w-48" />
                    <Skeleton className="h-3.5 w-24" />
                  </div>
                ))}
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
                  <div
                    key={i}
                    className="flex items-center justify-between gap-4 px-5 py-3.5"
                  >
                    <div className="space-y-1.5">
                      <Skeleton className="h-4 w-40" />
                      <Skeleton className="h-3 w-28" />
                    </div>
                    <Skeleton className="h-6 w-20 rounded-full" />
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </AdminPageShell>
  );
}

export default function AdminContentPage() {
  const t = useTranslations("admin.content");
  const ts = useTranslations("admin.shared");
  const locale = useLocale();
  const { show } = useAdminToast();

  const [cities, setCities] = useState<CitySummary[]>([]);
  const [faqGroups, setFaqGroups] = useState<ContentFaqGroup[]>([]);
  const [policyDocs, setPolicyDocs] = useState<ContentPolicyDoc[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [authError, setAuthError] = useState<"auth" | "server" | null>(null);

  const applyOutcome = useCallback(
    (
      outcome:
        | { kind: "ok"; snapshot: ContentSnapshot }
        | { kind: "auth" | "server" },
    ) => {
      if (outcome.kind === "ok") {
        setAuthError(null);
        setCities(outcome.snapshot.cities);
        setFaqGroups(outcome.snapshot.faqGroups);
        setPolicyDocs(outcome.snapshot.policyDocs);
      } else {
        setAuthError(outcome.kind);
        if (outcome.kind === "auth") {
          setCities([]);
          setFaqGroups([]);
          setPolicyDocs([]);
        }
      }
      setIsLoading(false);
    },
    [],
  );

  const reloadContent = useCallback(async () => {
    setIsLoading(true);
    setAuthError(null);
    const outcome = await fetchContentSnapshot();
    applyOutcome(outcome);
  }, [applyOutcome]);

  useEffect(() => {
    let active = true;
    fetchContentSnapshot().then((outcome) => {
      if (active) applyOutcome(outcome);
    });
    return () => {
      active = false;
    };
  }, [applyOutcome]);

  const metrics = useMemo(() => {
    const shownCities = cities.filter((c) => c.status === "tayang").length;
    const totalProperties = cities.reduce((sum, c) => sum + c.propertyCount, 0);
    const totalRooms = cities.reduce((sum, c) => sum + c.roomCount, 0);
    return { shownCities, totalProperties, totalRooms };
  }, [cities]);

  const toggleCityStatus = async (cityName: string) => {
    const current = cities.find((c) => c.name === cityName);
    if (!current) return;
    const nextActive = current.status !== "tayang";
    const nextStatus = nextActive ? "tayang" : "disembunyikan";

    setCities((prev) =>
      prev.map((c) => (c.name === cityName ? { ...c, status: nextStatus } : c)),
    );

    try {
      const res = await fetch("/api/admin/content", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ city: cityName, active: nextActive }),
      });
      if (!res.ok) throw new Error("update_failed");
      show(
        nextActive
          ? t("cityToggledShown", { city: cityName })
          : t("cityToggledHidden", { city: cityName }),
      );
    } catch {
      setCities((prev) =>
        prev.map((c) => (c.name === cityName ? { ...c, status: current.status } : c)),
      );
      show(ts("updateError"), "error");
    }
  };

  if (isLoading) {
    return <ContentLoadingSkeleton title={t("title")} />;
  }

  return (
    <AdminPageShell
      title={t("title")}
      actions={
        <Button
          variant="outline"
          size="sm"
          onClick={reloadContent}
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
      <AdminGuardBanners authError={authError} onRetry={reloadContent} />

      <AdminKpiStrip
        ariaLabel={t("title")}
        items={[
          {
            label: t("statCities"),
            value: cities.length,
            note: t("statCitiesNote", { shown: metrics.shownCities }),
            icon: MapPin,
            tone: "green",
          },
          {
            label: t("statProperties"),
            value: metrics.totalProperties,
            note: t("statPropertiesNote", { rooms: metrics.totalRooms }),
            icon: Building2,
            tone: "terracotta",
          },
          {
            label: t("statDocs"),
            value: faqGroups.length + policyDocs.length,
            note: t("statDocsNote", {
              faqs: faqGroups.length,
              docs: policyDocs.length,
            }),
            icon: FileText,
            tone: "neutral",
          },
        ]}
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* City coverage */}
        <AdminSurface
          title={t("cityTitle")}
          subtitle={t("citySubtitle")}
          icon={MapPin}
        >
          {cities.length === 0 ? (
            <AdminEmptyState icon={MapPin} title={ts("loadError")} />
          ) : (
            <>
              <div className="divide-y divide-nk-border md:hidden">
                {cities.map((c) => (
                  <div
                    key={c.name}
                    className="flex items-center justify-between gap-3 px-4 py-3.5"
                  >
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 font-medium text-nk-text">
                        <MapPin
                          className="size-3.5 shrink-0 text-nk-text-muted"
                          aria-hidden="true"
                        />
                        <span className="truncate">{c.name}</span>
                      </p>
                      <p className="mt-0.5 text-xs text-nk-text-muted tabular-nums">
                        {c.propertyCount} {t("cityColProperties")} ·{" "}
                        {c.roomCount} {t("cityColRooms")}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleCityStatus(c.name)}
                      className="inline-flex shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-nk-accent"
                    >
                      {c.status === "tayang" ? (
                        <StatusBadge color="green" className="whitespace-nowrap">
                          <Eye className="mr-1 size-3" aria-hidden="true" />
                          {t("cityShown")}
                        </StatusBadge>
                      ) : (
                        <StatusBadge color="gray" className="whitespace-nowrap">
                          <EyeOff className="mr-1 size-3" aria-hidden="true" />
                          {t("cityHidden")}
                        </StatusBadge>
                      )}
                    </button>
                  </div>
                ))}
              </div>

              <div className="hidden md:block">
                <Table className="w-full text-sm">
                  <TableHeader>
                    <TableRow className="border-b border-nk-border bg-[#F5F3EE]/80 text-xs font-medium text-[#57534E] hover:bg-[#F5F3EE]/80">
                      <TableHead className="px-5 py-3 font-medium">
                        {t("cityColName")}
                      </TableHead>
                      <TableHead className="px-3 py-3 text-right font-medium">
                        {t("cityColProperties")}
                      </TableHead>
                      <TableHead className="px-3 py-3 text-right font-medium">
                        {t("cityColRooms")}
                      </TableHead>
                      <TableHead className="px-5 py-3 text-right font-medium">
                        {t("colStatus")}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {cities.map((c) => (
                      <TableRow
                        key={c.name}
                        className="border-b border-nk-border transition-colors last:border-b-0 hover:bg-[#FAF7F2]/80"
                      >
                        <TableCell className="px-5 py-3.5">
                          <span className="flex items-center gap-2 font-medium text-nk-text">
                            <MapPin
                              className="size-3.5 shrink-0 text-nk-text-muted"
                              aria-hidden="true"
                            />
                            <span>{c.name}</span>
                          </span>
                        </TableCell>
                        <TableCell className="px-3 py-3.5 text-right text-nk-text tabular-nums">
                          {c.propertyCount}
                        </TableCell>
                        <TableCell className="px-3 py-3.5 text-right text-nk-text-muted tabular-nums">
                          {c.roomCount}
                        </TableCell>
                        <TableCell className="px-5 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => toggleCityStatus(c.name)}
                            className="inline-flex rounded-full focus-visible:outline-2 focus-visible:outline-nk-accent"
                          >
                            {c.status === "tayang" ? (
                              <StatusBadge
                                color="green"
                                className="whitespace-nowrap"
                              >
                                <Eye className="mr-1 size-3" aria-hidden="true" />
                                {t("cityShown")}
                              </StatusBadge>
                            ) : (
                              <StatusBadge
                                color="gray"
                                className="whitespace-nowrap"
                              >
                                <EyeOff
                                  className="mr-1 size-3"
                                  aria-hidden="true"
                                />
                                {t("cityHidden")}
                              </StatusBadge>
                            )}
                          </button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </AdminSurface>

        <div className="space-y-6">
          {/* FAQ sections */}
          <AdminSurface
            title={t("faqTitle")}
            subtitle={t("faqSubtitle")}
            icon={HelpCircle}
          >
            <div className="divide-y divide-nk-border">
              {faqGroups.length === 0 ? (
                <div className="px-5 py-6 text-xs text-nk-text-muted">
                  {t("faqSubtitle")}
                </div>
              ) : (
                faqGroups.map((g) => (
                  <div
                    key={g.key}
                    className="flex items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-[#FAF7F2]/80"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-[#EAD9D1] bg-[#FDF8F6] text-[#C2633B]"
                        aria-hidden="true"
                      >
                        <HelpCircle className="size-4" />
                      </span>
                      <p className="truncate text-sm font-medium text-nk-text">
                        {g.key === "booking"
                          ? t("faqGroup.groupBooking")
                          : g.key === "payment"
                            ? t("faqGroup.groupPayment")
                            : g.key === "owner"
                              ? t("faqGroup.groupOwner")
                              : g.key}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-3 text-xs text-nk-text-muted tabular-nums">
                      <span>{t("faqCount", { count: g.itemCount })}</span>
                      {g.updatedAt && <span>{formatReviewDate(g.updatedAt, locale)}</span>}
                    </div>
                  </div>
                ))
              )}
            </div>
            <div className="border-t border-nk-border bg-[#FAF8F4]/60 px-5 py-3.5">
              <Button variant="outline" size="sm" href="/faq">
                {t("faqOpen")}
                <ArrowUpRight className="size-3.5" aria-hidden="true" />
              </Button>
            </div>
          </AdminSurface>

          {/* Policy documents */}
          <AdminSurface
            title={t("policyTitle")}
            subtitle={t("policySubtitle")}
            icon={FileText}
          >
            <div className="divide-y divide-nk-border">
              {policyDocs.map((d) => (
                <Link
                  key={d.slug}
                  href={d.href}
                  className="flex items-center justify-between gap-3 px-5 py-3.5 transition-colors hover:bg-[#FAF7F2]/80"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className="flex size-8 shrink-0 items-center justify-center rounded-lg border border-[#E5E4DE] bg-[#F6F5F2] text-[#3A2618]"
                      aria-hidden="true"
                    >
                      <FileText className="size-4" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-nk-text">
                        {t(`policyName.${d.slug}`)}
                      </p>
                      <p className="text-xs text-nk-text-muted">{d.href}</p>
                    </div>
                  </div>
                  <StatusBadge color="green">{t("stTayang")}</StatusBadge>
                </Link>
              ))}
            </div>
            <div className="border-t border-nk-border bg-[#FAF8F4]/60 px-5 py-3.5">
              <p className="flex items-center gap-2 text-xs text-nk-text-muted">
                <Ban className="size-3.5 shrink-0" aria-hidden="true" />
                <span>{t("policyHint")}</span>
              </p>
            </div>
          </AdminSurface>
        </div>
      </div>
    </AdminPageShell>
  );
}
