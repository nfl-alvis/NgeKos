"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { usePathname, useRouter } from "@/i18n/navigation";
import DashboardShell from "@/components/DashboardShell";
import TelegramConnectCard from "@/components/owner/TelegramConnectCard";
import { createClient } from "@/lib/supabase/client";
import { useSession } from "@/components/SessionProvider";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { toast } from "@/hooks/use-toast";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { AlertCircle, CheckCircle2, Globe, Loader2, RefreshCw, ShieldCheck, Trash2 } from "lucide-react";

interface MeProfileResponse {
  fullName?: string;
  email?: string;
  phone?: string;
  locale?: string;
  preferences?: {
    pushNotifications?: boolean;
    emailNotifications?: boolean;
    marketingNotifications?: boolean;
  };
}

async function fetchOwnerProfile(signal?: AbortSignal): Promise<MeProfileResponse | null> {
  const res = await fetch("/api/me", { signal });
  if (!res.ok) throw new Error("Failed to load profile");
  const json = await res.json();
  return json?.data ?? null;
}

export default function OwnerSettingsPage() {
  const t = useTranslations("owner.settings");
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const { user, logout } = useSession();
  const isEn = locale === "en";

  const [loadingProfile, setLoadingProfile] = useState(true);
  const [loadError, setLoadError] = useState(false);

  // Profile
  const [name, setName] = useState(user?.name || "");
  const [email, setEmail] = useState(user?.email || "");
  const [phone, setPhone] = useState("");
  const [lang, setLang] = useState(locale);
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSaved, setProfileSaved] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);

  // Notification prefs
  const [notifs, setNotifs] = useState({
    bookingAlerts: true,
    paymentAlerts: true,
    complaintAlerts: true,
    verificationStatus: true,
    monthlyDigest: true,
  });
  const [savingNotifs, setSavingNotifs] = useState(false);
  const [notifsSaved, setNotifsSaved] = useState(false);

  // Password
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  // Delete
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchOwnerProfile(controller.signal)
      .then((d) => {
        setLoadError(false);
        if (d) {
          if (d.fullName) setName(d.fullName);
          if (d.email) setEmail(d.email);
          if (d.phone) setPhone(d.phone);
          if (d.preferences) {
            setNotifs((prev) => ({
              ...prev,
              bookingAlerts: d.preferences?.pushNotifications ?? prev.bookingAlerts,
              paymentAlerts: d.preferences?.emailNotifications ?? prev.paymentAlerts,
              complaintAlerts: d.preferences?.pushNotifications ?? prev.complaintAlerts,
              verificationStatus: true,
              monthlyDigest: d.preferences?.marketingNotifications ?? prev.monthlyDigest,
            }));
          }
        }
      })
      .catch((err: unknown) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setLoadError(true);
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoadingProfile(false);
        }
      });
    return () => controller.abort();
  }, []);

  const handleRetryProfile = () => {
    setLoadingProfile(true);
    setLoadError(false);
    fetchOwnerProfile()
      .then((d) => {
        if (d) {
          if (d.fullName) setName(d.fullName);
          if (d.email) setEmail(d.email);
          if (d.phone) setPhone(d.phone);
        }
      })
      .catch(() => setLoadError(true))
      .finally(() => setLoadingProfile(false));
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setProfileError(null);
    setProfileSaved(false);

    try {
      const res = await fetch("/api/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: name.trim(),
          phone: phone.trim() ? phone.trim().replace(/\s+/g, "") : undefined,
          locale: lang as "id" | "en",
        }),
      });

      if (!res.ok) {
        const json = await res.json().catch(() => null);
        throw new Error(json?.error?.message || (isEn ? "Failed to save." : "Gagal menyimpan."));
      }

      setProfileSaved(true);
      toast.success(isEn ? "Profile settings saved." : "Pengaturan profil berhasil disimpan.");
      setTimeout(() => setProfileSaved(false), 3000);

      if (lang !== locale) {
        router.replace(pathname, { locale: lang });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : isEn ? "An error occurred." : "Terjadi kesalahan.";
      setProfileError(msg);
      toast.error(msg);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleToggleNotif = async (key: keyof typeof notifs, value: boolean) => {
    const updated = { ...notifs, [key]: value };
    setNotifs(updated);
    setSavingNotifs(true);
    setNotifsSaved(false);

    try {
      const res = await fetch("/api/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pushNotifications: updated.bookingAlerts || updated.complaintAlerts,
          emailNotifications: updated.paymentAlerts,
          marketingNotifications: updated.monthlyDigest,
        }),
      });
      if (!res.ok) throw new Error();
      setNotifsSaved(true);
      toast.success(isEn ? "Notification preferences updated." : "Preferensi notifikasi diperbarui.");
      setTimeout(() => setNotifsSaved(false), 3000);
    } catch {
      toast.error(isEn ? "Failed to save notification preferences." : "Gagal menyimpan preferensi notifikasi.");
    } finally {
      setSavingNotifs(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(false);

    if (newPassword.length < 8) {
      const msg = isEn ? "Password must be at least 8 characters." : "Kata sandi minimal 8 karakter.";
      setPasswordError(msg);
      toast.error(msg);
      return;
    }
    if (newPassword !== confirmPassword) {
      const msg = isEn ? "Passwords don't match." : "Konfirmasi kata sandi tidak cocok.";
      setPasswordError(msg);
      toast.error(msg);
      return;
    }

    setSavingPassword(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw new Error(error.message);

      setPasswordSuccess(true);
      toast.success(isEn ? "Password updated successfully." : "Kata sandi berhasil diperbarui.");
      setNewPassword("");
      setConfirmPassword("");
      setTimeout(() => setPasswordSuccess(false), 5000);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : isEn
            ? "Failed to update password."
            : "Gagal memperbarui kata sandi.";
      setPasswordError(msg);
      toast.error(msg);
    } finally {
      setSavingPassword(false);
    }
  };

  const handleDeleteAccount = async () => {
    setDeleting(true);
    setDeleteError(null);

    try {
      const res = await fetch("/api/me", { method: "DELETE" });
      if (!res.ok) {
        const json = await res.json().catch(() => null);
        throw new Error(json?.error?.message || (isEn ? "Failed to delete account." : "Gagal menghapus akun."));
      }
      toast.success(isEn ? "Account deleted." : "Akun berhasil dihapus.");
      await logout();
      router.push("/login");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : isEn ? "Error deleting account." : "Gagal menghapus akun.";
      setDeleteError(msg);
      toast.error(msg);
      setDeleting(false);
    }
  };

  const NOTIF_ITEMS = [
    { key: "bookingAlerts" as const, label: t("notifBooking"), desc: t("notifBookingSub") },
    { key: "paymentAlerts" as const, label: t("notifPayment"), desc: t("notifPaymentSub") },
    { key: "complaintAlerts" as const, label: t("notifComplaint"), desc: t("notifComplaintSub") },
    { key: "verificationStatus" as const, label: t("notifVerification"), desc: t("notifVerificationSub") },
    { key: "monthlyDigest" as const, label: t("notifMonthly"), desc: t("notifMonthlySub") },
  ];

  return (
    <DashboardShell role="owner">
      <div className="space-y-6">
        <header>
          <h1 className="text-2xl font-semibold tracking-[-0.02em] text-nk-text sm:text-[28px]">
            {t("title")}
          </h1>
          <p className="mt-1 text-sm text-nk-text-muted">
            {isEn
              ? "Manage your owner account details, notification channels, Telegram bot, and security."
              : "Kelola profil akun pemilik kos, bahasa dashboard, bot Telegram, dan keamanan kata sandi."}
          </p>
        </header>

        {loadError && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#EBC4C0] bg-[#FAEAE8] px-4 py-3 text-xs text-[#9C3B32]"
          >
            <span className="flex items-center gap-2 font-medium">
              <AlertCircle className="size-4 shrink-0" aria-hidden="true" />
              {isEn ? "Unable to load profile details." : "Gagal memuat data profil."}
            </span>
            <Button type="button" variant="outline" size="sm" onClick={handleRetryProfile}>
              <RefreshCw className="size-3.5" aria-hidden="true" />
              {isEn ? "Retry" : "Coba Lagi"}
            </Button>
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 lg:items-start">
          <div className="flex flex-col gap-6 lg:col-span-2">
            {/* Profil */}
            <section className="rounded-xl border border-[#E5E4DE] bg-nk-surface p-5 shadow-[0_1px_2px_rgba(28,25,23,0.04)] sm:p-6">
              <div className="mb-5 flex items-center justify-between gap-3 border-b border-[#F1EFE9] pb-4">
                <h2 className="text-base font-semibold text-nk-text">{t("tabProfile")}</h2>
                {profileSaved && (
                  <span className="flex items-center gap-1 text-xs font-medium text-[#2F6B3C]">
                    <CheckCircle2 className="size-3.5" aria-hidden="true" />
                    <span>{t("saved")}</span>
                  </span>
                )}
              </div>

              {profileError && (
                <Alert variant="destructive" className="mb-4">
                  <AlertCircle className="size-4" aria-hidden="true" />
                  <AlertDescription className="text-xs">{profileError}</AlertDescription>
                </Alert>
              )}

              {loadingProfile ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  <Skeleton className="h-16 w-full rounded-lg" />
                  <Skeleton className="h-16 w-full rounded-lg" />
                  <Skeleton className="h-16 w-full rounded-lg" />
                </div>
              ) : (
                <form onSubmit={handleSaveProfile}>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <Label htmlFor="ow-name" className="text-xs text-nk-text-muted">
                        {t("name")}
                      </Label>
                      <Input
                        id="ow-name"
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="mt-1.5 h-10"
                      />
                    </div>
                    <div>
                      <Label htmlFor="ow-email" className="text-xs text-nk-text-muted">
                        {t("email")}
                      </Label>
                      <Input
                        id="ow-email"
                        type="email"
                        readOnly
                        value={email}
                        className="mt-1.5 h-10 cursor-not-allowed bg-nk-section text-nk-text-muted"
                      />
                    </div>
                    <div>
                      <Label htmlFor="ow-phone" className="text-xs text-nk-text-muted">
                        {t("phone")}
                      </Label>
                      <Input
                        id="ow-phone"
                        type="tel"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder={t("phonePlaceholder")}
                        className="mt-1.5 h-10 tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="mt-5 flex flex-wrap items-center gap-3">
                    <Button type="submit" variant="primary" disabled={savingProfile}>
                      {savingProfile && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
                      <span>{savingProfile ? t("saving") : t("save")}</span>
                    </Button>
                    <span className="text-xs text-nk-text-muted">{t("googleNote")}</span>
                  </div>
                </form>
              )}
            </section>

            {/* Bahasa */}
            <section className="rounded-xl border border-[#E5E4DE] bg-nk-surface p-5 shadow-[0_1px_2px_rgba(28,25,23,0.04)] sm:p-6">
              <div className="mb-4 flex items-center gap-2 border-b border-[#F1EFE9] pb-4">
                <Globe className="size-4 text-nk-text-muted" aria-hidden="true" />
                <h2 className="text-base font-semibold text-nk-text">{t("language")}</h2>
              </div>
              <p className="mb-3 text-xs text-nk-text-muted">{t("langDesc")}</p>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setLang("id");
                    if (locale !== "id") router.replace(pathname, { locale: "id" });
                  }}
                  className={`flex items-center gap-2.5 rounded-lg border px-4 py-2.5 text-sm transition-colors cursor-pointer ${
                    lang === "id"
                      ? "border-nk-accent bg-[#FDF8F6] font-medium text-nk-accent"
                      : "border-nk-border bg-nk-surface text-nk-text hover:bg-nk-warm"
                  }`}
                >
                  <span className="rounded border border-current/25 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide">
                    ID
                  </span>
                  <span>{t("langId")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLang("en");
                    if (locale !== "en") router.replace(pathname, { locale: "en" });
                  }}
                  className={`flex items-center gap-2.5 rounded-lg border px-4 py-2.5 text-sm transition-colors cursor-pointer ${
                    lang === "en"
                      ? "border-nk-accent bg-[#FDF8F6] font-medium text-nk-accent"
                      : "border-nk-border bg-nk-surface text-nk-text hover:bg-nk-warm"
                  }`}
                >
                  <span className="rounded border border-current/25 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide">
                    EN
                  </span>
                  <span>{t("langEn")}</span>
                </button>
              </div>
            </section>

            {/* Telegram */}
            <TelegramConnectCard isOwner={true} />

            {/* Preferensi Notifikasi */}
            <section className="overflow-hidden rounded-xl border border-[#E5E4DE] bg-nk-surface shadow-[0_1px_2px_rgba(28,25,23,0.04)]">
              <div className="flex items-center justify-between gap-3 border-b border-[#F1EFE9] px-5 py-4 sm:px-6">
                <h2 className="text-base font-semibold text-nk-text">{t("notifSectionTitle")}</h2>
                {notifsSaved ? (
                  <span className="flex items-center gap-1 text-xs font-medium text-[#2F6B3C]">
                    <CheckCircle2 className="size-3.5" aria-hidden="true" />
                    <span>{t("saved")}</span>
                  </span>
                ) : savingNotifs ? (
                  <span className="flex items-center gap-1 text-xs text-nk-text-muted">
                    <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                    <span>{t("saving")}</span>
                  </span>
                ) : null}
              </div>
              <div className="divide-y divide-[#F1EFE9]">
                {NOTIF_ITEMS.map((item) => (
                  <div key={item.key} className="flex items-center justify-between gap-4 px-5 py-3.5 sm:px-6">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-nk-text">{item.label}</p>
                      <p className="text-xs text-nk-text-muted">{item.desc}</p>
                    </div>
                    <Switch
                      checked={notifs[item.key]}
                      onCheckedChange={(val) => handleToggleNotif(item.key, val)}
                      aria-label={item.label}
                    />
                  </div>
                ))}
              </div>
            </section>

            {/* Ubah Kata Sandi */}
            <section className="rounded-xl border border-[#E5E4DE] bg-nk-surface p-5 shadow-[0_1px_2px_rgba(28,25,23,0.04)] sm:p-6">
              <h2 className="mb-4 border-b border-[#F1EFE9] pb-4 text-base font-semibold text-nk-text">
                {t("securityTitle")}
              </h2>

              {passwordSuccess && (
                <Alert className="mb-4 border-[#BFDCC5] bg-[#E9F4EC] text-[#2F6B3C]">
                  <ShieldCheck className="size-4 text-[#2F6B3C]" aria-hidden="true" />
                  <AlertTitle>{isEn ? "Password Updated" : "Kata Sandi Diperbarui"}</AlertTitle>
                  <AlertDescription className="text-xs">{t("passwordSuccess")}</AlertDescription>
                </Alert>
              )}

              {passwordError && (
                <Alert variant="destructive" className="mb-4">
                  <AlertCircle className="size-4" aria-hidden="true" />
                  <AlertDescription className="text-xs">{passwordError}</AlertDescription>
                </Alert>
              )}

              <form onSubmit={handleChangePassword}>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="ow-pass" className="text-xs text-nk-text-muted">
                      {t("newPassword")}
                    </Label>
                    <Input
                      id="ow-pass"
                      type="password"
                      required
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder={isEn ? "Min. 8 characters" : "Minimal 8 karakter"}
                      className="mt-1.5 h-10"
                    />
                  </div>
                  <div>
                    <Label htmlFor="ow-pass2" className="text-xs text-nk-text-muted">
                      {t("confirmPassword")}
                    </Label>
                    <Input
                      id="ow-pass2"
                      type="password"
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder={isEn ? "Repeat new password" : "Ulangi kata sandi baru"}
                      className="mt-1.5 h-10"
                    />
                  </div>
                </div>
                <div className="mt-5">
                  <Button type="submit" variant="primary" disabled={savingPassword || !newPassword}>
                    {savingPassword && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
                    <span>{savingPassword ? t("saving") : t("savePassword")}</span>
                  </Button>
                </div>
              </form>
            </section>
          </div>

          {/* Hapus Akun — self-contained right card (lg:items-start stops full-height stretch!) */}
          <section className="rounded-xl border border-[#EBC4C0] bg-nk-surface p-5 shadow-[0_1px_2px_rgba(28,25,23,0.04)] sm:p-6">
            <h2 className="text-base font-semibold text-[#9C3B32]">{t("dangerTitle")}</h2>
            <p className="mt-2 text-xs leading-relaxed text-nk-text-muted">{t("dangerDesc")}</p>
            <Button
              type="button"
              variant="destructive"
              onClick={() => setDeleteOpen(true)}
              className="mt-5 w-full"
            >
              <Trash2 className="size-4" aria-hidden="true" />
              <span>{t("deleteAccount")}</span>
            </Button>
          </section>
        </div>
      </div>

      {/* Dialog Hapus Akun */}
      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold text-[#9C3B32]">
              {t("deleteConfirmTitle")}
            </DialogTitle>
            <DialogDescription className="mt-1 text-xs leading-relaxed text-nk-text-muted">
              {t("deleteConfirmDesc")}
            </DialogDescription>
          </DialogHeader>

          {deleteError && (
            <Alert variant="destructive" className="mt-2">
              <AlertCircle className="size-4" aria-hidden="true" />
              <AlertDescription className="text-xs">{deleteError}</AlertDescription>
            </Alert>
          )}

          <DialogFooter className="mt-4 flex gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setDeleteOpen(false)}
              disabled={deleting}
            >
              {t("cancel")}
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              onClick={handleDeleteAccount}
              disabled={deleting}
              className="bg-[#9C3B32] hover:bg-[#7F2F28]"
            >
              {deleting && <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />}
              <span>{deleting ? t("saving") : t("deleteAccount")}</span>
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </DashboardShell>
  );
}
