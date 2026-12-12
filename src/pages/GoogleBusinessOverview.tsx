import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  ExternalLink,
  Images,
  RefreshCw,
  Send,
  ShieldCheck,
  Star,
} from "lucide-react";
import { ApiError } from "../api/client";
import { getOverview, syncAll } from "../api/google";
import type { GoogleOverview } from "../api/googleTypes";
import { useAuth } from "../auth/AuthContext";
import { ButtonSpinner, PageLoader } from "../components/Loader";
import { toast } from "../components/Toast";
import { useGoogleConnection } from "../google/useGoogleConnection";
import {
  DeltaBadge,
  GoogleNav,
  HealthDot,
  HealthRing,
  LocationSelect,
  RangeTabs,
  ReviewStars,
  Sparkline,
  WarningList,
} from "../google/ui";

const number = new Intl.NumberFormat();

function addressText(address: Record<string, unknown> | null): string {
  if (!address) return "No address on file";
  const lines = Array.isArray(address.addressLines) ? (address.addressLines as string[]) : [];
  const parts = [...lines, address.locality, address.administrativeArea].filter(
    (part): part is string => typeof part === "string" && part.length > 0,
  );
  return parts.length > 0 ? parts.join(", ") : "No address on file";
}

function relativeTime(iso: string | null): string {
  if (!iso) return "never";
  const diff = Date.now() - new Date(iso).getTime();
  const minutes = Math.round(diff / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.round(hours / 24)}d ago`;
}

export function GoogleBusinessOverviewPage() {
  const { user } = useAuth();
  const { status, locations, loading: connectionLoading } = useGoogleConnection();
  const [locationName, setLocationName] = useState("");
  const [range, setRange] = useState<"7d" | "30d" | "90d">("30d");
  const [data, setData] = useState<GoogleOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isAdmin = useMemo(() => ["OWNER", "ADMIN"].includes((user?.role ?? "").toUpperCase()), [user?.role]);

  useEffect(() => {
    if (!locationName && locations[0]) setLocationName(locations[0].locationName);
  }, [locations, locationName]);

  const load = useCallback(async () => {
    if (!locationName) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      setData(await getOverview({ locationName, range }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load the Google Business overview");
    } finally {
      setLoading(false);
    }
  }, [locationName, range]);

  useEffect(() => {
    void load();
  }, [load]);

  async function runSync() {
    setSyncing(true);
    try {
      const result = await syncAll();
      toast({
        kind: "success",
        title: "Google Business refreshed",
        message: `${result.locations} location${result.locations === 1 ? "" : "s"} synced${result.warnings.length ? `, ${result.warnings.length} warning${result.warnings.length === 1 ? "" : "s"}` : ""}.`,
      });
      await load();
    } catch (err) {
      toast({ kind: "error", title: "Sync failed", message: err instanceof ApiError ? err.message : "Please try again." });
    } finally {
      setSyncing(false);
    }
  }

  if (connectionLoading) return <PageLoader message="Checking Google Business connection…" minHeight="60vh" />;

  const connected = status?.connected ?? false;

  return (
    <div className="page page-wide">
      <header className="page-header">
        <div>
          <h1>Google Business Profile</h1>
          <p className="page-subtitle">
            Health, analytics and engagement for your business listing — refreshed from Google.
          </p>
        </div>
        <div className="page-actions">
          <RangeTabs value={range} onChange={setRange} />
          {locations.length > 0 && (
            <LocationSelect locations={locations} value={locationName} onChange={setLocationName} />
          )}
          {connected && isAdmin && (
            <button type="button" className="primary-btn" onClick={() => void runSync()} disabled={syncing}>
              {syncing ? <ButtonSpinner /> : <RefreshCw size={15} />}
              {syncing ? "Syncing…" : "Sync now"}
            </button>
          )}
        </div>
      </header>

      <GoogleNav />

      {!connected ? (
        <section className="card google-connect-card">
          <div className="google-connect-icon">
            <ShieldCheck size={26} />
          </div>
          <div>
            <h2>{status?.reauthRequired ? "Reconnect required" : "Connect Google Business Profile"}</h2>
            <p>
              {status?.reauthRequired
                ? "Google revoked or expired the connection. Reconnect to resume syncing reviews, posts, Q&amp;A and analytics."
                : "Link your Google Business Profile account to see profile health, performance analytics, reviews, posts and Q&A in one place."}
            </p>
            <Link to="/integrations" className="primary-btn">
              {status?.reauthRequired ? "Reconnect Google" : "Connect Google"} <ArrowUpRight size={15} />
            </Link>
          </div>
        </section>
      ) : error ? (
        <div className="notice notice-danger">{error}</div>
      ) : loading && !data ? (
        <PageLoader message="Loading your dashboard…" />
      ) : !data ? (
        <section className="card">
          <p className="muted">Select a location to see its dashboard.</p>
        </section>
      ) : (
        <>
          <WarningList warnings={data.warnings} />

          <div className="google-overview-grid">
            <section className="card health-card">
              <div className="health-card-main">
                <HealthRing score={data.health.score} />
                <div>
                  <span className="eyebrow">Profile health</span>
                  <h2 className="health-label">{data.health.label}</h2>
                  <p className="muted small">
                    {data.health.completeness > 0
                      ? `${data.health.completeness}% of checks have data`
                      : "Complete your profile to start scoring"}
                  </p>
                  <Link to="/google-business/profile" className="link-btn">
                    Improve profile <ArrowUpRight size={14} />
                  </Link>
                </div>
              </div>
              <ul className="health-checks">
                {data.health.checks
                  .filter((check) => check.status !== "PASS")
                  .slice(0, 4)
                  .map((check) => (
                    <li key={check.id}>
                      <HealthDot status={check.status} />
                      <div>
                        <strong>{check.label}</strong>
                        <span>{check.detail}</span>
                      </div>
                      {check.action && <Link to={check.action.page}>{check.action.label}</Link>}
                    </li>
                  ))}
                {data.health.checks.every((check) => check.status === "PASS") && (
                  <li className="health-all-good">
                    <CheckCircle2 size={16} color="var(--success)" />
                    All profile checks are passing
                  </li>
                )}
              </ul>
            </section>

            <section className="card engagement-card">
              <span className="eyebrow">30-day snapshot</span>
              <div className="engagement-stats">
                <div>
                  <span>New reviews</span>
                  <strong>{data.engagement?.newReviews30d ?? 0}</strong>
                  <Link to="/reviews">Read &amp; reply</Link>
                </div>
                <div>
                  <span>Unanswered Q&amp;A</span>
                  <strong>{data.engagement?.questions.unanswered ?? 0}</strong>
                  <Link to="/google-business/questions">Answer</Link>
                </div>
                <div>
                  <span>Posts this month</span>
                  <strong>{data.engagement?.posts.last30d ?? 0}</strong>
                  <Link to="/google-business/posts">Manage posts</Link>
                </div>
              </div>
            </section>
          </div>

          <div className="stat-grid">
            <Link to="/google-business/performance" className="stat-card stat-green">
              <div className="stat-top">
                <span className="stat-icon-wrapper"><BarChart3 size={20} /></span>
                <DeltaBadge value={data.performance?.impressionsDeltaPct ?? null} />
              </div>
              <div className="stat-label">Impressions</div>
              <div className="stat-value">{number.format(data.performance?.impressionsTotal ?? 0)}</div>
              <div className="stat-sub">Last {data.range.days} days</div>
            </Link>
            <Link to="/reviews" className="stat-card stat-amber">
              <div className="stat-top">
                <span className="stat-icon-wrapper"><Star size={20} /></span>
                <span className="stat-sub">{data.engagement?.reviews.total ?? 0} total</span>
              </div>
              <div className="stat-label">Average rating</div>
              <div className="stat-value">
                {data.engagement?.reviews.averageRating != null
                  ? data.engagement.reviews.averageRating.toFixed(1)
                  : "—"}
              </div>
              <div className="stat-sub">
                {data.engagement?.reviews.replyRate != null
                  ? `${data.engagement.reviews.replyRate}% reply rate`
                  : "No reviews yet"}
              </div>
            </Link>
            <div className="stat-card stat-blue">
              <div className="stat-top">
                <span className="stat-icon-wrapper"><Images size={20} /></span>
              </div>
              <div className="stat-label">Photos</div>
              <div className="stat-value">{data.content?.photos?.count ?? "—"}</div>
              <div className="stat-sub">
                {data.content?.photos?.capped ? "500+ on Google" : "Live on your listing"}
              </div>
            </div>
            <Link to="/google-business/posts" className="stat-card stat-purple">
              <div className="stat-top">
                <span className="stat-icon-wrapper"><Send size={20} /></span>
              </div>
              <div className="stat-label">Latest post</div>
              <div className="stat-value" style={{ fontSize: "1.1rem" }}>
                {data.engagement?.posts.latestAt ? relativeTime(data.engagement.posts.latestAt) : "No posts"}
              </div>
              <div className="stat-sub">{data.content?.posts[0]?.topicType ?? "Create a local post"}</div>
            </Link>
          </div>

          <div className="google-overview-columns">
            <section className="card">
              <h2>
                <BarChart3 size={18} /> Traffic trend
                <Link to="/google-business/performance" className="card-link">
                  Full report <ArrowUpRight size={14} />
                </Link>
              </h2>
              {data.performance ? (
                <>
                  <Sparkline points={data.performance.sparkline} height={70} label="Impressions trend" />
                  <div className="trend-caption">
                    <span>{data.range.start} → {data.range.end}</span>
                    <span className={data.performance.stale ? "muted" : ""}>
                      Updated {relativeTime(data.performance.lastFetchedAt)}
                    </span>
                  </div>
                  <div className="metric-rows">
                    {data.performance.metrics.slice(0, 4).map((metric) => (
                      <div key={metric.metric} className="metric-row">
                        <span>{metric.label}</span>
                        <div>
                          <strong>{number.format(metric.total)}</strong>
                          <DeltaBadge value={metric.deltaPct} />
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              ) : (
                <p className="muted">Performance data is unavailable for this location.</p>
              )}
            </section>

            <section className="card">
              <h2>
                <Star size={18} /> Latest reviews
                <Link to="/reviews" className="card-link">
                  All reviews <ArrowUpRight size={14} />
                </Link>
              </h2>
              {(data.content?.recentReviews.length ?? 0) === 0 ? (
                <p className="muted">No reviews synced yet.</p>
              ) : (
                <ul className="mini-review-list">
                  {data.content?.recentReviews.map((review) => (
                    <li key={review.reviewId}>
                      <div className="mini-review-head">
                        <strong>{review.reviewerName ?? "Anonymous"}</strong>
                        <ReviewStars rating={review.rating} />
                      </div>
                      <p>{review.comment || "(no comment)"}</p>
                      <div className="mini-review-foot">
                        <span>{new Date(review.reviewCreateTime).toLocaleDateString()}</span>
                        <span className={review.replyComment ? "ok" : "warn"}>
                          {review.replyComment ? "Replied" : "Awaiting reply"}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <section className="card google-location-card">
            <div>
              <span className="eyebrow">Location</span>
              <h2 style={{ marginBottom: 4 }}>{data.location?.title ?? "Location"}</h2>
              <p className="muted small">{addressText(data.location?.address ?? null)}</p>
              <p className="muted small">
                {data.location?.phone ?? "No phone"} · Last synced {relativeTime(data.location?.lastSyncedAt ?? null)}
              </p>
            </div>
            <div className="google-location-actions">
              {data.location?.mapsUri && (
                <a className="link-btn" href={data.location.mapsUri} target="_blank" rel="noreferrer">
                  <ExternalLink size={14} /> View on Google Maps
                </a>
              )}
              <Link className="link-btn" to="/google-business/profile">
                Edit listing <ArrowUpRight size={14} />
              </Link>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
