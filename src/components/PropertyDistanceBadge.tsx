"use client";

import { Loader2, LocateFixed, Navigation } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  isValidCoordinatePair,
  resolvePropertyDistance,
  type Coordinates,
  type UserLocationSource,
} from "@/lib/location-distance";
import { requestUserLocation, useUserLocation } from "@/lib/userLocationClient";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

interface PropertyDistanceBadgeProps {
  latitude?: number | null;
  longitude?: number | null;
  referenceLocation?: (Coordinates & { source?: UserLocationSource }) | null;
  className?: string;
}

/** Displays real Haversine distance from user/search location, or a live location trigger when unset. */
export default function PropertyDistanceBadge({
  latitude,
  longitude,
  referenceLocation,
  className,
}: PropertyDistanceBadgeProps) {
  const t = useTranslations("card");
  const store = useUserLocation();

  const activeLocation =
    referenceLocation && isValidCoordinatePair(referenceLocation.lat, referenceLocation.lon)
      ? referenceLocation
      : store.location;

  const result = resolvePropertyDistance({
    userLocation: activeLocation,
    propertyLatitude: latitude,
    propertyLongitude: longitude,
  });

  if (result.kind === "unavailable") {
    return null;
  }

  async function handleEnableLocation(e: React.MouseEvent<HTMLButtonElement>) {
    e.preventDefault();
    e.stopPropagation();

    const loc = await requestUserLocation();
    if (!loc) {
      toast.error(t("locationDenied"));
    }
  }

  if (result.kind === "measured") {
    const label =
      result.source === "search"
        ? t("distanceFromPoint", { distance: result.formatted })
        : t("distanceFromYou", { distance: result.formatted });

    return (
      <span
        title={label}
        aria-label={label}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-md bg-nk-dark/88 px-2.5 py-1 text-xs font-medium text-nk-text-inverse backdrop-blur-xs tabular-nums",
          className,
        )}
      >
        <Navigation className="size-3 shrink-0" aria-hidden="true" />
        <span>{result.formatted}</span>
      </span>
    );
  }

  const isLocating = store.status === "locating";

  return (
    <button
      type="button"
      onClick={handleEnableLocation}
      disabled={isLocating}
      title={t("enableLocationHint")}
      className={cn(
        "inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-nk-dark/80 px-2.5 py-1 text-[11px] font-medium text-nk-text-inverse backdrop-blur-xs transition-colors hover:bg-nk-dark disabled:cursor-wait disabled:opacity-80",
        className,
      )}
    >
      {isLocating ? (
        <Loader2 className="size-3 shrink-0 animate-spin" aria-hidden="true" />
      ) : (
        <LocateFixed className="size-3 shrink-0" aria-hidden="true" />
      )}
      <span>{isLocating ? t("locating") : t("checkDistance")}</span>
    </button>
  );
}
