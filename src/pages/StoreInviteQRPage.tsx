import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { api, ApiError } from "../api/client";
import type {
  InviteContact,
  MessageTemplate,
  ReviewFeedback,
  ReviewInvite,
  StoreInvite,
} from "../api/types";
import { ButtonSpinner, LoadingSpinner } from "../components/Loader";
import {
  Check,
  Copy,
  Download,
  Link2,
  Plus,
  QrCode,
  RefreshCw,
  Star,
  Trash2,
  Users,
} from "lucide-react";

type Tab = "codes" | "contacts" | "reviews";

function statusBadge(status: string): string {
  switch (status) {
    case "SENT":
      return "badge badge-sent";
    case "FAILED":
      return "badge badge-failed";
    case "PENDING":
      return "badge badge-pending";
    default:
      return "badge badge-active";
  }
}

export function StoreInviteQRPage() {
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get("tab");
  const [tab, setTab] = useState<Tab>(
    initialTab === "contacts" || initialTab === "reviews" ? initialTab : "codes",
  );
  const [invites, setInvites] = useState<StoreInvite[]>([]);
  const [contacts, setContacts] = useState<InviteContact[]>([]);
  const [templates, setTemplates] = useState<MessageTemplate[]>([]);
  const [reviews, setReviews] = useState<ReviewInvite[]>([]);
  const [reviewName, setReviewName] = useState("");
  const [googleReviewUrl, setGoogleReviewUrl] = useState("");
  const [creatingReview, setCreatingReview] = useState(false);
  const [deletingReviewId, setDeletingReviewId] = useState<string | null>(null);
  const [copiedReviewId, setCopiedReviewId] = useState<string | null>(null);
  const [openFeedbackId, setOpenFeedbackId] = useState<string | null>(null);
  const [feedbackByInvite, setFeedbackByInvite] = useState<Record<string, ReviewFeedback[]>>({});
  const [feedbackLoading, setFeedbackLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [name, setName] = useState("");
  const [welcomeMessage, setWelcomeMessage] = useState("");
  const [sendInvite, setSendInvite] = useState(false);
  const [templateValue, setTemplateValue] = useState("");
  const [creating, setCreating] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const loadInvites = useCallback(async () => {
    const data = await api<{ invites: StoreInvite[] }>("/api/v1/store-invites");
    setInvites(data.invites ?? []);
  }, []);

  const loadContacts = useCallback(async () => {
    const data = await api<{ contacts: InviteContact[] }>("/api/v1/store-invites/contacts");
    setContacts(data.contacts ?? []);
  }, []);

  const loadReviews = useCallback(async () => {
    const data = await api<{ invites: ReviewInvite[] }>("/api/v1/review-invites");
    setReviews(data.invites ?? []);
  }, []);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [tpls] = await Promise.all([
        api<MessageTemplate[]>("/api/v1/whatsapp/templates").catch(() => [] as MessageTemplate[]),
        loadInvites(),
        loadContacts(),
        loadReviews().catch(() => undefined),
      ]);
      setTemplates(Array.isArray(tpls) ? tpls : []);
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load store invites");
    } finally {
      setLoading(false);
    }
  }, [loadInvites, loadContacts, loadReviews]);

  useEffect(() => {
    void load();
  }, [load]);

  const totalContacts = useMemo(
    () => invites.reduce((sum, inv) => sum + inv.contactCount, 0),
    [invites],
  );

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Give the store invite a name first.");
      return;
    }
    let templateName: string | undefined;
    let templateLanguage: string | undefined;
    if (sendInvite) {
      const tpl = templates.find((t) => `${t.name}::${t.language}` === templateValue);
      if (!tpl) {
        setError("Select a WhatsApp template to send with the invite.");
        return;
      }
      templateName = tpl.name;
      templateLanguage = tpl.language;
    }

    setCreating(true);
    setError(null);
    try {
      await api<StoreInvite>("/api/v1/store-invites", {
        method: "POST",
        body: JSON.stringify({
          name: trimmed,
          welcomeMessage: welcomeMessage.trim() || undefined,
          sendTemplate: sendInvite,
          templateName,
          templateLanguage,
        }),
      });
      setName("");
      setWelcomeMessage("");
      setSendInvite(false);
      setTemplateValue("");
      setNotice(`QR code created for “${trimmed}”. ${sendInvite ? "Invite messages will be sent automatically." : ""}`.trim());
      await loadInvites();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to create the store invite");
    } finally {
      setCreating(false);
    }
  }

  async function onDelete(invite: StoreInvite) {
    if (!window.confirm(`Delete “${invite.name}”? Its QR code and ${invite.contactCount} collected contact(s) will be removed.`)) {
      return;
    }
    setDeletingId(invite.id);
    setError(null);
    try {
      await api(`/api/v1/store-invites/${invite.id}`, { method: "DELETE" });
      await Promise.all([loadInvites(), loadContacts()]);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to delete the store invite");
    } finally {
      setDeletingId(null);
    }
  }

  async function copyLink(invite: StoreInvite) {
    try {
      await navigator.clipboard.writeText(invite.publicUrl);
      setCopiedId(invite.id);
      window.setTimeout(() => setCopiedId((id) => (id === invite.id ? null : id)), 2000);
    } catch {
      setError("Could not copy the link. Select it manually.");
    }
  }

  async function onCreateReview(e: FormEvent) {
    e.preventDefault();
    const trimmedName = reviewName.trim();
    const trimmedUrl = googleReviewUrl.trim();
    if (!trimmedName) {
      setError("Give the review QR a name first.");
      return;
    }
    if (!/^https:\/\//i.test(trimmedUrl)) {
      setError("Paste the Google review link starting with https://");
      return;
    }
    setCreatingReview(true);
    setError(null);
    try {
      await api<ReviewInvite>("/api/v1/review-invites", {
        method: "POST",
        body: JSON.stringify({ name: trimmedName, googleReviewUrl: trimmedUrl }),
      });
      setReviewName("");
      setGoogleReviewUrl("");
      setNotice(`Review QR created for “${trimmedName}”.`);
      await loadReviews();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to create the review QR");
    } finally {
      setCreatingReview(false);
    }
  }

  async function onDeleteReview(invite: ReviewInvite) {
    if (!window.confirm(`Delete “${invite.name}”? Its QR code and ${invite.feedbackCount} feedback entries will be removed.`)) {
      return;
    }
    setDeletingReviewId(invite.id);
    setError(null);
    try {
      await api(`/api/v1/review-invites/${invite.id}`, { method: "DELETE" });
      await loadReviews();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to delete the review QR");
    } finally {
      setDeletingReviewId(null);
    }
  }

  async function copyReviewLink(invite: ReviewInvite) {
    try {
      await navigator.clipboard.writeText(invite.publicUrl);
      setCopiedReviewId(invite.id);
      window.setTimeout(() => setCopiedReviewId((id) => (id === invite.id ? null : id)), 2000);
    } catch {
      setError("Could not copy the link. Select it manually.");
    }
  }

  async function toggleFeedback(invite: ReviewInvite) {
    if (openFeedbackId === invite.id) {
      setOpenFeedbackId(null);
      return;
    }
    setOpenFeedbackId(invite.id);
    if (feedbackByInvite[invite.id]) return;
    setFeedbackLoading(true);
    try {
      const data = await api<{ feedback: ReviewFeedback[] }>(
        `/api/v1/review-invites/${invite.id}/feedback`,
      );
      setFeedbackByInvite((prev) => ({ ...prev, [invite.id]: data.feedback ?? [] }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load review feedback");
    } finally {
      setFeedbackLoading(false);
    }
  }

  return (
    <div className="page page-wide">
      <header className="page-header">
        <div>
          <h1>Store Invite QR</h1>
          <p className="muted small" style={{ margin: "0.25rem 0 0" }}>
            Print a QR code for your storefront. Customers scan it, enter their name and phone
            number, and optionally receive a WhatsApp template message instantly.
          </p>
        </div>
        <div className="page-actions">
          <button className="secondary-btn" onClick={() => void load()} title="Refresh">
            <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
            <span>Refresh</span>
          </button>
        </div>
      </header>

      {error && <div className="error">{error}</div>}
      {notice && (
        <div className="invite-notice">
          <Check size={16} />
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss">×</button>
        </div>
      )}

      <div className="invite-stats">
        <div className="invite-stat">
          <QrCode size={18} />
          <div>
            <strong>{invites.length}</strong>
            <span>QR codes</span>
          </div>
        </div>
        <div className="invite-stat">
          <Users size={18} />
          <div>
            <strong>{totalContacts}</strong>
            <span>Collected contacts</span>
          </div>
        </div>
        <div className="invite-stat">
          <Link2 size={18} />
          <div>
            <strong>{invites.filter((i) => i.sendTemplate).length}</strong>
            <span>Auto-sending invites</span>
          </div>
        </div>
      </div>

      <div className="seg-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "codes"}
          className={`seg-tab${tab === "codes" ? " active" : ""}`}
          onClick={() => setTab("codes")}
        >
          <QrCode size={15} /> QR Codes
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "contacts"}
          className={`seg-tab${tab === "contacts" ? " active" : ""}`}
          onClick={() => setTab("contacts")}
        >
          <Users size={15} /> Invite Contacts
          <span className="seg-count">{contacts.length}</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "reviews"}
          className={`seg-tab${tab === "reviews" ? " active" : ""}`}
          onClick={() => setTab("reviews")}
        >
          <Star size={15} /> Review QR
          <span className="seg-count">{reviews.length}</span>
        </button>
      </div>

      {tab === "codes" && (
        <>
          <div className="card invite-create-card">
            <h2 style={{ marginTop: 0 }}>
              <Plus size={18} color="var(--brand-teal)" />
              <span>Create a new QR code</span>
            </h2>
            <form className="invite-form" onSubmit={onCreate}>
              <label>
                <span>Store / invite name *</span>
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={120}
                  placeholder="e.g. Main Street Boutique"
                  required
                />
              </label>
              <label>
                <span>Welcome message shown on the form</span>
                <textarea
                  value={welcomeMessage}
                  onChange={(e) => setWelcomeMessage(e.target.value)}
                  maxLength={2000}
                  rows={3}
                  placeholder="Thanks for visiting! Leave your number and we'll keep you posted."
                />
              </label>

              <label className="invite-checkbox">
                <input
                  type="checkbox"
                  checked={sendInvite}
                  onChange={(e) => setSendInvite(e.target.checked)}
                />
                <span>Send a WhatsApp invite message when someone submits the form</span>
              </label>

              {sendInvite && (
                <label>
                  <span>WhatsApp template *</span>
                  <select
                    value={templateValue}
                    onChange={(e) => setTemplateValue(e.target.value)}
                    required
                  >
                    <option value="">Select an approved template…</option>
                    {templates.map((t) => (
                      <option key={t.id} value={`${t.name}::${t.language}`}>
                        {t.name} · {t.language}
                        {t.status ? ` (${t.status.toLowerCase()})` : ""}
                      </option>
                    ))}
                  </select>
                  <small className="muted tiny">
                    If the template body uses {"{{1}}"} variables, the customer's name is inserted automatically.
                  </small>
                </label>
              )}

              <div className="invite-form-actions">
                <button type="submit" className="primary-btn" disabled={creating}>
                  {creating ? <ButtonSpinner /> : <QrCode size={16} />}
                  <span>{creating ? "Creating…" : "Create QR code"}</span>
                </button>
              </div>
            </form>
          </div>

          {loading ? (
            <div className="center muted" style={{ padding: "3rem", gap: "0.6rem", flexDirection: "column" }}>
              <LoadingSpinner size={22} color="var(--brand-teal)" />
              <span>Loading QR codes…</span>
            </div>
          ) : invites.length === 0 ? (
            <div className="card center muted" style={{ padding: "3rem 1.5rem", flexDirection: "column", gap: "0.5rem" }}>
              <QrCode size={36} color="var(--border)" />
              <strong>No QR codes yet</strong>
              <span className="small">Create one above and place it at your counter or entrance.</span>
            </div>
          ) : (
            <div className="invite-grid">
              {invites.map((invite) => (
                <div key={invite.id} className="card invite-card">
                  <img
                    src={invite.qrDataUrl}
                    alt={`QR code for ${invite.name}`}
                    className="invite-qr"
                    width={180}
                    height={180}
                  />
                  <div className="invite-card-body">
                    <div className="invite-card-title">
                      <strong>{invite.name}</strong>
                      <span className="badge badge-active">{invite.contactCount} contacts</span>
                    </div>
                    {invite.welcomeMessage && (
                      <p className="muted tiny invite-welcome">{invite.welcomeMessage}</p>
                    )}
                    {invite.sendTemplate && invite.templateName ? (
                      <div className="invite-template-chip" title="Invite message template">
                        Auto-sends: {invite.templateName} · {invite.templateLanguage}
                      </div>
                    ) : (
                      <div className="invite-template-chip muted">Collect only — no message sent</div>
                    )}
                    <div className="invite-link-row">
                      <span className="invite-link ellipsis" title={invite.publicUrl}>
                        {invite.publicUrl}
                      </span>
                      <button
                        type="button"
                        className="ghost-btn"
                        onClick={() => void copyLink(invite)}
                        title="Copy public link"
                      >
                        {copiedId === invite.id ? <Check size={14} /> : <Copy size={14} />}
                      </button>
                    </div>
                    <div className="invite-card-actions">
                      <a
                        className="secondary-btn"
                        href={invite.qrDataUrl}
                        download={`store-invite-${invite.slug}.png`}
                      >
                        <Download size={14} />
                        <span>Download</span>
                      </a>
                      <button
                        type="button"
                        className="danger-btn"
                        onClick={() => void onDelete(invite)}
                        disabled={deletingId === invite.id}
                        title="Delete QR code"
                      >
                        {deletingId === invite.id ? <ButtonSpinner /> : <Trash2 size={14} />}
                        <span>Delete</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {tab === "contacts" && (
        <div className="table-container">
          <table className="tbl">
            <thead>
              <tr>
                <th>Name</th>
                <th>Phone</th>
                <th>Invite</th>
                <th>Status</th>
                <th>Received</th>
                <th>Sent</th>
              </tr>
            </thead>
            <tbody>
              {contacts.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: "center", padding: "3rem 1rem", color: "var(--text-muted)" }}>
                    No invite contacts yet. Scan a QR code to test the public form.
                  </td>
                </tr>
              ) : (
                contacts.map((c) => (
                  <tr key={c.id}>
                    <td><strong>{c.name}</strong></td>
                    <td style={{ fontFamily: "var(--font-mono)" }}>{c.phoneNumber}</td>
                    <td>{c.invite.name}</td>
                    <td>
                      <span className={statusBadge(c.status)}>{c.status.toLowerCase()}</span>
                      {c.status === "FAILED" && c.errorMessage && (
                        <div className="tiny" style={{ color: "var(--danger)", marginTop: 2 }} title={c.errorMessage}>
                          {c.errorMessage.slice(0, 80)}
                        </div>
                      )}
                    </td>
                    <td className="small">{new Date(c.createdAt).toLocaleString()}</td>
                    <td className="small">{c.sentAt ? new Date(c.sentAt).toLocaleString() : "—"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === "reviews" && (
        <>
          <div className="card invite-create-card">
            <h2 style={{ marginTop: 0 }}>
              <Star size={18} color="var(--brand-teal)" />
              <span>Create a review QR</span>
            </h2>
            <p className="muted small" style={{ marginTop: 0 }}>
              Customers scan the QR and rate 1–5 stars. Ratings of 4–5 are sent straight to your
              Google review page; ratings of 1–3 are kept private here so your team can follow up.
            </p>
            <form className="invite-form" onSubmit={onCreateReview}>
              <label>
                <span>Review QR name *</span>
                <input
                  value={reviewName}
                  onChange={(e) => setReviewName(e.target.value)}
                  maxLength={120}
                  placeholder="e.g. Google Reviews — Main Branch"
                  required
                />
              </label>
              <label>
                <span>Google review link *</span>
                <input
                  type="url"
                  value={googleReviewUrl}
                  onChange={(e) => setGoogleReviewUrl(e.target.value)}
                  maxLength={2000}
                  placeholder="https://g.page/r/…/review"
                  required
                />
              </label>
              <div className="invite-form-actions">
                <button type="submit" className="primary-btn" disabled={creatingReview}>
                  {creatingReview ? <ButtonSpinner /> : <QrCode size={16} />}
                  <span>{creatingReview ? "Creating…" : "Create review QR"}</span>
                </button>
              </div>
            </form>
          </div>

          {reviews.length === 0 ? (
            <div className="card center muted" style={{ padding: "3rem 1.5rem", flexDirection: "column", gap: "0.5rem" }}>
              <Star size={36} color="var(--border)" />
              <strong>No review QR codes yet</strong>
              <span className="small">Add your Google review link above and print the QR at the counter.</span>
            </div>
          ) : (
            <div className="invite-grid">
              {reviews.map((invite) => {
                const feedback = feedbackByInvite[invite.id] ?? [];
                return (
                  <div key={invite.id} className="card invite-card">
                    <img
                      src={invite.qrDataUrl}
                      alt={`Review QR code for ${invite.name}`}
                      className="invite-qr"
                      width={180}
                      height={180}
                    />
                    <div className="invite-card-body">
                      <div className="invite-card-title">
                        <strong>{invite.name}</strong>
                        <span className={`badge ${invite.lowRatingCount > 0 ? "badge-pending" : "badge-active"}`}>
                          {invite.lowRatingCount} low rating{invite.lowRatingCount === 1 ? "" : "s"}
                        </span>
                      </div>
                      <div className="invite-template-chip" title={invite.googleReviewUrl}>
                        4–5★ → Google · 1–3★ private feedback
                      </div>
                      <div className="invite-link-row">
                        <span className="invite-link ellipsis" title={invite.publicUrl}>
                          {invite.publicUrl}
                        </span>
                        <button
                          type="button"
                          className="ghost-btn"
                          onClick={() => void copyReviewLink(invite)}
                          title="Copy public link"
                        >
                          {copiedReviewId === invite.id ? <Check size={14} /> : <Copy size={14} />}
                        </button>
                      </div>
                      <div className="invite-card-actions">
                        <a
                          className="secondary-btn"
                          href={invite.qrDataUrl}
                          download={`review-qr-${invite.slug}.png`}
                        >
                          <Download size={14} />
                          <span>Download</span>
                        </a>
                        <button
                          type="button"
                          className="secondary-btn"
                          onClick={() => void toggleFeedback(invite)}
                          title="View low-rating feedback"
                        >
                          <Star size={14} />
                          <span>Feedback</span>
                        </button>
                        <button
                          type="button"
                          className="danger-btn"
                          onClick={() => void onDeleteReview(invite)}
                          disabled={deletingReviewId === invite.id}
                          title="Delete review QR"
                        >
                          {deletingReviewId === invite.id ? <ButtonSpinner /> : <Trash2 size={14} />}
                          <span>Delete</span>
                        </button>
                      </div>
                      {openFeedbackId === invite.id && (
                        <div style={{ marginTop: "0.5rem", display: "flex", flexDirection: "column", gap: "0.4rem" }}>
                          {feedbackLoading ? (
                            <span className="muted small">Loading feedback…</span>
                          ) : feedback.length === 0 ? (
                            <span className="muted small">No low ratings yet.</span>
                          ) : (
                            feedback.map((f) => (
                              <div key={f.id} style={{ borderTop: "1px solid var(--border)", paddingTop: "0.4rem" }}>
                                <div style={{ display: "flex", alignItems: "center", gap: "0.4rem" }}>
                                  <span className="badge badge-failed">{f.rating}★</span>
                                  <strong className="small">{f.name ?? "Anonymous"}</strong>
                                  <span className="muted tiny" style={{ marginLeft: "auto" }}>
                                    {new Date(f.createdAt).toLocaleString()}
                                  </span>
                                </div>
                                {f.comment && <p className="small" style={{ margin: "0.2rem 0" }}>{f.comment}</p>}
                                {f.phoneNumber && <span className="muted tiny mono">{f.phoneNumber}</span>}
                              </div>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
