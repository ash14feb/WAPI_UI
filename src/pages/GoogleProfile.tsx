import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Check, Loader2, MapPin, RefreshCw, Search, Sparkles, X } from "lucide-react";
import { ApiError } from "../api/client";
import { getProfile, searchCategories, updateAttributes, updateProfile } from "../api/google";
import type {
  GoogleAttributeMetadata,
  GoogleCategoryOption,
  GoogleProfile,
  GoogleProfileUpdateInput,
  GoogleTimePeriod,
} from "../api/googleTypes";
import { toast } from "../components/Toast";
import { ButtonSpinner, PageLoader } from "../components/Loader";
import { useGoogleConnection } from "../google/useGoogleConnection";
import { useSelectedLocation } from "../google/useSelectedLocation";
import { GoogleNav, LocationSelect, WarningList } from "../google/ui";

const DAYS = ["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"] as const;
const DAY_LABELS: Record<string, string> = {
  MONDAY: "Monday",
  TUESDAY: "Tuesday",
  WEDNESDAY: "Wednesday",
  THURSDAY: "Thursday",
  FRIDAY: "Friday",
  SATURDAY: "Saturday",
  SUNDAY: "Sunday",
};

interface DayRow {
  day: string;
  closed: boolean;
  open: string;
  close: string;
}

interface SpecialRow {
  startDate: string;
  closed: boolean;
  open: string;
  close: string;
}

function lastSegment(name?: string): string {
  const parts = (name ?? "").split("/").filter(Boolean);
  return parts[parts.length - 1] ?? "";
}

function clock(value?: { hours?: number; minutes?: number }): string {
  const hours = String(value?.hours ?? 9).padStart(2, "0");
  const minutes = String(value?.minutes ?? 0).padStart(2, "0");
  return `${hours}:${minutes}`;
}

function dateValue(value?: { year?: number; month?: number; day?: number }): string {
  if (!value?.year || !value?.month || !value?.day) return "";
  return `${value.year}-${String(value.month).padStart(2, "0")}-${String(value.day).padStart(2, "0")}`;
}

function timeText(value?: string | { hours?: number; minutes?: number }): string | undefined {
  if (value === undefined) return undefined;
  return typeof value === "string" ? value : clock(value);
}

function rowsFromPeriods(periods: GoogleTimePeriod[]): DayRow[] {
  return DAYS.map((day) => {
    const period = periods.find((entry) => entry.openDay === day);
    return {
      day,
      closed: !period,
      open: timeText(period?.openTime) ?? "09:00",
      close: timeText(period?.closeTime) ?? "17:00",
    };
  });
}

function periodsFromRows(rows: DayRow[]): GoogleTimePeriod[] {
  return rows
    .filter((row) => !row.closed)
    .map((row) => {
      const overnight = row.close <= row.open;
      const index = DAYS.indexOf(row.day as (typeof DAYS)[number]);
      const closeDay = overnight ? DAYS[(index + 1) % DAYS.length] : (row.day as (typeof DAYS)[number]);
      return { openDay: row.day, openTime: row.open, closeDay, closeTime: row.close };
    });
}

interface AttributeState {
  type: string;
  value: string | string[] | boolean;
}

function attributeStates(metadata: GoogleAttributeMetadata[], values: GoogleProfile["attributes"]["values"]): Record<string, AttributeState> {
  const states: Record<string, AttributeState> = {};
  for (const entry of metadata) {
    const id = entry.attributeId ?? "";
    if (!id) continue;
    const current = values.find((value) => lastSegment(value.name) === id);
    const type = entry.valueType ?? current?.valueType ?? "TEXT";
    if (type === "REPEATED_ENUM") {
      states[id] = { type, value: current?.repeatedEnumValue?.setValues ?? [] };
    } else if (type === "BOOL") {
      const raw = current?.values?.[0];
      states[id] = { type, value: raw === undefined ? "" : raw === true || raw === "true" ? "true" : "false" };
    } else if (type === "ENUM") {
      states[id] = { type, value: String(current?.values?.[0] ?? "") };
    } else {
      states[id] = { type, value: String(current?.values?.[0] ?? "") };
    }
  }
  return states;
}

const stateKey = (state: AttributeState | undefined): string =>
  state ? JSON.stringify(state.value) : "";

export function GoogleProfilePage() {
  const { locations, loading: connectionLoading } = useGoogleConnection();
  const [locationName, setLocationName] = useSelectedLocation(locations);
  const [profile, setProfile] = useState<GoogleProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [validateOnly, setValidateOnly] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [description, setDescription] = useState("");
  const [phone, setPhone] = useState("");
  const [website, setWebsite] = useState("");
  const [primary, setPrimary] = useState<GoogleCategoryOption | null>(null);
  const [additional, setAdditional] = useState<GoogleCategoryOption[]>([]);
  const [days, setDays] = useState<DayRow[]>(rowsFromPeriods([]));
  const [specialRows, setSpecialRows] = useState<SpecialRow[]>([]);
  const [openStatus, setOpenStatus] = useState("OPEN");
  const [attributes, setAttributes] = useState<Record<string, AttributeState>>({});
  const [initialAttributes, setInitialAttributes] = useState<Record<string, AttributeState>>({});
  const [showAllAttributes, setShowAllAttributes] = useState(false);

  const [categoryQuery, setCategoryQuery] = useState("");
  const [categoryResults, setCategoryResults] = useState<GoogleCategoryOption[]>([]);
  const [searchingCategories, setSearchingCategories] = useState(false);

  const applyProfile = useCallback((data: GoogleProfile) => {
    const location = data.location;
    setProfile(data);
    setDescription(location.description ?? "");
    setPhone(location.phone ?? "");
    setWebsite(location.websiteUri ?? "");
    setPrimary(location.categories.primaryCategory);
    setAdditional(location.categories.additionalCategories);
    setDays(rowsFromPeriods(location.regularHours.periods));
    setSpecialRows(
      location.specialHours.specialHourPeriods
        .map((period) => ({
          startDate: dateValue(period.startDate),
          closed: period.closed === true,
          open: clock(period.startTime),
          close: clock(period.endTime),
        }))
        .filter((row) => row.startDate),
    );
    setOpenStatus(location.openInfo.status ?? "OPEN");
    const states = attributeStates(data.attributes.metadata, data.attributes.values);
    setAttributes(states);
    setInitialAttributes(states);
  }, []);

  const load = useCallback(async (refresh = false) => {
    if (!locationName) {
      setLoading(false);
      return;
    }
    refresh ? setRefreshing(true) : setLoading(true);
    setError(null);
    try {
      applyProfile(await getProfile(locationName, refresh));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load the Google profile");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [locationName, applyProfile]);

  useEffect(() => {
    void load(false);
  }, [load]);

  useEffect(() => {
    if (!locationName || categoryQuery.trim().length < 2) {
      setCategoryResults([]);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      setSearchingCategories(true);
      try {
        const result = await searchCategories({ locationName, q: categoryQuery.trim() });
        if (!cancelled) setCategoryResults(result.categories);
      } catch {
        if (!cancelled) setCategoryResults([]);
      } finally {
        if (!cancelled) setSearchingCategories(false);
      }
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [categoryQuery, locationName]);

  const attributeGroups = useMemo(() => {
    const metadata = profile?.attributes.metadata ?? [];
    const groups = new Map<string, GoogleAttributeMetadata[]>();
    for (const entry of metadata) {
      if (!entry.attributeId) continue;
      const group = entry.groupDisplayName ?? "Additional details";
      groups.set(group, [...(groups.get(group) ?? []), entry]);
    }
    return Array.from(groups.entries());
  }, [profile]);

  const changedAttributes = useMemo(() => {
    return Object.keys(attributes).filter((key) => stateKey(attributes[key]) !== stateKey(initialAttributes[key]));
  }, [attributes, initialAttributes]);

  function pickCategory(category: GoogleCategoryOption) {
    setCategoryQuery("");
    setCategoryResults([]);
    if (!primary) {
      setPrimary(category);
      return;
    }
    if (category.name === primary.name || additional.some((entry) => entry.name === category.name)) return;
    if (additional.length >= 9) {
      toast({ kind: "info", title: "Up to 9 additional categories", message: "Remove one before adding another." });
      return;
    }
    setAdditional([...additional, category]);
  }

  async function save() {
    if (!profile || !locationName) return;
    setSaving(true);
    setError(null);

    const updates: GoogleProfileUpdateInput = {};
    if (description !== (profile.location.description ?? "")) updates.description = description;
    if (phone !== (profile.location.phone ?? "")) updates.primaryPhone = phone;
    if (website !== (profile.location.websiteUri ?? "")) updates.websiteUri = website;
    if (primary) updates.primaryCategory = primary.name;
    if (additional.length > 0) updates.additionalCategories = additional.map((entry) => entry.name);
    updates.regularHours = { periods: periodsFromRows(days) };
    updates.specialHours = {
      specialHourPeriods: specialRows
        .filter((row) => row.startDate)
        .map((row) => ({
          startDate: row.startDate,
          closed: row.closed,
          ...(row.closed ? {} : { startTime: row.open, endTime: row.close }),
        })),
    };
    if (openStatus !== (profile.location.openInfo.status ?? "OPEN")) {
      updates.openStatus = openStatus as GoogleProfileUpdateInput["openStatus"];
    }

    try {
      const result = await updateProfile(locationName, updates, validateOnly);
      if (validateOnly) {
        toast({ kind: "success", title: "Google accepted the changes", message: "Nothing was saved — uncheck validation to publish." });
      } else {
        toast({ kind: "success", title: "Profile updated", message: "Your Google Business listing is being refreshed." });
        setProfile((current) => (current ? { ...current, location: result.location } : current));
      }

      if (changedAttributes.length > 0 && !validateOnly) {
        const attributeUpdates = changedAttributes.map((id) => {
          const state = attributes[id];
          if (state.type === "REPEATED_ENUM") {
            return { attributeId: id, valueType: state.type, repeatedEnumValue: state.value as string[] };
          }
          if (state.type === "BOOL") {
            return { attributeId: id, valueType: state.type, values: [state.value === "true"] };
          }
          return { attributeId: id, valueType: state.type, values: [String(state.value)] };
        });
        const remove = changedAttributes.filter((id) => {
          const value = attributes[id]?.value;
          return value === "" || (Array.isArray(value) && value.length === 0);
        });
        const cleaned = attributeUpdates.filter((update) => !remove.includes(update.attributeId));
        await updateAttributes({ locationName, updates: cleaned, remove, validateOnly: false });
        setInitialAttributes(attributes);
        toast({ kind: "success", title: "Attributes updated" });
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save the profile");
      toast({ kind: "error", title: "Save failed", message: err instanceof ApiError ? err.message : "Please try again." });
    } finally {
      setSaving(false);
    }
  }

  if (connectionLoading) return <PageLoader message="Checking Google Business connection…" minHeight="60vh" />;

  return (
    <div className="page page-wide">
      <header className="page-header">
        <div>
          <h1>Profile</h1>
          <p className="page-subtitle">Edit the information customers see on Google Search and Maps.</p>
        </div>
        <div className="page-actions">
          {locations.length > 0 && (
            <LocationSelect locations={locations} value={locationName} onChange={setLocationName} />
          )}
          {locationName && (
            <button type="button" className="ghost-btn" onClick={() => void load(true)} disabled={refreshing}>
              {refreshing ? <ButtonSpinner /> : <RefreshCw size={15} />} Refresh
            </button>
          )}
        </div>
      </header>

      <GoogleNav />

      {locations.length === 0 ? (
        <section className="card">
          <p className="muted">
            Connect Google Business Profile to edit your listing. <Link to="/integrations">Go to Integrations →</Link>
          </p>
        </section>
      ) : error && !profile ? (
        <div className="notice notice-danger">{error}</div>
      ) : loading && !profile ? (
        <PageLoader message="Loading profile…" />
      ) : profile ? (
        <>
          {error && <div className="notice notice-danger">{error}</div>}
          <WarningList warnings={profile.warnings} />

          <form
            className="google-profile-form"
            onSubmit={(event) => {
              event.preventDefault();
              void save();
            }}
          >
            <section className="card">
              <h2><MapPin size={18} /> Basics</h2>
              <div className="form-grid form-single">
                <label>
                  Business name
                  <input value={profile.location.title} readOnly disabled />
                </label>
                <label>
                  Description
                  <textarea
                    value={description}
                    onChange={(event) => setDescription(event.target.value)}
                    rows={5}
                    maxLength={750}
                    placeholder="Tell customers what makes your business special…"
                  />
                  <span className={`field-counter${Array.from(description).length > 700 ? " near-limit" : ""}`}>
                    {Array.from(description).length} / 750 · no links or HTML
                  </span>
                </label>
                <div className="form-grid" style={{ gap: "1rem" }}>
                  <label>
                    Primary phone
                    <input value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+1 555 123 4567" />
                  </label>
                  <label>
                    Website
                    <input value={website} onChange={(event) => setWebsite(event.target.value)} placeholder="https://example.com" />
                  </label>
                </div>
                <label>
                  Listing status
                  <select value={openStatus} onChange={(event) => setOpenStatus(event.target.value)}>
                    <option value="OPEN">Open</option>
                    <option value="CLOSED_TEMPORARILY">Temporarily closed</option>
                    <option value="CLOSED_PERMANENTLY">Permanently closed</option>
                  </select>
                </label>
              </div>
            </section>

            <section className="card">
              <h2><Sparkles size={18} /> Categories</h2>
              <div className="category-current">
                <span className="eyebrow">Primary</span>
                {primary ? (
                  <span className="category-chip primary">
                    {primary.displayName ?? primary.name}
                  </span>
                ) : (
                  <span className="muted small">Search below to set a primary category</span>
                )}
              </div>
              <div className="category-current">
                <span className="eyebrow">Additional</span>
                <div className="category-chips">
                  {additional.length === 0 && <span className="muted small">None yet</span>}
                  {additional.map((category) => (
                    <span key={category.name} className="category-chip">
                      {category.displayName ?? category.name}
                      <button
                        type="button"
                        onClick={() => setPrimary(category)}
                        title="Make primary"
                        aria-label={`Make ${category.displayName ?? category.name} primary`}
                      >
                        <Check size={12} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setAdditional(additional.filter((entry) => entry.name !== category.name))}
                        aria-label={`Remove ${category.displayName ?? category.name}`}
                      >
                        <X size={12} />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
              <div className="category-search">
                <Search size={15} />
                <input
                  value={categoryQuery}
                  onChange={(event) => setCategoryQuery(event.target.value)}
                  placeholder="Search Google categories (e.g. plumber, cafe)…"
                />
                {searchingCategories && <Loader2 size={15} className="animate-spin" />}
              </div>
              {categoryResults.length > 0 && (
                <ul className="category-results">
                  {categoryResults.map((category) => (
                    <li key={category.name}>
                      <button type="button" onClick={() => pickCategory(category)}>
                        {category.displayName ?? category.name}
                        <span>{category.name}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="card">
              <h2>Regular hours</h2>
              <div className="hours-grid">
                {days.map((row, index) => (
                  <div key={row.day} className={`hours-row${row.closed ? " is-closed" : ""}`}>
                    <label className="hours-day">
                      <input
                        type="checkbox"
                        checked={!row.closed}
                        onChange={(event) =>
                          setDays((current) =>
                            current.map((entry, i) => (i === index ? { ...entry, closed: !event.target.checked } : entry)),
                          )
                        }
                      />
                      {DAY_LABELS[row.day]}
                    </label>
                    <input
                      type="time"
                      value={row.open}
                      disabled={row.closed}
                      onChange={(event) =>
                        setDays((current) =>
                          current.map((entry, i) => (i === index ? { ...entry, open: event.target.value } : entry)),
                        )
                      }
                      aria-label={`${DAY_LABELS[row.day]} opening time`}
                    />
                    <span className="hours-sep">to</span>
                    <input
                      type="time"
                      value={row.close}
                      disabled={row.closed}
                      onChange={(event) =>
                        setDays((current) =>
                          current.map((entry, i) => (i === index ? { ...entry, close: event.target.value } : entry)),
                        )
                      }
                      aria-label={`${DAY_LABELS[row.day]} closing time`}
                    />
                    {row.closed && <span className="muted small">Closed</span>}
                  </div>
                ))}
              </div>
            </section>

            <section className="card">
              <h2>Special hours</h2>
              <p className="muted small">Holidays, closures and one-off opening times.</p>
              {specialRows.map((row, index) => (
                <div key={`${row.startDate}-${index}`} className="special-row">
                  <input
                    type="date"
                    value={row.startDate}
                    onChange={(event) =>
                      setSpecialRows((current) =>
                        current.map((entry, i) => (i === index ? { ...entry, startDate: event.target.value } : entry)),
                      )
                    }
                    aria-label="Special date"
                  />
                  <label className="inline-check">
                    <input
                      type="checkbox"
                      checked={row.closed}
                      onChange={(event) =>
                        setSpecialRows((current) =>
                          current.map((entry, i) => (i === index ? { ...entry, closed: event.target.checked } : entry)),
                        )
                      }
                    />
                    Closed
                  </label>
                  {!row.closed && (
                    <>
                      <input
                        type="time"
                        value={row.open}
                        onChange={(event) =>
                          setSpecialRows((current) =>
                            current.map((entry, i) => (i === index ? { ...entry, open: event.target.value } : entry)),
                          )
                        }
                        aria-label="Special opening time"
                      />
                      <span className="hours-sep">to</span>
                      <input
                        type="time"
                        value={row.close}
                        onChange={(event) =>
                          setSpecialRows((current) =>
                            current.map((entry, i) => (i === index ? { ...entry, close: event.target.value } : entry)),
                          )
                        }
                        aria-label="Special closing time"
                      />
                    </>
                  )}
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => setSpecialRows((current) => current.filter((_, i) => i !== index))}
                    aria-label="Remove special hours"
                  >
                    <X size={15} />
                  </button>
                </div>
              ))}
              <button
                type="button"
                className="secondary-btn"
                onClick={() => setSpecialRows([...specialRows, { startDate: "", closed: true, open: "09:00", close: "17:00" }])}
              >
                Add special date
              </button>
            </section>

            {attributeGroups.length > 0 && (
              <section className="card">
                <h2>
                  Attributes
                  {changedAttributes.length > 0 && <span className="badge badge-pending">{changedAttributes.length} changed</span>}
                </h2>
                <p className="muted small">Amenities and service options shown on your listing.</p>
                {(showAllAttributes ? attributeGroups : attributeGroups.slice(0, 3)).map(([group, entries]) => (
                  <div key={group} className="attribute-group">
                    <h3>{group}</h3>
                    <div className="form-grid">
                      {entries.map((entry) => {
                        const id = entry.attributeId ?? "";
                        const state = attributes[id];
                        if (!state) return null;
                        const label = entry.displayName ?? id;
                        return (
                          <label key={id}>
                            {label}
                            {state.type === "BOOL" ? (
                              <select
                                value={String(state.value)}
                                onChange={(event) =>
                                  setAttributes((current) => ({
                                    ...current,
                                    [id]: { ...state, value: event.target.value },
                                  }))
                                }
                              >
                                <option value="">Not set</option>
                                <option value="true">Yes</option>
                                <option value="false">No</option>
                              </select>
                            ) : state.type === "REPEATED_ENUM" ? (
                              <span className="chip-toggle-group">
                                {(entry.valueMetadata ?? []).map((option) => {
                                  const selectedValues = Array.isArray(state.value) ? state.value : [];
                                  const active = selectedValues.includes(option.value ?? "");
                                  return (
                                    <button
                                      key={option.value}
                                      type="button"
                                      className={`metric-chip${active ? " active" : ""}`}
                                      onClick={() =>
                                        setAttributes((current) => ({
                                          ...current,
                                          [id]: {
                                            ...state,
                                            value: active
                                              ? selectedValues.filter((value) => value !== option.value)
                                              : [...selectedValues, option.value ?? ""],
                                          },
                                        }))
                                      }
                                      aria-pressed={active}
                                    >
                                      {option.displayName ?? option.value}
                                    </button>
                                  );
                                })}
                              </span>
                            ) : entry.valueType === "ENUM" ? (
                              <select
                                value={String(state.value)}
                                onChange={(event) =>
                                  setAttributes((current) => ({
                                    ...current,
                                    [id]: { ...state, value: event.target.value },
                                  }))
                                }
                              >
                                <option value="">Not set</option>
                                {(entry.valueMetadata ?? []).map((option) => (
                                  <option key={option.value} value={option.value}>
                                    {option.displayName ?? option.value}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <input
                                value={String(state.value)}
                                onChange={(event) =>
                                  setAttributes((current) => ({
                                    ...current,
                                    [id]: { ...state, value: event.target.value },
                                  }))
                                }
                                placeholder={`${state.type} value`}
                              />
                            )}
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ))}
                {attributeGroups.length > 3 && (
                  <button type="button" className="link-btn" onClick={() => setShowAllAttributes((value) => !value)}>
                    {showAllAttributes ? "Show fewer attributes" : `Show all ${attributeGroups.length} groups`}
                  </button>
                )}
              </section>
            )}

            <div className="google-form-actions">
              <label className="inline-check">
                <input type="checkbox" checked={validateOnly} onChange={(event) => setValidateOnly(event.target.checked)} />
                Validate with Google without publishing
              </label>
              <button type="submit" className="primary-btn" disabled={saving}>
                {saving && <ButtonSpinner />}
                {saving ? "Saving…" : validateOnly ? "Validate changes" : "Save changes"}
              </button>
            </div>
          </form>
        </>
      ) : null}
    </div>
  );
}
