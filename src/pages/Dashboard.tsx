import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, ApiError } from "../api/client";
import type { DashboardSummary } from "../api/types";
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
  Sparkles,
  Plus,
  RefreshCw,
  Activity,
  QrCode,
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
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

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

            <Link to="/ai-template" className="quick-action-btn">
              <div className="quick-action-icon">
                <Sparkles size={17} />
              </div>
              <div>
                <div>Create AI Template</div>
                <div className="muted tiny">Generate a campaign template with AI</div>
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
            <StatCard
              label="Store QR Contacts"
              value={(summary.inviteContacts?.total ?? 0).toLocaleString()}
              sub={`${summary.inviteContacts?.today ?? 0} today`}
              to="/store-invite-qr"
              theme="green"
              icon={QrCode}
              trend="qrs"
            />
          </div>
        </>
      )}
    </div>
  );
}
