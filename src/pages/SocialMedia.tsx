import { useCallback, useEffect, useMemo, useState } from "react";
import type { DragEvent } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  Check,
  ExternalLink,
  Image as ImageIcon,
  RefreshCw,
  SendHorizontal,
  Sparkles,
  UploadCloud,
  Video,
  X,
} from "lucide-react";
import { api } from "../api/client";
import {
  createSocialPost,
  generateSocialPostDraft,
  getSocialMediaAuth,
  getSocialTargets,
  listSocialPosts,
  uploadSocialMedia,
} from "../api/social";
import type {
  SocialMediaAsset,
  SocialMediaKind,
  SocialPlatform,
  SocialPostRecord,
  SocialPublishResponse,
  SocialTargets,
} from "../api/types";
import { ButtonSpinner, PageLoader } from "../components/Loader";
import { FacebookIcon, InstagramIcon } from "../components/BrandIcons";

type IntegrationPlatform = "instagram" | "facebook";
type PlatformFilter = "ALL" | SocialPlatform;

const IMAGE_MIMES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);
const CAPTION_LIMIT = 2200;

function formatWhen(value: string | null): string {
  if (!value) return "—";
  return new Date(value).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function excerpt(value: string | null, max = 90): string {
  if (!value) return "";
  return value.length > max ? `${value.slice(0, max)}…` : value;
}

function platformIcon(platform: SocialPlatform, size = 16) {
  return platform === "INSTAGRAM" ? <InstagramIcon size={size} /> : <FacebookIcon size={size} />;
}

function statusBadge(status: string) {
  if (status === "PUBLISHED") return "badge badge-approved";
  if (status === "FAILED") return "badge badge-failed";
  return "badge badge-pending";
}

export function SocialMediaPage() {
  const [params, setParams] = useSearchParams();
  const [targets, setTargets] = useState<SocialTargets | null>(null);
  const [posts, setPosts] = useState<SocialPostRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [connectionBusy, setConnectionBusy] = useState<IntegrationPlatform | null>(null);

  const [filter, setFilter] = useState<PlatformFilter>("ALL");
  const [caption, setCaption] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [media, setMedia] = useState<SocialMediaAsset | null>(null);
  const [mediaSource, setMediaSource] = useState<"AI" | "UPLOAD" | null>(null);
  const [uploading, setUploading] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [publishing, setPublishing] = useState(false);
  const [results, setResults] = useState<SocialPublishResponse | null>(null);
  const [aiPrompt, setAiPrompt] = useState("");
  const [aiGenerateImage, setAiGenerateImage] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiStage, setAiStage] = useState("");
  const [aiElapsed, setAiElapsed] = useState(0);
  const [aiNote, setAiNote] = useState("");

  const instagramResult = params.get("instagram");
  const facebookResult = params.get("facebook");
  const reason = params.get("reason");

  const load = useCallback(async (showSpinner = true) => {
    if (showSpinner) setLoading(true);
    try {
      const [targetData, postData] = await Promise.all([getSocialTargets(), listSocialPosts(50)]);
      setTargets(targetData);
      setPosts(postData.items);
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load social accounts");
    } finally {
      if (showSpinner) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (instagramResult || facebookResult) {
      const timer = setTimeout(() => {
        ["instagram", "facebook", "accounts", "pages", "reason"].forEach((key) => params.delete(key));
        setParams(params, { replace: true });
      }, 8000);
      return () => clearTimeout(timer);
    }
  }, [instagramResult, facebookResult, params, setParams]);

  useEffect(() => {
    if (!aiBusy) return;
    setAiElapsed(0);
    const interval = setInterval(() => setAiElapsed((seconds) => seconds + 1), 1000);
    return () => clearInterval(interval);
  }, [aiBusy]);

  async function connectPlatform(platform: IntegrationPlatform) {
    setConnectionBusy(platform);
    setError("");
    try {
      const data = await api<{ loginUrl: string }>(`/api/v1/integrations/${platform}/connect`, {
        method: "POST",
        body: JSON.stringify({ returnTo: "/social" }),
      });
      window.location.href = data.loginUrl;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Connect failed");
      setConnectionBusy(null);
    }
  }

  async function disconnectPlatform(platform: IntegrationPlatform) {
    setConnectionBusy(platform);
    try {
      await api(`/api/v1/integrations/${platform}/disconnect`, { method: "DELETE" });
    } catch {
      /* reload shows the real state */
    }
    setConnectionBusy(null);
    setSelected(new Set());
    void load(false);
  }

  async function onFile(file: File | undefined) {
    if (!file || uploading) return;
    const kind: SocialMediaKind = file.type.startsWith("video/") ? "VIDEO" : "IMAGE";
    if (kind === "IMAGE" && !IMAGE_MIMES.has(file.type)) {
      setError("Use a JPEG, PNG or WebP image.");
      return;
    }
    if (kind === "VIDEO" && file.type !== "video/mp4") {
      setError("Instagram Reels must be MP4. Use H.264 with a 9:16 aspect ratio.");
      return;
    }
    setUploading(true);
    setError("");
    try {
      const auth = await getSocialMediaAuth();
      const asset = await uploadSocialMedia(file, auth, kind);
      setMedia(asset);
      setMediaSource("UPLOAD");
      setResults(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Media upload failed");
    } finally {
      setUploading(false);
    }
  }

  async function generateDraft() {
    const prompt = aiPrompt.trim();
    if (!prompt || aiBusy) {
      if (!prompt) setError("Describe the post you want to create.");
      return;
    }
    setAiBusy(true);
    setAiStage(
      aiGenerateImage ? "Writing the caption and hashtags…" : "Writing the text-only post…",
    );
    setError("");
    setAiNote("");
    const stageTimer = aiGenerateImage
      ? setTimeout(
          () => setAiStage("Generating the image with OpenAI gpt-image-2.6-sunburst… this can take up to a minute"),
          3000,
        )
      : null;
    try {
      const draft = await generateSocialPostDraft(prompt, aiGenerateImage);
      setCaption(draft.caption.slice(0, CAPTION_LIMIT));
      if (draft.imageUrl) {
        setMedia({
          url: draft.imageUrl,
          kind: "IMAGE",
          mimeType: "image/jpeg",
          thumbnailUrl: draft.imageUrl,
        });
        setMediaSource("AI");
      } else if (mediaSource === "AI") {
        // Don't leave a stale AI image attached to a text-only draft.
        setMedia(null);
        setMediaSource(null);
      }
      setResults(null);
      const hashtagText = `${draft.hashtags.length} hashtag${draft.hashtags.length === 1 ? "" : "s"}`;
      setAiNote(
        draft.imageUrl
          ? `AI draft ready with a generated image and ${hashtagText} appended to the caption. Review, pick channels, then publish.`
          : `Text-only AI draft ready with ${hashtagText} appended to the caption. Upload an image below if you want one.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "AI generation failed");
    } finally {
      if (stageTimer) clearTimeout(stageTimer);
      setAiStage("");
      setAiBusy(false);
    }
  }

  function onDrop(event: DragEvent<HTMLLabelElement>) {
    event.preventDefault();
    void onFile(event.dataTransfer.files?.[0]);
  }

  function removeMedia() {
    setMedia(null);
    setMediaSource(null);
    setSelected((prev) => new Set([...prev].filter((key) => key.startsWith("FACEBOOK:"))));
  }

  function toggleTarget(platform: SocialPlatform, targetId: string) {
    const key = `${platform}:${targetId}`;
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  const selectedTargets = useMemo(() => {
    const list: Array<{ platform: SocialPlatform; targetId: string }> = [];
    if (!targets) return list;
    for (const account of targets.instagram.accounts) {
      const key = `INSTAGRAM:${account.igUserId}`;
      if (selected.has(key)) list.push({ platform: "INSTAGRAM", targetId: account.igUserId });
    }
    for (const page of targets.facebook.pages) {
      const key = `FACEBOOK:${page.pageId}`;
      if (selected.has(key)) list.push({ platform: "FACEBOOK", targetId: page.pageId });
    }
    return list;
  }, [targets, selected]);

  const wantsInstagram = selectedTargets.some((target) => target.platform === "INSTAGRAM");

  async function publish() {
    if (publishing || uploading) return;
    if (selectedTargets.length === 0) {
      setError("Select at least one Instagram account or Facebook Page.");
      return;
    }
    if (wantsInstagram && !media) {
      setError("Instagram needs an image or video. Add media or deselect Instagram.");
      return;
    }
    if (!caption.trim() && !linkUrl.trim() && !media) {
      setError("Add a caption, a link, or media before publishing.");
      return;
    }
    setPublishing(true);
    setError("");
    try {
      const response = await createSocialPost({
        caption: caption.trim() || undefined,
        linkUrl: linkUrl.trim() || undefined,
        media: media ?? undefined,
        targets: selectedTargets,
      });
      setResults(response);
      setCaption("");
      setLinkUrl("");
      setMedia(null);
      setMediaSource(null);
      setSelected(new Set());
      const postData = await listSocialPosts(50);
      setPosts(postData.items);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Publishing failed");
    } finally {
      setPublishing(false);
    }
  }

  if (loading && !targets) {
    return (
      <div className="page page-wide">
        <PageLoader message="Loading social accounts…" description="Checking Instagram and Facebook connections" />
      </div>
    );
  }

  const instagram = targets?.instagram;
  const facebook = targets?.facebook;
  const hasAnyTarget =
    (instagram?.accounts.length ?? 0) > 0 || (facebook?.pages.length ?? 0) > 0;

  return (
    <div className="page page-wide">
      <header className="page-header">
        <div>
          <h1>Social Media</h1>
          <p className="muted small" style={{ margin: "0.25rem 0 0" }}>
            Publish now to your Instagram accounts and Facebook Pages. Media is hosted on ImageKit so Meta can fetch it.
          </p>
        </div>
        <div className="page-actions">
          <button className="secondary-btn" onClick={() => void load(false)} disabled={loading}>
            <RefreshCw size={15} /> Refresh
          </button>
        </div>
      </header>

      {instagramResult === "connected" && (
        <div className="notice" style={{ background: "var(--success-bg)", borderColor: "var(--success-border)", color: "var(--success)" }}>
          Instagram connected — choose an account below.
        </div>
      )}
      {facebookResult === "connected" && (
        <div className="notice" style={{ background: "var(--success-bg)", borderColor: "var(--success-border)", color: "var(--success)" }}>
          Facebook Pages connected — choose a Page below.
        </div>
      )}
      {(instagramResult === "error" || facebookResult === "error") && (
        <div className="notice" style={{ background: "var(--danger-bg)", borderColor: "var(--danger-border)", color: "var(--danger)" }}>
          {instagramResult === "error" ? "Instagram" : "Facebook"} connection failed
          {reason ? ` — ${reason}` : "."}
        </div>
      )}
      {error && (
        <div className="notice" style={{ background: "var(--danger-bg)", borderColor: "var(--danger-border)", color: "var(--danger)" }}>
          {error}
        </div>
      )}

      <div className="social-connection-grid">
        <section className="card social-connect-card">
          <span className="social-brand-badge instagram">
            <InstagramIcon size={19} />
          </span>
          <div className="social-connect-main">
            <div className="social-connect-title">
              <h2>Instagram</h2>
              <span className={`integration-status ${instagram?.connected ? "on" : "off"}`}>
                {instagram?.connected ? "Connected" : "Not connected"}
              </span>
            </div>
            <p
              className="social-connect-detail"
              title={
                instagram?.connected
                  ? instagram.accounts
                      .map((account) =>
                        account.username ? `@${account.username}` : account.name ?? account.igUserId,
                      )
                      .join(", ")
                  : undefined
              }
            >
              {instagram && !instagram.configured
                ? "Server configuration missing"
                : instagram?.connected
                  ? instagram.accounts.length
                    ? instagram.accounts
                        .map((account) =>
                          account.username ? `@${account.username}` : account.name ?? account.igUserId,
                        )
                        .join(", ")
                    : "No accounts found"
                  : "Images and Reels"}
            </p>
          </div>
          <div className="social-connect-actions">
            {instagram?.connected ? (
              <>
                <button
                  className="social-mini-btn"
                  onClick={() => void connectPlatform("instagram")}
                  disabled={!!connectionBusy}
                  title="Reconnect to refresh permissions"
                >
                  {connectionBusy === "instagram" ? <ButtonSpinner size={12} /> : "Reconnect"}
                </button>
                <button
                  className="social-mini-btn ghost"
                  onClick={() => void disconnectPlatform("instagram")}
                  disabled={!!connectionBusy}
                >
                  Disconnect
                </button>
              </>
            ) : (
              <button
                className="social-mini-btn"
                onClick={() => void connectPlatform("instagram")}
                disabled={!!connectionBusy || !instagram?.configured}
              >
                {connectionBusy === "instagram" ? <ButtonSpinner size={12} /> : "Connect"}
              </button>
            )}
          </div>
        </section>

        <section className="card social-connect-card">
          <span className="social-brand-badge facebook">
            <FacebookIcon size={19} />
          </span>
          <div className="social-connect-main">
            <div className="social-connect-title">
              <h2>Facebook</h2>
              <span className={`integration-status ${facebook?.connected ? "on" : "off"}`}>
                {facebook?.connected ? "Connected" : "Not connected"}
              </span>
            </div>
            <p
              className="social-connect-detail"
              title={
                facebook?.connected
                  ? facebook.pages.map((page) => page.name ?? page.pageId).join(", ")
                  : undefined
              }
            >
              {facebook && !facebook.configured
                ? "Server configuration missing"
                : facebook?.connected
                  ? facebook.pages.length
                    ? facebook.pages.map((page) => page.name ?? page.pageId).join(", ")
                    : "No Pages found"
                  : "Pages and posts"}
            </p>
          </div>
          <div className="social-connect-actions">
            {facebook?.connected ? (
              <>
                <button
                  className="social-mini-btn"
                  onClick={() => void connectPlatform("facebook")}
                  disabled={!!connectionBusy}
                  title="Reconnect to refresh permissions"
                >
                  {connectionBusy === "facebook" ? <ButtonSpinner size={12} /> : "Reconnect"}
                </button>
                <button
                  className="social-mini-btn ghost"
                  onClick={() => void disconnectPlatform("facebook")}
                  disabled={!!connectionBusy}
                >
                  Disconnect
                </button>
              </>
            ) : (
              <button
                className="social-mini-btn"
                onClick={() => void connectPlatform("facebook")}
                disabled={!!connectionBusy || !facebook?.configured}
              >
                {connectionBusy === "facebook" ? <ButtonSpinner size={12} /> : "Connect"}
              </button>
            )}
          </div>
        </section>
      </div>

      <section className="card" style={{ marginTop: "1.25rem" }}>
        <div className="social-composer-head">
          <div>
            <h2>Create a post</h2>
            <p className="muted small" style={{ margin: "0.2rem 0 0" }}>
              Publish immediately. Instagram images post to the feed; MP4 videos post as Reels.
            </p>
          </div>
          <div className="seg-tabs" style={{ margin: 0 }}>
            {(["ALL", "INSTAGRAM", "FACEBOOK"] as PlatformFilter[]).map((option) => (
              <button
                key={option}
                className={`seg-tab${filter === option ? " active" : ""}`}
                onClick={() => setFilter(option)}
              >
                {option === "ALL" ? "All" : option === "INSTAGRAM" ? "Instagram" : "Facebook"}
              </button>
            ))}
          </div>
        </div>

        <div className="social-ai-panel">
          <div className="social-ai-head">
            <span className="social-ai-icon"><Sparkles size={16} /></span>
            <div>
              <strong>AI post generator</strong>
              <span className="muted tiny">
                Uses your AI agent's business info, knowledge and approved offers.
              </span>
            </div>
          </div>
          <div className="social-ai-row">
            <textarea
              rows={2}
              maxLength={1000}
              value={aiPrompt}
              onChange={(event) => setAiPrompt(event.target.value)}
              placeholder='e.g. "Create a Christmas post for our 10% holiday offer"'
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void generateDraft();
                }
              }}
            />
            <button
              className="primary-btn"
              onClick={() => void generateDraft()}
              disabled={aiBusy || uploading}
            >
              {aiBusy ? <ButtonSpinner size={14} /> : <Sparkles size={15} />}
              {aiBusy ? "Generating…" : "Generate"}
            </button>
          </div>
          {aiBusy && (
            <div className="social-ai-status">
              <ButtonSpinner size={12} />
              <span>{aiStage || "Working…"}</span>
              <span className="muted tiny">· {aiElapsed}s</span>
            </div>
          )}
          <label className="social-ai-toggle">
            <input
              type="checkbox"
              checked={aiGenerateImage}
              onChange={(event) => setAiGenerateImage(event.target.checked)}
              disabled={aiBusy}
            />
            <span>
              Generate image with AI
              <span className="muted tiny"> · {aiGenerateImage ? "OpenAI gpt-image-2.6-sunburst" : "text-only post"}</span>
            </span>
          </label>
          {!aiGenerateImage && (
            <span className="muted tiny social-ai-note">
              Text-only post — upload an image manually below if you want one.
            </span>
          )}
          {aiNote && <span className="muted tiny social-ai-note">{aiNote}</span>}
        </div>

        {!hasAnyTarget && (
          <div className="center muted" style={{ flexDirection: "column", gap: "0.5rem", padding: "2.5rem 1rem" }}>
            <SendHorizontal size={34} color="var(--border)" />
            <strong>No publishing targets yet</strong>
            <span className="tiny">Connect Instagram or Facebook Pages above, then reconnect once to grant posting permissions.</span>
          </div>
        )}

        {hasAnyTarget && (
          <div className="social-composer-grid">
            <div className="social-target-column">
              {filter !== "FACEBOOK" && instagram && instagram.accounts.length > 0 && (
                <div className="social-target-group">
                  <div className="social-target-group-title">
                    <InstagramIcon size={16} /> Instagram
                  </div>
                  <div className="social-target-grid">
                    {instagram.accounts.map((account) => {
                      const key = `INSTAGRAM:${account.igUserId}`;
                      const isSelected = selected.has(key);
                      const disabled = !media;
                      return (
                        <button
                          key={key}
                          type="button"
                          className={`social-target-chip${isSelected ? " selected" : ""}`}
                          disabled={disabled}
                          title={disabled ? "Add an image or video to publish to Instagram" : "Toggle this account"}
                          onClick={() => toggleTarget("INSTAGRAM", account.igUserId)}
                        >
                          {account.profilePicUrl ? (
                            <img src={account.profilePicUrl} alt="" />
                          ) : (
                            <InstagramIcon size={14} />
                          )}
                          <span>{account.username ? `@${account.username}` : account.name ?? account.igUserId}</span>
                          {isSelected && <Check size={13} />}
                        </button>
                      );
                    })}
                  </div>
                  {!media && <p className="muted tiny">Instagram targets unlock after you add media.</p>}
                </div>
              )}

              {filter !== "INSTAGRAM" && facebook && facebook.pages.length > 0 && (
                <div className="social-target-group">
                  <div className="social-target-group-title">
                    <FacebookIcon size={16} /> Facebook Pages
                  </div>
                  <div className="social-target-grid">
                    {facebook.pages.map((page) => {
                      const key = `FACEBOOK:${page.pageId}`;
                      const isSelected = selected.has(key);
                      return (
                        <button
                          key={key}
                          type="button"
                          className={`social-target-chip${isSelected ? " selected" : ""}`}
                          title="Toggle this Page"
                          onClick={() => toggleTarget("FACEBOOK", page.pageId)}
                        >
                          {page.pictureUrl ? <img src={page.pictureUrl} alt="" /> : <FacebookIcon size={14} />}
                          <span>{page.name ?? page.pageId}</span>
                          {isSelected && <Check size={13} />}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="social-compose-column">
              <label>
                <span>Caption</span>
                <textarea
                  rows={4}
                  maxLength={CAPTION_LIMIT}
                  value={caption}
                  onChange={(event) => setCaption(event.target.value)}
                  placeholder="Write the post caption…"
                />
                <span className="muted tiny" style={{ textAlign: "right" }}>
                  {caption.length}/{CAPTION_LIMIT}
                </span>
              </label>

              <label>
                <span>Link (Facebook only)</span>
                <input
                  value={linkUrl}
                  onChange={(event) => setLinkUrl(event.target.value)}
                  placeholder="https://example.com"
                />
                <span className="muted tiny">Ignored when media is attached or when posting to Instagram.</span>
              </label>

              {media ? (
                <div className="social-media-preview">
                  {media.kind === "IMAGE" ? (
                    <img src={media.url} alt="Selected media" />
                  ) : (
                    <video src={media.url} controls muted />
                  )}
                  <button type="button" className="social-media-remove" onClick={removeMedia} title="Remove media">
                    <X size={14} />
                  </button>
                  <span className="muted tiny">
                    {media.kind === "IMAGE"
                      ? mediaSource === "AI"
                        ? "AI-generated image"
                        : "Image"
                      : "Video — published to Instagram as a Reel"}
                  </span>
                </div>
              ) : (
                <label
                  className="social-dropzone"
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={onDrop}
                >
                  {uploading ? <ButtonSpinner size={18} /> : <UploadCloud size={20} color="var(--brand-teal)" />}
                  <div>
                    <strong>{uploading ? "Uploading…" : "Drop an image or MP4 here"}</strong>
                    <span className="muted tiny">or click to browse · JPEG/PNG/WebP · MP4 for Reels</span>
                  </div>
                  <input
                    type="file"
                    hidden
                    accept="image/jpeg,image/png,image/webp,video/mp4"
                    disabled={uploading}
                    onChange={(event) => {
                      void onFile(event.target.files?.[0]);
                      event.target.value = "";
                    }}
                  />
                </label>
              )}

              <div className="social-publish-row">
                <span className="muted tiny">
                  {selectedTargets.length === 0
                    ? "Select at least one target"
                    : `Publishing to ${selectedTargets.length} target${selectedTargets.length === 1 ? "" : "s"}`}
                  {wantsInstagram && media?.kind === "VIDEO" ? " · Instagram gets a Reel" : ""}
                </span>
                <button
                  className="primary-btn"
                  onClick={() => void publish()}
                  disabled={publishing || uploading || selectedTargets.length === 0}
                >
                  {publishing ? <ButtonSpinner size={14} /> : <SendHorizontal size={15} />}
                  {publishing ? "Publishing…" : "Publish now"}
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      {results && (
        <section className="card" style={{ marginTop: "1.25rem" }}>
          <h2>Publish results</h2>
          <div className="social-result-list">
            {results.results.map((result) => (
              <div key={`${result.platform}:${result.targetId}`} className="social-result-row">
                <span className="social-result-platform">{platformIcon(result.platform, 15)}</span>
                <strong>{result.targetName ?? result.targetId}</strong>
                <span className={statusBadge(result.status)}>{result.status}</span>
                {result.status === "PUBLISHED" && result.permalinkUrl ? (
                  <a href={result.permalinkUrl} target="_blank" rel="noreferrer" className="inline-link">
                    View post <ExternalLink size={12} />
                  </a>
                ) : (
                  <span className="muted small">
                    {result.errorMessage ?? result.errorCode ?? "Failed"}
                    {(result.errorCode === "PERMISSION_DENIED" ||
                      result.errorCode?.endsWith("_TOKEN_UNREADABLE")) && (
                      <>
                        {" "}
                        <Link to="/integrations" className="inline-link">Reconnect</Link>
                      </>
                    )}
                  </span>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="card" style={{ marginTop: "1.25rem", padding: 0 }}>
        <div className="social-history-head">
          <h2>Recent posts</h2>
          <span className="muted tiny">Latest 50 attempts</span>
        </div>
        {posts.length === 0 ? (
          <div className="center muted" style={{ flexDirection: "column", gap: "0.4rem", padding: "2.5rem 1rem" }}>
            <ImageIcon size={30} color="var(--border)" />
            <span className="small">Nothing published yet.</span>
          </div>
        ) : (
          <div className="table-container">
            <table className="tbl">
              <thead>
                <tr>
                  <th>When</th>
                  <th>Platform</th>
                  <th>Target</th>
                  <th>Content</th>
                  <th>Status</th>
                  <th>Link</th>
                </tr>
              </thead>
              <tbody>
                {posts.map((post) => (
                  <tr key={post.id}>
                    <td className="muted small">{formatWhen(post.createdAt)}</td>
                    <td>
                      <span className="social-platform-label">
                        {platformIcon(post.platform, 14)}
                        {post.platform === "INSTAGRAM" ? "Instagram" : "Facebook"}
                      </span>
                    </td>
                    <td>{post.targetName ?? post.targetId}</td>
                    <td>
                      <div className="social-history-content">
                        {post.mediaUrl && post.mediaKind === "IMAGE" && (
                          <img src={post.mediaThumbUrl ?? post.mediaUrl} alt="" className="social-history-thumb" />
                        )}
                        {post.mediaUrl && post.mediaKind === "VIDEO" && (
                          <span className="social-history-thumb social-history-video"><Video size={16} /></span>
                        )}
                        <span>{excerpt(post.caption) || (post.mediaKind ? `${post.mediaKind.toLowerCase()} post` : "—")}</span>
                      </div>
                    </td>
                    <td>
                      <span className={statusBadge(post.status)}>{post.status}</span>
                      {post.errorMessage && (
                        <div className="muted tiny" title={post.errorMessage}>{excerpt(post.errorMessage, 60)}</div>
                      )}
                    </td>
                    <td>
                      {post.permalinkUrl ? (
                        <a href={post.permalinkUrl} target="_blank" rel="noreferrer" className="inline-link">
                          Open <ExternalLink size={12} />
                        </a>
                      ) : (
                        <span className="muted tiny">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
