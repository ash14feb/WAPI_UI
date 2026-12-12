import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { Link } from "react-router-dom";
import { ImageIcon, Plus, Trash2 } from "lucide-react";
import { api, ApiError } from "../api/client";
import type { GoogleBusinessLocation, GoogleMediaItem } from "../api/types";
import { ButtonSpinner, PageLoader } from "../components/Loader";
import { useSelectedLocation } from "../google/useSelectedLocation";
import { GoogleNav } from "../google/ui";

const CATEGORIES = [
  "COVER", "PROFILE", "LOGO", "EXTERIOR", "INTERIOR", "PRODUCT", "AT_WORK",
  "FOOD_AND_DRINK", "MENU", "COMMON_AREA", "ROOMS", "TEAM", "ADDITIONAL",
] as const;

function label(category: string): string {
  return category.replace(/_/g, " ").toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
}

const card: React.CSSProperties = { border: "1px solid var(--border)", borderRadius: "var(--radius-card)", padding: 20, marginTop: 16, background: "var(--bg-card)", boxShadow: "0 1px 2px rgba(0,0,0,0.04)" };
const btn: React.CSSProperties = { padding: "8px 14px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--text)", color: "var(--text-inverse)", cursor: "pointer" };
const btnGhost: React.CSSProperties = { ...btn, background: "var(--bg-card)", color: "var(--text)" };
const input: React.CSSProperties = { padding: 9, borderRadius: 8, border: "1px solid var(--border)", fontSize: 14, background: "var(--bg-card)", color: "var(--text)" };
const banner = (kind: "success" | "danger"): React.CSSProperties => ({
  background: kind === "success" ? "var(--success-bg)" : "var(--danger-bg)",
  border: `1px solid ${kind === "success" ? "var(--success-border)" : "var(--danger-border)"}`,
  color: kind === "success" ? "var(--success)" : "var(--danger)",
  borderRadius: 10,
  padding: "12px 16px",
  marginTop: 12,
});

function isNotConnected(err: unknown): boolean {
  return err instanceof ApiError && (err.code === "GOOGLE_NOT_CONNECTED" || err.status === 409);
}

export function GooglePhotosPage() {
  const [locations, setLocations] = useState<GoogleBusinessLocation[]>([]);
  const [locationsLoaded, setLocationsLoaded] = useState(false);
  const [locationName, setLocationName] = useSelectedLocation(locations);
  const [media, setMedia] = useState<GoogleMediaItem[]>([]);
  const [categoryFilter, setCategoryFilter] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notConnected, setNotConnected] = useState(false);
  const [notice, setNotice] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [category, setCategory] = useState<string>("ADDITIONAL");
  const [adding, setAdding] = useState(false);
  const [deletingName, setDeletingName] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const d = await api<{ locations: GoogleBusinessLocation[] }>("/api/v1/integrations/google/locations");
        const active = (d.locations ?? []).filter((l) => l.status === "ACTIVE");
        setLocations(active);
      } catch {
        setLocations([]);
      } finally {
        setLocationsLoaded(true);
      }
    })();
  }, []);

  const loadMedia = useCallback(async () => {
    if (!locationName) {
      setMedia([]);
      return;
    }
    setLoading(true); setError(null); setNotConnected(false);
    try {
      const d = await api<{ media: GoogleMediaItem[] }>(
        `/api/v1/integrations/google/media?locationName=${encodeURIComponent(locationName)}`,
      );
      setMedia(d.media ?? []);
    } catch (err) {
      if (isNotConnected(err)) {
        setNotConnected(true);
      } else {
        setError(err instanceof ApiError ? err.message : "Failed to load photos");
      }
    } finally {
      setLoading(false);
    }
  }, [locationName]);

  useEffect(() => { void loadMedia(); }, [loadMedia]);

  const photoCount = useMemo(() => media.filter((m) => (m.mediaFormat ?? "PHOTO") === "PHOTO").length, [media]);

  const visible = useMemo(
    () => (categoryFilter ? media.filter((m) => m.locationAssociation?.category === categoryFilter) : media),
    [media, categoryFilter],
  );

  async function addPhoto(e: FormEvent) {
    e.preventDefault();
    const url = sourceUrl.trim();
    if (!url || !locationName || adding) return;
    if (!/^https:\/\//i.test(url)) {
      setError("Image URL must start with https:// — Google fetches the image itself.");
      return;
    }
    setAdding(true); setError(null); setNotice("");
    try {
      await api("/api/v1/integrations/google/media", {
        method: "POST",
        body: JSON.stringify({ locationName, sourceUrl: url, category }),
      });
      setSourceUrl("");
      setNotice("Photo submitted to Google ✓ It can take a few minutes to appear on your profile.");
      await loadMedia();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to add photo");
    } finally {
      setAdding(false);
    }
  }

  async function removePhoto(item: GoogleMediaItem) {
    if (deletingName) return;
    if (!window.confirm("Delete this photo from your Google Business Profile?")) return;
    setDeletingName(item.name); setError(null); setNotice("");
    try {
      await api(
        `/api/v1/integrations/google/media?locationName=${encodeURIComponent(locationName)}&mediaName=${encodeURIComponent(item.name)}`,
        { method: "DELETE" },
      );
      setNotice("Photo deleted from Google ✓");
      await loadMedia();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Delete failed — Google only allows removing media added via API.");
    } finally {
      setDeletingName(null);
    }
  }

  const activeLocation = locations.find((l) => l.locationName === locationName);

  return (
    <div style={{ padding: 24, maxWidth: 1040, margin: "0 auto", height: "100%", overflowY: "auto", paddingBottom: 48 }}>
      <h1 style={{ marginBottom: 4 }}>Google Business Photos</h1>
      <p style={{ color: "var(--text-muted)", marginTop: 0 }}>
        View and manage photos on your connected Google Business Profile locations.
      </p>

      <GoogleNav />

      {notConnected && (
        <div style={banner("danger")}>
          Google Business Profile is not connected yet.{" "}
          <Link to="/integrations">Connect it on the Integrations page →</Link>
        </div>
      )}
      {notice && <div style={banner("success")}>{notice}</div>}
      {error && <div style={banner("danger")}>{error}</div>}

      {locationsLoaded && locations.length === 0 && !notConnected && (
        <div style={banner("danger")}>
          No active locations found. Go to <Link to="/integrations">Integrations</Link> and click “Sync locations” first.
        </div>
      )}

      <section style={card}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <select
            value={locationName}
            onChange={(e) => setLocationName(e.target.value)}
            style={input}
            aria-label="Select location"
          >
            {locations.length === 0 && <option value="">No locations</option>}
            {locations.map((l) => (
              <option key={l.locationName} value={l.locationName}>{l.title}</option>
            ))}
          </select>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            style={input}
            aria-label="Filter by photo category"
          >
            <option value="">All categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{label(c)}</option>
            ))}
          </select>
          <span style={{ flex: 1 }} />
          <span style={{ color: "var(--text-muted)", fontSize: 13 }}>
            {photoCount} photo{photoCount === 1 ? "" : "s"}
            {activeLocation ? ` · ${activeLocation.title}` : ""}
          </span>
          <button style={btnGhost} onClick={() => void loadMedia()} disabled={loading || !locationName}>
            {loading && <ButtonSpinner />}Refresh
          </button>
        </div>
      </section>

      <section style={card}>
        <h2 style={{ marginTop: 0, fontSize: 16 }}>Add a photo</h2>
        <form onSubmit={(e) => void addPhoto(e)} style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <input
            type="url"
            value={sourceUrl}
            onChange={(e) => { setSourceUrl(e.target.value); setError(null); }}
            placeholder="https://cdn.example.com/store-front.jpg"
            style={{ ...input, flex: "1 1 320px" }}
            aria-label="Public image URL"
          />
          <select value={category} onChange={(e) => setCategory(e.target.value)} style={input} aria-label="Photo category">
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{label(c)}</option>
            ))}
          </select>
          <button type="submit" style={btn} disabled={!sourceUrl.trim() || !locationName || adding || notConnected || !/^https:\/\//i.test(sourceUrl.trim())}>
            {adding ? <ButtonSpinner /> : <Plus size={14} />}&nbsp;{adding ? "Adding…" : "Add photo"}
          </button>
        </form>
        <p style={{ margin: "8px 0 0", fontSize: 12, color: "var(--text-subtle)" }}>
          Google downloads the image itself, so the URL must be public over HTTPS. Photos added here can be
          deleted later; customer/owner photos uploaded elsewhere on Google can only be removed from Google.
        </p>
      </section>

      {loading && media.length === 0 ? (
        <PageLoader message="Loading photos from Google…" />
      ) : visible.length === 0 ? (
        <section style={card}>
          <div style={{ display: "flex", alignItems: "center", gap: 10, color: "var(--text-muted)" }}>
            <ImageIcon size={20} />
            <span style={{ margin: 0 }}>
              {notConnected
                ? "Connect Google Business Profile first to see photos."
                : categoryFilter
                  ? `No photos in the ${label(categoryFilter)} category for this location.`
                  : "No photos on this location yet — add one with a public image URL above."}
            </span>
          </div>
        </section>
      ) : (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(210px, 1fr))", gap: 16, marginTop: 16 }}>
          {visible.map((item) => {
            const src = item.thumbnailUrl ?? item.googleUrl ?? item.sourceUrl;
            const isVideo = (item.mediaFormat ?? "PHOTO") === "VIDEO";
            const cat = item.locationAssociation?.category;
            return (
              <div key={item.name} style={{ ...card, marginTop: 0, padding: 10, display: "flex", flexDirection: "column", gap: 8 }}>
                <div style={{ position: "relative", borderRadius: 8, overflow: "hidden", background: "var(--bg-subtle)", aspectRatio: "4 / 3" }}>
                  {src ? (
                    <img
                      src={src}
                      alt={cat ? label(cat) : "Business photo"}
                      loading="lazy"
                      style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }}
                    />
                  ) : (
                    <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", color: "var(--text-subtle)" }}>
                      <ImageIcon size={28} />
                    </div>
                  )}
                  {isVideo && (
                    <span style={{ position: "absolute", top: 8, left: 8, background: "rgba(0,0,0,0.65)", color: "#fff", borderRadius: 6, padding: "2px 6px", fontSize: 11, fontWeight: 700 }}>
                      VIDEO
                    </span>
                  )}
                </div>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                  <span style={{ fontSize: 12, fontWeight: 600, color: "var(--text-muted)" }}>
                    {cat ? label(cat) : isVideo ? "Video" : "Photo"}
                  </span>
                  <div style={{ display: "flex", gap: 6 }}>
                    {item.googleUrl && (
                      <a
                        href={item.googleUrl}
                        target="_blank"
                        rel="noreferrer"
                        style={{ fontSize: 12, color: "var(--brand-teal)", alignSelf: "center" }}
                      >
                        View
                      </a>
                    )}
                    <button
                      type="button"
                      style={{ ...btnGhost, padding: "4px 8px", color: "var(--danger)" }}
                      title="Delete this photo from Google"
                      onClick={() => void removePhoto(item)}
                      disabled={deletingName === item.name}
                    >
                      {deletingName === item.name ? <ButtonSpinner /> : <Trash2 size={13} />}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
