import { useCallback, useEffect, useState } from "react";
import type { GoogleBusinessLocation } from "../api/types";

const STORAGE_KEY = "ul.google.locationName";

function readStoredLocation(): string {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

function persistLocation(value: string): void {
  try {
    if (value) localStorage.setItem(STORAGE_KEY, value);
    else localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* storage unavailable (private mode) — selection just won't persist */
  }
}

/**
 * One Google location selection shared by every Google Business tab.
 * Persisted in localStorage so switching tabs keeps the chosen location.
 */
export function useSelectedLocation(
  locations: GoogleBusinessLocation[],
  options: { defaultToFirst?: boolean } = {},
): [string, (value: string) => void] {
  const defaultToFirst = options.defaultToFirst !== false;
  const [locationName, setLocationName] = useState(readStoredLocation);

  useEffect(() => {
    if (locations.length === 0) return;
    if (locationName && locations.some((location) => location.locationName === locationName)) return;
    const next = defaultToFirst ? locations[0].locationName : "";
    setLocationName(next);
    persistLocation(next);
  }, [locations, locationName, defaultToFirst]);

  const select = useCallback((value: string) => {
    setLocationName(value);
    persistLocation(value);
  }, []);

  return [locationName, select];
}
