"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale } from "next-intl";
import { Image as ImageIcon, Loader2, Trash2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "@/hooks/use-toast";

interface PropertyImage {
  id: string;
  url: string;
  isCover: boolean;
  altText?: string | null;
  sortOrder: number;
}

interface PropertyPhotoManagerProps {
  slug: string;
  propertyId?: string;
  initialImages?: PropertyImage[];
}

export default function PropertyPhotoManager({
  slug,
  propertyId: initialPropertyId,
  initialImages = [],
}: PropertyPhotoManagerProps) {
  const locale = useLocale();
  const isEn = locale === "en";

  const [propertyId, setPropertyId] = useState<string | null>(initialPropertyId ?? null);
  const [images, setImages] = useState<PropertyImage[]>(initialImages);
  const [loading, setLoading] = useState(!initialPropertyId);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const controller = new AbortController();

    fetch(`/api/properties/${slug}`, { signal: controller.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (json?.data) {
          setPropertyId(json.data.id);
          if (Array.isArray(json.data.images)) {
            setImages(json.data.images);
          }
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      });

    return () => controller.abort();
  }, [slug]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    e.target.value = "";

    const MAX_SIZE = 5 * 1024 * 1024;
    if (file.size > MAX_SIZE) {
      setError(
        isEn
          ? "Image size is too large (maximum 5 MB)."
          : "Ukuran gambar terlalu besar (maksimal 5 MB)."
      );
      return;
    }

    const validTypes = ["image/jpeg", "image/png", "image/webp"];
    if (!validTypes.includes(file.type)) {
      setError(
        isEn
          ? "Unsupported file format. Please use JPEG, PNG, or WebP."
          : "Format file tidak didukung. Harap gunakan JPEG, PNG, atau WebP."
      );
      return;
    }

    if (!propertyId) {
      setError(
        isEn
          ? "Property ID is not available yet. Please refresh the page."
          : "ID properti belum tersedia. Silakan muat ulang halaman."
      );
      return;
    }

    setUploading(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("propertyId", propertyId);
      formData.append("isCover", images.length === 0 ? "true" : "false");
      formData.append("altText", file.name.slice(0, 50));

      const res = await fetch("/api/storage/property-images", {
        method: "POST",
        body: formData,
      });

      const json = await res.json().catch(() => null);

      if (!res.ok) {
        const msg =
          json?.error?.message ||
          json?.message ||
          (isEn
            ? "Failed to upload photo. Use JPEG, PNG, or WebP (max 5 MB)."
            : "Gagal mengunggah foto. Pastikan format JPEG, PNG, atau WebP (maks. 5MB).");
        setError(msg);
        toast.error(msg);
        return;
      }

      if (json?.data) {
        setImages((prev) => [...prev, json.data]);
        toast.success(isEn ? "Property photo uploaded." : "Foto properti berhasil diunggah.");
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : isEn
            ? "Failed to upload photo."
            : "Terjadi kegagalan saat mengunggah foto.";
      setError(msg);
      toast.error(msg);
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (imageId: string) => {
    const confirmed = confirm(
      isEn
        ? "Are you sure you want to delete this photo?"
        : "Apakah Anda yakin ingin menghapus foto ini?"
    );
    if (!confirmed) return;

    setDeletingId(imageId);
    setError(null);

    try {
      const res = await fetch(`/api/storage/property-images/${imageId}`, {
        method: "DELETE",
      });

      if (!res.ok && res.status !== 204) {
        const json = await res.json().catch(() => null);
        const msg =
          json?.error?.message ||
          json?.message ||
          (isEn ? "Failed to delete photo." : "Gagal menghapus foto.");
        setError(msg);
        toast.error(msg);
        return;
      }

      setImages((prev) => prev.filter((img) => img.id !== imageId));
      toast.success(isEn ? "Photo deleted." : "Foto properti berhasil dihapus.");
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : isEn
            ? "Error deleting photo."
            : "Terjadi kesalahan saat menghapus foto.";
      setError(msg);
      toast.error(msg);
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {error && (
        <Alert variant="destructive">
          <AlertTitle>{isEn ? "Warning" : "Peringatan"}</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {/* Header action / upload banner */}
      <div className="flex flex-col items-start justify-between gap-4 rounded-xl border border-[#E5E4DE] bg-nk-surface p-5 shadow-[0_1px_2px_rgba(28,25,23,0.04)] sm:flex-row sm:items-center">
        <div>
          <h2 className="text-base font-semibold text-nk-text">
            {isEn ? "Property Photo Gallery" : "Galeri Foto Properti"}
          </h2>
          <p className="mt-0.5 text-xs text-nk-text-muted">
            {isEn
              ? "Supported formats: JPEG, PNG, WebP (maximum 5 MB per photo)."
              : "Format yang didukung: JPEG, PNG, WebP (maksimal 5 MB per foto)."}
          </p>
        </div>

        <div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={handleFileChange}
            disabled={uploading || loading}
          />
          <Button
            type="button"
            variant="primary"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading || loading}
          >
            {uploading ? (
              <>
                <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                <span>{isEn ? "Uploading..." : "Mengunggah..."}</span>
              </>
            ) : (
              <>
                <Upload className="size-4" aria-hidden="true" />
                <span>{isEn ? "Upload New Photo" : "Upload Foto Baru"}</span>
              </>
            )}
          </Button>
        </div>
      </div>

      {/* Grid of uploaded photos */}
      {loading ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {[1, 2, 3, 4].map((idx) => (
            <Skeleton key={idx} className="aspect-[4/3] w-full rounded-xl" />
          ))}
        </div>
      ) : images.length > 0 ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {images.map((img) => (
            <div
              key={img.id}
              className="group relative overflow-hidden rounded-xl border border-[#E5E4DE] bg-nk-surface shadow-[0_1px_2px_rgba(28,25,23,0.04)]"
            >
              <img
                src={img.url}
                alt={img.altText || (isEn ? "Property photo" : "Foto kost")}
                className="aspect-[4/3] w-full object-cover transition-transform duration-200 group-hover:scale-105"
                loading="lazy"
              />

              {img.isCover && (
                <div className="absolute left-2 top-2">
                  <Badge variant="secondary" className="bg-nk-accent text-nk-text-inverse text-[10px] font-semibold">
                    {isEn ? "Cover Photo" : "Foto Utama"}
                  </Badge>
                </div>
              )}

              {/* Action delete overlay — accessible on hover and keyboard focus-within */}
              <div className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleDelete(img.id)}
                  disabled={deletingId === img.id}
                  className="border-[#EBC4C0] bg-nk-surface text-[#9C3B32] hover:bg-[#FAEAE8]"
                >
                  <Trash2 className="size-3.5" aria-hidden="true" />
                  <span>{deletingId === img.id ? (isEn ? "Deleting..." : "Menghapus...") : (isEn ? "Delete" : "Hapus")}</span>
                </Button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-nk-border bg-nk-surface/60 px-6 py-16 text-center">
          <div className="mb-3 flex size-12 items-center justify-center rounded-xl border border-[#F3DFD7] bg-[#FDF8F6] text-nk-accent">
            <ImageIcon className="size-6" aria-hidden="true" />
          </div>
          <h3 className="text-sm font-semibold text-nk-text">
            {isEn ? "No photos uploaded yet" : "Belum ada foto yang diunggah"}
          </h3>
          <p className="mt-1 max-w-sm text-xs text-nk-text-muted">
            {isEn
              ? "Listings with complete room and building photos attract up to 3x more bookings."
              : "Kost dengan foto lengkap memiliki kemungkinan disewa 3x lebih tinggi."}
          </p>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading || loading}
            className="mt-4"
          >
            {isEn ? "Choose Photo from Device" : "Pilih Foto dari Komputer"}
          </Button>
        </div>
      )}
    </div>
  );
}
