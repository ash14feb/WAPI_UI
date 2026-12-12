import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import { api, ApiError, API_URL, asArray, getAccessToken, refreshSession } from "../api/client";
import type { Contact } from "../api/types";
import { PageLoader, ButtonSpinner } from "../components/Loader";
import { Modal } from "../components/Modal";
import {
  Users,
  UserPlus,
  Search,
  Smartphone,
  Mail,
  Edit3,
  Trash2,
  ShieldCheck,
  AlertCircle,
  Ban,
  FolderPlus,
  Tag,
  Upload,
  Download,
  FileSpreadsheet,
  Calendar,
  Plus,
  X,
} from "lucide-react";

interface Draft {
  phone: string;
  name: string;
  email: string;
  groups: string;
  labels: string;
}

interface GroupRow {
  id: string;
  name: string;
  kind: string;
  contactCount: number;
}

interface LabelRow {
  id: string;
  name: string;
  color: string;
  contactCount: number;
}

interface ImportResult {
  created: number;
  updated: number;
  skipped: number;
  errors: string[];
}

type RangePreset = "all" | "today" | "yesterday" | "month" | "lastMonth" | "custom";

const EMPTY: Draft = { phone: "", name: "", email: "", groups: "", labels: "" };

const SOURCE_LABEL: Record<string, string> = {
  MANUAL: "Manual",
  INBOUND: "Inbound message",
  API: "Public API",
  DASHBOARD: "Dashboard",
  CAMPAIGN: "Campaign",
  IMPORT: "Excel import",
  STORE_QR: "Store QR",
};

function sourceLabel(source?: string | null): string {
  return source ? SOURCE_LABEL[source] ?? source : "Manual";
}

function formatAdded(value?: string): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
}

function rangeBounds(
  range: RangePreset,
  customFrom: string,
  customTo: string,
): { from?: string; to?: string } {
  const now = new Date();
  const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const endOfDay = (date: Date) =>
    new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999);
  switch (range) {
    case "today":
      return { from: startOfDay(now).toISOString(), to: now.toISOString() };
    case "yesterday": {
      const yesterday = new Date(now);
      yesterday.setDate(yesterday.getDate() - 1);
      return { from: startOfDay(yesterday).toISOString(), to: endOfDay(yesterday).toISOString() };
    }
    case "month":
      return { from: new Date(now.getFullYear(), now.getMonth(), 1).toISOString(), to: now.toISOString() };
    case "lastMonth": {
      const first = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const last = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999);
      return { from: first.toISOString(), to: last.toISOString() };
    }
    case "custom": {
      const from = customFrom ? new Date(`${customFrom}T00:00:00`) : undefined;
      const to = customTo ? new Date(`${customTo}T23:59:59.999`) : undefined;
      return {
        ...(from && !Number.isNaN(from.getTime()) ? { from: from.toISOString() } : {}),
        ...(to && !Number.isNaN(to.getTime()) ? { to: to.toISOString() } : {}),
      };
    }
    default:
      return {};
  }
}

function hasTag(tags: string | null | undefined, tag: string): boolean {
  return (tags ?? "")
    .split(",")
    .some((t) => t.trim().toLowerCase() === tag.toLowerCase());
}

/** Returns the tag list with `opted_out` removed (or null when nothing remains). */
function tagsWithoutOptOut(tags: string | null | undefined): string | undefined {
  const next = (tags ?? "")
    .split(",")
    .map((t) => t.trim())
    .filter((t) => t && t.toLowerCase() !== "opted_out");
  return next.join(",");
}

const AVATAR_COLORS = [
  "var(--info-bg)", "var(--warning-bg)", "var(--success-bg)", "var(--accent-light)", "var(--danger-bg)", "#e6f7f2"
];
const AVATAR_TEXT = [
  "var(--info)", "var(--warning)", "var(--success)", "var(--brand-secondary)", "var(--danger)", "var(--brand-primary)"
];

function getAvatarColors(name: string) {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  const idx = Math.abs(hash) % AVATAR_COLORS.length;
  return { bg: AVATAR_COLORS[idx], text: AVATAR_TEXT[idx] };
}

async function downloadFile(path: string, fallbackName: string): Promise<void> {
  const request = () =>
    fetch(`${API_URL}${path}`, {
      headers: getAccessToken() ? { Authorization: `Bearer ${getAccessToken()}` } : {},
    });
  let res = await request();
  if (res.status === 401 && (await refreshSession())) {
    res = await request();
  }
  if (!res.ok) {
    let message = `Download failed (${res.status})`;
    try {
      const json = (await res.json()) as { error?: { message?: string }; message?: string };
      message = json.error?.message ?? json.message ?? message;
    } catch {
      // non-JSON error body — keep the status message
    }
    throw new ApiError("DOWNLOAD_FAILED", message, res.status);
  }
  const blob = await res.blob();
  const disposition = res.headers.get("content-disposition") ?? "";
  const match = /filename="?([^";]+)"?/i.exec(disposition);
  const name = match?.[1] ?? fallbackName;
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

const selectStyle = { padding: "0.45rem 0.6rem", borderRadius: "8px", border: "1px solid var(--border)" };

export function ContactsPage() {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [editing, setEditing] = useState<Contact | null>(null);
  const [busy, setBusy] = useState(false);
  const [showForm, setShowForm] = useState(false);

  const [groups, setGroups] = useState<GroupRow[]>([]);
  const [labels, setLabels] = useState<LabelRow[]>([]);
  const [range, setRange] = useState<RangePreset>("all");
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [groupFilter, setGroupFilter] = useState("");
  const [labelFilter, setLabelFilter] = useState("");
  const [exporting, setExporting] = useState(false);

  const [showGroups, setShowGroups] = useState(false);
  const [newGroupName, setNewGroupName] = useState("");
  const [groupBusy, setGroupBusy] = useState(false);
  const [groupError, setGroupError] = useState<string | null>(null);

  const [showImport, setShowImport] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [importResult, setImportResult] = useState<ImportResult | null>(null);
  const [fileKey, setFileKey] = useState(0);

  const refreshMeta = useCallback(async () => {
    try {
      const [groupRows, labelRows] = await Promise.all([
        api<GroupRow[] | { items: GroupRow[] }>("/api/v1/contacts/groups"),
        api<LabelRow[] | { items: LabelRow[] }>("/api/v1/contacts/labels"),
      ]);
      setGroups(asArray(groupRows));
      setLabels(asArray(labelRows));
    } catch {
      // filters still work without the metadata lists
    }
  }, []);

  const buildQuery = useCallback(
    (q: string) => {
      const params = new URLSearchParams();
      if (q.trim()) params.set("search", q.trim());
      if (groupFilter) params.set("groupId", groupFilter);
      if (labelFilter) params.set("label", labelFilter);
      params.set("take", "500");
      const { from, to } = rangeBounds(range, customFrom, customTo);
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      const query = params.toString();
      return query ? `?${query}` : "";
    },
    [groupFilter, labelFilter, range, customFrom, customTo],
  );

  const load = useCallback(
    async (q: string) => {
      setLoading(true);
      try {
        setContacts(
          asArray(
            await api<Contact[] | { items: Contact[] }>(`/api/v1/contacts${buildQuery(q)}`),
          ),
        );
        setError(null);
      } catch (err) {
        setError(err instanceof ApiError ? err.message : "Failed to load contacts");
      } finally {
        setLoading(false);
      }
    },
    [buildQuery],
  );

  useEffect(() => {
    const timer = setTimeout(() => void load(search), 300);
    return () => clearTimeout(timer);
  }, [search, load]);

  useEffect(() => {
    void refreshMeta();
  }, [refreshMeta]);

  const filtersActive =
    range !== "all" || Boolean(groupFilter) || Boolean(labelFilter) || Boolean(search.trim());

  const phoneValid = /^\+?[1-9]\d{6,14}$/.test(draft.phone.trim());
  const emailValid = !draft.email.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email.trim());
  const selectedGroupNames = new Set(
    draft.groups
      .split(",")
      .map((name) => name.trim().toLowerCase())
      .filter(Boolean),
  );

  function toggleDraftGroup(name: string) {
    const current = draft.groups
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);
    const lower = name.toLowerCase();
    const next = current.some((part) => part.toLowerCase() === lower)
      ? current.filter((part) => part.toLowerCase() !== lower)
      : [...current, name];
    setDraft({ ...draft, groups: next.join(", ") });
    setFormError(null);
  }

  // Check if phone number already exists in contacts
  const phoneClean = draft.phone.trim().replace(/\D/g, "");
  const isDuplicatePhone =
    phoneClean.length >= 7 &&
    contacts.some((c) => {
      if (editing && c.id === editing.id) return false;
      const cClean = c.phone.replace(/\D/g, "");
      return cClean === phoneClean || c.phone.trim() === draft.phone.trim();
    });

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (isDuplicatePhone) {
      setFormError("This phone number is already present in your audience contacts.");
      return;
    }
    if (!phoneValid || !emailValid || busy) return;
    setBusy(true);
    setFormError(null);
    setNotice(null);
    try {
      const splitList = (raw: string) =>
        raw
          .split(",")
          .map((part) => part.trim())
          .filter(Boolean);
      const body = JSON.stringify({
        phone: draft.phone.trim(),
        name: draft.name.trim() || undefined,
        email: draft.email.trim() || undefined,
        groups: splitList(draft.groups),
        labels: splitList(draft.labels),
      });
      if (editing) {
        await api(`/api/v1/contacts/${editing.id}`, { method: "PUT", body });
        setNotice("Contact updated successfully.");
      } else {
        await api("/api/v1/contacts", { method: "POST", body });
        setNotice("Contact added to audience list.");
      }
      setDraft(EMPTY);
      setEditing(null);
      setFormError(null);
      setShowForm(false);
      await Promise.all([load(search), refreshMeta()]);
    } catch (err) {
      // Show validation error inside the modal screen only, not on the previous screen!
      const msg = err instanceof ApiError ? err.message : "Failed to save contact";
      setFormError(msg);
    } finally {
      setBusy(false);
    }
  }

  function startEdit(c: Contact) {
    setEditing(c);
    setDraft({
      phone: c.phone,
      name: c.name ?? "",
      email: c.email ?? "",
      groups: (c.groups ?? []).map((group) => group.name).join(", "),
      labels: (c.labels ?? []).map((label) => label.name).join(", "),
    });
    setShowForm(true);
    setFormError(null);
    setError(null);
    setNotice(null);
  }

  function cancelEdit() {
    setEditing(null);
    setDraft(EMPTY);
    setFormError(null);
    setShowForm(false);
  }

  async function onDelete(c: Contact) {
    const label = c.name || c.profileName || c.phone;
    if (!window.confirm(`Delete ${label}? Associated conversation history will also be removed.`)) {
      return;
    }
    setError(null);
    setNotice(null);
    try {
      await api(`/api/v1/contacts/${c.id}`, { method: "DELETE" });
      setNotice("Contact deleted.");
      if (editing?.id === c.id) cancelEdit();
      await load(search);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Delete failed");
    }
  }

  async function onResubscribe(c: Contact) {
    setError(null);
    setNotice(null);
    try {
      await api(`/api/v1/contacts/${c.id}`, {
        method: "PUT",
        body: JSON.stringify({ tags: tagsWithoutOptOut(c.tags) ?? "" }),
      });
      setNotice(`${c.name || c.profileName || c.phone} can receive WhatsApp messages again.`);
      await load(search);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Re-subscribe failed");
    }
  }

  async function onCreateGroup(e: FormEvent) {
    e.preventDefault();
    const name = newGroupName.trim();
    if (!name || groupBusy) return;
    setGroupBusy(true);
    setGroupError(null);
    try {
      await api("/api/v1/contacts/groups", { method: "POST", body: JSON.stringify({ name }) });
      setNewGroupName("");
      await refreshMeta();
    } catch (err) {
      setGroupError(err instanceof ApiError ? err.message : "Failed to create group");
    } finally {
      setGroupBusy(false);
    }
  }

  async function onDeleteGroup(group: GroupRow) {
    if (!window.confirm(`Delete group "${group.name}"? Contacts stay in the audience and remain in their other groups.`)) {
      return;
    }
    setGroupError(null);
    try {
      await api(`/api/v1/contacts/groups/${group.id}`, { method: "DELETE" });
      if (groupFilter === group.id) setGroupFilter("");
      await Promise.all([refreshMeta(), load(search)]);
    } catch (err) {
      setGroupError(err instanceof ApiError ? err.message : "Failed to delete group");
    }
  }

  async function onExport() {
    setExporting(true);
    setError(null);
    try {
      const stamp = new Date().toISOString().slice(0, 10);
      await downloadFile(`/api/v1/contacts/export${buildQuery(search)}`, `unifylead-contacts-${stamp}.xlsx`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Export failed");
    } finally {
      setExporting(false);
    }
  }

  async function onDownloadTemplate() {
    setImportError(null);
    try {
      await downloadFile("/api/v1/contacts/import/template", "unifylead-contacts-template.xlsx");
    } catch (err) {
      setImportError(err instanceof ApiError ? err.message : "Template download failed");
    }
  }

  async function onImport() {
    if (!importFile || importing) return;
    setImporting(true);
    setImportError(null);
    setImportResult(null);
    try {
      const form = new FormData();
      form.append("file", importFile);
      const request = () => {
        const token = getAccessToken();
        return fetch(`${API_URL}/api/v1/contacts/import`, {
          method: "POST",
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          body: form,
        });
      };
      let res = await request();
      if (res.status === 401 && (await refreshSession())) {
        res = await request();
      }
      const json = (await res.json().catch(() => null)) as
        | { success?: boolean; data?: ImportResult; error?: { message?: string } }
        | null;
      if (!res.ok || !json?.success || !json.data) {
        throw new ApiError(
          "IMPORT_FAILED",
          json?.error?.message ?? `Import failed (${res.status})`,
          res.status,
        );
      }
      setImportResult(json.data);
      setImportFile(null);
      setFileKey((key) => key + 1);
      await Promise.all([load(search), refreshMeta()]);
    } catch (err) {
      setImportError(err instanceof ApiError ? err.message : "Import failed");
    } finally {
      setImporting(false);
    }
  }

  function clearFilters() {
    setSearch("");
    setRange("all");
    setCustomFrom("");
    setCustomTo("");
    setGroupFilter("");
    setLabelFilter("");
  }

  return (
    <div className="page page-wide">
      <header className="page-header">
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", marginBottom: "0.25rem" }}>
            <span
              style={{
                fontSize: "0.75rem",
                fontWeight: 700,
                color: "var(--brand-teal)",
                textTransform: "uppercase",
                letterSpacing: "0.08em",
                background: "var(--accent-light)",
                padding: "0.2rem 0.5rem",
                borderRadius: "6px",
              }}
            >
              Audience Directory
            </span>
            <span style={{ fontSize: "0.75rem", color: "var(--text-subtle)" }}>•</span>
            <span style={{ fontSize: "0.75rem", color: "var(--text-muted)", fontWeight: 500 }}>
              {contacts.length} Contacts
            </span>
          </div>
          <h1>Audience Contacts</h1>
          <p className="muted small" style={{ margin: "0.25rem 0 0" }}>
            Manage groups, labels and the opted-in audience used for conversational support and targeted broadcasts.
          </p>
        </div>

        <div className="page-actions" style={{ flexWrap: "wrap" }}>
          <button className="secondary-btn" onClick={() => { setShowGroups(true); setGroupError(null); }}>
            <FolderPlus size={16} />
            <span>Groups</span>
          </button>
          <button className="secondary-btn" onClick={() => { setShowImport(true); setImportError(null); setImportResult(null); }}>
            <Upload size={16} />
            <span>Import</span>
          </button>
          <button className="secondary-btn" onClick={() => void onExport()} disabled={exporting}>
            {exporting ? <ButtonSpinner size={14} /> : <Download size={16} />}
            <span>{exporting ? "Exporting…" : "Export"}</span>
          </button>
          <button
            className="primary-btn"
            onClick={() => {
              cancelEdit();
              setShowForm(true);
              setFormError(null);
              setError(null);
            }}
          >
            <UserPlus size={16} />
            <span>Add Contact</span>
          </button>
        </div>
      </header>

      {error && <div className="error">{error}</div>}
      {notice && <div className="notice">{notice}</div>}

      <section className="card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem", flexWrap: "wrap", gap: "0.75rem" }}>
          <h2>
            <Users size={18} color="var(--brand-teal)" />
            <span>Contacts ({contacts.length})</span>
          </h2>

          <div className="search-box" style={{ width: "320px", margin: 0 }}>
            <div className="search-box-inner">
              <Search size={14} className="search-box-icon" />
              <input
                type="search"
                placeholder="Search name, phone or email…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "0.6rem",
            flexWrap: "wrap",
            marginBottom: "1rem",
            padding: "0.75rem",
            background: "var(--bg-subtle, #f7faf9)",
            border: "1px solid var(--border)",
            borderRadius: "10px",
          }}
        >
          <span style={{ display: "flex", alignItems: "center", gap: "0.35rem", fontSize: "0.8rem", fontWeight: 600, color: "var(--text-muted)" }}>
            <Calendar size={14} />
            <span>Added</span>
          </span>
          <select value={range} onChange={(e) => setRange(e.target.value as RangePreset)} style={selectStyle} aria-label="Added date range">
            <option value="all">All time</option>
            <option value="today">Today</option>
            <option value="yesterday">Yesterday</option>
            <option value="month">This month</option>
            <option value="lastMonth">Last month</option>
            <option value="custom">Custom range…</option>
          </select>
          {range === "custom" && (
            <>
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                style={selectStyle}
                aria-label="From date"
              />
              <span className="muted small">to</span>
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                style={selectStyle}
                aria-label="To date"
              />
            </>
          )}

          <span style={{ display: "flex", alignItems: "center", gap: "0.35rem", fontSize: "0.8rem", fontWeight: 600, color: "var(--text-muted)", marginLeft: "0.5rem" }}>
            <FolderPlus size={14} />
            <span>Group</span>
          </span>
          <select value={groupFilter} onChange={(e) => setGroupFilter(e.target.value)} style={selectStyle} aria-label="Filter by group">
            <option value="">All groups</option>
            <option value="none">Ungrouped</option>
            {groups.map((group) => (
              <option key={group.id} value={group.id}>
                {group.name} ({group.contactCount})
              </option>
            ))}
          </select>

          <span style={{ display: "flex", alignItems: "center", gap: "0.35rem", fontSize: "0.8rem", fontWeight: 600, color: "var(--text-muted)", marginLeft: "0.5rem" }}>
            <Tag size={14} />
            <span>Label</span>
          </span>
          <select value={labelFilter} onChange={(e) => setLabelFilter(e.target.value)} style={selectStyle} aria-label="Filter by label">
            <option value="">All labels</option>
            {labels.map((label) => (
              <option key={label.id} value={label.name}>
                {label.name} ({label.contactCount})
              </option>
            ))}
          </select>

          {filtersActive && (
            <button className="ghost-btn" style={{ fontSize: "0.78rem", color: "var(--danger)", display: "flex", alignItems: "center", gap: "0.25rem" }} onClick={clearFilters}>
              <X size={13} />
              <span>Clear</span>
            </button>
          )}
        </div>

        {loading ? (
          <PageLoader
            message="Loading customer contacts…"
            description="Searching and retrieving verified WhatsApp contacts directory"
            minHeight="260px"
          />
        ) : contacts.length === 0 ? (
          <div className="center muted" style={{ flexDirection: "column", gap: "0.75rem", padding: "3.5rem 1rem" }}>
            <Users size={36} color="var(--border)" />
            <span style={{ fontWeight: 600, color: "var(--text-muted)" }}>No contacts found</span>
            <span className="tiny">
              {filtersActive
                ? "No contacts match the current filters. Try clearing them."
                : 'Click "Add Contact", import an Excel file, or receive an inbound customer message to populate this directory.'}
            </span>
          </div>
        ) : (
          <div className="table-container">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Customer Profile</th>
                  <th>WhatsApp Number</th>
                  <th>Email Address</th>
                  <th>Groups</th>
                  <th>Labels</th>
                  <th>Source</th>
                  <th>Added</th>
                  <th>Verification</th>
                  <th style={{ textAlign: "right" }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {contacts.map((c) => {
                  const name = c.name || c.profileName || "Unknown Customer";
                  const initial = name.charAt(0).toUpperCase();
                  const { bg, text } = getAvatarColors(name);
                  const optedOut = hasTag(c.tags, "opted_out");

                  return (
                    <tr key={c.id}>
                      <td>
                        <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
                          <div
                            style={{
                              width: "36px",
                              height: "36px",
                              borderRadius: "50%",
                              background: bg,
                              color: text,
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              fontWeight: 700,
                              fontSize: "0.875rem",
                              flexShrink: 0,
                            }}
                          >
                            {initial}
                          </div>
                          <div>
                            <div style={{ fontWeight: 600, color: "var(--text)" }}>{name}</div>
                            {c.profileName && c.name && (
                              <div className="muted tiny">WA: {c.profileName}</div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td>
                        <div style={{ display: "flex", alignItems: "center", gap: "0.35rem", fontFamily: "var(--font-mono)", color: "var(--text)" }}>
                          <Smartphone size={14} color="var(--brand-teal)" />
                          <span>{c.phone}</span>
                        </div>
                      </td>
                      <td>
                        {c.email ? (
                          <div style={{ display: "flex", alignItems: "center", gap: "0.35rem", color: "var(--text-muted)", fontSize: "0.8125rem" }}>
                            <Mail size={13} color="var(--text-subtle)" />
                            <span>{c.email}</span>
                          </div>
                        ) : (
                          <span className="muted small">—</span>
                        )}
                      </td>
                      <td>
                        {c.groups && c.groups.length > 0 ? (
                          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.25rem" }}>
                            {c.groups.map((group) => (
                              <span
                                key={group.id}
                                className="badge"
                                style={{
                                  fontSize: "0.6875rem",
                                  background: group.kind === "STORE_QR" ? "var(--info-bg)" : "var(--accent-light)",
                                  color: group.kind === "STORE_QR" ? "var(--info)" : "var(--brand-teal)",
                                  border: "1px solid var(--border)",
                                }}
                              >
                                <FolderPlus size={11} />
                                <span>{group.name}</span>
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="muted small">—</span>
                        )}
                      </td>
                      <td>
                        {c.labels && c.labels.length > 0 ? (
                          <div style={{ display: "flex", flexWrap: "wrap", gap: "0.25rem" }}>
                            {c.labels.map((label) => (
                              <span
                                key={label.id}
                                className="badge"
                                style={{
                                  fontSize: "0.6875rem",
                                  background: "var(--accent-light)",
                                  color: "var(--brand-teal)",
                                  border: "1px solid var(--border)",
                                }}
                              >
                                <Tag size={10} />
                                <span>{label.name}</span>
                              </span>
                            ))}
                          </div>
                        ) : (
                          <span className="muted small">—</span>
                        )}
                      </td>
                      <td>
                        <div style={{ fontSize: "0.8125rem", fontWeight: 600, color: "var(--text-muted)" }}>
                          {sourceLabel(c.source)}
                        </div>
                        {c.sourceTemplateName && (
                          <div className="muted tiny" title="Template that introduced this contact">
                            via {c.sourceTemplateName}
                          </div>
                        )}
                      </td>
                      <td>
                        <span className="muted small" style={{ whiteSpace: "nowrap" }}>
                          {formatAdded(c.createdAt)}
                        </span>
                      </td>
                      <td>
                        {optedOut ? (
                          <span
                            className="badge"
                            title="Replied STOP — all outbound WhatsApp sends to this contact are suppressed"
                            style={{
                              fontSize: "0.6875rem",
                              background: "var(--danger-bg)",
                              color: "var(--danger)",
                              border: "1px solid var(--danger-border)",
                            }}
                          >
                            <Ban size={11} />
                            <span>Opted Out</span>
                          </span>
                        ) : (
                          <span className="badge badge-approved" style={{ fontSize: "0.6875rem" }}>
                            <ShieldCheck size={11} />
                            <span>Opted In</span>
                          </span>
                        )}
                      </td>
                      <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                        <div style={{ display: "flex", gap: "0.5rem", justifyContent: "flex-end" }}>
                          {optedOut && (
                            <button
                              className="secondary-btn"
                              style={{ padding: "0.35rem 0.6rem", fontSize: "0.75rem" }}
                              onClick={() => void onResubscribe(c)}
                              title="Remove the opt-out and allow messaging again"
                            >
                              <ShieldCheck size={13} />
                              <span>Re-subscribe</span>
                            </button>
                          )}
                          <button
                            className="secondary-btn"
                            style={{ padding: "0.35rem 0.6rem", fontSize: "0.75rem" }}
                            onClick={() => startEdit(c)}
                            title="Edit Contact"
                          >
                            <Edit3 size={13} />
                            <span>Edit</span>
                          </button>
                          <button
                            className="ghost-btn"
                            style={{ padding: "0.35rem 0.6rem", fontSize: "0.75rem", color: "var(--danger)" }}
                            onClick={() => void onDelete(c)}
                            title="Delete Contact"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Edit / Create Contact Modal */}
      {showForm && (
        <Modal
          className="modal-narrow"
          icon={<UserPlus size={18} color="var(--brand-teal)" />}
          title={editing ? "Edit Audience Contact" : "Add Audience Contact"}
          onClose={() => !busy && cancelEdit()}
        >
            {formError && (
              <div
                className="error"
                style={{
                  marginBottom: "1rem",
                  display: "flex",
                  alignItems: "center",
                  gap: "0.5rem",
                  fontSize: "0.84rem",
                  padding: "0.65rem 0.85rem",
                  borderRadius: "8px",
                  background: "var(--danger-bg)",
                  border: "1px solid var(--danger-border)",
                  color: "var(--danger)",
                }}
              >
                <AlertCircle size={16} style={{ flexShrink: 0 }} />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={onSubmit} className="form-grid form-single" noValidate>
              <label>
                Phone Number (E.164 digits, e.g. 15553829920 or 919986439557)
                <input
                  value={draft.phone}
                  onChange={(e) => {
                    setDraft({ ...draft, phone: e.target.value });
                    setFormError(null);
                  }}
                  required
                  disabled={busy}
                  placeholder="e.g. 15553829920"
                  style={isDuplicatePhone ? { borderColor: "var(--danger)" } : undefined}
                />
                {isDuplicatePhone && (
                  <span className="field-error" style={{ color: "var(--danger)", fontWeight: 600 }}>
                    This phone number is already present in your audience contacts.
                  </span>
                )}
                {draft.phone && !phoneValid && !isDuplicatePhone && (
                  <span className="field-error">Digits only with country code, E.164 formatted.</span>
                )}
              </label>

              <label>
                Full Name (Optional)
                <input
                  value={draft.name}
                  onChange={(e) => {
                    setDraft({ ...draft, name: e.target.value });
                    setFormError(null);
                  }}
                  placeholder="e.g. Maya Lin"
                  maxLength={120}
                  disabled={busy}
                />
              </label>

              <label>
                Email Address (Optional)
                <input
                  type="email"
                  value={draft.email}
                  onChange={(e) => {
                    setDraft({ ...draft, email: e.target.value });
                    setFormError(null);
                  }}
                  placeholder="maya@example.com"
                  disabled={busy}
                />
                {draft.email.trim() && !emailValid && (
                  <span className="field-error">Enter a valid email address.</span>
                )}
              </label>

              <label>
                Groups (Optional, comma separated)
                <input
                  value={draft.groups}
                  onChange={(e) => {
                    setDraft({ ...draft, groups: e.target.value });
                    setFormError(null);
                  }}
                  placeholder="e.g. VIP customers, repeat buyer"
                  maxLength={400}
                  disabled={busy}
                  list="contact-group-options"
                />
                <datalist id="contact-group-options">
                  {groups.map((group) => (
                    <option key={group.id} value={group.name} />
                  ))}
                </datalist>
                {groups.length > 0 && (
                  <div style={{ display: "flex", flexWrap: "wrap", gap: "0.35rem", marginTop: "0.4rem" }}>
                    {groups.map((group) => {
                      const selected = selectedGroupNames.has(group.name.toLowerCase());
                      return (
                        <button
                          key={group.id}
                          type="button"
                          onClick={() => toggleDraftGroup(group.name)}
                          disabled={busy}
                          title={selected ? `Remove ${group.name}` : `Add ${group.name}`}
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "0.25rem",
                            padding: "0.22rem 0.5rem",
                            borderRadius: "999px",
                            border: `1px solid ${selected ? "var(--brand-teal)" : "var(--border)"}`,
                            background: selected ? "var(--accent-light)" : "transparent",
                            color: selected ? "var(--brand-teal)" : "var(--text-muted)",
                            fontSize: "0.72rem",
                            fontWeight: 600,
                            cursor: busy ? "default" : "pointer",
                          }}
                        >
                          {selected ? <X size={11} /> : <Plus size={11} />}
                          <span>{group.name}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
                <span className="muted tiny">
                  Click a group to toggle it. A contact can belong to several groups; typing a new name creates it.
                </span>
              </label>

              <label>
                Labels (Optional, comma separated)
                <input
                  value={draft.labels}
                  onChange={(e) => setDraft({ ...draft, labels: e.target.value })}
                  placeholder="e.g. vip, repeat buyer"
                  maxLength={400}
                  disabled={busy}
                />
                <span className="muted tiny">Labels are shared across the audience for broadcast filtering.</span>
              </label>

              <div className="modal-actions" style={{ marginTop: "1rem" }}>
                <button type="button" className="secondary-btn" onClick={cancelEdit}>
                  Cancel
                </button>
                <button
                  type="submit"
                  className="primary-btn"
                  disabled={busy || !phoneValid || !emailValid || isDuplicatePhone}
                >
                  {busy ? (
                    <>
                      <ButtonSpinner size={14} />
                      <span>Saving…</span>
                    </>
                  ) : editing ? (
                    "Save Changes"
                  ) : (
                    "Add to Audience"
                  )}
                </button>
              </div>
            </form>
        </Modal>
      )}

      {/* Groups Modal */}
      {showGroups && (
        <Modal
          className="modal-narrow"
          icon={<FolderPlus size={18} color="var(--brand-teal)" />}
          title="Audience Groups"
          onClose={() => !groupBusy && setShowGroups(false)}
        >
          <p className="muted small" style={{ marginTop: 0 }}>
            Groups organise the broadcast audience and a contact can belong to several. Store QR is created
            automatically when customers register through an invite QR code.
          </p>

          {groupError && (
            <div className="error" style={{ marginBottom: "0.75rem", fontSize: "0.82rem", padding: "0.6rem 0.8rem", borderRadius: "8px" }}>
              {groupError}
            </div>
          )}

          <form onSubmit={onCreateGroup} style={{ display: "flex", gap: "0.5rem", marginBottom: "1rem" }}>
            <input
              value={newGroupName}
              onChange={(e) => {
                setNewGroupName(e.target.value);
                setGroupError(null);
              }}
              placeholder="New group name"
              maxLength={80}
              disabled={groupBusy}
              style={{ flex: 1 }}
            />
            <button type="submit" className="primary-btn" disabled={!newGroupName.trim() || groupBusy}>
              {groupBusy ? <ButtonSpinner size={14} /> : <Plus size={15} />}
              <span>Create</span>
            </button>
          </form>

          <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem", maxHeight: "300px", overflowY: "auto" }}>
            {groups.length === 0 ? (
              <div className="muted small" style={{ padding: "0.75rem 0", textAlign: "center" }}>
                No groups yet.
              </div>
            ) : (
              groups.map((group) => (
                <div
                  key={group.id}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "0.5rem",
                    padding: "0.55rem 0.7rem",
                    border: "1px solid var(--border)",
                    borderRadius: "8px",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                    <FolderPlus size={15} color="var(--brand-teal)" />
                    <span style={{ fontWeight: 600 }}>{group.name}</span>
                    {group.kind === "STORE_QR" && (
                      <span className="badge" style={{ fontSize: "0.65rem", background: "var(--info-bg)", color: "var(--info)" }}>
                        System
                      </span>
                    )}
                    <span className="muted tiny">{group.contactCount} contacts</span>
                  </div>
                  {group.kind !== "STORE_QR" && (
                    <button
                      className="ghost-btn"
                      style={{ color: "var(--danger)", padding: "0.25rem" }}
                      onClick={() => void onDeleteGroup(group)}
                      title="Delete group"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
              ))
            )}
          </div>
        </Modal>
      )}

      {/* Import Modal */}
      {showImport && (
        <Modal
          className="modal-narrow"
          icon={<FileSpreadsheet size={18} color="var(--brand-teal)" />}
          title="Import Contacts from Excel"
          onClose={() => !importing && setShowImport(false)}
        >
          <p className="muted small" style={{ marginTop: 0 }}>
            Download the template, fill in Phone, Name, Email, Groups and Labels, then upload the .xlsx file.
            Existing phone numbers are updated; new ones are added and tagged as “Excel import”.
          </p>

          <button className="secondary-btn" onClick={() => void onDownloadTemplate()} style={{ marginBottom: "1rem" }}>
            <Download size={15} />
            <span>Download Excel template</span>
          </button>

          <label style={{ display: "block", marginBottom: "1rem" }}>
            <span style={{ display: "block", fontWeight: 600, marginBottom: "0.35rem", fontSize: "0.85rem" }}>
              Excel file (.xlsx, up to 5 MB / 5000 rows)
            </span>
            <input
              key={fileKey}
              type="file"
              accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              onChange={(e) => {
                setImportFile(e.target.files?.[0] ?? null);
                setImportError(null);
                setImportResult(null);
              }}
              disabled={importing}
            />
          </label>

          {importError && (
            <div className="error" style={{ marginBottom: "1rem", fontSize: "0.82rem", padding: "0.6rem 0.8rem", borderRadius: "8px" }}>
              {importError}
            </div>
          )}

          {importResult && (
            <div
              style={{
                marginBottom: "1rem",
                padding: "0.75rem 0.9rem",
                borderRadius: "8px",
                background: "var(--success-bg)",
                border: "1px solid var(--border)",
                fontSize: "0.82rem",
              }}
            >
              <div style={{ fontWeight: 700, marginBottom: "0.3rem" }}>
                Import complete: {importResult.created} added, {importResult.updated} updated, {importResult.skipped} skipped
              </div>
              {importResult.errors.length > 0 && (
                <ul style={{ margin: "0.3rem 0 0", paddingLeft: "1.1rem", color: "var(--danger)" }}>
                  {importResult.errors.slice(0, 10).map((line, index) => (
                    <li key={index}>{line}</li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="modal-actions">
            <button className="secondary-btn" onClick={() => setShowImport(false)} disabled={importing}>
              Close
            </button>
            <button className="primary-btn" onClick={() => void onImport()} disabled={!importFile || importing}>
              {importing ? (
                <>
                  <ButtonSpinner size={14} />
                  <span>Importing…</span>
                </>
              ) : (
                <>
                  <Upload size={15} />
                  <span>Import contacts</span>
                </>
              )}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
