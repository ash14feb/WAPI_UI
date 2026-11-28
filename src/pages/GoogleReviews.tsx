import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api, ApiError } from "../api/client";
import type { GoogleBusinessLocation, GoogleBusinessReview } from "../api/types";
import { ButtonSpinner, PageLoader } from "../components/Loader";

const PAGE_SIZE = 25;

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

function Stars({ rating }: { rating: number }) {
  return (
    <span title={`${rating} of 5`} style={{ color: "var(--warning)", letterSpacing: 1 }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} style={{ opacity: n <= rating ? 1 : 0.25 }}>★</span>
      ))}
    </span>
  );
}

function isNotConnected(err: unknown): boolean {
  return err instanceof ApiError && (err.code === "GOOGLE_NOT_CONNECTED" || err.status === 409);
}

export function GoogleReviewsPage() {
  const [locations, setLocations] = useState<GoogleBusinessLocation[]>([]);
  const [reviews, setReviews] = useState<GoogleBusinessReview[]>([]);
  const [total, setTotal] = useState(0);
  const [locationName, setLocationName] = useState("");
  const [rating, setRating] = useState("");
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notConnected, setNotConnected] = useState(false);
  const [notice, setNotice] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [savingId, setSavingId] = useState<string | null>(null);

  const locationTitles = useMemo(() => {
    const map = new Map<string, string>();
    for (const l of locations) map.set(l.locationName, l.title);
    return map;
  }, [locations]);

  useEffect(() => {
    (async () => {
      try {
        const d = await api<{ locations: GoogleBusinessLocation[] }>("/api/v1/integrations/google/locations");
        setLocations((d.locations ?? []).filter((l) => l.status === "ACTIVE"));
      } catch { /* filter select degrades to "all locations" */ }
    })();
  }, []);

  const loadReviews = useCallback(async () => {
    setLoading(true); setError(null); setNotConnected(false);
    try {
      const qs = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(offset) });
      if (locationName) qs.set("locationName", locationName);
      if (rating) qs.set("rating", rating);
      const d = await api<{ reviews: GoogleBusinessReview[]; total: number }>(
        `/api/v1/integrations/google/reviews?${qs.toString()}`,
      );
      setReviews(d.reviews ?? []);
      setTotal(d.total ?? 0);
    } catch (err) {
      if (isNotConnected(err)) {
        setNotConnected(true);
      } else {
        setError(err instanceof ApiError ? err.message : "Failed to load reviews");
      }
    } finally {
      setLoading(false);
    }
  }, [locationName, rating, offset]);

  useEffect(() => { void loadReviews(); }, [loadReviews]);

  async function syncReviews() {
    setSyncing(true); setNotice(""); setError(null); setNotConnected(false);
    try {
      const body = locationName ? JSON.stringify({ locationName }) : "{}";
      const r = await api<{ locations: number; reviews: number }>("/api/v1/integrations/google/reviews/sync", { method: "POST", body });
      setNotice(`Synced ${r.reviews} review${r.reviews === 1 ? "" : "s"} across ${r.locations} location${r.locations === 1 ? "" : "s"} ✓`);
      await loadReviews();
    } catch (err) {
      if (isNotConnected(err)) {
        setNotConnected(true);
      } else {
        setError(err instanceof ApiError ? err.message : "Sync failed");
      }
    } finally {
      setSyncing(false);
    }
  }

  function startReply(review: GoogleBusinessReview) {
    setEditingId(review.id);
    setDraft(review.replyComment ?? "");
  }

  async function saveReply(review: GoogleBusinessReview) {
    const comment = draft.trim();
    if (!comment) return;
    setSavingId(review.id); setError(null);
    try {
      const res = await api<{ replyComment: string; replyUpdatedAt: string }>("/api/v1/integrations/google/reviews/reply", {
        method: "POST",
        body: JSON.stringify({ locationName: review.locationName, reviewId: review.reviewId, comment }),
      });
      setReviews((prev) => prev.map((r) => (r.id === review.id ? { ...r, replyComment: res.replyComment, replyUpdatedAt: res.replyUpdatedAt } : r)));
      setEditingId(null);
      setNotice("Reply posted to Google ✓");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Reply failed");
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div style={{ padding: 24, maxWidth: 960, margin: "0 auto", height: "100%", overflowY: "auto", paddingBottom: 48 }}>
      <h1 style={{ marginBottom: 4 }}>Google Reviews</h1>
      <p style={{ color: "var(--text-muted)", marginTop: 0 }}>
        Read and reply to reviews across your connected Google Business Profile locations.
      </p>

      {notConnected && (
        <div style={banner("danger")}>
          Google Business Profile is not connected yet.{" "}
          <Link to="/integrations">Connect it on the Integrations page →</Link>
        </div>
      )}
      {notice && <div style={banner("success")}>{notice}</div>}
      {error && <div style={banner("danger")}>{error}</div>}

      <section style={card}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <select value={locationName} onChange={(e) => { setLocationName(e.target.value); setOffset(0); }} style={input} aria-label="Filter by location">
            <option value="">All locations</option>
            {locations.map((l) => (
              <option key={l.locationName} value={l.locationName}>{l.title}</option>
            ))}
          </select>
          <select value={rating} onChange={(e) => { setRating(e.target.value); setOffset(0); }} style={input} aria-label="Filter by rating">
            <option value="">All ratings</option>
            {[5, 4, 3, 2, 1].map((n) => (
              <option key={n} value={n}>{n} star{n === 1 ? "" : "s"}</option>
            ))}
          </select>
          <span style={{ flex: 1 }} />
          <button style={btn} onClick={() => void syncReviews()} disabled={syncing || notConnected}>
            {syncing && <ButtonSpinner />}{syncing ? "Syncing…" : "Sync reviews"}
          </button>
          <button style={btnGhost} onClick={() => void loadReviews()} disabled={loading}>
            {loading && <ButtonSpinner />}Refresh
          </button>
        </div>
      </section>

      {loading && reviews.length === 0 ? (
        <PageLoader message="Loading reviews…" />
      ) : reviews.length === 0 ? (
        <section style={card}>
          <p style={{ margin: 0, color: "var(--text-muted)" }}>
            {notConnected
              ? "Connect Google Business Profile first, then sync reviews."
              : "No reviews here yet — click Sync reviews to pull them from Google."}
          </p>
        </section>
      ) : (
        <>
          {reviews.map((review) => {
            const editing = editingId === review.id;
            const locationTitle = locationTitles.get(review.locationName);
            return (
              <section key={review.id} style={card}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
                  <div>
                    <strong>{review.reviewerName ?? "Anonymous"}</strong>
                    <span style={{ marginLeft: 10 }}><Stars rating={review.rating} /></span>
                    {locationTitle && (
                      <span style={{ marginLeft: 10, fontSize: 12, color: "var(--text-muted)" }}>{locationTitle}</span>
                    )}
                  </div>
                  <span style={{ fontSize: 12, color: "var(--text-subtle)" }}>
                    {new Date(review.reviewCreateTime).toLocaleDateString()}
                  </span>
                </div>

                <p style={{ margin: "8px 0", whiteSpace: "pre-wrap" }}>{review.comment || "(no comment)"}</p>

                {review.replyComment && !editing && (
                  <div style={{ background: "var(--bg-subtle)", borderLeft: "3px solid var(--brand-teal)", borderRadius: 8, padding: "8px 12px", marginBottom: 8 }}>
                    <span style={{ fontSize: 12, fontWeight: 700, color: "var(--text-muted)" }}>
                      Owner reply{review.replyUpdatedAt ? ` · ${new Date(review.replyUpdatedAt).toLocaleDateString()}` : ""}
                    </span>
                    <p style={{ margin: "4px 0 0", whiteSpace: "pre-wrap" }}>{review.replyComment}</p>
                  </div>
                )}

                {editing ? (
                  <div>
                    <textarea
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      rows={3}
                      maxLength={4096}
                      placeholder="Write a public reply to this review…"
                      style={{ ...input, width: "100%", boxSizing: "border-box", resize: "vertical", fontFamily: "inherit" }}
                    />
                    <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                      <button style={btn} onClick={() => void saveReply(review)} disabled={!draft.trim() || savingId === review.id}>
                        {savingId === review.id && <ButtonSpinner />}{savingId === review.id ? "Posting…" : "Post reply"}
                      </button>
                      <button style={btnGhost} onClick={() => setEditingId(null)} disabled={savingId === review.id}>
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <button style={btnGhost} onClick={() => startReply(review)}>
                    {review.replyComment ? "Edit reply" : "Reply"}
                  </button>
                )}
              </section>
            );
          })}

          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 16 }}>
            <span style={{ color: "var(--text-muted)", fontSize: 13 }}>
              Showing {Math.min(offset + 1, total)}–{Math.min(offset + PAGE_SIZE, total)} of {total}
            </span>
            <div style={{ display: "flex", gap: 8 }}>
              <button style={btnGhost} onClick={() => setOffset(Math.max(offset - PAGE_SIZE, 0))} disabled={offset === 0 || loading}>
                ← Previous
              </button>
              <button style={btnGhost} onClick={() => setOffset(offset + PAGE_SIZE)} disabled={offset + PAGE_SIZE >= total || loading}>
                Next →
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
