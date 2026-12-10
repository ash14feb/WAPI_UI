import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { useParams } from "react-router-dom";
import { api, ApiError } from "../api/client";
import type { PublicReview } from "../api/types";
import { ButtonSpinner, LoadingSpinner } from "../components/Loader";
import { CheckCircle2, MessageSquare, ShieldCheck, Star } from "lucide-react";

export function PublicReviewPage() {
  const { slug } = useParams();
  const [review, setReview] = useState<PublicReview | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [rating, setRating] = useState(0);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const load = useCallback(async () => {
    if (!slug) return;
    try {
      const data = await api<PublicReview>(`/api/v1/public/reviews/${encodeURIComponent(slug)}`);
      setReview(data);
      setNotFound(false);
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        setNotFound(true);
      } else {
        setError(err instanceof ApiError ? err.message : "Could not load this review page");
      }
    } finally {
      setLoading(false);
    }
  }, [slug]);

  useEffect(() => {
    void load();
  }, [load]);

  function chooseRating(value: number) {
    setRating(value);
    setError(null);
    // Happy customers go straight to Google; low ratings stay in-app.
    if (value >= 4 && review?.googleReviewUrl) {
      window.location.replace(review.googleReviewUrl);
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!slug || submitting) return;
    if (rating < 1 || rating > 3) return;
    if (!comment.trim() && !name.trim() && !phone.trim()) {
      setError("Add a short comment (or your name/phone) so the business can follow up.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await api(`/api/v1/public/reviews/${encodeURIComponent(slug)}/feedback`, {
        method: "POST",
        body: JSON.stringify({
          rating,
          name: name.trim() || undefined,
          phone: phone.trim() || undefined,
          comment: comment.trim() || undefined,
        }),
      });
      setDone(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not submit your feedback. Please try again.");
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
            <span>Loading…</span>
          </div>
        ) : notFound ? (
          <div className="center" style={{ padding: "2.5rem 1rem", flexDirection: "column", gap: "0.6rem", textAlign: "center" }}>
            <MessageSquare size={40} color="var(--border)" />
            <h2 style={{ margin: 0 }}>This review link is not available</h2>
            <p className="muted small" style={{ margin: 0 }}>
              The QR code may have expired or been removed. Please ask the business for a new one.
            </p>
          </div>
        ) : done ? (
          <div className="center" style={{ padding: "2.5rem 1rem", flexDirection: "column", gap: "0.6rem", textAlign: "center" }}>
            <CheckCircle2 size={48} color="var(--success)" />
            <h2 style={{ margin: 0 }}>Thank you for your feedback</h2>
            <p className="muted small" style={{ margin: 0, maxWidth: 320 }}>
              Your response has been shared privately with the business. They will use it to improve.
            </p>
          </div>
        ) : (
          <>
            <div className="public-invite-head">
              <span className="public-invite-kicker">{review?.businessName ?? "Customer review"}</span>
              <h1>{review?.name ?? "How was your experience?"}</h1>
              <p className="muted small">
                Tap a star to rate us. 4–5 stars open our Google review page; 1–3 stars stay private so
                we can make things right.
              </p>
            </div>

            {error && <div className="error" style={{ marginBottom: "1rem" }}>{error}</div>}

            <div className="review-stars" role="radiogroup" aria-label="Rating">
              {[1, 2, 3, 4, 5].map((value) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={rating === value}
                  aria-label={`${value} star${value === 1 ? "" : "s"}`}
                  className={`review-star${rating >= value ? " active" : ""}`}
                  onClick={() => chooseRating(value)}
                >
                  <Star size={40} fill={rating >= value ? "currentColor" : "none"} />
                </button>
              ))}
            </div>

            {rating >= 4 && (
              <p className="muted small" style={{ textAlign: "center" }}>
                Taking you to Google… If nothing happens,{" "}
                <a href={review?.googleReviewUrl} rel="noreferrer">
                  tap here
                </a>
                .
              </p>
            )}

            {rating > 0 && rating <= 3 && (
              <form className="public-invite-form" onSubmit={onSubmit}>
                <label>
                  <span>What could we do better?</span>
                  <textarea
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    rows={4}
                    maxLength={2000}
                    placeholder="Tell us what went wrong so we can fix it"
                  />
                </label>
                <label>
                  <span>Your name (optional)</span>
                  <input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={120}
                    autoComplete="name"
                    placeholder="Full name"
                  />
                </label>
                <label>
                  <span>Phone number (optional)</span>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    maxLength={24}
                    autoComplete="tel"
                    inputMode="tel"
                    placeholder="98765 43210"
                  />
                </label>
                <button type="submit" className="primary-btn public-invite-submit" disabled={submitting}>
                  {submitting ? <ButtonSpinner /> : <MessageSquare size={16} />}
                  <span>{submitting ? "Sending…" : "Send private feedback"}</span>
                </button>
              </form>
            )}

            <p className="public-invite-foot muted tiny">
              Your rating helps the business improve. Low ratings are never posted publicly.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
