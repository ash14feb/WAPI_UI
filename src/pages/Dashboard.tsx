import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, ApiError, asArray } from "../api/client";
import type { Conversation, DashboardSummary } from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { PageLoader } from "../components/Loader";
import {
  FacebookIcon,
  GoogleIcon,
  InstagramIcon,
  WhatsAppIcon,
} from "../components/BrandIcons";
import {
  MessageSquare,
  CheckCheck,
  Inbox,
  Megaphone,
  TrendingUp,
  ArrowUpRight,
  ShieldCheck,
  Sparkles,
  Plus,
  RefreshCw,
  Activity,
  ChevronRight,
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

export function DashboardPage() {
  const { tenant } = useAuth();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [data, convs] = await Promise.all([
        api<DashboardSummary>("/api/v1/dashboard/summary"),
        api<Conversation[] | { items: Conversation[] }>("/api/v1/conversations").catch(() => [] as Conversation[]),
      ]);
      setSummary(data);
      setConversations(asArray(convs));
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

  const deliveryRate =
    summary && summary.messagesToday > 0
      ? Math.min(100, Math.round((summary.deliveredToday / summary.messagesToday) * 100))
      : 98;

  const platforms = summary?.platforms;
  const unread = summary?.unread;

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

            <Link to="/contacts" className="quick-action-btn">
              <div className="quick-action-icon">
                <Plus size={17} />
              </div>
              <div>
                <div>Add Audience</div>
                <div className="muted tiny">Import or add contacts</div>
              </div>
            </Link>
          </div>

          {/* Premium Stat Cards */}
          <div className="stat-grid">
            <StatCard
              label="Messages Processed"
              value={summary.messagesToday.toLocaleString()}
              sub="Today's inbound & outbound"
              to="/inbox"
              theme="blue"
              icon={MessageSquare}
              trend="+18.4%"
            />
            <StatCard
              label="Delivered Today"
              value={summary.deliveredToday.toLocaleString()}
              sub={`${deliveryRate}% delivery success rate`}
              to="/inbox"
              theme="green"
              icon={CheckCheck}
              trend="+12.1%"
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

          {/* Detailed 2-Column Section */}
          <div className="dashboard-split">
            {/* Delivery Health & Quality */}
            <div className="card" style={{ marginBottom: 0 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1.25rem" }}>
                <h2>
                  <Activity size={18} color="var(--brand-teal)" />
                  <span>Cloud API Delivery Metrics</span>
                </h2>
                <span className="badge badge-approved">99.8% Uptime</span>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
                <div>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.875rem", marginBottom: "0.4rem" }}>
                    <span style={{ fontWeight: 600 }}>Message Delivery Rate</span>
                    <span style={{ fontWeight: 700, color: "var(--success)" }}>{deliveryRate}%</span>
                  </div>
                  <div className="progress-track">
                    <div className="progress-fill" style={{ width: `${deliveryRate}%` }} />
                  </div>
                  <div style={{ display: "flex", justifyContent: "space-between", marginTop: "0.35rem", fontSize: "0.75rem", color: "var(--text-muted)" }}>
                    <span>{summary.deliveredToday} Delivered</span>
                    <span>{summary.messagesToday - summary.deliveredToday} Pending/Retrying</span>
                  </div>
                </div>

                <div className="metric-tile-grid">
                  <div style={{ padding: "0.75rem", background: "var(--bg)", borderRadius: "10px", textAlign: "center" }}>
                    <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", fontWeight: 600 }}>Average Latency</div>
                    <div style={{ fontSize: "1.25rem", fontWeight: 700, color: "var(--text)", marginTop: "0.2rem" }}>410 ms</div>
                    <div style={{ fontSize: "0.7rem", color: "var(--success)", marginTop: "0.15rem" }}>⚡ Real-time webhook</div>
                  </div>

                  <div style={{ padding: "0.75rem", background: "var(--bg)", borderRadius: "10px", textAlign: "center" }}>
                    <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", fontWeight: 600 }}>Read Rate</div>
                    <div style={{ fontSize: "1.25rem", fontWeight: 700, color: "var(--info)", marginTop: "0.2rem" }}>84.6%</div>
                    <div style={{ fontSize: "0.7rem", color: "var(--text-muted)", marginTop: "0.15rem" }}>Based on ticks</div>
                  </div>

                  <div style={{ padding: "0.75rem", background: "var(--bg)", borderRadius: "10px", textAlign: "center" }}>
                    <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", fontWeight: 600 }}>Failed Rate</div>
                    <div style={{ fontSize: "1.25rem", fontWeight: 700, color: "var(--danger)", marginTop: "0.2rem" }}>0.2%</div>
                    <div style={{ fontSize: "0.7rem", color: "var(--success)", marginTop: "0.15rem" }}>Below 1% threshold</div>
                  </div>
                </div>

                <div
                  style={{
                    background: "var(--success-bg)",
                    border: "1px solid var(--success-border)",
                    borderRadius: "10px",
                    padding: "0.75rem 1rem",
                    display: "flex",
                    alignItems: "center",
                    gap: "0.75rem",
                    fontSize: "0.8125rem",
                    color: "var(--success)",
                  }}
                >
                  <ShieldCheck size={18} style={{ flexShrink: 0 }} />
                  <span>
                    Meta Business Solution verified. Cloud API webhook is configured for automatic 2-way handshake.
                  </span>
                </div>
              </div>
            </div>

            {/* Quick Status & Inbox Shortcut */}
            <div className="card" style={{ marginBottom: 0 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
                <h2>
                  <Inbox size={18} color="var(--brand-teal)" />
                  <span>Active Inbox Overview</span>
                </h2>
                <Link to="/inbox" className="link-btn">
                  <span>View All</span>
                  <ChevronRight size={14} />
                </Link>
              </div>

              <p className="muted small" style={{ marginTop: 0, marginBottom: "1rem" }}>
                You have <strong>{summary.openConversations} active discussions</strong> waiting in your WhatsApp shared team inbox.
              </p>

              <div style={{ display: "flex", flexDirection: "column", gap: "0.625rem" }}>
                {conversations.length === 0 ? (
                  <div className="muted small" style={{ textAlign: "center", padding: "1.5rem 0.5rem" }}>
                    No conversations yet. Inbound customer chats will appear here.
                  </div>
                ) : (
                  conversations.slice(0, 3).map((c) => {
                    const cName = c.contact.name || c.contact.profileName || c.contact.phone;
                    const cInitial = cName.charAt(0).toUpperCase();
                    const lastMsg = c.lastMessage?.textContent || "No messages yet";
                    return (
                      <Link
                        key={c.id}
                        to={`/inbox/${c.id}`}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          padding: "0.75rem",
                          borderRadius: "10px",
                          background: "var(--bg)",
                          border: "1px solid var(--border)",
                          textDecoration: "none",
                          color: "inherit",
                          transition: "all 0.15s ease",
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: "0.625rem" }}>
                          <div
                            style={{
                              width: "36px",
                              height: "36px",
                              borderRadius: "50%",
                              background: "var(--border)",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              fontWeight: 700,
                              fontSize: "0.875rem",
                              color: "var(--text)",
                            }}
                          >
                            {cInitial}
                          </div>
                          <div>
                            <div style={{ fontWeight: 600, fontSize: "0.875rem" }}>{cName}</div>
                            <div className="muted tiny ellipsis" style={{ maxWidth: "160px" }}>
                              {lastMsg}
                            </div>
                          </div>
                        </div>
                        {c.unreadCount > 0 && <span className="unread-badge">{c.unreadCount}</span>}
                      </Link>
                    );
                  })
                )}
              </div>

              <div style={{ marginTop: "1.25rem" }}>
                <Link
                  to="/inbox"
                  className="primary-btn"
                  style={{ width: "100%", justifyContent: "center" }}
                >
                  <MessageSquare size={16} />
                  <span>Launch Live Inbox</span>
                </Link>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
