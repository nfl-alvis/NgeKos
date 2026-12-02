"use client";

import { Navigation } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  isValidCoordinatePair,
  resolvePropertyDistance,
  type Coordinates,
  type UserLocationSource,
} from "@/lib/location-distance";
import { useUserLocation } from "@/lib/userLocationClient";
import { cn } from "@/lib/utils";

interface PropertyDistanceBadgeProps {
  latitude?: number | null;
  longitude?: number | null;
  referenceLocation?: (Coordinates & { source?: UserLocationSource }) | null;
  className?: string;
}

/** Displays real Haversine distance from user/search location; renders nothing before location is active. */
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

  if (result.kind !== "measured") {
    return null;
  }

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
