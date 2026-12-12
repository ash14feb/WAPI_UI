import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api, ApiError, asArray, API_URL } from "../api/client";
import type {
  WhatsappAccount,
  ApiKeyRecord,
  CreatedApiKey,
  ApiUsageLog,
  ApiUsagePage,
  AiUsagePage,
  WebsiteChannelSummary,
} from "../api/types";
import { useAuth } from "../auth/AuthContext";
import { useAccounts } from "../accounts/AccountContext";
import {
  ShieldCheck,
  Eye,
  EyeOff,
  Building,
  Plus,
  KeyRound,
  Copy,
  Trash2,
  RefreshCw,
  History,
  Sparkles,
  Globe,
  Power,
  Pencil,
} from "lucide-react";

type SettingsTab = "accounts" | "api-keys" | "api-logs" | "ai-usage" | "workspace" | "website";

const AI_USAGE_SOURCE_LABELS: Record<string, string> = {
  AI_REPLY: "AI reply",
  CONVERSATION_SUMMARY: "Summary",
  TEMPLATE_GENERATOR: "Template",
  AI_TEST: "Test",
  AI_PLAYGROUND: "Playground",
  AI_SOCIAL_POST: "Social post",
  AI_SOCIAL_IMAGE: "Social image",
};

function formatTokens(value: number | null): string {
  return value === null ? "—" : value.toLocaleString();
}

const API_KEY_SCOPES: ReadonlyArray<{ value: string; label: string }> = [
  { value: "messages:send", label: "Send messages" },
  { value: "whatsapp:read", label: "Read numbers" },
  { value: "templates:read", label: "Read templates" },
  { value: "media:write", label: "Upload media" },
  { value: "conversations:read", label: "Read conversations" },
  { value: "contacts:read", label: "Read contacts" },
  { value: "contacts:write", label: "Write contacts" },
  { value: "analytics:read", label: "Read analytics" },
];

function maskPhone(phone: string | null): string {
  if (!phone) return "—";
  const digits = phone.replace(/\D/g, "");
  if (digits.length <= 4) return "XXXX";
  return `+${digits.slice(0, 2)} XXXXX ${digits.slice(-5)}`;
}

function maskId(val: string | null): string {
  if (!val) return "—";
  if (val.length <= 4) return "************";
  return `${"*".repeat(Math.max(0, val.length - 4))}${val.slice(-4)}`;
}

function widgetSnippet(siteKey: string): string {
  return `<script src="${API_URL.replace(/\/$/, "")}/api/widget.js" data-site-key="${siteKey}" async></script>`;
}

const CHANNEL_INPUT_STYLE = {
  padding: "0.5rem 0.6rem",
  borderRadius: "8px",
  border: "1px solid var(--border)",
  background: "var(--panel)",
  color: "var(--text)",
  fontSize: "0.85rem",
} as const;

declare global {
  interface Window {
    FB?: {
      init: (opts: { appId: string; autoLogAppEvents?: boolean; xfbml?: boolean; version: string }) => void;
      login: (
        cb: (resp: { authResponse?: { code?: string } }) => void,
        opts: {
          config_id: string;
          response_type: string;
          override_default_response_type?: boolean;
          scope?: string;
          extras?: Record<string, unknown>;
        },
      ) => void;
    };
    fbAsyncInit?: () => void;
  }
}

function loadFacebookSdk(): Promise<void> {
  if (window.FB) return Promise.resolve();
  return new Promise((resolve, reject) => {
    window.fbAsyncInit = () => resolve();
    const script = document.createElement("script");
    script.src = "https://connect.facebook.net/en_US/sdk.js";
    script.async = true;
    script.defer = true;
    script.crossOrigin = "anonymous";
    script.onerror = () => reject(new Error("Facebook SDK failed to load"));
    document.head.appendChild(script);
    setTimeout(() => reject(new Error("Facebook SDK timed out")), 15000);
  });
}

interface SignupSessionInfo {
  wabaId?: string;
  phoneNumberId?: string;
  businessId?: string;
}

/**
 * Meta posts WA_EMBEDDED_SIGNUP messages carrying the WABA / phone number /
 * business IDs the user just connected. We need them to finish onboarding.
 * No timeout here: the popup can stay open for minutes, and the caller applies
 * a short grace window only after the login callback (i.e. popup closed).
 */
function watchEmbeddedSignup(): { session: Promise<SignupSessionInfo>; stop: () => void } {
  let stop = () => {};
  const raw = new Promise<SignupSessionInfo>((resolve) => {
    const handler = (event: MessageEvent) => {
      // Meta posts from www.facebook.com / web.facebook.com / business.facebook.com …
      if (!event.origin.endsWith("facebook.com")) return;
      let payload: {
        type?: string;
        event?: string;
        data?: {
          waba_id?: string;
          waba_ids?: string[];
          messaging_account_ids?: string[];
          phone_number_id?: string;
          business_id?: string;
          current_step?: string;
          error_message?: string;
        };
      };
      try {
        payload = typeof event.data === "string" ? JSON.parse(event.data) : event.data;
      } catch {
        return;
      }
      if (payload?.type !== "WA_EMBEDDED_SIGNUP") return;
      if (
        payload.event === "FINISH" ||
        payload.event === "FINISH_ONLY_WABA" ||
        payload.event === "FINISH_WHATSAPP_BUSINESS_APP_ONBOARDING"
      ) {
        resolve({
          // v4 returns waba_id (multi-WABA flows use waba_ids); v5 returns messaging_account_ids.
          wabaId:
            payload.data?.waba_id ??
            payload.data?.waba_ids?.[0] ??
            payload.data?.messaging_account_ids?.[0],
          phoneNumberId: payload.data?.phone_number_id,
          businessId: payload.data?.business_id,
        });
      }
    };
    window.addEventListener("message", handler);
    stop = () => window.removeEventListener("message", handler);
  });
  return { session: raw, stop };
}

export function SettingsPage() {
  const { tenant, user } = useAuth();
  const { refresh: refreshAccounts } = useAccounts();
  const [accounts, setAccounts] = useState<WhatsappAccount[]>([]);
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [pin, setPin] = useState("");
  const [apiKeys, setApiKeys] = useState<ApiKeyRecord[]>([]);
  const [apiKeyName, setApiKeyName] = useState("");
  const [apiKeyScopes, setApiKeyScopes] = useState<string[]>(API_KEY_SCOPES.map((s) => s.value));
  const [newApiKey, setNewApiKey] = useState<CreatedApiKey | null>(null);
  const [apiKeyError, setApiKeyError] = useState<string | null>(null);
  const [apiKeyBusy, setApiKeyBusy] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  const [searchParams] = useSearchParams();
  const [tab, setTab] = useState<SettingsTab>(() => {
    const requested = searchParams.get("tab");
    const valid: SettingsTab[] = ["accounts", "api-keys", "api-logs", "ai-usage", "workspace", "website"];
    return valid.includes(requested as SettingsTab) ? (requested as SettingsTab) : "accounts";
  });
  const [usageItems, setUsageItems] = useState<ApiUsageLog[]>([]);
  const [usageCursor, setUsageCursor] = useState<string | null>(null);
  const [usageLoading, setUsageLoading] = useState(false);
  const [usageError, setUsageError] = useState<string | null>(null);
  const [aiUsage, setAiUsage] = useState<AiUsagePage | null>(null);
  const [aiUsageLoading, setAiUsageLoading] = useState(false);
  const [aiUsageError, setAiUsageError] = useState<string | null>(null);
  const [channels, setChannels] = useState<WebsiteChannelSummary[]>([]);
  const [channelsLoading, setChannelsLoading] = useState(false);
  const [channelsError, setChannelsError] = useState<string | null>(null);
  const [channelName, setChannelName] = useState("");
  const [channelAgentName, setChannelAgentName] = useState("");
  const [channelOrigins, setChannelOrigins] = useState("");
  const [channelWelcome, setChannelWelcome] = useState("");
  const [channelColor, setChannelColor] = useState("#19b89a");
  const [channelBusy, setChannelBusy] = useState(false);
  const [copiedSiteKey, setCopiedSiteKey] = useState<string | null>(null);
  const [editChannel, setEditChannel] = useState<{
    id: string;
    name: string;
    agentName: string;
    origins: string;
    welcome: string;
    color: string;
  } | null>(null);
  const canManageKeys = ["OWNER", "ADMIN"].includes((user?.role ?? "").toUpperCase());
  const docsUrl = API_URL ? `${API_URL.replace(/\/$/, "")}/api/public/docs` : "/api/public/docs";

  const load = useCallback(async () => {
    try {
      setAccounts(asArray(await api<WhatsappAccount[] | { items: WhatsappAccount[] }>("/api/v1/whatsapp/accounts")));
      setError(null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load settings");
    }
  }, []);

  const loadApiKeys = useCallback(async () => {
    if (!canManageKeys) return;
    try {
      const data = await api<ApiKeyRecord[] | { items: ApiKeyRecord[] }>("/api/v1/api-keys");
      setApiKeys(asArray(data));
      setApiKeyError(null);
    } catch (err) {
      setApiKeyError(err instanceof ApiError ? err.message : "Failed to load API keys");
    }
  }, [canManageKeys]);

  const loadApiUsage = useCallback(
    async (cursor?: string) => {
      if (!canManageKeys) return;
      setUsageLoading(true);
      try {
        const query = cursor
          ? `?limit=25&cursor=${encodeURIComponent(cursor)}`
          : "?limit=25";
        const page = await api<ApiUsagePage>(`/api/v1/api-keys/usage${query}`);
        setUsageItems((prev) => (cursor ? [...prev, ...page.items] : page.items));
        setUsageCursor(page.nextCursor);
        setUsageError(null);
      } catch (err) {
        setUsageError(err instanceof ApiError ? err.message : "Failed to load API usage");
      } finally {
        setUsageLoading(false);
      }
    },
    [canManageKeys],
  );

  const loadAiUsage = useCallback(
    async (cursor?: string) => {
      if (!canManageKeys) return;
      setAiUsageLoading(true);
      try {
        const query = cursor ? `?limit=25&cursor=${encodeURIComponent(cursor)}` : "?limit=25";
        const page = await api<AiUsagePage>(`/api/v1/ai/usage${query}`);
        setAiUsage((prev) => ({
          items: cursor && prev ? [...prev.items, ...page.items] : page.items,
          nextCursor: page.nextCursor,
          totals: page.totals,
        }));
        setAiUsageError(null);
      } catch (err) {
        setAiUsageError(err instanceof ApiError ? err.message : "Failed to load AI usage");
      } finally {
        setAiUsageLoading(false);
      }
    },
    [canManageKeys],
  );

  const loadChannels = useCallback(async () => {
    setChannelsLoading(true);
    try {
      const data = await api<{ items: WebsiteChannelSummary[] }>("/api/v1/website/channels");
      setChannels(data.items ?? []);
      setChannelsError(null);
    } catch (err) {
      setChannelsError(err instanceof ApiError ? err.message : "Failed to load website channels");
    } finally {
      setChannelsLoading(false);
    }
  }, []);

  const selectTab = useCallback((next: SettingsTab) => {
    setTab(next);
  }, []);

  async function createWebsiteChannel() {
    if (!canManageKeys || channelBusy) return;
    const name = channelName.trim();
    const origins = channelOrigins.trim();
    if (!name || !origins) {
      setChannelsError("Channel name and at least one allowed origin are required.");
      return;
    }
    setChannelBusy(true);
    setChannelsError(null);
    try {
      await api("/api/v1/website/channels", {
        method: "POST",
        body: JSON.stringify({
          name,
          agentName: channelAgentName.trim() || null,
          allowedOrigins: origins,
          welcomeMessage: channelWelcome.trim() || null,
          primaryColor: channelColor,
        }),
      });
      setChannelName("");
      setChannelAgentName("");
      setChannelOrigins("");
      setChannelWelcome("");
      setChannelColor("#19b89a");
      await loadChannels();
    } catch (err) {
      setChannelsError(err instanceof ApiError ? err.message : "Failed to create website channel");
    } finally {
      setChannelBusy(false);
    }
  }

  function startEditChannel(channel: WebsiteChannelSummary) {
    setEditChannel({
      id: channel.id,
      name: channel.name,
      agentName: channel.agentName ?? "",
      origins: channel.allowedOrigins.join("\n"),
      welcome: channel.welcomeMessage ?? "",
      color: channel.primaryColor,
    });
  }

  async function saveEditChannel() {
    if (!editChannel || channelBusy) return;
    if (!editChannel.name.trim() || !editChannel.origins.trim()) {
      setChannelsError("Channel name and at least one allowed origin are required.");
      return;
    }
    setChannelBusy(true);
    setChannelsError(null);
    try {
      await api(`/api/v1/website/channels/${editChannel.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: editChannel.name.trim(),
          agentName: editChannel.agentName.trim() || null,
          allowedOrigins: editChannel.origins,
          welcomeMessage: editChannel.welcome.trim() || null,
          primaryColor: editChannel.color,
        }),
      });
      setEditChannel(null);
      await loadChannels();
    } catch (err) {
      setChannelsError(err instanceof ApiError ? err.message : "Failed to update website channel");
    } finally {
      setChannelBusy(false);
    }
  }

  async function toggleWebsiteChannel(channel: WebsiteChannelSummary) {
    setChannelBusy(true);
    setChannelsError(null);
    try {
      await api(`/api/v1/website/channels/${channel.id}`, {
        method: "PATCH",
        body: JSON.stringify({ enabled: !channel.enabled }),
      });
      await loadChannels();
    } catch (err) {
      setChannelsError(err instanceof ApiError ? err.message : "Failed to update website channel");
    } finally {
      setChannelBusy(false);
    }
  }

  async function deleteWebsiteChannel(channel: WebsiteChannelSummary) {
    if (
      !window.confirm(
        `Delete “${channel.name}”? The widget on your site stops working and this channel's conversations are removed.`,
      )
    )
      return;
    setChannelBusy(true);
    setChannelsError(null);
    try {
      await api(`/api/v1/website/channels/${channel.id}`, { method: "DELETE" });
      await loadChannels();
    } catch (err) {
      setChannelsError(err instanceof ApiError ? err.message : "Failed to delete website channel");
    } finally {
      setChannelBusy(false);
    }
  }

  async function copyWidgetSnippet(siteKey: string) {
    try {
      await navigator.clipboard.writeText(widgetSnippet(siteKey));
      setCopiedSiteKey(siteKey);
      setTimeout(() => setCopiedSiteKey((prev) => (prev === siteKey ? null : prev)), 2000);
    } catch {
      setChannelsError("Clipboard unavailable — select and copy the snippet manually.");
    }
  }

  /** Embedded Signup: FB popup → session info (WABA/phone IDs) + code → backend exchange/subscribe/register. */
  const connectWhatsapp = useCallback(async () => {
    setConnecting(true);
    setError(null);
    setNotice(null);
    const watcher = watchEmbeddedSignup();
    try {
      const cfg = await api<{ appId: string; configId: string; graphVersion: string }>(
        "/api/v1/whatsapp/onboarding/config",
      );
      if (!cfg.appId || !cfg.configId) {
        throw new Error("Embedded Signup is not configured (META_APP_ID / META_CONFIG_ID missing on server)");
      }
      const trimmedPin = pin.trim();
      if (!/^\d{6}$/.test(trimmedPin)) {
        throw new Error(
          "Enter a 6-digit PIN in the box next to the button — WhatsApp requires it to register the number for the Cloud API (two-step verification). You can reset it later in WhatsApp Manager.",
        );
      }
      await loadFacebookSdk();
      window.FB!.init({
        appId: cfg.appId,
        autoLogAppEvents: true,
        xfbml: true,
        version: cfg.graphVersion || "v26.0",
      });
      const code = await new Promise<string>((resolve, reject) => {
        window.FB!.login(
          (resp) => {
            if (resp.authResponse?.code) resolve(resp.authResponse.code);
            else reject(new Error("Signup was cancelled or no code returned"));
          },
          {
            config_id: cfg.configId,
            response_type: "code",
            override_default_response_type: true,
            // Embedded Signup v4 (v2/v3 were retired by Meta on 2026-10-15).
            // Permissions come from the Facebook Login for Business configuration;
            // v4 takes no sessionInfoVersion and always posts session info.
            extras: { setup: {} },
          },
        );
      });
      // Popup is closed; session info is normally posted just before that.
      // Give it a short grace window in case the message is still in flight.
      const info = await Promise.race([
        watcher.session,
        new Promise<SignupSessionInfo>((resolve) => setTimeout(() => resolve({}), 10000)),
      ]);
      if (!info.wabaId) {
        throw new Error(
          "Facebook did not return a WhatsApp Business Account. Reopen the popup, keep the app domain as allowed, and finish every step.",
        );
      }
      const result = await api<{ accounts: WhatsappAccount[] }>(`/api/v1/whatsapp/onboarding/complete`, {
        method: "POST",
        body: JSON.stringify({
          code,
          wabaId: info.wabaId,
          ...(info.businessId ? { businessId: info.businessId } : {}),
          ...(info.phoneNumberId ? { phoneNumberIds: [info.phoneNumberId] } : {}),
          pin: trimmedPin,
        }),
      });
      await Promise.all([load(), refreshAccounts()]);
      setNotice(`Connected ${result.accounts.length} number(s). They now appear in the top-bar switcher.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : err instanceof Error ? err.message : "Connect failed");
    } finally {
      watcher.stop();
      setConnecting(false);
    }
  }, [load, refreshAccounts, pin]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    void loadApiKeys();
  }, [loadApiKeys]);

  useEffect(() => {
    if (tab === "api-logs" && usageItems.length === 0) void loadApiUsage();
    if (tab === "ai-usage" && !aiUsage) void loadAiUsage();
  }, [tab, usageItems.length, aiUsage, loadApiUsage, loadAiUsage]);

  useEffect(() => {
    if (tab === "website" && channels.length === 0) void loadChannels();
  }, [tab, channels.length, loadChannels]);

  function toggleApiKeyScope(value: string) {
    setApiKeyScopes((prev) =>
      prev.includes(value) ? prev.filter((s) => s !== value) : [...prev, value],
    );
  }

  async function createApiKey() {
    if (!canManageKeys) return;
    setApiKeyBusy(true);
    setApiKeyError(null);
    setCopiedKey(false);
    try {
      const result = await api<CreatedApiKey>("/api/v1/api-keys", {
        method: "POST",
        body: JSON.stringify({
          name: apiKeyName.trim() || "Default key",
          scopes: apiKeyScopes,
        }),
      });
      setNewApiKey(result);
      setApiKeyName("");
      await loadApiKeys();
    } catch (err) {
      setApiKeyError(err instanceof ApiError ? err.message : "Failed to create API key");
    } finally {
      setApiKeyBusy(false);
    }
  }

  async function revokeApiKey(id: string) {
    if (!window.confirm("Revoke this API key? Requests using it will fail immediately.")) return;
    setApiKeyBusy(true);
    setApiKeyError(null);
    try {
      await api(`/api/v1/api-keys/${id}`, { method: "DELETE" });
      await loadApiKeys();
    } catch (err) {
      setApiKeyError(err instanceof ApiError ? err.message : "Failed to revoke API key");
    } finally {
      setApiKeyBusy(false);
    }
  }

  async function rotateApiKey(id: string) {
    if (!window.confirm("Rotate this key? The current key stops working immediately.")) return;
    setApiKeyBusy(true);
    setApiKeyError(null);
    setCopiedKey(false);
    try {
      const result = await api<CreatedApiKey>(`/api/v1/api-keys/${id}/rotate`, { method: "POST" });
      setNewApiKey(result);
      await loadApiKeys();
    } catch (err) {
      setApiKeyError(err instanceof ApiError ? err.message : "Failed to rotate API key");
    } finally {
      setApiKeyBusy(false);
    }
  }

  async function copyApiKey() {
    if (!newApiKey) return;
    try {
      await navigator.clipboard.writeText(newApiKey.key);
      setCopiedKey(true);
    } catch {
      setApiKeyError("Clipboard unavailable — select and copy the key manually.");
    }
  }

  function toggleReveal(id: string) {
    setRevealed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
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
              Enterprise Config
            </span>
            <span style={{ fontSize: "0.75rem", color: "var(--text-subtle)" }}>•</span>
            <span style={{ fontSize: "0.75rem", color: "var(--text-muted)", fontWeight: 500 }}>
              Cloud API v21.0
            </span>
          </div>
          <h1>System & API Settings</h1>
          <p className="muted small" style={{ margin: "0.25rem 0 0" }}>
            Manage your Meta WhatsApp Business Accounts, Cloud API endpoints, and webhook security.
          </p>
        </div>
      </header>

      {error && <div className="error">{error}</div>}
      {notice && (
        <div style={{ background: "var(--accent-light)", color: "var(--success)", padding: "0.75rem 1rem", borderRadius: "8px", marginBottom: "1rem", fontSize: "0.875rem", fontWeight: 600 }}>
          {notice}
        </div>
      )}

      <div className="seg-tabs" role="tablist" style={{ display: "flex", flexWrap: "wrap" }}>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "accounts"}
          className={`seg-tab${tab === "accounts" ? " active" : ""}`}
          onClick={() => selectTab("accounts")}
        >
          <ShieldCheck size={15} /> WhatsApp
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "api-keys"}
          className={`seg-tab${tab === "api-keys" ? " active" : ""}`}
          onClick={() => selectTab("api-keys")}
        >
          <KeyRound size={15} /> API Keys
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "api-logs"}
          className={`seg-tab${tab === "api-logs" ? " active" : ""}`}
          onClick={() => selectTab("api-logs")}
        >
          <History size={15} /> API Logs
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "ai-usage"}
          className={`seg-tab${tab === "ai-usage" ? " active" : ""}`}
          onClick={() => selectTab("ai-usage")}
        >
          <Sparkles size={15} /> AI Usage
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "website"}
          className={`seg-tab${tab === "website" ? " active" : ""}`}
          onClick={() => selectTab("website")}
        >
          <Globe size={15} /> Website
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "workspace"}
          className={`seg-tab${tab === "workspace" ? " active" : ""}`}
          onClick={() => selectTab("workspace")}
        >
          <Building size={15} /> Workspace
        </button>
      </div>

      {tab === "accounts" && (
        <section className="card" style={{ marginBottom: 0 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.75rem", marginBottom: "1.25rem" }}>
            <h2>
              <ShieldCheck size={20} color="var(--brand-teal)" />
              <span>Connected WhatsApp Business Accounts</span>
            </h2>
            <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
              <span className="badge badge-approved">Official Cloud API</span>
              <input
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="6-digit PIN (required)"
                title="6-digit two-step verification PIN required to register a new phone number on the WhatsApp Cloud API. Remember it — it can be reset later in WhatsApp Manager."
                inputMode="numeric"
                autoComplete="off"
                disabled={connecting}
                style={{
                  width: "10rem",
                  padding: "0.45rem 0.6rem",
                  borderRadius: "8px",
                  border: "1px solid var(--border)",
                  background: "var(--bg)",
                  color: "var(--text)",
                  fontSize: "0.8rem",
                  fontFamily: "var(--font-mono)",
                }}
              />
              <button
                className="primary-btn"
                style={{ fontSize: "0.8rem", padding: "0.45rem 0.9rem", display: "inline-flex", alignItems: "center", gap: "0.4rem" }}
                onClick={() => void connectWhatsapp()}
                disabled={connecting}
                title="Connect another number via Facebook Embedded Signup"
              >
                <Plus size={15} />
                <span>{connecting ? "Connecting…" : accounts.length === 0 ? "Connect WhatsApp" : "Connect another number"}</span>
              </button>
            </div>
          </div>

          {accounts.length === 0 && !error && <div className="muted">Loading accounts…</div>}
          {accounts.length === 0 && !error ? null : accounts.length === 0 ? (
            <div className="muted">No WhatsApp number connected yet.</div>
          ) : (
            accounts.map((a) => {
              const show = revealed.has(a.id);
              const connected = a.status === "ACTIVE";

              return (
                <div
                  key={a.id}
                  style={{
                    background: "var(--bg)",
                    border: "1px solid var(--border)",
                    borderRadius: "12px",
                    padding: "1.25rem",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "1rem" }}>
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                        <span style={{ fontWeight: 700, fontSize: "1.125rem", color: "var(--text)" }}>
                          {a.businessName || tenant?.name || "WhatsApp Business Account"}
                        </span>
                        <span className={`badge badge-${connected ? "approved" : "rejected"}`}>
                          {connected ? "● Connected" : "● Offline"}
                        </span>
                      </div>
                      <div className="muted small" style={{ marginTop: "0.2rem" }}>
                        Registered Meta WhatsApp Business API Account
                      </div>
                    </div>

                    <button
                      className="secondary-btn"
                      style={{ fontSize: "0.75rem", padding: "0.35rem 0.75rem" }}
                      onClick={() => toggleReveal(a.id)}
                    >
                      {show ? <EyeOff size={14} /> : <Eye size={14} />}
                      <span>{show ? "Mask Credentials" : "Reveal Credentials"}</span>
                    </button>
                  </div>

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                      gap: "1rem",
                      background: "var(--panel)",
                      border: "1px solid var(--border-subtle)",
                      borderRadius: "10px",
                      padding: "1rem",
                    }}
                  >
                    <div>
                      <div className="muted tiny" style={{ textTransform: "uppercase", fontWeight: 700 }}>
                        Display Phone Number
                      </div>
                      <div style={{ fontFamily: "var(--font-mono)", fontWeight: 600, color: "var(--text)", marginTop: "0.25rem" }}>
                        {show ? (a.displayPhoneNumber || "—") : maskPhone(a.displayPhoneNumber)}
                      </div>
                    </div>

                    <div>
                      <div className="muted tiny" style={{ textTransform: "uppercase", fontWeight: 700 }}>
                        Phone Number ID
                      </div>
                      <div style={{ fontFamily: "var(--font-mono)", fontSize: "0.875rem", color: "var(--text-muted)", marginTop: "0.25rem" }}>
                        {show ? a.phoneNumberId : maskId(a.phoneNumberId)}
                      </div>
                    </div>

                    <div>
                      <div className="muted tiny" style={{ textTransform: "uppercase", fontWeight: 700 }}>
                        WABA Account ID
                      </div>
                      <div style={{ fontFamily: "var(--font-mono)", fontSize: "0.875rem", color: "var(--text-muted)", marginTop: "0.25rem" }}>
                        {show ? a.wabaId : maskId(a.wabaId)}
                      </div>
                    </div>

                    <div>
                      <div className="muted tiny" style={{ textTransform: "uppercase", fontWeight: 700 }}>
                        Account Status
                      </div>
                      <div style={{ fontWeight: 600, color: a.status === "ACTIVE" ? "var(--success)" : "var(--brand-teal)", marginTop: "0.25rem" }}>
                        {a.status || "ACTIVE"}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </section>
      )}

      {tab === "api-keys" && (
        <section className="card" style={{ marginBottom: 0 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.75rem", marginBottom: "1rem" }}>
            <h2>
              <KeyRound size={20} color="var(--brand-teal)" />
              <span>API Keys</span>
            </h2>
            <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
              <span className="badge badge-approved">Public API</span>
              <a
                className="secondary-btn"
                href={docsUrl}
                target="_blank"
                rel="noreferrer"
                style={{ fontSize: "0.75rem", padding: "0.35rem 0.75rem", textDecoration: "none" }}
              >
                API docs
              </a>
            </div>
          </div>

          <p className="muted small" style={{ margin: "0 0 1rem" }}>
            Server-side keys for <span className="mono">/api/public/v1</span>, sent as{" "}
            <span className="mono">Authorization: Bearer …</span>. The full key is shown once — store it
            securely. Dashboard login tokens are not accepted on the public API.
          </p>

          {apiKeyError && <div className="error">{apiKeyError}</div>}

          {newApiKey && (
            <div
              style={{
                background: "var(--accent-light)",
                border: "1px solid var(--success)",
                borderRadius: "10px",
                padding: "0.9rem 1rem",
                marginBottom: "1rem",
              }}
            >
              <div style={{ fontWeight: 700, fontSize: "0.85rem", color: "var(--success)", marginBottom: "0.4rem" }}>
                Copy “{newApiKey.apiKey.name}” now — it will not be shown again
              </div>
              <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", flexWrap: "wrap" }}>
                <code
                  style={{
                    fontFamily: "var(--font-mono)",
                    fontSize: "0.8rem",
                    wordBreak: "break-all",
                    background: "var(--bg)",
                    padding: "0.45rem 0.6rem",
                    borderRadius: "6px",
                    border: "1px solid var(--border)",
                  }}
                >
                  {newApiKey.key}
                </code>
                <button
                  className="secondary-btn"
                  style={{ fontSize: "0.75rem", padding: "0.35rem 0.7rem" }}
                  onClick={() => void copyApiKey()}
                >
                  <Copy size={14} />
                  <span>{copiedKey ? "Copied" : "Copy"}</span>
                </button>
              </div>
            </div>
          )}

          {canManageKeys ? (
            <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
              <div
                style={{
                  background: "var(--bg)",
                  border: "1px solid var(--border)",
                  borderRadius: "10px",
                  padding: "1rem",
                }}
              >
                <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", alignItems: "flex-end" }}>
                  <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem", flex: "1 1 220px" }}>
                    <span className="muted tiny" style={{ textTransform: "uppercase", fontWeight: 700 }}>
                      Key name
                    </span>
                    <input
                      value={apiKeyName}
                      onChange={(e) => setApiKeyName(e.target.value.slice(0, 100))}
                      placeholder="Shopify connector"
                      disabled={apiKeyBusy}
                      style={{
                        padding: "0.5rem 0.6rem",
                        borderRadius: "8px",
                        border: "1px solid var(--border)",
                        background: "var(--panel)",
                        color: "var(--text)",
                        fontSize: "0.85rem",
                      }}
                    />
                  </label>
                  <button
                    className="primary-btn"
                    style={{
                      fontSize: "0.8rem",
                      padding: "0.5rem 0.9rem",
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "0.4rem",
                    }}
                    onClick={() => void createApiKey()}
                    disabled={apiKeyBusy || apiKeyScopes.length === 0}
                    title={apiKeyScopes.length === 0 ? "Select at least one scope" : "Create API key"}
                  >
                    <Plus size={15} />
                    <span>{apiKeyBusy ? "Working…" : "Create key"}</span>
                  </button>
                </div>
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
                    gap: "0.4rem 0.75rem",
                    marginTop: "0.85rem",
                  }}
                >
                  {API_KEY_SCOPES.map((scope) => (
                    <label
                      key={scope.value}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "0.4rem",
                        fontSize: "0.8rem",
                        color: "var(--text-muted)",
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={apiKeyScopes.includes(scope.value)}
                        onChange={() => toggleApiKeyScope(scope.value)}
                        disabled={apiKeyBusy}
                      />
                      {scope.label}
                    </label>
                  ))}
                </div>
              </div>

              {apiKeys.length === 0 ? (
                <div className="muted small">No API keys yet.</div>
              ) : (
                apiKeys.map((k) => {
                  const revoked = Boolean(k.revokedAt);
                  return (
                    <div
                      key={k.id}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                        gap: "1rem",
                        flexWrap: "wrap",
                        background: "var(--bg)",
                        border: "1px solid var(--border)",
                        borderRadius: "10px",
                        padding: "0.9rem 1rem",
                        opacity: revoked ? 0.6 : 1,
                      }}
                    >
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
                          <strong style={{ fontSize: "0.95rem" }}>{k.name}</strong>
                          <span className={`badge badge-${revoked ? "rejected" : "approved"}`}>
                            {revoked ? "Revoked" : k.environment === "test" ? "Test" : "Live"}
                          </span>
                        </div>
                        <div
                          className="mono"
                          style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginTop: "0.25rem" }}
                        >
                          {k.keyPrefix}…
                        </div>
                        <div className="muted tiny" style={{ marginTop: "0.25rem" }}>
                          {k.scopes.length} scope(s) ·{" "}
                          {k.lastUsedAt ? `last used ${new Date(k.lastUsedAt).toLocaleString()}` : "never used"}
                        </div>
                      </div>
                      {!revoked && (
                        <div style={{ display: "flex", gap: "0.4rem" }}>
                          <button
                            className="secondary-btn"
                            style={{ fontSize: "0.72rem", padding: "0.3rem 0.6rem" }}
                            onClick={() => void rotateApiKey(k.id)}
                            disabled={apiKeyBusy}
                            title="Revoke this key and issue a new one"
                          >
                            <RefreshCw size={13} />
                            <span>Rotate</span>
                          </button>
                          <button
                            className="secondary-btn"
                            style={{ fontSize: "0.72rem", padding: "0.3rem 0.6rem" }}
                            onClick={() => void revokeApiKey(k.id)}
                            disabled={apiKeyBusy}
                          >
                            <Trash2 size={13} />
                            <span>Revoke</span>
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })
              )}

            </div>
          ) : (
            <div className="muted small">Only workspace OWNER/ADMIN accounts can manage API keys.</div>
          )}
        </section>
      )}

      {tab === "api-logs" && canManageKeys && (
        <section className="card" style={{ marginBottom: 0 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.75rem", marginBottom: "1rem" }}>
            <h2>
              <History size={20} color="var(--brand-teal)" />
              <span>API Usage Log</span>
            </h2>
            <span className="badge badge-approved">Metadata only</span>
          </div>
          <p className="muted small" style={{ marginTop: 0 }}>
            Metadata only: key, method, path, status, latency, IP and masked recipient. Message bodies are never stored.
          </p>
          {usageError && <div className="error">{usageError}</div>}
          {usageLoading && usageItems.length === 0 ? (
            <div className="muted small">Loading usage…</div>
          ) : usageItems.length === 0 ? (
            <div className="muted small">No API calls logged yet.</div>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.78rem" }}>
                <thead>
                  <tr style={{ textAlign: "left", color: "var(--text-muted)" }}>
                    <th style={{ padding: "0.35rem 0.5rem" }}>Time</th>
                    <th style={{ padding: "0.35rem 0.5rem" }}>Key</th>
                    <th style={{ padding: "0.35rem 0.5rem" }}>Request</th>
                    <th style={{ padding: "0.35rem 0.5rem" }}>Status</th>
                    <th style={{ padding: "0.35rem 0.5rem" }}>ms</th>
                    <th style={{ padding: "0.35rem 0.5rem" }}>IP</th>
                    <th style={{ padding: "0.35rem 0.5rem" }}>Recipient</th>
                  </tr>
                </thead>
                <tbody>
                  {usageItems.map((row) => (
                    <tr key={row.id} style={{ borderTop: "1px solid var(--border)" }}>
                      <td style={{ padding: "0.35rem 0.5rem", whiteSpace: "nowrap" }}>
                        {new Date(row.createdAt).toLocaleString()}
                      </td>
                      <td style={{ padding: "0.35rem 0.5rem" }}>
                        <span className="mono" title={row.keyPrefix}>
                          {row.keyName}
                        </span>
                      </td>
                      <td style={{ padding: "0.35rem 0.5rem" }}>
                        <span className="mono">
                          {row.method} {row.path}
                        </span>
                      </td>
                      <td
                        style={{
                          padding: "0.35rem 0.5rem",
                          fontWeight: 700,
                          color:
                            row.statusCode >= 500
                              ? "#dc2626"
                              : row.statusCode >= 400
                                ? "#b45309"
                                : "#15803d",
                        }}
                      >
                        {row.statusCode}
                      </td>
                      <td style={{ padding: "0.35rem 0.5rem" }}>{row.durationMs}</td>
                      <td style={{ padding: "0.35rem 0.5rem" }} className="mono">
                        {row.ip ?? "—"}
                      </td>
                      <td style={{ padding: "0.35rem 0.5rem" }} className="mono">
                        {row.recipientMasked ?? "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div style={{ display: "flex", gap: "0.6rem", marginTop: "0.9rem" }}>
            {usageCursor && (
              <button
                className="secondary-btn"
                style={{ fontSize: "0.75rem" }}
                disabled={usageLoading}
                onClick={() => void loadApiUsage(usageCursor)}
              >
                {usageLoading ? "Loading…" : "Load more"}
              </button>
            )}
            <button
              className="secondary-btn"
              style={{ fontSize: "0.75rem", display: "inline-flex", alignItems: "center", gap: "0.35rem" }}
              disabled={usageLoading}
              onClick={() => void loadApiUsage()}
            >
              <RefreshCw size={13} />
              <span>Refresh</span>
            </button>
          </div>
        </section>
      )}

      {tab === "api-logs" && !canManageKeys && (
        <section className="card" style={{ marginBottom: 0 }}>
          <div className="muted small">Only workspace OWNER/ADMIN accounts can view API logs.</div>
        </section>
      )}

      {tab === "ai-usage" && canManageKeys && (
        <section className="card" style={{ marginBottom: 0 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.75rem", marginBottom: "1rem" }}>
            <h2>
              <Sparkles size={20} color="var(--brand-teal)" />
              <span>AI Token Usage</span>
            </h2>
            <span className="badge badge-approved">Metadata only</span>
          </div>
          <p className="muted small" style={{ marginTop: 0 }}>
            Input, output and total tokens for every AI provider call. Prompts and replies are never stored.
          </p>
          {aiUsageError && <div className="error">{aiUsageError}</div>}
          {aiUsageLoading && !aiUsage ? (
            <div className="muted small">Loading AI usage…</div>
          ) : !aiUsage ? null : (
            <>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: "0.75rem", marginBottom: "1rem" }}>
                {[
                  { label: "Requests", value: aiUsage.totals.requests },
                  { label: "Input tokens", value: aiUsage.totals.promptTokens },
                  { label: "Output tokens", value: aiUsage.totals.completionTokens },
                  { label: "Total tokens", value: aiUsage.totals.totalTokens },
                ].map((metric) => (
                  <div
                    key={metric.label}
                    style={{
                      background: "var(--bg)",
                      border: "1px solid var(--border)",
                      borderRadius: "10px",
                      padding: "0.65rem 0.8rem",
                    }}
                  >
                    <div className="muted tiny" style={{ textTransform: "uppercase", fontWeight: 700 }}>
                      {metric.label}
                    </div>
                    <div style={{ fontSize: "1.15rem", fontWeight: 700, fontFeatureSettings: '"tnum" 1' }}>
                      {metric.value.toLocaleString()}
                    </div>
                  </div>
                ))}
              </div>
              {aiUsage.items.length === 0 ? (
                <div className="muted small">No AI calls logged yet.</div>
              ) : (
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.78rem" }}>
                    <thead>
                      <tr style={{ textAlign: "left", color: "var(--text-muted)" }}>
                        <th style={{ padding: "0.35rem 0.5rem" }}>Time</th>
                        <th style={{ padding: "0.35rem 0.5rem" }}>Source</th>
                        <th style={{ padding: "0.35rem 0.5rem" }}>Model</th>
                        <th style={{ padding: "0.35rem 0.5rem", textAlign: "right" }}>Input</th>
                        <th style={{ padding: "0.35rem 0.5rem", textAlign: "right" }}>Output</th>
                        <th style={{ padding: "0.35rem 0.5rem", textAlign: "right" }}>Total</th>
                        <th style={{ padding: "0.35rem 0.5rem", textAlign: "right" }}>ms</th>
                      </tr>
                    </thead>
                    <tbody>
                      {aiUsage.items.map((row) => (
                        <tr key={row.id} style={{ borderTop: "1px solid var(--border)" }}>
                          <td style={{ padding: "0.35rem 0.5rem", whiteSpace: "nowrap" }}>
                            {new Date(row.createdAt).toLocaleString()}
                          </td>
                          <td style={{ padding: "0.35rem 0.5rem" }}>
                            {AI_USAGE_SOURCE_LABELS[row.source] ?? row.source}
                          </td>
                          <td style={{ padding: "0.35rem 0.5rem" }} className="mono">
                            {row.model ?? "—"}
                          </td>
                          <td style={{ padding: "0.35rem 0.5rem", textAlign: "right", fontFeatureSettings: '"tnum" 1' }}>
                            {formatTokens(row.promptTokens)}
                          </td>
                          <td style={{ padding: "0.35rem 0.5rem", textAlign: "right", fontFeatureSettings: '"tnum" 1' }}>
                            {formatTokens(row.completionTokens)}
                          </td>
                          <td style={{ padding: "0.35rem 0.5rem", textAlign: "right", fontWeight: 700, fontFeatureSettings: '"tnum" 1' }}>
                            {formatTokens(row.totalTokens)}
                          </td>
                          <td style={{ padding: "0.35rem 0.5rem", textAlign: "right" }}>{row.latencyMs ?? "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              <div style={{ display: "flex", gap: "0.6rem", marginTop: "0.9rem" }}>
                {aiUsage.nextCursor && (
                  <button
                    className="secondary-btn"
                    style={{ fontSize: "0.75rem" }}
                    disabled={aiUsageLoading}
                    onClick={() => void loadAiUsage(aiUsage.nextCursor ?? undefined)}
                  >
                    {aiUsageLoading ? "Loading…" : "Load more"}
                  </button>
                )}
                <button
                  className="secondary-btn"
                  style={{ fontSize: "0.75rem", display: "inline-flex", alignItems: "center", gap: "0.35rem" }}
                  disabled={aiUsageLoading}
                  onClick={() => void loadAiUsage()}
                >
                  <RefreshCw size={13} />
                  <span>Refresh</span>
                </button>
              </div>
            </>
          )}
        </section>
      )}

      {tab === "ai-usage" && !canManageKeys && (
        <section className="card" style={{ marginBottom: 0 }}>
          <div className="muted small">Only workspace OWNER/ADMIN accounts can view AI usage.</div>
        </section>
      )}
      {tab === "website" && (
        <section className="card" style={{ marginBottom: 0 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.75rem", marginBottom: "1rem" }}>
            <h2>
              <Globe size={20} color="var(--brand-teal)" />
              <span>Website Chat Channels</span>
            </h2>
            <span className="badge badge-approved">Embeddable widget</span>
          </div>
          <p className="muted small" style={{ marginTop: 0 }}>
            Drop the snippet below into any site you own. Visitor messages arrive in{" "}
            <strong>Inbox → Website</strong>. When the Website channel is switched on in AI Agent,
            the configured AI replies automatically; pause it per conversation from the inbox.
            Each channel only accepts requests from its allowed origins.
          </p>

          {channelsError && <div className="error">{channelsError}</div>}

          {canManageKeys ? (
            <div
              style={{
                background: "var(--bg)",
                border: "1px solid var(--border)",
                borderRadius: "10px",
                padding: "1rem",
                marginBottom: "1.25rem",
              }}
            >
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "0.75rem" }}>
                <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
                  <span className="muted tiny" style={{ textTransform: "uppercase", fontWeight: 700 }}>
                    Channel name
                  </span>
                  <input
                    value={channelName}
                    onChange={(e) => setChannelName(e.target.value.slice(0, 80))}
                    placeholder="Brand storefront"
                    disabled={channelBusy}
                    style={{
                      padding: "0.5rem 0.6rem",
                      borderRadius: "8px",
                      border: "1px solid var(--border)",
                      background: "var(--panel)",
                      color: "var(--text)",
                      fontSize: "0.85rem",
                    }}
                  />
                </label>
                <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
                  <span className="muted tiny" style={{ textTransform: "uppercase", fontWeight: 700 }}>
                    Agent name
                  </span>
                  <input
                    value={channelAgentName}
                    onChange={(e) => setChannelAgentName(e.target.value.slice(0, 80))}
                    placeholder="e.g. Alex from DimensionX"
                    disabled={channelBusy}
                    style={{
                      padding: "0.5rem 0.6rem",
                      borderRadius: "8px",
                      border: "1px solid var(--border)",
                      background: "var(--panel)",
                      color: "var(--text)",
                      fontSize: "0.85rem",
                    }}
                  />
                </label>
                <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
                  <span className="muted tiny" style={{ textTransform: "uppercase", fontWeight: 700 }}>
                    Allowed origins
                  </span>
                  <textarea
                    value={channelOrigins}
                    onChange={(e) => setChannelOrigins(e.target.value)}
                    placeholder={"https://shop.example.com\nhttps://*.example.com"}
                    rows={2}
                    disabled={channelBusy}
                    style={{
                      padding: "0.5rem 0.6rem",
                      borderRadius: "8px",
                      border: "1px solid var(--border)",
                      background: "var(--panel)",
                      color: "var(--text)",
                      fontSize: "0.8rem",
                      fontFamily: "var(--font-mono)",
                      resize: "vertical",
                    }}
                  />
                </label>
                <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
                  <span className="muted tiny" style={{ textTransform: "uppercase", fontWeight: 700 }}>
                    Welcome message
                  </span>
                  <input
                    value={channelWelcome}
                    onChange={(e) => setChannelWelcome(e.target.value.slice(0, 2000))}
                    placeholder="Hi! How can we help?"
                    disabled={channelBusy}
                    style={{
                      padding: "0.5rem 0.6rem",
                      borderRadius: "8px",
                      border: "1px solid var(--border)",
                      background: "var(--panel)",
                      color: "var(--text)",
                      fontSize: "0.85rem",
                    }}
                  />
                </label>
                <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
                  <span className="muted tiny" style={{ textTransform: "uppercase", fontWeight: 700 }}>
                    Widget color
                  </span>
                  <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
                    <input
                      type="color"
                      value={channelColor}
                      onChange={(e) => setChannelColor(e.target.value)}
                      disabled={channelBusy}
                      style={{ width: "3rem", height: "2.25rem", border: "none", background: "transparent", cursor: "pointer" }}
                    />
                    <span className="mono" style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
                      {channelColor}
                    </span>
                  </div>
                </label>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", marginTop: "0.9rem" }}>
                <button
                  className="primary-btn"
                  style={{ fontSize: "0.8rem", padding: "0.5rem 0.9rem", display: "inline-flex", alignItems: "center", gap: "0.4rem" }}
                  onClick={() => void createWebsiteChannel()}
                  disabled={channelBusy || !channelName.trim() || !channelOrigins.trim()}
                >
                  <Plus size={15} />
                  <span>{channelBusy ? "Working…" : "Create channel"}</span>
                </button>
                <span className="muted tiny">
                  One origin per line; <span className="mono">https://*.example.com</span> covers all subdomains.
                </span>
              </div>
            </div>
          ) : (
            <div className="muted small" style={{ marginBottom: "1rem" }}>
              Only workspace OWNER/ADMIN accounts can create or edit website channels.
            </div>
          )}

          {channelsLoading && channels.length === 0 ? (
            <div className="muted small">Loading website channels…</div>
          ) : channels.length === 0 ? (
            <div className="muted small">No website channels yet.</div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "0.9rem" }}>
              {channels.map((channel) => {
                const editing = editChannel?.id === channel.id;
                return (
                  <div
                    key={channel.id}
                    style={{
                      background: "var(--bg)",
                      border: editing ? "1px solid var(--brand-teal)" : "1px solid var(--border)",
                      borderRadius: "10px",
                      padding: "1rem",
                      opacity: channel.enabled || editing ? 1 : 0.75,
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "1rem", flexWrap: "wrap" }}>
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
                          <span
                            style={{
                              width: 10,
                              height: 10,
                              borderRadius: 999,
                              background: channel.primaryColor,
                              display: "inline-block",
                            }}
                          />
                          <strong style={{ fontSize: "0.95rem" }}>{channel.name}</strong>
                          <span className={`badge badge-${channel.enabled ? "approved" : "rejected"}`}>
                            {channel.enabled ? "Active" : "Disabled"}
                          </span>
                        </div>
                        <div className="muted tiny" style={{ marginTop: "0.25rem" }}>
                          {channel.agentName ? `Agent: ${channel.agentName} · ` : ""}
                          {channel.conversationCount} conversation(s) ·{" "}
                          {channel.allowedOrigins.length} origin(s): {channel.allowedOrigins.join(", ")}
                        </div>
                      </div>
                      {canManageKeys && !editing && (
                        <div style={{ display: "flex", gap: "0.4rem" }}>
                          <button
                            className="secondary-btn"
                            style={{ fontSize: "0.72rem", padding: "0.3rem 0.6rem" }}
                            onClick={() => startEditChannel(channel)}
                            disabled={channelBusy}
                            title="Edit widget settings"
                          >
                            <Pencil size={13} />
                            <span>Edit</span>
                          </button>
                          <button
                            className="secondary-btn"
                            style={{ fontSize: "0.72rem", padding: "0.3rem 0.6rem" }}
                            onClick={() => void toggleWebsiteChannel(channel)}
                            disabled={channelBusy}
                            title={channel.enabled ? "Disable widget on this channel" : "Enable widget again"}
                          >
                            <Power size={13} />
                            <span>{channel.enabled ? "Disable" : "Enable"}</span>
                          </button>
                          <button
                            className="secondary-btn"
                            style={{ fontSize: "0.72rem", padding: "0.3rem 0.6rem" }}
                            onClick={() => void deleteWebsiteChannel(channel)}
                            disabled={channelBusy}
                          >
                            <Trash2 size={13} />
                            <span>Delete</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {editing && editChannel ? (
                      <div style={{ marginTop: "0.85rem" }}>
                        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "0.75rem" }}>
                          <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
                            <span className="muted tiny" style={{ textTransform: "uppercase", fontWeight: 700 }}>
                              Channel name
                            </span>
                            <input
                              value={editChannel.name}
                              onChange={(e) =>
                                setEditChannel({ ...editChannel, name: e.target.value.slice(0, 80) })
                              }
                              disabled={channelBusy}
                              style={CHANNEL_INPUT_STYLE}
                            />
                          </label>
                          <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
                            <span className="muted tiny" style={{ textTransform: "uppercase", fontWeight: 700 }}>
                              Agent name
                            </span>
                            <input
                              value={editChannel.agentName}
                              onChange={(e) =>
                                setEditChannel({ ...editChannel, agentName: e.target.value.slice(0, 80) })
                              }
                              placeholder="Shown in the widget header"
                              disabled={channelBusy}
                              style={CHANNEL_INPUT_STYLE}
                            />
                          </label>
                          <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
                            <span className="muted tiny" style={{ textTransform: "uppercase", fontWeight: 700 }}>
                              Allowed origins
                            </span>
                            <textarea
                              value={editChannel.origins}
                              onChange={(e) => setEditChannel({ ...editChannel, origins: e.target.value })}
                              rows={2}
                              disabled={channelBusy}
                              style={{ ...CHANNEL_INPUT_STYLE, fontFamily: "var(--font-mono)", fontSize: "0.8rem", resize: "vertical" }}
                            />
                          </label>
                          <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
                            <span className="muted tiny" style={{ textTransform: "uppercase", fontWeight: 700 }}>
                              Welcome message
                            </span>
                            <input
                              value={editChannel.welcome}
                              onChange={(e) =>
                                setEditChannel({ ...editChannel, welcome: e.target.value.slice(0, 2000) })
                              }
                              placeholder="Hi! How can we help?"
                              disabled={channelBusy}
                              style={CHANNEL_INPUT_STYLE}
                            />
                          </label>
                          <label style={{ display: "flex", flexDirection: "column", gap: "0.25rem" }}>
                            <span className="muted tiny" style={{ textTransform: "uppercase", fontWeight: 700 }}>
                              Widget color
                            </span>
                            <div style={{ display: "flex", gap: "0.5rem", alignItems: "center" }}>
                              <input
                                type="color"
                                value={editChannel.color}
                                onChange={(e) => setEditChannel({ ...editChannel, color: e.target.value })}
                                disabled={channelBusy}
                                style={{ width: "3rem", height: "2.25rem", border: "none", background: "transparent", cursor: "pointer" }}
                              />
                              <span className="mono" style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
                                {editChannel.color}
                              </span>
                            </div>
                          </label>
                        </div>
                        <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.8rem" }}>
                          <button
                            className="primary-btn"
                            style={{ fontSize: "0.78rem", padding: "0.4rem 0.8rem", display: "inline-flex", alignItems: "center", gap: "0.35rem" }}
                            onClick={() => void saveEditChannel()}
                            disabled={channelBusy || !editChannel.name.trim() || !editChannel.origins.trim()}
                          >
                            {channelBusy ? "Saving…" : "Save changes"}
                          </button>
                          <button
                            className="secondary-btn"
                            style={{ fontSize: "0.78rem", padding: "0.4rem 0.8rem" }}
                            onClick={() => setEditChannel(null)}
                            disabled={channelBusy}
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "0.5rem",
                          flexWrap: "wrap",
                          marginTop: "0.75rem",
                          background: "var(--panel)",
                          border: "1px solid var(--border-subtle)",
                          borderRadius: "8px",
                          padding: "0.6rem 0.7rem",
                        }}
                      >
                        <code
                          style={{
                            fontFamily: "var(--font-mono)",
                            fontSize: "0.74rem",
                            wordBreak: "break-all",
                            flex: "1 1 320px",
                            color: "var(--text-muted)",
                          }}
                        >
                          {widgetSnippet(channel.siteKey)}
                        </code>
                        <button
                          className="secondary-btn"
                          style={{ fontSize: "0.72rem", padding: "0.3rem 0.6rem" }}
                          onClick={() => void copyWidgetSnippet(channel.siteKey)}
                        >
                          <Copy size={13} />
                          <span>{copiedSiteKey === channel.siteKey ? "Copied" : "Copy snippet"}</span>
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
      {tab === "workspace" && (
        <section className="card" style={{ marginBottom: 0 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "1rem" }}>
            <h2>
              <Building size={18} color="var(--brand-teal)" />
              <span>Workspace & Security</span>
            </h2>
            <span className="badge badge-approved">Active</span>
          </div>

          <p className="muted small" style={{ margin: "0 0 1rem" }}>
            Workspace profile details and current authentication credentials.
          </p>

          <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
            <div style={{ display: "flex", justifyContent: "space-between", padding: "0.5rem 0", borderBottom: "1px solid var(--border)" }}>
              <span className="muted small">Workspace Name</span>
              <strong style={{ fontSize: "0.875rem" }}>{tenant?.name || "Workspace"}</strong>
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", padding: "0.5rem 0", borderBottom: "1px solid var(--border)" }}>
              <span className="muted small">Admin Account</span>
              <span style={{ fontSize: "0.875rem", color: "var(--text)" }}>{user?.email || "—"}</span>
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", padding: "0.5rem 0", borderBottom: "1px solid var(--border)" }}>
              <span className="muted small">Data Encryption</span>
              <span style={{ fontSize: "0.875rem", color: "var(--success)", fontWeight: 600 }}>AES-256 GCM</span>
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", padding: "0.5rem 0" }}>
              <span className="muted small">Connected API Endpoint</span>
              <span className="mono" style={{ fontSize: "0.8125rem", color: "var(--brand-teal)", fontWeight: 600 }}>{API_URL}</span>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
