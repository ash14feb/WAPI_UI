import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api, ApiError } from "../api/client";
import type { FacebookComment, FacebookPage, FacebookStatus } from "../api/types";
import { ButtonSpinner, LoadingSpinner } from "../components/Loader";
import { timeAgo } from "../inbox/utils";
import { markCommentsSeen } from "../inbox/useUnreadCounts";
import { ExternalLink, MessageSquare, RefreshCw, Search } from "lucide-react";

const POLL_MS = 15000;

const card: React.CSSProperties = {
  border: "1px solid var(--border)",
  borderRadius: "var(--radius-card)",
  background: "var(--bg-card)",
  boxShadow: "0 1px 2px rgba(0,0,0,0.04)",
  overflow: "hidden",
};

const chip = (active: boolean): React.CSSProperties => ({
  padding: "4px 12px",
  borderRadius: 999,
  fontSize: 12,
  fontWeight: 600,
  cursor: "pointer",
  border: `1px solid ${active ? "var(--brand-teal)" : "var(--border)"}`,
  background: active ? "var(--accent-light)" : "var(--bg-card)",
  color: active ? "var(--brand-teal)" : "var(--text)",
});

function authorName(c: FacebookComment): string {
  if (c.fromName) return c.fromName;
  if (c.fromId) return `FB ${c.fromId}`;
  return "Facebook user";
}

function pageName(c: FacebookComment): string {
  return c.page.name ?? c.page.pageId;
}

function pageTitle(p: FacebookPage): string {
  return p.name ?? p.pageId;
}

export function FacebookCommentsPage({ embedded = false }: { embedded?: boolean }) {
  const [comments, setComments] = useState<FacebookComment[]>([]);
  const [pages, setPages] = useState<FacebookPage[]>([]);
  const [connected, setConnected] = useState<boolean | null>(null);
  const [pageFilter, setPageFilter] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [replyFor, setReplyFor] = useState<string | null>(null);
  const [replyText, setReplyText] = useState("");
  const [sendingReply, setSendingReply] = useState(false);
  const [replyError, setReplyError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setRefreshing(true);
      try {
        const query = pageFilter ? `?pageId=${encodeURIComponent(pageFilter)}` : "";
        const [list, status] = await Promise.all([
          api<{ items: FacebookComment[] }>(`/api/v1/integrations/facebook/comments${query}`),
          api<FacebookStatus>("/api/v1/integrations/facebook/status"),
        ]);
        setComments(list.items ?? []);
        setPages(status.pages ?? []);
        setConnected(status.connected);
        setError(null);
        if (!silent) void markCommentsSeen("facebook");
      } catch (err) {
        setError(err instanceof ApiError ? err.message : "Failed to load Facebook comments");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [pageFilter],
  );

  useEffect(() => {
    setLoading(true);
    void load();
  }, [load, reloadKey]);

  useEffect(() => {
    const timer = setInterval(() => void load(true), POLL_MS);
    return () => clearInterval(timer);
  }, [load]);

  async function submitReply(commentId: string) {
    if (!replyText.trim() || sendingReply) return;
    setSendingReply(true);
    setReplyError(null);
    try {
      await api(`/api/v1/integrations/facebook/comments/${commentId}/reply`, {
        method: "POST",
        body: JSON.stringify({ message: replyText.trim() }),
      });
      setReplyFor(null);
      setReplyText("");
      await load(true);
    } catch (err) {
      setReplyError(err instanceof ApiError ? err.message : "Failed to post reply");
    } finally {
      setSendingReply(false);
    }
  }

  const term = search.trim().toLowerCase();
  const filtered = term
    ? comments.filter((c) =>
        [c.text, c.fromName, c.fromId, c.postId, c.post?.message].some((v) =>
          v?.toLowerCase().includes(term),
        ),
      )
    : comments;

  return (
    <div style={{ padding: embedded ? 16 : 24, maxWidth: 860, margin: "0 auto", height: "100%", overflowY: "auto", paddingBottom: 48, boxSizing: "border-box" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <MessageSquare size={24} color="var(--brand-teal)" />
          <h1 style={{ margin: 0 }}>Facebook Comments</h1>
          <span
            style={{
              fontSize: 12,
              fontWeight: 700,
              background: "var(--border)",
              color: "var(--text-muted)",
              padding: "2px 10px",
              borderRadius: 999,
            }}
          >
            {filtered.length}
          </span>
        </div>
        <button
          onClick={() => setReloadKey((k) => k + 1)}
          disabled={refreshing}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            padding: "8px 14px",
            borderRadius: 8,
            border: "1px solid var(--border)",
            background: "var(--bg-card)",
            color: "var(--text)",
            cursor: "pointer",
          }}
        >
          {refreshing ? <ButtonSpinner /> : <RefreshCw size={14} />}
          {refreshing ? "Loading…" : "Refresh"}
        </button>
      </div>
      <p style={{ color: "var(--text-muted)", marginTop: 4 }}>
        Comments on your connected Facebook Page posts. Reply publicly here; Messenger DMs stay in the{" "}
        <Link to="/facebook">Facebook Inbox</Link>.
      </p>

      {error && (
        <div style={{ background: "var(--danger-bg)", border: "1px solid var(--danger-border)", color: "var(--danger)", borderRadius: 10, padding: "12px 16px", marginTop: 12 }}>
          {error}
        </div>
      )}

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 16, alignItems: "center" }}>
        <div style={{ position: "relative", flex: "1 1 240px", maxWidth: 320 }}>
          <Search size={15} style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "var(--text-muted)" }} />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search comments…"
            style={{ width: "100%", padding: "8px 10px 8px 32px", borderRadius: 8, border: "1px solid var(--border)", background: "var(--bg-card)", color: "var(--text)", boxSizing: "border-box" }}
          />
        </div>
        <button type="button" style={chip(pageFilter === "")} onClick={() => setPageFilter("")}>
          All Pages
        </button>
        {pages.map((p) => (
          <button
            key={p.pageId}
            type="button"
            style={chip(pageFilter === p.pageId)}
            onClick={() => setPageFilter(p.pageId)}
            title={p.pageId}
          >
            {pageTitle(p)}
          </button>
        ))}
      </div>

      <div style={{ ...card, marginTop: 16 }}>
        {loading ? (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8, padding: "48px 16px" }}>
            <LoadingSpinner size={22} color="var(--brand-teal)" />
            <span style={{ fontSize: 13, color: "var(--text-muted)", fontWeight: 500 }}>Loading comments…</span>
          </div>
        ) : filtered.length === 0 ? (
          <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 8, padding: "48px 24px", textAlign: "center" }}>
            <MessageSquare size={32} color="var(--border)" />
            <strong style={{ color: "var(--text-muted)" }}>
              {comments.length === 0 ? "No comments yet" : "No matching comments"}
            </strong>
            {comments.length === 0 && (
              <p style={{ maxWidth: 420, margin: 0, fontSize: 13, color: "var(--text-muted)", lineHeight: 1.5 }}>
                {connected === false ? (
                  <>
                    Connect a Facebook Page first —{" "}
                    <Link to="/integrations">go to Integrations</Link>.
                  </>
                ) : (
                  <>
                    Comments appear here for Page posts once the Page is subscribed to the feed webhook.
                    If you connected before comments were enabled, open <Link to="/integrations">Integrations</Link>{" "}
                    and click <strong>Resubscribe</strong>.
                  </>
                )}
              </p>
            )}
          </div>
        ) : (
          <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
            {filtered.map((c) => {
              const author = authorName(c);
              const initial = author.charAt(0).toUpperCase();
              const isBusiness = !!c.fromId && c.fromId === c.page.pageId;
              return (
                <li
                  key={c.id}
                  style={{ display: "flex", gap: 12, padding: "14px 16px", borderTop: "1px solid var(--bg-subtle)" }}
                >
                  <div
                    style={{
                      width: 38,
                      height: 38,
                      flexShrink: 0,
                      borderRadius: "50%",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontWeight: 700,
                      fontSize: 15,
                      background: "var(--accent-light)",
                      color: "var(--brand-teal)",
                    }}
                  >
                    {initial || "?"}
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 8 }}>
                      <strong style={{ fontSize: 14 }}>{author}</strong>
                      <span
                        className="tiny"
                        style={{ color: "var(--text-muted)", whiteSpace: "nowrap" }}
                        title={new Date(c.commentedAt ?? c.createdAt).toLocaleString()}
                      >
                        {timeAgo(c.commentedAt ?? c.createdAt)}
                      </span>
                    </div>
                    <div style={{ margin: "4px 0 8px", fontSize: 14, lineHeight: 1.45, wordBreak: "break-word" }}>
                      {c.text ?? <span style={{ color: "var(--text-muted)" }}>[no text]</span>}
                    </div>
                    <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                      <span style={{ fontSize: 11, fontWeight: 700, color: "var(--brand-teal)", background: "var(--accent-light)", padding: "2px 8px", borderRadius: 999 }}>
                        via {pageName(c)}
                      </span>
                      {c.postId && !c.post && (
                        <span
                          style={{ fontSize: 11, fontWeight: 600, color: "var(--text-muted)", background: "var(--bg-subtle)", padding: "2px 8px", borderRadius: 999 }}
                          title={`Post ID ${c.postId}`}
                        >
                          Post …{c.postId.slice(-8)}
                        </span>
                      )}
                      {c.parentId && (
                        <span style={{ fontSize: 11, fontWeight: 600, color: "var(--text-muted)", background: "var(--bg-subtle)", padding: "2px 8px", borderRadius: 999 }} title={c.parentId}>
                          reply
                        </span>
                      )}
                      {isBusiness && (
                        <span style={{ fontSize: 11, fontWeight: 700, color: "var(--brand-teal)", background: "var(--accent-light)", padding: "2px 8px", borderRadius: 999 }}>
                          your reply
                        </span>
                      )}
                    </div>

                    {c.post && (c.post.permalinkUrl || c.post.fullPicture || c.post.message) && (
                      <a
                        href={c.post.permalinkUrl ?? undefined}
                        target={c.post.permalinkUrl ? "_blank" : undefined}
                        rel={c.post.permalinkUrl ? "noreferrer" : undefined}
                        title={c.post.permalinkUrl ? "Open post on Facebook" : undefined}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 10,
                          marginTop: 10,
                          padding: 8,
                          maxWidth: 480,
                          borderRadius: 10,
                          border: "1px solid var(--border)",
                          background: "var(--bg-subtle)",
                          textDecoration: "none",
                          color: "inherit",
                        }}
                      >
                        {c.post.fullPicture ? (
                          <img
                            src={c.post.fullPicture}
                            alt=""
                            style={{
                              width: 48,
                              height: 48,
                              flexShrink: 0,
                              borderRadius: 8,
                              objectFit: "cover",
                              background: "var(--border)",
                            }}
                          />
                        ) : (
                          <div
                            style={{
                              width: 48,
                              height: 48,
                              flexShrink: 0,
                              borderRadius: 8,
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              background: "var(--accent-light)",
                            }}
                          >
                            <MessageSquare size={18} color="var(--brand-teal)" />
                          </div>
                        )}
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: 4,
                              fontSize: 11,
                              fontWeight: 700,
                              color: "var(--brand-teal)",
                              textTransform: "uppercase",
                              letterSpacing: 0.3,
                            }}
                          >
                            {c.post.postType ? c.post.postType.replace(/_/g, " ").toLowerCase() : "page"} post
                            {c.post.permalinkUrl && <ExternalLink size={11} />}
                          </div>
                          <div
                            style={{
                              fontSize: 12,
                              color: "var(--text-muted)",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {c.post.message?.trim() || `Post …${c.post.id.slice(-6)}`}
                          </div>
                        </div>
                      </a>
                    )}

                    {!isBusiness && (
                      <div style={{ marginTop: 8 }}>
                        {replyFor === c.id ? (
                          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                            <textarea
                              value={replyText}
                              onChange={(e) => setReplyText(e.target.value)}
                              rows={2}
                              maxLength={8000}
                              placeholder="Write a public reply…"
                              style={{
                                width: "100%",
                                padding: "8px 10px",
                                borderRadius: 8,
                                border: "1px solid var(--border)",
                                background: "var(--bg-card)",
                                color: "var(--text)",
                                resize: "vertical",
                                boxSizing: "border-box",
                                fontFamily: "inherit",
                                fontSize: 13,
                              }}
                            />
                            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                              <button
                                type="button"
                                onClick={() => void submitReply(c.id)}
                                disabled={sendingReply || !replyText.trim()}
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 6,
                                  padding: "6px 14px",
                                  borderRadius: 8,
                                  border: "1px solid var(--brand-teal)",
                                  background: "var(--brand-teal)",
                                  color: "#fff",
                                  cursor: sendingReply || !replyText.trim() ? "default" : "pointer",
                                  opacity: sendingReply || !replyText.trim() ? 0.6 : 1,
                                  fontWeight: 600,
                                  fontSize: 12,
                                }}
                              >
                                {sendingReply && <ButtonSpinner />}
                                {sendingReply ? "Posting…" : "Post reply"}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setReplyFor(null);
                                  setReplyText("");
                                  setReplyError(null);
                                }}
                                disabled={sendingReply}
                                style={{
                                  padding: "6px 14px",
                                  borderRadius: 8,
                                  border: "1px solid var(--border)",
                                  background: "var(--bg-card)",
                                  color: "var(--text)",
                                  cursor: sendingReply ? "default" : "pointer",
                                  fontSize: 12,
                                }}
                              >
                                Cancel
                              </button>
                              <span style={{ fontSize: 11, color: "var(--text-muted)" }}>
                                Posts publicly on Facebook
                              </span>
                            </div>
                            {replyError && (
                              <div style={{ fontSize: 12, color: "var(--danger)" }}>{replyError}</div>
                            )}
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setReplyFor(c.id);
                              setReplyText("");
                              setReplyError(null);
                            }}
                            style={{
                              padding: 0,
                              border: "none",
                              background: "transparent",
                              color: "var(--brand-teal)",
                              cursor: "pointer",
                              fontSize: 12,
                              fontWeight: 700,
                            }}
                          >
                            Reply
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
