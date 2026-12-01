"use client";

import { useEffect, useSyncExternalStore } from "react";

export interface FavoritePropertyItem {
  id: string;
  slug: string;
  name: string;
  city: string;
  district: string;
  gender: "male" | "female" | "mixed" | string;
  latitude?: number | null;
  longitude?: number | null;
  distanceToCampusM: number;
  minPrice: number;
  rating: number;
  reviewCount: number;
  roomTypes: Array<{
    id: string;
    name: string;
    pricePerMonth: number;
    sizeM2: number;
    total: number;
    available: number;
  }>;
}

interface FavoritesStoreState {
  items: FavoritePropertyItem[];
  slugs: string[];
  loaded: boolean;
}

let state: FavoritesStoreState = {
  items: [],
  slugs: [],
  loaded: false,
};

let inFlight: Promise<void> | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function setItems(items: FavoritePropertyItem[]) {
  state = {
    items,
    slugs: items.map((item) => item.slug).filter(Boolean),
    loaded: true,
  };
  emit();
}

export async function refreshFavorites(force = false): Promise<void> {
  if (state.loaded && !force) return;
  if (inFlight && !force) return inFlight;

  inFlight = (async () => {
    try {
      const res = await fetch("/api/favorites", { cache: "no-store" });
      if (!res.ok) {
        state = { items: [], slugs: [], loaded: true };
        emit();
        return;
      }
      const json = await res.json();
      const raw = Array.isArray(json?.data) ? (json.data as FavoritePropertyItem[]) : [];
      setItems(raw);
    } catch {
      state = { ...state, loaded: true };
      emit();
    } finally {
      inFlight = null;
    }
  })();

  return inFlight;
}

export function resetFavoritesCache() {
  state = { items: [], slugs: [], loaded: false };
  emit();
}

export async function toggleDbFavorite(
  propertySlug: string,
  propertyId?: string
): Promise<boolean> {
  const currentlyFav = state.slugs.includes(propertySlug);
  const targetId = propertyId || propertySlug;

  if (currentlyFav) {
    const prevItems = state.items;
    setItems(prevItems.filter((item) => item.slug !== propertySlug && item.id !== propertySlug));
    const res = await fetch(`/api/favorites/${encodeURIComponent(targetId)}`, {
      method: "DELETE",
    });
    if (!res.ok && res.status !== 204) {
      setItems(prevItems);
      throw new Error("Failed to remove favorite");
    }
    return false;
  }

  const res = await fetch("/api/favorites", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ propertyId: targetId }),
  });
  if (!res.ok) {
    throw new Error("Failed to add favorite");
  }
  await refreshFavorites(true);
  return true;
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}

const SERVER_SNAPSHOT: FavoritesStoreState = {
  items: [],
  slugs: [],
  loaded: false,
};

export function useDbFavorites(enabled = true): FavoritesStoreState {
  const snapshot = useSyncExternalStore(
    subscribe,
    () => state,
    () => SERVER_SNAPSHOT
  );

  useEffect(() => {
    if (enabled && !state.loaded) {
      void refreshFavorites();
    }
  }, [enabled]);

  return snapshot;
}
