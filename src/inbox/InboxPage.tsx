import { useCallback, useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useParams } from "react-router-dom";
import { api, ApiError, asArray } from "../api/client";
import type { Conversation } from "../api/types";
import { useRealtime } from "../realtime/useRealtime";
import type { RealtimeEvent } from "../realtime/useRealtime";
import { LoadingSpinner } from "../components/Loader";
import { InboxTabs, useInboxPlatform } from "../components/InboxTabs";
import { InstagramInboxPage } from "../pages/InstagramInbox";
import { FacebookInboxPage } from "../pages/FacebookInbox";
import { WebsiteInboxPage } from "../pages/WebsiteInbox";
import { InstagramCommentsPage } from "../pages/InstagramComments";
import { FacebookCommentsPage } from "../pages/FacebookComments";
import { AllInboxView } from "./AllInboxView";
import { isUnread, markSeen, timeAgo } from "./utils";
import {
  Search,
  MessageSquare,
  Check,
  CheckCheck,
  Filter,
  User,
} from "lucide-react";

function displayName(c: Conversation): string {
  return c.contact.name || c.contact.profileName || c.contact.phone;
}

function preview(c: Conversation): string {
  if (!c.lastMessage) return "No messages yet";
  return c.lastMessage.textContent ?? `[${c.lastMessage.messageType.toLowerCase()}]`;
}

const AVATAR_COLORS = [
  "var(--info-bg)", "var(--warning-bg)", "var(--success-bg)", "var(--accent-light)", "var(--danger-bg)", "#e6f7f2"
];
const AVATAR_TEXT = [
  "var(--info)", "var(--warning)", "var(--success)", "var(--brand-secondary)", "var(--danger)", "var(--brand-primary)"
];

function getAvatarColors(name: string) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  const idx = Math.abs(hash) % AVATAR_COLORS.length;
  return { bg: AVATAR_COLORS[idx], text: AVATAR_TEXT[idx] };
}

function WhatsAppInboxPage() {
  const { conversationId } = useParams();
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [filterUnread, setFilterUnread] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const activeIdRef = useRef(conversationId);
  activeIdRef.current = conversationId;

  useEffect(() => {
    setLoading(true);
    const t = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  const load = useCallback(async () => {
    try {
      const data = await api<Conversation[] | { items: Conversation[] }>(
        `/api/v1/conversations${debounced ? `?search=${encodeURIComponent(debounced)}` : ""}`,
      );
      setConversations(asArray(data));
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load conversations");
    } finally {
      setLoading(false);
    }
  }, [debounced]);

  useEffect(() => {
    // Initial load and search changes only; realtime keeps the list fresh after that.
    void load();
  }, [load]);

  const onRealtime = useCallback(
    (e: RealtimeEvent) => {
      if (e.type === "message.created" || e.type === "message.updated") {
        const { conversationId, message } = e;
        setConversations((prev) => {
          const index = prev.findIndex((c) => c.id === conversationId);
          if (index === -1) {
            // A conversation we don't know about yet (new contact): fetch the list.
            void load();
            return prev;
          }
          const current = prev[index];
          const isNewer = !current.lastMessage ||
            new Date(message.createdAt).getTime() >= new Date(current.lastMessage.createdAt).getTime();
          const next: Conversation = {
            ...current,
            lastMessageAt: isNewer ? message.createdAt : current.lastMessageAt,
            lastMessage: isNewer ? message : current.lastMessage,
            unreadCount:
              message.direction === "INBOUND" && isNewer
                ? current.unreadCount + (e.type === "message.created" ? 1 : 0)
                : current.unreadCount,
          };
          // An edited last message (status tick) doesn't change ordering, so
          // updating in place avoids re-sorting and re-rendering the list.
          if (e.type === "message.updated" || index === 0) {
            const copy = [...prev];
            copy[index] = next;
            return copy;
          }
          const copy = prev.filter((_, i) => i !== index);
          return [next, ...copy];
        });
        if (e.type === "message.created" && conversationId === activeIdRef.current) {
          markSeen(conversationId);
        }
        return;
      }
      if (e.type === "conversation.updated") {
        void load();
      }
    },
    [load],
  );
  useRealtime(onRealtime);

  useEffect(() => {
    // Safety net only: realtime handles the common path.
    const t = setInterval(() => void load(), 120000);
    return () => clearInterval(t);
  }, [load]);

  const displayedList = filterUnread
    ? conversations.filter(isUnread)
    : conversations;

  return (
    <div className="inbox-layout">
      <aside className={`conv-panel ${conversationId ? "sidebar-hidden-mobile" : ""}`}>
        <div className="conv-panel-header">
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <MessageSquare size={20} color="var(--brand-teal)" />
            <strong>Chats</strong>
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
              {conversations.length}
            </span>
          </div>

          <button
            onClick={() => setFilterUnread((v) => !v)}
            style={{
              background: filterUnread ? "var(--accent-light)" : "transparent",
              color: filterUnread ? "var(--brand-teal)" : "var(--text-muted)",
              border: filterUnread ? "1px solid var(--brand-teal)" : "1px solid var(--border)",
              borderRadius: "8px",
              padding: "0.3rem 0.6rem",
              fontSize: "0.75rem",
              fontWeight: 600,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: "0.35rem",
            }}
            title="Filter unread chats"
          >
            <Filter size={13} />
            <span>Unread</span>
          </button>
        </div>

        <div className="search-box">
          <div className="search-box-inner">
            <Search size={15} className="search-box-icon" />
            <input
              type="search"
              placeholder="Search or start new chat…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {error && <div className="error" style={{ margin: "0.5rem" }}>{error}</div>}

        {loading ? (
          <div className="center muted" style={{ padding: "2.5rem 1rem", flexDirection: "column", gap: "0.6rem" }}>
            <LoadingSpinner size={22} color="var(--brand-teal)" />
            <span style={{ fontSize: "0.8125rem", color: "var(--text-muted)", fontWeight: 500 }}>Loading conversations…</span>
          </div>
        ) : displayedList.length === 0 ? (
          <div className="center muted" style={{ flexDirection: "column", gap: "0.5rem", padding: "3rem 1.5rem", textAlign: "center" }}>
            <MessageSquare size={32} color="var(--border)" />
            <span style={{ fontWeight: 600, color: "var(--text-muted)" }}>No conversations found</span>
            <span className="tiny">Messages from your WhatsApp Cloud API webhook will appear here automatically.</span>
          </div>
        ) : (
          <ul className="conv-list">
            {displayedList.map((c) => {
              const name = displayName(c);
              const unread = isUnread(c);
              const { bg, text } = getAvatarColors(name);
              const initial = name.charAt(0).toUpperCase();

              return (
                <li key={c.id}>
                  <NavLink
                    to={`/inbox/${c.id}`}
                    className={({ isActive }) => `conv-item${isActive ? " active" : ""}`}
                    onClick={() => markSeen(c.id)}
                  >
                    <div
                      className="conv-avatar"
                      style={{ background: bg, color: text }}
                    >
                      {initial || <User size={18} />}
                    </div>

                    <div className="conv-content">
                      <div className="conv-top">
                        <span className="conv-name">{name}</span>
                        <span className="conv-time">{timeAgo(c.lastMessageAt)}</span>
                      </div>
                      {c.whatsappAccount && (
                        <div className="tiny" style={{ color: "var(--brand-teal)", fontWeight: 700, marginTop: "0.1rem" }} title={`Via ${c.whatsappAccount.businessName ?? ""} ${c.whatsappAccount.displayPhoneNumber ?? ""}`}>
                          via {c.whatsappAccount.businessName || c.whatsappAccount.displayPhoneNumber || "number"}
                        </div>
                      )}

                      <div className="conv-bottom">
                        <span className="conv-preview ellipsis" style={{ display: "flex", alignItems: "center", gap: "0.3rem" }}>
                          {c.lastMessage?.direction === "OUTBOUND" && (
                            c.lastMessage.status === "READ" ? (
                              <CheckCheck size={14} color="var(--info)" style={{ flexShrink: 0 }} />
                            ) : c.lastMessage.status === "DELIVERED" ? (
                              <CheckCheck size={14} color="var(--sidebar-text)" style={{ flexShrink: 0 }} />
                            ) : (
                              <Check size={14} color="var(--sidebar-text)" style={{ flexShrink: 0 }} />
                            )
                          )}
                          <span className="ellipsis">{preview(c)}</span>
                        </span>

                        {unread && (
                          <span className="unread-badge">
                            {c.unreadCount > 0 ? c.unreadCount : "•"}
                          </span>
                        )}
                      </div>
                    </div>
                  </NavLink>
                </li>
              );
            })}
          </ul>
        )}
      </aside>

      <main className={`detail ${conversationId ? "" : "detail-hidden-mobile"}`}>
        <Outlet context={{ onChanged: load }} />
      </main>
    </div>
  );
}

export function InboxPage() {
  const platform = useInboxPlatform();

  return (
    <div className="inbox-shell">
      <InboxTabs />
      <div className="inbox-shell-body">
        {platform === "whatsapp" && <WhatsAppInboxPage />}
        {platform === "instagram" && <InstagramInboxPage embedded />}
        {platform === "facebook" && <FacebookInboxPage embedded />}
        {platform === "website" && <WebsiteInboxPage />}
        {platform === "instagram-comments" && <InstagramCommentsPage embedded />}
        {platform === "facebook-comments" && <FacebookCommentsPage embedded />}
        {platform === "all" && <AllInboxView />}
      </div>
    </div>
  );
}
