import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useParams } from "react-router-dom";
import { api, ApiError } from "../api/client";
import type { PublicStoreInvite } from "../api/types";
import { ButtonSpinner, LoadingSpinner } from "../components/Loader";
import { CheckCircle2, ShieldCheck, Smartphone, User } from "lucide-react";

export function StoreInviteFormPage() {
  const { slug } = useParams();
  const [invite, setInvite] = useState<PublicStoreInvite | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<{ status: string } | null>(null);

  const load = useCallback(async () => {
    if (!slug) return;
    try {
      const data = await api<PublicStoreInvite>(`/api/v1/public/store-invites/${encodeURIComponent(slug)}`);
      setInvite(data);
      setNotFound(false);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setNotFound(true);
      } else {
        setError(err instanceof ApiError ? err.message : "Could not load this invite");
      }
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    void load();
  }, [load]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!slug || submitting) return;
    const digits = phone.replace(/\D/g, "");
    if (digits.length < 8 || digits.length > 15) {
      setError("Enter a valid phone number, e.g. 98765 43210 or +92 300 1234567.");
      return;
    }
    if (!name.trim()) {
      setError("Enter your name.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const result = await api<{ id: string; status: string }>(
        `/api/v1/public/store-invites/${encodeURIComponent(slug)}/contacts`,
        { method: "POST", body: JSON.stringify({ name: name.trim(), phone }) },
      );
      setDone({ status: result.status });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not submit your details. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="public-invite-page">
      <div className="public-invite-card">
        <div className="public-invite-brand">
          <ShieldCheck size={18} />
          <span>UnifyLead</span>
        </div>

        {loading ? (
          <div className="center muted" style={{ padding: "3rem 1rem", flexDirection: "column", gap: "0.75rem" }}>
            <LoadingSpinner size={24} color="var(--brand-teal)" />
            <span>Loading invite…</span>
          </div>
        ) : notFound ? (
          <div className="center" style={{ padding: "2.5rem 1rem", flexDirection: "column", gap: "0.6rem", textAlign: "center" }}>
            <Smartphone size={40} color="var(--border)" />
            <h2 style={{ margin: 0 }}>This invite is not available</h2>
            <p className="muted small" style={{ margin: 0 }}>
              The QR code may have expired or been removed. Please ask the store for a new one.
            </p>
          </div>
        ) : done ? (
          <div className="center" style={{ padding: "2.5rem 1rem", flexDirection: "column", gap: "0.6rem", textAlign: "center" }}>
            <CheckCircle2 size={48} color="var(--success)" />
            <h2 style={{ margin: 0 }}>Thank you, {name.trim()}!</h2>
            <p className="muted small" style={{ margin: 0, maxWidth: 320 }}>
              {done.status === "SENT"
                ? "Your details were saved and a WhatsApp message is on its way to your phone."
                : done.status === "FAILED"
                  ? "Your details were saved. We could not send the WhatsApp message this time, but the store will contact you soon."
                  : "Your details were received. The store will be in touch soon."}
            </p>
          </div>
        ) : (
          <>
            <div className="public-invite-head">
              <span className="public-invite-kicker">{invite?.businessName ?? "Store invite"}</span>
              <h1>{invite?.name ?? "Join our store list"}</h1>
              <p className="muted small">
                {invite?.welcomeMessage?.trim() ||
                  "Leave your name and phone number below and we will keep you updated on offers and news."}
              </p>
            </div>

            {error && <div className="error" style={{ marginBottom: "1rem" }}>{error}</div>}

            <form className="public-invite-form" onSubmit={onSubmit}>
              <label>
                <span>Your name</span>
                <div className="public-invite-input">
                  <User size={16} />
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Full name"
                    maxLength={120}
                    autoComplete="name"
                    required
                  />
                </div>
              </label>
              <label>
                <span>WhatsApp number</span>
                <div className="public-invite-input">
                  <Smartphone size={16} />
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="98765 43210"
                    maxLength={24}
                    autoComplete="tel"
                    inputMode="tel"
                    required
                  />
                </div>
                <small className="muted tiny">
                  10-digit numbers get +91 automatically. For other countries, include the country code.
                </small>
              </label>
              <button type="submit" className="primary-btn public-invite-submit" disabled={submitting}>
                {submitting ? <ButtonSpinner /> : <CheckCircle2 size={16} />}
                <span>{submitting ? "Submitting…" : "Submit my details"}</span>
              </button>
            </form>
            <p className="public-invite-foot muted tiny">
              We only use your number for store updates. Reply STOP at any time to opt out.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
