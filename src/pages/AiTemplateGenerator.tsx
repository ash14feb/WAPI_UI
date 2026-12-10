import { useEffect, useMemo, useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api } from "../api/client";
import { explainApiError } from "../api/errors";
import type { ExplainedError } from "../api/errors";
import type {
  AiTemplateDraft,
  AiTemplateDraftButton,
  AiTemplateDraftIssue,
  AiTemplateGenerationResult,
  MessageTemplate,
} from "../api/types";
import { ButtonSpinner } from "../components/Loader";
import { toast } from "../components/Toast";
import { formatEventDate, upcomingEvents } from "../data/marketingEvents";
import { countVars, renderPreview } from "../inbox/templatePreview";
import { validateHeaderText, validateTemplateBody } from "../utils/templateBodyRules";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  FileText,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wand2,
} from "lucide-react";

const LANGUAGES = [
  "en_US",
  "en_GB",
  "hi_IN",
  "ta_IN",
  "te_IN",
  "ml_IN",
  "kn_IN",
  "mr_IN",
  "bn_IN",
  "gu_IN",
  "pa_IN",
  "ur_PK",
  "ar_SA",
  "es_ES",
  "pt_BR",
  "fr_FR",
  "de_DE",
];

const TONES = ["friendly", "festive", "professional", "playful", "urgent", "premium"];

const CUSTOM_EVENT = "custom";

/** Shape stored in MessageTemplate.draftJson by POST /whatsapp/templates/drafts. */
interface SavedDraftJson {
  name?: string;
  language?: string;
  headerText?: string;
  bodyText?: string;
  footerText?: string;
  examples?: string[];
  buttons?: Array<{ type?: string; text?: string; url?: string; example?: string }>;
}

function localIsoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function AiTemplateGeneratorPage() {
  const navigate = useNavigate();
  const events = useMemo(() => upcomingEvents(120), []);

  const [eventKey, setEventKey] = useState<string>(events[0]?.id ?? CUSTOM_EVENT);
  const [customLabel, setCustomLabel] = useState("");
  const [customDate, setCustomDate] = useState("");
  const [description, setDescription] = useState("");
  const [language, setLanguage] = useState("en_US");
  const [tone, setTone] = useState("friendly");

  const [generating, setGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<ExplainedError | null>(null);
  const [aiIssues, setAiIssues] = useState<AiTemplateDraftIssue[]>([]);

  const [draft, setDraft] = useState<AiTemplateDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [savedTemplate, setSavedTemplate] = useState<MessageTemplate | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [saveError, setSaveError] = useState<ExplainedError | null>(null);

  const selectedEvent = eventKey === CUSTOM_EVENT ? null : events.find((e) => e.id === eventKey);
  const eventLabel = selectedEvent ? selectedEvent.label : customLabel.trim();
  const eventDate = selectedEvent ? localIsoDate(selectedEvent.date) : customDate;
  const canGenerate =
    description.trim().length >= 10 && eventLabel.length > 0 && !generating && !saving && !submitting;

  async function onGenerate(e: FormEvent) {
    e.preventDefault();
    if (!canGenerate) return;
    setGenerating(true);
    setGenerateError(null);
    setSavedTemplate(null);
    setSaveError(null);
    try {
      const result = await api<AiTemplateGenerationResult>("/api/v1/ai/templates/generate", {
        method: "POST",
        body: JSON.stringify({
          eventLabel,
          ...(eventDate ? { eventDate } : {}),
          description: description.trim(),
          language,
          tone,
        }),
      });
      setDraft(result.draft);
      setAiIssues(result.issues ?? []);
    } catch (err) {
      const explained = explainApiError(err, {
        action: "Template generation failed",
        fallback: "The AI provider did not return a usable template",
      });
      setGenerateError(explained);
      toast({ kind: "error", ...explained, duration: 12000 });
    } finally {
      setGenerating(false);
    }
  }

  function updateDraft(patch: Partial<AiTemplateDraft>) {
    setDraft((prev) => (prev ? { ...prev, ...patch } : prev));
    setSavedTemplate(null);
  }

  function updateExample(index: number, value: string) {
    setDraft((prev) => {
      if (!prev) return prev;
      const examples = [...prev.examples];
      examples[index] = value;
      return { ...prev, examples };
    });
    setSavedTemplate(null);
  }

  function updateButton(index: number, patch: Partial<AiTemplateDraftButton>) {
    setDraft((prev) => {
      if (!prev) return prev;
      return { ...prev, buttons: prev.buttons.map((b, i) => (i === index ? { ...b, ...patch } : b)) };
    });
    setSavedTemplate(null);
  }

  function removeButton(index: number) {
    setDraft((prev) =>
      prev ? { ...prev, buttons: prev.buttons.filter((_, i) => i !== index) } : prev,
    );
    setSavedTemplate(null);
  }

  // Opened from the Templates list ("Edit" on a DRAFT row): load the saved draft.
  const [searchParams] = useSearchParams();
  const draftId = searchParams.get("draft");
  useEffect(() => {
    if (!draftId) return;
    let cancelled = false;
    void (async () => {
      try {
        const rows = await api<MessageTemplate[]>("/api/v1/whatsapp/templates");
        if (cancelled) return;
        const row = rows.find((r) => r.id === draftId);
        if (!row?.draftJson) {
          toast({ kind: "error", title: "Draft not found", message: "This draft is no longer available to edit." });
          return;
        }
        const saved = JSON.parse(row.draftJson) as SavedDraftJson;
        setDraft({
          name: typeof saved.name === "string" ? saved.name : row.name,
          language: typeof saved.language === "string" ? saved.language : row.language,
          category: "MARKETING",
          headerText: typeof saved.headerText === "string" ? saved.headerText : "",
          bodyText: typeof saved.bodyText === "string" ? saved.bodyText : "",
          footerText: typeof saved.footerText === "string" ? saved.footerText : "",
          examples: Array.isArray(saved.examples) ? saved.examples.filter((e): e is string => typeof e === "string") : [],
          buttons: (Array.isArray(saved.buttons) ? saved.buttons : [])
            .filter((b) => b?.type === "QUICK_REPLY" || b?.type === "URL")
            .slice(0, 3)
            .map((b) => ({
              type: b.type as "QUICK_REPLY" | "URL",
              text: typeof b.text === "string" ? b.text : "",
              ...(b.type === "URL"
                ? { url: typeof b.url === "string" ? b.url : "", ...(typeof b.example === "string" ? { example: b.example } : {}) }
                : {}),
            })),
        });
        setSavedTemplate(row);
      } catch {
        if (!cancelled) {
          toast({ kind: "error", title: "Could not open draft", message: "Reload the page and try again." });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [draftId]);

  function addButton() {
    setDraft((prev) =>
      prev && prev.buttons.length < 3
        ? { ...prev, buttons: [...prev.buttons, { type: "QUICK_REPLY", text: "" }] }
        : prev,
    );
    setSavedTemplate(null);
  }

  const varCount = draft ? countVars(draft.bodyText) : 0;

  const localIssues: AiTemplateDraftIssue[] = useMemo(() => {
    if (!draft) return [];
    const issues: AiTemplateDraftIssue[] = [];
    if (!/^[a-z0-9_]+$/.test(draft.name.trim())) {
      issues.push({ field: "name", message: "Use lowercase letters, numbers and underscores only." });
    }
    if (draft.name.trim().length > 60) {
      issues.push({ field: "name", message: "Name must be at most 60 characters." });
    }
    if (!draft.bodyText.trim()) {
      issues.push({ field: "bodyText", message: "Message body is required." });
    } else {
      const bodyError = validateTemplateBody(draft.bodyText);
      if (bodyError) issues.push({ field: "bodyText", message: bodyError });
      if (draft.bodyText.length > 1024) {
        issues.push({ field: "bodyText", message: "Body must be at most 1024 characters." });
      }
      for (let i = 1; i <= varCount; i++) {
        if (!(draft.examples[i - 1] ?? "").trim()) {
          issues.push({
            field: `examples.${i}`,
            message: `Sample value for {{${i}}} is required — Meta uses it during review.`,
          });
        }
      }
      if (Array.from({ length: varCount }, (_, i) => i + 1).some((n) => !draft.bodyText.includes(`{{${n}}}`))) {
        issues.push({ field: "bodyText", message: "Variable numbers must be sequential from {{1}}." });
      }
    }
    const headerError = validateHeaderText(draft.headerText);
    if (headerError) issues.push({ field: "headerText", message: headerError });
    if (draft.headerText.length > 60) issues.push({ field: "headerText", message: "Header must be at most 60 characters." });
    if (/[{}]/.test(draft.footerText)) {
      issues.push({ field: "footerText", message: "Footer text cannot contain variables or braces." });
    }
    if (draft.footerText.length > 60) issues.push({ field: "footerText", message: "Footer must be at most 60 characters." });
    if (draft.buttons.length > 3) issues.push({ field: "buttons", message: "At most 3 buttons are allowed." });
    draft.buttons.forEach((b, i) => {
      if (!b.text.trim()) issues.push({ field: `buttons.${i}.text`, message: `Button ${i + 1}: label is required.` });
      else if (b.text.trim().length > 25) issues.push({ field: `buttons.${i}.text`, message: `Button ${i + 1}: label max 25 characters.` });
      if (b.type === "URL") {
        if (!/^https?:\/\/.+/.test(b.url ?? "")) {
          issues.push({ field: `buttons.${i}.url`, message: `Button ${i + 1}: URL must start with http(s)://.` });
        }
        if ((b.url ?? "").includes("{{1}}") && !/\{\{1\}\}$/.test(b.url ?? "")) {
          issues.push({ field: `buttons.${i}.url`, message: `Button ${i + 1}: {{1}} must be at the end of the URL.` });
        }
        if (/\{\{1\}\}$/.test(b.url ?? "") && !(b.example ?? "").trim()) {
          issues.push({ field: `buttons.${i}.example`, message: `Button ${i + 1}: a sample URL is required when using {{1}}.` });
        }
      }
    });
    return issues;
  }, [draft, varCount]);

  function buildPayload() {
    if (!draft) return null;
    const trimmedName = draft.name.trim();
    return {
      name: trimmedName,
      language: draft.language,
      category: "MARKETING" as const,
      headerFormat: draft.headerText.trim() ? ("TEXT" as const) : ("NONE" as const),
      headerText: draft.headerText.trim() || undefined,
      bodyText: draft.bodyText.trim(),
      footerText: draft.footerText.trim() || undefined,
      examples: varCount > 0 ? Array.from({ length: varCount }, (_, i) => draft.examples[i] ?? "") : undefined,
      buttons:
        draft.buttons.length > 0
          ? draft.buttons.map((b) => ({
              type: b.type,
              text: b.text.trim(),
              ...(b.type === "URL"
                ? {
                    url: (b.url ?? "").trim(),
                    ...(/\{\{1\}\}$/.test(b.url ?? "") && b.example?.trim() ? { example: b.example.trim() } : {}),
                  }
                : {}),
            }))
          : undefined,
    };
  }

  async function onSaveDraft() {
    const payload = buildPayload();
    if (!payload || saving || submitting) return;
    setSaving(true);
    setSaveError(null);
    try {
      const saved = await api<MessageTemplate>("/api/v1/whatsapp/templates/drafts", {
        method: "POST",
        body: JSON.stringify(payload),
      });
      setSavedTemplate(saved);
      toast({
        kind: "success",
        title: "Draft saved",
        message: "Nothing was sent to Meta yet. Review it, then submit for approval.",
      });
    } catch (err) {
      const explained = explainApiError(err, {
        action: "Draft was not saved",
        fallback: "Check the template fields and try again",
      });
      setSaveError(explained);
      toast({ kind: "error", ...explained, duration: 12000 });
    } finally {
      setSaving(false);
    }
  }

  async function onSubmitToMeta() {
    if (!savedTemplate || saving || submitting) return;
    setSubmitting(true);
    setSaveError(null);
    try {
      await api(`/api/v1/whatsapp/templates/${savedTemplate.id}/submit`, { method: "POST" });
      toast({
        kind: "success",
        title: "Submitted to Meta",
        message: "The template is now under review. Track its status in Templates.",
      });
      navigate("/templates");
    } catch (err) {
      const explained = explainApiError(err, {
        action: "Submission failed",
        fallback: "Meta rejected the request",
      });
      setSaveError(explained);
      toast({ kind: "error", ...explained, duration: 12000 });
    } finally {
      setSubmitting(false);
    }
  }

  const previewExamples = draft ? Array.from({ length: varCount }, (_, i) => draft.examples[i] ?? "") : [];
  const time = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const issuesToShow = draft ? localIssues : [];
  const canSave = !!draft && issuesToShow.length === 0 && !saving && !submitting;

  return (
    <div className="page page-wide">
      <header className="page-header">
        <div>
          <Link
            to="/templates"
            className="ghost-btn"
            style={{ padding: "0.2rem 0.5rem", marginBottom: "0.4rem", fontSize: "0.75rem", display: "inline-flex", alignItems: "center", gap: "0.3rem" }}
          >
            <ArrowLeft size={13} />
            <span>Back to Templates</span>
          </Link>
          <h1>AI Template Generator</h1>
          <p className="muted small" style={{ margin: "0.25rem 0 0" }}>
            Pick an upcoming campaign, describe the offer, and let AI draft a WhatsApp MARKETING template. You review and approve everything before Meta sees it.
          </p>
        </div>
      </header>

      <div className="notice" style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
        <ShieldCheck size={18} color="var(--brand-teal)" />
        <span>
          AI drafts are never submitted automatically. Save the draft, review the preview, then submit it for Meta approval.
        </span>
      </div>

      {generateError && (
        <div className="error" style={{ display: "flex", alignItems: "flex-start", gap: "0.6rem" }}>
          <AlertCircle size={16} color="var(--danger)" style={{ flexShrink: 0, marginTop: "0.1rem" }} />
          <div style={{ minWidth: 0 }}>
            <strong>{generateError.title}</strong>
            {generateError.message && <div>{generateError.message}</div>}
            {generateError.detail && (
              <div className="mono tiny" style={{ marginTop: "0.25rem", wordBreak: "break-word" }}>
                {generateError.detail}
              </div>
            )}
          </div>
        </div>
      )}

      {saveError && (
        <div className="error" style={{ display: "flex", alignItems: "flex-start", gap: "0.6rem" }}>
          <AlertCircle size={16} color="var(--danger)" style={{ flexShrink: 0, marginTop: "0.1rem" }} />
          <div style={{ minWidth: 0 }}>
            <strong>{saveError.title}</strong>
            {saveError.message && <div>{saveError.message}</div>}
            {saveError.detail && (
              <div className="mono tiny" style={{ marginTop: "0.25rem", wordBreak: "break-word" }}>
                {saveError.detail}
              </div>
            )}
          </div>
        </div>
      )}

      <div className="create-grid">
        <div style={{ display: "flex", flexDirection: "column", gap: "1rem", minWidth: 0 }}>
          <section className="card">
            <h2 style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginTop: 0 }}>
              <Sparkles size={18} color="var(--brand-teal)" />
              <span>1. Campaign brief</span>
            </h2>
            <form className="form-grid" onSubmit={onGenerate} noValidate>
              <label className="span-2">
                Upcoming event
                <select
                  value={eventKey}
                  onChange={(e) => setEventKey(e.target.value)}
                  disabled={generating}
                >
                  {events.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.label} — {formatEventDate(ev.date)} ({ev.daysAway === 0 ? "today" : `in ${ev.daysAway}d`}, {ev.region})
                    </option>
                  ))}
                  <option value={CUSTOM_EVENT}>Custom event…</option>
                </select>
              </label>

              {eventKey === CUSTOM_EVENT && (
                <>
                  <label>
                    Event name
                    <input
                      value={customLabel}
                      onChange={(e) => setCustomLabel(e.target.value)}
                      placeholder="e.g. Diwali Mega Sale"
                      maxLength={160}
                      disabled={generating}
                    />
                  </label>
                  <label>
                    Event date (optional)
                    <input
                      type="date"
                      value={customDate}
                      onChange={(e) => setCustomDate(e.target.value)}
                      disabled={generating}
                    />
                  </label>
                </>
              )}

              <label className="span-2">
                What should the message say?
                <textarea
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder={
                    selectedEvent
                      ? `Describe the campaign and offer — e.g. ${selectedEvent.hint}. Mention the discount you configured in AI Agent offers.`
                      : "Describe the campaign, the offer, and who it is for (at least 10 characters)."
                  }
                  maxLength={4000}
                  disabled={generating}
                />
                <span className="muted tiny">{description.trim().length}/4000 · {description.trim().length < 10 ? "at least 10 characters" : "ready"}</span>
              </label>

              <label>
                Language
                <select value={language} onChange={(e) => setLanguage(e.target.value)} disabled={generating}>
                  {LANGUAGES.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Tone
                <select value={tone} onChange={(e) => setTone(e.target.value)} disabled={generating}>
                  {TONES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>

              <div className="span-2 modal-actions">
                <button type="submit" className="primary-btn" disabled={!canGenerate}>
                  {generating ? (
                    <>
                      <ButtonSpinner size={14} />
                      <span>Generating…</span>
                    </>
                  ) : (
                    <>
                      <Wand2 size={15} />
                      <span>{draft ? "Regenerate" : "Generate Template"}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </section>

          {draft && (
            <section className="card">
              <h2 style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginTop: 0 }}>
                <FileText size={18} color="var(--brand-teal)" />
                <span>2. Review &amp; edit</span>
              </h2>

              {aiIssues.length > 0 && (
                <div className="notice" style={{ marginBottom: "0.75rem", display: "flex", gap: "0.5rem", alignItems: "flex-start" }}>
                  <AlertCircle size={16} color="var(--warning, #b45309)" style={{ flexShrink: 0, marginTop: "0.1rem" }} />
                  <div>
                    <strong>AI draft notes</strong>
                    <ul style={{ margin: "0.25rem 0 0", paddingLeft: "1.1rem" }}>
                      {aiIssues.map((issue, i) => (
                        <li key={i} className="tiny">
                          {issue.field}: {issue.message}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}

              <div className="form-grid">
                <label>
                  Template name (for Meta)
                  <input
                    value={draft.name}
                    onChange={(e) => updateDraft({ name: e.target.value.toLowerCase() })}
                    maxLength={60}
                    disabled={saving || submitting}
                  />
                </label>
                <label>
                  Language
                  <input value={draft.language} readOnly disabled />
                </label>
                <label className="span-2">
                  Header (optional)
                  <input
                    value={draft.headerText}
                    onChange={(e) => updateDraft({ headerText: e.target.value })}
                    maxLength={60}
                    placeholder="Short headline"
                    disabled={saving || submitting}
                  />
                </label>
                <label className="span-2">
                  Body
                  <textarea
                    rows={5}
                    value={draft.bodyText}
                    onChange={(e) => updateDraft({ bodyText: e.target.value })}
                    maxLength={1024}
                    disabled={saving || submitting}
                  />
                  <span className="muted tiny">
                    {draft.bodyText.length}/1024 · {varCount} variable{varCount === 1 ? "" : "s"}
                  </span>
                </label>

                {varCount > 0 && (
                  <div
                    className="span-2"
                    style={{
                      background: "var(--bg)",
                      border: "1px solid var(--border)",
                      borderRadius: "10px",
                      padding: "0.75rem",
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                      gap: "0.5rem",
                    }}
                  >
                    {Array.from({ length: varCount }, (_, i) => i + 1).map((n) => (
                      <label key={n} style={{ fontSize: "0.75rem", fontWeight: 600 }}>
                        Sample for {`{{${n}}}`}
                        <input
                          value={draft.examples[n - 1] ?? ""}
                          onChange={(e) => updateExample(n - 1, e.target.value)}
                          placeholder={n === 1 ? "e.g. Priya" : `e.g. Sample ${n}`}
                          maxLength={1024}
                          disabled={saving || submitting}
                        />
                      </label>
                    ))}
                  </div>
                )}

                <label className="span-2">
                  Footer (optional)
                  <input
                    value={draft.footerText}
                    onChange={(e) => updateDraft({ footerText: e.target.value })}
                    maxLength={60}
                    placeholder="Reply STOP to unsubscribe."
                    disabled={saving || submitting}
                  />
                </label>

                <div className="span-2" style={{ background: "var(--bg)", border: "1px solid var(--border)", borderRadius: "10px", padding: "0.75rem" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "0.5rem" }}>
                    <span style={{ fontWeight: 600, fontSize: "0.875rem" }}>Buttons ({draft.buttons.length}/3)</span>
                    <button
                      type="button"
                      className="ghost-btn"
                      style={{ padding: "0.2rem 0.5rem", fontSize: "0.75rem", color: "var(--brand-teal)" }}
                      onClick={addButton}
                      disabled={draft.buttons.length >= 3 || saving || submitting}
                    >
                      Add button
                    </button>
                  </div>
                  {draft.buttons.length === 0 && <div className="muted tiny">No buttons — the message sends as plain text.</div>}
                  {draft.buttons.map((b, i) => (
                    <div key={i} style={{ background: "var(--bg-card)", border: "1px solid var(--border)", borderRadius: "8px", padding: "0.6rem", marginBottom: "0.5rem" }}>
                      <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", marginBottom: b.type === "URL" ? "0.5rem" : 0 }}>
                        <select
                          value={b.type}
                          onChange={(e) => updateButton(i, { type: e.target.value as AiTemplateDraftButton["type"] })}
                          disabled={saving || submitting}
                        >
                          <option value="QUICK_REPLY">Quick reply</option>
                          <option value="URL">URL</option>
                        </select>
                        <input
                          value={b.text}
                          onChange={(e) => updateButton(i, { text: e.target.value })}
                          placeholder="Button label (max 25)"
                          maxLength={25}
                          style={{ flex: 1 }}
                          disabled={saving || submitting}
                        />
                        <button type="button" className="ghost-btn" onClick={() => removeButton(i)} title="Remove button" disabled={saving || submitting}>
                          <Trash2 size={15} />
                        </button>
                      </div>
                      {b.type === "URL" && (
                        <>
                          <input
                            value={b.url ?? ""}
                            onChange={(e) => updateButton(i, { url: e.target.value })}
                            placeholder="https://shop.com/offer ({{1}} only at the end)"
                            style={{ width: "100%", marginBottom: "0.35rem" }}
                            disabled={saving || submitting}
                          />
                          {/\{\{1\}\}$/.test(b.url ?? "") && (
                            <input
                              value={b.example ?? ""}
                              onChange={(e) => updateButton(i, { example: e.target.value })}
                              placeholder="Sample URL, e.g. https://shop.com/offer/SUMMER10"
                              style={{ width: "100%" }}
                              disabled={saving || submitting}
                            />
                          )}
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {issuesToShow.length > 0 && (
                <div className="error" style={{ marginTop: "0.75rem", display: "flex", gap: "0.5rem", alignItems: "flex-start" }}>
                  <AlertCircle size={16} color="var(--danger)" style={{ flexShrink: 0, marginTop: "0.1rem" }} />
                  <div>
                    <strong>Fix these before saving</strong>
                    <ul style={{ margin: "0.25rem 0 0", paddingLeft: "1.1rem" }}>
                      {issuesToShow.map((issue, i) => (
                        <li key={i} className="tiny">
                          {issue.field}: {issue.message}
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}

              {savedTemplate && (
                <div
                  className="notice"
                  style={{
                    marginTop: "0.75rem",
                    background: "var(--success-bg)",
                    borderColor: "var(--success-border)",
                    color: "var(--success)",
                    display: "flex",
                    alignItems: "center",
                    gap: "0.5rem",
                  }}
                >
                  <CheckCircle2 size={16} />
                  <span>Draft saved. Submit it for Meta review, or keep editing and save again.</span>
                </div>
              )}

              <div className="modal-actions" style={{ marginTop: "1rem" }}>
                <Link to="/templates" className="secondary-btn">
                  <span>Open Templates</span>
                </Link>
                <button type="button" className="secondary-btn" onClick={() => void onSaveDraft()} disabled={!canSave || !!savedTemplate}>
                  {saving ? <ButtonSpinner size={14} /> : <RefreshCw size={14} />}
                  <span>{saving ? "Saving…" : "Save Draft"}</span>
                </button>
                {savedTemplate && (
                  <button type="button" className="primary-btn" onClick={() => void onSubmitToMeta()} disabled={submitting}>
                    {submitting ? <ButtonSpinner size={14} /> : <Send size={14} />}
                    <span>{submitting ? "Submitting…" : "Submit for Meta Review"}</span>
                  </button>
                )}
              </div>
            </section>
          )}
        </div>

        <div className="preview-pane">
          <div style={{ fontSize: "0.8125rem", fontWeight: 700, textTransform: "uppercase", color: "var(--text-muted)", marginBottom: "0.5rem", display: "flex", alignItems: "center", gap: "0.4rem" }}>
            <Eye size={14} />
            <span>WhatsApp Preview</span>
          </div>
          <div className="phone-mock">
            <div className="bubble out preview-bubble">
              {draft ? (
                <>
                  {draft.headerText.trim() && <div className="preview-header">{draft.headerText.trim()}</div>}
                  <div className="bubble-text">
                    {draft.bodyText.trim() ? (
                      renderPreview(draft.bodyText, previewExamples)
                    ) : (
                      <span className="muted">Your message text appears here…</span>
                    )}
                  </div>
                  {draft.footerText.trim() && (
                    <div className="muted tiny preview-footer">{draft.footerText.trim()}</div>
                  )}
                  {draft.buttons.length > 0 && (
                    <div style={{ marginTop: "0.4rem", display: "flex", flexDirection: "column", gap: "0.25rem" }}>
                      {draft.buttons.map((b, i) => (
                        <div key={i} className="preview-otp-btn" style={{ justifyContent: "center" }}>
                          <span>
                            {b.type === "URL" ? "🔗" : "↩"} {b.text.trim() || "Button label"}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="bubble-meta muted tiny">{time}</div>
                </>
              ) : (
                <div className="muted small" style={{ margin: "auto", textAlign: "center" }}>
                  Generate a template to see the WhatsApp preview here.
                </div>
              )}
            </div>
          </div>
          <div className="muted tiny" style={{ marginTop: "0.6rem", lineHeight: 1.5 }}>
            Variables render with the sample values you provide. Meta reviews the samples too, so keep them realistic.
          </div>
        </div>
      </div>
    </div>
  );
}
