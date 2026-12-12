import { useCallback, useEffect, useMemo, useState } from "react";
import { Clock3, MessageSquareReply, Star } from "lucide-react";
import { api, ApiError } from "../api/client";
import { reviewsSummary } from "../api/google";
import type { GoogleReviewSummary } from "../api/googleTypes";
import type { GoogleBusinessLocation, GoogleBusinessReview } from "../api/types";
import { ButtonSpinner, PageLoader } from "../components/Loader";
import { Link as RouterLink } from "react-router-dom";
import { useSelectedLocation } from "../google/useSelectedLocation";
import { GoogleNav } from "../google/ui";

const PAGE_SIZE = 25;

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
  const [summary, setSummary] = useState<GoogleReviewSummary | null>(null);
  const [total, setTotal] = useState(0);
  const [locationName, setLocationName] = useSelectedLocation(locations, { defaultToFirst: false });
  const [rating, setRating] = useState("");
  const [replied, setReplied] = useState("");
  const [sort, setSort] = useState("newest");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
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

  const loadSummary = useCallback(async () => {
    try {
      setSummary(await reviewsSummary(locationName || undefined));
    } catch {
      setSummary(null);
    }
  }, [locationName]);

  const loadReviews = useCallback(async () => {
    setLoading(true); setError(null); setNotConnected(false);
    try {
      const qs = new URLSearchParams({ limit: String(PAGE_SIZE), offset: String(offset), sort });
      if (locationName) qs.set("locationName", locationName);
      if (rating) qs.set("rating", rating);
      if (replied) qs.set("replied", replied);
      if (from) qs.set("from", from);
      if (to) qs.set("to", to);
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
  }, [locationName, rating, replied, sort, from, to, offset]);

  useEffect(() => { void loadReviews(); }, [loadReviews]);
  useEffect(() => { void loadSummary(); }, [loadSummary]);

  async function syncReviews() {
    setSyncing(true); setNotice(""); setError(null); setNotConnected(false);
    try {
      const body = locationName ? JSON.stringify({ locationName }) : "{}";
      const r = await api<{ locations: number; reviews: number }>("/api/v1/integrations/google/reviews/sync", { method: "POST", body });
      setNotice(`Synced ${r.reviews} review${r.reviews === 1 ? "" : "s"} across ${r.locations} location${r.locations === 1 ? "" : "s"} ✓`);
      await Promise.all([loadReviews(), loadSummary()]);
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
      void loadSummary();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Reply failed");
    } finally {
      setSavingId(null);
    }
  }

  function resetFilters() {
    setRating("");
    setReplied("");
    setSort("newest");
    setFrom("");
    setTo("");
    setOffset(0);
  }

  return (
    <div className="page page-wide">
      <header className="page-header">
        <div>
          <h1>Reviews</h1>
          <p className="page-subtitle">Read and reply to reviews across your connected Google locations.</p>
        </div>
      </header>

      <GoogleNav />

      {notConnected && (
        <div style={banner("danger")}>
          Google Business Profile is not connected yet.{" "}
          <RouterLink to="/integrations">Connect it on the Integrations page →</RouterLink>
        </div>
      )}
      {notice && <div style={banner("success")}>{notice}</div>}
      {error && <div style={banner("danger")}>{error}</div>}

      {summary && (
        <div className="stat-grid">
          <div className="stat-card stat-amber">
            <div className="stat-top"><span className="stat-icon-wrapper"><Star size={20} /></span></div>
            <div className="stat-label">Average rating</div>
            <div className="stat-value">{summary.averageRating != null ? summary.averageRating.toFixed(1) : "—"}</div>
            <div className="stat-sub">{summary.total} review{summary.total === 1 ? "" : "s"}</div>
          </div>
          <div className="stat-card stat-green">
            <div className="stat-top"><span className="stat-icon-wrapper"><MessageSquareReply size={20} /></span></div>
            <div className="stat-label">Reply rate</div>
            <div className="stat-value">{summary.replyRate != null ? `${summary.replyRate}%` : "—"}</div>
            <div className="stat-sub">{summary.unreplied} awaiting reply</div>
          </div>
          <div className="stat-card stat-blue">
            <div className="stat-top"><span className="stat-icon-wrapper"><Clock3 size={20} /></span></div>
            <div className="stat-label">Avg. response</div>
            <div className="stat-value">
              {summary.averageResponseHours != null ? `${summary.averageResponseHours}h` : "—"}
            </div>
            <div className="stat-sub">
              {summary.repliedWithin24HoursRate != null ? `${summary.repliedWithin24HoursRate}% within 24h` : "No replies yet"}
            </div>
          </div>
          <div className="stat-card stat-purple">
            <div className="stat-top"><span className="stat-icon-wrapper"><Star size={20} /></span></div>
            <div className="stat-label">New in 30 days</div>
            <div className="stat-value">{summary.newReviews30d}</div>
            <div className="stat-sub">
              {[5, 4, 3, 2, 1].map((star) => `${star}★ ${summary.distribution[String(star) as keyof GoogleReviewSummary["distribution"]] ?? 0}`).join(" · ")}
            </div>
          </div>
        </div>
      )}

      <section className="card">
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
          <select value={replied} onChange={(e) => { setReplied(e.target.value); setOffset(0); }} style={input} aria-label="Filter by reply status">
            <option value="">Replied &amp; unreplied</option>
            <option value="no">Awaiting reply</option>
            <option value="yes">Replied</option>
          </select>
          <select value={sort} onChange={(e) => { setSort(e.target.value); setOffset(0); }} style={input} aria-label="Sort reviews">
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="rating_desc">Highest rated</option>
            <option value="rating_asc">Lowest rated</option>
          </select>
          <input type="date" value={from} onChange={(e) => { setFrom(e.target.value); setOffset(0); }} style={input} aria-label="From date" />
          <input type="date" value={to} onChange={(e) => { setTo(e.target.value); setOffset(0); }} style={input} aria-label="To date" />
          <button type="button" style={btnGhost} onClick={resetFilters}>Reset</button>
          <span style={{ flex: 1 }} />
          <button style={btn} onClick={() => void syncReviews()} disabled={syncing || notConnected}>
            {syncing && <ButtonSpinner />}{syncing ? "Syncing…" : "Sync reviews"}
          </button>
          <button style={btnGhost} onClick={() => { void loadReviews(); void loadSummary(); }} disabled={loading}>
            {loading && <ButtonSpinner />}Refresh
          </button>
        </div>
      </section>

      {loading && reviews.length === 0 ? (
        <PageLoader message="Loading reviews…" />
      ) : reviews.length === 0 ? (
        <section className="card">
          <p style={{ margin: 0, color: "var(--text-muted)" }}>
            {notConnected
              ? "Connect Google Business Profile first, then sync reviews."
              : "No reviews match these filters — click Sync reviews to pull them from Google."}
          </p>
        </section>
      ) : (
        <>
          {reviews.map((review) => {
            const editing = editingId === review.id;
            const locationTitle = locationTitles.get(review.locationName);
            return (
              <section key={review.id} className="card">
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
