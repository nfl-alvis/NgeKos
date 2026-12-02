"use client";

import { useEffect, useSyncExternalStore } from "react";
import {
  isValidCoordinatePair,
  type Coordinates,
  type UserLocation,
  type UserLocationSource,
} from "@/lib/location-distance";

export type LocationPermissionState = "idle" | "locating" | "ready" | "denied" | "unsupported" | "error";

export interface UserLocationStoreState {
  location: UserLocation | null;
  status: LocationPermissionState;
}

const STORAGE_KEY = "ngekos:user-location:v1";
const CACHE_TTL_MS = 30 * 60 * 1000;

const SERVER_SNAPSHOT: UserLocationStoreState = {
  location: null,
  status: "idle",
};

let state: UserLocationStoreState = SERVER_SNAPSHOT;
let initialized = false;
let inFlightRequest: Promise<UserLocation | null> | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

function saveLocation(loc: UserLocation) {
  state = { location: loc, status: "ready" };
  try {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(loc));
    }
  } catch {
    // Ignore storage quota/privacy mode failures
  }
  emit();
}

function loadCachedLocation(): UserLocation | null {
  try {
    if (typeof window === "undefined") return null;
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<UserLocation>;
    if (!isValidCoordinatePair(parsed.lat, parsed.lon)) return null;
    if (parsed.updatedAt && Date.now() - parsed.updatedAt > CACHE_TTL_MS) return null;
    return {
      lat: parsed.lat as number,
      lon: parsed.lon as number,
      source: parsed.source === "search" ? "search" : "saved",
      updatedAt: parsed.updatedAt,
    };
  } catch {
    return null;
  }
}

export function initUserLocationSync(): void {
  if (typeof window === "undefined" || initialized) return;
  initialized = true;

  const cached = loadCachedLocation();
  if (cached) {
    state = { location: cached, status: "ready" };
    emit();
  }

  if (typeof navigator !== "undefined" && navigator.permissions?.query) {
    navigator.permissions
      .query({ name: "geolocation" })
      .then((perm) => {
        if (perm.state === "granted") {
          void requestUserLocation({ silent: true });
        } else if (perm.state === "denied" && !cached) {
          state = { location: null, status: "denied" };
          emit();
        }
      })
      .catch(() => {
        // Ignore Permissions API incompatibility in older browsers
      });
  }
}

export async function requestUserLocation(options?: { silent?: boolean }): Promise<UserLocation | null> {
  if (typeof navigator === "undefined" || !navigator.geolocation) {
    if (!options?.silent) {
      state = { ...state, status: "unsupported" };
      emit();
    }
    return null;
  }

  if (inFlightRequest) return inFlightRequest;

  if (!options?.silent) {
    state = { ...state, status: "locating" };
    emit();
  }

  inFlightRequest = new Promise<UserLocation | null>((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next: UserLocation = {
          lat: Number(pos.coords.latitude.toFixed(6)),
          lon: Number(pos.coords.longitude.toFixed(6)),
          source: "gps",
          updatedAt: Date.now(),
        };
        saveLocation(next);
        inFlightRequest = null;
        resolve(next);
      },
      (err) => {
        inFlightRequest = null;
        if (err.code === 1) {
          state = { ...state, status: "denied" };
          emit();
        } else if (!options?.silent) {
          state = { ...state, status: "error" };
          emit();
        }
        resolve(null);
      },
      {
        enableHighAccuracy: !options?.silent,
        timeout: 10_000,
        maximumAge: options?.silent ? 180_000 : 30_000,
      },
    );
  });

  return inFlightRequest;
}

export function setManualUserLocation(coords: Coordinates, source: UserLocationSource = "search"): void {
  if (!isValidCoordinatePair(coords.lat, coords.lon)) return;
  saveLocation({
    lat: Number(coords.lat.toFixed(6)),
    lon: Number(coords.lon.toFixed(6)),
    source,
    updatedAt: Date.now(),
  });
}

export function clearUserLocation(): void {
  state = SERVER_SNAPSHOT;
  try {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Ignore storage removal failures in privacy mode
  }
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot() {
  return state;
}

function getServerSnapshot() {
  return SERVER_SNAPSHOT;
}

/** Reactive client store for real browser GPS or explicit reference coordinates. */
export function useUserLocation(): UserLocationStoreState {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  useEffect(() => {
    initUserLocationSync();
  }, []);

  return snapshot;
}
