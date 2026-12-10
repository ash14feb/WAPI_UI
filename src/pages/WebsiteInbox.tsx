import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Link, NavLink, useSearchParams } from "react-router-dom";
import { api, ApiError } from "../api/client";
import type { WebsiteConversation, WebsiteMessage } from "../api/types";
import { ButtonSpinner, LoadingSpinner } from "../components/Loader";
import { timeAgo } from "../inbox/utils";
import { refreshUnreadCounts } from "../inbox/useUnreadCounts";
import { useRealtime } from "../realtime/useRealtime";
import type { RealtimeEvent } from "../realtime/useRealtime";
import {
  ArrowLeft,
  Globe,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  User,
} from "lucide-react";

const POLL_MS = 4000;

function visitorLabel(c: WebsiteConversation): string {
  return `Visitor #${c.visitorId.slice(-4).toUpperCase()}`;
}

function pageHost(url: string | null): string | null {
  if (!url) return null;
  try {
    return new URL(url).hostname;
  } catch {
    return null;
  }
}

export function WebsiteInboxPage() {
  const [searchParams] = useSearchParams();
  const conversationId = searchParams.get("c") ?? undefined;
  const basePath = "/inbox?platform=website";
  const [conversations, setConversations] = useState<WebsiteConversation[]>([]);
  const [selected, setSelected] = useState<WebsiteConversation | null>(null);
  const [messages, setMessages] = useState<WebsiteMessage[]>([]);
  const [search, setSearch] = useState("");
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(true);
  const [threadLoading, setThreadLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [aiState, setAiState] = useState<{ aiEnabled: boolean | null } | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const activeIdRef = useRef(conversationId);
  activeIdRef.current = conversationId;

  const loadConversations = useCallback(async () => {
    try {
      const data = await api<{ items: WebsiteConversation[] }>("/api/v1/website/conversations");
      setConversations(data.items ?? []);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load website chats");
    } finally {
      setLoading(false);
    }
  }, []);

  const markRead = useCallback((id: string) => {
    setConversations((prev) => prev.map((c) => (c.id === id ? { ...c, unreadCount: 0 } : c)));
    void api(`/api/v1/website/conversations/${id}/read`, { method: "POST" })
      .then(() => refreshUnreadCounts())
      .catch(() => undefined);
  }, []);

  const loadThread = useCallback(
    async (id: string, silent = false) => {
      if (!silent) setThreadLoading(true);
      try {
        const data = await api<{ conversation: WebsiteConversation; messages: WebsiteMessage[] }>(
          `/api/v1/website/conversations/${id}`,
        );
        if (activeIdRef.current !== id) return;
        setSelected(data.conversation);
        setMessages(data.messages ?? []);
        if (!silent) setError(null);
        if (data.conversation.unreadCount > 0) markRead(id);
      } catch (err) {
        if (!silent) setError(err instanceof ApiError ? err.message : "Failed to load the conversation");
      } finally {
        if (!silent) setThreadLoading(false);
      }
    },
    [markRead],
  );

  useEffect(() => {
    void loadConversations();
  }, [loadConversations]);

  useEffect(() => {
    const timer = setInterval(() => void loadConversations(), POLL_MS);
    return () => clearInterval(timer);
  }, [loadConversations]);

  useEffect(() => {
    if (!conversationId) {
      setSelected(null);
      setMessages([]);
      setAiState(null);
      return;
    }
    void loadThread(conversationId);
    const timer = setInterval(() => void loadThread(conversationId, true), POLL_MS);
    return () => clearInterval(timer);
  }, [conversationId, loadThread]);

  useEffect(() => {
    if (!conversationId) return;
    let cancelled = false;
    setAiState(null);
    void api<{ aiEnabled: boolean | null }>(`/api/v1/ai/website/conversations/${conversationId}/state`)
      .then((state) => {
        if (!cancelled) setAiState(state);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [conversationId]);

  const onRealtime = useCallback(
    (event: RealtimeEvent) => {
      if (event.type === "message.created" || event.type === "message.updated") {
        void loadConversations();
        if (event.conversationId === activeIdRef.current) void loadThread(event.conversationId, true);
      }
    },
    [loadConversations, loadThread],
  );
  useRealtime(onRealtime);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  async function toggleAi() {
    if (!conversationId || aiBusy || !aiState) return;
    const resume = aiState.aiEnabled === false;
    setAiBusy(true);
    try {
      const saved = await api<{ aiEnabled: boolean | null }>(
        `/api/v1/ai/website/conversations/${conversationId}/state`,
        { method: "PUT", body: JSON.stringify({ aiEnabled: resume }) },
      );
      setAiState({ aiEnabled: saved.aiEnabled ?? resume });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not update AI for this chat");
    } finally {
      setAiBusy(false);
    }
  }

  async function onSend(e: FormEvent) {
    e.preventDefault();
    if (!conversationId || !text.trim() || sending) return;
    const outgoing = text.trim();
    setSending(true);
    setError(null);
    try {
      const data = await api<{ message: WebsiteMessage }>(
        `/api/v1/website/conversations/${conversationId}/messages`,
        { method: "POST", body: JSON.stringify({ text: outgoing }) },
      );
      setMessages((prev) => [...prev, data.message]);
      setText("");
      const now = new Date().toISOString();
      setConversations((prev) =>
        prev.map((c) =>
          c.id === conversationId ? { ...c, lastMessageText: outgoing, lastMessageAt: now } : c,
        ),
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to send message");
    } finally {
      setSending(false);
    }
  }

  const term = search.trim().toLowerCase();
  const filtered = term
    ? conversations.filter((c) =>
        [visitorLabel(c), c.channel.name, pageHost(c.pageUrl)].some((v) =>
          v?.toLowerCase().includes(term),
        ),
      )
    : conversations;
  const selectedName = selected ? visitorLabel(selected) : "…";

  return (
    <div className="inbox-layout">
      <aside className={`conv-panel ${conversationId ? "sidebar-hidden-mobile" : ""}`}>
        <div className="conv-panel-header">
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <Globe size={20} color="var(--brand-teal)" />
            <strong>Website Chats</strong>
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
            onClick={() => void loadConversations()}
            className="ghost-btn"
            title="Refresh conversations"
            style={{ padding: "0.3rem 0.5rem" }}
          >
            <RefreshCw size={14} />
          </button>
        </div>

        <div className="search-box">
          <div className="search-box-inner">
            <Search size={15} className="search-box-icon" />
            <input
              type="search"
              placeholder="Search website chats…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
        </div>

        {error && (
          <div className="error" style={{ margin: "0.5rem" }}>
            {error}
          </div>
        )}

        {loading ? (
          <div className="center muted" style={{ padding: "2.5rem 1rem", flexDirection: "column", gap: "0.6rem" }}>
            <LoadingSpinner size={22} color="var(--brand-teal)" />
            <span style={{ fontSize: "0.8125rem", color: "var(--text-muted)", fontWeight: 500 }}>
              Loading conversations…
            </span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="center muted" style={{ flexDirection: "column", gap: "0.5rem", padding: "3rem 1.5rem", textAlign: "center" }}>
            <Globe size={32} color="var(--border)" />
            <span style={{ fontWeight: 600, color: "var(--text-muted)" }}>
              {conversations.length === 0 ? "No website chats yet" : "No matches"}
            </span>
            {conversations.length === 0 && (
              <>
                <span className="tiny">
                  Add the chat widget to your site in Settings → Website. Visitor messages will appear here.
                </span>
                <Link to="/settings?tab=website" style={{ fontSize: "0.8125rem", fontWeight: 600, color: "var(--brand-teal)" }}>
                  Set up the website widget →
                </Link>
              </>
            )}
          </div>
        ) : (
          <ul className="conv-list">
            {filtered.map((c) => {
              const name = visitorLabel(c);
              const host = pageHost(c.pageUrl);
              return (
                <li key={c.id}>
                  <NavLink
                    to={`${basePath}&c=${c.id}`}
                    className={`conv-item${conversationId === c.id ? " active" : ""}`}
                  >
                    <div
                      className="conv-avatar"
                      style={{ background: "var(--accent-light)", color: "var(--brand-teal)" }}
                    >
                      <User size={18} />
                    </div>
                    <div className="conv-content">
                      <div className="conv-top">
                        <span className="conv-name">{name}</span>
                        <span className="conv-time">{timeAgo(c.lastMessageAt)}</span>
                      </div>
                      <div className="tiny" style={{ color: "var(--brand-teal)", fontWeight: 700, marginTop: "0.1rem" }}>
                        via {c.channel.name}
                        {host ? ` · ${host}` : ""}
                      </div>
                      <div className="conv-bottom">
                        <span className="conv-preview ellipsis">
                          <span className="ellipsis">{c.lastMessageText || "No messages yet"}</span>
                        </span>
                        {c.unreadCount > 0 && <span className="unread-badge">{c.unreadCount}</span>}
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
        {!conversationId ? (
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
              <Globe size={32} />
            </div>
            <div style={{ textAlign: "center" }}>
              <h3 style={{ fontSize: "1.25rem", color: "var(--text)", marginBottom: "0.25rem" }}>Website Inbox</h3>
              <p className="muted small" style={{ maxWidth: 360, margin: "0 auto" }}>
                Visitors chatting through the widget on your brand site land here. Reply directly, or let
                the AI agent answer when the Website channel is enabled.
              </p>
            </div>
          </div>
        ) : (
          <div className="conv-detail">
            <header className="detail-header">
              <div className="detail-header-contact">
                <Link to={basePath} className="back-link" style={{ marginRight: "0.25rem", color: "var(--text-muted)" }}>
                  <ArrowLeft size={20} />
                </Link>
                <div className="detail-header-avatar">
                  <User size={20} />
                </div>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
                    <strong style={{ fontSize: "1rem", color: "var(--text)" }}>{selectedName}</strong>
                  </div>
                  <div className="muted tiny">
                    {selected ? `via ${selected.channel.name}` : "…"}
                    {selected && pageHost(selected.pageUrl) ? ` · ${pageHost(selected.pageUrl)}` : ""}
                  </div>
                </div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexShrink: 0 }}>
                {aiState && (
                  <button
                    type="button"
                    className="ghost-btn"
                    onClick={() => void toggleAi()}
                    disabled={aiBusy}
                    title={aiState.aiEnabled === false ? "Resume AI replies in this chat" : "Pause AI replies in this chat"}
                    style={aiState.aiEnabled === false ? { color: "var(--danger)" } : { color: "var(--brand-teal)" }}
                  >
                    <Sparkles size={15} />
                    <span>{aiState.aiEnabled === false ? "AI paused" : "AI on"}</span>
                  </button>
                )}
                <button className="ghost-btn" onClick={() => conversationId && void loadThread(conversationId)} title="Refresh messages">
                  <RefreshCw size={15} />
                  <span>Refresh</span>
                </button>
              </div>
            </header>

            {error && <div className="error" style={{ margin: "0.5rem 1rem" }}>{error}</div>}

            <div className="msg-list">
              <div style={{ textAlign: "center", margin: "0.75rem 0", userSelect: "none" }}>
                <span
                  style={{
                    background: "var(--panel)",
                    color: "var(--text-muted)",
                    fontSize: "0.6875rem",
                    fontWeight: 600,
                    padding: "0.3rem 0.75rem",
                    borderRadius: 8,
                    boxShadow: "0 1px 2px rgba(0,0,0,0.06)",
                    textTransform: "uppercase",
                    letterSpacing: "0.04em",
                  }}
                >
                  Website widget · {selected?.channel.name ?? "site"}
                </span>
              </div>

              {threadLoading && messages.length === 0 ? (
                <div className="center muted" style={{ padding: "2rem" }}>
                  <LoadingSpinner size={20} color="var(--brand-teal)" />
                </div>
              ) : (
                messages.map((m) => (
                  <div key={m.id} className={`bubble ${m.direction === "OUTBOUND" ? "out" : "in"}`}>
                    <div className="bubble-text">{m.textContent ?? `[${m.messageType.toLowerCase()}]`}</div>
                    <div className="bubble-meta" title={new Date(m.createdAt).toLocaleString()}>
                      {m.direction === "OUTBOUND" && (
                        <span style={{ fontWeight: 600 }}>{m.messageType === "AI" ? "AI · " : "Sent · "}</span>
                      )}
                      <span>{timeAgo(m.createdAt)}</span>
                    </div>
                  </div>
                ))
              )}
              <div ref={bottomRef} />
            </div>

            <form className="composer" onSubmit={onSend}>
              <input
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder="Reply to this website visitor…"
                maxLength={2000}
                disabled={sending}
              />
              <button type="submit" disabled={!text.trim() || sending} title="Send message">
                {sending ? <ButtonSpinner /> : <Send size={16} />}
              </button>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}
