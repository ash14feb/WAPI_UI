import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "../api/client";
import type { FacebookStatus, GoogleBusinessLocation, GoogleBusinessStatus, InstagramStatus } from "../api/types";
import { ButtonSpinner } from "../components/Loader";
import { FacebookIcon, GoogleIcon, InstagramIcon, ShopifyIcon } from "../components/BrandIcons";

const pill = (ok: boolean): React.CSSProperties => ({ display: "inline-block", padding: "2px 10px", borderRadius: 999, fontSize: 12, fontWeight: 600, background: ok ? "var(--success-bg)" : "var(--danger-bg)", color: ok ? "var(--success)" : "var(--danger)", border: `1px solid ${ok ? "var(--success-border)" : "var(--danger-border)"}` });

interface IntegrationCardProps {
  brand: "shopify" | "google" | "instagram" | "facebook";
  title: string;
  description: string;
  icon: ReactNode;
  connected: boolean | null;
  children: ReactNode;
}

function IntegrationCard({ brand, title, description, icon, connected, children }: IntegrationCardProps) {
  return (
    <article className={`integration-card integration-card--${brand}`}>
      <div className="integration-card-head">
        <span className="integration-logo" aria-hidden="true">{icon}</span>
        <div className="integration-card-title">
          <h2>{title}</h2>
          {connected !== null && (
            <span className={`integration-status ${connected ? "on" : "off"}`}>
              ● {connected ? "Connected" : "Not connected"}
            </span>
          )}
        </div>
      </div>
      <p className="integration-desc">{description}</p>
      <div className="integration-body">{children}</div>
    </article>
  );
}

export function IntegrationsPage() {
  const [params, setParams] = useSearchParams();
  const shopifyResult = params.get("shopify");
  const shopParam = params.get("shop");
  const googleResult = params.get("google");
  const instagramResult = params.get("instagram");
  const instagramAccounts = params.get("accounts");
  const facebookResult = params.get("facebook");
  const facebookPages = params.get("pages");
  const reason = params.get("reason");
  const [status, setStatus] = useState<{ connected: boolean; shop: string | null; configured: boolean } | null>(null);
  const [shop, setShop] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [events, setEvents] = useState<{ eventType: string; externalEventId: string; processingStatus: string; errorMessage: string | null; receivedAt: string }[]>([]);

  async function load() {
    try {
      const data = await api<{ connected: boolean; shop: string | null; configured: boolean }>("/api/v1/integrations/shopify/status");
      setStatus(data ?? null);
      try {
        const ev = await api<{ events: typeof events }>("/api/v1/integrations/shopify/events");
        setEvents(ev.events ?? []);
      } catch { /* events optional */ }
    } catch (err) { setMsg(err instanceof Error ? err.message : "Could not reach API — please log in again"); }
  }
  useEffect(() => { void load(); }, []);
  useEffect(() => {
    if (shopifyResult || googleResult || instagramResult || facebookResult) {
      const t = setTimeout(() => {
        ["shopify", "shop", "google", "instagram", "accounts", "facebook", "pages", "reason"].forEach((k) => params.delete(k));
        setParams(params, { replace: true });
      }, 8000);
      return () => clearTimeout(t);
    }
  }, [shopifyResult, googleResult, instagramResult, facebookResult]);

  async function connect(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true); setMsg("");
    try {
      const data = await api<{ installUrl: string }>("/api/v1/integrations/shopify/connect", {
        method: "POST", body: JSON.stringify({ shop }),
      });
      window.location.href = data.installUrl;
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Connect failed");
      setBusy(false);
    }
  }

  async function disconnect() {
    setBusy(true);
    try { await api("/api/v1/integrations/shopify/disconnect", { method: "DELETE" }); } catch { /* ignore */ }
    setBusy(false); void load();
  }

  return (
    <div className="page page-wide">
      <header className="page-header">
        <div>
          <h1>Integrations</h1>
          <p className="muted small" style={{ margin: "0.25rem 0 0" }}>
            Connect stores and channels to this workspace. Hover a card to see what it powers.
          </p>
        </div>
      </header>

      {shopifyResult === "connected" && (
        <div className="notice" style={{ background: "var(--success-bg)", borderColor: "var(--success-border)", color: "var(--success)" }}>
          Connected to <strong>{shopParam ?? status?.shop ?? "your store"}</strong> — order notifications are active.
        </div>
      )}
      {shopifyResult === "error" && (
        <div className="notice" style={{ background: "var(--danger-bg)", borderColor: "var(--danger-border)", color: "var(--danger)" }}>
          Shopify connection failed — please try Connect again.
        </div>
      )}
      {googleResult === "connected" && (
        <div className="notice" style={{ background: "var(--success-bg)", borderColor: "var(--success-border)", color: "var(--success)" }}>
          Google Business Profile connected — locations and reviews are ready to sync.
        </div>
      )}
      {googleResult === "error" && (
        <div className="notice" style={{ background: "var(--danger-bg)", borderColor: "var(--danger-border)", color: "var(--danger)" }}>
          Google connection failed{reason ? ` — ${reason}` : ""}. Please try Connect again.
        </div>
      )}
      {instagramResult === "connected" && (
        <div className="notice" style={{ background: "var(--success-bg)", borderColor: "var(--success-border)", color: "var(--success)" }}>
          Instagram connected — {instagramAccounts ?? "your"} account{instagramAccounts === "1" ? "" : "s"} ready.
          DMs now land in the <Link to="/instagram">Instagram Inbox</Link>.
        </div>
      )}
      {instagramResult === "error" && (
        <div className="notice" style={{ background: "var(--danger-bg)", borderColor: "var(--danger-border)", color: "var(--danger)" }}>
          Instagram connection failed{reason ? ` — ${reason}` : ""}. Please try Connect again.
        </div>
      )}
      {facebookResult === "connected" && (
        <div className="notice" style={{ background: "var(--success-bg)", borderColor: "var(--success-border)", color: "var(--success)" }}>
          Facebook connected — {facebookPages ?? "your"} Page{facebookPages === "1" ? "" : "s"} ready.
          DMs now land in the <Link to="/facebook">Facebook Inbox</Link>.
        </div>
      )}
      {facebookResult === "error" && (
        <div className="notice" style={{ background: "var(--danger-bg)", borderColor: "var(--danger-border)", color: "var(--danger)" }}>
          Facebook connection failed{reason ? ` — ${reason}` : ""}. Please try Connect again.
        </div>
      )}

      <div className="integration-grid">
        <IntegrationCard
          brand="shopify"
          title="Shopify"
          icon={<ShopifyIcon size={26} />}
          connected={status ? status.connected : null}
          description="Turn order confirmations, shipping updates and abandoned-checkout reminders into automated WhatsApp messages."
        >
          {!status?.configured && (
            <p className="integration-warning">Backend missing SHOPIFY_API_KEY — set it in the API .env first.</p>
          )}
          {status?.connected ? (
            <div className="integration-actions-row">
              <span className="muted small">Connected: <strong>{status.shop}</strong></span>
              <button className="secondary-btn" onClick={disconnect} disabled={busy}>
                {busy && <ButtonSpinner size={13} />}{busy ? "Working…" : "Disconnect"}
              </button>
            </div>
          ) : (
            <form onSubmit={connect} className="integration-form">
              <input value={shop} onChange={(e) => setShop(e.target.value)} placeholder="your-store.myshopify.com" />
              <button type="submit" className="primary-btn" disabled={busy || !shop}>
                {busy && <ButtonSpinner size={13} />}{busy ? "Connecting…" : "Connect"}
              </button>
            </form>
          )}
          {msg && <p className="field-error">{msg}</p>}

          <div className="integration-subhead">
            <span className="small" style={{ fontWeight: 600 }}>Recent Shopify events</span>
            <button className="ghost-btn" style={{ padding: "0.2rem 0.5rem", fontSize: "0.75rem" }} onClick={() => void load()} disabled={busy}>
              {busy && <ButtonSpinner size={12} />}{busy ? "Loading…" : "Refresh"}
            </button>
          </div>
          {events.length === 0 ? (
            <p className="muted small" style={{ margin: 0 }}>
              No webhooks received yet — hit Send test in Shopify, then Refresh.
            </p>
          ) : (
            <div style={{ maxHeight: 240, overflowY: "auto", border: "1px solid var(--bg-subtle)", borderRadius: 10 }}>
              <table style={{ width: "100%", fontSize: 12.5, borderCollapse: "collapse" }}>
                <thead style={{ position: "sticky", top: 0, background: "var(--bg-subtle)" }}>
                  <tr style={{ textAlign: "left", color: "var(--text-muted)" }}>
                    <th style={{ padding: 8 }}>Time</th>
                    <th style={{ padding: 8 }}>Topic</th>
                    <th style={{ padding: 8 }}>Status</th>
                    <th style={{ padding: 8 }}>Detail</th>
                  </tr>
                </thead>
                <tbody>
                  {events.map((e) => {
                    const ok = e.processingStatus === "PROCESSED";
                    return (
                      <tr key={e.externalEventId} style={{ borderTop: "1px solid var(--bg-subtle)" }}>
                        <td style={{ padding: 8, whiteSpace: "nowrap" }}>{new Date(e.receivedAt).toLocaleString()}</td>
                        <td style={{ padding: 8 }}><code>{e.eventType.replace("shopify:", "")}</code></td>
                        <td style={{ padding: 8 }}><span style={pill(ok)}>{e.processingStatus}</span></td>
                        <td style={{ padding: 8, color: "var(--text-muted)", maxWidth: 280, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={e.errorMessage ?? e.externalEventId}>{e.errorMessage ?? e.externalEventId}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </IntegrationCard>

        <GoogleBusinessCard />
        <InstagramCard />
        <FacebookCard />
      </div>
    </div>
  );
}

function GoogleBusinessCard() {
  const [status, setStatus] = useState<GoogleBusinessStatus | null>(null);
  const [locations, setLocations] = useState<GoogleBusinessLocation[]>([]);
  const [busy, setBusy] = useState<"connect" | "disconnect" | "sync" | null>(null);
  const [msg, setMsg] = useState("");

  async function load() {
    try {
      const s = await api<GoogleBusinessStatus>("/api/v1/integrations/google/status");
      setStatus(s ?? null);
      if (s?.connected) {
        try {
          const l = await api<{ locations: GoogleBusinessLocation[] }>("/api/v1/integrations/google/locations");
          setLocations(l.locations ?? []);
        } catch { /* locations optional */ }
      } else {
        setLocations([]);
      }
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Could not reach API — please log in again");
    }
  }
  useEffect(() => { void load(); }, []);

  async function connect() {
    setBusy("connect"); setMsg("");
    try {
      const data = await api<{ authUrl: string }>("/api/v1/integrations/google/connect", { method: "POST" });
      window.location.href = data.authUrl;
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Connect failed");
      setBusy(null);
    }
  }

  async function sync() {
    setBusy("sync"); setMsg("");
    try {
      const r = await api<{ accounts: number; locations: number }>("/api/v1/integrations/google/sync", { method: "POST" });
      setMsg(`Synced ${r.locations} location${r.locations === 1 ? "" : "s"} from ${r.accounts} account${r.accounts === 1 ? "" : "s"} ✓`);
      await load();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Sync failed");
    } finally {
      setBusy(null);
    }
  }

  async function disconnect() {
    setBusy("disconnect");
    try { await api("/api/v1/integrations/google/disconnect", { method: "DELETE" }); } catch { /* ignore */ }
    setBusy(null);
    void load();
  }

  const activeLocations = locations.filter((l) => l.status === "ACTIVE");
  const connected = !!status?.connected;

  return (
    <IntegrationCard
      brand="google"
      title="Google Business Profile"
      icon={<GoogleIcon size={26} />}
      connected={status ? connected : null}
      description="Link your Business Profile to manage locations, reply to Google reviews and publish photos from one place."
    >
      {status && !status.configured && (
        <p className="integration-warning">Backend missing GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET — set them in the API .env first.</p>
      )}
      {connected ? (
        <>
          <p className="muted small" style={{ margin: 0 }}>
            Connected as <strong>{status?.googleEmail ?? "Google account"}</strong>
            {" · "}{activeLocations.length} active location{activeLocations.length === 1 ? "" : "s"}
            {status?.lastSyncedAt ? ` · last synced ${new Date(status.lastSyncedAt).toLocaleString()}` : ""}
          </p>
          {activeLocations.length > 0 ? (
            <div className="integration-chips">
              {activeLocations.map((l) => (
                <span key={l.locationName} className="integration-chip">{l.title}</span>
              ))}
            </div>
          ) : (
            <p className="muted small" style={{ margin: 0 }}>
              No locations yet — click Sync locations (your Google account must manage a verified profile).
            </p>
          )}
          <div className="integration-actions-row">
            <button className="secondary-btn" onClick={() => void sync()} disabled={!!busy}>
              {busy === "sync" && <ButtonSpinner size={13} />}{busy === "sync" ? "Syncing…" : "Sync locations"}
            </button>
            <Link to="/reviews" className="secondary-btn">Reviews</Link>
            <Link to="/photos" className="secondary-btn">Photos</Link>
            <button className="secondary-btn" onClick={() => void disconnect()} disabled={!!busy}>
              {busy === "disconnect" && <ButtonSpinner size={13} />}{busy === "disconnect" ? "Working…" : "Disconnect"}
            </button>
          </div>
        </>
      ) : (
        <div>
          <button className="primary-btn" onClick={() => void connect()} disabled={!!busy || !status?.configured}>
            {busy === "connect" && <ButtonSpinner size={13} />}{busy === "connect" ? "Redirecting…" : "Connect Google Business Profile"}
          </button>
        </div>
      )}
      {msg && <p className="muted small" style={{ margin: 0 }}>{msg}</p>}
    </IntegrationCard>
  );
}

function InstagramCard() {
  const [status, setStatus] = useState<InstagramStatus | null>(null);
  const [busy, setBusy] = useState<"connect" | "disconnect" | "resubscribe" | null>(null);
  const [msg, setMsg] = useState("");

  async function load() {
    try {
      setStatus(await api<InstagramStatus>("/api/v1/integrations/instagram/status"));
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Could not reach API — please log in again");
    }
  }
  useEffect(() => { void load(); }, []);

  async function connect() {
    setBusy("connect"); setMsg("");
    try {
      const data = await api<{ loginUrl: string }>("/api/v1/integrations/instagram/connect", { method: "POST" });
      window.location.href = data.loginUrl;
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Connect failed");
      setBusy(null);
    }
  }

  async function disconnect() {
    setBusy("disconnect");
    try { await api("/api/v1/integrations/instagram/disconnect", { method: "DELETE" }); } catch { /* ignore */ }
    setBusy(null);
    void load();
  }

  async function resubscribe() {
    setBusy("resubscribe"); setMsg("");
    try {
      const r = await api<{ accounts: number; subscribed: number }>("/api/v1/integrations/instagram/resubscribe", { method: "POST" });
      setMsg(
        r.subscribed === r.accounts
          ? `Webhooks re-subscribed for all ${r.accounts} account${r.accounts === 1 ? "" : "s"} — DMs and comments are enabled ✓`
          : `Subscribed ${r.subscribed} of ${r.accounts} account${r.accounts === 1 ? "" : "s"} — DM-only fallback used where comments permission is missing.`,
      );
      await load();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Resubscribe failed");
    } finally {
      setBusy(null);
    }
  }

  const connected = !!status?.connected;
  const accounts = status?.accounts ?? [];

  return (
    <IntegrationCard
      brand="instagram"
      title="Instagram"
      icon={<InstagramIcon size={24} />}
      connected={status ? connected : null}
      description="Connect Instagram business accounts through Meta. DMs land in the Instagram Inbox and post comments in Instagram Comments."
    >
      {status && !status.configured && (
        <p className="integration-warning">
          Backend missing META_APP_ID / META_APP_SECRET / INSTAGRAM_CONFIG_ID — set them in the API .env first.
        </p>
      )}
      {connected ? (
        <>
          <p className="muted small" style={{ margin: 0 }}>
            {accounts.length} Instagram account{accounts.length === 1 ? "" : "s"} connected
            {status?.tokenExpiresAt ? ` · token expires ${new Date(status.tokenExpiresAt).toLocaleDateString()}` : ""}
          </p>
          {accounts.length > 0 && (
            <div className="integration-chips">
              {accounts.map((a) => (
                <span
                  key={a.igUserId}
                  className="integration-chip"
                  title={a.subscribed ? "Webhooks subscribed" : "Webhook subscription pending — reconnect"}
                >
                  {a.username ? `@${a.username}` : a.name ?? a.igUserId}
                  {a.subscribed === false ? " ⚠" : ""}
                </span>
              ))}
            </div>
          )}
          <div className="integration-actions-row">
            <Link to="/instagram" className="secondary-btn">Open Inbox</Link>
            <Link to="/comments" className="secondary-btn">Comments</Link>
            <button className="secondary-btn" onClick={() => void resubscribe()} disabled={!!busy} title="Re-apply webhook subscriptions (DMs + comments)">
              {busy === "resubscribe" && <ButtonSpinner size={13} />}{busy === "resubscribe" ? "Subscribing…" : "Resubscribe"}
            </button>
            <button className="secondary-btn" onClick={() => void connect()} disabled={!!busy}>
              {busy === "connect" && <ButtonSpinner size={13} />}{busy === "connect" ? "Redirecting…" : "Reconnect"}
            </button>
            <button className="secondary-btn" onClick={() => void disconnect()} disabled={!!busy}>
              {busy === "disconnect" && <ButtonSpinner size={13} />}{busy === "disconnect" ? "Working…" : "Disconnect"}
            </button>
          </div>
        </>
      ) : (
        <div>
          <button className="primary-btn" onClick={() => void connect()} disabled={!!busy || !status?.configured}>
            {busy === "connect" && <ButtonSpinner size={13} />}{busy === "connect" ? "Redirecting…" : "Connect Instagram"}
          </button>
        </div>
      )}
      {msg && <p className="muted small" style={{ margin: 0 }}>{msg}</p>}
    </IntegrationCard>
  );
}

function FacebookCard() {
  const [status, setStatus] = useState<FacebookStatus | null>(null);
  const [busy, setBusy] = useState<"connect" | "disconnect" | "resubscribe" | null>(null);
  const [msg, setMsg] = useState("");

  async function load() {
    try {
      setStatus(await api<FacebookStatus>("/api/v1/integrations/facebook/status"));
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Could not reach API — please log in again");
    }
  }
  useEffect(() => { void load(); }, []);

  async function connect() {
    setBusy("connect"); setMsg("");
    try {
      const data = await api<{ loginUrl: string }>("/api/v1/integrations/facebook/connect", { method: "POST" });
      window.location.href = data.loginUrl;
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Connect failed");
      setBusy(null);
    }
  }

  async function disconnect() {
    setBusy("disconnect");
    try { await api("/api/v1/integrations/facebook/disconnect", { method: "DELETE" }); } catch { /* ignore */ }
    setBusy(null);
    void load();
  }

  async function resubscribe() {
    setBusy("resubscribe"); setMsg("");
    try {
      const r = await api<{ pages: number; subscribed: number }>("/api/v1/integrations/facebook/resubscribe", { method: "POST" });
      setMsg(
        r.subscribed === r.pages
          ? `Webhooks re-subscribed for all ${r.pages} Page${r.pages === 1 ? "" : "s"} — DMs and comments are enabled ✓`
          : `Subscribed ${r.subscribed} of ${r.pages} Page${r.pages === 1 ? "" : "s"} — messaging-only fallback used where comments permission is missing.`,
      );
      await load();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : "Resubscribe failed");
    } finally {
      setBusy(null);
    }
  }

  const connected = !!status?.connected;
  const pages = status?.pages ?? [];

  return (
    <IntegrationCard
      brand="facebook"
      title="Facebook Pages"
      icon={<FacebookIcon size={24} />}
      connected={status ? connected : null}
      description="Connect Facebook Pages through Meta. Messenger DMs land in the Facebook Inbox and Page post comments in Facebook Comments."
    >
      {status && !status.configured && (
        <p className="integration-warning">
          Backend missing META_APP_ID / META_APP_SECRET / FACEBOOK_CONFIG_ID — set them in the API .env first.
        </p>
      )}
      {connected ? (
        <>
          <p className="muted small" style={{ margin: 0 }}>
            {pages.length} Page{pages.length === 1 ? "" : "s"} connected
            {status?.tokenExpiresAt ? ` · token expires ${new Date(status.tokenExpiresAt).toLocaleDateString()}` : ""}
          </p>
          {pages.length > 0 && (
            <div className="integration-chips">
              {pages.map((p) => (
                <span
                  key={p.pageId}
                  className="integration-chip"
                  title={p.subscribed ? "Page webhooks subscribed" : "Webhook subscription pending — reconnect"}
                >
                  {p.name ?? p.pageId}
                  {p.subscribed === false ? " ⚠" : ""}
                </span>
              ))}
            </div>
          )}
          <div className="integration-actions-row">
            <Link to="/facebook" className="secondary-btn">Open Inbox</Link>
            <Link to="/facebook/comments" className="secondary-btn">Comments</Link>
            <button className="secondary-btn" onClick={() => void resubscribe()} disabled={!!busy} title="Re-apply Page webhook subscriptions (DMs + feed)">
              {busy === "resubscribe" && <ButtonSpinner size={13} />}{busy === "resubscribe" ? "Subscribing…" : "Resubscribe"}
            </button>
            <button className="secondary-btn" onClick={() => void connect()} disabled={!!busy}>
              {busy === "connect" && <ButtonSpinner size={13} />}{busy === "connect" ? "Redirecting…" : "Reconnect"}
            </button>
            <button className="secondary-btn" onClick={() => void disconnect()} disabled={!!busy}>
              {busy === "disconnect" && <ButtonSpinner size={13} />}{busy === "disconnect" ? "Working…" : "Disconnect"}
            </button>
          </div>
        </>
      ) : (
        <div>
          <button className="primary-btn" onClick={() => void connect()} disabled={!!busy || !status?.configured}>
            {busy === "connect" && <ButtonSpinner size={13} />}{busy === "connect" ? "Redirecting…" : "Connect Facebook Pages"}
          </button>
        </div>
      )}
      {msg && <p className="muted small" style={{ margin: 0 }}>{msg}</p>}
    </IntegrationCard>
  );
}
