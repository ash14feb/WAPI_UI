import { useEffect, useState } from "react";
import { api } from "../api/client";
import type { GoogleBusinessLocation, GoogleBusinessStatus } from "../api/types";

export interface GoogleConnectionState {
  status: GoogleBusinessStatus | null;
  locations: GoogleBusinessLocation[];
  loading: boolean;
  error: string | null;
  reload: () => void;
}

/** Connection status + active locations for every Google Business page. */
export function useGoogleConnection(): GoogleConnectionState {
  const [status, setStatus] = useState<GoogleBusinessStatus | null>(null);
  const [locations, setLocations] = useState<GoogleBusinessLocation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      const [statusResult, locationsResult] = await Promise.allSettled([
        api<GoogleBusinessStatus>("/api/v1/integrations/google/status"),
        api<{ locations: GoogleBusinessLocation[] }>("/api/v1/integrations/google/locations"),
      ]);
      if (cancelled) return;
      if (statusResult.status === "fulfilled") setStatus(statusResult.value);
      else setError(statusResult.reason instanceof Error ? statusResult.reason.message : "Could not load Google connection");
      if (locationsResult.status === "fulfilled") {
        setLocations((locationsResult.value.locations ?? []).filter((location) => location.status === "ACTIVE"));
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [nonce]);

  return { status, locations, loading, error, reload: () => setNonce((value) => value + 1) };
}
