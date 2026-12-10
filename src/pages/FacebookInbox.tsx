import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Link, NavLink, useParams, useSearchParams } from "react-router-dom";
import { api, ApiError } from "../api/client";
import type { FacebookConversation, FacebookMessage } from "../api/types";
import { ButtonSpinner, LoadingSpinner } from "../components/Loader";
import { timeAgo } from "../inbox/utils";
import { refreshUnreadCounts } from "../inbox/useUnreadCounts";
import {
  ArrowLeft,
  MessageCircle,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  User,
} from "lucide-react";

const POLL_MS = 5000;

function displayName(c: FacebookConversation): string {
  if (c.name) return c.name;
  const full = [c.firstName, c.lastName].filter(Boolean).join(" ");
  if (full) return full;
  return `Messenger user •••${c.psid.slice(-4)}`;
}

function pageLabel(c: FacebookConversation): string {
  if (c.page.name) return c.page.name;
  return c.page.pageId;
}

export function FacebookInboxPage({ embedded = false }: { embedded?: boolean }) {
  const params = useParams();
  const [searchParams] = useSearchParams();
  const conversationId = embedded ? searchParams.get("c") ?? undefined : params.conversationId;
  const basePath = embedded ? "/inbox?platform=facebook" : "/facebook";
  const conversationHref = (id: string) => (embedded ? `${basePath}&c=${id}` : `/facebook/${id}`);
  const [conversations, setConversations] = useState<FacebookConversation[]>([]);
  const [selected, setSelected] = useState<FacebookConversation | null>(null);
  const [messages, setMessages] = useState<FacebookMessage[]>([]);
  const [search, setSearch] = useState("");
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(true);
  const [threadLoading, setThreadLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [aiState, setAiState] = useState<{ aiEnabled: boolean | null } | null>(null);
  const [aiBusy, setAiBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const bottomRef = useRef<HTMLDivElement>(null);
  const activeIdRef = useRef(conversationId);
  activeIdRef.current = conversationId;

  const loadConversations = useCallback(async () => {
    try {
      const data = await api<{ items: FacebookConversation[] }>(
        "/api/v1/integrations/facebook/conversations",
      );
      setConversations(data.items ?? []);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load Facebook conversations");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadConversations();
  }, [loadConversations, reloadKey]);

  useEffect(() => {
    const timer = setInterval(() => void loadConversations(), POLL_MS);
    return () => clearInterval(timer);
  }, [loadConversations]);

  const markRead = useCallback((id: string) => {
    setConversations((prev) => prev.map((c) => (c.id === id ? { ...c, unreadCount: 0 } : c)));
    void api(`/api/v1/integrations/facebook/conversations/${id}/read`, { method: "POST" })
      .then(() => refreshUnreadCounts())
      .catch(() => undefined);
  }, []);

  const loadThread = useCallback(
    async (id: string, silent = false) => {
      if (!silent) setThreadLoading(true);
      try {
        const data = await api<{ conversation: FacebookConversation; messages: FacebookMessage[] }>(
          `/api/v1/integrations/facebook/conversations/${id}`,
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
    void api<{ aiEnabled: boolean | null }>(
      `/api/v1/ai/facebook/conversations/${conversationId}/state`,
    )
      .then((state) => {
        if (!cancelled) setAiState(state);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [conversationId]);

  async function toggleAi() {
    if (!conversationId || aiBusy || !aiState) return;
    const resume = aiState.aiEnabled === false;
    setAiBusy(true);
    try {
      const saved = await api<{ aiEnabled: boolean | null }>(
        `/api/v1/ai/facebook/conversations/${conversationId}/state`,
        { method: "PUT", body: JSON.stringify({ aiEnabled: resume }) },
      );
      setAiState({ aiEnabled: saved.aiEnabled ?? resume });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not update AI for this chat");
    } finally {
      setAiBusy(false);
    }
  }

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  async function onSend(e: FormEvent) {
    e.preventDefault();
    if (!conversationId || !text.trim() || sending) return;
    const outgoing = text.trim();
    setSending(true);
    setError(null);
    try {
      const data = await api<{ message: FacebookMessage }>(
        `/api/v1/integrations/facebook/conversations/${conversationId}/messages`,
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
        [c.name, c.firstName, c.lastName, c.psid, c.page.name].some((v) =>
          v?.toLowerCase().includes(term),
        ),
      )
    : conversations;
  const selectedName = selected ? displayName(selected) : "…";

  return (
    <div className="inbox-layout">
      <aside className={`conv-panel ${conversationId ? "sidebar-hidden-mobile" : ""}`}>
        <div className="conv-panel-header">
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <MessageCircle size={20} color="var(--brand-teal)" />
            <strong>Facebook DMs</strong>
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
            onClick={() => setReloadKey((k) => k + 1)}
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
              placeholder="Search Facebook chats…"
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
            <MessageCircle size={32} color="var(--border)" />
            <span style={{ fontWeight: 600, color: "var(--text-muted)" }}>
              {conversations.length === 0 ? "No Facebook chats yet" : "No matches"}
            </span>
            {conversations.length === 0 && (
              <>
                <span className="tiny">
                  Connect a Facebook Page to start receiving Messenger DMs here.
                </span>
                <Link to="/integrations" style={{ fontSize: "0.8125rem", fontWeight: 600, color: "var(--brand-teal)" }}>
                  Go to Integrations →
                </Link>
              </>
            )}
          </div>
        ) : (
          <ul className="conv-list">
            {filtered.map((c) => {
              const name = displayName(c);
              const initial = name.replace("@", "").charAt(0).toUpperCase();
              return (
                <li key={c.id}>
                  <NavLink
                    to={conversationHref(c.id)}
                    className={`conv-item${conversationId === c.id ? " active" : ""}`}
                  >
                    <div
                      className="conv-avatar"
                      style={{ background: "var(--accent-light)", color: "var(--brand-teal)" }}
                    >
                      {initial || <User size={18} />}
                    </div>
                    <div className="conv-content">
                      <div className="conv-top">
                        <span className="conv-name">{name}</span>
                        <span className="conv-time">{timeAgo(c.lastMessageAt)}</span>
                      </div>
                      <div
                        className="tiny"
                        style={{ color: "var(--brand-teal)", fontWeight: 700, marginTop: "0.1rem" }}
                        title="Facebook Page receiving this DM"
                      >
                        via {pageLabel(c)}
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
              <MessageCircle size={32} />
            </div>
            <div style={{ textAlign: "center" }}>
              <h3 style={{ fontSize: "1.25rem", color: "var(--text)", marginBottom: "0.25rem" }}>Facebook Inbox</h3>
              <p className="muted small" style={{ maxWidth: 340, margin: "0 auto" }}>
                Select a conversation to reply through the Messenger Send API. This inbox is separate
                from WhatsApp and Instagram.
              </p>
            </div>
          </div>
        ) : (
          <div className="conv-detail">
            <header className="detail-header">
              <div className="detail-header-contact">
                <Link
                  to={basePath}
                  className="back-link"
                  style={{ marginRight: "0.25rem", color: "var(--text-muted)" }}
                >
                  <ArrowLeft size={20} />
                </Link>
                <div className="detail-header-avatar">
                  {selectedName.replace("@", "").charAt(0).toUpperCase()}
                </div>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
                    <strong style={{ fontSize: "1rem", color: "var(--text)" }}>{selectedName}</strong>
                  </div>
                  <div className="muted tiny" style={{ fontFamily: "var(--font-mono)" }}>
                    {selected?.name || selected?.firstName
                      ? `Messenger ·•••${selected.psid.slice(-4)}`
                      : `Messenger user •••${selected?.psid.slice(-4) ?? "…"}`}
                  </div>
                  {selected && (
                    <div className="tiny" style={{ color: "var(--brand-teal)", fontWeight: 700, marginTop: "0.15rem" }}>
                      Replies send from {pageLabel(selected)}
                    </div>
                  )}
                </div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexShrink: 0 }}>
                {aiState && (
                  <button
                    type="button"
                    className="ghost-btn"
                    onClick={() => void toggleAi()}
                    disabled={aiBusy}
                    title={
                      aiState.aiEnabled === false
                        ? "Resume AI replies in this chat"
                        : "Pause AI replies in this chat"
                    }
                    style={
                      aiState.aiEnabled === false
                        ? { color: "var(--danger)" }
                        : { color: "var(--brand-teal)" }
                    }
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
                  Facebook Messenger via Meta
                </span>
              </div>

              {threadLoading && messages.length === 0 ? (
                <div className="center muted" style={{ padding: "2rem" }}>
                  <LoadingSpinner size={20} color="var(--brand-teal)" />
                </div>
              ) : (
                messages.map((m) => (
                  <div key={m.id} className={`bubble ${m.direction === "OUTBOUND" ? "out" : "in"}`}>
                    <div className="bubble-text">
                      {m.textContent ?? `[${m.messageType.toLowerCase()}]`}
                    </div>
                    <div
                      className="bubble-meta"
                      title={m.messageTimestamp ? new Date(m.messageTimestamp).toLocaleString() : m.status}
                    >
                      {m.direction === "OUTBOUND" && (
                        <span style={{ fontWeight: 600 }}>{m.status === "READ" ? "Seen · " : m.status === "DELIVERED" ? "Delivered · " : "Sent · "}</span>
                      )}
                      <span>{timeAgo(m.messageTimestamp)}</span>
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
                placeholder="Reply on Facebook…"
                maxLength={2000}
                disabled={sending}
              />
              <button type="submit" disabled={!text.trim() || sending} title="Send Messenger message">
                {sending ? <ButtonSpinner /> : <Send size={16} />}
              </button>
            </form>
          </div>
        )}
      </main>
    </div>
  );
}
