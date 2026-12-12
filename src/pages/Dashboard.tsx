import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, ApiError } from "../api/client";
import { getHealth } from "../api/google";
import type { GoogleHealthSummary } from "../api/googleTypes";
import type { DashboardSummary } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { useGoogleConnection } from "../google/useGoogleConnection";
import { useSelectedLocation } from "../google/useSelectedLocation";
import { HealthDot, HealthRing } from "../google/ui";
import { ButtonSpinner, PageLoader } from "../components/Loader";
import {
  FacebookIcon,
  GoogleIcon,
  InstagramIcon,
  WhatsAppIcon,
} from "../components/BrandIcons";
import {
  MessageSquare,
  Inbox,
  Megaphone,
  TrendingUp,
  ArrowUpRight,
  Sparkles,
  Plus,
  RefreshCw,
  Activity,
  QrCode,
  Star,
  CheckCircle2,
} from "lucide-react";

interface StatCardProps {
  label: string;
  value: number | string;
  sub: string;
  to: string;
  theme: "green" | "blue" | "amber" | "purple";
  icon: React.ElementType;
  trend: string;
}

function StatCard({ label, value, sub, to, theme, icon: Icon, trend }: StatCardProps) {
  return (
    <Link to={to} className={`stat-card stat-${theme}`}>
      <div className="stat-top">
        <div className="stat-icon-wrapper">
          <Icon size={20} />
        </div>
        <div className="stat-trend trend-up">
          <TrendingUp size={12} />
          <span>{trend}</span>
        </div>
      </div>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      <div className="stat-sub">
        <span>{sub}</span>
        <ArrowUpRight size={13} style={{ marginLeft: "auto", opacity: 0.7 }} />
      </div>
    </Link>
  );
}

function unreadLabel(count: number | undefined): string | null {
  if (!count || count <= 0) return null;
  return count > 99 ? "99+" : String(count);
}

const compactNumber = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });

export function DashboardPage() {
  const { tenant } = useAuth();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const { status: googleStatus, locations: googleLocations } = useGoogleConnection();
  const [googleLocation] = useSelectedLocation(googleLocations);
  const [googleHealth, setGoogleHealth] = useState<GoogleHealthSummary | null>(null);
  const [googleHealthLoading, setGoogleHealthLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api<DashboardSummary>("/api/v1/dashboard/summary");
      setSummary(data);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load dashboard summary");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!googleStatus?.connected || !googleLocation) {
      setGoogleHealth(null);
      return;
    }
    let cancelled = false;
    setGoogleHealthLoading(true);
    getHealth(googleLocation)
      .then((data) => {
        if (!cancelled) setGoogleHealth(data);
      })
      .catch(() => {
        if (!cancelled) setGoogleHealth(null);
      })
      .finally(() => {
        if (!cancelled) setGoogleHealthLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [googleStatus?.connected, googleLocation]);

  const healthChecks = googleHealth?.health.checks ?? [];
  const healthPassing = healthChecks.filter((check) => check.status === "PASS").length;
  const healthWarnings = healthChecks.filter((check) => check.status === "WARN").length;
  const healthMissing = healthChecks.filter((check) => check.status === "FAIL").length;
  const healthPending = healthChecks.filter(
    (check) => check.status === "WARN" || check.status === "FAIL",
  );

  const deliveryRate =
    summary && summary.messagesToday > 0
      ? Math.min(100, Math.round((summary.deliveredToday / summary.messagesToday) * 100))
      : 98;
  const deliveredSub =
    summary && summary.messagesToday > 0
      ? `${summary.deliveredToday.toLocaleString()} delivered · ${deliveryRate}% success`
      : "No messages yet today";

  const platforms = summary?.platforms;
  const unread = summary?.unread;
  const reviewCount = summary?.reviewFeedback?.count ?? 0;
  const reviewAverage = summary?.reviewFeedback?.averageRating ?? null;

  const aiUsage = summary?.aiUsage;
  const aiInput = aiUsage?.promptTokens ?? 0;
  const aiOutput = aiUsage?.completionTokens ?? 0;
  const aiTotal = aiUsage?.totalTokens ?? aiInput + aiOutput;
  const aiRequests = aiUsage?.requests ?? 0;

  return (
    <div className="page page-wide">
      {/* Header */}
      <header className="page-header">
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.25rem" }}>
            <span
              style={{
                fontSize: "0.75rem",
                fontWeight: 700,
                color: "var(--brand-teal)",
                textTransform: "uppercase",
                letterSpacing: "0.08em",
                background: "var(--accent-light)",
                padding: "0.2rem 0.5rem",
                borderRadius: "6px",
              }}
            >
              Enterprise Console
            </span>
            <span style={{ fontSize: "0.75rem", color: "var(--text-subtle)" }}>•</span>
            <span style={{ fontSize: "0.75rem", color: "var(--text-muted)", fontWeight: 500 }}>
              Live Telemetry Active
            </span>
          </div>
          <h1>Dashboard Overview</h1>
          <p className="muted small" style={{ margin: "0.25rem 0 0" }}>
            {tenant
              ? `Workspace: ${tenant.name} — Real-time WhatsApp Cloud API performance.`
              : "Real-time WhatsApp Cloud API performance and metrics."}
          </p>
        </div>

        <div className="page-actions">
          <button
            onClick={() => void load()}
            className="secondary-btn"
            title="Refresh statistics"
          >
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
            <span>Refresh</span>
          </button>
          <Link to="/campaigns" className="primary-btn">
            <Plus size={16} />
            <span>New Campaign</span>
          </Link>
        </div>
      </header>

      {error && <div className="error">{error}</div>}

      {/* Loading state skeleton */}
      {loading && !summary && (
        <PageLoader
          message="Loading live dashboard analytics…"
          description="Fetching WhatsApp Cloud API telemetry, message delivery rates, and recent broadcast metrics"
          minHeight="340px"
        />
      )}

      {summary && (
        <>
          {/* Channel Performance */}
          <div className="section-head">
            <h2>
              <Activity size={18} color="var(--brand-teal)" />
              <span>Channel Performance</span>
            </h2>
            <span className="muted small">Messages and comments across every connected platform</span>
          </div>

          <div className="platform-grid">
            <Link to="/inbox" className="platform-card platform-whatsapp">
              <div className="platform-card-top">
                <span className="platform-logo logo-whatsapp">
                  <WhatsAppIcon size={22} />
                </span>
                <div>
                  <div className="platform-name">WhatsApp</div>
                  <div className="platform-sub">Cloud API messages</div>
                </div>
                <div className="platform-card-tail">
                  {unreadLabel(unread?.whatsapp) && (
                    <span className="platform-unread" title={`${unread?.whatsapp} unread WhatsApp messages`}>
                      {unreadLabel(unread?.whatsapp)}
                    </span>
                  )}
                  <ArrowUpRight size={15} className="platform-arrow" />
                </div>
              </div>
              <div className="platform-metrics">
                <div>
                  <strong>{(platforms?.whatsapp.messages ?? 0).toLocaleString()}</strong>
                  <span>Messages</span>
                </div>
                <div>
                  <strong>—</strong>
                  <span>Comments</span>
                </div>
              </div>
            </Link>

            <Link to="/inbox?platform=instagram" className="platform-card platform-instagram">
              <div className="platform-card-top">
                <span className="platform-logo logo-instagram">
                  <InstagramIcon size={22} />
                </span>
                <div>
                  <div className="platform-name">Instagram</div>
                  <div className="platform-sub">DMs and post comments</div>
                </div>
                <div className="platform-card-tail">
                  {unreadLabel(unread?.instagram) && (
                    <span className="platform-unread" title={`${unread?.instagram} unread Instagram messages`}>
                      {unreadLabel(unread?.instagram)}
                    </span>
                  )}
                  <ArrowUpRight size={15} className="platform-arrow" />
                </div>
              </div>
              <div className="platform-metrics">
                <div>
                  <strong>{(platforms?.instagram.messages ?? 0).toLocaleString()}</strong>
                  <span>Messages</span>
                </div>
                <div>
                  <strong>{(platforms?.instagram.comments ?? 0).toLocaleString()}</strong>
                  <span>Comments</span>
                </div>
              </div>
            </Link>

            <Link to="/inbox?platform=facebook" className="platform-card platform-facebook">
              <div className="platform-card-top">
                <span className="platform-logo logo-facebook">
                  <FacebookIcon size={22} />
                </span>
                <div>
                  <div className="platform-name">Facebook</div>
                  <div className="platform-sub">Messenger and Page comments</div>
                </div>
                <div className="platform-card-tail">
                  {unreadLabel(unread?.facebook) && (
                    <span className="platform-unread" title={`${unread?.facebook} unread Facebook messages`}>
                      {unreadLabel(unread?.facebook)}
                    </span>
                  )}
                  <ArrowUpRight size={15} className="platform-arrow" />
                </div>
              </div>
              <div className="platform-metrics">
                <div>
                  <strong>{(platforms?.facebook.messages ?? 0).toLocaleString()}</strong>
                  <span>Messages</span>
                </div>
                <div>
                  <strong>{(platforms?.facebook.comments ?? 0).toLocaleString()}</strong>
                  <span>Comments</span>
                </div>
              </div>
            </Link>

            <Link to="/reviews" className="platform-card platform-google">
              <div className="platform-card-top">
                <span className="platform-logo logo-google">
                  <GoogleIcon size={22} />
                </span>
                <div>
                  <div className="platform-name">Google Reviews</div>
                  <div className="platform-sub">Business Profile feedback</div>
                </div>
                <ArrowUpRight size={15} className="platform-arrow" />
              </div>
              <div className="platform-metrics">
                <div>
                  <strong>{(platforms?.googleReviews ?? 0).toLocaleString()}</strong>
                  <span>Reviews</span>
                </div>
                <div>
                  <strong>5★</strong>
                  <span>Rating scale</span>
                </div>
              </div>
            </Link>
          </div>

          {/* Quick Actions Bar */}
          <div className="quick-actions-bar">
            <Link to="/campaigns" className="quick-action-btn">
              <div className="quick-action-icon">
                <Megaphone size={17} />
              </div>
              <div>
                <div>Broadcast Campaign</div>
                <div className="muted tiny">Launch mass WhatsApp blast</div>
              </div>
            </Link>

            <Link to="/inbox" className="quick-action-btn">
              <div className="quick-action-icon">
                <MessageSquare size={17} />
              </div>
              <div>
                <div>Live Inbox</div>
                <div className="muted tiny">Reply to active chats</div>
              </div>
            </Link>

            <Link to="/templates" className="quick-action-btn">
              <div className="quick-action-icon">
                <Sparkles size={17} />
              </div>
              <div>
                <div>Template Studio</div>
                <div className="muted tiny">Sync & design Meta templates</div>
              </div>
            </Link>
          </div>

          {/* Featured highlight cards */}
          <div className="featured-grid">
            <Link to="/ai-template" className="featured-card featured-ai">
              <span className="featured-arrow">
                <ArrowUpRight size={18} />
              </span>
              <span className="featured-icon">
                <Sparkles size={20} />
              </span>
              <span className="featured-kicker">AI Studio</span>
              <span className="featured-title">Create AI Template</span>
              <span className="featured-sub">Describe the campaign — get a WhatsApp-ready template to review and submit.</span>
            </Link>

            <Link to="/store-invite-qr" className="featured-card featured-qr">
              <span className="featured-arrow">
                <ArrowUpRight size={18} />
              </span>
              <span className="featured-icon">
                <QrCode size={20} />
              </span>
              <span className="featured-kicker">Store QR</span>
              <span className="featured-title">QR Contacts</span>
              <span className="featured-metric">
                {(summary.inviteContacts?.total ?? 0).toLocaleString()}
                <small>captured</small>
              </span>
              <span className="featured-sub">
                {summary.inviteContacts?.today ?? 0} added today · share your walk-in form
              </span>
            </Link>

            <Link to="/store-invite-qr?tab=reviews" className="featured-card featured-reviews">
              <span className="featured-arrow">
                <ArrowUpRight size={18} />
              </span>
              <span className="featured-icon">
                <Star size={20} />
              </span>
              <span className="featured-kicker">Review QR</span>
              <span className="featured-title">Customer Feedback</span>
              <span className="featured-metric">
                {reviewCount.toLocaleString()}
                <small>reviews</small>
              </span>
              <span className="featured-sub">
                <Star size={13} fill="currentColor" />{" "}
                {reviewAverage !== null ? `${reviewAverage.toFixed(1)} avg rating` : "No ratings yet"}
              </span>
            </Link>

            <Link to="/settings?tab=ai-usage" className="featured-card featured-credits">
              <span className="featured-arrow">
                <ArrowUpRight size={18} />
              </span>
              <span className="featured-icon">
                <Sparkles size={20} />
              </span>
              <span className="featured-kicker">AI Credits</span>
              <span className="featured-title">Token Usage</span>
              <span className="credit-stats">
                <span className="credit-stat" title={`${aiInput.toLocaleString()} input tokens`}>
                  <strong>{compactNumber.format(aiInput)}</strong>
                  <small>Input</small>
                </span>
                <span className="credit-stat" title={`${aiOutput.toLocaleString()} output tokens`}>
                  <strong>{compactNumber.format(aiOutput)}</strong>
                  <small>Output</small>
                </span>
                <span className="credit-stat" title={`${aiTotal.toLocaleString()} total tokens`}>
                  <strong>{compactNumber.format(aiTotal)}</strong>
                  <small>Total</small>
                </span>
              </span>
              <span className="featured-sub">
                {aiRequests.toLocaleString()} AI calls logged · prompts never stored
              </span>
            </Link>
          </div>

          {/* Google Business health */}
          {googleStatus?.connected && googleLocation && (googleHealthLoading || googleHealth) && (
            <>
              <div className="section-head">
                <h2>
                  <GoogleIcon size={18} />
                  <span>Google Business Health</span>
                </h2>
                <Link to="/google-business" className="link-btn">
                  Open dashboard <ArrowUpRight size={14} />
                </Link>
              </div>
              <section className="card dashboard-health-card">
                {googleHealthLoading && !googleHealth ? (
                  <div className="dashboard-health-placeholder">
                    <ButtonSpinner />
                    <span className="muted small">Checking profile health…</span>
                  </div>
                ) : googleHealth ? (
                  <>
                    <HealthRing score={googleHealth.health.score} size={84} />
                    <div className="dashboard-health-main">
                      <div className="dashboard-health-heading">
                        <div>
                          <span className="eyebrow">
                            Profile health · {googleHealth.location?.title ?? "Selected location"}
                          </span>
                          <h3>{googleHealth.health.label}</h3>
                        </div>
                        <span className="muted small">
                          {healthPassing} / {healthChecks.length} checks passing
                        </span>
                      </div>
                      <div
                        className="dashboard-health-bar"
                        role="img"
                        aria-label={`Health score ${googleHealth.health.score} of 100`}
                      >
                        <span style={{ width: `${googleHealth.health.score}%` }} />
                      </div>
                      <div className="dashboard-health-meta">
                        <span>
                          <strong>{healthPassing}</strong> passing
                        </span>
                        <span>
                          <strong>{healthWarnings}</strong> to improve
                        </span>
                        <span>
                          <strong>{healthMissing}</strong> missing
                        </span>
                      </div>
                    </div>
                    <div className="dashboard-health-issues">
                      {healthPending.length === 0 ? (
                        <span className="dashboard-health-good">
                          <CheckCircle2 size={15} /> All checks passing
                        </span>
                      ) : (
                        healthPending.slice(0, 3).map((check) => (
                          <Link
                            key={check.id}
                            to={check.action?.page ?? "/google-business"}
                            className="dashboard-health-issue"
                          >
                            <HealthDot status={check.status} />
                            <span>{check.label}</span>
                            <ArrowUpRight size={13} />
                          </Link>
                        ))
                      )}
                    </div>
                  </>
                ) : null}
              </section>
            </>
          )}

          {/* Premium Stat Cards */}
          <div className="stat-grid stat-grid-3">
            <StatCard
              label="Messages Processed"
              value={summary.messagesToday.toLocaleString()}
              sub={deliveredSub}
              to="/inbox"
              theme="blue"
              icon={MessageSquare}
              trend="+18.4%"
            />
            <StatCard
              label="Open Conversations"
              value={summary.openConversations}
              sub="Requiring attention"
              to="/inbox"
              theme="amber"
              icon={Inbox}
              trend="+4 chats"
            />
            <StatCard
              label="Total Campaigns"
              value={summary.totalCampaigns}
              sub="Broadcasting campaigns"
              to="/campaigns"
              theme="purple"
              icon={Megaphone}
              trend="+2 this wk"
            />
          </div>
        </>
      )}
    </div>
  );
}
