"use client";

import { useEffect, useState } from "react";
import { useLocale } from "next-intl";
import { CheckCircle2, ExternalLink, RefreshCw, Send, Unlink } from "lucide-react";
import { StatusBadge } from "@/components/StatusBadge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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

interface TelegramStatus {
  connected: boolean;
  username: string | null;
  connectedAt: string | null;
}

async function fetchTelegramStatus(signal?: AbortSignal): Promise<TelegramStatus | null> {
  const res = await fetch("/api/me", { signal });
  if (!res.ok) return null;
  const json = await res.json();
  return json?.data?.telegram ?? null;
}

export default function TelegramConnectCard({
  onStatusChange,
  isOwner = true,
}: {
  onStatusChange?: (status: TelegramStatus) => void;
  isOwner?: boolean;
}) {
  const locale = useLocale();
  const isEn = locale === "en";

  const [status, setStatus] = useState<TelegramStatus>({
    connected: false,
    username: null,
    connectedAt: null,
  });
  const [loading, setLoading] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [disconnectOpen, setDisconnectOpen] = useState(false);
  const [manualInput, setManualInput] = useState("");
  const [manualLoading, setManualLoading] = useState(false);
  const [connectUrl, setConnectUrl] = useState<string | null>(null);
  const [showManualReconnect, setShowManualReconnect] = useState(false);
  const [message, setMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchTelegramStatus(controller.signal)
      .then((tg) => {
        if (tg) {
          setStatus(tg);
          onStatusChange?.(tg);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });
    return () => controller.abort();
  }, [onStatusChange]);

  const refreshStatus = async () => {
    try {
      setLoading(true);
      const tg = await fetchTelegramStatus();
      if (tg) {
        setStatus(tg);
        onStatusChange?.(tg);
      }
    } catch (err) {
      console.error("Gagal memeriksa status Telegram:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleStartConnect = async () => {
    setConnecting(true);
    setMessage(null);
    try {
      const res = await fetch("/api/owner/telegram/connect", { method: "POST" });
      const json = await res.json();
      if (res.ok && json?.data?.url) {
        setConnectUrl(json.data.url);
        window.open(json.data.url, "_blank", "noopener,noreferrer");
        const msg = isEn
          ? "New Telegram link opened in a new tab! Press 'START' in the Telegram app to reconnect, then click 'Refresh Status' below."
          : "Tautan Telegram baru telah dibuka di tab baru! Tekan 'START' di aplikasi Telegram untuk menghubungkan ulang, lalu klik 'Perbarui Status' di bawah.";
        setMessage({ type: "success", text: msg });
        toast.success(msg);
      } else {
        const msg =
          json?.error?.message ||
          (isEn
            ? "Failed to generate Telegram connection link."
            : "Gagal membuat tautan koneksi Telegram.");
        setMessage({ type: "error", text: msg });
        toast.error(msg);
      }
    } catch {
      const msg = isEn ? "Network error occurred." : "Terjadi kesalahan jaringan.";
      setMessage({ type: "error", text: msg });
      toast.error(msg);
    } finally {
      setConnecting(false);
    }
  };

  const handleManualBind = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualInput.trim()) return;

    setManualLoading(true);
    setMessage(null);
    try {
      const isChatId = /^\d+$/.test(manualInput.trim());
      const body = isChatId
        ? { telegramChatId: manualInput.trim() }
        : { telegramUsername: manualInput.trim().replace(/^@/, "") };

      const res = await fetch("/api/owner/telegram/bind-manual", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();

      if (res.ok && json?.data?.success) {
        const msg = isEn
          ? "Telegram account linked successfully!"
          : "Akun Telegram berhasil dihubungkan secara manual!";
        setMessage({ type: "success", text: msg });
        toast.success(msg);
        setManualInput("");
        setShowManualReconnect(false);
        await refreshStatus();
      } else {
        const msg =
          json?.error?.message ||
          (isEn ? "Failed to link Telegram account." : "Gagal menghubungkan Telegram.");
        setMessage({ type: "error", text: msg });
        toast.error(msg);
      }
    } catch {
      const msg = isEn ? "Error while connecting." : "Terjadi kesalahan saat menghubungkan.";
      setMessage({ type: "error", text: msg });
      toast.error(msg);
    } finally {
      setManualLoading(false);
    }
  };

  const handleDisconnect = async () => {
    setDisconnecting(true);
    setMessage(null);
    try {
      const res = await fetch("/api/owner/telegram/disconnect", { method: "POST" });
      if (res.ok) {
        const msg = isEn
          ? "Telegram link disconnected successfully."
          : "Tautan Telegram berhasil diputuskan.";
        setMessage({ type: "success", text: msg });
        toast.success(msg);
        setConnectUrl(null);
        setDisconnectOpen(false);
        await refreshStatus();
      } else {
        const msg = isEn ? "Failed to disconnect Telegram." : "Gagal memutuskan tautan Telegram.";
        setMessage({ type: "error", text: msg });
        toast.error(msg);
      }
    } catch {
      const msg = isEn ? "Connection error." : "Terjadi kesalahan koneksi.";
      setMessage({ type: "error", text: msg });
      toast.error(msg);
    } finally {
      setDisconnecting(false);
    }
  };

  return (
    <section className="rounded-xl border border-[#E5E4DE] bg-nk-surface p-5 shadow-[0_1px_2px_rgba(28,25,23,0.04)] sm:p-6">
      <div className="flex items-start justify-between gap-4 pb-4">
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-lg border border-[#B9CCE4] bg-[#E8EFF8] text-[#33517C]">
            <Send className="size-4" aria-hidden="true" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-nk-text">
                {isEn
                  ? isOwner
                    ? "Telegram Bot Integration"
                    : "Telegram Bot Notifications"
                  : isOwner
                    ? "Integrasi Telegram Bot"
                    : "Notifikasi Telegram Bot"}
              </h2>
              {loading ? (
                <Skeleton className="h-5 w-24 rounded-full" />
              ) : status.connected ? (
                <StatusBadge color="green">
                  {isEn ? "Connected" : "Sudah Konek"}
                </StatusBadge>
              ) : (
                <StatusBadge color="yellow">
                  {isEn ? "Not Connected" : "Belum Terhubung"}
                </StatusBadge>
              )}
            </div>
            <p className="mt-1 text-xs leading-relaxed text-nk-text-muted">
              {status.connected
                ? isEn
                  ? "Your Telegram account is actively connected and ready to receive real-time notifications."
                  : "Akun Telegram Anda sudah aktif terhubung dan siap menerima notifikasi instan."
                : isOwner
                  ? isEn
                    ? "Receive chat messages from prospective tenants and reply directly from the dashboard."
                    : "Terima chat dari calon penyewa dan balas langsung dari website."
                  : isEn
                    ? "Get instant alerts for owner replies and rental status updates on Telegram."
                    : "Terima notifikasi balasan pesan pemilik kost dan update sewa langsung di Telegram."}
            </p>
          </div>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={refreshStatus}
          disabled={loading}
          aria-label={isEn ? "Refresh status" : "Perbarui status"}
          className="size-8 shrink-0 p-0"
        >
          <RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
        </Button>
      </div>

      {message && (
        <div
          className={`mb-4 rounded-lg border p-3 text-xs leading-relaxed ${
            message.type === "success"
              ? "border-[#BFDCC5] bg-[#E9F4EC] text-[#2F6B3C]"
              : "border-[#EBC4C0] bg-[#FAEAE8] text-[#9C3B32]"
          }`}
        >
          {message.text}
        </div>
      )}

      {loading ? (
        <Skeleton className="h-24 w-full rounded-xl" />
      ) : status.connected ? (
        <div className="space-y-4">
          <div className="flex flex-col gap-4 rounded-xl border border-[#BFDCC5] bg-[#E9F4EC]/60 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-[#BFDCC5] bg-nk-surface text-[#2F6B3C]">
                <CheckCircle2 className="size-4" aria-hidden="true" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-sm font-semibold text-[#2F6B3C]">
                    {isEn ? "Telegram Connected" : "Telegram Sudah Konek"}
                  </p>
                  <StatusBadge color="green" className="text-[10px]">
                    {isEn ? "Active" : "Aktif"}
                  </StatusBadge>
                </div>
                <p className="mt-0.5 text-xs text-nk-text-muted">
                  {status.username ? `@${status.username}` : isEn ? "Verified Account" : "Akun Terverifikasi"}
                  {status.connectedAt && (
                    <span className="ml-2 tabular-nums">
                      · {isEn ? "Connected since " : "Terhubung sejak "}
                      {new Date(status.connectedAt).toLocaleDateString(isEn ? "en-US" : "id-ID", {
                        day: "numeric",
                        month: "long",
                        year: "numeric",
                      })}
                    </span>
                  )}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={connecting}
                onClick={handleStartConnect}
              >
                <RefreshCw className={`size-3.5 ${connecting ? "animate-spin" : ""}`} aria-hidden="true" />
                <span>
                  {connecting
                    ? isEn
                      ? "Preparing..."
                      : "Menyiapkan..."
                    : isEn
                      ? "Reconnect Telegram"
                      : "Rekonek Telegram"}
                </span>
              </Button>

              <Button
                type="button"
                variant="destructive"
                size="sm"
                disabled={disconnecting}
                onClick={() => setDisconnectOpen(true)}
              >
                <Unlink className="size-3.5" aria-hidden="true" />
                <span>
                  {disconnecting
                    ? isEn
                      ? "Disconnecting..."
                      : "Memutuskan..."
                    : isEn
                      ? "Disconnect"
                      : "Putuskan"}
                </span>
              </Button>
            </div>
          </div>

          {connectUrl && (
            <div className="rounded-lg border border-[#B9CCE4] bg-[#E8EFF8]/60 p-3.5 text-xs">
              <p className="font-medium text-nk-text">
                {isEn ? "Telegram Reconnection Link Generated:" : "Tautan Rekonek Telegram Telah Dibuat:"}
              </p>
              <p className="mt-0.5 text-nk-text-muted">
                {isEn
                  ? "Open Telegram and tap the START button to complete your account reconnection."
                  : "Buka aplikasi Telegram dan klik tombol START untuk menyelesaikan proses rekonek akun Anda."}
              </p>
              <a
                href={connectUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-flex items-center gap-1.5 font-medium text-[#33517C] underline underline-offset-2"
              >
                <span>{isEn ? "Open Telegram Bot Now" : "Buka Bot Telegram Sekarang"}</span>
                <ExternalLink className="size-3" aria-hidden="true" />
              </a>
            </div>
          )}

          <p className="text-xs leading-relaxed text-nk-text-muted">
            {isOwner
              ? isEn
                ? "Every time a prospective tenant sends a message, you will receive an instant Telegram alert and can reply directly from the Messages dashboard."
                : "Setiap ada calon penyewa yang mengirim pesan, notifikasi akan otomatis masuk dan percakapan dapat dibalas langsung dari menu Pesan."
              : isEn
                ? "Whenever the owner replies or your rental agreement is updated, the NgeKos bot will alert you on Telegram."
                : "Setiap ada pesan balasan dari pemilik kost atau update sewa, bot NgeKos akan mengirim notifikasi langsung ke Telegram Anda."}
          </p>

          <div className="border-t border-[#F1EFE9] pt-3">
            <button
              type="button"
              onClick={() => setShowManualReconnect(!showManualReconnect)}
              className="flex items-center gap-1 text-xs text-nk-text-muted underline underline-offset-2 transition-colors hover:text-nk-text cursor-pointer"
            >
              <span>
                {showManualReconnect
                  ? isEn
                    ? "Close manual reconnect form"
                    : "Tutup input rekonek manual"
                  : isEn
                    ? "Or switch Telegram account via manual username / Chat ID"
                    : "Atau ganti akun Telegram via username/ID manual"}
              </span>
            </button>

            {showManualReconnect && (
              <div className="mt-3 rounded-lg border border-nk-border bg-nk-section p-3.5">
                <p className="mb-2 text-xs font-medium text-nk-text">
                  {isEn ? "Enter New Username or Chat ID" : "Masukkan Username Baru atau Chat ID"}
                </p>
                <form onSubmit={handleManualBind} className="flex flex-col gap-2 sm:flex-row">
                  <Input
                    type="text"
                    value={manualInput}
                    onChange={(e) => setManualInput(e.target.value)}
                    placeholder={
                      isEn ? "e.g. @your_username or Chat ID" : "Contoh: @username_baru atau Chat ID"
                    }
                    className="h-9 flex-1 bg-nk-surface text-xs"
                  />
                  <Button
                    type="submit"
                    variant="primary"
                    size="sm"
                    disabled={manualLoading || !manualInput.trim()}
                  >
                    {manualLoading
                      ? isEn
                        ? "Saving..."
                        : "Menyimpan..."
                      : isEn
                        ? "Save Account"
                        : "Simpan Akun Baru"}
                  </Button>
                </form>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-lg border border-nk-border bg-nk-section p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-medium text-nk-text">
                  {isEn ? "Connect Telegram Account" : "Hubungkan Akun Telegram"}
                </p>
                <p className="text-xs text-nk-text-muted">
                  {isEn
                    ? "Open our official bot in Telegram, then tap Start to link your account."
                    : "Buka bot resmi di Telegram, lalu klik Start untuk menautkan akun Anda."}
                </p>
              </div>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={connecting}
                onClick={handleStartConnect}
                className="shrink-0"
              >
                <Send className="size-3.5" aria-hidden="true" />
                <span>
                  {connecting
                    ? isEn
                      ? "Opening..."
                      : "Membuka..."
                    : isEn
                      ? "Open Telegram Bot"
                      : "Buka Telegram Bot"}
                </span>
                <ExternalLink className="size-3" aria-hidden="true" />
              </Button>
            </div>

            {connectUrl && (
              <div className="mt-3 border-t border-nk-border pt-3">
                <p className="text-[11px] text-nk-text-muted">
                  {isEn
                    ? "Or click this direct link if the window did not open automatically: "
                    : "Atau klik link langsung ini jika jendela tidak terbuka otomatis: "}
                  <a
                    href={connectUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-nk-accent underline underline-offset-2"
                  >
                    {isEn ? "Open Telegram Bot" : "Buka Bot Telegram"}
                  </a>
                </p>
              </div>
            )}
          </div>

          <div className="border-t border-[#F1EFE9] pt-4">
            <p className="mb-2 text-xs font-medium text-nk-text">
              {isEn
                ? "Or Enter Telegram Username / ID Manually"
                : "Atau Masukkan Username / ID Telegram Manual"}
            </p>
            <form onSubmit={handleManualBind} className="flex flex-col gap-2 sm:flex-row">
              <Input
                type="text"
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                placeholder={isEn ? "e.g. @ratri_owner or Chat ID" : "Contoh: @ratri_owner atau Chat ID"}
                className="h-9 flex-1 bg-nk-surface text-xs"
              />
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={manualLoading || !manualInput.trim()}
              >
                {manualLoading
                  ? isEn
                    ? "Saving..."
                    : "Menyimpan..."
                  : isEn
                    ? "Connect"
                    : "Hubungkan"}
              </Button>
            </form>
            <p className="mt-1.5 text-[11px] text-nk-text-muted">
              {isEn
                ? "Use this option if you want to link your Telegram username or Chat ID directly."
                : "Gunakan opsi ini jika Anda ingin langsung menautkan username Telegram atau Chat ID Anda."}
            </p>
          </div>
        </div>
      )}

      {/* Confirmation dialog for disconnecting Telegram */}
      <Dialog open={disconnectOpen} onOpenChange={setDisconnectOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>
              {isEn ? "Disconnect Telegram?" : "Putuskan Tautan Telegram?"}
            </DialogTitle>
            <DialogDescription className="text-xs text-nk-text-muted">
              {isEn
                ? "You will stop receiving instant Telegram notifications until you reconnect your account."
                : "Anda tidak akan menerima notifikasi instan Telegram sampai menautkan ulang akun Anda."}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disconnecting}
              onClick={() => setDisconnectOpen(false)}
            >
              {isEn ? "Cancel" : "Batal"}
            </Button>
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={disconnecting}
              onClick={handleDisconnect}
              className="bg-[#9C3B32] hover:bg-[#7F2F28]"
            >
              {disconnecting
                ? isEn
                  ? "Disconnecting..."
                  : "Memutuskan..."
                : isEn
                  ? "Yes, Disconnect"
                  : "Ya, Putuskan"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
