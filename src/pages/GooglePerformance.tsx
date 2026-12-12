import { useCallback, useEffect, useMemo, useState } from "react";
import { BarChart3, RefreshCw, Search, TrendingUp } from "lucide-react";
import { ApiError } from "../api/client";
import { getKeywords, getPerformance } from "../api/google";
import type { GoogleKeywords, GooglePerformance } from "../api/googleTypes";
import { ButtonSpinner, PageLoader } from "../components/Loader";
import { useGoogleConnection } from "../google/useGoogleConnection";
import {
  DeltaBadge,
  GoogleNav,
  LocationSelect,
  RangeTabs,
  Sparkline,
  WarningList,
} from "../google/ui";

const METRICS = [
  { metric: "BUSINESS_IMPRESSIONS_DESKTOP_MAPS", label: "Maps impressions (desktop)" },
  { metric: "BUSINESS_IMPRESSIONS_DESKTOP_SEARCH", label: "Search impressions (desktop)" },
  { metric: "BUSINESS_IMPRESSIONS_MOBILE_MAPS", label: "Maps impressions (mobile)" },
  { metric: "BUSINESS_IMPRESSIONS_MOBILE_SEARCH", label: "Search impressions (mobile)" },
  { metric: "CALL_CLICKS", label: "Calls" },
  { metric: "WEBSITE_CLICKS", label: "Website clicks" },
  { metric: "BUSINESS_DIRECTION_REQUESTS", label: "Direction requests" },
  { metric: "MESSAGING_CLICKS", label: "Messages" },
  { metric: "BUSINESS_BOOKINGS", label: "Bookings" },
  { metric: "BUSINESS_FOOD_MENU_CLICKS", label: "Food menu views" },
];

const DEFAULT_SELECTED = METRICS.slice(0, 7).map((entry) => entry.metric);
const number = new Intl.NumberFormat();

export function GooglePerformancePage() {
  const { locations, loading: connectionLoading } = useGoogleConnection();
  const [locationName, setLocationName] = useState("");
  const [range, setRange] = useState<"7d" | "30d" | "90d">("30d");
  const [selected, setSelected] = useState<string[]>(DEFAULT_SELECTED);
  const [data, setData] = useState<GooglePerformance | null>(null);
  const [keywords, setKeywords] = useState<GoogleKeywords | null>(null);
  const [keywordMonths, setKeywordMonths] = useState(3);
  const [loading, setLoading] = useState(true);
  const [keywordsLoading, setKeywordsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [keywordError, setKeywordError] = useState<string | null>(null);

  useEffect(() => {
    if (!locationName && locations[0]) setLocationName(locations[0].locationName);
  }, [locations, locationName]);

  const load = useCallback(async () => {
    if (!locationName) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      setData(await getPerformance({ locationName, range, metrics: selected, compare: true }));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load performance data");
    } finally {
      setLoading(false);
    }
  }, [locationName, range, selected]);

  useEffect(() => {
    void load();
  }, [load]);

  const loadKeywords = useCallback(async () => {
    if (!locationName) {
      setKeywordsLoading(false);
      return;
    }
    setKeywordsLoading(true);
    setKeywordError(null);
    try {
      setKeywords(await getKeywords({ locationName, months: keywordMonths, limit: 25 }));
    } catch (err) {
      setKeywordError(err instanceof ApiError ? err.message : "Could not load search keywords");
    } finally {
      setKeywordsLoading(false);
    }
  }, [locationName, keywordMonths]);

  useEffect(() => {
    void loadKeywords();
  }, [loadKeywords]);

  function toggleMetric(metric: string) {
    setSelected((current) => {
      if (current.includes(metric)) {
        return current.length > 1 ? current.filter((value) => value !== metric) : current;
      }
      return [...current, metric];
    });
  }

  const impressions = useMemo(() => {
    if (!data) return { total: 0, previous: null as number | null, series: [] as Array<{ date: string; value: number }> };
    const rows = data.metrics.filter((metric) => metric.metric.startsWith("BUSINESS_IMPRESSIONS"));
    const totals = new Map<string, number>();
    for (const row of rows) {
      for (const point of row.series) totals.set(point.date, (totals.get(point.date) ?? 0) + point.value);
    }
    return {
      total: rows.reduce((sum, row) => sum + row.total, 0),
      previous: rows.some((row) => row.previousTotal !== null)
        ? rows.reduce((sum, row) => sum + (row.previousTotal ?? 0), 0)
        : null,
      series: Array.from(totals.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, value]) => ({ date, value })),
    };
  }, [data]);

  const keywordRows = useMemo(() => {
    if (!keywords) return [];
    return keywords.keywords
      .map((entry) => ({
        ...entry,
        total: entry.monthly.reduce((sum, month) => sum + (month.impressions ?? 0), 0),
      }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 25);
  }, [keywords]);

  if (connectionLoading) return <PageLoader message="Checking Google Business connection…" minHeight="60vh" />;

  return (
    <div className="page page-wide">
      <header className="page-header">
        <div>
          <h1>Performance</h1>
          <p className="page-subtitle">Impressions and customer actions reported by Google Business Profile.</p>
        </div>
        <div className="page-actions">
          {locations.length > 0 && (
            <LocationSelect locations={locations} value={locationName} onChange={setLocationName} />
          )}
          <button type="button" className="ghost-btn" onClick={() => void load()} disabled={loading || !locationName}>
            {loading ? <ButtonSpinner /> : <RefreshCw size={15} />} Refresh
          </button>
        </div>
      </header>

      <GoogleNav />

      {locations.length === 0 ? (
        <section className="card">
          <p className="muted">Connect Google Business Profile to see performance analytics.</p>
        </section>
      ) : (
        <>
          <div className="google-toolbar">
            <RangeTabs value={range} onChange={setRange} />
            <span className="muted small">Daily totals, UTC — Google reports with a 2–5 day lag.</span>
          </div>

          <div className="metric-chip-row" role="group" aria-label="Metrics to display">
            {METRICS.map((entry) => {
              const active = selected.includes(entry.metric);
              return (
                <button
                  key={entry.metric}
                  type="button"
                  className={`metric-chip${active ? " active" : ""}`}
                  onClick={() => toggleMetric(entry.metric)}
                  aria-pressed={active}
                >
                  {entry.label}
                </button>
              );
            })}
          </div>

          {error && <div className="notice notice-danger">{error}</div>}
          {data && <WarningList warnings={data.warnings} />}

          {loading && !data ? (
            <PageLoader message="Loading performance…" />
          ) : data ? (
            <>
              <div className="stat-grid">
                <div className="stat-card stat-green">
                  <div className="stat-top">
                    <span className="stat-icon-wrapper"><TrendingUp size={20} /></span>
                    <DeltaBadge
                      value={
                        impressions.previous && impressions.previous > 0
                          ? Math.round(((impressions.total - impressions.previous) / impressions.previous) * 1000) / 10
                          : null
                      }
                    />
                  </div>
                  <div className="stat-label">Total impressions</div>
                  <div className="stat-value">{number.format(impressions.total)}</div>
                  <div className="stat-sub">
                    Previous {impressions.previous !== null ? number.format(impressions.previous) : "—"}
                  </div>
                </div>
                <div className="stat-card stat-blue">
                  <div className="stat-top">
                    <span className="stat-icon-wrapper"><BarChart3 size={20} /></span>
                  </div>
                  <div className="stat-label">Tracking</div>
                  <div className="stat-value">{selected.length}</div>
                  <div className="stat-sub">metrics selected</div>
                </div>
                <div className="stat-card stat-purple" style={{ gridColumn: "span 2" }}>
                  <div className="stat-label">Impressions trend</div>
                  <Sparkline points={impressions.series} height={64} label="Impressions trend" />
                  <div className="trend-caption">
                    <span>{data.range.start} → {data.range.end}</span>
                    <span>vs {data.previousRange.start} → {data.previousRange.end}</span>
                  </div>
                </div>
              </div>

              <section className="card">
                <h2>
                  <BarChart3 size={18} /> Metric breakdown
                </h2>
                <div className="table-wrap">
                  <table className="tbl">
                    <thead>
                      <tr>
                        <th>Metric</th>
                        <th className="num">Total</th>
                        <th className="num">Previous</th>
                        <th className="num">Change</th>
                        <th className="num">Days</th>
                        <th>Trend</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.metrics.map((metric) => (
                        <tr key={metric.metric}>
                          <td>
                            <strong>{metric.label}</strong>
                            {!metric.supported && <span className="badge badge-draft" style={{ marginLeft: 8 }}>No data</span>}
                          </td>
                          <td className="num">{number.format(metric.total)}</td>
                          <td className="num muted">{metric.previousTotal !== null ? number.format(metric.previousTotal) : "—"}</td>
                          <td className="num"><DeltaBadge value={metric.deltaPct} /></td>
                          <td className="num muted">
                            {metric.coverage.fetchedDays}/{metric.coverage.days}
                          </td>
                          <td style={{ width: 140 }}>
                            <Sparkline points={metric.series} height={32} label={`${metric.label} trend`} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          ) : null}

          <section className="card">
            <h2>
              <Search size={18} /> Search keywords
              <span className="card-link">
                <select
                  value={keywordMonths}
                  onChange={(event) => setKeywordMonths(Number(event.target.value))}
                  aria-label="Keyword months"
                  className="inline-select"
                >
                  <option value={3}>Last 3 months</option>
                  <option value={6}>Last 6 months</option>
                  <option value={12}>Last 12 months</option>
                </select>
              </span>
            </h2>
            <p className="muted small">
              Queries that surfaced your business in Google Search and Maps. Values below Google's privacy threshold show as
              “below threshold”.
            </p>
            {keywordError && <div className="notice notice-danger">{keywordError}</div>}
            {keywords && <WarningList warnings={keywords.warnings} />}
            {keywordsLoading && keywordRows.length === 0 ? (
              <p className="muted">Loading keywords…</p>
            ) : keywordRows.length === 0 ? (
              <p className="muted">No search keyword data for this period yet.</p>
            ) : (
              <div className="table-wrap">
                <table className="tbl">
                  <thead>
                    <tr>
                      <th>Keyword</th>
                      <th className="num">Impressions</th>
                      <th>Coverage</th>
                    </tr>
                  </thead>
                  <tbody>
                    {keywordRows.map((entry) => (
                      <tr key={entry.keyword}>
                        <td>{entry.keyword}</td>
                        <td className="num">
                          {entry.isThreshold && entry.total === 0 ? (
                            <span className="muted">Below threshold</span>
                          ) : (
                            number.format(entry.total)
                          )}
                        </td>
                        <td className="muted small">
                          {entry.monthly
                            .map((month) =>
                              month.impressions !== null
                                ? `${month.year}-${String(month.month).padStart(2, "0")}`
                                : `${month.year}-${String(month.month).padStart(2, "0")} (≤)`,
                            )
                            .join(" · ")}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
