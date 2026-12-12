import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CircleHelp, RefreshCw, Search } from "lucide-react";
import { ApiError } from "../api/client";
import { answerQuestion, listQuestions, syncQuestions } from "../api/google";
import type { GoogleQuestionDto, GoogleWarning } from "../api/googleTypes";
import { ButtonSpinner, PageLoader } from "../components/Loader";
import { toast } from "../components/Toast";
import { useGoogleConnection } from "../google/useGoogleConnection";
import { EmptyState, GoogleNav, LocationSelect, WarningList } from "../google/ui";

const PAGE_SIZE = 20;

export function GoogleQuestionsPage() {
  const { locations, loading: connectionLoading } = useGoogleConnection();
  const [locationName, setLocationName] = useState("");
  const [filter, setFilter] = useState<"all" | "unanswered">("all");
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [offset, setOffset] = useState(0);
  const [questions, setQuestions] = useState<GoogleQuestionDto[]>([]);
  const [total, setTotal] = useState(0);
  const [unanswered, setUnanswered] = useState(0);
  const [warnings, setWarnings] = useState<GoogleWarning[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [savingName, setSavingName] = useState<string | null>(null);

  useEffect(() => {
    if (!locationName && locations[0]) setLocationName(locations[0].locationName);
  }, [locations, locationName]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedQuery(query.trim());
      setOffset(0);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [query]);

  const load = useCallback(async () => {
    if (!locationName) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const result = await listQuestions({
        locationName,
        filter,
        q: debouncedQuery || undefined,
        limit: PAGE_SIZE,
        offset,
      });
      setQuestions(result.questions);
      setTotal(result.total);
      setUnanswered(result.unanswered);
      setWarnings(result.warnings);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load questions");
    } finally {
      setLoading(false);
    }
  }, [locationName, filter, debouncedQuery, offset]);

  useEffect(() => {
    void load();
  }, [load]);

  async function sync() {
    setSyncing(true);
    try {
      const result = await syncQuestions(locationName);
      toast({
        kind: "success",
        title: "Q&A synced",
        message: `${result.questions} question${result.questions === 1 ? "" : "s"} refreshed.`,
      });
      await load();
    } catch (err) {
      toast({ kind: "error", title: "Sync failed", message: err instanceof ApiError ? err.message : "Please try again." });
    } finally {
      setSyncing(false);
    }
  }

  function startAnswer(question: GoogleQuestionDto) {
    setEditing(question.name);
    setDraft(question.merchantAnswer?.text ?? "");
  }

  async function saveAnswer(question: GoogleQuestionDto) {
    const text = draft.trim();
    if (!text) return;
    setSavingName(question.name);
    try {
      const result = await answerQuestion(locationName, question.name, text);
      setQuestions((current) => current.map((entry) => (entry.name === question.name ? result.question : entry)));
      setEditing(null);
      setUnanswered((value) => (question.merchantAnswer ? value : Math.max(0, value - 1)));
      toast({ kind: "success", title: "Answer posted", message: "Your answer is now public on Google." });
    } catch (err) {
      toast({ kind: "error", title: "Could not post answer", message: err instanceof ApiError ? err.message : "Please try again." });
    } finally {
      setSavingName(null);
    }
  }

  if (connectionLoading) return <PageLoader message="Checking Google Business connection…" minHeight="60vh" />;

  return (
    <div className="page page-wide">
      <header className="page-header">
        <div>
          <h1>Questions &amp; answers</h1>
          <p className="page-subtitle">Answer customer questions to help people choose your business.</p>
        </div>
        <div className="page-actions">
          {locations.length > 0 && (
            <LocationSelect locations={locations} value={locationName} onChange={setLocationName} />
          )}
          {locationName && (
            <button type="button" className="ghost-btn" onClick={() => void sync()} disabled={syncing}>
              {syncing ? <ButtonSpinner /> : <RefreshCw size={15} />} Sync Q&amp;A
            </button>
          )}
        </div>
      </header>

      <GoogleNav />

      {locations.length === 0 ? (
        <section className="card">
          <p className="muted">
            Connect Google Business Profile to see customer questions. <Link to="/integrations">Go to Integrations →</Link>
          </p>
        </section>
      ) : (
        <>
          <div className="google-toolbar">
            <div className="seg-tabs" role="tablist" aria-label="Question filter">
              <button
                type="button"
                role="tab"
                aria-selected={filter === "all"}
                className={`seg-tab${filter === "all" ? " active" : ""}`}
                onClick={() => {
                  setFilter("all");
                  setOffset(0);
                }}
              >
                All <span className="seg-count">{total}</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={filter === "unanswered"}
                className={`seg-tab${filter === "unanswered" ? " active" : ""}`}
                onClick={() => {
                  setFilter("unanswered");
                  setOffset(0);
                }}
              >
                Unanswered <span className="seg-count">{unanswered}</span>
              </button>
            </div>
            <label className="google-search">
              <Search size={15} />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search questions or people…"
                aria-label="Search questions"
              />
            </label>
          </div>

          {error && <div className="notice notice-danger">{error}</div>}
          <WarningList warnings={warnings} />

          {loading && questions.length === 0 ? (
            <PageLoader message="Loading questions…" />
          ) : questions.length === 0 ? (
            <section className="card">
              <EmptyState
                title={debouncedQuery ? "No matching questions" : "No customer questions yet"}
                description={
                  debouncedQuery
                    ? "Try a different search term or switch back to all questions."
                    : "When customers ask questions on your Google listing, they appear here for you to answer."
                }
              />
            </section>
          ) : (
            <>
              <div className="qa-list">
                {questions.map((question) => {
                  const isEditing = editing === question.name;
                  return (
                    <section key={question.name} className="card qa-card">
                      <div className="qa-head">
                        <div>
                          <CircleHelp size={16} />
                          <strong>{question.authorName ?? "Google user"}</strong>
                          <span className="muted small">
                            {question.createTime ? new Date(question.createTime).toLocaleDateString() : ""}
                          </span>
                        </div>
                        {!question.merchantAnswer && <span className="badge badge-pending">Unanswered</span>}
                      </div>
                      <p className="qa-question">{question.text || "(no text)"}</p>

                      {question.merchantAnswer && !isEditing && (
                        <div className="qa-answer">
                          <span className="eyebrow">Your answer</span>
                          <p>{question.merchantAnswer.text}</p>
                        </div>
                      )}

                      {isEditing ? (
                        <div className="qa-edit">
                          <textarea
                            value={draft}
                            onChange={(event) => setDraft(event.target.value)}
                            rows={3}
                            maxLength={4000}
                            placeholder="Write a public answer…"
                          />
                          <div className="form-actions">
                            <button type="button" className="ghost-btn" onClick={() => setEditing(null)} disabled={savingName === question.name}>
                              Cancel
                            </button>
                            <button
                              type="button"
                              className="primary-btn"
                              onClick={() => void saveAnswer(question)}
                              disabled={!draft.trim() || savingName === question.name}
                            >
                              {savingName === question.name && <ButtonSpinner />}
                              {savingName === question.name ? "Posting…" : "Post answer"}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button type="button" className="secondary-btn" onClick={() => startAnswer(question)}>
                          {question.merchantAnswer ? "Edit answer" : "Answer question"}
                        </button>
                      )}
                    </section>
                  );
                })}
              </div>

              <div className="pagination-row">
                <span className="muted small">
                  Showing {Math.min(offset + 1, total)}–{Math.min(offset + PAGE_SIZE, total)} of {total}
                </span>
                <div>
                  <button className="ghost-btn" onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))} disabled={offset === 0 || loading}>
                    ← Previous
                  </button>
                  <button className="ghost-btn" onClick={() => setOffset(offset + PAGE_SIZE)} disabled={offset + PAGE_SIZE >= total || loading}>
                    Next →
                  </button>
                </div>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
