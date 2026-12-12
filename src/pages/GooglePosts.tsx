import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CalendarClock, ExternalLink, ImagePlus, Plus, RefreshCw, Send, Trash2, UploadCloud, X } from "lucide-react";
import { ApiError } from "../api/client";
import { createPost, deletePost, listPosts, syncPosts } from "../api/google";
import { getSocialMediaAuth, listSocialGallery, uploadSocialMedia } from "../api/social";
import type { GoogleLocalPostDto, GoogleWarning } from "../api/googleTypes";
import type { SocialGalleryItem } from "../api/types";
import { Modal } from "../components/Modal";
import { ButtonSpinner, PageLoader } from "../components/Loader";
import { toast } from "../components/Toast";
import { useGoogleConnection } from "../google/useGoogleConnection";
import { useSelectedLocation } from "../google/useSelectedLocation";
import { EmptyState, GoogleNav, LocationSelect, WarningList } from "../google/ui";

const IMAGE_MIMES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);

type TopicType = "STANDARD" | "EVENT" | "OFFER";

interface Draft {
  topicType: TopicType;
  summary: string;
  ctaAction: string;
  ctaUrl: string;
  mediaUrl: string;
  eventTitle: string;
  eventStartDate: string;
  eventStartTime: string;
  eventEndDate: string;
  eventEndTime: string;
  couponCode: string;
  redeemUrl: string;
  terms: string;
  scheduledAt: string;
}

const EMPTY_DRAFT: Draft = {
  topicType: "STANDARD",
  summary: "",
  ctaAction: "",
  ctaUrl: "",
  mediaUrl: "",
  eventTitle: "",
  eventStartDate: "",
  eventStartTime: "",
  eventEndDate: "",
  eventEndTime: "",
  couponCode: "",
  redeemUrl: "",
  terms: "",
  scheduledAt: "",
};

const CTA_ACTIONS = [
  { value: "", label: "No button" },
  { value: "LEARN_MORE", label: "Learn more" },
  { value: "BOOK", label: "Book" },
  { value: "ORDER", label: "Order online" },
  { value: "SHOP", label: "Shop" },
  { value: "SIGN_UP", label: "Sign up" },
  { value: "CALL", label: "Call" },
];

const STATE_LABELS: Record<string, { label: string; className: string }> = {
  LIVE: { label: "Live", className: "badge-approved" },
  SCHEDULED: { label: "Scheduled", className: "badge-scheduled" },
  PROCESSING: { label: "Processing", className: "badge-pending" },
  PENDING: { label: "Pending", className: "badge-pending" },
  REJECTED: { label: "Rejected", className: "badge-rejected" },
  EXPIRED: { label: "Expired", className: "badge-disabled" },
};

function topicLabel(topic: string): string {
  if (topic === "EVENT") return "Event";
  if (topic === "OFFER") return "Offer";
  return "Update";
}

export function GooglePostsPage() {
  const { locations, loading: connectionLoading } = useGoogleConnection();
  const [locationName, setLocationName] = useSelectedLocation(locations);
  const [stateFilter, setStateFilter] = useState("");
  const [posts, setPosts] = useState<GoogleLocalPostDto[]>([]);
  const [total, setTotal] = useState(0);
  const [warnings, setWarnings] = useState<GoogleWarning[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [galleryItems, setGalleryItems] = useState<SocialGalleryItem[]>([]);
  const [gallerySkip, setGallerySkip] = useState(0);
  const [galleryHasMore, setGalleryHasMore] = useState(false);
  const [galleryLoading, setGalleryLoading] = useState(false);
  const [galleryError, setGalleryError] = useState("");

  const load = useCallback(async () => {
    if (!locationName) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const result = await listPosts({ locationName, state: stateFilter || undefined, limit: 100 });
      setPosts(result.posts);
      setTotal(result.total);
      setWarnings(result.warnings);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load local posts");
    } finally {
      setLoading(false);
    }
  }, [locationName, stateFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  async function sync() {
    setSyncing(true);
    try {
      const result = await syncPosts(locationName);
      toast({ kind: "success", title: "Posts synced", message: `${result.posts} posts across ${result.locations} location(s).` });
      await load();
    } catch (err) {
      toast({ kind: "error", title: "Sync failed", message: err instanceof ApiError ? err.message : "Please try again." });
    } finally {
      setSyncing(false);
    }
  }

  async function submit() {
    if (!locationName) return;
    setSaving(true);
    setFormError(null);
    try {
      await createPost({
        locationName,
        topicType: draft.topicType,
        summary: draft.summary.trim(),
        ...(draft.ctaAction ? { callToAction: { actionType: draft.ctaAction, ...(draft.ctaUrl.trim() ? { url: draft.ctaUrl.trim() } : {}) } } : {}),
        ...(draft.mediaUrl.trim() ? { media: { sourceUrl: draft.mediaUrl.trim() } } : {}),
        ...(draft.topicType === "EVENT"
          ? {
              event: {
                title: draft.eventTitle.trim(),
                startDate: draft.eventStartDate,
                ...(draft.eventStartTime ? { startTime: draft.eventStartTime } : {}),
                endDate: draft.eventEndDate,
                ...(draft.eventEndTime ? { endTime: draft.eventEndTime } : {}),
              },
            }
          : {}),
        ...(draft.topicType === "OFFER"
          ? {
              offer: {
                ...(draft.couponCode.trim() ? { couponCode: draft.couponCode.trim() } : {}),
                ...(draft.redeemUrl.trim() ? { redeemOnlineUrl: draft.redeemUrl.trim() } : {}),
                ...(draft.terms.trim() ? { terms: draft.terms.trim() } : {}),
              },
            }
          : {}),
        ...(draft.scheduledAt ? { scheduledTime: new Date(draft.scheduledAt).toISOString() } : {}),
      });
      toast({ kind: "success", title: "Post created", message: "Google is publishing your post." });
      setModalOpen(false);
      setDraft(EMPTY_DRAFT);
      await load();
    } catch (err) {
      setFormError(err instanceof ApiError ? err.message : "Could not create the post");
    } finally {
      setSaving(false);
    }
  }

  async function onImageFile(file: File | undefined) {
    if (!file || uploading) return;
    if (!IMAGE_MIMES.has(file.type)) {
      setFormError("Use a JPEG, PNG or WebP image.");
      return;
    }
    setUploading(true);
    setFormError(null);
    try {
      const auth = await getSocialMediaAuth();
      const asset = await uploadSocialMedia(file, auth, "IMAGE");
      setDraft((current) => ({ ...current, mediaUrl: asset.url }));
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Image upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function loadGallery(skip: number) {
    setGalleryLoading(true);
    setGalleryError("");
    try {
      const page = await listSocialGallery(skip);
      setGalleryItems((current) => (skip === 0 ? page.items : [...current, ...page.items]));
      setGallerySkip(page.nextSkip ?? skip + page.items.length);
      setGalleryHasMore(page.hasMore);
    } catch (err) {
      setGalleryError(err instanceof Error ? err.message : "Could not load the gallery");
    } finally {
      setGalleryLoading(false);
    }
  }

  function openGallery() {
    setGalleryOpen(true);
    setGalleryItems([]);
    setGallerySkip(0);
    setGalleryHasMore(false);
    void loadGallery(0);
  }

  function pickGalleryImage(item: SocialGalleryItem) {
    setDraft((current) => ({ ...current, mediaUrl: item.url }));
    setGalleryOpen(false);
  }

  async function remove(post: GoogleLocalPostDto) {
    if (!window.confirm("Delete this post from Google? This cannot be undone.")) return;
    setDeleting(post.name);
    try {
      await deletePost(locationName, post.name);
      setPosts((current) => current.filter((entry) => entry.name !== post.name));
      setTotal((value) => Math.max(0, value - 1));
      toast({ kind: "success", title: "Post deleted" });
    } catch (err) {
      toast({ kind: "error", title: "Delete failed", message: err instanceof ApiError ? err.message : "Please try again." });
    } finally {
      setDeleting(null);
    }
  }

  if (connectionLoading) return <PageLoader message="Checking Google Business connection…" minHeight="60vh" />;

  const busy = saving || uploading;

  return (
    <div className="page page-wide">
      <header className="page-header">
        <div>
          <h1>Local posts</h1>
          <p className="page-subtitle">Publish offers, events and updates that appear on your Google listing.</p>
        </div>
        <div className="page-actions">
          {locations.length > 0 && (
            <LocationSelect locations={locations} value={locationName} onChange={setLocationName} />
          )}
          {locationName && (
            <>
              <button type="button" className="ghost-btn" onClick={() => void sync()} disabled={syncing}>
                {syncing ? <ButtonSpinner /> : <RefreshCw size={15} />} Sync
              </button>
              <button type="button" className="primary-btn" onClick={() => setModalOpen(true)}>
                <Plus size={15} /> New post
              </button>
            </>
          )}
        </div>
      </header>

      <GoogleNav />

      {locations.length === 0 ? (
        <section className="card">
          <p className="muted">
            Connect Google Business Profile to publish local posts. <Link to="/integrations">Go to Integrations →</Link>
          </p>
        </section>
      ) : (
        <>
          <div className="google-toolbar">
            <div className="seg-tabs" role="tablist" aria-label="Post status">
              {[
                { value: "", label: "All" },
                { value: "LIVE", label: "Live" },
                { value: "SCHEDULED", label: "Scheduled" },
                { value: "PROCESSING", label: "Processing" },
                { value: "REJECTED", label: "Rejected" },
              ].map((tab) => (
                <button
                  key={tab.value}
                  type="button"
                  role="tab"
                  aria-selected={stateFilter === tab.value}
                  className={`seg-tab${stateFilter === tab.value ? " active" : ""}`}
                  onClick={() => setStateFilter(tab.value)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <span className="muted small">{total} post{total === 1 ? "" : "s"}</span>
          </div>

          {error && <div className="notice notice-danger">{error}</div>}
          <WarningList warnings={warnings} />

          {loading && posts.length === 0 ? (
            <PageLoader message="Loading posts…" />
          ) : posts.length === 0 ? (
            <section className="card">
              <EmptyState
                title="No posts here yet"
                description="Share news, events or offers to show up when customers find your business on Google."
                action={
                  <button type="button" className="primary-btn" onClick={() => setModalOpen(true)}>
                    <Plus size={15} /> Create your first post
                  </button>
                }
              />
            </section>
          ) : (
            <div className="posts-grid">
              {posts.map((post) => {
                const meta = STATE_LABELS[post.state] ?? { label: post.state, className: "badge-draft" };
                const image = post.media?.[0]?.sourceUrl;
                return (
                  <article key={post.name} className="card post-card">
                    {image && <img className="post-image" src={image} alt="" loading="lazy" />}
                    <div className="post-card-body">
                      <div className="post-card-top">
                        <span className="topic-badge">{topicLabel(post.topicType)}</span>
                        <span className={`badge ${meta.className}`}>{meta.label}</span>
                      </div>
                      <p className="post-summary">{post.summary || "(no text)"}</p>
                      {post.callToAction?.actionType && (
                        <span className="post-cta">
                          {CTA_ACTIONS.find((action) => action.value === post.callToAction?.actionType)?.label ?? post.callToAction.actionType}
                          {post.callToAction.url ? ` →` : ""}
                        </span>
                      )}
                      <div className="post-meta">
                        <span>
                          <CalendarClock size={13} />
                          {post.scheduledTime
                            ? `Scheduled ${new Date(post.scheduledTime).toLocaleString()}`
                            : post.createTime
                              ? new Date(post.createTime).toLocaleDateString()
                              : "Draft"}
                        </span>
                      </div>
                      <div className="post-actions">
                        {post.googlePostUrl && (
                          <a className="link-btn" href={post.googlePostUrl} target="_blank" rel="noreferrer">
                            <ExternalLink size={13} /> View
                          </a>
                        )}
                        <button
                          type="button"
                          className="link-btn danger"
                          onClick={() => void remove(post)}
                          disabled={deleting === post.name}
                        >
                          {deleting === post.name ? <ButtonSpinner /> : <Trash2 size={13} />} Delete
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      {modalOpen && (
        <Modal
          title="New local post"
          subtitle="Appears on Search and Maps for this location"
          icon={<Send size={18} color="var(--brand-teal)" />}
          onClose={() => {
            if (busy) return;
            setModalOpen(false);
            setGalleryOpen(false);
          }}
        >
          {formError && <div className="notice notice-danger">{formError}</div>}
          <form
            className="form-grid form-single"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <div className="seg-tabs" role="tablist" aria-label="Post type">
              {(["STANDARD", "EVENT", "OFFER"] as const).map((topic) => (
                <button
                  key={topic}
                  type="button"
                  role="tab"
                  aria-selected={draft.topicType === topic}
                  className={`seg-tab${draft.topicType === topic ? " active" : ""}`}
                  onClick={() => setDraft({ ...draft, topicType: topic })}
                >
                  {topicLabel(topic)}
                </button>
              ))}
            </div>

            <label>
              Post text
              <textarea
                value={draft.summary}
                onChange={(event) => setDraft({ ...draft, summary: event.target.value })}
                rows={4}
                maxLength={1500}
                placeholder="What's new at your business?"
                required
                disabled={busy}
              />
              <span className="field-counter">{Array.from(draft.summary).length} / 1500</span>
            </label>

            {draft.topicType === "EVENT" && (
              <div className="form-grid">
                <label className="span-2">
                  Event title
                  <input value={draft.eventTitle} onChange={(event) => setDraft({ ...draft, eventTitle: event.target.value })} required />
                </label>
                <label>
                  Starts
                  <input type="date" value={draft.eventStartDate} onChange={(event) => setDraft({ ...draft, eventStartDate: event.target.value })} required />
                </label>
                <label>
                  Start time
                  <input type="time" value={draft.eventStartTime} onChange={(event) => setDraft({ ...draft, eventStartTime: event.target.value })} />
                </label>
                <label>
                  Ends
                  <input type="date" value={draft.eventEndDate} onChange={(event) => setDraft({ ...draft, eventEndDate: event.target.value })} required />
                </label>
                <label>
                  End time
                  <input type="time" value={draft.eventEndTime} onChange={(event) => setDraft({ ...draft, eventEndTime: event.target.value })} />
                </label>
              </div>
            )}

            {draft.topicType === "OFFER" && (
              <div className="form-grid">
                <label>
                  Coupon code
                  <input value={draft.couponCode} onChange={(event) => setDraft({ ...draft, couponCode: event.target.value })} maxLength={100} />
                </label>
                <label>
                  Redeem URL
                  <input type="url" value={draft.redeemUrl} onChange={(event) => setDraft({ ...draft, redeemUrl: event.target.value })} placeholder="https://" />
                </label>
                <label className="span-2">
                  Terms
                  <input value={draft.terms} onChange={(event) => setDraft({ ...draft, terms: event.target.value })} maxLength={500} />
                </label>
              </div>
            )}

            <div className="form-grid">
              <label>
                Button
                <select value={draft.ctaAction} onChange={(event) => setDraft({ ...draft, ctaAction: event.target.value })}>
                  {CTA_ACTIONS.map((action) => (
                    <option key={action.value} value={action.value}>{action.label}</option>
                  ))}
                </select>
              </label>
              {draft.ctaAction && draft.ctaAction !== "CALL" && (
                <label>
                  Button URL
                  <input type="url" value={draft.ctaUrl} onChange={(event) => setDraft({ ...draft, ctaUrl: event.target.value })} placeholder="https://" />
                </label>
              )}
            </div>

            <div className="google-post-media">
              <span className="field-label">Photo (optional)</span>
              {draft.mediaUrl ? (
                <div className="social-media-preview">
                  <img src={draft.mediaUrl} alt="Selected post photo" />
                  <button
                    type="button"
                    className="social-media-remove"
                    onClick={() => setDraft({ ...draft, mediaUrl: "" })}
                    title="Remove photo"
                  >
                    <X size={14} />
                  </button>
                  <span className="muted tiny">From your workspace gallery — other businesses can&apos;t see it.</span>
                </div>
              ) : (
                <label
                  className="social-dropzone"
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={(event) => {
                    event.preventDefault();
                    void onImageFile(event.dataTransfer.files?.[0]);
                  }}
                >
                  {uploading ? <ButtonSpinner size={18} /> : <UploadCloud size={20} color="var(--brand-teal)" />}
                  <div>
                    <strong>{uploading ? "Uploading…" : "Drop an image here"}</strong>
                    <span className="muted tiny">or click to browse · JPEG/PNG/WebP</span>
                  </div>
                  <input
                    type="file"
                    hidden
                    accept="image/jpeg,image/png,image/webp"
                    disabled={busy}
                    onChange={(event) => {
                      void onImageFile(event.target.files?.[0]);
                      event.target.value = "";
                    }}
                  />
                </label>
              )}
              <div className="social-media-toolbar">
                <button type="button" className="secondary-btn" onClick={openGallery} disabled={busy}>
                  <ImagePlus size={15} /> Choose from gallery
                </button>
              </div>
            </div>

            <label>
              Schedule for later (optional)
              <input type="datetime-local" value={draft.scheduledAt} onChange={(event) => setDraft({ ...draft, scheduledAt: event.target.value })} />
            </label>

            <div className="form-actions">
              <button
                type="button"
                className="ghost-btn"
                onClick={() => {
                  setModalOpen(false);
                  setGalleryOpen(false);
                }}
                disabled={busy}
              >
                Cancel
              </button>
              <button type="submit" className="primary-btn" disabled={busy || !draft.summary.trim()}>
                {busy && <ButtonSpinner />} {draft.scheduledAt ? "Schedule post" : "Publish post"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {galleryOpen && (
        <Modal
          title="Media gallery"
          subtitle="Choose an image already uploaded by your workspace"
          icon={<ImagePlus size={18} />}
          onClose={() => setGalleryOpen(false)}
          className="social-gallery-modal"
        >
          {galleryError && <div className="notice notice-danger">{galleryError}</div>}
          {galleryLoading && galleryItems.length === 0 ? (
            <div className="center" style={{ padding: "2rem 0" }}>
              <ButtonSpinner size={20} />
            </div>
          ) : galleryItems.length === 0 ? (
            <div className="center muted" style={{ flexDirection: "column", gap: "0.4rem", padding: "2.5rem 1rem" }}>
              <ImagePlus size={30} color="var(--border)" />
              <span className="small">No images yet — upload one above.</span>
            </div>
          ) : (
            <div className="social-gallery-grid">
              {galleryItems.map((item) => (
                <button
                  key={`${item.fileId}-${item.name}`}
                  type="button"
                  className="social-gallery-item"
                  onClick={() => pickGalleryImage(item)}
                  title={item.name}
                >
                  <img src={item.thumbnailUrl} alt={item.name} loading="lazy" />
                  {item.source === "AI" && <span className="social-gallery-badge">AI</span>}
                </button>
              ))}
            </div>
          )}
          {galleryLoading && galleryItems.length > 0 && (
            <div className="center" style={{ padding: "0.75rem 0" }}>
              <ButtonSpinner size={16} />
            </div>
          )}
          {galleryHasMore && !galleryLoading && (
            <div className="social-gallery-more">
              <button type="button" className="secondary-btn" onClick={() => void loadGallery(gallerySkip)}>
                Load more
              </button>
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}
