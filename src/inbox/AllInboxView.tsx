import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { api, ApiError, asArray } from "../api/client";
import type { Conversation, FacebookConversation, InstagramConversation } from "../api/types";
import { LoadingSpinner } from "../components/Loader";
import { timeAgo } from "./utils";
import {
  FacebookIcon,
  InstagramIcon,
  WhatsAppIcon,
} from "../components/BrandIcons";
import { LayoutGrid, Search, User } from "lucide-react";

const POLL_MS = 10000;

interface Row {
  key: string;
  platform: "whatsapp" | "instagram" | "facebook";
  name: string;
  preview: string;
  at: string | null;
  unread: number;
  href: string;
  via: string | null;
}

function waName(c: Conversation): string {
  return c.contact.name || c.contact.profileName || c.contact.phone;
}

function igName(c: InstagramConversation): string {
  if (c.name) return c.name;
  if (c.username) return `@${c.username}`;
  return c.igUserId;
}

function fbName(c: FacebookConversation): string {
  if (c.name) return c.name;
  const full = [c.firstName, c.lastName].filter(Boolean).join(" ");
  return full || `Messenger user •••${c.psid.slice(-4)}`;
}

function PlatformBadge({ platform }: { platform: Row["platform"] }) {
  if (platform === "whatsapp") {
    return (
      <span className="platform-dot dot-whatsapp" title="WhatsApp">
        <WhatsAppIcon size={13} />
      </span>
    );
  }
  if (platform === "instagram") {
    return (
      <span className="platform-dot dot-instagram" title="Instagram">
        <InstagramIcon size={13} />
      </span>
    );
  }
  return (
    <span className="platform-dot dot-facebook" title="Facebook">
      <FacebookIcon size={12} />
    </span>
  );
}

export function AllInboxView() {
  const [rows, setRows] = useState<Row[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [wa, ig, fb] = await Promise.all([
        api<Conversation[] | { items: Conversation[] }>("/api/v1/conversations").catch(() => []),
        api<{ items: InstagramConversation[] }>("/api/v1/integrations/instagram/conversations").catch(() => ({ items: [] })),
        api<{ items: FacebookConversation[] }>("/api/v1/integrations/facebook/conversations").catch(() => ({ items: [] })),
      ]);

      const merged: Row[] = [
        ...asArray<Conversation>(wa).map((c) => ({
          key: `wa-${c.id}`,
          platform: "whatsapp" as const,
          name: waName(c),
          preview:
            c.lastMessage?.textContent ??
            (c.lastMessage ? `[${c.lastMessage.messageType.toLowerCase()}]` : "No messages yet"),
          at: c.lastMessageAt,
          unread: c.unreadCount,
          href: `/inbox/${c.id}`,
          via: c.whatsappAccount?.businessName || c.whatsappAccount?.displayPhoneNumber || null,
        })),
        ...(ig.items ?? []).map((c) => ({
          key: `ig-${c.id}`,
          platform: "instagram" as const,
          name: igName(c),
          preview: c.lastMessageText || "No messages yet",
          at: c.lastMessageAt,
          unread: c.unreadCount,
          href: `/inbox?platform=instagram&c=${c.id}`,
          via: c.account.username ? `@${c.account.username}` : c.account.name,
        })),
        ...(fb.items ?? []).map((c) => ({
          key: `fb-${c.id}`,
          platform: "facebook" as const,
          name: fbName(c),
          preview: c.lastMessageText || "No messages yet",
          at: c.lastMessageAt,
          unread: c.unreadCount,
          href: `/inbox?platform=facebook&c=${c.id}`,
          via: c.page.name ?? c.page.pageId,
        })),
      ];

      merged.sort((a, b) => new Date(b.at ?? 0).getTime() - new Date(a.at ?? 0).getTime());
      setRows(merged);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load the unified inbox");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const timer = setInterval(() => void load(true), POLL_MS);
    return () => clearInterval(timer);
  }, [load]);

  const term = search.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      term
        ? rows.filter(
            (r) =>
              r.name.toLowerCase().includes(term) || r.preview.toLowerCase().includes(term),
          )
        : rows,
    [rows, term],
  );

  return (
    <div className="inbox-layout">
      <aside className="conv-panel">
        <div className="conv-panel-header">
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <LayoutGrid size={20} color="var(--brand-teal)" />
            <strong>All Conversations</strong>
            <span
              style={{
                fontSize: "0.75rem",
                background: "var(--border)",
                color: "var(--text-muted)",
                fontWeight: 700,
                padding: "0.15rem 0.45rem",
                borderRadius: "9999px",
              }}
            >
              {rows.length}
            </span>
          </div>
        </div>

        <div className="search-box">
          <div className="search-box-inner">
            <Search size={15} className="search-box-icon" />
            <input
              type="search"
              placeholder="Search across all channels…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {error && <div className="error" style={{ margin: "0.5rem" }}>{error}</div>}

        {loading ? (
          <div className="center muted" style={{ padding: "2.5rem 1rem", flexDirection: "column", gap: "0.6rem" }}>
            <LoadingSpinner size={22} color="var(--brand-teal)" />
            <span style={{ fontSize: "0.8125rem", color: "var(--text-muted)", fontWeight: 500 }}>
              Merging conversations…
            </span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="center muted" style={{ flexDirection: "column", gap: "0.5rem", padding: "3rem 1.5rem", textAlign: "center" }}>
            <LayoutGrid size={32} color="var(--border)" />
            <span style={{ fontWeight: 600, color: "var(--text-muted)" }}>
              {rows.length === 0 ? "No conversations yet" : "No matches"}
            </span>
          </div>
        ) : (
          <ul className="conv-list">
            {filtered.map((r) => (
              <li key={r.key}>
                <Link to={r.href} className="conv-item">
                  <div className="conv-avatar" style={{ position: "relative", background: "var(--accent-light)", color: "var(--brand-teal)" }}>
                    {r.name.replace("@", "").charAt(0).toUpperCase() || <User size={18} />}
                    <span style={{ position: "absolute", bottom: -2, right: -2 }}>
                      <PlatformBadge platform={r.platform} />
                    </span>
                  </div>
                  <div className="conv-content">
                    <div className="conv-top">
                      <span className="conv-name">{r.name}</span>
                      <span className="conv-time">{timeAgo(r.at)}</span>
                    </div>
                    {r.via && (
                      <div className="tiny" style={{ color: "var(--brand-teal)", fontWeight: 700, marginTop: "0.1rem" }}>
                        via {r.via}
                      </div>
                    )}
                    <div className="conv-bottom">
                      <span className="conv-preview ellipsis">
                        <span className="ellipsis">{r.preview}</span>
                      </span>
                      {r.unread > 0 && <span className="unread-badge">{r.unread}</span>}
                    </div>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </aside>

      <main className="detail">
        <div className="center muted" style={{ height: "100%", flexDirection: "column", gap: "1rem", background: "var(--bg)" }}>
          <div
            style={{
              width: 64,
              height: 64,
              borderRadius: 20,
              background: "var(--accent-light)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              color: "var(--brand-teal)",
            }}
          >
            <LayoutGrid size={32} />
          </div>
          <div style={{ textAlign: "center" }}>
            <h3 style={{ fontSize: "1.25rem", color: "var(--text)", marginBottom: "0.25rem" }}>Unified Inbox</h3>
            <p className="muted small" style={{ maxWidth: 360, margin: "0 auto" }}>
              WhatsApp, Instagram and Facebook conversations in one timeline. Pick a chat to open
              its native inbox.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
